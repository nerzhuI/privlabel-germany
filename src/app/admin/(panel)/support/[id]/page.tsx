import { ArrowLeft, Lock, LockOpen, Mail, Package, Send } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adminReplyTicket, setTicketStatus } from "@/app/admin/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { Conversation, TicketBadge } from "@/components/support";
import { delay } from "@/components/ui";
import { db } from "@/lib/db";
import { getProduct } from "@/lib/products";
import { StatusBadge } from "@/lib/status";
import { requireAdmin } from "@/lib/adminSession";

export default async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const ticket = await db.supportTicket.findUnique({
    where: { id },
    include: { messages: { orderBy: { createdAt: "asc" } }, order: true },
  });
  if (!ticket) notFound();

  return (
    <div className="space-y-6">
      <Link href="/admin/support" className="group inline-flex animate-fade-in items-center gap-1.5 text-sm text-mint/50 transition hover:text-mint">
        <ArrowLeft className="h-4 w-4 transition duration-300 group-hover:-translate-x-1" />
        Alle Anfragen
      </Link>

      <div className="flex animate-fade-up flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-mint">{ticket.subject}</h1>
          <TicketBadge status={ticket.status} />
        </div>
        <form action={setTicketStatus}>
          <input type="hidden" name="id" value={ticket.id} />
          <input type="hidden" name="status" value={ticket.status === "CLOSED" ? "OPEN" : "CLOSED"} />
          <SubmitButton className="btn-secondary">
            {ticket.status === "CLOSED" ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {ticket.status === "CLOSED" ? "Wieder öffnen" : "Schließen"}
          </SubmitButton>
        </form>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
        <section className="card animate-fade-up space-y-6 p-6" style={delay(80)}>
          <Conversation messages={ticket.messages} perspective="ADMIN" />
          <form action={adminReplyTicket} className="space-y-3 border-t border-mint/10 pt-5">
            <input type="hidden" name="id" value={ticket.id} />
            <textarea name="message" required className="input min-h-28 resize-y" placeholder="Antwort an den Kunden …" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-mint/60">
                <input type="checkbox" name="close" className="accent-jade" />
                Danach schließen
              </label>
              <SubmitButton pendingText="Wird gesendet …">
                <Send className="h-4 w-4" />
                Antworten
              </SubmitButton>
            </div>
            <p className="text-xs text-mint/40">
              Die Antwort erscheint auf der Anfrage-Seite des Kunden{ticket.order ? " und auf seiner Bestellseite" : ""}. E-Mails werden noch nicht verschickt.
            </p>
          </form>
        </section>

        <aside className="space-y-4">
          <div className="card animate-fade-up space-y-2 p-5 text-sm" style={delay(140)}>
            <p className="label">Kontakt</p>
            <p className="flex items-center gap-2 text-mint/80">
              <Mail className="h-4 w-4 text-jade" />
              {ticket.email ?? <span className="text-mint/40">keine E-Mail</span>}
            </p>
            <p className="text-xs text-mint/40">Erstellt {ticket.createdAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}</p>
          </div>
          {ticket.order && (
            <Link
              href={`/admin/orders/${ticket.order.id}`}
              className="card block animate-fade-up space-y-2 p-5 text-sm transition hover:-translate-y-0.5 hover:border-mint/20"
              style={delay(200)}
            >
              <p className="label flex items-center gap-2">
                <Package className="h-3.5 w-3.5" /> Bestellung
              </p>
              <p className="font-medium text-mint">{getProduct(ticket.order.productCode)?.name}</p>
              <p className="font-mono text-xs text-mint/60">{ticket.order.shipmentNo ?? "–"}</p>
              <StatusBadge status={ticket.order.status} />
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
