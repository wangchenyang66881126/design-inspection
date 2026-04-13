/**
 * 模板匹配引擎
 * 使用 OpenCV cv.matchTemplate + TM_CCOEFF_NORMED 算法
 * 在全屏截图中定位局部设计稿的位置
 */

export interface TemplateMatchResult {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
}

export function runTemplateMatch(
  cv: any,
  templateImg: HTMLImageElement,
  sourceImg: HTMLImageElement
): TemplateMatchResult {
  const tW = templateImg.naturalWidth;
  const tH = templateImg.naturalHeight;
  const sW = sourceImg.naturalWidth;
  const sH = sourceImg.naturalHeight;

  if (tW > sW || tH > sH) {
    throw new Error("设计稿尺寸大于截图，无法执行模板匹配");
  }

  const tCanvas = document.createElement("canvas");
  tCanvas.width = tW;
  tCanvas.height = tH;
  const tCtx = tCanvas.getContext("2d")!;
  tCtx.drawImage(templateImg, 0, 0);
  const tData = tCtx.getImageData(0, 0, tW, tH);

  const sCanvas = document.createElement("canvas");
  sCanvas.width = sW;
  sCanvas.height = sH;
  const sCtx = sCanvas.getContext("2d")!;
  sCtx.drawImage(sourceImg, 0, 0);
  const sData = sCtx.getImageData(0, 0, sW, sH);

  const templateMat = cv.matFromImageData(tData);
  const sourceMat = cv.matFromImageData(sData);

  const templateGray = new cv.Mat();
  const sourceGray = new cv.Mat();
  cv.cvtColor(templateMat, templateGray, cv.COLOR_RGBA2GRAY);
  cv.cvtColor(sourceMat, sourceGray, cv.COLOR_RGBA2GRAY);

  const result = new cv.Mat();
  cv.matchTemplate(sourceGray, templateGray, result, cv.TM_CCOEFF_NORMED);

  const { maxVal, maxLoc } = cv.minMaxLoc(result);

  templateMat.delete();
  sourceMat.delete();
  templateGray.delete();
  sourceGray.delete();
  result.delete();

  return {
    x: maxLoc.x,
    y: maxLoc.y,
    width: tW,
    height: tH,
    confidence: maxVal,
  };
}
