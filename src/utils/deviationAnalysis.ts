import type {
  BoundingBox,
  DominantColorSample,
  RegionAnalysis,
  DeviationReport,
  FixSuggestion,
} from "@/types";

// ============================================================
// 颜色提取
// ============================================================

function extractDominantColors(
  imageData: ImageData,
  box: BoundingBox,
  topN: number = 3
): DominantColorSample[] {
  const { data, width } = imageData;
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  let totalPixels = 0;

  const endX = Math.min(box.x + box.width, imageData.width);
  const endY = Math.min(box.y + box.height, imageData.height);

  for (let y = Math.max(0, box.y); y < endY; y++) {
    for (let x = Math.max(0, box.x); x < endX; x++) {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] < 128) continue;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      const qr = Math.round(r / 16) * 16;
      const qg = Math.round(g / 16) * 16;
      const qb = Math.round(b / 16) * 16;
      const key = `${qr},${qg},${qb}`;
      const existing = buckets.get(key);
      if (existing) { existing.r += r; existing.g += g; existing.b += b; existing.count++; }
      else { buckets.set(key, { r, g, b, count: 1 }); }
      totalPixels++;
    }
  }
  if (totalPixels === 0) return [];
  return [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, topN)
    .map((bkt) => {
      const ar = Math.round(bkt.r / bkt.count), ag = Math.round(bkt.g / bkt.count), ab = Math.round(bkt.b / bkt.count);
      return {
        hex: rgbToHex(ar, ag, ab),
        rgb: { r: ar, g: ag, b: ab, a: 255 },
        frequency: bkt.count / totalPixels,
      };
    });
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
}

function describeColorDeviation(bc: DominantColorSample[], ac: DominantColorSample[]): string {
  if (!bc.length || !ac.length) return "无法提取颜色数据";
  const dr = Math.abs(bc[0].rgb.r - ac[0].rgb.r);
  const dg = Math.abs(bc[0].rgb.g - ac[0].rgb.g);
  const db = Math.abs(bc[0].rgb.b - ac[0].rgb.b);
  const avg = Math.round((dr + dg + db) / 3);
  if (avg <= 3) return "颜色基本一致";
  if (avg <= 10) return `轻微色差 (均差${avg}): ${bc[0].hex} → ${ac[0].hex}`;
  if (avg <= 30) return `明显色差 (均差${avg}): ${bc[0].hex} → ${ac[0].hex}`;
  return `严重色差 (均差${avg}): ${bc[0].hex} → ${ac[0].hex}`;
}

// ============================================================
// ★ 互相关偏移检测（Cross-Correlation Offset Estimation）v2
// ============================================================

/**
 * 用互相关算法精确计算一个区域内截图相对于设计稿的像素偏移量。
 *
 * v2 核心改进：只对「差异像素」做相关，而非所有像素。
 *
 * 旧算法的问题：对 bounding box 内所有像素（包括大量无差异的背景像素）做匹配计数。
 * 背景像素在 shift=0 时天然匹配，导致非位移区域（如颜色差异）也可能因随机噪声
 * 触发小幅 improvement 而被误报为"偏移了 Npx"。
 *
 * 新算法思路：
 * 1. 用 diff 图像精确定位真正的差异像素（pixelmatch 彩色像素 = 差异）
 * 2. 对每个候选偏移 (sx, sy)：检查 baseline(x,y) 是否与 actual(x+sx, y+sy) 匹配
 *    → 统计能"修复"多少差异像素
 * 3. 修复率 = fixedCount / totalDiffPixels，直接反映该偏移解释差异的能力
 * 4. 修复率 < 15% → 不是位移问题，返回 null
 */
function estimateOffset(
  baselineData: ImageData,
  actualData: ImageData,
  diffData: ImageData,
  box: BoundingBox,
  precise: boolean = false
): { dx: number; dy: number; confidence: number } | null {
  const imgW = baselineData.width;
  const imgH = baselineData.height;
  const bPixels = baselineData.data;
  const aPixels = actualData.data;
  const dPixels = diffData.data;

  const x0 = Math.max(0, box.x);
  const y0 = Math.max(0, box.y);
  const x1 = Math.min(imgW, box.x + box.width);
  const y1 = Math.min(imgH, box.y + box.height);

  const colorThreshold = 30;

  // precise 模式（刷新复核）：step=1 全像素扫描，粗搜步长 2
  // 普通模式：自适应步长，粗搜步长 4
  const regionArea = (x1 - x0) * (y1 - y0);
  const step = precise ? 1 : (regionArea > 80000 ? 4 : regionArea > 20000 ? 3 : 2);

  const dpX: number[] = [];
  const dpY: number[] = [];

  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const idx = (y * imgW + x) * 4;
      const r = dPixels[idx], g = dPixels[idx + 1], b = dPixels[idx + 2];
      if (r === g && r === b) continue;
      dpX.push(x);
      dpY.push(y);
    }
  }

  const totalDiff = dpX.length;
  if (totalDiff < 10) return null;

  // 最大搜索范围根据 bounding box 尺寸动态确定
  // 偏移量不太可能超过区域宽/高的一半
  const maxShiftX = Math.min(60, Math.ceil(box.width / 2));
  const maxShiftY = Math.min(60, Math.ceil(box.height / 2));

  // Step 2: 两阶段搜索 — 先粗搜再精搜
  const coarseStep = precise ? 2 : 4;
  let bestFixed = 0;
  let bestDx = 0, bestDy = 0;

  for (let sy = -maxShiftY; sy <= maxShiftY; sy += coarseStep) {
    for (let sx = -maxShiftX; sx <= maxShiftX; sx += coarseStep) {
      if (sx === 0 && sy === 0) continue;

      let fixedCount = 0;
      for (let i = 0; i < totalDiff; i++) {
        const ax = dpX[i] + sx, ay = dpY[i] + sy;
        if (ax < 0 || ax >= imgW || ay < 0 || ay >= imgH) continue;
        const bIdx = (dpY[i] * imgW + dpX[i]) * 4;
        const aIdx = (ay * imgW + ax) * 4;
        const diff = Math.abs(bPixels[bIdx] - aPixels[aIdx])
          + Math.abs(bPixels[bIdx + 1] - aPixels[aIdx + 1])
          + Math.abs(bPixels[bIdx + 2] - aPixels[aIdx + 2]);
        if (diff < colorThreshold) fixedCount++;
      }

      if (fixedCount > bestFixed) {
        bestFixed = fixedCount;
        bestDx = sx;
        bestDy = sy;
      }
    }
  }

  // 精搜：在粗搜最佳结果 ±(coarseStep) 范围内逐像素搜索
  const fineRange = coarseStep;
  const fineMinX = Math.max(-maxShiftX, bestDx - fineRange);
  const fineMaxX = Math.min(maxShiftX, bestDx + fineRange);
  const fineMinY = Math.max(-maxShiftY, bestDy - fineRange);
  const fineMaxY = Math.min(maxShiftY, bestDy + fineRange);

  for (let sy = fineMinY; sy <= fineMaxY; sy++) {
    for (let sx = fineMinX; sx <= fineMaxX; sx++) {
      if (sx === 0 && sy === 0) continue;

      let fixedCount = 0;
      for (let i = 0; i < totalDiff; i++) {
        const ax = dpX[i] + sx, ay = dpY[i] + sy;
        if (ax < 0 || ax >= imgW || ay < 0 || ay >= imgH) continue;
        const bIdx = (dpY[i] * imgW + dpX[i]) * 4;
        const aIdx = (ay * imgW + ax) * 4;
        const diff = Math.abs(bPixels[bIdx] - aPixels[aIdx])
          + Math.abs(bPixels[bIdx + 1] - aPixels[aIdx + 1])
          + Math.abs(bPixels[bIdx + 2] - aPixels[aIdx + 2]);
        if (diff < colorThreshold) fixedCount++;
      }

      if (fixedCount > bestFixed) {
        bestFixed = fixedCount;
        bestDx = sx;
        bestDy = sy;
      }
    }
  }

  // Step 3: 修复率 = 该偏移能修复的差异像素占全部差异像素的比例
  const fixRatio = bestFixed / totalDiff;
  if (fixRatio < 0.15) return null;

  return { dx: bestDx, dy: bestDy, confidence: Math.min(1, fixRatio) };
}

// ============================================================
// 修复建议生成
// ============================================================

function generateFixes(
  offset: { dx: number; dy: number; confidence: number } | null,
  box: BoundingBox,
  baselineColors: DominantColorSample[],
  actualColors: DominantColorSample[]
): FixSuggestion[] {
  const fixes: FixSuggestion[] = [];

  // 位置偏移修复 — 直接告诉用户需要往哪移、移多少
  if (offset && (offset.dx !== 0 || offset.dy !== 0)) {
    const parts: string[] = [];
    const cssParts: string[] = [];
    const marginFix: string[] = [];

    if (offset.dx !== 0) {
      const fixDir = offset.dx > 0 ? "左" : "右";
      parts.push(`需向${fixDir}移动 ${Math.abs(offset.dx)}px`);
      cssParts.push(`translateX(${-offset.dx}px)`);
      if (offset.dx > 0) marginFix.push(`margin-left: -${offset.dx}px;`);
      else marginFix.push(`margin-left: ${-offset.dx}px;`);
    }
    if (offset.dy !== 0) {
      const fixDir = offset.dy > 0 ? "上" : "下";
      parts.push(`需向${fixDir}移动 ${Math.abs(offset.dy)}px`);
      cssParts.push(`translateY(${-offset.dy}px)`);
      if (offset.dy > 0) marginFix.push(`margin-top: -${offset.dy}px;`);
      else marginFix.push(`margin-top: ${-offset.dy}px;`);
    }

    fixes.push({
      type: "position",
      label: "位置偏移",
      description: `元素${parts.join("、")}`,
      css: `/* 方案1: transform */\ntransform: ${cssParts.join(" ")};\n\n/* 方案2: margin */\n${marginFix.join("\n")}`,
      confidence: offset.confidence,
    });
  }

  // 尺寸偏差
  const aspect = box.width / Math.max(box.height, 1);
  if (aspect > 6 && box.width > 30) {
    fixes.push({
      type: "size",
      label: "水平间距偏差",
      description: `水平方向出现 ${box.width}px 宽的条状差异，检查 width 或水平 padding`,
      css: `/* 检查以下属性 */\nwidth: ???px;\npadding-left: ???px;\npadding-right: ???px;`,
      confidence: 0.6,
    });
  } else if (aspect < 0.16 && box.height > 30) {
    fixes.push({
      type: "size",
      label: "垂直间距偏差",
      description: `垂直方向出现 ${box.height}px 高的条状差异，检查 height 或垂直 padding/margin`,
      css: `/* 检查以下属性 */\nheight: ???px;\npadding-top: ???px;\nmargin-bottom: ???px;`,
      confidence: 0.6,
    });
  }

  // 颜色偏差修复
  if (baselineColors.length && actualColors.length) {
    const bc = baselineColors[0], ac = actualColors[0];
    const avg = Math.round(
      (Math.abs(bc.rgb.r - ac.rgb.r) + Math.abs(bc.rgb.g - ac.rgb.g) + Math.abs(bc.rgb.b - ac.rgb.b)) / 3
    );
    if (avg > 10) {
      fixes.push({
        type: "color",
        label: "颜色偏差",
        description: `设计稿 ${bc.hex} → 截图 ${ac.hex}，均差 ${avg}`,
        css: `/* 将颜色修正为设计稿值 */\ncolor: ${bc.hex};\n/* 或 */\nbackground-color: ${bc.hex};`,
        confidence: avg > 30 ? 0.9 : 0.7,
      });
    }
  }

  return fixes;
}

// ============================================================
// 单区域重分析（精确模式）— 用于"刷新复核"
// ============================================================

export function reanalyzeOneRegion(
  baselineImageData: ImageData,
  actualImageData: ImageData,
  diffImageData: ImageData,
  box: BoundingBox,
  index: number
): RegionAnalysis {
  const baselineColors = extractDominantColors(baselineImageData, box);
  const actualColors = extractDominantColors(actualImageData, box);
  const colorDeviation = describeColorDeviation(baselineColors, actualColors);

  // precise=true：step=1 全像素扫描，粗搜步长 2，结果更准
  const offset = estimateOffset(baselineImageData, actualImageData, diffImageData, box, true);

  const positionDeviation = offset
    ? [
        offset.dx !== 0 ? `需向${offset.dx > 0 ? "左" : "右"}移动 ${Math.abs(offset.dx)}px` : "",
        offset.dy !== 0 ? `需向${offset.dy > 0 ? "上" : "下"}移动 ${Math.abs(offset.dy)}px` : "",
      ].filter(Boolean).join("、") + `（置信度 ${Math.round(offset.confidence * 100)}%）`
    : null;

  const aspect = box.width / Math.max(box.height, 1);
  const sizeDeviation =
    aspect > 6 && box.width > 30 ? `水平条状差异 ${box.width}px，可能为间距偏差` :
    aspect < 0.16 && box.height > 30 ? `垂直条状差异 ${box.height}px，可能为间距偏差` :
    box.width > 20 || box.height > 20 ? `区块 ${box.width}×${box.height}px` : null;

  const areaCoverage = box.diffPixelCount / (box.width * box.height || 1);
  const colorSev = baselineColors[0] && actualColors[0]
    ? (Math.abs(baselineColors[0].rgb.r - actualColors[0].rgb.r) +
       Math.abs(baselineColors[0].rgb.g - actualColors[0].rgb.g) +
       Math.abs(baselineColors[0].rgb.b - actualColors[0].rgb.b)) / 765 : 0;
  const severity = Math.min(1, areaCoverage * 0.6 + colorSev * 0.4);

  const suggestedFixes = generateFixes(offset, box, baselineColors, actualColors);

  return {
    index, box, baselineColors, actualColors, colorDeviation,
    positionDeviation, sizeDeviation, severity,
    measuredOffset: offset ? { dx: offset.dx, dy: offset.dy } : null,
    suggestedFixes,
  };
}

// ============================================================
// 主入口
// ============================================================

export function analyzeDeviations(
  baselineImageData: ImageData,
  actualImageData: ImageData,
  diffImageData: ImageData,
  boundingBoxes: BoundingBox[]
): DeviationReport {
  const regions: RegionAnalysis[] = boundingBoxes.map((box, index) => {
    const baselineColors = extractDominantColors(baselineImageData, box);
    const actualColors = extractDominantColors(actualImageData, box);
    const colorDeviation = describeColorDeviation(baselineColors, actualColors);

    // ★ 用互相关算法精确检测偏移（v2：仅对差异像素做相关）
    const offset = estimateOffset(baselineImageData, actualImageData, diffImageData, box);

    const positionDeviation = offset
      ? [
          offset.dx !== 0 ? `需向${offset.dx > 0 ? "左" : "右"}移动 ${Math.abs(offset.dx)}px` : "",
          offset.dy !== 0 ? `需向${offset.dy > 0 ? "上" : "下"}移动 ${Math.abs(offset.dy)}px` : "",
        ].filter(Boolean).join("、") + `（置信度 ${Math.round(offset.confidence * 100)}%）`
      : null;

    const aspect = box.width / Math.max(box.height, 1);
    const sizeDeviation =
      aspect > 6 && box.width > 30 ? `水平条状差异 ${box.width}px，可能为间距偏差` :
      aspect < 0.16 && box.height > 30 ? `垂直条状差异 ${box.height}px，可能为间距偏差` :
      box.width > 20 || box.height > 20 ? `区块 ${box.width}×${box.height}px` : null;

    const areaCoverage = box.diffPixelCount / (box.width * box.height || 1);
    const colorSev = baselineColors[0] && actualColors[0]
      ? (Math.abs(baselineColors[0].rgb.r - actualColors[0].rgb.r) +
         Math.abs(baselineColors[0].rgb.g - actualColors[0].rgb.g) +
         Math.abs(baselineColors[0].rgb.b - actualColors[0].rgb.b)) / 765 : 0;
    const severity = Math.min(1, areaCoverage * 0.6 + colorSev * 0.4);

    const suggestedFixes = generateFixes(offset, box, baselineColors, actualColors);

    return {
      index, box, baselineColors, actualColors, colorDeviation,
      positionDeviation, sizeDeviation, severity,
      measuredOffset: offset ? { dx: offset.dx, dy: offset.dy } : null,
      suggestedFixes,
    };
  });

  // 全局偏移
  const validOffsets = regions
    .filter((r) => r.measuredOffset)
    .map((r) => r.measuredOffset!);

  let globalOffsetGuess: { dx: number; dy: number } | null = null;
  if (validOffsets.length >= 2) {
    const avgDx = Math.round(validOffsets.reduce((s, o) => s + o.dx, 0) / validOffsets.length);
    const avgDy = Math.round(validOffsets.reduce((s, o) => s + o.dy, 0) / validOffsets.length);
    const dxVar = validOffsets.reduce((s, o) => s + (o.dx - avgDx) ** 2, 0) / validOffsets.length;
    const dyVar = validOffsets.reduce((s, o) => s + (o.dy - avgDy) ** 2, 0) / validOffsets.length;
    if (Math.sqrt(dxVar) < 3 && Math.sqrt(dyVar) < 3 && (Math.abs(avgDx) >= 1 || Math.abs(avgDy) >= 1)) {
      globalOffsetGuess = { dx: avgDx, dy: avgDy };
    }
  }

  const parts: string[] = [`共检测到 ${regions.length} 个差异区域`];
  const posIssues = regions.filter((r) => r.measuredOffset);
  if (posIssues.length) parts.push(`${posIssues.length} 个区域检测到位置偏移`);
  const colorIssues = regions.filter((r) => !r.colorDeviation.includes("基本一致"));
  if (colorIssues.length) parts.push(`${colorIssues.length} 个区域存在颜色偏差`);
  if (globalOffsetGuess) {
    const d: string[] = [];
    if (globalOffsetGuess.dx) d.push(`${globalOffsetGuess.dx > 0 ? "右" : "左"}移 ${Math.abs(globalOffsetGuess.dx)}px`);
    if (globalOffsetGuess.dy) d.push(`${globalOffsetGuess.dy > 0 ? "下" : "上"}移 ${Math.abs(globalOffsetGuess.dy)}px`);
    parts.push(`全局偏移趋势：${d.join("、")}`);
  }

  return { regions, globalOffsetGuess, summary: parts.join("。") + "。" };
}
