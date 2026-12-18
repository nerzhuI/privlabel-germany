import { CalendarClock, Coins, EyeOff, Link2Off, ShieldCheck, TriangleAlert } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { delay } from "@/components/ui";
import { enabledPaymentProviders } from "@/lib/payments";
import { formatPrice } from "@/lib/products";
import { RETENTION } from "@/lib/retentionRules";
import { getShopSettings } from "@/lib/settings";
import { VOUCHER_AMOUNTS, VOUCHER_YEARS } from "@/lib/vouchers";
import { BalanceForm, BuyForm } from "./forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Guthaben – Privlabel Germany" };

const REASONS = [
  {
    icon: Link2Off,
    title: "Zahlung und Sendung sind getrennt",
    text: "Bei PayPal oder Karte sieht der Zahlungsanbieter, wer bezahlt hat – und wir sehen es in unserem PayPal- bzw. Stripe-Konto. Bei einer normalen Bestellung hängt diese Zahlung direkt an der Bestellung mit der Empfängeradresse. Beim Guthaben bezahlst du nur den Code. Wenn du ihn einlöst, speichern wir nicht, welcher Code bezahlt hat: Die Bestellung zeigt nur „Guthaben“.",
  },
  {
    icon: EyeOff,
    title: "Der Code kennt keine Bestellungen",
    text: "In unserer Datenbank steht vom Code nur eine Prüfsumme (nicht der Code selbst) und der Restbetrag – keine Zahlung, keine Uhrzeit, kein Verlauf, keine Bestellungen. Ist das Guthaben aufgebraucht, wird auch das gelöscht.",
  },
  {
    icon: Coins,
    title: "Betrag passt zu keinem Label",
    text: "Guthaben gibt es nur in festen Beträgen. Eine PayPal-Zahlung über 25 € passt zu keinem Labelpreis und lässt sich so keiner Sendung zuordnen – erst recht nicht, wenn du mehrere Labels mit einem Code bezahlst.",
  },
  {
    icon: CalendarClock,
    title: "Zeitpunkt passt nicht zusammen",
    text: "Löst du den Code erst Tage später ein, lässt sich die Zahlung auch über den Zeitpunkt nicht mehr mit einer Sendung in Verbindung bringen.",
  },
];

export default async function VoucherPage({ searchParams }: { searchParams: Promise<{ kauf?: string }> }) {
  const { kauf } = await searchParams;
  const [settings, providers] = await Promise.all([getShopSettings(), enabledPaymentProviders()]);
  const methods = providers.filter((p) => p.id !== "voucher").map((p) => ({ id: p.id, label: p.label, hint: p.hint }));
  const amounts = VOUCHER_AMOUNTS.map((c) => ({ cents: c, label: formatPrice(c) }));

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl space-y-10 px-5 pb-20 pt-8">
        <section className="max-w-3xl">
          <p className="label animate-fade-up">Guthaben</p>
          <h1 className="text-gradient mt-2 animate-fade-up text-3xl font-semibold tracking-tight sm:text-4xl" style={delay(60)}>
            Erst bezahlen, später anonym verschicken
          </h1>
          <p className="mt-3 animate-fade-up text-mint/60" style={delay(120)}>
            Kauf Guthaben und bezahl deine Labels später mit einem Code. So hängt deine Zahlung nie an einer Sendung: Wer die
            Zahlung sieht, sieht nicht, was du an wen schickst.
          </p>
        </section>

        {kauf === "geloescht" && (
          <p className="card flex animate-fade-up items-center gap-3 border-jade/50 p-4 text-sm text-mint">
            <ShieldCheck className="h-5 w-5 shrink-0 text-jade" />
            Kauf gelöscht. Bei uns gibt es jetzt keine Verbindung mehr zwischen deiner Zahlung und deinem Code. Der Code bleibt
            gültig.
          </p>
        )}

        <section className="grid gap-4 sm:grid-cols-2">
          {REASONS.map((r, i) => (
            <div key={r.title} className="card animate-fade-up space-y-2 p-5" style={delay(160 + i * 60)}>
              <p className="flex items-center gap-2 font-medium text-mint">
                <r.icon className="h-4 w-4 text-jade" /> {r.title}
              </p>
              <p className="text-sm leading-relaxed text-mint/55">{r.text}</p>
            </div>
          ))}
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="card animate-fade-up space-y-5 p-6" style={delay(420)}>
            <h2 className="text-lg font-semibold text-mint">Guthaben kaufen</h2>
            {settings.maintenance || methods.length === 0 ? (
              <p className="text-sm text-mint/55">Gerade ist kein Kauf möglich. Bitte versuche es später noch einmal.</p>
            ) : (
              <BuyForm amounts={amounts} methods={methods} />
            )}
          </section>

          <div className="space-y-6">
            <section className="card animate-fade-up space-y-4 p-6" style={delay(480)}>
              <h2 className="text-lg font-semibold text-mint">Guthaben abfragen</h2>
              <BalanceForm />
            </section>

            <section className="card animate-fade-up space-y-3 p-6 text-sm text-mint/55" style={delay(540)}>
              <p className="flex items-center gap-2 font-medium text-mint">
                <TriangleAlert className="h-4 w-4 text-jade" /> So bleibt es anonym
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>Löse den Code nicht direkt nach dem Kauf ein, sondern später.</li>
                <li>Bezahl mehrere Labels mit einem Code.</li>
                <li>
                  Lösch den Kauf, sobald du den Code notiert hast (Knopf auf der Kaufseite). Sonst löschen wir ihn nach{" "}
                  {RETENTION.labelDays} Tagen.
                </li>
                {methods.some((m) => m.id === "btcpay") && <li>Am anonymsten: Guthaben mit Bitcoin kaufen.</li>}
              </ul>
              <p className="pt-1 text-xs text-mint/40">
                Ehrlich gesagt: Der Zahlungsanbieter weiß weiterhin, dass du bei uns Guthaben gekauft hast. Wer deinen Code kennt,
                kann ihn einlösen – behandle ihn wie Bargeld. Unbenutzte Codes verfallen nach {VOUCHER_YEARS} Jahren, eine
                Auszahlung ist nicht möglich.
              </p>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
