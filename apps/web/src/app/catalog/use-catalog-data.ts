"use client";

import { useCallback, useEffect, useState } from "react";
import { CatalogRequestError, getCatalogData } from "./catalog-api";

interface CatalogResult<T> {
  path: string;
  attempt: number;
  data?: T;
  error?: string;
  errorStatus?: number;
}

export function useCatalogData<T>(path: string | null) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<CatalogResult<T>>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    getCatalogData<T>(path, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ path, attempt, data });
      },
      (error) => {
        if (!controller.signal.aborted) {
          const message = error instanceof Error && error.name !== "TypeError"
            ? error.message
            : "No se pudo conectar con AgendaLab. Inténtelo de nuevo.";
          setResult({ path, attempt, error: message, errorStatus: error instanceof CatalogRequestError ? error.status : undefined });
        }
      },
    );
    return () => controller.abort();
  }, [path, attempt]);

  const retry = useCallback(() => setAttempt((previous) => previous + 1), []);
  const current = result?.path === path && result.attempt === attempt ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    errorStatus: current?.errorStatus,
    loading: path !== null && current === undefined,
    retry,
  };
}
