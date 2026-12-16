import { ArrowLeft, ClipboardCheck, Download, ExternalLink, FileSpreadsheet, FileUp, ListChecks, TriangleAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { delay } from "@/components/ui";
import { analyzeBatch } from "@/lib/batches";
import { db } from "@/lib/db";
import { missingSenderKeys } from "@/lib/dhlCsv";
import { KIND_LABEL, getProduct, type ProductKind } from "@/lib/products";
import type { Recipient } from "@/lib/shipping/types";
import { AssignForm, BatchPdfForm, DhlResultForm, type AssignRow } from "./forms";
import { requireAdmin } from "@/lib/adminSession";

export const dynamic = "force-dynamic";

export default async function BatchDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const batch = await db.labelBatch.findUnique({
    where: { id },
    include: { orders: { orderBy: { batchPos: "asc" } } },
  });
  if (!batch) notFound();

  let analysis: Awaited<ReturnType<typeof analyzeBatch>> = null;
  let analysisError: string | null = null;
  try {
    analysis = await analyzeBatch(id);
  } catch (err) {
    analysisError = err instanceof Error ? err.message : String(err);
  }

  const open = batch.orders.filter((o) => o.status === "PAID");
  const missingSender = missingSenderKeys();

  // Produkte ohne CSV-Schlüssel (Briefe): zusammenhängende Positionen je Produkt, zum Setzen im DHL-Warenkorb
  const manualProducts: { name: string; from: number; to: number; count: number }[] = [];
  for (const o of open) {
    const p = getProduct(o.productCode);
    if (p?.dhlCsvProduct) continue;
    const last = manualProducts.at(-1);
    const name = p?.name ?? o.productCode;
    if (last && last.name === name) {
      last.to = o.batchPos ?? 0;
      last.count++;
    } else manualProducts.push({ name, from: o.batchPos ?? 0, to: o.batchPos ?? 0, count: 1 });
  }
  const rows: AssignRow[] = batch.orders.map((o) => {
    const r = JSON.parse(o.recipientJson) as Recipient;
    const p = analysis?.proposals.find((x) => x.orderId === o.id);
    return {
      orderId: o.id,
      pos: o.batchPos ?? 0,
      status: o.status,
      product: getProduct(o.productCode)?.name ?? o.productCode,
      name: r.name,
      address: `${r.packstation ? `Packstation ${r.packstation.lockerId}` : `${r.street} ${r.houseNumber}`}, ${r.postalCode} ${r.city}`,
      shipmentNo: o.status === "PAID" ? (p?.shipmentNo ?? "") : (o.shipmentNo ?? ""),
      page: p?.page ?? null,
      source: p?.source ?? "none",
      tracking: getProduct(o.productCode)?.tracking !== false,
    };
  });

  return (
    <div className="space-y-6">
      <Link href="/admin/batches" className="group inline-flex items-center gap-1.5 text-sm text-mint/50 transition hover:text-mint">
        <ArrowLeft className="h-4 w-4 transition duration-300 group-hover:-translate-x-1" />
        Alle Sammelaufträge
      </Link>

      <div className="animate-fade-up">
        <h1 className="text-2xl font-semibold tracking-tight text-mint">
          {KIND_LABEL[batch.kind as ProductKind] ?? "Sammelauftrag"} vom {batch.createdAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}
        </h1>
        <p className="text-sm text-mint/45">
          {batch.orders.length} Sendungen · {open.length} ohne Label · {batch.status === "DONE" ? "abgeschlossen" : "offen"}
        </p>
      </div>

      {open.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <Step n={1} title="CSV in DHL importieren" icon={FileSpreadsheet} ms={60}>
            {missingSender.length > 0 ? (
              <Warn>
                Für den DHL-Import fehlt der Absender in der .env: {missingSender.join(", ")}. Danach den Server neu starten.
              </Warn>
            ) : (
              <a href={`/api/admin/batches/${id}/csv`} className="btn-primary w-fit">
                <Download className="h-4 w-4" /> CSV herunterladen ({open.length})
              </a>
            )}
            <ol className="list-decimal space-y-1 pl-5 text-sm text-mint/60">
              <li>
                <a className="text-jade hover:underline" href="https://www.dhl.de/de/privatkunden/pakete-versenden/online-frankieren.html" target="_blank" rel="noreferrer">
                  DHL Online Frankierung <ExternalLink className="inline h-3 w-3" />
                </a>{" "}
                → Datenimport → CSV → Datei hochladen
              </li>
              {manualProducts.length > 0 && (
                <li>
                  Produkt im Warenkorb von Hand wählen (DHL hat dafür keinen CSV-Schlüssel):
                  <ul className="mt-1 space-y-0.5">
                    {manualProducts.map((g) => (
                      <li key={`${g.from}-${g.name}`} className="text-mint/80">
                        Pos. {g.from === g.to ? g.from : `${g.from}–${g.to}`}: <b>{g.name}</b> ({g.count}×)
                      </li>
                    ))}
                  </ul>
                </li>
              )}
              <li>Im Warenkorb Fehlermeldungen prüfen (Adresse, Postnummer) und bezahlen</li>
              <li>
                Beim Ausdruck <b className="text-mint/85">ein Label pro Seite</b> wählen und das PDF herunterladen
              </li>
            </ol>
          </Step>
          <section className="card animate-fade-up space-y-3 p-6 md:col-span-2" style={delay(90)}>
            <h2 className="label flex items-center gap-2">
              <ClipboardCheck className="h-3.5 w-3.5" /> 2. Importergebnis prüfen (wenn DHL Sendungen abgelehnt hat)
            </h2>
            <p className="text-sm text-mint/55">
              Meldet DHL „… konnten nicht importiert werden“: die komplette Ergebnisseite kopieren und hier einfügen. Nicht importierte
              Bestellungen werden aus diesem Auftrag genommen, bleiben aber als „Label offen“ in der Bestellübersicht.
            </p>
            <DhlResultForm batchId={id} />
          </section>
          <Step n={3} title="Label-PDF von DHL hochladen" icon={FileUp} ms={120}>
            <BatchPdfForm batchId={id} hasPdf={!!batch.pdfPath} />
            {batch.pdfPath && (
              <a href={`/api/admin/batches/${id}/pdf`} target="_blank" className="inline-flex items-center gap-1 text-sm text-jade hover:underline">
                Hochgeladenes PDF ansehen <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </Step>
        </div>
      )}

      {analysisError && (
        <p className="flex items-center gap-2 rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
          <TriangleAlert className="h-4 w-4" /> PDF konnte nicht gelesen werden: {analysisError}
        </p>
      )}
      {analysis && open.length > 0 && (
        <div className="space-y-2 text-sm">
          <p className="text-mint/55">
            {analysis.pageCount} Seiten im PDF ·{" "}
            {analysis.proposals.filter((p) => p.source === "match").length} von {open.length} automatisch über Name + PLZ erkannt
          </p>
          {!analysis.hasText && (
            <Warn>
              Das PDF enthält keinen lesbaren Text.{" "}
              {analysis.byPosition
                ? "Seiten wurden in CSV-Reihenfolge vorgeschlagen. Bitte stichprobenartig prüfen und Sendungsnummern eintragen."
                : "Bitte Seiten und Sendungsnummern von Hand zuordnen."}
            </Warn>
          )}
          {analysis.byPosition && analysis.hasText && <Warn>Kein Name im Text gefunden, Seiten wurden in CSV-Reihenfolge vorgeschlagen. Bitte prüfen.</Warn>}
          {analysis.multiLabelPages.length > 0 && (
            <Warn>
              Auf Seite {analysis.multiLabelPages.join(", ")} stehen mehrere Labels. Bitte bei DHL „ein Label pro Seite“ wählen und das PDF neu
              hochladen, sonst bekommt ein Kunde fremde Labels mit.
            </Warn>
          )}
        </div>
      )}

      <section className="card animate-fade-up p-6" style={delay(180)}>
        <h2 className="label mb-4 flex items-center gap-2">
          <ListChecks className="h-3.5 w-3.5" /> {open.length > 0 ? "4. Zuordnen und freigeben" : "Bestellungen"}
        </h2>
        <AssignForm batchId={id} rows={rows} pageCount={analysis?.pageCount ?? 0} canCommit={!!analysis && open.length > 0} />
      </section>
    </div>
  );
}

function Step({ n, title, icon: Icon, children, ms }: { n: number; title: string; icon: LucideIcon; children: React.ReactNode; ms: number }) {
  return (
    <section className="card animate-fade-up space-y-4 p-6" style={delay(ms)}>
      <h2 className="label flex items-center gap-2">
        <Icon className="h-3.5 w-3.5" /> {n}. {title}
      </h2>
      {children}
    </section>
  );
}

function Warn({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-danger">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> <span>{children}</span>
    </p>
  );
}
