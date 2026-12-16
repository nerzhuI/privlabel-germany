import { ChevronRight, FileSpreadsheet, Inbox, Mail, Package, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { createBatchAction } from "@/app/admin/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { delay } from "@/components/ui";
import { openWhere, rejectedWhere } from "@/lib/batches";
import { db } from "@/lib/db";
import { DHL_CSV_MAX_ROWS } from "@/lib/dhlCsv";
import { KIND_LABEL, type ProductKind } from "@/lib/products";
import { requireAdmin } from "@/lib/adminSession";

const KIND_ICON: Record<ProductKind, LucideIcon> = { PARCEL: Package, LETTER: Mail };

export default async function Batches() {
  await requireAdmin();
  const kinds: ProductKind[] = ["PARCEL", "LETTER"];
  const [counts, rejected, batches] = await Promise.all([
    Promise.all(kinds.map((k) => db.order.count({ where: openWhere(k) }))),
    Promise.all(kinds.map((k) => db.order.count({ where: rejectedWhere(k) }))),
    db.labelBatch.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { orders: { select: { status: true } } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="animate-fade-up text-2xl font-semibold tracking-tight text-mint">Sammelaufträge</h1>
        <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
          Offene Sendungen als CSV in die DHL Online Frankierung importieren, dort bezahlen und das Label-PDF hier wieder hochladen.
          Pakete und Briefe laufen getrennt.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {kinds.map((kind, i) => {
          const Icon = KIND_ICON[kind];
          const n = counts[i];
          return (
            <section
              key={kind}
              className={`card animate-fade-up flex flex-wrap items-center justify-between gap-4 p-6 ${n ? "border-jade/50" : ""}`}
              style={delay(100 + i * 60)}
            >
              <div className="flex items-center gap-4">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-forest/40 text-mint">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-semibold text-mint">{n}</p>
                  <p className="text-sm text-mint/50">
                    {KIND_LABEL[kind]} ohne Label
                    {n > DHL_CSV_MAX_ROWS && ` (pro CSV max. ${DHL_CSV_MAX_ROWS})`}
                  </p>
                  {rejected[i] > 0 && (
                    <Link href="/admin?status=PAID" className="text-xs text-danger hover:underline">
                      + {rejected[i]} von DHL abgelehnt, einzeln bearbeiten
                    </Link>
                  )}
                </div>
              </div>
              {n > 0 && (
                <form action={createBatchAction}>
                  <input type="hidden" name="kind" value={kind} />
                  <SubmitButton pendingText="Erstelle …">
                    <FileSpreadsheet className="h-4 w-4" />
                    Sammelauftrag erstellen
                  </SubmitButton>
                </form>
              )}
            </section>
          );
        })}
      </div>

      <div className="card animate-fade-up overflow-hidden" style={delay(220)}>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-mint/10 text-xs uppercase tracking-wider text-mint/40">
            <tr>
              <th className="px-5 py-3 font-medium">Erstellt</th>
              <th className="px-5 py-3 font-medium">Art</th>
              <th className="px-5 py-3 font-medium">Sendungen</th>
              <th className="px-5 py-3 font-medium">Fertig</th>
              <th className="px-5 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {batches.map((b) => {
              const done = b.orders.filter((o) => o.status === "FULFILLED").length;
              return (
                <tr key={b.id} className="group relative border-b border-mint/5 transition last:border-0 hover:bg-mint/[0.04]">
                  <td className="px-5 py-3.5">
                    <Link href={`/admin/batches/${b.id}`} className="text-mint after:absolute after:inset-0">
                      {b.createdAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-mint/70">{KIND_LABEL[b.kind as ProductKind] ?? b.kind}</td>
                  <td className="px-5 py-3.5 text-mint/70">{b.orders.length}</td>
                  <td className="px-5 py-3.5 text-mint/70">{done}</td>
                  <td className="px-5 py-3.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className={`chip ${b.status === "DONE" ? "" : "border-jade/50 text-mint"}`}>
                        {b.status === "DONE" ? "Abgeschlossen" : b.pdfPath ? "PDF da, Zuordnung offen" : "Warte auf DHL-PDF"}
                      </span>
                      <ChevronRight className="h-4 w-4 text-mint/30 opacity-0 transition group-hover:opacity-100" />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {batches.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-5 py-16 text-mint/40">
            <Inbox className="h-8 w-8" strokeWidth={1.5} />
            Noch keine Sammelaufträge
          </div>
        )}
      </div>
    </div>
  );
}
