import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { db, logEvent } from "./db";
import { DHL_CSV_MAX_ROWS, toDhlLatin } from "./dhlCsv";
import { attachManualLabel, normalizeShipmentNo } from "./fulfillment";
import { PRODUCTS, type ProductKind } from "./products";
import type { Recipient } from "./shipping/types";

const BATCH_DIR = path.join(process.cwd(), "storage", "batches");
const codesOf = (kind: ProductKind) => PRODUCTS.filter((p) => p.kind === kind).map((p) => p.code);
const catalogIndex = (code: string) => PRODUCTS.findIndex((p) => p.code === code);

/** Markierung (errorMessage) für Bestellungen, die DHL beim CSV-Import abgelehnt hat. */
export const DHL_REJECTED = "Beim DHL-CSV-Import abgelehnt (Adresse/Postnummer prüfen). Label einzeln kaufen oder wieder freigeben.";

/**
 * Bezahlte Sendungen einer Art ohne Label, die noch in keinem Sammelauftrag stecken.
 * Von DHL abgelehnte bleiben draußen, bis sie im Admin wieder freigegeben werden.
 */
export const openWhere = (kind: ProductKind) => ({ status: "PAID", batchId: null, errorMessage: null, productCode: { in: codesOf(kind) } });

/** Von DHL abgelehnte, weiterhin offene Bestellungen einer Art. */
export const rejectedWhere = (kind: ProductKind) => ({ status: "PAID", errorMessage: DHL_REJECTED, productCode: { in: codesOf(kind) } });

/**
 * Neuen Sammelauftrag aus den ältesten offenen Sendungen einer Art anlegen (max. 100).
 * Innerhalb des Auftrags nach Produkt sortiert, damit gleiche Produkte im DHL-Warenkorb zusammenstehen.
 */
export async function createBatch(kind: ProductKind): Promise<string | null> {
  return db.$transaction(async (tx) => {
    const oldest = await tx.order.findMany({ where: openWhere(kind), orderBy: { createdAt: "asc" }, take: DHL_CSV_MAX_ROWS });
    if (oldest.length === 0) return null;
    const orders = [...oldest].sort((a, b) => catalogIndex(a.productCode) - catalogIndex(b.productCode));
    const batch = await tx.labelBatch.create({ data: { kind } });
    for (const [i, o] of orders.entries()) {
      await tx.order.update({ where: { id: o.id }, data: { batchId: batch.id, batchPos: i + 1 } });
      await tx.orderEvent.create({ data: { orderId: o.id, type: "BATCH_ADDED", data: JSON.stringify({ batchId: batch.id, pos: i + 1 }) } });
    }
    return batch.id;
  });
}

export async function removeFromBatch(orderId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (!order.batchId || order.status === "FULFILLED") return;
  await db.order.update({ where: { id: orderId }, data: { batchId: null, batchPos: null } });
  await logEvent(orderId, "BATCH_REMOVED", { batchId: order.batchId });
  await refreshBatchStatus(order.batchId);
}

// ---------- Importergebnis der DHL Online Frankierung ----------

export type DhlImportEntry = { name: string; plz: string };

/**
 * Liest die Ergebnisseite der DHL Online Frankierung (kopierter Text):
 * "9 Sendungen wurden erfolgreich importiert. 6 Sendungen konnten nicht importiert werden."
 * und je Sendung ein Block "Empfänger / Name / … / PLZ Ort / … / Absender".
 */
export function parseDhlImportResult(text: string) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const ok = text.match(/(\d+)\s+Sendungen?\s+(?:wurde|wurden)\s+erfolgreich importiert/i);
  const failed = text.match(/(\d+)\s+Sendungen?\s+konnte(?:n)?\s+nicht importiert werden/i);
  const entries: DhlImportEntry[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^Empfänger$/i.test(lines[i])) continue;
    const block: string[] = [];
    for (let j = i + 1; j < lines.length && !/^(Absender|Empfänger)$/i.test(lines[j]); j++) block.push(lines[j]);
    const plz = block.map((l) => l.match(/^(\d{5})\s/)?.[1]).find(Boolean);
    if (block[0] && plz) entries.push({ name: block[0], plz });
  }
  return { importedCount: ok ? Number(ok[1]) : null, failedCount: failed ? Number(failed[1]) : null, entries };
}

/** Name so vergleichen, wie er nach dem CSV-Export bei DHL ankommt (umgeschrieben, max. 35 Zeichen). */
const nameKey = (name: string) => fold(toDhlLatin(name).slice(0, 35));

/** Gleicht das DHL-Ergebnis mit den offenen Bestellungen des Sammelauftrags ab. Ändert nichts. */
export async function matchDhlImportResult(batchId: string, text: string) {
  const parsed = parseDhlImportResult(text);
  const orders = await db.order.findMany({ where: { batchId, status: "PAID" }, orderBy: { batchPos: "asc" } });
  const imported = new Set<string>();
  const unmatched: DhlImportEntry[] = [];
  for (const e of parsed.entries) {
    const hits = orders.filter((o) => {
      const r = JSON.parse(o.recipientJson) as Recipient;
      return r.postalCode === e.plz && nameKey(r.name) === fold(e.name);
    });
    if (hits.length === 0) unmatched.push(e);
    hits.forEach((h) => imported.add(h.id));
  }
  const rejected = orders.filter((o) => !imported.has(o.id));
  const problems: string[] = [];
  if (parsed.entries.length === 0) problems.push("Im eingefügten Text wurden keine Empfänger gefunden. Bitte die komplette DHL-Seite ab „… erfolgreich importiert“ kopieren.");
  if (parsed.importedCount !== null && parsed.importedCount !== parsed.entries.length) {
    problems.push(`DHL meldet ${parsed.importedCount} importierte Sendungen, im Text stehen aber ${parsed.entries.length} Empfänger. Wurde alles kopiert?`);
  }
  if (unmatched.length) problems.push(`${unmatched.length} Empfänger aus dem DHL-Text passen zu keiner offenen Bestellung dieses Auftrags.`);
  if (parsed.failedCount !== null && parsed.failedCount !== rejected.length) {
    problems.push(`DHL meldet ${parsed.failedCount} abgelehnte Sendungen, abgeglichen wären es ${rejected.length}.`);
  }
  return {
    parsed,
    imported: orders.filter((o) => imported.has(o.id)),
    rejected,
    unmatched,
    problems,
  };
}

/**
 * Nicht importierte Bestellungen aus dem Sammelauftrag nehmen und als "von DHL abgelehnt" markieren.
 * Sie bleiben bezahlt ohne Label (Status PAID) und stehen damit weiter als offen in der Bestellübersicht.
 */
export async function applyDhlImportResult(batchId: string, text: string) {
  const m = await matchDhlImportResult(batchId, text);
  if (m.parsed.entries.length === 0) throw new Error(m.problems[0]);
  for (const o of m.rejected) {
    await db.order.update({ where: { id: o.id }, data: { batchId: null, batchPos: null, errorMessage: DHL_REJECTED } });
    await logEvent(o.id, "DHL_IMPORT_REJECTED", { batchId, pos: o.batchPos });
  }
  await refreshBatchStatus(batchId);
  return { removed: m.rejected.length, kept: m.imported.length };
}

/** Abgelehnte Bestellung wieder für den nächsten Sammelauftrag zulassen (z. B. nach Adresskorrektur). */
export async function clearDhlRejection(orderId: string) {
  const updated = await db.order.updateMany({ where: { id: orderId, errorMessage: DHL_REJECTED }, data: { errorMessage: null } });
  if (updated.count) await logEvent(orderId, "DHL_REJECTION_CLEARED");
}

export async function saveBatchPdf(batchId: string, bytes: Buffer) {
  if (bytes.subarray(0, 4).toString("latin1") !== "%PDF") throw new Error("Das ist keine PDF-Datei");
  await PDFDocument.load(bytes); // wirft bei kaputter Datei
  await mkdir(BATCH_DIR, { recursive: true });
  const pdfPath = path.join(BATCH_DIR, `${batchId}.pdf`);
  await writeFile(pdfPath, bytes);
  await db.labelBatch.update({ where: { id: batchId }, data: { pdfPath } });
}

// ---------- Auswertung des Sammel-PDFs ----------

export type PageInfo = {
  page: number; // 1-basiert
  shipmentNos: string[];
  orderIds: string[];
};

export type Proposal = { orderId: string; page: number | null; shipmentNo: string; source: "match" | "position" | "none" };

const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");

/** Sendungsnummern auf einer Seite finden. Bevorzugt Zahlen direkt hinter "Sendungsnummer"/"Sendungsnr.". */
export function findShipmentNos(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/Sendungs(?:nummer|nr\.?)\s*:?\s*([A-Z0-9][A-Z0-9 ]{9,40})/gi)) {
    const n = normalizeShipmentNo(m[1].trim().split(/\s{2,}/)[0]);
    if (n && /\d{10}/.test(n)) found.add(n);
  }
  if (found.size) return [...found];
  // Sonst: Ziffernblöcke (auch in Gruppen mit Leerzeichen) mit 12 oder 20 Stellen
  for (const m of text.matchAll(/\d[\d ]{10,28}\d/g)) {
    const digits = m[0].replace(/ /g, "");
    if (digits.length === 12 || digits.length === 20) found.add(digits);
  }
  return [...found];
}

async function pageTexts(bytes: Buffer): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, isEvalSupported: false }).promise;
  const texts: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    texts.push(
      content.items
        .map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : ""))
        .join("")
        .replace(/[ \t]+/g, " "),
    );
  }
  await doc.destroy();
  return texts;
}

/**
 * Liest das Sammel-PDF und schlägt pro Bestellung Seite + Sendungsnummer vor.
 * Zuordnung über Empfängername + PLZ im Seitentext; wenn das PDF keinen Text enthält
 * und Seiten- und Bestellanzahl gleich sind, über die Reihenfolge (wie im CSV).
 */
export async function analyzeBatch(batchId: string) {
  const batch = await db.labelBatch.findUniqueOrThrow({
    where: { id: batchId },
    include: { orders: { orderBy: { batchPos: "asc" } } },
  });
  if (!batch.pdfPath) return null;

  const texts = await pageTexts(await readFile(batch.pdfPath));
  const open = batch.orders.filter((o) => o.status === "PAID");
  const keys = open.map((o) => {
    const r = JSON.parse(o.recipientJson) as Recipient;
    // Auf dem Label steht der Name so, wie ihn der CSV-Export geschrieben hat (umgeschrieben, max. 35 Zeichen).
    // Beide Schreibweisen zulassen, z. B. "Yılmaz" → "yilmaz" (Export) und "ylmaz" (nur gefaltet).
    return { id: o.id, names: [...new Set([nameKey(r.name), fold(r.name.slice(0, 35))])].filter(Boolean), plz: r.postalCode };
  });

  const pages: PageInfo[] = texts.map((t, i) => {
    const folded = fold(t);
    return {
      page: i + 1,
      shipmentNos: findShipmentNos(t),
      orderIds: keys.filter((k) => k.names.some((n) => folded.includes(n)) && folded.includes(k.plz)).map((k) => k.id),
    };
  });

  const hasText = texts.some((t) => t.trim().length > 20);
  const byPosition = !pages.some((p) => p.orderIds.length) && texts.length === open.length;

  const proposals: Proposal[] = open.map((o, idx) => {
    const matches = pages.filter((p) => p.orderIds.includes(o.id));
    // Nur eindeutige Treffer übernehmen: genau eine Seite, auf der genau diese Bestellung steht
    if (matches.length === 1 && matches[0].orderIds.length === 1) {
      const p = matches[0];
      return { orderId: o.id, page: p.page, shipmentNo: p.shipmentNos.length === 1 ? p.shipmentNos[0] : "", source: "match" };
    }
    if (byPosition) {
      const p = pages[idx];
      return { orderId: o.id, page: p.page, shipmentNo: p.shipmentNos.length === 1 ? p.shipmentNos[0] : "", source: "position" };
    }
    return { orderId: o.id, page: null, shipmentNo: "", source: "none" };
  });

  const multiLabelPages = pages.filter((p) => p.orderIds.length > 1 || p.shipmentNos.length > 1).map((p) => p.page);
  return { pageCount: texts.length, pages, proposals, hasText, byPosition, multiLabelPages };
}

/** Ausgewählte Seiten als einzelne Label-PDFs an die Bestellungen hängen. */
export async function commitBatch(batchId: string, assignments: { orderId: string; page: number; shipmentNo: string | null }[]) {
  const batch = await db.labelBatch.findUniqueOrThrow({ where: { id: batchId }, include: { orders: true } });
  if (!batch.pdfPath) throw new Error("Erst das Sammel-PDF hochladen");

  const ids = new Set(batch.orders.map((o) => o.id));
  const pagesUsed = new Set<number>();
  const numbers = new Set<string>();
  for (const a of assignments) {
    if (!ids.has(a.orderId)) throw new Error("Bestellung gehört nicht zu diesem Sammelauftrag");
    if (pagesUsed.has(a.page)) throw new Error(`Seite ${a.page} ist mehreren Bestellungen zugeordnet`);
    if (a.shipmentNo && numbers.has(a.shipmentNo)) throw new Error(`Sendungsnummer ${a.shipmentNo} ist doppelt`);
    pagesUsed.add(a.page);
    if (a.shipmentNo) numbers.add(a.shipmentNo);
  }

  const src = await PDFDocument.load(await readFile(batch.pdfPath));
  const errors: string[] = [];
  let done = 0;
  for (const a of assignments) {
    if (a.page < 1 || a.page > src.getPageCount()) {
      errors.push(`Seite ${a.page} gibt es nicht`);
      continue;
    }
    const out = await PDFDocument.create();
    const [copied] = await out.copyPages(src, [a.page - 1]);
    out.addPage(copied);
    try {
      await attachManualLabel(a.orderId, a.shipmentNo, { bytes: Buffer.from(await out.save()), type: "application/pdf" });
      await logEvent(a.orderId, "BATCH_LABEL_ASSIGNED", { batchId, page: a.page });
      done++;
    } catch (err) {
      errors.push(`Seite ${a.page}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  await refreshBatchStatus(batchId);
  return { done, errors };
}

/**
 * Status nachziehen. Fertig ist ein Auftrag, wenn keine Bestellung mehr auf ein Label wartet.
 * Dann wird das Sammel-PDF gelöscht: Es enthält die Adressen aller Kunden, die Einzel-Labels liegen ja an den Bestellungen.
 * Ein Auftrag ohne Bestellungen (z. B. nach Löschungen durch Kunden) wird ganz entfernt.
 */
export async function refreshBatchStatus(batchId: string) {
  const batch = await db.labelBatch.findUnique({ where: { id: batchId } });
  if (!batch) return;
  const [total, waiting] = await Promise.all([
    db.order.count({ where: { batchId } }),
    db.order.count({ where: { batchId, status: "PAID" } }),
  ]);
  const done = waiting === 0;
  if (done && batch.pdfPath) await rm(batch.pdfPath, { force: true });
  if (total === 0) {
    await db.labelBatch.delete({ where: { id: batchId } });
    return;
  }
  await db.labelBatch.update({
    where: { id: batchId },
    data: { status: done ? "DONE" : "OPEN", ...(done ? { pdfPath: null } : {}) },
  });
}
