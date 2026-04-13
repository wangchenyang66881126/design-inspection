"use client";

import { useState, useCallback } from "react";
import { loadOpenCV } from "@/utils/opencvLoader";
import { runTemplateMatch } from "@/utils/templateMatch";
import type { AutoMatchResult } from "@/types";

export function useAutoMatch() {
  const [isLoadingCv, setIsLoadingCv] = useState(false);
  const [isMatching, setIsMatching] = useState(false);
  const [matchResult, setMatchResult] = useState<AutoMatchResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runMatch = useCallback(
    async (
      baselineEl: HTMLImageElement,
      actualEl: HTMLImageElement
    ): Promise<AutoMatchResult | null> => {
      setIsMatching(true);
      setIsLoadingCv(true);
      setError(null);

      try {
        const cv = await loadOpenCV();
        setIsLoadingCv(false);

        const result = runTemplateMatch(cv, baselineEl, actualEl);

        if (result.confidence < 0.3) {
          setError(
            "未在当前页面中找到对应组件，请确认页面是否已滚动到该位置"
          );
          setMatchResult(null);
          return null;
        }

        const autoResult: AutoMatchResult = {
          matchRect: {
            x: result.x,
            y: result.y,
            width: result.width,
            height: result.height,
          },
          confidence: result.confidence,
        };

        setMatchResult(autoResult);
        return autoResult;
      } catch (err) {
        setIsLoadingCv(false);
        setError(err instanceof Error ? err.message : String(err));
        setMatchResult(null);
        return null;
      } finally {
        setIsMatching(false);
      }
    },
    []
  );

  const clearMatch = useCallback(() => {
    setMatchResult(null);
    setError(null);
  }, []);

  return {
    isLoadingCv,
    isMatching,
    matchResult,
    error,
    runMatch,
    clearMatch,
  };
}
