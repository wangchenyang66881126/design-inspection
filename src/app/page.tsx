"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { Scan } from "lucide-react";
import { useImageDiff } from "@/hooks/useImageDiff";
import { useAutoMatch } from "@/hooks/useAutoMatch";
import ImageUploader from "@/components/ImageUploader";
import ControlPanel from "@/components/ControlPanel";
import AutoMatchPanel from "@/components/AutoMatchPanel";
import InteractiveViewer from "@/components/InteractiveViewer";
import AnalysisReport from "@/components/AnalysisReport";
import AISuggestions from "@/components/AISuggestions";
import { analyzeDeviations, reanalyzeOneRegion } from "@/utils/deviationAnalysis";
import { extractTopRegionCrops } from "@/utils/regionCropUtils";
import type {
  CompareMode,
  Offset,
  HoverColorInfo,
  DeviationReport,
  RegionCrop,
  AutoMatchOverlay,
} from "@/types";

export default function HomePage() {
  const {
    baseline,
    actual,
    diffResult,
    isProcessing,
    baselineImageData,
    actualImageData,
    setBaselineFile,
    setActualFile,
    runDiff,
  } = useImageDiff();

  const autoMatch = useAutoMatch();

  const [mode, setMode] = useState<CompareMode>("diff");
  const [opacity, setOpacity] = useState(0.5);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [gapTolerance, setGapTolerance] = useState(3);
  const [hoverColor, setHoverColor] = useState<HoverColorInfo | null>(null);
  const [deviationReport, setDeviationReport] = useState<DeviationReport | null>(null);
  const [regionCrops, setRegionCrops] = useState<RegionCrop[]>([]);

  const hasImages = !!baseline.element && !!actual.element;

  // ========= 智能定位相关计算 =========

  const needsAutoMatch = useMemo(() => {
    if (!baseline.element || !actual.element) return false;
    const bArea = baseline.width * baseline.height;
    const aArea = actual.width * actual.height;
    return aArea > bArea * 1.5;
  }, [baseline, actual]);

  const effectiveCropRect = useMemo(() => {
    if (!autoMatch.matchResult || !actual.element) return undefined;
    const rect = autoMatch.matchResult.matchRect;
    return {
      x: Math.max(0, Math.min(actual.width - rect.width, rect.x + offset.x)),
      y: Math.max(0, Math.min(actual.height - rect.height, rect.y + offset.y)),
      width: rect.width,
      height: rect.height,
    };
  }, [autoMatch.matchResult, actual, offset]);

  const croppedActualUrl = useMemo(() => {
    if (!effectiveCropRect || !actual.element) return null;
    const canvas = document.createElement("canvas");
    canvas.width = effectiveCropRect.width;
    canvas.height = effectiveCropRect.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(
      actual.element,
      effectiveCropRect.x,
      effectiveCropRect.y,
      effectiveCropRect.width,
      effectiveCropRect.height,
      0,
      0,
      effectiveCropRect.width,
      effectiveCropRect.height
    );
    return canvas.toDataURL("image/png");
  }, [effectiveCropRect, actual.element]);

  const viewerActualUrl = autoMatch.matchResult ? croppedActualUrl : actual.url;

  const autoMatchOverlay = useMemo<AutoMatchOverlay | null>(() => {
    if (!autoMatch.matchResult || !actual.url || !effectiveCropRect) return null;
    return {
      confidence: autoMatch.matchResult.confidence,
      fullActualUrl: actual.url,
      fullActualWidth: actual.width,
      fullActualHeight: actual.height,
      highlightRect: effectiveCropRect,
    };
  }, [autoMatch.matchResult, actual, effectiveCropRect]);

  // ========= 自动检测 & 首次运行 =========

  useEffect(() => {
    if (!baseline.element || !actual.element) return;

    const bArea = baseline.width * baseline.height;
    const aArea = actual.width * actual.height;

    if (aArea > bArea * 1.5) {
      setOffset({ x: 0, y: 0 });
      autoMatch.runMatch(baseline.element, actual.element).then((result) => {
        if (result) {
          runDiff({ x: 0, y: 0 }, { gapTolerance }, result.matchRect);
        }
      });
    } else {
      autoMatch.clearMatch();
      runDiff({ x: 0, y: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseline.element, actual.element]);

  // ========= 偏差分析 & 区域裁切 =========

  useEffect(() => {
    if (
      !diffResult ||
      !diffResult.diffImageData ||
      !baselineImageData.current ||
      !actualImageData.current
    ) {
      setDeviationReport(null);
      setRegionCrops([]);
      return;
    }

    requestAnimationFrame(() => {
      const report = analyzeDeviations(
        baselineImageData.current!,
        actualImageData.current!,
        diffResult.diffImageData!,
        diffResult.boundingBoxes
      );
      setDeviationReport(report);

      const crops = extractTopRegionCrops(
        baselineImageData.current!,
        actualImageData.current!,
        diffResult.diffImageData!,
        diffResult.boundingBoxes,
        3
      );
      setRegionCrops(crops);
    });
  }, [diffResult, baselineImageData, actualImageData]);

  // ========= 事件处理 =========

  const handleRunDiff = useCallback(() => {
    if (effectiveCropRect) {
      runDiff({ x: 0, y: 0 }, { gapTolerance }, effectiveCropRect);
    } else {
      runDiff(offset, { gapTolerance });
    }
  }, [runDiff, offset, gapTolerance, effectiveCropRect]);

  const handleOffsetChange = useCallback(
    (newOffset: Offset) => {
      setOffset(newOffset);
      if (!hasImages) return;

      if (autoMatch.matchResult && actual.element) {
        const rect = autoMatch.matchResult.matchRect;
        const cropRect = {
          x: Math.max(0, Math.min(actual.width - rect.width, rect.x + newOffset.x)),
          y: Math.max(0, Math.min(actual.height - rect.height, rect.y + newOffset.y)),
          width: rect.width,
          height: rect.height,
        };
        runDiff({ x: 0, y: 0 }, { gapTolerance }, cropRect);
      } else {
        runDiff(newOffset, { gapTolerance });
      }
    },
    [hasImages, runDiff, gapTolerance, autoMatch.matchResult, actual]
  );

  const handleGapToleranceChange = useCallback(
    (val: number) => {
      setGapTolerance(val);
      if (!hasImages) return;

      if (effectiveCropRect) {
        runDiff({ x: 0, y: 0 }, { gapTolerance: val }, effectiveCropRect);
      } else {
        runDiff(offset, { gapTolerance: val });
      }
    },
    [hasImages, runDiff, offset, effectiveCropRect]
  );

  const handleRefreshRegion = useCallback(
    (regionIndex: number) => {
      if (
        !deviationReport ||
        !diffResult?.diffImageData ||
        !baselineImageData.current ||
        !actualImageData.current
      )
        return;

      const region = deviationReport.regions.find((r) => r.index === regionIndex);
      if (!region) return;

      const updated = reanalyzeOneRegion(
        baselineImageData.current,
        actualImageData.current,
        diffResult.diffImageData,
        region.box,
        region.index
      );

      setDeviationReport((prev) => {
        if (!prev) return prev;
        const newRegions = prev.regions.map((r) =>
          r.index === regionIndex ? updated : r
        );
        return { ...prev, regions: newRegions };
      });
    },
    [deviationReport, diffResult, baselineImageData, actualImageData]
  );

  const handleRerunMatch = useCallback(() => {
    if (baseline.element && actual.element) {
      setOffset({ x: 0, y: 0 });
      autoMatch.runMatch(baseline.element, actual.element).then((result) => {
        if (result) {
          runDiff({ x: 0, y: 0 }, { gapTolerance }, result.matchRect);
        }
      });
    }
  }, [baseline.element, actual.element, autoMatch, runDiff, gapTolerance]);

  // ========= 渲染 =========

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* 顶部导航 */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-[#2a2a3e] bg-[#0a0a0f]/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#5c7cfa] to-[#7c3aed] flex items-center justify-center">
            <Scan size={18} className="text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-[#e8e8f0] tracking-tight">PixelDiff</h1>
            <p className="text-[10px] text-[#9898b0]">视觉还原度对比工具</p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          {/* 智能定位状态徽标 */}
          {autoMatch.matchResult && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#5c7cfa]/10 border border-[#5c7cfa]/20">
              <div className="w-1.5 h-1.5 rounded-full bg-[#5c7cfa] animate-pulse" />
              <span className="text-[10px] text-[#5c7cfa]">智能定位</span>
            </div>
          )}

          {diffResult && (
            <>
              <div className="flex items-center gap-1.5">
                <div
                  className={`w-2 h-2 rounded-full ${
                    diffResult.matchPercentage >= 95
                      ? "bg-[#51cf66]"
                      : diffResult.matchPercentage >= 90
                      ? "bg-[#fcc419]"
                      : "bg-[#ff6b6b]"
                  }`}
                />
                <span className="text-[#9898b0]">匹配度</span>
                <span className="font-mono font-bold text-[#e8e8f0]">
                  {diffResult.matchPercentage.toFixed(1)}%
                </span>
              </div>
              <div className="text-[#9898b0]">
                差异{" "}
                <span className="font-mono text-[#ff6b6b]">
                  {diffResult.diffPixelCount.toLocaleString()}
                </span>{" "}
                px
              </div>
              <div className="text-[#9898b0]">
                热区{" "}
                <span className="font-mono text-[#fcc419]">
                  {diffResult.boundingBoxes.length}
                </span>
              </div>
            </>
          )}
        </div>
      </header>

      {/* 主体内容 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左侧控制栏 */}
        <aside className="w-[280px] flex-shrink-0 border-r border-[#2a2a3e] bg-[#0a0a0f] overflow-y-auto">
          <div className="p-4 flex flex-col gap-6">
            <div className="flex flex-col gap-4">
              <ImageUploader
                label="设计稿 (Baseline)"
                description="Figma / Sketch 导出的设计图"
                imageUrl={baseline.url}
                imageWidth={baseline.width}
                imageHeight={baseline.height}
                onFileSelect={setBaselineFile}
                accentColor="#5c7cfa"
              />
              <ImageUploader
                label="页面截图 (Actual)"
                description="浏览器截图或录屏截图"
                imageUrl={actual.url}
                imageWidth={actual.width}
                imageHeight={actual.height}
                onFileSelect={setActualFile}
                accentColor="#7c3aed"
              />
            </div>

            <div className="h-px bg-[#2a2a3e]" />

            {/* 智能定位面板 */}
            <AutoMatchPanel
              isActive={needsAutoMatch}
              isLoadingCv={autoMatch.isLoadingCv}
              isMatching={autoMatch.isMatching}
              matchResult={autoMatch.matchResult}
              error={autoMatch.error}
              actualUrl={actual.url}
              actualWidth={actual.width}
              actualHeight={actual.height}
              adjustOffset={offset}
              onRerun={handleRerunMatch}
            />

            {needsAutoMatch && <div className="h-px bg-[#2a2a3e]" />}

            <ControlPanel
              mode={mode}
              onModeChange={setMode}
              opacity={opacity}
              onOpacityChange={setOpacity}
              offset={offset}
              onOffsetChange={handleOffsetChange}
              gapTolerance={gapTolerance}
              onGapToleranceChange={handleGapToleranceChange}
              onRunDiff={handleRunDiff}
              isProcessing={isProcessing}
              hasImages={hasImages}
            />
          </div>
        </aside>

        {/* 中间查看器 */}
        <main className="flex-1 flex flex-col p-4 min-w-0 overflow-hidden">
          <InteractiveViewer
            mode={mode}
            baselineUrl={baseline.url}
            actualUrl={viewerActualUrl}
            diffResult={diffResult}
            opacity={opacity}
            baselineImageData={baselineImageData}
            actualImageData={actualImageData}
            onHoverColor={setHoverColor}
            autoMatchOverlay={autoMatchOverlay}
          />
        </main>

        {/* 右侧报告栏 */}
        <aside className="w-[280px] flex-shrink-0 border-l border-[#2a2a3e] bg-[#0a0a0f] overflow-y-auto scrollbar-thin">
          <div className="p-4 pb-12 flex flex-col gap-6">
            <div>
              <h2 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider mb-4">
                分析报告
              </h2>
              <AnalysisReport
                diffResult={diffResult}
                hoverColor={hoverColor}
                isProcessing={isProcessing}
                deviationReport={deviationReport}
                onRefreshRegion={handleRefreshRegion}
              />
            </div>

            {diffResult && <div className="h-px bg-[#2a2a3e]" />}

            {diffResult && (
              <AISuggestions
                regionCrops={regionCrops}
                hasData={regionCrops.length > 0}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
