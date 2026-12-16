"use client";

import { PackageCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * Logo aus /public (logo-small.webp für kleine, logo.webp für große Darstellung).
 * Fehlt die Datei, erscheint ein Ersatz-Symbol, damit nichts kaputt aussieht.
 */
export function LogoMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  // Fehler, die vor dem Hydrieren passiert sind, löst onError nicht mehr aus
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed) {
    return (
      <span
        className={`grid place-items-center rounded-xl bg-gradient-to-br from-jade to-forest shadow-[0_8px_30px_-8px_rgba(64,138,113,0.8)] ${className}`}
        style={{ width: size, height: size }}
      >
        <PackageCheck className="text-mint" style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={2} />
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={size <= 96 ? "/logo-small.webp" : "/logo.webp"}
      alt=""
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className={`rounded-xl object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
