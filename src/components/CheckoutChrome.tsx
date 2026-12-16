import { ArrowLeft, Check, Lock } from "lucide-react";
import Link from "next/link";
import { Brand } from "./Brand";

const STEPS = ["Produkt & Empfänger", "Bezahlen", "Label erhalten"];

/** Schlanker Kopfbereich für den Bestellprozess: Logo, Fortschritt, Weg zurück. */
export function CheckoutHeader({ step, backHref = "/", backLabel = "Zurück zur Übersicht" }: { step: 1 | 2 | 3; backHref?: string; backLabel?: string }) {
  return (
    <header className="sticky top-0 z-30 animate-fade-in border-b border-mint/10 bg-ink/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2.5">
        <Brand />
        <span className="hidden items-center gap-1.5 text-xs text-mint/50 sm:flex">
          <Lock className="h-3.5 w-3.5 text-jade" />
          Sichere Bestellung
        </span>
      </div>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 pb-3">
        <Link href={backHref} className="group inline-flex shrink-0 items-center gap-1.5 text-sm text-mint/50 transition hover:text-mint">
          <ArrowLeft className="h-4 w-4 transition duration-300 group-hover:-translate-x-1" />
          <span className="hidden sm:inline">{backLabel}</span>
        </Link>
        <Progress step={step} />
      </div>
    </header>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-2 text-xs sm:gap-3">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const active = n === step;
        return (
          <li key={label} className="flex items-center gap-2 sm:gap-3">
            {i > 0 && <span className={`h-px w-4 sm:w-10 ${done || active ? "bg-jade" : "bg-mint/15"}`} />}
            <span className="flex items-center gap-2">
              <span
                className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold transition ${
                  done ? "bg-jade text-ink" : active ? "bg-mint text-ink shadow-[0_0_0_4px_rgba(176,228,204,0.15)]" : "bg-mint/10 text-mint/40"
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : n}
              </span>
              <span className={`hidden md:inline ${active ? "text-mint" : "text-mint/40"}`}>{label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
