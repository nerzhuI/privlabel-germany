// CSV für den Datenimport der DHL Online Frankierung (Privatkunden).
// Format laut DHL-Vorlage "DHLCSVImport_de.xls": Semikolon, Zeichensatz CP1252,
// Absender nur in der ersten Zeile, max. 100 Datensätze pro Datei.

import { getProduct } from "./products";
import type { Recipient, Sender } from "./shipping/types";

export const DHL_CSV_MAX_ROWS = 100;

// Reihenfolge ist laut DHL fest vorgegeben
const COLUMNS: [name: string, maxLen: number][] = [
  ["SEND_NAME1", 35],
  ["SEND_NAME2", 35],
  ["SEND_STREET", 35],
  ["SEND_HOUSENUMBER", 10],
  ["SEND_PLZ", 17],
  ["SEND_CITY", 35],
  ["SEND_COUNTRY", 3],
  ["RECV_NAME1", 35],
  ["RECV_NAME2", 35],
  ["RECV_STREET", 35],
  ["RECV_HOUSENUMBER", 10],
  ["RECV_PLZ", 17],
  ["RECV_CITY", 35],
  ["RECV_COUNTRY", 3],
  ["PRODUCT", 30],
  ["COUPON", 30],
  ["SEND_EMAIL", 70],
];

export type CsvOrder = { productCode: string; recipientJson: string; senderJson?: string | null };

const SENDER_KEYS = ["SHIPPER_NAME", "SHIPPER_STREET", "SHIPPER_HOUSE", "SHIPPER_ZIP", "SHIPPER_CITY", "SHIPPER_EMAIL"];

/** Fehlende Absender-Einstellungen (für einen Hinweis im Admin). */
export function missingSenderKeys(): string[] {
  return SENDER_KEYS.filter((k) => !process.env[k]?.trim());
}

function sender() {
  const need = (k: string) => {
    const v = process.env[k]?.trim();
    if (!v) throw new Error(`${k} fehlt in .env (Absender für den DHL-CSV-Import)`);
    return v;
  };
  return {
    SEND_NAME1: need("SHIPPER_NAME"),
    SEND_STREET: need("SHIPPER_STREET"),
    SEND_HOUSENUMBER: need("SHIPPER_HOUSE"),
    SEND_PLZ: need("SHIPPER_ZIP"),
    SEND_CITY: need("SHIPPER_CITY"),
    SEND_COUNTRY: "DEU",
    SEND_EMAIL: need("SHIPPER_EMAIL"),
  };
}

/** Absenderfelder: eigener Absender des Kunden oder unsere Firma. E-Mail (Auftragsbestätigung) ist immer unsere. */
function senderFields(company: ReturnType<typeof sender>, own: Sender | null): Record<string, string> {
  if (!own) return company;
  return {
    SEND_NAME1: own.name,
    SEND_NAME2: own.name2 ?? "",
    SEND_STREET: own.street,
    SEND_HOUSENUMBER: own.houseNumber,
    SEND_PLZ: own.postalCode,
    SEND_CITY: own.city,
    SEND_COUNTRY: "DEU",
    SEND_EMAIL: company.SEND_EMAIL,
  };
}

function recipientFields(r: Recipient): Record<string, string> {
  // Packstation: "Packstation" + Nummer als Adresse, Postnummer in der zweiten Namenszeile
  return {
    RECV_NAME1: r.name,
    RECV_NAME2: r.packstation ? r.packstation.postNumber : "",
    RECV_STREET: r.packstation ? "Packstation" : r.street,
    RECV_HOUSENUMBER: r.packstation ? r.packstation.lockerId : r.houseNumber,
    RECV_PLZ: r.postalCode,
    RECV_CITY: r.city,
    RECV_COUNTRY: "DEU",
  };
}

function cell(value: string, maxLen: number): string {
  // Zeilenumbrüche sind laut DHL nicht erlaubt; Formel-Präfixe entschärfen
  let s = toDhlLatin(value.replace(/[\r\n\t]+/g, " ")).trim().slice(0, maxLen);
  if (/^[=+\-@]/.test(s)) s = s.slice(1);
  return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Baut die Importdatei (Text). Jede Zeile bekommt ihren Absender ausgeschrieben: DHL übernimmt leere
 * Absenderfelder sonst aus der Zeile davor, und die kann einen anderen (eigenen) Absender haben.
 */
export function buildDhlCsv(orders: CsvOrder[]): string {
  if (orders.length > DHL_CSV_MAX_ROWS) throw new Error(`Maximal ${DHL_CSV_MAX_ROWS} Sendungen pro CSV`);
  const send = sender();
  const lines = [COLUMNS.map(([n]) => n).join(";")];
  orders.forEach((o) => {
    const r = JSON.parse(o.recipientJson) as Recipient;
    const key = getProduct(o.productCode)?.dhlCsvProduct;
    // Ohne Schlüssel setzt DHL bei Paketen ein beliebiges Produkt (im Test 5 kg) – dann lieber gar nicht exportieren.
    // Briefe dürfen ohne Schlüssel raus (DHL dokumentiert keine); das Produkt wird im Warenkorb gewählt.
    if (!key && getProduct(o.productCode)?.kind !== "LETTER") {
      throw new Error(`Für Produkt ${o.productCode} ist kein DHL-Produktschlüssel (dhlCsvProduct) hinterlegt`);
    }
    const row: Record<string, string> = {
      ...senderFields(send, o.senderJson ? (JSON.parse(o.senderJson) as Sender) : null),
      ...recipientFields(r),
      // Format wie im DHL-Beispiel: Schlüssel + Zielland, z. B. "PAK02.DEU"
      PRODUCT: key ? `${key}.DEU` : "",
    };
    lines.push(COLUMNS.map(([n, max]) => cell(row[n] ?? "", max)).join(";"));
  });
  return lines.join("\r\n") + "\r\n";
}

// Buchstaben ohne Unicode-Zerlegung, die DHL als "nicht lateinisch" ablehnt bzw. die in CP1252 fehlen
const TRANSLIT: Record<string, string> = {
  ı: "i", İ: "I", ł: "l", Ł: "L", đ: "d", Đ: "D", ħ: "h", Ħ: "H", ŀ: "l", Ŀ: "L", ŋ: "ng", Ŋ: "NG",
  œ: "oe", Œ: "OE", ĳ: "ij", Ĳ: "IJ", ſ: "s", ƒ: "f",
  "‚": ",", "„": '"', "“": '"', "”": '"', "‘": "'", "’": "'", "´": "'", "`": "'",
  "–": "-", "—": "-", "…": "...", "€": "EUR", "\u00a0": " ",
};

/**
 * Text so umschreiben, dass die DHL Online Frankierung ihn annimmt:
 * ASCII, deutsche Umlaute/ß und Latin-1-Buchstaben bleiben, alles andere wird
 * transliteriert (ş → s, ı → i, ł → l) oder entfernt.
 */
export function toDhlLatin(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const code = ch.codePointAt(0)!;
    if ((code >= 0x20 && code < 0x7f) || (code >= 0xc0 && code <= 0xff && code !== 0xd7 && code !== 0xf7)) out += ch;
    else if (TRANSLIT[ch] !== undefined) out += TRANSLIT[ch];
    else {
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (/^[\x20-\x7e]+$/.test(base)) out += base;
      // sonst weglassen (z. B. kyrillische oder chinesische Zeichen)
    }
  }
  return out.replace(/ {2,}/g, " ");
}

/** Text als CP1252 kodieren (nach toDhlLatin liegt alles im Latin-1-Bereich). */
export function encodeCp1252(text: string): Buffer {
  const out: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    out.push(code === 0x0d || code === 0x0a || (code >= 0x20 && code <= 0xff) ? code : 0x3f);
  }
  return Buffer.from(out);
}
