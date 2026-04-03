"use client";

import { useState, useCallback } from "react";
import {
  Sparkles,
  Loader2,
  Type,
  Space,
  Box,
  Palette,
  HelpCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Key,
} from "lucide-react";
import type { AISuggestion, AIAnalysisResult, RegionCrop } from "@/types";

interface AISuggestionsProps {
  regionCrops: RegionCrop[];
  /** 是否有可供分析的数据 */
  hasData: boolean;
}

const CATEGORY_CONFIG: Record<
  string,
  { icon: React.ReactNode; label: string; color: string }
> = {
  typography: { icon: <Type size={14} />, label: "字体/排版", color: "#a78bfa" },
  spacing: { icon: <Space size={14} />, label: "间距/留白", color: "#5c7cfa" },
  element: { icon: <Box size={14} />, label: "元素缺失/多余", color: "#ff6b6b" },
  color: { icon: <Palette size={14} />, label: "颜色偏差", color: "#fcc419" },
  other: { icon: <HelpCircle size={14} />, label: "其他", color: "#9898b0" },
};

function SeverityDots({ severity }: { severity: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className="w-1.5 h-1.5 rounded-full"
          style={{
            backgroundColor:
              i <= severity
                ? severity >= 4
                  ? "#ff6b6b"
                  : severity >= 3
                  ? "#fcc419"
                  : "#51cf66"
                : "#2a2a3e",
          }}
        />
      ))}
    </div>
  );
}

function SuggestionCard({ suggestion }: { suggestion: AISuggestion }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const config = CATEGORY_CONFIG[suggestion.category] || CATEGORY_CONFIG.other;

  const handleCopy = useCallback(() => {
    if (!suggestion.cssHint) return;
    navigator.clipboard.writeText(suggestion.cssHint);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [suggestion.cssHint]);

  return (
    <div className="bg-[#12121a] border border-[#2a2a3e] rounded-xl overflow-hidden hover:border-[#3a3a5e] transition-colors">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-start gap-2.5 p-3 text-left"
      >
        <div
          className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
          style={{ backgroundColor: `${config.color}20`, color: config.color }}
        >
          {config.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded" style={{ backgroundColor: `${config.color}15`, color: config.color }}>
              {config.label}
            </span>
            <SeverityDots severity={suggestion.severity} />
            {suggestion.regionIndex !== null && (
              <span className="text-[10px] text-[#9898b0]">区域 #{suggestion.regionIndex + 1}</span>
            )}
          </div>
          <p className="text-xs text-[#e8e8f0] leading-relaxed">{suggestion.issue}</p>
        </div>
        <div className="text-[#9898b0] flex-shrink-0">
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </div>
      </button>

      {expanded && (
        <div className="px-3 pb-3 border-t border-[#2a2a3e]">
          <div className="pt-2.5">
            <p className="text-xs text-[#51cf66] leading-relaxed mb-2">
              💡 {suggestion.suggestion}
            </p>
            {suggestion.cssHint && (
              <div className="relative">
                <pre className="text-[11px] font-mono bg-[#0a0a0f] rounded-lg p-2.5 text-[#a78bfa] overflow-x-auto">
                  {suggestion.cssHint}
                </pre>
                <button
                  onClick={handleCopy}
                  className="absolute top-1.5 right-1.5 p-1 rounded hover:bg-[#1a1a2e] text-[#9898b0] hover:text-[#e8e8f0] transition-colors"
                  title="复制 CSS"
                >
                  {copied ? <Check size={12} className="text-[#51cf66]" /> : <Copy size={12} />}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AISuggestions({ regionCrops, hasData }: AISuggestionsProps) {
  const [result, setResult] = useState<AIAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  const handleGenerate = useCallback(async () => {
    if (regionCrops.length === 0) return;
    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const payload = regionCrops.map((crop) => ({
        regionIndex: crop.regionIndex,
        baselineBase64: crop.baselineBase64,
        actualBase64: crop.actualBase64,
        diffBase64: crop.diffBase64,
        boxInfo: `(${crop.box.x}, ${crop.box.y}) ${crop.box.width}×${crop.box.height}, ${crop.box.diffPixelCount}px差异`,
      }));

      const res = await fetch("/api/ai-suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regions: payload }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `请求失败 (${res.status})`);
      }

      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "未知错误");
    } finally {
      setIsLoading(false);
    }
  }, [regionCrops]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Sparkles size={14} className="text-[#fcc419]" />
        <h3 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider">
          AI 智能修复建议
        </h3>
      </div>

      {/* 生成按钮 */}
      <button
        onClick={handleGenerate}
        disabled={!hasData || isLoading}
        className={`
          w-full py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 flex items-center justify-center gap-2
          ${hasData && !isLoading
            ? "bg-gradient-to-r from-[#fcc419]/20 to-[#ff6b6b]/20 border border-[#fcc419]/30 text-[#fcc419] hover:border-[#fcc419]/60"
            : "bg-[#1a1a2e] border border-[#2a2a3e] text-[#9898b0] cursor-not-allowed"
          }
        `}
      >
        {isLoading ? (
          <>
            <Loader2 size={14} className="animate-spin" />
            AI 分析中，请稍候...
          </>
        ) : (
          <>
            <Sparkles size={14} />
            生成智能修复建议 (Top {Math.min(3, regionCrops.length)} 区域)
          </>
        )}
      </button>

      {/* 未配置 API Key 提示 */}
      {error && error.includes("未配置") && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#fcc419]/10 border border-[#fcc419]/20">
          <Key size={14} className="text-[#fcc419] mt-0.5 flex-shrink-0" />
          <div className="text-[10px] text-[#fcc419] leading-relaxed">
            <p className="font-medium mb-1">需要配置 API Key</p>
            <p>复制 <code className="bg-[#0a0a0f] px-1 rounded">.env.local.example</code> 为 <code className="bg-[#0a0a0f] px-1 rounded">.env.local</code>，填入你的 OpenAI 或 Anthropic API Key 后重启开发服务器。</p>
          </div>
        </div>
      )}

      {/* 其他错误 */}
      {error && !error.includes("未配置") && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#ff6b6b]/10 border border-[#ff6b6b]/20">
          <AlertTriangle size={14} className="text-[#ff6b6b] mt-0.5 flex-shrink-0" />
          <p className="text-[10px] text-[#ff6b6b] leading-relaxed">{error}</p>
        </div>
      )}

      {/* AI 建议结果 */}
      {result && (
        <div className="flex flex-col gap-2.5">
          {/* 摘要 */}
          <div className="p-2.5 rounded-lg bg-[#5c7cfa]/10 border border-[#5c7cfa]/20">
            <p className="text-xs text-[#5c7cfa] leading-relaxed">{result.summary}</p>
          </div>

          {/* 建议卡片列表 */}
          {result.suggestions.length > 0 ? (
            <div className="flex flex-col gap-2">
              {result.suggestions.map((s, i) => (
                <SuggestionCard key={i} suggestion={s} />
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#9898b0] text-center py-3">AI 未返回具体建议</p>
          )}

          {/* 原始输出折叠 */}
          {result.rawResponse && (
            <button
              onClick={() => setShowRaw(!showRaw)}
              className="text-[10px] text-[#9898b0] hover:text-[#e8e8f0] transition-colors text-left"
            >
              {showRaw ? "▼ 隐藏原始输出" : "▶ 查看原始输出"}
            </button>
          )}
          {showRaw && result.rawResponse && (
            <pre className="text-[10px] font-mono bg-[#0a0a0f] rounded-lg p-2.5 text-[#9898b0] overflow-x-auto max-h-[200px] overflow-y-auto whitespace-pre-wrap break-all">
              {result.rawResponse}
            </pre>
          )}
        </div>
      )}

      {/* 无数据状态 */}
      {!hasData && !result && (
        <p className="text-[10px] text-[#9898b0] text-center">完成图片比对后可使用此功能</p>
      )}
    </div>
  );
}
