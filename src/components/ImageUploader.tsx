"use client";

import { useCallback, useState, useRef } from "react";
import { Upload, Image as ImageIcon, X } from "lucide-react";

interface ImageUploaderProps {
  label: string;
  description: string;
  imageUrl: string | null;
  imageWidth: number;
  imageHeight: number;
  onFileSelect: (file: File) => Promise<void>;
  accentColor?: string;
}

export default function ImageUploader({
  label,
  description,
  imageUrl,
  imageWidth,
  imageHeight,
  onFileSelect,
  accentColor = "#5c7cfa",
}: ImageUploaderProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) return;
      setIsLoading(true);
      try {
        await onFileSelect(file);
      } finally {
        setIsLoading(false);
      }
    },
    [onFileSelect]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => setIsDragOver(false), []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleClick = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleReplace = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      inputRef.current?.click();
    },
    []
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: accentColor }}
        />
        <span className="text-sm font-medium" style={{ color: accentColor }}>
          {label}
        </span>
      </div>

      <div
        onClick={handleClick}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`
          relative cursor-pointer rounded-xl border-2 border-dashed
          transition-all duration-200 overflow-hidden
          ${isDragOver ? "upload-zone-active border-transparent" : "border-[#2a2a3e] hover:border-[#3a3a5e]"}
          ${imageUrl ? "p-0" : "p-8"}
        `}
        style={{
          minHeight: imageUrl ? "auto" : "180px",
          background: imageUrl ? "transparent" : "#12121a",
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={handleInputChange}
          className="hidden"
        />

        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[180px]">
            <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: accentColor, borderTopColor: "transparent" }} />
            <p className="text-sm text-[#9898b0] mt-3">加载中...</p>
          </div>
        ) : imageUrl ? (
          <div className="relative group">
            <img
              src={imageUrl}
              alt={label}
              className="w-full h-auto rounded-xl"
              style={{ maxHeight: "240px", objectFit: "contain", background: "#0a0a0f" }}
            />
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center gap-3">
              <button
                onClick={handleReplace}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/20 hover:bg-white/30 transition-colors backdrop-blur-sm"
              >
                替换图片
              </button>
            </div>
            <div className="absolute bottom-2 left-2 px-2 py-1 rounded-md text-[10px] bg-black/70 backdrop-blur-sm text-[#9898b0]">
              {imageWidth} × {imageHeight}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center mb-3"
              style={{ backgroundColor: `${accentColor}15` }}
            >
              {isDragOver ? (
                <ImageIcon size={24} style={{ color: accentColor }} />
              ) : (
                <Upload size={24} style={{ color: accentColor }} />
              )}
            </div>
            <p className="text-sm font-medium text-[#e8e8f0]">
              {isDragOver ? "释放以上传" : "拖拽图片到此处"}
            </p>
            <p className="text-xs text-[#9898b0] mt-1">{description}</p>
            <p className="text-xs text-[#9898b0] mt-1">支持 PNG / JPG / WebP</p>
          </div>
        )}
      </div>
    </div>
  );
}
