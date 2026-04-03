import { NextRequest, NextResponse } from "next/server";

/**
 * Vision LLM 智能修复建议接口
 *
 * 接收差异区域的三组截图（设计稿/截图/差异高亮），
 * 调用 Vision 大模型进行分析，返回结构化修改建议。
 *
 * 支持的模型提供商：
 * - OpenAI GPT-4o (默认)
 * - Anthropic Claude 3.5 Sonnet
 *
 * 环境变量配置：
 * - OPENAI_API_KEY: OpenAI API Key
 * - OPENAI_BASE_URL: 自定义 API 端点（可选，用于代理/兼容接口）
 * - AI_PROVIDER: "openai" | "anthropic"（默认 openai）
 * - ANTHROPIC_API_KEY: Anthropic API Key
 */

const SYSTEM_PROMPT = `你是一位资深前端视觉还原专家。你的任务是对比"设计稿"和"前端页面截图"，分析差异并给出精确的CSS修复建议。

你会收到若干组图片，每组包含三张：
1. 设计稿局部截图（标记为 baseline）
2. 前端页面局部截图（标记为 actual）
3. 差异高亮图（标记为 diff，品红色区域表示像素差异）

请你仔细分析每组图片，识别以下类型的问题：
- 字体/排版问题（font-family, font-size, font-weight, line-height, letter-spacing, text-align）
- 间距/留白问题（margin, padding, gap）
- 颜色偏差（background-color, color, border-color, opacity）
- 元素缺失或多余（某些元素在设计稿中有但截图中没有，或反之）
- 圆角/阴影/边框差异（border-radius, box-shadow, border）
- 尺寸偏差（width, height, max-width）

【输出格式要求】
你必须严格按照以下 JSON 格式输出，不要输出其他任何内容：

{
  "summary": "一句话总结所有差异",
  "suggestions": [
    {
      "category": "typography | spacing | element | color | other",
      "issue": "问题描述（尽量具体）",
      "suggestion": "修复建议（包括具体的CSS属性和值）",
      "cssHint": "建议修改的CSS代码片段，如 font-weight: 600; 或 null",
      "severity": 1-5,
      "regionIndex": 区域编号(0-based)或null
    }
  ]
}`;

interface RegionPayload {
  regionIndex: number;
  baselineBase64: string;
  actualBase64: string;
  diffBase64: string;
  boxInfo: string;
}

async function callOpenAI(regions: RegionPayload[], apiKey: string, baseUrl?: string) {
  const url = `${baseUrl || "https://api.openai.com/v1"}/chat/completions`;

  // 构建 Vision 消息：每个区域三张图
  const imageMessages: Array<{ type: string; text?: string; image_url?: { url: string; detail: string } }> = [];

  imageMessages.push({ type: "text", text: "以下是需要分析的差异区域：" });

  for (const region of regions) {
    imageMessages.push({
      type: "text",
      text: `\n--- 区域 #${region.regionIndex + 1} (${region.boxInfo}) ---`,
    });
    imageMessages.push({
      type: "text",
      text: "设计稿 (baseline):",
    });
    imageMessages.push({
      type: "image_url",
      image_url: { url: region.baselineBase64, detail: "high" },
    });
    imageMessages.push({
      type: "text",
      text: "前端截图 (actual):",
    });
    imageMessages.push({
      type: "image_url",
      image_url: { url: region.actualBase64, detail: "high" },
    });
    imageMessages.push({
      type: "text",
      text: "差异高亮 (diff):",
    });
    imageMessages.push({
      type: "image_url",
      image_url: { url: region.diffBase64, detail: "high" },
    });
  }

  const body = {
    model: "gpt-4o",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: imageMessages },
    ],
    max_tokens: 2000,
    temperature: 0.2,
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenAI API Error ${res.status}: ${err}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || "";
}

async function callAnthropic(regions: RegionPayload[], apiKey: string) {
  const url = "https://api.anthropic.com/v1/messages";

  const contentBlocks: Array<{ type: string; text?: string; source?: { type: string; media_type: string; data: string } }> = [];

  contentBlocks.push({ type: "text", text: "以下是需要分析的差异区域：" });

  for (const region of regions) {
    contentBlocks.push({
      type: "text",
      text: `\n--- 区域 #${region.regionIndex + 1} (${region.boxInfo}) ---\n设计稿 (baseline):`,
    });
    contentBlocks.push({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/png",
        data: region.baselineBase64.replace(/^data:image\/png;base64,/, ""),
      },
    });
    contentBlocks.push({ type: "text", text: "前端截图 (actual):" });
    contentBlocks.push({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/png",
        data: region.actualBase64.replace(/^data:image\/png;base64,/, ""),
      },
    });
    contentBlocks.push({ type: "text", text: "差异高亮 (diff):" });
    contentBlocks.push({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/png",
        data: region.diffBase64.replace(/^data:image\/png;base64,/, ""),
      },
    });
  }

  const body = {
    model: "claude-sonnet-4-20250514",
    max_tokens: 2000,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: contentBlocks }],
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Anthropic API Error ${res.status}: ${err}`);
  }

  const data = await res.json();
  const textBlock = data.content?.find((b: { type: string }) => b.type === "text");
  return textBlock?.text || "";
}

function parseAIResponse(raw: string) {
  // 尝试从返回内容中提取 JSON（LLM 可能会在前后添加 markdown 代码块标记）
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      suggestions: [],
      summary: "AI 返回内容解析失败，请查看原始输出",
      rawResponse: raw,
    };
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
      summary: parsed.summary || "分析完成",
      rawResponse: raw,
    };
  } catch {
    return {
      suggestions: [],
      summary: "JSON 解析失败",
      rawResponse: raw,
    };
  }
}

export async function POST(request: NextRequest) {
  try {
    const { regions } = (await request.json()) as { regions: RegionPayload[] };

    if (!regions || regions.length === 0) {
      return NextResponse.json({ error: "未提供分析区域" }, { status: 400 });
    }

    const provider = process.env.AI_PROVIDER || "openai";

    let rawContent: string;

    if (provider === "anthropic") {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        return NextResponse.json(
          { error: "未配置 ANTHROPIC_API_KEY 环境变量。请在 .env.local 中设置。" },
          { status: 500 }
        );
      }
      rawContent = await callAnthropic(regions, apiKey);
    } else {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        return NextResponse.json(
          { error: "未配置 OPENAI_API_KEY 环境变量。请在 .env.local 中设置。" },
          { status: 500 }
        );
      }
      rawContent = await callOpenAI(regions, apiKey, process.env.OPENAI_BASE_URL);
    }

    const result = parseAIResponse(rawContent);
    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("AI 分析接口错误:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
