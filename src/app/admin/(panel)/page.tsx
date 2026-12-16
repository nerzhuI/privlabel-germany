import { ChevronLeft, ChevronRight, CircleCheck, Clock, Euro, FileUp, Inbox, Search, TriangleAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { delay } from "@/components/ui";
import { DHL_REJECTED } from "@/lib/batches";
import { db } from "@/lib/db";
import { formatPrice, getProduct } from "@/lib/products";
import { ORDER_STATUS, StatusBadge } from "@/lib/status";
import { requireAdmin } from "@/lib/adminSession";

const PAGE_SIZE = 50;

type Search = { q?: string; status?: string; page?: string; "keine-berechtigung"?: string };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const { q = "", status = "", page = "1", "keine-berechtigung": forbidden } = await searchParams;
  const pageNo = Math.max(1, Number(page) || 1);

  const where: Prisma.OrderWhereInput = {};
  if (status) where.status = status;
  if (q.trim()) {
    const term = q.trim();
    where.OR = [
      { email: { contains: term.toLowerCase() } },
      { shipmentNo: { contains: term } },
      { paymentRef: { contains: term } },
      { id: term },
    ];
  }

  const [orders, total, counts, revenue] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE_SIZE, skip: (pageNo - 1) * PAGE_SIZE }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], _count: true }),
    db.order.aggregate({ where: { status: "FULFILLED" }, _sum: { priceCents: true } }),
  ]);

  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: Partial<Search>) => {
    const params = new URLSearchParams({ q, status, page: String(pageNo), ...p });
    for (const [k, v] of [...params]) if (!v || (k === "page" && v === "1")) params.delete(k);
    return `/admin?${params}`;
  };

  const stats: { label: string; value: string | number; icon: LucideIcon; alert?: boolean; href?: string }[] = [
    { label: "Umsatz (fertig)", value: formatPrice(revenue._sum.priceCents ?? 0), icon: Euro },
    { label: "Label offen", value: countOf("PAID"), icon: FileUp, alert: countOf("PAID") > 0, href: link({ status: "PAID", page: "1" }) },
    { label: "Fertig", value: countOf("FULFILLED"), icon: CircleCheck, href: link({ status: "FULFILLED", page: "1" }) },
    { label: "Fehler", value: countOf("FAILED"), icon: TriangleAlert, alert: countOf("FAILED") > 0, href: link({ status: "FAILED", page: "1" }) },
    { label: "Warte auf Zahlung", value: countOf("PENDING_PAYMENT"), icon: Clock, href: link({ status: "PENDING_PAYMENT", page: "1" }) },
  ];

  return (
    <div className="space-y-6">
      {forbidden && (
        <p className="card flex items-center gap-2 border-danger/40 p-4 text-sm text-danger">
          <TriangleAlert className="h-4 w-4 shrink-0" /> Dafür brauchst du die Admin-Rolle. Ein Benutzer mit Admin-Rolle kann sie dir
          unter „Benutzer“ geben.
        </p>
      )}
      <div>
        <h1 className="animate-fade-up text-2xl font-semibold tracking-tight text-mint">Bestellungen</h1>
        <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
          {total} {total === 1 ? "Eintrag" : "Einträge"}
          {status && ` · ${ORDER_STATUS[status]?.label ?? status}`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map((s, i) => {
          const body = (
            <>
              <span className={`grid h-9 w-9 place-items-center rounded-xl ${s.alert ? "bg-danger/15 text-danger" : "bg-forest/40 text-mint"}`}>
                <s.icon className="h-4 w-4" />
              </span>
              <p className="mt-4 text-xs text-mint/50">{s.label}</p>
              <p className={`text-2xl font-semibold tracking-tight ${s.alert ? "text-danger" : "text-mint"}`}>{s.value}</p>
            </>
          );
          const cls = `card block animate-fade-up p-5 transition duration-300 ${s.href ? "hover:-translate-y-0.5 hover:border-mint/20" : ""} ${s.alert ? "border-danger/30" : ""}`;
          return s.href ? (
            <Link key={s.label} href={s.href} className={cls} style={delay(100 + i * 60)}>
              {body}
            </Link>
          ) : (
            <div key={s.label} className={cls} style={delay(100 + i * 60)}>
              {body}
            </div>
          );
        })}
      </div>

      <form className="flex animate-fade-up flex-wrap gap-2" action="/admin" style={delay(340)}>
        <label className="group relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint/30 transition group-focus-within:text-jade" />
          <input name="q" defaultValue={q} placeholder="E-Mail, Sendungsnummer, Zahlungs-ID oder Bestell-ID" className="input pl-10" />
        </label>
        <select name="status" defaultValue={status} className="input w-auto pr-8">
          <option value="">Alle Status</option>
          {Object.entries(ORDER_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <button className="btn-primary">Suchen</button>
      </form>

      <div className="card animate-fade-up overflow-hidden" style={delay(400)}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-mint/10 text-xs uppercase tracking-wider text-mint/40">
              <tr>
                <th className="px-5 py-3 font-medium">Datum</th>
                <th className="px-5 py-3 font-medium">E-Mail</th>
                <th className="px-5 py-3 font-medium">Produkt</th>
                <th className="px-5 py-3 font-medium">Preis</th>
                <th className="px-5 py-3 font-medium">Sendungsnummer</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o, i) => (
                <tr
                  key={o.id}
                  className="group relative animate-fade-in border-b border-mint/5 transition last:border-0 hover:bg-mint/[0.04]"
                  style={delay(450 + Math.min(i, 15) * 30)}
                >
                  <td className="whitespace-nowrap px-5 py-3.5">
                    {/* Link über die ganze Zeile */}
                    <Link href={`/admin/orders/${o.id}`} className="text-mint after:absolute after:inset-0">
                      {o.createdAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-mint/70">{o.email ?? <span className="text-mint/25">–</span>}</td>
                  <td className="px-5 py-3.5 text-mint/70">{getProduct(o.productCode)?.name ?? o.productCode}</td>
                  <td className="px-5 py-3.5 text-mint/70">{formatPrice(o.priceCents)}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-mint/60">{o.shipmentNo ?? <span className="text-mint/25">–</span>}</td>
                  <td className="px-5 py-3.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={o.status} />
                        {o.status === "PAID" && o.errorMessage === DHL_REJECTED && (
                          <span className="whitespace-nowrap rounded-full border border-danger/40 bg-danger/10 px-2 py-0.5 text-xs text-danger">DHL abgelehnt</span>
                        )}
                      </span>
                      <ChevronRight className="h-4 w-4 -translate-x-1 text-mint/30 opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {orders.length === 0 && (
            <div className="flex flex-col items-center gap-3 px-5 py-16 text-mint/40">
              <Inbox className="h-8 w-8" strokeWidth={1.5} />
              Keine Bestellungen gefunden
            </div>
          )}
        </div>
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-mint/50">
          {pageNo > 1 && (
            <Link href={link({ page: String(pageNo - 1) })} className="btn-secondary px-3 py-2">
              <ChevronLeft className="h-4 w-4" />
            </Link>
          )}
          <span className="px-2">
            Seite {pageNo} von {pages}
          </span>
          {pageNo < pages && (
            <Link href={link({ page: String(pageNo + 1) })} className="btn-secondary px-3 py-2">
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
