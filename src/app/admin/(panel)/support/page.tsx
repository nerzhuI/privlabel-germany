import { ChevronRight, Inbox, Package } from "lucide-react";
import Link from "next/link";
import { TICKET_STATUS, TicketBadge } from "@/components/support";
import { delay } from "@/components/ui";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/adminSession";

export default async function AdminSupport({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const { status = "OPEN" } = await searchParams;
  const where = status === "ALL" ? {} : { status };

  const [tickets, counts] = await Promise.all([
    db.supportTicket.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: { messages: { orderBy: { createdAt: "desc" }, take: 1 }, _count: { select: { messages: true } } },
    }),
    db.supportTicket.groupBy({ by: ["status"], _count: true }),
  ]);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;

  const tabs = [
    { key: "OPEN", label: "Offen", n: countOf("OPEN") },
    { key: "ANSWERED", label: "Beantwortet", n: countOf("ANSWERED") },
    { key: "CLOSED", label: "Geschlossen", n: countOf("CLOSED") },
    { key: "ALL", label: "Alle", n: counts.reduce((a, c) => a + c._count, 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="animate-fade-up">
        <h1 className="text-2xl font-semibold tracking-tight text-mint">Support</h1>
        <p className="text-sm text-mint/45">{TICKET_STATUS[status]?.label ?? "Alle Anfragen"}</p>
      </div>

      <nav className="flex animate-fade-up flex-wrap gap-2" style={delay(60)}>
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/admin/support?status=${t.key}`}
            className={`chip transition ${status === t.key ? "border-jade bg-jade/20 text-mint" : "hover:border-mint/30"}`}
          >
            {t.label}
            <span className="rounded-full bg-mint/10 px-1.5 text-[10px]">{t.n}</span>
          </Link>
        ))}
      </nav>

      <div className="card animate-fade-up divide-y divide-mint/5 overflow-hidden" style={delay(120)}>
        {tickets.map((t, i) => (
          <Link
            key={t.id}
            href={`/admin/support/${t.id}`}
            className="group flex animate-fade-in items-center gap-4 px-5 py-4 transition hover:bg-mint/[0.04]"
            style={delay(160 + Math.min(i, 15) * 30)}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-mint">{t.subject}</span>
                <TicketBadge status={t.status} />
                {t.orderId && (
                  <span className="chip py-0.5">
                    <Package className="h-3 w-3 text-jade" /> Bestellung
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-sm text-mint/50">{t.messages[0]?.body}</p>
            </div>
            <div className="hidden shrink-0 text-right text-xs text-mint/40 sm:block">
              {t.updatedAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}
              <br />
              {t._count.messages} Nachr.
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-mint/30 transition duration-300 group-hover:translate-x-1 group-hover:text-mint" />
          </Link>
        ))}
        {tickets.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-5 py-16 text-mint/40">
            <Inbox className="h-8 w-8" strokeWidth={1.5} />
            Keine Anfragen
          </div>
        )}
      </div>
    </div>
  );
}
