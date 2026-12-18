import {
  ArrowLeft,
  Ban,
  CircleCheck,
  CircleDot,
  CreditCard,
  Download,
  ExternalLink,
  FileUp,
  FlaskConical,
  Ticket,
  BadgeCheck,
  Mail,
  Package,
  RotateCcw,
  ShoppingCart,
  Send,
  StickyNote,
  Truck,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addNote, cancelOrder, clearRejectionAction, markPaidForTest, retryFulfillment } from "@/app/admin/actions";
import { DHL_REJECTED } from "@/lib/batches";
import { CopyField } from "@/components/CopyField";
import { SubmitButton } from "@/components/SubmitButton";
import { delay } from "@/components/ui";
import { db } from "@/lib/db";
import { buyInfo, formatPrice, getProduct, itemName, trackingUrl } from "@/lib/products";
import { isVoucherPurchase } from "@/lib/vouchers";
import { LabelForm } from "./LabelForm";
import type { Recipient, Sender } from "@/lib/shipping/types";
import { StatusBadge } from "@/lib/status";
import { requireAdmin } from "@/lib/adminSession";

const EVENTS: Record<string, { label: string; icon: LucideIcon; tone?: "ok" | "bad" }> = {
  ORDER_CREATED: { label: "Bestellung angelegt", icon: Package },
  PAYMENT_STARTED: { label: "Zahlung gestartet", icon: CreditCard },
  PAYMENT_CONFIRMED: { label: "Zahlung bestätigt", icon: CreditCard, tone: "ok" },
  SHIPMENT_CREATED: { label: "Sendung erstellt", icon: CircleCheck, tone: "ok" },
  SHIPMENT_FAILED: { label: "Sendung fehlgeschlagen", icon: TriangleAlert, tone: "bad" },
  ADMIN_RETRY: { label: "Admin: erneuter Versuch", icon: RotateCcw },
  ADMIN_CANCELLED: { label: "Admin: storniert", icon: Ban, tone: "bad" },
  ADMIN_CANCEL_FAILED: { label: "Admin: Storno fehlgeschlagen", icon: TriangleAlert, tone: "bad" },
  AWAITING_LABEL: { label: "Wartet auf manuelles Label", icon: FileUp },
  LABEL_UPDATED: { label: "Label/Sendungsnummer geändert", icon: FileUp },
  BATCH_ADDED: { label: "In Sammelauftrag (CSV) aufgenommen", icon: FileUp },
  BATCH_REMOVED: { label: "Aus Sammelauftrag entfernt", icon: FileUp },
  BATCH_LABEL_ASSIGNED: { label: "Label aus Sammel-PDF zugeordnet", icon: FileUp },
  DHL_IMPORT_REJECTED: { label: "Beim DHL-CSV-Import abgelehnt", icon: TriangleAlert, tone: "bad" },
  DHL_REJECTION_CLEARED: { label: "Wieder für Sammelauftrag freigegeben", icon: RotateCcw },
  ADMIN_NOTE: { label: "Notiz", icon: StickyNote },
  VOUCHER_ISSUED: { label: "Guthaben-Code ausgegeben", icon: Ticket, tone: "ok" },
  ADMIN_MARKED_PAID: { label: "Admin: zu Testzwecken als bezahlt markiert", icon: FlaskConical },
};

export default async function AdminOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  const order = await db.order.findUnique({
    where: { id },
    include: { events: { orderBy: { createdAt: "asc" } } },
  });
  if (!order) notFound();

  const r = JSON.parse(order.recipientJson) as Recipient;
  const sender = order.senderJson ? (JSON.parse(order.senderJson) as Sender) : null;
  const product = getProduct(order.productCode);
  const buy = product ? buyInfo(product) : null;
  const isVoucher = isVoucherPurchase(order.productCode);
  const canAttachLabel = !isVoucher && ["PAID", "FULFILLED", "FAILED"].includes(order.status);
  const orderUrl = `${process.env.APP_URL ?? ""}/order/${order.publicToken}`;
  const mailto =
    order.email && order.status === "FULFILLED"
      ? `mailto:${order.email}?subject=${encodeURIComponent(`Dein Versandlabel ist bereit (${product?.name ?? "Bestellung"})`)}&body=${encodeURIComponent(
          [
            "Hallo,",
            "",
            "dein Label ist fertig.",
            "",
            ...(order.shipmentNo ? [`Sendungsnummer: ${order.shipmentNo}`] : []),
            `Label herunterladen: ${orderUrl}`,
            ...(order.shipmentNo && product?.tracking !== false ? ["", `Sendung verfolgen: ${trackingUrl(order.shipmentNo)}`] : []),
            "",
            "Viele Grüße",
          ].join("\n"),
        )}`
      : null;
  const fmt = (d: Date) => d.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "medium" });

  return (
    <div className="space-y-6">
      <Link href="/admin" className="group inline-flex animate-fade-in items-center gap-1.5 text-sm text-mint/50 transition hover:text-mint">
        <ArrowLeft className="h-4 w-4 transition duration-300 group-hover:-translate-x-1" />
        Alle Bestellungen
      </Link>

      <div className="flex animate-fade-up flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-mint">{itemName(order.productCode)}</h1>
          <StatusBadge status={order.status} />
          {order.batchId && (
            <Link href={`/admin/batches/${order.batchId}`} className="chip hover:border-mint/30">
              Sammelauftrag · Pos. {order.batchPos}
            </Link>
          )}
          {order.shippingProvider === "mock" && (
            <span className="chip border-dashed">
              <FlaskConical className="h-3 w-3 text-jade" />
              Testsendung
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {me.isAdmin && order.status === "PENDING_PAYMENT" && (
            <form action={markPaidForTest}>
              <input type="hidden" name="id" value={order.id} />
              <SubmitButton
                className="btn border border-dashed border-mint/25 text-mint/75 hover:border-mint/50 hover:text-mint"
                pendingText="…"
                confirm={
                  "Bestellung OHNE echte Zahlung als bezahlt markieren (nur für Tests)?\n\n" +
                  "Danach läuft alles wie bei einer echten Zahlung: E-Mail an den Kunden (falls angegeben), Benachrichtigung ans Team, " +
                  "Bestellung erscheint als offen zum Label-Kauf. Wird im Protokoll mit deinem Namen vermerkt."
                }
              >
                <BadgeCheck className="h-4 w-4" />
                Als bezahlt markieren (Test)
              </SubmitButton>
            </form>
          )}
          {order.status === "PAID" && order.errorMessage === DHL_REJECTED && (
            <form action={clearRejectionAction}>
              <input type="hidden" name="id" value={order.id} />
              <SubmitButton className="btn-secondary" pendingText="…">
                <RotateCcw className="h-4 w-4" />
                Wieder für Sammelauftrag freigeben
              </SubmitButton>
            </form>
          )}
          {order.status === "FAILED" && (
            <form action={retryFulfillment}>
              <input type="hidden" name="id" value={order.id} />
              <SubmitButton className="btn-primary" pendingText="Wird erstellt …">
                <RotateCcw className="h-4 w-4" />
                Erneut erstellen
              </SubmitButton>
            </form>
          )}
          {order.status !== "CANCELLED" && (
            <form action={cancelOrder}>
              <input type="hidden" name="id" value={order.id} />
              <SubmitButton
                className="btn-danger"
                pendingText="Storniere …"
                confirm={
                  isVoucher
                    ? "Guthaben-Kauf stornieren? Der ausgegebene Code wird sofort ungültig (auch ein Restguthaben). Die Rückzahlung an den Kunden passiert nicht automatisch."
                    : order.paymentProvider === "voucher"
                      ? "Bestellung stornieren? Der Kunde bekommt den Betrag als neuen Guthaben-Code auf seiner Bestellseite."
                      : order.shipmentNo && order.shippingProvider === "manual"
                    ? `Bestellung stornieren? Das Label ${order.shipmentNo} musst du selbst bei DHL/Post erstatten lassen. Die Rückerstattung an den Kunden passiert nicht automatisch.`
                    : order.shipmentNo
                      ? `Sendung ${order.shipmentNo} bei DHL stornieren? Geht nur vor dem Tagesabschluss. Die Rückerstattung an den Kunden passiert nicht automatisch.`
                      : "Bestellung stornieren?"
                }
              >
                <Ban className="h-4 w-4" />
                Stornieren
              </SubmitButton>
            </form>
          )}
        </div>
      </div>

      {order.errorMessage && (
        <pre className="animate-fade-up whitespace-pre-wrap rounded-2xl border border-danger/30 bg-danger/10 p-4 font-mono text-xs text-danger">
          {order.errorMessage}
        </pre>
      )}

      {canAttachLabel && (
        <section
          className={`card animate-fade-up grid gap-6 p-6 lg:grid-cols-2 ${order.status === "PAID" ? "border-jade/50 shadow-[0_0_60px_-25px_rgba(64,138,113,0.8)]" : ""}`}
          style={delay(40)}
        >
          <div className="space-y-3">
            <h2 className="label flex items-center gap-2">
              <FileUp className="h-3.5 w-3.5" /> {order.status === "FULFILLED" ? "Label ändern" : "1. Label kaufen"}
            </h2>
            <p className="text-sm text-mint/55">
              {product?.kind === "LETTER" ? "Brief" : "Paket"} <b className="text-mint/85">{product?.name}</b> ({product?.weightLabel}) z. B. über
              die Online-Frankierung von DHL bzw. der Deutschen Post kaufen. Empfängerdaten zum Kopieren:
            </p>
            {buy && product && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-mint/10 bg-ink-900/50 p-3">
                <a href={buy.url} target="_blank" rel="noreferrer noopener" className="btn-primary group px-3 py-2 text-sm">
                  <ShoppingCart className="h-4 w-4" />
                  Bei {buy.shop} kaufen
                  <ExternalLink className="h-3.5 w-3.5 opacity-70" />
                </a>
                <span className="text-sm text-mint/60">
                  Dort wählen: <b className="text-mint/90">{buy.pick}</b> · {formatPrice(product.costCents)}
                </span>
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <CopyRow k="Name" v={r.name} />
              {r.packstation ? (
                <>
                  <CopyRow k="Packstation" v={r.packstation.lockerId} />
                  <CopyRow k="Postnummer" v={r.packstation.postNumber} />
                </>
              ) : (
                <>
                  <CopyRow k="Straße" v={r.street} />
                  <CopyRow k="Hausnummer" v={r.houseNumber} />
                </>
              )}
              <CopyRow k="PLZ" v={r.postalCode} />
              <CopyRow k="Ort" v={r.city} />
            </div>
            {sender ? (
              <>
                <p className="pt-2 text-sm font-medium text-danger">Eigener Absender des Kunden (nicht unsere Firma):</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <CopyRow k="Absender Name" v={sender.name} />
                  <CopyRow k="Absender Zusatz" v={sender.name2 ?? ""} />
                  <CopyRow k="Absender Straße" v={sender.street} />
                  <CopyRow k="Absender Hausnummer" v={sender.houseNumber} />
                  <CopyRow k="Absender PLZ" v={sender.postalCode} />
                  <CopyRow k="Absender Ort" v={sender.city} />
                </div>
              </>
            ) : (
              <p className="pt-2 text-sm text-mint/45">Absender: unsere Firma</p>
            )}
          </div>
          <div className="space-y-3">
            <h2 className="label flex items-center gap-2">
              <FileUp className="h-3.5 w-3.5" /> {order.status === "FULFILLED" ? "Neue Datei / Nummer" : "2. Label hochladen"}
            </h2>
            <p className="text-sm text-mint/55">Danach erscheinen Label und Sendungsnummer sofort auf der Bestellseite des Kunden.</p>
            <LabelForm orderId={order.id} shipmentNo={order.shipmentNo} hasLabel={!!order.labelPath} needsNumber={product?.tracking !== false} />
          </div>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Bestellung" icon={Package} ms={80}>
          <Row k="Bestell-ID" v={<span className="font-mono text-xs">{order.id}</span>} />
          <Row k="Erstellt" v={fmt(order.createdAt)} />
          <Row k="Preis" v={formatPrice(order.priceCents)} />
          <Row
            k="Kunden-Link"
            v={
              <a className="inline-flex items-center gap-1 text-jade hover:underline" href={`/order/${order.publicToken}`} target="_blank">
                öffnen <ExternalLink className="h-3 w-3" />
              </a>
            }
          />
        </Card>
        <Card title="Kunde & Zahlung" icon={CreditCard} ms={140}>
          <Row k="E-Mail" v={order.email ?? <span className="text-mint/35">keine angegeben</span>} />
          <Row k="Zahlart" v={order.paymentProvider} />
          <Row k="Zahlungs-ID" v={<span className="break-all font-mono text-xs">{order.paymentRef ?? "–"}</span>} />
        </Card>
        {isVoucher ? (
          <Card title="Guthaben" icon={Ticket} ms={200}>
            <Row k="Code" v={order.voucherCode ? "ausgegeben (nur der Kunde sieht ihn)" : "noch nicht ausgegeben"} />
            <p className="text-xs text-mint/45">
              Kein Empfänger, keine E-Mail. Welche Bestellungen später mit diesem Code bezahlt werden, wird nirgends gespeichert.
            </p>
          </Card>
        ) : (
        <Card title="Sendung" icon={Truck} ms={200}>
          {order.shipmentNo ? <CopyField value={order.shipmentNo} /> : <Row k="Sendungsnummer" v="–" />}
          <Row k="Anbieter" v={order.shippingProvider ?? "–"} />
          <div className="text-sm leading-relaxed text-mint/80">
            <span className="text-mint/45">Empfänger</span>
            <br />
            {r.name}
            <br />
            {r.packstation ? `Packstation ${r.packstation.lockerId} · PN ${r.packstation.postNumber}` : `${r.street} ${r.houseNumber}`}
            <br />
            {r.postalCode} {r.city}
          </div>
          <div className="text-sm leading-relaxed text-mint/80">
            <span className="text-mint/45">Absender</span>
            <br />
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
              <span className="text-mint/45">unsere Firma</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {order.labelPath && (
              <a className="btn-secondary px-3 py-2 text-xs" href={`/api/files/${order.publicToken}/label`}>
                <Download className="h-3.5 w-3.5" /> Label
              </a>
            )}
            {mailto && (
              <a className="btn-secondary px-3 py-2 text-xs" href={mailto}>
                <Mail className="h-3.5 w-3.5" /> Kunde manuell anschreiben
              </a>
            )}
          </div>
        </Card>
        )}
      </div>

      <section className="card animate-fade-up p-6" style={delay(260)}>
        <h2 className="label flex items-center gap-2">
          <CircleDot className="h-3.5 w-3.5" /> Protokoll
        </h2>
        <ol className="relative mt-5 space-y-5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-mint/10">
          {order.events.map((e, i) => {
            const ev = EVENTS[e.type] ?? { label: e.type, icon: CircleDot };
            const tone = ev.tone === "ok" ? "bg-jade/25 text-mint" : ev.tone === "bad" ? "bg-danger/15 text-danger" : "bg-ink-600 text-mint/60";
            return (
              <li key={e.id} className="relative flex animate-fade-up gap-4" style={delay(320 + i * 50)}>
                <span className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full ring-4 ring-ink-800 ${tone}`}>
                  <ev.icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 pt-1 text-sm">
                  <p>
                    <span className="font-medium text-mint">{ev.label}</span>
                    <span className="ml-2 text-xs text-mint/35">{fmt(e.createdAt)}</span>
                  </p>
                  {e.data && <pre className="mt-1 whitespace-pre-wrap break-all font-mono text-xs text-mint/40">{e.data}</pre>}
                </div>
              </li>
            );
          })}
        </ol>

        <form action={addNote} className="mt-6 flex gap-2 border-t border-mint/10 pt-5">
          <input type="hidden" name="id" value={order.id} />
          <label className="group relative flex-1">
            <StickyNote className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint/30 transition group-focus-within:text-jade" />
            <input name="note" placeholder="Notiz hinzufügen (z. B. Rückläufer, Kundenanfrage)" className="input pl-10" />
          </label>
          <SubmitButton className="btn-secondary" pendingText="…">
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Speichern</span>
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}

function Card({ title, icon: Icon, children, ms }: { title: string; icon: LucideIcon; children: React.ReactNode; ms: number }) {
  return (
    <div className="card animate-fade-up space-y-3 p-5" style={delay(ms)}>
      <h2 className="label flex items-center gap-2">
        <Icon className="h-3.5 w-3.5" /> {title}
      </h2>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="text-sm">
      <span className="text-mint/45">{k}: </span>
      <span className="text-mint/85">{v}</span>
    </div>
  );
}

function CopyRow({ k, v }: { k: string; v: string }) {
  if (!v) return null;
  return (
    <div className="space-y-1">
      <span className="text-xs text-mint/45">{k}</span>
      <CopyField value={v} />
    </div>
  );
}
