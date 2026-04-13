"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import pixelmatch from "pixelmatch";
import type { ImageData as AppImageData, Offset, DiffResult, DiffOptions } from "@/types";
import {
  loadImageFromFile,
  imageToPixelData,
  imageDataToDataUrl,
  extractBoundingBoxes,
} from "@/utils/imageUtils";

const DEFAULT_OPTIONS: DiffOptions = {
  threshold: 0.1,
  includeAA: false,
  diffColor: [255, 0, 255],
  gapTolerance: 3,
};

/** 裁切区域（用于智能定位模式） */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface UseImageDiffReturn {
  baseline: AppImageData;
  actual: AppImageData;
  diffResult: DiffResult | null;
  isProcessing: boolean;
  /** 基准图的原始像素数据（用于颜色拾取） */
  baselineImageData: React.RefObject<globalThis.ImageData | null>;
  /** 实际截图的原始像素数据（用于颜色拾取） */
  actualImageData: React.RefObject<globalThis.ImageData | null>;
  setBaselineFile: (file: File) => Promise<void>;
  setActualFile: (file: File) => Promise<void>;
  runDiff: (offset: Offset, options?: Partial<DiffOptions>, cropRect?: CropRect) => void;
}

export function useImageDiff(): UseImageDiffReturn {
  const [baseline, setBaseline] = useState<AppImageData>({
    file: null, url: null, element: null, width: 0, height: 0,
  });
  const [actual, setActual] = useState<AppImageData>({
    file: null, url: null, element: null, width: 0, height: 0,
  });
  const [diffResult, setDiffResult] = useState<DiffResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const baselineImageData = useRef<globalThis.ImageData | null>(null);
  const actualImageData = useRef<globalThis.ImageData | null>(null);

  const setBaselineFile = useCallback(async (file: File) => {
    const img = await loadImageFromFile(file);
    const url = URL.createObjectURL(file);
    setBaseline({
      file,
      url,
      element: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
    });
    setDiffResult(null);
  }, []);

  const setActualFile = useCallback(async (file: File) => {
    const img = await loadImageFromFile(file);
    const url = URL.createObjectURL(file);
    setActual({
      file,
      url,
      element: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
    });
    setDiffResult(null);
  }, []);

  /**
   * 执行像素级比对
   *
   * 两种模式：
   * A. 全图模式 (cropRect 未传入) — 统一画布为两张图的最大宽高
   * B. 智能定位模式 (cropRect 已传入) — 从全图裁切匹配区域，与设计稿同尺寸比对
   */
  const runDiff = useCallback(
    (offset: Offset, options?: Partial<DiffOptions>, cropRect?: CropRect) => {
      if (!baseline.element || !actual.element) return;

      setIsProcessing(true);

      requestAnimationFrame(() => {
        try {
          const opts = { ...DEFAULT_OPTIONS, ...options };
          const bImg = baseline.element!;
          const aImg = actual.element!;

          let canvasWidth: number;
          let canvasHeight: number;
          let baselinePixels: ImageData;
          let actualPixels: ImageData;

          if (cropRect) {
            // --- 智能定位模式 ---
            canvasWidth = bImg.naturalWidth;
            canvasHeight = bImg.naturalHeight;

            baselinePixels = imageToPixelData(bImg, canvasWidth, canvasHeight, 0, 0);

            const cropCanvas = document.createElement("canvas");
            cropCanvas.width = canvasWidth;
            cropCanvas.height = canvasHeight;
            const cropCtx = cropCanvas.getContext("2d")!;
            cropCtx.clearRect(0, 0, canvasWidth, canvasHeight);
            cropCtx.drawImage(
              aImg,
              cropRect.x, cropRect.y, cropRect.width, cropRect.height,
              0, 0, canvasWidth, canvasHeight
            );
            actualPixels = cropCtx.getImageData(0, 0, canvasWidth, canvasHeight);
          } else {
            // --- 全图模式 ---
            canvasWidth = Math.max(bImg.naturalWidth, aImg.naturalWidth + Math.abs(offset.x));
            canvasHeight = Math.max(bImg.naturalHeight, aImg.naturalHeight + Math.abs(offset.y));

            baselinePixels = imageToPixelData(bImg, canvasWidth, canvasHeight, 0, 0);
            actualPixels = imageToPixelData(aImg, canvasWidth, canvasHeight, offset.x, offset.y);
          }

          baselineImageData.current = baselinePixels;
          actualImageData.current = actualPixels;

          const diffOutput = new ImageData(canvasWidth, canvasHeight);
          const pixelmatchThreshold = 0.01 + (opts.gapTolerance - 1) * 0.02;

          const diffPixelCount = pixelmatch(
            baselinePixels.data,
            actualPixels.data,
            diffOutput.data,
            canvasWidth,
            canvasHeight,
            {
              threshold: pixelmatchThreshold,
              includeAA: opts.includeAA,
              diffColor: opts.diffColor,
              diffColorAlt: [0, 200, 255],
              alpha: 0.1,
            }
          );

          const totalPixels = canvasWidth * canvasHeight;
          const matchPercentage = (1 - diffPixelCount / totalPixels) * 100;

          const boundingBoxes = extractBoundingBoxes(diffOutput, opts.gapTolerance);
          const diffDataUrl = imageDataToDataUrl(diffOutput);

          setDiffResult({
            diffImageData: diffOutput,
            diffDataUrl,
            diffPixelCount,
            totalPixels,
            matchPercentage: Math.round(matchPercentage * 100) / 100,
            boundingBoxes,
            canvasWidth,
            canvasHeight,
          });
        } catch (err) {
          console.error("比对过程出错:", err);
        } finally {
          setIsProcessing(false);
        }
      });
    },
    [baseline.element, actual.element]
  );

  return {
    baseline,
    actual,
    diffResult,
    isProcessing,
    baselineImageData,
    actualImageData,
    setBaselineFile,
    setActualFile,
    runDiff,
  };
}
