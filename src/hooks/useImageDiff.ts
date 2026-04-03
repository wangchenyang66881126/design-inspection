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
  runDiff: (offset: Offset, options?: Partial<DiffOptions>) => void;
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
   * 核心流程：
   * 1. 统一画布尺寸为两张图的最大宽高
   * 2. 将两张图分别绘制到同尺寸的离屏 Canvas，应用偏移量
   * 3. 调用 pixelmatch 逐像素比对，生成差异图
   * 4. 提取差异热区、计算匹配度
   */
  const runDiff = useCallback(
    (offset: Offset, options?: Partial<DiffOptions>) => {
      if (!baseline.element || !actual.element) return;

      setIsProcessing(true);

      // 使用 requestAnimationFrame 避免阻塞 UI
      requestAnimationFrame(() => {
        try {
          const opts = { ...DEFAULT_OPTIONS, ...options };
          const bImg = baseline.element!;
          const aImg = actual.element!;

          // 画布尺寸取两图的最大值，确保不丢失任何区域
          const canvasWidth = Math.max(bImg.naturalWidth, aImg.naturalWidth + Math.abs(offset.x));
          const canvasHeight = Math.max(bImg.naturalHeight, aImg.naturalHeight + Math.abs(offset.y));

          // 将基准图绘制到画布（固定在原点）
          const baselinePixels = imageToPixelData(bImg, canvasWidth, canvasHeight, 0, 0);
          // 实际截图应用偏移量
          const actualPixels = imageToPixelData(aImg, canvasWidth, canvasHeight, offset.x, offset.y);

          // 存储原始像素数据，供颜色拾取使用
          baselineImageData.current = baselinePixels;
          actualImageData.current = actualPixels;

          // 创建输出差异图的缓冲区
          const diffOutput = new ImageData(canvasWidth, canvasHeight);

          // 由 gapTolerance (1-10) 映射 pixelmatch 的颜色容差 (0.01 ~ 0.2)
          // 小容差 = 严格检测更多差异像素，大容差 = 忽略微小色差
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
          const matchPercentage = ((1 - diffPixelCount / totalPixels) * 100);

          // 传入 gapTolerance 控制热区分割粒度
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

  // 两张图都上传后自动执行首次比对
  useEffect(() => {
    if (baseline.element && actual.element) {
      runDiff({ x: 0, y: 0 });
    }
  }, [baseline.element, actual.element, runDiff]);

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
