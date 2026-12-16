import { CircleCheck, CircleOff, CreditCard, Package, SlidersHorizontal, TriangleAlert, Wrench } from "lucide-react";
import Link from "next/link";
import { delay } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { paymentProviderStatus } from "@/lib/payments";
import { KIND_LABEL, PRODUCTS, formatPrice, type ProductKind } from "@/lib/products";
import { getShopSettings } from "@/lib/settings";
import { MaintenanceForm, ToggleSwitch } from "./forms";

export const metadata = { title: "Einstellungen – Admin" };

export default async function SettingsPage() {
  const me = await requireAdmin();
  const [settings, payments] = await Promise.all([getShopSettings(), paymentProviderStatus()]);
  const kinds: ProductKind[] = ["PARCEL", "LETTER"];
  const usablePayments = payments.filter((p) => p.configured && p.switchedOn).length;
  const usableProducts = PRODUCTS.filter((p) => !settings.disabledProducts.includes(p.code)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex animate-fade-up items-center gap-2 text-2xl font-semibold tracking-tight text-mint">
            <SlidersHorizontal className="h-6 w-6 text-jade" /> Einstellungen
          </h1>
          <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
            Wirkt sofort im Shop. Bestehende Bestellungen sind davon nicht betroffen: Ihre Seiten, Zahlungen und Labels laufen weiter.
          </p>
        </div>
        {me.isAdmin && (
          <Link href="/admin/konfiguration" className="btn-secondary animate-fade-up px-3 py-2 text-sm">
            <SlidersHorizontal className="h-4 w-4" /> Konfiguration (.env)
          </Link>
        )}
      </div>

      {/* Wartungsmodus */}
      <section
        className={`card animate-fade-up space-y-4 p-6 ${settings.maintenance ? "border-amber-400/40 bg-amber-400/5" : ""}`}
        style={delay(100)}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="label flex items-center gap-2">
            <Wrench className="h-4 w-4" /> Wartungsmodus
          </h2>
          <span className={`chip ${settings.maintenance ? "border-amber-400/40 text-amber-300" : ""}`}>
            {settings.maintenance ? "AN – Shop gesperrt" : "aus – Shop offen"}
          </span>
        </div>
        <p className="text-sm text-mint/55">
          Sperrt neue Bestellungen. Startseite und Bestellseite zeigen einen Hinweis. Weiter erreichbar bleiben: Bestellseiten über ihren
          Link (Status, Label, Bezahlen, Löschen), Support, Zahlungs-Webhooks und der Admin-Bereich.
        </p>
        {me.isAdmin ? (
          <MaintenanceForm on={settings.maintenance} message={settings.maintenanceMessage} />
        ) : (
          <p className="text-sm text-mint/40">Nur Benutzer mit Admin-Rolle können den Wartungsmodus schalten.</p>
        )}
      </section>

      {/* Zahlarten */}
      <section className="card animate-fade-up divide-y divide-mint/5" style={delay(160)}>
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <h2 className="label flex items-center gap-2">
            <CreditCard className="h-4 w-4" /> Zahlarten
          </h2>
          {usablePayments === 0 && (
            <span className="flex items-center gap-1.5 text-xs text-danger">
              <TriangleAlert className="h-3.5 w-3.5" /> Keine Zahlart verfügbar: Kunden können nicht bestellen
            </span>
          )}
        </div>
        {payments.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div>
              <p className="font-medium text-mint">{p.label}</p>
              <p className={`flex items-center gap-1.5 text-xs ${p.configured ? "text-mint/45" : "text-danger"}`}>
                {p.configured ? (
                  <>
                    <CircleCheck className="h-3 w-3 text-jade" /> eingerichtet
                  </>
                ) : (
                  <>
                    <CircleOff className="h-3 w-3" /> nicht eingerichtet (Zugangsdaten fehlen), für Kunden unsichtbar
                  </>
                )}
              </p>
            </div>
            <ToggleSwitch kind="payments" id={p.id} on={p.switchedOn} label={p.label} />
          </div>
        ))}
      </section>

      {/* Produkte */}
      <section className="card animate-fade-up divide-y divide-mint/5" style={delay(220)}>
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <h2 className="label flex items-center gap-2">
            <Package className="h-4 w-4" /> Produkte
          </h2>
          <span className="text-xs text-mint/45">
            {usableProducts} von {PRODUCTS.length} im Shop
          </span>
        </div>
        {kinds.map((kind) => (
          <div key={kind} className="px-6 py-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-mint/40">{KIND_LABEL[kind]}</p>
            <div className="divide-y divide-mint/5">
              {PRODUCTS.filter((p) => p.kind === kind).map((p) => {
                const on = !settings.disabledProducts.includes(p.code);
                return (
                  <div key={p.code} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <div className={on ? "" : "opacity-50"}>
                      <p className="text-sm font-medium text-mint">{p.name}</p>
                      <p className="text-xs text-mint/45">
                        {formatPrice(p.priceCents)} · Einkauf {formatPrice(p.costCents)} · {p.code}
                      </p>
                    </div>
                    <ToggleSwitch kind="products" id={p.code} on={on} label={p.name} />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
