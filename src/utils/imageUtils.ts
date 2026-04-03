import type { PixelColor, BoundingBox } from "@/types";

/**
 * 将 File 对象加载为 HTMLImageElement
 * 通过创建临时 ObjectURL 实现零拷贝加载
 */
export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`无法加载图片: ${file.name}`));
    img.src = url;
  });
}

/**
 * 将 HTMLImageElement 绘制到离屏 Canvas 上，并提取像素数据
 * @param img - 源图片元素
 * @param targetWidth - 目标画布宽度（用于对齐两张不同尺寸的图）
 * @param targetHeight - 目标画布高度
 * @param offsetX - X 轴偏移量，支持亚像素级微调
 * @param offsetY - Y 轴偏移量
 */
export function imageToPixelData(
  img: HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
  offsetX: number = 0,
  offsetY: number = 0
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d")!;

  // 填充透明背景，确保尺寸不一致时不会出现未定义像素
  ctx.clearRect(0, 0, targetWidth, targetHeight);

  // 在指定偏移位置绘制图片，实现微调对齐
  ctx.drawImage(img, offsetX, offsetY, img.naturalWidth, img.naturalHeight);

  return ctx.getImageData(0, 0, targetWidth, targetHeight);
}

/**
 * 将 ImageData 转换为 DataURL（PNG 格式）
 * 用于在 <img> 标签中直接展示比对结果
 */
export function imageDataToDataUrl(imageData: ImageData): string {
  const canvas = document.createElement("canvas");
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * 从 ImageData 中读取指定坐标的像素颜色
 * 像素数据在 Uint8ClampedArray 中按 RGBA 顺序排列，每 4 字节一个像素
 */
export function getPixelColor(
  imageData: ImageData,
  x: number,
  y: number
): PixelColor | null {
  if (x < 0 || y < 0 || x >= imageData.width || y >= imageData.height) {
    return null;
  }
  const index = (y * imageData.width + x) * 4;
  return {
    r: imageData.data[index],
    g: imageData.data[index + 1],
    b: imageData.data[index + 2],
    a: imageData.data[index + 3],
  };
}

/**
 * 从差异图像中提取差异热区 (Bounding Boxes)
 *
 * ★ 核心算法：网格密度聚类（Grid-Based Density Clustering）
 *
 * 为什么不用像素级 BFS？
 * 当元素整体偏移时，其边缘会形成连续的差异像素带，
 * 像素级 BFS 必然沿着这条带把页面上所有偏移区域串联成一个巨大热区。
 *
 * 网格密度聚类的做法：
 * 1. 将画布划分为固定大小的网格单元（cell），统计每个 cell 内的差异像素数
 * 2. 仅当 cell 内差异像素密度超过阈值时，才标记为"活跃 cell"
 *    → 这一步是关键：薄薄的连接线（宽 1~3px）穿过 cell 时密度很低，会被过滤掉
 * 3. 对活跃 cell 做连通分量分析（BFS 在 cell 网格上，而非像素上）
 * 4. 每个连通分量回溯到像素级，计算精确的包围盒
 *
 * @param diffImageData - pixelmatch 输出的差异图像
 * @param gapTolerance  - 容差阈值 1~10px，控制检测粒度
 */
export function extractBoundingBoxes(
  diffImageData: ImageData,
  gapTolerance: number = 3,
  minPixels: number = 4
): BoundingBox[] {
  const { width, height, data } = diffImageData;

  // ===== Step 0: 参数映射 =====
  // cell 越小 → 分割越精细；gapTolerance=1 → 24px, =5 → 40px, =10 → 60px
  const cellSize = Math.max(20, 16 + gapTolerance * 4);
  const gridW = Math.ceil(width / cellSize);
  const gridH = Math.ceil(height / cellSize);

  // 密度阈值：cell 内差异像素占比超过此值才算"活跃"
  // gapTolerance=1 → 2.0%（严格），=5 → 1.2%，=10 → 0.5%（宽松）
  const densityThreshold = 0.025 - gapTolerance * 0.002;

  // ===== Step 1: 统计每个 cell 的差异像素数 =====
  // ★ 关键：pixelmatch 将一致像素渲染为灰度（R=G=B），差异像素渲染为彩色（R≠G 或 R≠B）
  //   所以必须用「是否灰度」来判断，而非「是否为黑色」
  const cellDiffCounts = new Int32Array(gridW * gridH);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pIdx = (y * width + x) * 4;
      const r = data[pIdx], g = data[pIdx + 1], b = data[pIdx + 2];
      if (r === g && r === b) continue; // 灰度像素 = 一致像素，跳过

      const cx = Math.floor(x / cellSize);
      const cy = Math.floor(y / cellSize);
      cellDiffCounts[cy * gridW + cx]++;
    }
  }

  // ===== Step 2: 标记活跃 cell =====
  const activeCells = new Uint8Array(gridW * gridH);
  for (let i = 0; i < cellDiffCounts.length; i++) {
    const cy = Math.floor(i / gridW);
    const cx = i % gridW;
    const cellW = Math.min(cellSize, width - cx * cellSize);
    const cellH = Math.min(cellSize, height - cy * cellSize);
    const cellArea = cellW * cellH;
    if (cellDiffCounts[i] / cellArea >= densityThreshold) {
      activeCells[i] = 1;
    }
  }

  // ===== Step 3: 在 cell 网格上做连通分量分析 =====
  const visitedCells = new Uint8Array(gridW * gridH);
  const components: number[][] = [];

  // gapTolerance ≤ 4 用 4-连通（上下左右），> 4 用 8-连通（含对角）
  const useEightConnect = gapTolerance > 4;
  const neighbors4 = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const neighbors8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const neighborOffsets = useEightConnect ? neighbors8 : neighbors4;

  for (let ci = 0; ci < gridW * gridH; ci++) {
    if (!activeCells[ci] || visitedCells[ci]) continue;

    const component: number[] = [];
    const queue: number[] = [ci];
    visitedCells[ci] = 1;

    while (queue.length > 0) {
      const cur = queue.shift()!;
      component.push(cur);
      const curX = cur % gridW;
      const curY = Math.floor(cur / gridW);

      for (const [dx, dy] of neighborOffsets) {
        const nx = curX + dx;
        const ny = curY + dy;
        if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue;
        const nIdx = ny * gridW + nx;
        if (visitedCells[nIdx] || !activeCells[nIdx]) continue;
        visitedCells[nIdx] = 1;
        queue.push(nIdx);
      }
    }

    if (component.length > 0) {
      components.push(component);
    }
  }

  // ===== Step 4: 每个连通分量 → 精确像素级包围盒 =====
  const padding = Math.max(3, Math.round(gapTolerance));
  const rawBoxes: BoundingBox[] = [];

  for (const component of components) {
    let minX = width, maxX = 0, minY = height, maxY = 0;
    let totalDiff = 0;

    for (const ci of component) {
      const cellX = (ci % gridW) * cellSize;
      const cellY = Math.floor(ci / gridW) * cellSize;
      totalDiff += cellDiffCounts[ci];

      const endX = Math.min(cellX + cellSize, width);
      const endY = Math.min(cellY + cellSize, height);
      for (let py = cellY; py < endY; py++) {
        for (let px = cellX; px < endX; px++) {
          const pIdx = (py * width + px) * 4;
          const r = data[pIdx], g = data[pIdx + 1], b = data[pIdx + 2];
          if (r === g && r === b) continue; // 灰度 = 一致像素
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);
        }
      }
    }

    if (totalDiff >= minPixels && maxX > minX && maxY > minY) {
      rawBoxes.push({
        x: Math.max(0, minX - padding),
        y: Math.max(0, minY - padding),
        width: Math.min(width, maxX + padding + 1) - Math.max(0, minX - padding),
        height: Math.min(height, maxY + padding + 1) - Math.max(0, minY - padding),
        diffPixelCount: totalDiff,
      });
    }
  }

  // ===== Step 5: 超大区域强制拆分 =====
  const canvasArea = width * height;
  const maxRegionArea = canvasArea * (0.05 + gapTolerance * 0.02);
  const finalBoxes: BoundingBox[] = [];

  for (const box of rawBoxes) {
    const boxArea = box.width * box.height;
    if (boxArea > maxRegionArea && boxArea > 10000) {
      const splits = splitOversizedBox(diffImageData, box, cellSize, densityThreshold);
      finalBoxes.push(...splits);
    } else {
      finalBoxes.push(box);
    }
  }

  return finalBoxes
    .filter((b) => b.diffPixelCount >= minPixels)
    .sort((a, b) => {
      // 从上到下、从左到右排列，行间距 > 30px 视为不同行
      const rowA = Math.floor(a.y / 30);
      const rowB = Math.floor(b.y / 30);
      if (rowA !== rowB) return rowA - rowB;
      return a.x - b.x;
    });
}

/**
 * 对超大包围盒进行拆分
 *
 * 在包围盒内部寻找差异像素密度的"空白行/列"（即间隙），
 * 沿间隙将大框切割成多个小框。
 */
function splitOversizedBox(
  diffImageData: ImageData,
  box: BoundingBox,
  cellSize: number,
  densityThreshold: number
): BoundingBox[] {
  const { width: imgW, data } = diffImageData;
  const { x: bx, y: by, width: bw, height: bh } = box;

  // 计算每一行/列的差异像素数
  const rowCounts = new Int32Array(bh);
  const colCounts = new Int32Array(bw);

  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const px = bx + x;
      const py = by + y;
      if (px >= diffImageData.width || py >= diffImageData.height) continue;
      const pIdx = (py * imgW + px) * 4;
      const r = data[pIdx], g = data[pIdx + 1], b = data[pIdx + 2];
      if (r === g && r === b) continue; // 灰度 = 一致像素
      rowCounts[y]++;
      colCounts[x]++;
    }
  }

  // 沿行方向找间隙（连续 N 行差异像素 < 阈值）
  const minGapSize = Math.max(8, Math.round(cellSize * 0.4));
  const rowThreshold = bw * densityThreshold * 0.5;

  const rowSegments = findSegments(rowCounts, rowThreshold, minGapSize);
  const colThreshold = bh * densityThreshold * 0.5;
  const colSegments = findSegments(colCounts, colThreshold, minGapSize);

  // 如果行或列方向能切出多段，就拆分
  if (rowSegments.length <= 1 && colSegments.length <= 1) {
    return [box];
  }

  const results: BoundingBox[] = [];

  // 优先按间隙更多的方向拆分
  const segments = rowSegments.length >= colSegments.length ? rowSegments : colSegments;
  const isRow = rowSegments.length >= colSegments.length;

  for (const [start, end] of segments) {
    const subBox: BoundingBox = isRow
      ? { x: bx, y: by + start, width: bw, height: end - start, diffPixelCount: 0 }
      : { x: bx + start, y: by, width: end - start, height: bh, diffPixelCount: 0 };

    // 精确统计子区域差异像素
    let count = 0;
    let sMinX = subBox.x + subBox.width, sMaxX = subBox.x;
    let sMinY = subBox.y + subBox.height, sMaxY = subBox.y;

    for (let py = subBox.y; py < subBox.y + subBox.height; py++) {
      for (let px = subBox.x; px < subBox.x + subBox.width; px++) {
        if (px >= diffImageData.width || py >= diffImageData.height) continue;
        const pIdx = (py * imgW + px) * 4;
        const r = data[pIdx], g = data[pIdx + 1], b2 = data[pIdx + 2];
        if (r === g && r === b2) continue; // 灰度 = 一致像素
        count++;
        sMinX = Math.min(sMinX, px);
        sMaxX = Math.max(sMaxX, px);
        sMinY = Math.min(sMinY, py);
        sMaxY = Math.max(sMaxY, py);
      }
    }

    if (count >= 4 && sMaxX > sMinX && sMaxY > sMinY) {
      results.push({
        x: Math.max(0, sMinX - 3),
        y: Math.max(0, sMinY - 3),
        width: sMaxX - sMinX + 7,
        height: sMaxY - sMinY + 7,
        diffPixelCount: count,
      });
    }
  }

  return results.length > 0 ? results : [box];
}

/**
 * 在一维密度数组中找到高密度段，用间隙分隔
 * 返回 [start, end] 区间列表
 */
function findSegments(
  counts: Int32Array,
  threshold: number,
  minGapSize: number
): [number, number][] {
  const segments: [number, number][] = [];
  let inSegment = false;
  let segStart = 0;
  let gapCount = 0;

  for (let i = 0; i < counts.length; i++) {
    if (counts[i] > threshold) {
      if (!inSegment) {
        segStart = i;
        inSegment = true;
      }
      gapCount = 0;
    } else {
      if (inSegment) {
        gapCount++;
        if (gapCount >= minGapSize) {
          segments.push([segStart, i - gapCount + 1]);
          inSegment = false;
          gapCount = 0;
        }
      }
    }
  }

  if (inSegment) {
    segments.push([segStart, counts.length]);
  }

  return segments;
}
