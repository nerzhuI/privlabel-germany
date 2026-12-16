import { existsSync } from "node:fs";
import path from "node:path";
import { LogoMark } from "@/components/LogoMark";
import { delay } from "@/components/ui";

const has = (f: string) => existsSync(path.join(process.cwd(), "public", f));

/**
 * Großes Logo im Startbereich.
 * 1. Loop-Video (public/logo-animated.mp4/.webm, aus dem GIF auf 60 fps interpoliert)
 * 2. sonst animiertes Bild (logo-animated.webp/.gif)
 * 3. sonst Standbild
 */
export function HeroLogo() {
  const video = has("logo-animated.mp4") || has("logo-animated.webm");
  const image = ["logo-animated.webp", "logo-animated.gif"].find(has);
  const frame = "h-[340px] w-[340px] rounded-[2.5rem] shadow-[0_30px_80px_-30px_rgba(64,138,113,0.7)] ring-1 ring-mint/10";

  return (
    <div id="hero-logo" className="relative order-first mx-auto hidden animate-scale-in lg:order-last lg:block" style={delay(200)}>
      {/* Weiches Leuchten hinter dem Logo */}
      <span className="absolute inset-10 rounded-full bg-jade/25 blur-3xl" />
      <div className="relative">
        {video ? (
          <video
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            poster={has("logo-animated-poster.webp") ? "/logo-animated-poster.webp" : undefined}
            aria-label="Logo"
            className={`object-cover ${frame}`}
          >
            {has("logo-animated.mp4") && <source src="/logo-animated.mp4" type="video/mp4" />}
            {has("logo-animated.webm") && <source src="/logo-animated.webm" type="video/webm" />}
          </video>
        ) : image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/${image}`} alt="Logo" width={340} height={340} className={frame} />
        ) : (
          <LogoMark size={340} className={frame} />
        )}
      </div>
    </div>
  );
}
