"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Lädt die Serverdaten der Seite regelmäßig neu, ohne die Seite neu zu laden. */
export function AutoRefresh({ everyMs = 8000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, everyMs);
    return () => clearInterval(id);
  }, [router, everyMs]);
  return null;
}
