import { ArrowRight, LifeBuoy, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Brand } from "./Brand";
import { TRANSPARENCY_URL } from "@/lib/site";

const NAV: { href: string; label: string; badge?: string }[] = [
  { href: "/#ablauf", label: "So geht's" },
  { href: "/#produkte", label: "Produkte" },
  { href: "/guthaben", label: "Guthaben", badge: "neu" },
  { href: "/faq", label: "FAQ" },
];

/** Header für die Info-Seiten (Start, FAQ). */
export function SiteHeader({ hideLogoWhileVisible }: { hideLogoWhileVisible?: string }) {
  return (
    <header className="sticky top-0 z-30 animate-fade-in bg-ink/60 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2.5">
        <Brand hideWhileVisible={hideLogoWhileVisible} />
        <nav className="flex items-center gap-1 text-sm">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="relative hidden rounded-lg px-3 py-2 text-mint/60 transition hover:bg-mint/5 hover:text-mint md:block">
              {n.label}
              {n.badge && (
                <span className="absolute -bottom-0.5 right-0 rounded-full bg-jade px-1 text-[9px] font-semibold leading-[13px] text-ink">
                  {n.badge}
                </span>
              )}
            </Link>
          ))}
          <Link href="/support" className="rounded-lg px-3 py-2 text-mint/60 transition hover:bg-mint/5 hover:text-mint" aria-label="Support">
            <LifeBuoy className="h-4 w-4 md:hidden" />
            <span className="hidden md:inline">Support</span>
          </Link>
          <Link href="/bestellen" className="btn-primary group ml-2 px-4 py-2">
            Bestellen
            <ArrowRight className="hidden h-4 w-4 transition duration-300 group-hover:translate-x-0.5 sm:block" />
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-mint/10">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-mint/40 sm:flex-row">
        <span className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-jade" />
          Original-Labels von DHL und Deutsche Post
        </span>
        <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2">
          <Link href="/bestellen" className="transition hover:text-mint">Bestellen</Link>
          <Link href="/guthaben" className="transition hover:text-mint">Guthaben</Link>
          <Link href="/faq" className="transition hover:text-mint">FAQ</Link>
          <Link href="/support" className="transition hover:text-mint">Support</Link>
          <a href={TRANSPARENCY_URL} target="_blank" rel="noopener noreferrer" className="transition hover:text-mint">
            Quellcode & Transparenz
          </a>
        </nav>
      </div>
    </footer>
  );
}
