/** 三种对比模式 */
export type CompareMode = "overlay" | "diff" | "swipe";

/** 单张图片的加载状态 */
export interface ImageData {
  file: File | null;
  url: string | null;
  /** 原始 HTMLImageElement，用于绘制 Canvas */
  element: HTMLImageElement | null;
  width: number;
  height: number;
}

/** X/Y 轴微调偏移量（单位：px） */
export interface Offset {
  x: number;
  y: number;
}

/** 差异热区的包围盒 */
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  /** 该热区内的差异像素数 */
  diffPixelCount: number;
}

/** 像素点的颜色信息 */
export interface PixelColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** 鼠标悬浮时的颜色对比信息 */
export interface HoverColorInfo {
  x: number;
  y: number;
  baseline: PixelColor | null;
  actual: PixelColor | null;
  isDiff: boolean;
}

/** 比对引擎的完整输出结果 */
export interface DiffResult {
  /** 差异高亮图的 ImageData（Canvas 原生） */
  diffImageData: globalThis.ImageData | null;
  /** 差异高亮图的 DataURL，用于直接渲染 */
  diffDataUrl: string | null;
  /** 差异像素总数 */
  diffPixelCount: number;
  /** 总像素数 */
  totalPixels: number;
  /** 匹配度百分比，如 98.5 */
  matchPercentage: number;
  /** 差异热区列表 */
  boundingBoxes: BoundingBox[];
  /** 画布的最终宽高（取两图的最大值） */
  canvasWidth: number;
  canvasHeight: number;
}

/** 比对引擎的配置参数 */
export interface DiffOptions {
  /** pixelmatch 的颜色容差，0~1，内部自动由 gapTolerance 映射 */
  threshold: number;
  /** 是否包含抗锯齿像素 */
  includeAA: boolean;
  /** 差异高亮颜色 */
  diffColor: [number, number, number];
  /**
   * 热区检测容差（1~10px），控制差异热区的分割粒度：
   * - 1px = 最严格，相邻像素间距 >1px 即分割为独立区域
   * - 10px = 最宽松，10px 范围内的差异像素合并为同一区域
   */
  gapTolerance: number;
}

// ============================================================
// 详细偏差分析 & AI 智能建议 相关类型
// ============================================================

/** 区域内的主色调采样 */
export interface DominantColorSample {
  hex: string;
  rgb: PixelColor;
  /** 在该区域中出现的频率 0~1 */
  frequency: number;
}

/** 单条具体修复建议 */
export interface FixSuggestion {
  /** 修复类型 */
  type: "position" | "size" | "color" | "general";
  /** 问题描述 */
  label: string;
  /** 具体建议文字，如 "向左移动 3px" */
  description: string;
  /** 可直接使用的 CSS 代码片段 */
  css: string | null;
  /** 置信度 0~1 */
  confidence: number;
}

/** 单个差异区域的详细偏差分析 */
export interface RegionAnalysis {
  /** 区域编号 */
  index: number;
  /** 包围盒信息 */
  box: BoundingBox;
  /** 设计稿在该区域的主色调 Top-3 */
  baselineColors: DominantColorSample[];
  /** 截图在该区域的主色调 Top-3 */
  actualColors: DominantColorSample[];
  /** 颜色偏差描述（人类可读） */
  colorDeviation: string;
  /** 位置偏差推测（如 "疑似向右偏移 3px"），null 表示无法推测 */
  positionDeviation: string | null;
  /** 尺寸偏差推测（如 "宽度差 2px"） */
  sizeDeviation: string | null;
  /** 偏差严重程度 0~1 */
  severity: number;
  /** 精确偏移量（互相关算法计算） */
  measuredOffset: { dx: number; dy: number } | null;
  /** 具体修复建议列表 */
  suggestedFixes: FixSuggestion[];
}

/** AI 修改建议分类 */
export type SuggestionCategory = "typography" | "spacing" | "element" | "color" | "other";

/** 单条 AI 修改建议 */
export interface AISuggestion {
  category: SuggestionCategory;
  /** 问题描述 */
  issue: string;
  /** 具体修改建议 */
  suggestion: string;
  /** 可能涉及的 CSS 属性 */
  cssHint: string | null;
  /** 严重程度 1~5 */
  severity: number;
  /** 关联的区域编号 */
  regionIndex: number | null;
}

/** AI 建议的完整响应 */
export interface AIAnalysisResult {
  suggestions: AISuggestion[];
  summary: string;
  /** 原始 LLM 返回内容（调试用） */
  rawResponse?: string;
}

/** 区域裁切结果，用于发给 Vision LLM */
export interface RegionCrop {
  regionIndex: number;
  /** 设计稿该区域的 base64 (data:image/png;base64,...) */
  baselineBase64: string;
  /** 截图该区域的 base64 */
  actualBase64: string;
  /** 差异高亮该区域的 base64 */
  diffBase64: string;
  box: BoundingBox;
}

/** 完整偏差分析报告 */
export interface DeviationReport {
  regions: RegionAnalysis[];
  /** 全局偏移推测（通过分析所有热区的偏移趋势） */
  globalOffsetGuess: { dx: number; dy: number } | null;
  /** 总体偏差摘要 */
  summary: string;
}

// ============================================================
// 智能定位（模板匹配） 相关类型
// ============================================================

/** 模板匹配（自动定位）结果 */
export interface AutoMatchResult {
  /** 匹配区域在全图中的坐标 */
  matchRect: { x: number; y: number; width: number; height: number };
  /** 匹配置信度 0~1 */
  confidence: number;
}

/** InteractiveViewer 中的自动匹配叠加层信息 */
export interface AutoMatchOverlay {
  confidence: number;
  fullActualUrl: string;
  fullActualWidth: number;
  fullActualHeight: number;
  highlightRect: { x: number; y: number; width: number; height: number };
}
