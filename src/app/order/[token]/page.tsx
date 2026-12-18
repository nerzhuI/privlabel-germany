import {
  Ticket,
  ArrowDown,
  Bitcoin,
  CreditCard,
  Bookmark,
  Check,
  Clock,
  Download,
  ExternalLink,
  FlaskConical,
  LifeBuoy,
  Mail,
  MapPin,
  Printer,
  Radar,
  Send,
  Store,
  Trash2,
  TriangleAlert,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { isVoucherPurchase } from "@/lib/vouchers";
import { NewTicketForm, ReplyForm } from "@/app/support/TicketForms";
import { hasShipmentData } from "@/lib/deleteOrder";
import { DeleteOrder } from "./DeleteOrder";
import { LabelDownload } from "./LabelDownload";
import { deletionDate } from "@/lib/retentionRules";
import { AutoRefresh } from "@/components/AutoRefresh";
import { CopyField } from "@/components/CopyField";
import { Conversation, TicketBadge } from "@/components/support";
import { Brand, delay } from "@/components/ui";
import { db } from "@/lib/db";
import { formatPrice, getProduct, trackingUrl } from "@/lib/products";
import type { Recipient, Sender } from "@/lib/shipping/types";

export const dynamic = "force-dynamic";

const HERO: Record<string, { icon: LucideIcon; title: string; text: string; tone: "ok" | "wait" | "bad" }> = {
  FULFILLED: { icon: Check, title: "Alles bereit", text: "Dein Label ist fertig zum Ausdrucken.", tone: "ok" },
  PAID: { icon: Clock, title: "Bezahlt", text: "Danke! Wir erstellen dein Label jetzt. Sobald es fertig ist, erscheinen Sendungsnummer und Label hier auf dieser Seite. Speichere dir den Link und schau später wieder vorbei.", tone: "wait" },
  PENDING_PAYMENT: { icon: Clock, title: "Warte auf Zahlung", text: "Sobald die Zahlung bestätigt ist, erscheint hier deine Sendungsnummer. Die Seite aktualisiert sich automatisch.", tone: "wait" },
  FAILED: { icon: TriangleAlert, title: "Da ist etwas schiefgelaufen", text: "Die Sendung konnte nicht erstellt werden. Wir kümmern uns darum. Ruf diese Seite später über deinen Bestell-Link wieder auf.", tone: "bad" },
  CANCELLED: { icon: X, title: "Storniert", text: "Diese Bestellung wurde storniert.", tone: "bad" },
};

const TONE = {
  ok: "from-jade to-forest text-mint",
  wait: "from-forest/80 to-ink-600 text-mint",
  bad: "from-danger/40 to-ink-600 text-danger",
};

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await db.order.findUnique({
    where: { publicToken: token },
    include: { tickets: { orderBy: { createdAt: "desc" }, include: { messages: { orderBy: { createdAt: "asc" } } } } },
  });
  if (!order) notFound();
  // Guthaben-Kauf: eigene Seite (Rücksprung von PayPal/Stripe/BTCPay landet hier)
  if (isVoucherPurchase(order.productCode)) redirect(`/guthaben/kauf/${token}`);

  const product = getProduct(order.productCode);
  const r = JSON.parse(order.recipientJson) as Recipient;
  const sender = order.senderJson ? (JSON.parse(order.senderJson) as Sender) : null;
  // Päckchen haben keine Sendungsverfolgung
  const tracking = order.shipmentNo && product?.tracking !== false ? trackingUrl(order.shipmentNo) : null;
  let hero = HERO[order.status] ?? HERO.PENDING_PAYMENT;
  // Abgelaufene Bitcoin-Rechnung oder Stripe-Zahlseite: klarer sagen, was passiert ist
  if (order.status === "CANCELLED" && !order.shipmentNo && (order.paymentProvider === "btcpay" || order.paymentProvider === "stripe")) {
    hero = { ...hero, title: "Zahlungsfrist abgelaufen", text: "Für diese Bestellung ist keine Zahlung eingegangen. Bestell einfach neu." };
  }
  const waiting = order.status === "PENDING_PAYMENT" || order.status === "PAID";
  const isLetter = product?.kind === "LETTER";
  const activeTicket = order.tickets.find((t) => t.status !== "CLOSED");
  const deleteOn = deletionDate(order);
  const deleteOnText = deleteOn?.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });

  const steps = isLetter
    ? [
        { icon: Download, text: "Marke als PDF herunterladen" },
        { icon: Printer, text: "Ausdrucken und oben rechts auf den Umschlag kleben" },
        { icon: Mail, text: "In einen Briefkasten werfen" },
      ]
    : [
        { icon: Download, text: "Label als PDF herunterladen" },
        { icon: Printer, text: "Ausdrucken und gut sichtbar aufkleben" },
        { icon: Store, text: "An Packstation oder in der Filiale abgeben" },
      ];

  return (
    <>
      <header className="mx-auto max-w-6xl animate-fade-in px-5 py-3">
        <Brand />
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-5 pb-24 pt-6">
        {/* Kopfbereich mit animiertem Status-Icon */}
        <section className="flex flex-col items-center text-center">
          <span className="relative grid h-20 w-20 place-items-center">
            {hero.tone === "ok" && <span className="absolute inset-0 animate-ring-out rounded-full bg-jade/40" />}
            <span className={`relative grid h-20 w-20 animate-scale-in place-items-center rounded-full bg-gradient-to-br ${TONE[hero.tone]}`}>
              <hero.icon className="h-9 w-9" strokeWidth={2.5} />
            </span>
          </span>
          <h1 className="text-gradient mt-6 animate-fade-up text-3xl font-semibold tracking-tight sm:text-4xl" style={delay(150)}>
            {hero.title}
          </h1>
          <p className="mt-2 max-w-md animate-fade-up text-mint/55" style={delay(220)}>
            {hero.text}
          </p>
          <p className="mt-4 animate-fade-up text-sm text-mint/40" style={delay(280)}>
            {product?.name} · {formatPrice(order.priceCents)}
          </p>
          {deleteOnText && order.status !== "FULFILLED" && (
            <p className="mt-1 animate-fade-up text-xs text-mint/35" style={delay(290)}>
              {order.status === "PENDING_PAYMENT" ? "Ohne Zahlung löschen wir diese Bestellung" : "Wir löschen diese Bestellung"} am {deleteOnText} automatisch
              und vollständig.
            </p>
          )}
        </section>

        {/* Label fertig: Download und Löschen direkt oben, ohne Scrollen */}
        {order.status === "FULFILLED" && order.labelPath ? (
          <div className="flex animate-fade-up flex-col items-center gap-3" style={delay(300)}>
            <div className="flex flex-wrap justify-center gap-2">
              <LabelDownload token={token} isLetter={isLetter} />
              <DeleteOrder
                token={token}
                needsTyping={false}
                situation="done"
                triggerLabel="Alle Bestelldaten löschen"
                triggerClassName="btn border border-danger/40 bg-danger/10 text-danger hover:border-danger/70 hover:bg-danger/20"
              />
            </div>
            <p className="max-w-sm text-center text-xs text-mint/40">
              Beim Herunterladen kannst du wählen, ob wir danach alles zu dieser Bestellung löschen. Spätestens am{" "}
              <b className="font-medium text-mint/70">{deleteOnText}</b> löschen wir automatisch alles, auch die {isLetter ? "Marke" : "Label"}-Datei:
              Lade sie vorher herunter. Dein {isLetter ? "Porto" : "Label"} bleibt gültig.
            </p>
          </div>
        ) : (
        /* Notausgang: direkt zum Löschen springen */
        <a
          href="#loeschen"
          className="group mx-auto flex w-fit animate-fade-up items-center gap-2 rounded-full border border-danger/40 bg-danger/10 px-4 py-2 text-sm font-medium text-danger transition hover:border-danger/70 hover:bg-danger/20"
          style={delay(300)}
        >
          Gibt&apos;s Probleme? Bestellung &amp; zugehörige Daten löschen
          <ArrowDown className="h-4 w-4 animate-bounce" />
        </a>
        )}

        {/* Offene Support-Anfrage: alle 5 s nach Antworten schauen, sonst nur während auf Zahlung/Label gewartet wird */}
        {(waiting || activeTicket) && <AutoRefresh everyMs={activeTicket ? 5000 : order.status === "PAID" ? 30000 : 8000} />}

        {/* Offene Zahlung: Weg zurück zur Zahlseite (z. B. BTCPay-Rechnung) */}
        {order.status === "PENDING_PAYMENT" && order.paymentUrl && (
          <section className="card animate-fade-up space-y-4 p-6 text-center" style={delay(320)}>
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-forest/40 text-mint">
              {order.paymentProvider === "btcpay" ? <Bitcoin className="h-6 w-6" /> : order.paymentProvider === "paypal_card" || order.paymentProvider === "stripe" ? <CreditCard className="h-6 w-6" /> : <Wallet className="h-6 w-6" />}
            </span>
            <p className="text-sm text-mint/60">
              {order.paymentProvider === "btcpay"
                ? "Hast du schon bezahlt? Dann wartet die Zahlung nur noch auf die Bestätigung im Bitcoin-Netz, meist 10 bis 30 Minuten. Falls nicht, geht es hier zur Rechnung."
                : `Die Zahlung ist noch nicht abgeschlossen. Hast du bei ${order.paymentProvider === "stripe" ? "der Kartenzahlung" : "PayPal"} abgebrochen oder das Fenster geschlossen, kannst du hier weitermachen.`}
            </p>
            <a href={order.paymentUrl} className="btn-primary group">
              {order.paymentProvider === "btcpay" ? "Zur Bitcoin-Rechnung" : order.paymentProvider === "paypal_card" || order.paymentProvider === "stripe" ? "Weiter zur Zahlung" : "Weiter zu PayPal"}
              <ExternalLink className="h-4 w-4 opacity-60 transition duration-300 group-hover:translate-x-0.5" />
            </a>
          </section>
        )}

        {/* Storno einer mit Guthaben bezahlten Bestellung: Betrag als neuer Code */}
        {order.creditCode && (
          <section className="card animate-fade-up space-y-3 border-jade/50 p-6" style={delay(320)}>
            <p className="flex items-center gap-2 font-medium text-mint">
              <Ticket className="h-4 w-4 text-jade" /> Gutschrift: {formatPrice(order.priceCents)} als neuer Guthaben-Code
            </p>
            <p className="text-sm text-mint/55">Diese Bestellung wurde storniert. Den Betrag kannst du mit diesem Code wieder einlösen:</p>
            <CopyField value={order.creditCode} large />
          </section>
        )}

        {order.shippingProvider === "mock" && (
          <p className="chip mx-auto flex w-fit animate-fade-up border-dashed" style={delay(320)}>
            <FlaskConical className="h-3.5 w-3.5 text-jade" />
            Testmodus: Sendungsnummer und Label sind nicht echt
          </p>
        )}

        {order.status === "FULFILLED" && (order.shipmentNo || order.labelPath) && (
          <section className="card animate-fade-up space-y-5 p-6" style={delay(360)}>
            {order.shipmentNo && (
              <div className="space-y-2">
                <p className="label">Sendungsnummer</p>
                <CopyField value={order.shipmentNo} large />
              </div>
            )}
            {product?.tracking === false && (
              <p className="text-sm text-mint/55">
                {product.name} wird ohne Sendungsverfolgung und ohne Haftung verschickt. Bewahre den Einlieferungsbeleg auf, falls du ihn bekommst.
              </p>
            )}

            {/* Label-Download steht oben unter dem Status (nur einmal auf der Seite) */}
            {tracking && (
              <div className="grid gap-3">
                <a href={tracking} target="_blank" rel="noreferrer" className="btn-secondary group">
                  <Radar className="h-4 w-4" />
                  Sendung verfolgen
                  <ExternalLink className="h-3.5 w-3.5 opacity-50 transition duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
              </div>
            )}
          </section>
        )}

        {/* Ohne E-Mail ist der Link der einzige Weg zurück, deshalb hervorgehoben */}
        <section
          className={`card animate-fade-up space-y-3 p-6 ${order.email ? "" : "border-jade/60 shadow-[0_0_60px_-20px_rgba(64,138,113,0.7)]"}`}
          style={delay(440)}
        >
          <div className="flex items-start gap-3">
            <Bookmark className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
            <div>
              <h2 className="font-semibold text-mint">{order.email ? "Dein Bestell-Link" : "Wichtig: Speichere diesen Link"}</h2>
              <p className="mt-1 text-sm text-mint/55">
                {order.email
                  ? `Hinterlegte E-Mail: ${order.email}. Wir schicken dir eine E-Mail, sobald dein Label fertig ist. Speichere dir den Link trotzdem.`
                  : "Du hast keine E-Mail angegeben. Dein Label erscheint nur hier, also speichere dir diesen Link jetzt. Wir können ihn dir nicht erneut schicken."}
              </p>
            </div>
          </div>
          <CopyField />
        </section>

        <section className="grid animate-fade-up gap-5 sm:grid-cols-2" style={delay(520)}>
          <div className="card p-6">
            <p className="label flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5" /> Empfänger
            </p>
            <p className="mt-3 text-sm leading-relaxed text-mint/80">
              {r.name}
              <br />
              {r.packstation ? `Packstation ${r.packstation.lockerId} · Postnr. ${r.packstation.postNumber}` : `${r.street} ${r.houseNumber}`}
              <br />
              {r.postalCode} {r.city}
            </p>
            <p className="label mt-5 flex items-center gap-2">
              <Send className="h-3.5 w-3.5" /> Absender
            </p>
            <p className="mt-3 text-sm leading-relaxed text-mint/80">
              {sender ? (
                <>
                  {sender.name}
                  {sender.name2 && (
                    <>
                      <br />
                      {sender.name2}
                    </>
                  )}
                  <br />
                  {sender.street} {sender.houseNumber}
                  <br />
                  {sender.postalCode} {sender.city}
                </>
              ) : (
                "Unsere Firma (deine Daten stehen nicht auf der Sendung)"
              )}
            </p>
          </div>
          <div className="card p-6">
            <p className="label">So geht es weiter</p>
            <ol className="mt-3 space-y-3">
              {steps.map((s, i) => (
                <li key={s.text} className="flex items-center gap-3 text-sm text-mint/80">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-forest/40 text-mint">
                    <s.icon className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    <span className="mr-1 text-mint/35">{i + 1}.</span>
                    {s.text}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Hilfe zu dieser Bestellung */}
        <section id="support" className="card animate-fade-up scroll-mt-6 space-y-5 p-6" style={delay(600)}>
          <div className="flex items-start gap-3">
            <LifeBuoy className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-mint">Hilfe zu dieser Bestellung</h2>
                {activeTicket && <TicketBadge status={activeTicket.status} />}
              </div>
              <p className="mt-1 text-sm text-mint/55">
                {activeTicket
                  ? "Unsere Antwort erscheint hier auf dieser Seite."
                  : "Problem mit Label, Sendung oder Zahlung? Schreib uns, die Antwort erscheint hier."}
              </p>
            </div>
          </div>

          {activeTicket ? (
            <>
              <Conversation messages={activeTicket.messages} perspective="CUSTOMER" />
              <div className="border-t border-mint/10 pt-5">
                <ReplyForm token={activeTicket.publicToken} />
              </div>
            </>
          ) : (
            <NewTicketForm orderToken={token} compact />
          )}
        </section>
        {/* Datenlöschung durch den Kunden */}
        <section id="loeschen" className="card animate-fade-up scroll-mt-6 space-y-4 border-danger/30 p-6" style={delay(680)}>
          <div className="flex items-start gap-3">
            <Trash2 className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div>
              <h2 className="font-semibold text-mint">Bestellung und alle Daten löschen</h2>
              <p className="mt-1 text-sm text-mint/65">
                Ein Klick, und <b className="text-mint">wirklich alles</b> zu dieser Bestellung wird bei uns endgültig gelöscht.
                Es bleibt nichts zurück: kein Archiv, keine Kopie, kein Protokoll.
              </p>
            </div>
          </div>
          <ul className="grid gap-1.5 text-sm text-mint/70 sm:grid-cols-2">
            {[
              "Empfängername und Adresse",
              "E-Mail-Adresse (falls angegeben)",
              "Sendungsnummer und Label-Datei",
              "Zahlungsreferenz und Betrag",
              "Komplettes Bestellprotokoll",
              "Alle Support-Anfragen und Nachrichten",
            ].map((x) => (
              <li key={x} className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-danger" /> {x}
              </li>
            ))}
          </ul>
          <p className="text-xs text-mint/45">
            Danach funktioniert dieser Link nicht mehr, und wir können die Bestellung niemandem mehr zuordnen, auch dir nicht.
          </p>
          <DeleteOrder
            token={token}
            needsTyping={!hasShipmentData(order)}
            situation={
              hasShipmentData(order) ? "done" : ["PAID", "FAILED"].includes(order.status) && order.paymentProvider === "voucher" ? "paid-voucher" : order.status === "PAID" ? "paid" : order.status === "PENDING_PAYMENT" ? "pending" : "other"
            }
          />
        </section>
      </main>
    </>
  );
}
