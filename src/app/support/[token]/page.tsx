import { Bookmark, MessagesSquare, Package } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { CopyField } from "@/components/CopyField";
import { Conversation, TicketBadge } from "@/components/support";
import { Brand, delay } from "@/components/ui";
import { db } from "@/lib/db";
import { ReplyForm } from "../TicketForms";

export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ticket = await db.supportTicket.findUnique({
    where: { publicToken: token },
    include: { messages: { orderBy: { createdAt: "asc" } }, order: true },
  });
  if (!ticket) notFound();

  return (
    <>
      <header className="mx-auto max-w-6xl animate-fade-in px-5 py-3">
        <Brand />
      </header>
      <main className="mx-auto max-w-2xl space-y-5 px-5 pb-24 pt-6">
        {/* Alle 5 s nach neuen Antworten schauen (nur solange der Tab sichtbar ist); Eingaben bleiben dabei erhalten */}
        <AutoRefresh everyMs={5000} />
        <div className="flex animate-fade-up flex-wrap items-center gap-3">
          <MessagesSquare className="h-6 w-6 text-jade" />
          <h1 className="text-2xl font-semibold tracking-tight text-mint">{ticket.subject}</h1>
          <TicketBadge status={ticket.status} />
        </div>

        {ticket.order && (
          <Link
            href={`/order/${ticket.order.publicToken}`}
            className="chip w-fit animate-fade-up transition hover:border-mint/30"
            style={delay(60)}
          >
            <Package className="h-3.5 w-3.5 text-jade" />
            Zur Bestellung
          </Link>
        )}

        <section className="card animate-fade-up space-y-3 p-6" style={delay(100)}>
          <div className="flex items-start gap-3">
            <Bookmark className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
            <p className="text-sm text-mint/60">
              Speichere diesen Link. Hier erscheint unsere Antwort{ticket.email ? "" : ", wir können dich sonst nicht erreichen"}.
            </p>
          </div>
          <CopyField />
        </section>

        <section className="card animate-fade-up space-y-6 p-6" style={delay(160)}>
          <Conversation messages={ticket.messages} perspective="CUSTOMER" />
          {ticket.status !== "CLOSED" ? (
            <div className="border-t border-mint/10 pt-5">
              <ReplyForm token={token} />
            </div>
          ) : (
            <p className="border-t border-mint/10 pt-5 text-sm text-mint/45">
              Diese Anfrage ist geschlossen. <Link href="/support" className="text-jade hover:underline">Neue Anfrage stellen</Link>
            </p>
          )}
        </section>
      </main>
    </>
  );
}
