import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PixelDiff - 视觉还原度对比工具",
  description: "设计稿 vs 页面截图的像素级差异检测工具",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
