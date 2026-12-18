import { Ban, Clock, ExternalLink, ShieldCheck, Ticket, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { CopyField } from "@/components/CopyField";
import { SubmitButton } from "@/components/SubmitButton";
import { Brand, delay } from "@/components/ui";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/products";
import { deletionDate } from "@/lib/retentionRules";
import { isVoucherPurchase } from "@/lib/vouchers";
import { deleteVoucherPurchase } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dein Guthaben – Privlabel Germany", robots: { index: false } };

export default async function VoucherPurchase({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await db.order.findUnique({ where: { publicToken: token } });
  if (!order || !isVoucherPurchase(order.productCode)) notFound();
  const deleteOn = deletionDate(order)?.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });

  return (
    <>
      <header className="mx-auto max-w-6xl animate-fade-in px-5 py-3">
        <Brand />
      </header>
      <main className="mx-auto max-w-xl space-y-6 px-5 pb-24 pt-8">
        {order.status === "FULFILLED" && order.voucherCode ? (
          <>
            <section className="flex flex-col items-center text-center">
              <span className="grid h-20 w-20 animate-scale-in place-items-center rounded-full bg-gradient-to-br from-jade to-forest text-ink">
                <Ticket className="h-9 w-9" strokeWidth={2.2} />
              </span>
              <h1 className="text-gradient mt-6 animate-fade-up text-3xl font-semibold tracking-tight" style={delay(150)}>
                {formatPrice(order.priceCents)} Guthaben
              </h1>
              <p className="mt-2 animate-fade-up text-mint/55" style={delay(220)}>
                Dein Code. Notier ihn jetzt (abschreiben, Passwort-Manager, ausdrucken). Wer ihn kennt, kann ihn einlösen.
              </p>
            </section>

            <div className="animate-fade-up" style={delay(280)}>
              <CopyField value={order.voucherCode} large />
            </div>

            <section className="card animate-fade-up space-y-3 p-5 text-sm text-mint/60" style={delay(340)}>
              <p>
                Einlösen: Beim <Link href="/bestellen" className="text-jade hover:underline">Bestellen</Link> als Zahlart
                „Guthaben-Code“ wählen und den Code eingeben. Was übrig bleibt, kannst du für weitere Labels nutzen.
              </p>
              <p>Am besten nicht sofort einlösen, sondern erst später: Dann passt auch der Zeitpunkt nicht zur Zahlung.</p>
            </section>

            <section className="card animate-fade-up space-y-3 border-jade/40 p-5" style={delay(400)}>
              <p className="flex items-center gap-2 font-medium text-mint">
                <ShieldCheck className="h-4 w-4 text-jade" /> Verbindung zur Zahlung löschen
              </p>
              <p className="text-sm text-mint/55">
                Solange diese Seite existiert, hängt dein Code bei uns noch an der Zahlung. Hast du ihn notiert, lösch den Kauf:
                Dann weiß niemand mehr, welche Zahlung zu welchem Code gehört. Der Code bleibt gültig, diese Seite ist danach weg.
                {deleteOn && ` Sonst löschen wir den Kauf am ${deleteOn} automatisch.`}
              </p>
              <form action={deleteVoucherPurchase}>
                <input type="hidden" name="token" value={token} />
                <SubmitButton
                  className="btn border border-danger/40 bg-danger/10 text-danger hover:border-danger/70 hover:bg-danger/20"
                  pendingText="Lösche …"
                  confirm="Hast du den Code sicher notiert? Diese Seite ist danach weg und der Code wird nirgends mehr angezeigt."
                >
                  <Trash2 className="h-4 w-4" />
                  Code ist notiert – Kauf jetzt löschen
                </SubmitButton>
              </form>
            </section>
          </>
        ) : order.status === "PENDING_PAYMENT" ? (
          <section className="flex flex-col items-center gap-4 text-center">
            <AutoRefresh everyMs={5000} />
            <span className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-forest/80 to-ink-600 text-mint">
              <Clock className="h-9 w-9" />
            </span>
            <h1 className="text-gradient text-3xl font-semibold tracking-tight">Warte auf Zahlung</h1>
            <p className="text-mint/55">
              {formatPrice(order.priceCents)} Guthaben. Sobald die Zahlung bestätigt ist, erscheint hier dein Code. Die Seite
              aktualisiert sich automatisch.
            </p>
            {order.paymentUrl && (
              <a href={order.paymentUrl} className="btn-primary group">
                Weiter zur Zahlung <ExternalLink className="h-4 w-4 opacity-60" />
              </a>
            )}
          </section>
        ) : (
          <section className="flex flex-col items-center gap-4 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-danger/70 to-ink-600 text-mint">
              <Ban className="h-9 w-9" />
            </span>
            <h1 className="text-gradient text-3xl font-semibold tracking-tight">Kein Guthaben</h1>
            <p className="text-mint/55">
              {order.status === "CANCELLED"
                ? "Dieser Kauf wurde abgebrochen oder storniert. Es wurde kein Code ausgegeben bzw. er ist nicht mehr gültig."
                : "Die Zahlung ist eingegangen, der Code wird gerade erstellt. Bitte lade die Seite gleich neu."}
            </p>
            <Link href="/guthaben" className="btn-secondary">
              Zum Guthaben
            </Link>
          </section>
        )}
      </main>
    </>
  );
}
