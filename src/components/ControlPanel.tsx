"use client";

import { Layers, GitCompare, SplitSquareHorizontal, Settings2, Move } from "lucide-react";
import type { CompareMode, Offset, DiffOptions } from "@/types";

interface ControlPanelProps {
  mode: CompareMode;
  onModeChange: (mode: CompareMode) => void;
  opacity: number;
  onOpacityChange: (v: number) => void;
  offset: Offset;
  onOffsetChange: (offset: Offset) => void;
  gapTolerance: number;
  onGapToleranceChange: (v: number) => void;
  onRunDiff: () => void;
  isProcessing: boolean;
  hasImages: boolean;
}

const MODES: { key: CompareMode; label: string; icon: React.ReactNode; desc: string }[] = [
  { key: "overlay", label: "叠加", icon: <Layers size={16} />, desc: "透明度混合" },
  { key: "diff", label: "差异", icon: <GitCompare size={16} />, desc: "高亮偏差" },
  { key: "swipe", label: "扫描", icon: <SplitSquareHorizontal size={16} />, desc: "滑块对比" },
];

export default function ControlPanel({
  mode,
  onModeChange,
  opacity,
  onOpacityChange,
  offset,
  onOffsetChange,
  gapTolerance,
  onGapToleranceChange,
  onRunDiff,
  isProcessing,
  hasImages,
}: ControlPanelProps) {
  return (
    <div className="flex flex-col gap-5">
      {/* 对比模式选择 */}
      <div>
        <h3 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider mb-3">
          对比模式
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {MODES.map(({ key, label, icon, desc }) => (
            <button
              key={key}
              onClick={() => onModeChange(key)}
              className={`
                flex flex-col items-center gap-1.5 p-3 rounded-xl transition-all duration-200 border
                ${mode === key
                  ? "bg-[#5c7cfa]/15 border-[#5c7cfa]/40 text-[#5c7cfa]"
                  : "bg-[#12121a] border-[#2a2a3e] text-[#9898b0] hover:border-[#3a3a5e] hover:text-[#e8e8f0]"
                }
              `}
            >
              {icon}
              <span className="text-xs font-medium">{label}</span>
              <span className="text-[10px] opacity-60">{desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 透明度控制（仅叠加模式） */}
      {mode === "overlay" && (
        <div>
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider">
              截图透明度
            </h3>
            <span className="text-xs text-[#5c7cfa] font-mono">{Math.round(opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={opacity}
            onChange={(e) => onOpacityChange(parseFloat(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-[10px] text-[#9898b0] mt-1">
            <span>设计稿</span>
            <span>截图</span>
          </div>
        </div>
      )}

      {/* 位移微调 */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Move size={14} className="text-[#9898b0]" />
          <h3 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider">
            位移微调
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] text-[#9898b0] mb-1 block">X 轴偏移 (px)</label>
            <input
              type="number"
              value={offset.x}
              onChange={(e) => onOffsetChange({ ...offset, x: parseInt(e.target.value) || 0 })}
              className="w-full px-3 py-2 rounded-lg bg-[#12121a] border border-[#2a2a3e] text-sm
                         text-[#e8e8f0] focus:outline-none focus:border-[#5c7cfa] transition-colors font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] text-[#9898b0] mb-1 block">Y 轴偏移 (px)</label>
            <input
              type="number"
              value={offset.y}
              onChange={(e) => onOffsetChange({ ...offset, y: parseInt(e.target.value) || 0 })}
              className="w-full px-3 py-2 rounded-lg bg-[#12121a] border border-[#2a2a3e] text-sm
                         text-[#e8e8f0] focus:outline-none focus:border-[#5c7cfa] transition-colors font-mono"
            />
          </div>
        </div>
        <div className="flex gap-1 mt-2">
          {[[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dy]) => (
            <button
              key={`${dx}-${dy}`}
              onClick={() => onOffsetChange({ x: offset.x + dx, y: offset.y + dy })}
              className="flex-1 py-1.5 text-[10px] rounded-md bg-[#12121a] border border-[#2a2a3e]
                         hover:border-[#5c7cfa] hover:text-[#5c7cfa] transition-colors text-[#9898b0]"
            >
              {dx === -1 ? "← X" : dx === 1 ? "X →" : dy === -1 ? "↑ Y" : "Y ↓"}
            </button>
          ))}
        </div>
      </div>

      {/* 容差阈值 1-10px */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Settings2 size={14} className="text-[#9898b0]" />
          <h3 className="text-xs font-semibold text-[#9898b0] uppercase tracking-wider">
            容差阈值
          </h3>
          <span className="text-xs text-[#5c7cfa] font-mono font-bold ml-auto">{gapTolerance}px</span>
        </div>
        <input
          type="range"
          min={1}
          max={10}
          step={1}
          value={gapTolerance}
          onChange={(e) => onGapToleranceChange(parseInt(e.target.value))}
          className="w-full"
        />
        {/* 刻度标记 */}
        <div className="flex justify-between px-0.5 mt-1">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
            <button
              key={v}
              onClick={() => onGapToleranceChange(v)}
              className={`w-4 h-4 rounded text-[8px] font-mono transition-all
                ${v === gapTolerance
                  ? "bg-[#5c7cfa] text-white font-bold"
                  : "text-[#9898b0] hover:text-[#e8e8f0]"
                }`}
            >
              {v}
            </button>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-[#9898b0] mt-1.5">
          <span>严格 · 检出更多区域</span>
          <span>宽松</span>
        </div>
        <p className="text-[9px] text-[#9898b0]/60 mt-1 leading-relaxed">
          控制差异热区分割粒度：小值检出更多独立小区域，大值将相邻差异合并
        </p>
      </div>

      {/* 重新比对按钮 */}
      <button
        onClick={onRunDiff}
        disabled={!hasImages || isProcessing}
        className={`
          w-full py-3 rounded-xl text-sm font-semibold transition-all duration-200
          ${hasImages && !isProcessing
            ? "bg-[#5c7cfa] hover:bg-[#748ffc] text-white shadow-lg shadow-[#5c7cfa]/20"
            : "bg-[#2a2a3e] text-[#9898b0] cursor-not-allowed"
          }
        `}
      >
        {isProcessing ? (
          <span className="flex items-center justify-center gap-2">
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            比对中...
          </span>
        ) : (
          "重新比对"
        )}
      </button>
    </div>
  );
}
