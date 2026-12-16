"use client";

import { Check, Copy } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

// Aktuelle Seiten-URL: im Browser window.location, auf dem Server leer (kein Hydration-Fehler)
const noSubscribe = () => () => {};
const currentHref = () => window.location.href;
const serverHref = () => "";

/** Wert mit Kopier-Button. Ohne `value` wird die aktuelle Seiten-URL angezeigt. */
export function CopyField({ value, large }: { value?: string; large?: boolean }) {
  const href = useSyncExternalStore(noSubscribe, currentHref, serverHref);
  const text = value ?? href;
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex items-center gap-2 rounded-2xl border border-mint/10 bg-ink-900/70 p-1.5 pl-4">
      <input
        readOnly
        value={text}
        onFocus={(e) => e.target.select()}
        className={`min-w-0 flex-1 bg-transparent font-mono text-mint outline-none ${large ? "text-lg tracking-wider sm:text-xl" : "text-xs"}`}
      />
      <button
        type="button"
        aria-label="Kopieren"
        onClick={async (e) => {
          try {
            await navigator.clipboard.writeText(text);
          } catch {
            // Fallback, wenn die Zwischenablage-API blockiert ist
            const input = e.currentTarget.parentElement?.querySelector("input");
            input?.select();
            document.execCommand("copy");
          }
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition duration-300 ${copied ? "bg-jade text-ink" : "bg-mint/10 text-mint hover:bg-mint/20"}`}
      >
        <span key={copied ? "y" : "n"} className="animate-scale-in">
          {copied ? <Check className="h-4 w-4" strokeWidth={3} /> : <Copy className="h-4 w-4" />}
        </span>
      </button>
    </div>
  );
}
