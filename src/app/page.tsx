"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { Scan } from "lucide-react";
import { useImageDiff } from "@/hooks/useImageDiff";
import ImageUploader from "@/components/ImageUploader";
import ControlPanel from "@/components/ControlPanel";
import InteractiveViewer from "@/components/InteractiveViewer";
import AnalysisReport from "@/components/AnalysisReport";
import AISuggestions from "@/components/AISuggestions";
import { analyzeDeviations, reanalyzeOneRegion } from "@/utils/deviationAnalysis";
import { extractTopRegionCrops } from "@/utils/regionCropUtils";
import type { CompareMode, Offset, HoverColorInfo, DeviationReport, RegionCrop } from "@/types";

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

  const [mode, setMode] = useState<CompareMode>("diff");
  const [opacity, setOpacity] = useState(0.5);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [gapTolerance, setGapTolerance] = useState(3);
  const [hoverColor, setHoverColor] = useState<HoverColorInfo | null>(null);
  const [deviationReport, setDeviationReport] = useState<DeviationReport | null>(null);
  const [regionCrops, setRegionCrops] = useState<RegionCrop[]>([]);

  const hasImages = !!baseline.element && !!actual.element;

  /**
   * 当 diffResult 更新时，自动执行偏差分析和区域裁切
   * 这些是纯客户端计算，不涉及网络请求
   */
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

    // 在 rAF 中执行避免阻塞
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

  const handleRunDiff = useCallback(() => {
    runDiff(offset, { gapTolerance });
  }, [runDiff, offset, gapTolerance]);

  const handleOffsetChange = useCallback(
    (newOffset: Offset) => {
      setOffset(newOffset);
      if (hasImages) {
        runDiff(newOffset, { gapTolerance });
      }
    },
    [hasImages, runDiff, gapTolerance]
  );

  const handleGapToleranceChange = useCallback(
    (val: number) => {
      setGapTolerance(val);
      if (hasImages) {
        runDiff(offset, { gapTolerance: val });
      }
    },
    [hasImages, runDiff, offset]
  );

  const handleRefreshRegion = useCallback(
    (regionIndex: number) => {
      if (
        !deviationReport ||
        !diffResult?.diffImageData ||
        !baselineImageData.current ||
        !actualImageData.current
      ) return;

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
        {diffResult && (
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <div className={`w-2 h-2 rounded-full ${diffResult.matchPercentage >= 95 ? "bg-[#51cf66]" : diffResult.matchPercentage >= 90 ? "bg-[#fcc419]" : "bg-[#ff6b6b]"}`} />
              <span className="text-[#9898b0]">匹配度</span>
              <span className="font-mono font-bold text-[#e8e8f0]">{diffResult.matchPercentage.toFixed(1)}%</span>
            </div>
            <div className="text-[#9898b0]">
              差异 <span className="font-mono text-[#ff6b6b]">{diffResult.diffPixelCount.toLocaleString()}</span> px
            </div>
            <div className="text-[#9898b0]">
              热区 <span className="font-mono text-[#fcc419]">{diffResult.boundingBoxes.length}</span>
            </div>
          </div>
        )}
      </header>

      {/* 主体内容：三栏各自独立滚动，互不影响高度 */}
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

        {/* 中间查看器：独立滚动，不受左右栏内容高度影响 */}
        <main className="flex-1 flex flex-col p-4 min-w-0 overflow-hidden">
          <InteractiveViewer
            mode={mode}
            baselineUrl={baseline.url}
            actualUrl={actual.url}
            diffResult={diffResult}
            opacity={opacity}
            baselineImageData={baselineImageData}
            actualImageData={actualImageData}
            onHoverColor={setHoverColor}
          />
        </main>

        {/* 右侧报告栏：分析报告 + AI 建议 */}
        <aside className="w-[280px] flex-shrink-0 border-l border-[#2a2a3e] bg-[#0a0a0f] overflow-y-auto scrollbar-thin">
          <div className="p-4 pb-12 flex flex-col gap-6">
            {/* 分析报告区 */}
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

            {/* 分割线 */}
            {diffResult && <div className="h-px bg-[#2a2a3e]" />}

            {/* AI 智能建议区 */}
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
