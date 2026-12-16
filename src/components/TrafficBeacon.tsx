"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Anonymer Seitenaufruf-Zähler: schickt nur den Pfad und die Herkunftsseite (der Server kürzt sie auf die Domain).
// Kein Cookie, kein localStorage, keine Kennung. Gezählt werden nur öffentliche Seiten (Liste in src/lib/traffic.ts).
const TRACKED = new Set(["/", "/bestellen", "/faq", "/support"]);
let lastSent = { path: "", at: 0 };

export function TrafficBeacon() {
  const path = usePathname();
  useEffect(() => {
    if (!TRACKED.has(path)) return;
    const now = Date.now();
    if (lastSent.path === path && now - lastSent.at < 1500) return; // React StrictMode / doppeltes Rendern
    lastSent = { path, at: now };
    // Herkunft nur beim ersten Seitenaufruf, danach ist es Navigation innerhalb des Shops
    const first = !sessionFlag.seen;
    sessionFlag.seen = true;
    const body = JSON.stringify({ p: path, r: first ? document.referrer : "" });
    try {
      if (!navigator.sendBeacon?.("/api/hit", new Blob([body], { type: "text/plain" })))
        fetch("/api/hit", { method: "POST", body, keepalive: true, credentials: "same-origin" }).catch(() => {});
    } catch {
      /* Zählen ist unwichtig */
    }
  }, [path]);
  return null;
}

// Nur im Arbeitsspeicher dieses Tabs, verschwindet beim Neuladen
const sessionFlag = { seen: false };
