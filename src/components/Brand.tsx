"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "./LogoMark";
import { ScrambleText } from "./ScrambleText";

export const SITE_NAME = "Privlabel Germany";

type Props = {
  href?: string;
  suffix?: string;
  size?: number;
  /**
   * ID eines Elements (z. B. das große Logo im Startbereich). Solange es sichtbar ist,
   * bleibt das Header-Logo ausgeblendet und gleitet erst herein, wenn man daran vorbeigescrollt hat.
   */
  hideWhileVisible?: string;
  /** Höhe des mitlaufenden Headers, damit "hinter dem Header" als nicht sichtbar zählt */
  headerOffset?: number;
};

/** Logo + Name, oben links auf jeder Seite. */
export function Brand({ href = "/", suffix, size = 75, hideWhileVisible, headerOffset = 96 }: Props) {
  // Mit Beobachtung starten wir ausgeblendet, damit das Logo nicht kurz aufblitzt
  const [showLogo, setShowLogo] = useState(!hideWhileVisible);

  useEffect(() => {
    if (!hideWhileVisible) return;
    const target = document.getElementById(hideWhileVisible);

    // Sichtbar = irgendein Teil des großen Logos liegt zwischen Header-Unterkante und Fensterende.
    // Ist es nicht da oder ausgeblendet (z. B. auf dem Handy), wird das Header-Logo gezeigt.
    const update = () => {
      if (!target || target.offsetParent === null) return setShowLogo(true);
      const r = target.getBoundingClientRect();
      const visible = r.bottom > headerOffset && r.top < window.innerHeight;
      setShowLogo(!visible);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [hideWhileVisible, headerOffset]);

  return (
    <Link href={href} className="group inline-flex items-center text-lg font-semibold tracking-tight text-mint">
      <span
        aria-hidden={!showLogo}
        className="block overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          width: showLogo ? size : 0,
          marginRight: showLogo ? 14 : 0,
          opacity: showLogo ? 1 : 0,
          transform: showLogo ? "scale(1) rotate(0deg)" : "scale(0.4) rotate(-12deg)",
        }}
      >
        <span className="block">
          <LogoMark size={size} className="rounded-none" />
        </span>
      </span>
      <span className="transition-transform duration-500">
        <ScrambleText
          text={SITE_NAME}
          className="font-brand text-[1.4rem] font-normal uppercase leading-none tracking-[0.08em] text-mint [text-shadow:0_0_12px_rgba(64,138,113,0.8)] sm:text-[1.9rem]"
        />
        {suffix && <span className="ml-3 font-sans text-base text-mint/40">{suffix}</span>}
      </span>
    </Link>
  );
}
