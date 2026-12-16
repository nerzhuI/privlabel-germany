import { Wrench } from "lucide-react";
import Link from "next/link";

/** Hinweis im Wartungsmodus. Bestehende Bestellungen bleiben über ihren Link erreichbar. */
export function MaintenanceNotice({ message, compact }: { message: string; compact?: boolean }) {
  return (
    <div className={`card animate-fade-up border-amber-400/30 bg-amber-400/5 ${compact ? "p-4" : "p-6 sm:p-8"}`} role="status">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-400/15 text-amber-300">
          <Wrench className="h-4 w-4" />
        </span>
        <div className="space-y-1.5">
          <p className="font-semibold text-mint">Der Shop ist gerade in Wartung</p>
          <p className="text-sm text-mint/65">{message || "Neue Bestellungen sind kurz nicht möglich. Bitte versuche es später noch einmal."}</p>
          <p className="text-sm text-mint/50">
            Du hast schon bestellt? Deine Bestellung, dein Label und der Support funktionieren weiter über den Link zu deiner
            Bestellung. Ohne Link:{" "}
            <Link href="/support" className="text-jade underline-offset-4 hover:underline">
              Support
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
