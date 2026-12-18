"use client";

import { Ticket } from "lucide-react";
import { useSyncExternalStore } from "react";
import { CopyField } from "@/components/CopyField";

// Gutschrift nach dem Löschen einer mit Guthaben bezahlten Bestellung. Der Code steht nur im Teil hinter "#" in der
// Adresse: Den schickt der Browser nie an den Server, er landet also in keinem Log.
const readHash = () => new URLSearchParams(window.location.hash.slice(1)).get("gutschrift");

export function CreditFromHash() {
  const code = useSyncExternalStore(
    (cb) => {
      window.addEventListener("hashchange", cb);
      return () => window.removeEventListener("hashchange", cb);
    },
    readHash,
    () => null,
  );
  if (!code) return null;
  return (
    <div className="card mt-8 w-full animate-fade-up space-y-3 border-jade/50 p-5 text-left">
      <p className="flex items-center gap-2 font-medium text-mint">
        <Ticket className="h-4 w-4 text-jade" /> Dein Guthaben ist nicht verloren
      </p>
      <p className="text-sm text-mint/55">
        Die Bestellung war mit Guthaben bezahlt und noch nicht verschickt. Den Betrag bekommst du als <b>neuen Code</b>. Jetzt
        notieren, er wird nicht noch einmal angezeigt:
      </p>
      <CopyField value={code} />
    </div>
  );
}
