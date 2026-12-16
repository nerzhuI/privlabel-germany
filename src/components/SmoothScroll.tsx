"use client";

import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Höhe des mitlaufenden Headers + etwas Luft, damit Sprungziele nicht darunter verschwinden */
const HEADER_OFFSET = -110;

/**
 * Weiches Scrollen für die ganze Seite (Lenis).
 * - Mausrad/Touchpad gleiten nach, auf Touch-Geräten bleibt das native Scrollen
 * - Klicks auf Sprungmarken der aktuellen Seite (#ablauf, /#produkte …) scrollen weich
 * - bei "Bewegung reduzieren" passiert nichts, dann gilt normales Scrollen
 */
export function SmoothScroll() {
  const lenisRef = useRef<Lenis | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1, smoothWheel: true });
    lenisRef.current = lenis;

    let frame = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    };
    frame = requestAnimationFrame(raf);

    // Sprungmarken auf derselben Seite weich anfahren
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest("a");
      if (!a || !a.hash) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname !== location.pathname) return;
      const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (!target) return;
      e.preventDefault();
      history.pushState(null, "", url.hash);
      lenis.scrollTo(target, { offset: HEADER_OFFSET, duration: 1.2 });
    };
    document.addEventListener("click", onClick);

    // Beim Laden mit #anker (z. B. von einer anderen Seite kommend) dorthin gleiten
    if (location.hash) {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) setTimeout(() => lenis.scrollTo(target, { offset: HEADER_OFFSET, duration: 1 }), 50);
    }

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("click", onClick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Seitenwechsel: oben beginnen (oder am Anker), ohne dass Lenis an die alte Position zurückzieht
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (target) lenis.scrollTo(target, { offset: HEADER_OFFSET, duration: 1 });
    else lenis.scrollTo(0, { immediate: true });
  }, [pathname]);

  return null;
}
