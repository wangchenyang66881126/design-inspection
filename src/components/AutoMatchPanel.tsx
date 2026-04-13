"use client";

import { Crosshair, AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import type { AutoMatchResult } from "@/types";

interface AutoMatchPanelProps {
  isActive: boolean;
  isLoadingCv: boolean;
  isMatching: boolean;
  matchResult: AutoMatchResult | null;
  error: string | null;
  actualUrl: string | null;
  actualWidth: number;
  actualHeight: number;
  /** 当前用户微调偏移（用于计算高亮框实际位置） */
  adjustOffset: { x: number; y: number };
  onRerun: () => void;
}

export default function AutoMatchPanel({
  isActive,
  isLoadingCv,
  isMatching,
  matchResult,
  error,
  actualUrl,
  actualWidth,
  actualHeight,
  adjustOffset,
  onRerun,
}: AutoMatchPanelProps) {
  if (!isActive) return null;

  const loading = isLoadingCv || isMatching;

  const highlightX = matchResult
    ? Math.max(0, matchResult.matchRect.x + adjustOffset.x)
    : 0;
  const highlightY = matchResult
    ? Math.max(0, matchResult.matchRect.y + adjustOffset.y)
    : 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Crosshair size={14} className="text-[#5c7cfa]" />
          <h3 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider">
            智能定位
          </h3>
        </div>
        {matchResult && (
          <span
            className={`text-[10px] font-mono font-bold ${
              matchResult.confidence >= 0.8
                ? "text-[#51cf66]"
                : matchResult.confidence >= 0.5
                ? "text-[#fcc419]"
                : "text-[#ff6b6b]"
            }`}
          >
            {(matchResult.confidence * 100).toFixed(1)}%
          </span>
        )}
      </div>

      {/* 加载状态 */}
      {loading && (
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#5c7cfa]/5 border border-[#5c7cfa]/10">
          <Loader2 size={14} className="animate-spin text-[#5c7cfa]" />
          <span className="text-[11px] text-[#9898b0]">
            {isLoadingCv ? "加载 OpenCV 视觉引擎..." : "正在匹配模板位置..."}
          </span>
        </div>
      )}

      {/* 错误提示 */}
      {error && !loading && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#ff6b6b]/8 border border-[#ff6b6b]/15">
          <AlertTriangle
            size={13}
            className="text-[#ff6b6b] mt-0.5 flex-shrink-0"
          />
          <p className="text-[10px] text-[#ff6b6b] leading-relaxed">{error}</p>
        </div>
      )}

      {/* 匹配结果 */}
      {matchResult && !loading && (
        <>
          {/* 置信度进度条 */}
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-[#9898b0]">匹配置信度</span>
            </div>
            <div className="w-full h-1.5 bg-[#2a2a3e] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  matchResult.confidence >= 0.8
                    ? "bg-[#51cf66]"
                    : matchResult.confidence >= 0.5
                    ? "bg-[#fcc419]"
                    : "bg-[#ff6b6b]"
                }`}
                style={{ width: `${matchResult.confidence * 100}%` }}
              />
            </div>
          </div>

          {/* 位置 / 尺寸信息 */}
          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div className="bg-[#12121a] rounded-lg p-2">
              <span className="text-[#9898b0]">定位坐标</span>
              <p className="font-mono text-[#e8e8f0] mt-0.5">
                ({highlightX}, {highlightY})
              </p>
            </div>
            <div className="bg-[#12121a] rounded-lg p-2">
              <span className="text-[#9898b0]">区域尺寸</span>
              <p className="font-mono text-[#e8e8f0] mt-0.5">
                {matchResult.matchRect.width}×{matchResult.matchRect.height}
              </p>
            </div>
          </div>

          {/* 全图缩略预览 + 高亮框 */}
          {actualUrl && actualWidth > 0 && (
            <div className="relative bg-[#12121a] rounded-lg overflow-hidden border border-[#2a2a3e]">
              <img
                src={actualUrl}
                alt="全图预览"
                className="w-full opacity-50"
                draggable={false}
              />
              <div
                className="absolute border-2 border-[#5c7cfa] bg-[#5c7cfa]/10 rounded-sm pointer-events-none"
                style={{
                  left: `${(highlightX / actualWidth) * 100}%`,
                  top: `${(highlightY / actualHeight) * 100}%`,
                  width: `${(matchResult.matchRect.width / actualWidth) * 100}%`,
                  height: `${(matchResult.matchRect.height / actualHeight) * 100}%`,
                }}
              />
            </div>
          )}

          <p className="text-[9px] text-[#9898b0]/60 leading-relaxed">
            已自动定位设计稿在全图中的位置，可通过下方「位移微调」精细调整
          </p>

          {/* 重新定位按钮 */}
          <button
            onClick={onRerun}
            className="flex items-center justify-center gap-1.5 w-full py-2 rounded-lg
                       text-[11px] text-[#9898b0] border border-[#2a2a3e] bg-[#12121a]
                       hover:border-[#5c7cfa] hover:text-[#5c7cfa] transition-colors"
          >
            <RefreshCw size={12} />
            重新定位
          </button>
        </>
      )}
    </div>
  );
}
