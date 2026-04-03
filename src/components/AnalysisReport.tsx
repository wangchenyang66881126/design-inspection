"use client";

import { useState, useCallback } from "react";
import {
  CheckCircle,
  AlertTriangle,
  XCircle,
  Target,
  Crosshair,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  TrendingDown,
  Move,
  Ruler,
  Wrench,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";
import type { DiffResult, HoverColorInfo, DeviationReport, RegionAnalysis, FixSuggestion } from "@/types";

interface AnalysisReportProps {
  diffResult: DiffResult | null;
  hoverColor: HoverColorInfo | null;
  isProcessing: boolean;
  deviationReport: DeviationReport | null;
  onRefreshRegion?: (regionIndex: number) => void;
}

// ============================================================
// 子组件：匹配度徽章
// ============================================================
function MatchBadge({ percentage }: { percentage: number }) {
  let color: string, bg: string, icon: React.ReactNode, label: string;
  if (percentage >= 99) {
    color = "#51cf66"; bg = "#51cf6615"; icon = <CheckCircle size={16} />; label = "完美还原";
  } else if (percentage >= 95) {
    color = "#51cf66"; bg = "#51cf6615"; icon = <CheckCircle size={16} />; label = "优秀";
  } else if (percentage >= 90) {
    color = "#fcc419"; bg = "#fcc41915"; icon = <AlertTriangle size={16} />; label = "需改进";
  } else {
    color = "#ff6b6b"; bg = "#ff6b6b15"; icon = <XCircle size={16} />; label = "差异较大";
  }

  return (
    <div className="text-center">
      <div
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium mb-3"
        style={{ color, backgroundColor: bg }}
      >
        {icon}
        {label}
      </div>
      <div className="text-4xl font-bold font-mono" style={{ color }}>
        {percentage.toFixed(1)}%
      </div>
      <div className="text-xs text-[#9898b0] mt-1">整体匹配度</div>
    </div>
  );
}

// ============================================================
// 子组件：颜色色块
// ============================================================
function ColorSwatch({ color, label }: { color: { r: number; g: number; b: number; a: number } | null; label: string }) {
  if (!color) return null;
  const hex = `#${color.r.toString(16).padStart(2, "0")}${color.g.toString(16).padStart(2, "0")}${color.b.toString(16).padStart(2, "0")}`;

  return (
    <div className="flex items-center gap-2">
      <div
        className="w-6 h-6 rounded border border-[#2a2a3e] flex-shrink-0"
        style={{ backgroundColor: `rgba(${color.r},${color.g},${color.b},${color.a / 255})` }}
      />
      <div className="min-w-0">
        <div className="text-[10px] text-[#9898b0]">{label}</div>
        <div className="text-xs font-mono text-[#e8e8f0]">{hex.toUpperCase()}</div>
        <div className="text-[10px] font-mono text-[#9898b0]">
          rgb({color.r}, {color.g}, {color.b})
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 子组件：严重程度进度条
// ============================================================
function SeverityBar({ severity }: { severity: number }) {
  const pct = Math.round(severity * 100);
  const color = severity > 0.6 ? "#ff6b6b" : severity > 0.3 ? "#fcc419" : "#51cf66";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-[#2a2a3e] rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <span className="text-[10px] font-mono" style={{ color }}>{pct}%</span>
    </div>
  );
}

// ============================================================
// 子组件：单个区域详细偏差分析卡片
// ============================================================
function FixCssBlock({ css }: { css: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative mt-1.5">
      <pre className="text-[10px] font-mono bg-[#0a0a0f] rounded-lg p-2 text-[#a78bfa] overflow-x-auto whitespace-pre-wrap leading-relaxed">
        {css}
      </pre>
      <button
        onClick={() => { navigator.clipboard.writeText(css); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
        className="absolute top-1 right-1 p-1 rounded hover:bg-[#1a1a2e] text-[#9898b0] hover:text-[#e8e8f0] transition-colors"
      >
        {copied ? <Check size={10} className="text-[#51cf66]" /> : <Copy size={10} />}
      </button>
    </div>
  );
}

function FixCard({ fix }: { fix: FixSuggestion }) {
  const colorMap = { position: "#5c7cfa", size: "#a78bfa", color: "#fcc419", general: "#9898b0" };
  const color = colorMap[fix.type];
  return (
    <div className="p-2 rounded-lg bg-[#0a0a0f] border border-[#2a2a3e]">
      <div className="flex items-center gap-1.5 mb-1">
        <Wrench size={10} style={{ color }} />
        <span className="text-[10px] font-bold" style={{ color }}>{fix.label}</span>
        <span className="text-[8px] text-[#9898b0] ml-auto font-mono">{Math.round(fix.confidence * 100)}%</span>
      </div>
      <p className="text-[10px] text-[#e8e8f0] leading-relaxed">{fix.description}</p>
      {fix.css && <FixCssBlock css={fix.css} />}
    </div>
  );
}

function RegionDetailCard({
  region,
  onRefresh,
}: {
  region: RegionAnalysis;
  onRefresh?: (regionIndex: number) => void;
}) {
  const [expanded, setExpanded] = useState(region.suggestedFixes.length > 0);
  const [refreshing, setRefreshing] = useState(false);

  const hasOffset = region.measuredOffset && (region.measuredOffset.dx !== 0 || region.measuredOffset.dy !== 0);

  const handleRefresh = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    requestAnimationFrame(() => {
      onRefresh(region.index);
      setRefreshing(false);
    });
  }, [onRefresh, region.index, refreshing]);

  return (
    <div className="bg-[#12121a] border border-[#2a2a3e] rounded-xl overflow-hidden hover:border-[#3a3a5e] transition-colors">
      <div className="flex items-start gap-2 p-2.5">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-start gap-2 flex-1 min-w-0 text-left"
        >
          <div className="w-5 h-5 rounded bg-[#ff00ff]/20 text-[#ff00ff] text-[10px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">
            {region.index + 1}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-mono text-[#e8e8f0]">
              ({region.box.x}, {region.box.y}) {region.box.width}×{region.box.height}
            </div>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span className="text-[10px] text-[#9898b0]">{region.box.diffPixelCount.toLocaleString()} px</span>
              {hasOffset && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#5c7cfa]/15 text-[#5c7cfa] font-mono font-bold">
                  {region.measuredOffset!.dx !== 0 && `X${region.measuredOffset!.dx > 0 ? "+" : ""}${region.measuredOffset!.dx}`}
                  {region.measuredOffset!.dx !== 0 && region.measuredOffset!.dy !== 0 && " "}
                  {region.measuredOffset!.dy !== 0 && `Y${region.measuredOffset!.dy > 0 ? "+" : ""}${region.measuredOffset!.dy}`}
                </span>
              )}
              {region.suggestedFixes.length > 0 && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#51cf66]/15 text-[#51cf66]">
                  {region.suggestedFixes.length} 条建议
                </span>
              )}
            </div>
            <div className="mt-1">
              <SeverityBar severity={region.severity} />
            </div>
          </div>
          <div className="text-[#9898b0] flex-shrink-0">
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </div>
        </button>
        {/* 刷新复核按钮 */}
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          title="精确复核：用全像素扫描重新检测该区域偏移"
          className="p-1.5 rounded-lg hover:bg-[#1a1a2e] text-[#9898b0] hover:text-[#5c7cfa] transition-colors flex-shrink-0 disabled:opacity-40"
        >
          <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} />
        </button>
      </div>

      {expanded && (
        <div className="px-2.5 pb-2.5 flex flex-col gap-2 border-t border-[#2a2a3e] pt-2.5">
          {/* ★ 修复建议（最重要，放最前面） */}
          {region.suggestedFixes.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <Wrench size={10} className="text-[#51cf66]" />
                <span className="text-[10px] font-semibold text-[#51cf66] uppercase">修复建议</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {region.suggestedFixes.map((fix, i) => <FixCard key={i} fix={fix} />)}
              </div>
            </div>
          )}

          {/* 位置偏差 */}
          {region.positionDeviation && (
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <Move size={10} className="text-[#5c7cfa]" />
                <span className="text-[10px] font-semibold text-[#9898b0] uppercase">位置偏差</span>
              </div>
              <p className="text-[11px] text-[#5c7cfa] leading-relaxed pl-2.5">{region.positionDeviation}</p>
            </div>
          )}

          {/* 颜色偏差 */}
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <div className="w-1 h-1 rounded-full bg-[#fcc419]" />
              <span className="text-[10px] font-semibold text-[#9898b0] uppercase">颜色偏差</span>
            </div>
            <p className="text-[11px] text-[#e8e8f0] leading-relaxed pl-2.5">{region.colorDeviation}</p>
            {region.baselineColors.length > 0 && region.actualColors.length > 0 && (
              <div className="flex items-center gap-2 mt-2 pl-2.5">
                <div className="flex gap-0.5">
                  {region.baselineColors.slice(0, 3).map((c, i) => (
                    <div key={i} className="flex flex-col items-center">
                      <div className="w-5 h-5 rounded border border-[#2a2a3e]" style={{ backgroundColor: c.hex }} title={c.hex} />
                      <span className="text-[8px] text-[#9898b0] font-mono mt-0.5">{Math.round(c.frequency * 100)}%</span>
                    </div>
                  ))}
                </div>
                <ArrowRight size={10} className="text-[#9898b0]" />
                <div className="flex gap-0.5">
                  {region.actualColors.slice(0, 3).map((c, i) => (
                    <div key={i} className="flex flex-col items-center">
                      <div className="w-5 h-5 rounded border border-[#2a2a3e]" style={{ backgroundColor: c.hex }} title={c.hex} />
                      <span className="text-[8px] text-[#9898b0] font-mono mt-0.5">{Math.round(c.frequency * 100)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 尺寸偏差 */}
          {region.sizeDeviation && (
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <Ruler size={10} className="text-[#a78bfa]" />
                <span className="text-[10px] font-semibold text-[#9898b0] uppercase">尺寸偏差</span>
              </div>
              <p className="text-[11px] text-[#a78bfa] leading-relaxed pl-2.5">{region.sizeDeviation}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================
// 主组件
// ============================================================
export default function AnalysisReport({
  diffResult,
  hoverColor,
  isProcessing,
  deviationReport,
  onRefreshRegion,
}: AnalysisReportProps) {
  if (isProcessing) {
    return (
      <div className="flex flex-col items-center justify-center py-8">
        <div className="w-8 h-8 border-2 border-[#5c7cfa] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-[#9898b0] mt-3">正在分析差异...</p>
      </div>
    );
  }

  if (!diffResult) {
    return (
      <div className="text-center py-8">
        <Target size={28} className="text-[#9898b0] mx-auto mb-3" />
        <p className="text-sm text-[#9898b0]">上传图片后自动生成报告</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* ===== 基础数据看板 ===== */}
      <MatchBadge percentage={diffResult.matchPercentage} />

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-[#12121a] rounded-xl p-3 border border-[#2a2a3e]">
          <div className="text-lg font-bold font-mono text-[#ff6b6b]">
            {diffResult.diffPixelCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#9898b0]">差异像素</div>
        </div>
        <div className="bg-[#12121a] rounded-xl p-3 border border-[#2a2a3e]">
          <div className="text-lg font-bold font-mono text-[#e8e8f0]">
            {diffResult.totalPixels.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#9898b0]">总像素数</div>
        </div>
        <div className="bg-[#12121a] rounded-xl p-3 border border-[#2a2a3e]">
          <div className="text-lg font-bold font-mono text-[#fcc419]">
            {diffResult.boundingBoxes.length}
          </div>
          <div className="text-[10px] text-[#9898b0]">差异热区</div>
        </div>
        <div className="bg-[#12121a] rounded-xl p-3 border border-[#2a2a3e]">
          <div className="text-lg font-bold font-mono text-[#e8e8f0]">
            {diffResult.canvasWidth}×{diffResult.canvasHeight}
          </div>
          <div className="text-[10px] text-[#9898b0]">画布尺寸</div>
        </div>
      </div>

      {/* ===== 全局偏移推测 ===== */}
      {deviationReport?.globalOffsetGuess && (
        <div className="p-2.5 rounded-xl bg-[#5c7cfa]/10 border border-[#5c7cfa]/20">
          <div className="flex items-center gap-2 mb-1.5">
            <TrendingDown size={14} className="text-[#5c7cfa]" />
            <span className="text-xs font-semibold text-[#5c7cfa]">全局偏移推测</span>
          </div>
          <p className="text-[11px] text-[#5c7cfa] leading-relaxed">
            检测到整体偏移趋势：
            {deviationReport.globalOffsetGuess.dx !== 0 && (
              <span>{deviationReport.globalOffsetGuess.dx > 0 ? "右移" : "左移"} {Math.abs(deviationReport.globalOffsetGuess.dx)}px </span>
            )}
            {deviationReport.globalOffsetGuess.dy !== 0 && (
              <span>{deviationReport.globalOffsetGuess.dy > 0 ? "下移" : "上移"} {Math.abs(deviationReport.globalOffsetGuess.dy)}px</span>
            )}
            ，建议使用左侧「位移微调」修正。
          </p>
        </div>
      )}

      {/* ===== 偏差摘要 ===== */}
      {deviationReport && (
        <div className="p-2.5 rounded-xl bg-[#1a1a2e] border border-[#2a2a3e]">
          <p className="text-[11px] text-[#e8e8f0] leading-relaxed">{deviationReport.summary}</p>
        </div>
      )}

      {/* ===== 区域详细偏差分析 ===== */}
      {deviationReport && deviationReport.regions.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider mb-2">
            区域偏差详情
          </h3>
          <div className="flex flex-col gap-1.5">
            {deviationReport.regions.map((region) => (
              <RegionDetailCard key={region.index} region={region} onRefresh={onRefreshRegion} />
            ))}
          </div>
        </div>
      )}

      {/* ===== 鼠标悬浮像素取色器 ===== */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Crosshair size={14} className="text-[#9898b0]" />
          <h3 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider">
            像素取色器
          </h3>
        </div>
        {hoverColor ? (
          <div className="bg-[#12121a] rounded-xl p-3 border border-[#2a2a3e]">
            <div className="text-[10px] text-[#9898b0] mb-2 font-mono">
              坐标: ({hoverColor.x}, {hoverColor.y})
              {hoverColor.isDiff && (
                <span className="ml-2 text-[#ff00ff]">● 差异点</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ColorSwatch color={hoverColor.baseline} label="设计稿" />
              <ColorSwatch color={hoverColor.actual} label="截图" />
            </div>
            {hoverColor.baseline && hoverColor.actual && (
              <div className="mt-2 pt-2 border-t border-[#2a2a3e]">
                <div className="text-[10px] text-[#9898b0]">
                  色差: ΔR={Math.abs(hoverColor.baseline.r - hoverColor.actual.r)}{" "}
                  ΔG={Math.abs(hoverColor.baseline.g - hoverColor.actual.g)}{" "}
                  ΔB={Math.abs(hoverColor.baseline.b - hoverColor.actual.b)}
                </div>
                <div className="text-[10px] text-[#9898b0] mt-0.5">
                  设计稿: <span className="text-[#e8e8f0] font-mono">
                    #{hoverColor.baseline.r.toString(16).padStart(2, "0")}{hoverColor.baseline.g.toString(16).padStart(2, "0")}{hoverColor.baseline.b.toString(16).padStart(2, "0")}
                  </span>
                  {" → "}截图: <span className="text-[#e8e8f0] font-mono">
                    #{hoverColor.actual.r.toString(16).padStart(2, "0")}{hoverColor.actual.g.toString(16).padStart(2, "0")}{hoverColor.actual.b.toString(16).padStart(2, "0")}
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-[#12121a] rounded-xl p-3 border border-[#2a2a3e] text-center">
            <p className="text-[10px] text-[#9898b0]">将鼠标悬浮在图片上查看颜色对比</p>
          </div>
        )}
      </div>
    </div>
  );
}
