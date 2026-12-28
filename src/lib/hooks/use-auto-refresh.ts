"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function useAutoRefresh(intervalMs = 20000) {
  const router = useRouter();

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [router, intervalMs]);
}
