"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Kleiner Zeichenvorrat: hauptsächlich 0/1 und ein paar Katakana, damit es ruhig wirkt
const GLYPHS = "0101ｱｶｻﾀﾅ01";

const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

/** Wie viele Zeichen gleichzeitig "flackern" (schmales Fenster statt ganzer Text) */
const WINDOW = 2;
/** Wechsel der Zufallszeichen in ms. Höher = ruhiger */
const SWAP_MS = 70;
/** Nach einem Durchlauf so lange nicht erneut per Hover starten */
const COOLDOWN_MS = 2500;

/** Zerlegt den Text in Wörter samt Position im Gesamttext. */
function words(text: string) {
  const out: { word: string; offset: number }[] = [];
  let offset = 0;
  for (const word of text.split(" ")) {
    out.push({ word, offset });
    offset += word.length + 1;
  }
  return out;
}

/**
 * Dezenter Matrix-Effekt: Ein schmales Fenster aus 1–2 flackernden Zeichen läuft einmal
 * von links nach rechts über den Text. Der Rest bleibt die ganze Zeit lesbar.
 * Läuft beim Laden und beim Überfahren (mit Pause dazwischen).
 * Bei "Bewegung reduzieren" passiert nichts.
 */
export function ScrambleText({ text, className, durationMs = 700 }: { text: string; className?: string; durationMs?: number }) {
  const [shown, setShown] = useState(text);
  const frame = useRef<number>(0);
  const lastRun = useRef(0);

  const run = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const now0 = performance.now();
    if (now0 - lastRun.current < COOLDOWN_MS) return;
    lastRun.current = now0;

    cancelAnimationFrame(frame.current);
    const start = now0;
    let lastSwap = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      if (now - lastSwap > SWAP_MS || progress === 1) {
        lastSwap = now;
        // Fensterposition läuft von vor dem ersten bis hinter das letzte Zeichen
        const head = Math.floor(progress * (text.length + WINDOW));
        setShown(
          text
            .split("")
            .map((ch, i) => (ch !== " " && progress < 1 && i < head && i >= head - WINDOW ? randomGlyph() : ch))
            .join(""),
        );
      }
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [text, durationMs]);

  useEffect(() => {
    // Kurz warten, bis die Einblend-Animation der Seite durch ist
    const t = setTimeout(run, 350);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(frame.current);
    };
  }, [run]);

  return (
    <span className={className} onMouseEnter={run} aria-label={text}>
      {/* Gleiche Breite für jedes Zeichen, damit der Name beim Flackern nicht springt.
          Wörter einzeln, damit ein Umbruch nur zwischen ihnen passiert. */}
      <span aria-hidden>
        {words(text).map(({ word, offset }, w) => (
          <span key={w}>
            {w > 0 && " "}
            <span className="inline-block whitespace-nowrap">
              {word.split("").map((orig, j) => {
                const ch = shown[offset + j] ?? orig;
                return (
                  <span key={j} className={`inline-block w-[1ch] text-center transition-opacity duration-150 ${ch !== orig ? "opacity-60" : ""}`}>
                    {ch}
                  </span>
                );
              })}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}
