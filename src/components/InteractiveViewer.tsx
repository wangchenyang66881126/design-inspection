"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { TransformWrapper, TransformComponent, useTransformContext } from "react-zoom-pan-pinch";
import { ZoomIn, ZoomOut, Maximize, RotateCcw } from "lucide-react";
import type { CompareMode, DiffResult, HoverColorInfo, AutoMatchOverlay } from "@/types";
import { getPixelColor } from "@/utils/imageUtils";

/** 缩放百分比显示组件，必须在 TransformWrapper 内部使用 */
function ZoomDisplay() {
  const ctx = useTransformContext();
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const interval = setInterval(() => {
      setScale(ctx.transformState.scale);
    }, 100);
    return () => clearInterval(interval);
  }, [ctx]);
  return (
    <span className="text-xs text-[#9898b0] font-mono w-14 text-center">
      {Math.round(scale * 100)}%
    </span>
  );
}

interface InteractiveViewerProps {
  mode: CompareMode;
  baselineUrl: string | null;
  actualUrl: string | null;
  diffResult: DiffResult | null;
  opacity: number;
  baselineImageData: React.RefObject<globalThis.ImageData | null>;
  actualImageData: React.RefObject<globalThis.ImageData | null>;
  onHoverColor: (info: HoverColorInfo | null) => void;
  autoMatchOverlay?: AutoMatchOverlay | null;
}

export default function InteractiveViewer({
  mode,
  baselineUrl,
  actualUrl,
  diffResult,
  opacity,
  baselineImageData,
  actualImageData,
  onHoverColor,
  autoMatchOverlay,
}: InteractiveViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [swipePosition, setSwipePosition] = useState(50);
  const [isDraggingSwipe, setIsDraggingSwipe] = useState(false);

  const hasContent = baselineUrl && actualUrl;

  /**
   * 扫描模式：拖拽分割线
   * 将鼠标 X 坐标转换为容器内的百分比位置
   */
  const handleSwipeMove = useCallback(
    (e: MouseEvent | React.MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      setSwipePosition(Math.max(0, Math.min(100, x)));
    },
    []
  );

  useEffect(() => {
    if (!isDraggingSwipe) return;
    const handleMove = (e: MouseEvent) => handleSwipeMove(e);
    const handleUp = () => setIsDraggingSwipe(false);
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [isDraggingSwipe, handleSwipeMove]);

  /**
   * 鼠标悬浮取色
   * 根据鼠标在图片上的实际像素坐标，从原始 ImageData 中读取 RGB
   */
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!baselineImageData.current || !actualImageData.current) return;
      const target = e.currentTarget;
      const rect = target.getBoundingClientRect();
      const img = target.querySelector("img");
      if (!img) return;

      const imgRect = img.getBoundingClientRect();
      // 计算鼠标在图片内的相对坐标
      const scaleX = baselineImageData.current.width / imgRect.width;
      const scaleY = baselineImageData.current.height / imgRect.height;
      const x = Math.floor((e.clientX - imgRect.left) * scaleX);
      const y = Math.floor((e.clientY - imgRect.top) * scaleY);

      const baseColor = getPixelColor(baselineImageData.current, x, y);
      const actualColor = getPixelColor(actualImageData.current, x, y);

      let isDiff = false;
      if (diffResult?.diffImageData) {
        const diffColor = getPixelColor(diffResult.diffImageData, x, y);
        // 差异像素判断：alpha > 0 且非纯黑
        isDiff = diffColor !== null && diffColor.a > 0 && (diffColor.r > 10 || diffColor.g > 10 || diffColor.b > 10);
      }

      onHoverColor({ x, y, baseline: baseColor, actual: actualColor, isDiff });
    },
    [baselineImageData, actualImageData, diffResult, onHoverColor]
  );

  const handleMouseLeave = useCallback(() => {
    onHoverColor(null);
  }, [onHoverColor]);

  if (!hasContent) {
    return (
      <div className="flex-1 flex items-center justify-center rounded-2xl bg-[#12121a] border border-[#2a2a3e]">
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#1a1a2e] flex items-center justify-center mx-auto mb-4">
            <Maximize size={28} className="text-[#9898b0]" />
          </div>
          <p className="text-[#9898b0] text-sm">请上传设计稿和截图以开始对比</p>
          <p className="text-[#9898b0]/60 text-xs mt-1">支持缩放、平移、拖拽操作</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col rounded-2xl bg-[#12121a] border border-[#2a2a3e] overflow-hidden [&>div]:flex [&>div]:flex-col [&>div]:flex-1 [&>div]:min-h-0">
      <TransformWrapper
        initialScale={1}
        minScale={0.05}
        maxScale={30}
        centerOnInit
        wheel={{ step: 0.15 }}
        doubleClick={{ mode: "zoomIn", step: 3 }}
        panning={{ disabled: mode === "swipe" && isDraggingSwipe }}
      >
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            <div className="flex items-center justify-between px-4 py-2 border-b border-[#2a2a3e] bg-[#0a0a0f]/50">
              <div className="flex items-center gap-1">
                <button onClick={() => zoomOut()} className="p-1.5 rounded-lg hover:bg-[#1a1a2e] text-[#9898b0] hover:text-[#e8e8f0] transition-colors">
                  <ZoomOut size={16} />
                </button>
                <ZoomDisplay />
                <button onClick={() => zoomIn()} className="p-1.5 rounded-lg hover:bg-[#1a1a2e] text-[#9898b0] hover:text-[#e8e8f0] transition-colors">
                  <ZoomIn size={16} />
                </button>
                <div className="w-px h-4 bg-[#2a2a3e] mx-1" />
                <button onClick={() => resetTransform()} className="p-1.5 rounded-lg hover:bg-[#1a1a2e] text-[#9898b0] hover:text-[#e8e8f0] transition-colors">
                  <RotateCcw size={16} />
                </button>
              </div>
              <span className="text-[10px] text-[#9898b0]">
                滚轮缩放 · 拖拽平移 · 双击放大
              </span>
            </div>

            <div
              ref={containerRef}
              className="flex-1 overflow-hidden pixel-grid relative"
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
            >
              <TransformComponent
                wrapperStyle={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
                contentStyle={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
              >
                {/* 叠加模式：两张图重叠，通过透明度混合 */}
                {mode === "overlay" && (
                  <div className="relative inline-block">
                    <img
                      src={baselineUrl}
                      alt="设计稿"
                      className="block"
                      style={{ imageRendering: "pixelated" }}
                      draggable={false}
                    />
                    <img
                      src={actualUrl}
                      alt="截图"
                      className="absolute top-0 left-0 w-full h-full"
                      style={{ opacity, imageRendering: "pixelated" }}
                      draggable={false}
                    />
                  </div>
                )}

                {/* 差异高亮模式：底图 + 差异图层 */}
                {mode === "diff" && (
                  <div className="relative inline-block">
                    <img
                      src={baselineUrl}
                      alt="设计稿"
                      className="block"
                      style={{ imageRendering: "pixelated" }}
                      draggable={false}
                    />
                    {diffResult?.diffDataUrl && (
                      <img
                        src={diffResult.diffDataUrl}
                        alt="差异"
                        className="absolute top-0 left-0 w-full h-full"
                        style={{ imageRendering: "pixelated", mixBlendMode: "screen" }}
                        draggable={false}
                      />
                    )}
                    {/* 差异热区标注框 */}
                    {diffResult?.boundingBoxes.map((box, i) => (
                      <div
                        key={i}
                        className="absolute border-2 border-[#ff00ff] rounded-sm pointer-events-none"
                        style={{
                          left: `${(box.x / (diffResult.canvasWidth || 1)) * 100}%`,
                          top: `${(box.y / (diffResult.canvasHeight || 1)) * 100}%`,
                          width: `${(box.width / (diffResult.canvasWidth || 1)) * 100}%`,
                          height: `${(box.height / (diffResult.canvasHeight || 1)) * 100}%`,
                        }}
                      >
                        <span className="absolute -top-5 left-0 text-[9px] bg-[#ff00ff] text-white px-1 rounded whitespace-nowrap">
                          #{i + 1} · {box.diffPixelCount}px
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* 扫描模式：左右分割，中间滑块 */}
                {mode === "swipe" && (
                  <div
                    className="relative inline-block select-none"
                    style={{ cursor: isDraggingSwipe ? "col-resize" : "default" }}
                  >
                    {/* 右侧：截图（底层，完整显示） */}
                    <img
                      src={actualUrl}
                      alt="截图"
                      className="block"
                      style={{ imageRendering: "pixelated" }}
                      draggable={false}
                    />
                    {/* 左侧：设计稿（上层，通过 clip 裁切） */}
                    <div
                      className="absolute top-0 left-0 w-full h-full overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - swipePosition}% 0 0)` }}
                    >
                      <img
                        src={baselineUrl}
                        alt="设计稿"
                        className="block w-full h-full"
                        style={{ imageRendering: "pixelated" }}
                        draggable={false}
                      />
                    </div>
                    {/* 分割线和拖拽手柄 */}
                    <div
                      className="absolute top-0 bottom-0 cursor-col-resize z-10"
                      style={{ left: `${swipePosition}%`, transform: "translateX(-50%)" }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setIsDraggingSwipe(true);
                      }}
                    >
                      <div className="w-0.5 h-full bg-white shadow-lg shadow-black/50" />
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white shadow-xl flex items-center justify-center">
                        <div className="flex gap-0.5">
                          <div className="w-0.5 h-3 bg-gray-400 rounded-full" />
                          <div className="w-0.5 h-3 bg-gray-400 rounded-full" />
                        </div>
                      </div>
                    </div>
                    {/* 标签 */}
                    <div className="absolute top-3 left-3 px-2 py-1 rounded-md text-[10px] bg-black/70 backdrop-blur-sm text-white">
                      设计稿
                    </div>
                    <div className="absolute top-3 right-3 px-2 py-1 rounded-md text-[10px] bg-black/70 backdrop-blur-sm text-white">
                      截图
                    </div>
                  </div>
                )}
              </TransformComponent>

              {/* 智能定位迷你地图 */}
              {autoMatchOverlay && (
                <div className="absolute bottom-3 right-3 w-44 bg-[#0a0a0f]/90 rounded-lg border border-[#2a2a3e] overflow-hidden z-20 backdrop-blur-sm shadow-xl">
                  <div className="relative">
                    <img
                      src={autoMatchOverlay.fullActualUrl}
                      alt="全图"
                      className="w-full opacity-50"
                      draggable={false}
                    />
                    <div
                      className="absolute border-2 border-[#5c7cfa] bg-[#5c7cfa]/15 rounded-sm pointer-events-none"
                      style={{
                        left: `${(autoMatchOverlay.highlightRect.x / autoMatchOverlay.fullActualWidth) * 100}%`,
                        top: `${(autoMatchOverlay.highlightRect.y / autoMatchOverlay.fullActualHeight) * 100}%`,
                        width: `${(autoMatchOverlay.highlightRect.width / autoMatchOverlay.fullActualWidth) * 100}%`,
                        height: `${(autoMatchOverlay.highlightRect.height / autoMatchOverlay.fullActualHeight) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="px-2 py-1 text-[9px] text-[#9898b0] text-center">
                    全图定位 · 置信度 {(autoMatchOverlay.confidence * 100).toFixed(0)}%
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </TransformWrapper>
    </div>
  );
}
