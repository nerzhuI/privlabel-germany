import { ScrollText } from "lucide-react";
import { delay } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { LogViewer } from "./LogViewer";

export const metadata = { title: "Logs – Admin" };

export default async function LogsPage() {
  await requireAdmin();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex animate-fade-up items-center gap-2 text-2xl font-semibold tracking-tight text-mint">
          <ScrollText className="h-6 w-6 text-jade" /> Logs
        </h1>
        <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
          Server-Log des Shops: Bestellereignisse, Zahlungen, Webhooks, E-Mails, Admin-Aktionen und Fehler. Liegt nur im Arbeitsspeicher
          (die letzten 3000 Zeilen) und ist nach einem Neustart leer. Taste <kbd className="rounded bg-mint/10 px-1.5 font-mono">s</kbd>{" "}
          hält das Mitscrollen an bzw. setzt es fort.
        </p>
      </div>
      <LogViewer />
    </div>
  );
}
