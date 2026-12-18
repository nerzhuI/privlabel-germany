import { delay } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { formatPrice } from "@/lib/products";
import { voucherStats } from "@/lib/vouchers";
import { CreateVoucherForm } from "./form";

export default async function AdminVouchers() {
  const me = await requireAdmin();
  const stats = await voucherStats();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="animate-fade-up text-2xl font-semibold tracking-tight text-mint">Guthaben</h1>
        <p className="max-w-3xl animate-fade-up text-sm text-mint/45" style={delay(60)}>
          Kunden kaufen unter /guthaben Codes zu 10, 25, 50 oder 100 € und bezahlen damit später Labels. Gespeichert sind nur
          Prüfsumme und Restbetrag je Code, keine Codes, keine Käufe, keine Einlösungen. Deshalb gibt es hier auch keine Liste,
          nur Summen.
        </p>
      </div>

      <div className="grid animate-fade-up gap-4 sm:grid-cols-2" style={delay(100)}>
        <div className="card p-5">
          <p className="label">Gültige Codes</p>
          <p className="mt-2 text-3xl font-semibold text-mint">{stats.count}</p>
        </div>
        <div className="card p-5">
          <p className="label">Offenes Guthaben</p>
          <p className="mt-2 text-3xl font-semibold text-mint">{formatPrice(stats.openCents)}</p>
          <p className="mt-1 text-xs text-mint/40">bereits bezahlt, Labels noch nicht eingelöst</p>
        </div>
      </div>

      {me.isAdmin && (
        <section className="card max-w-xl animate-fade-up space-y-4 p-6" style={delay(140)}>
          <h2 className="font-semibold text-mint">Code von Hand erstellen</h2>
          <p className="text-sm text-mint/45">
            Für Kulanz oder Erstattungen. Der Code wird nur einmal angezeigt; Betrag und Grund stehen im Protokoll und gehen als
            Sicherheits-Mail raus.
          </p>
          <CreateVoucherForm />
        </section>
      )}
    </div>
  );
}
