import { Activity } from "lucide-react";
import { delay } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { TrafficDashboard } from "./TrafficDashboard";

export const metadata = { title: "Traffic – Admin" };

export default async function TrafficPage() {
  await requireAdmin();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex animate-fade-up items-center gap-2 text-2xl font-semibold tracking-tight text-mint">
          <Activity className="h-6 w-6 text-jade" /> Traffic
        </h1>
        <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
          Seitenaufrufe in Echtzeit, komplett anonym: gezählt werden nur Seite und Herkunfts-Domain, keine IP, kein Cookie, keine
          Kennung. Deshalb gibt es keine „Besucher“, nur Aufrufe. Gezählt werden Startseite, Bestellen, FAQ und Support; deine eigenen
          Aufrufe als angemeldeter Admin nicht.
        </p>
      </div>
      <TrafficDashboard />
    </div>
  );
}
