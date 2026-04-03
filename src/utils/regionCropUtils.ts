import type { BoundingBox, RegionCrop } from "@/types";

/**
 * 从 ImageData 中裁切指定区域，返回 base64 PNG
 *
 * 原理：创建一个与目标区域同尺寸的离屏 Canvas，
 * 将源 ImageData 的对应区域像素复制过去，导出为 DataURL。
 *
 * @param imageData - 完整画布的像素数据
 * @param box - 要裁切的包围盒
 * @param padding - 额外 padding，让截图有更多上下文
 */
export function cropRegion(
  imageData: ImageData,
  box: BoundingBox,
  padding: number = 16
): string {
  const x = Math.max(0, box.x - padding);
  const y = Math.max(0, box.y - padding);
  const w = Math.min(imageData.width - x, box.width + padding * 2);
  const h = Math.min(imageData.height - y, box.height + padding * 2);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // 逐行复制像素到目标 Canvas
  const targetData = ctx.createImageData(w, h);
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const srcX = x + col;
      const srcY = y + row;
      if (srcX >= imageData.width || srcY >= imageData.height) continue;
      const srcIdx = (srcY * imageData.width + srcX) * 4;
      const dstIdx = (row * w + col) * 4;
      targetData.data[dstIdx] = imageData.data[srcIdx];
      targetData.data[dstIdx + 1] = imageData.data[srcIdx + 1];
      targetData.data[dstIdx + 2] = imageData.data[srcIdx + 2];
      targetData.data[dstIdx + 3] = imageData.data[srcIdx + 3];
    }
  }

  ctx.putImageData(targetData, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * 提取差异最严重的 Top-N 区域的三组裁切图
 *（设计稿、截图、差异高亮图各一张）
 *
 * 这些 base64 将被发送给 Vision LLM 进行智能分析
 */
export function extractTopRegionCrops(
  baselineImageData: ImageData,
  actualImageData: ImageData,
  diffImageData: ImageData,
  boundingBoxes: BoundingBox[],
  topN: number = 3
): RegionCrop[] {
  // 按差异像素数降序，取 Top-N
  const sorted = [...boundingBoxes]
    .sort((a, b) => b.diffPixelCount - a.diffPixelCount)
    .slice(0, topN);

  return sorted.map((box, i) => ({
    regionIndex: i,
    baselineBase64: cropRegion(baselineImageData, box),
    actualBase64: cropRegion(actualImageData, box),
    diffBase64: cropRegion(diffImageData, box),
    box,
  }));
}
