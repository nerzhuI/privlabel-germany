import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";

// Guthaben-Codes: vorab bezahlen, später einlösen.
//
// Warum das anonymer ist: Bei PayPal/Karte kennt der Zahlungsanbieter (und der Betreiber in seinem PayPal-/Stripe-Konto)
// den Zahler. Bei einer normalen Bestellung hängt diese Zahlung direkt an der Bestellung mit der Empfängeradresse.
// Beim Guthaben hängt die Zahlung nur am Kauf des Codes. Beim Einlösen wird nirgends gespeichert, welcher Code bezahlt
// hat: Die Bestellung zeigt nur "Guthaben", der Code-Datensatz kennt keine Bestellungen, keine Zahlung und keine Uhrzeit.
// Feste Beträge (10/25/50/100 €), die zu keinem Labelpreis passen, und eine spätere Einlösung verhindern außerdem den
// Abgleich über Betrag und Zeitpunkt.

export const VOUCHER_AMOUNTS = [1000, 2500, 5000, 10000] as const;
const PREFIX = "GUTHABEN-";
/** Unbenutzte Codes nach 3 Jahren löschen (regelmäßige Verjährungsfrist) */
export const VOUCHER_YEARS = 3;

/** Produktcode einer Guthaben-Kauf-Bestellung, z. B. GUTHABEN-2500 */
export const voucherProductCode = (cents: number) => `${PREFIX}${cents}`;
export const isVoucherPurchase = (productCode: string) => productCode.startsWith(PREFIX);
export const voucherPurchaseCents = (productCode: string) => Number(productCode.slice(PREFIX.length));

// Crockford-Base32 ohne I, L, O, U (nicht verwechselbar). 20 Zeichen = 100 Bit Zufall: Raten ist aussichtslos.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function generateCode(): string {
  const bytes = randomBytes(20);
  const chars = [...bytes].map((b) => ALPHABET[b & 31]).join("");
  return `PL-${chars.match(/.{5}/g)!.join("-")}`;
}

/** Eingabe vereinheitlichen: Groß, ohne Leer-/Bindestriche, ohne "PL"-Präfix, verwechselbare Zeichen korrigieren. */
export function normalizeCode(input: string): string | null {
  let s = input.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (s.length === 22 && s.startsWith("PL")) s = s.slice(2);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(s) ? s : null;
}

const hashCode = (normalized: string) => createHash("sha256").update(`privlabel-voucher:${normalized}`).digest("hex");

function today() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Neuen Code anlegen. Der Klartext wird nur zurückgegeben, in der Datenbank steht der Hash. */
export async function createVoucher(cents: number): Promise<string> {
  const code = generateCode();
  await db.voucher.create({ data: { codeHash: hashCode(normalizeCode(code)!), balanceCents: cents, createdDay: today() } });
  return code;
}

export async function voucherBalance(code: string): Promise<number | null> {
  const n = normalizeCode(code);
  if (!n) return null;
  const v = await db.voucher.findUnique({ where: { codeHash: hashCode(n) } });
  return v?.balanceCents ?? null;
}

/**
 * Betrag abbuchen (atomar: zwei gleichzeitige Bestellungen können das Guthaben nicht doppelt ausgeben).
 * Ist danach nichts mehr übrig, wird der Code gelöscht.
 */
export async function redeemVoucher(code: string, cents: number): Promise<{ ok: true; rest: number } | { ok: false; balance: number | null }> {
  const n = normalizeCode(code);
  if (!n) return { ok: false, balance: null };
  const codeHash = hashCode(n);
  const r = await db.voucher.updateMany({ where: { codeHash, balanceCents: { gte: cents } }, data: { balanceCents: { decrement: cents } } });
  if (r.count === 0) {
    const v = await db.voucher.findUnique({ where: { codeHash } });
    return { ok: false, balance: v?.balanceCents ?? null };
  }
  const v = await db.voucher.findUnique({ where: { codeHash } });
  const rest = v?.balanceCents ?? 0;
  if (rest <= 0) await db.voucher.deleteMany({ where: { codeHash, balanceCents: { lte: 0 } } });
  return { ok: true, rest };
}

/** Abbuchung rückgängig machen (z. B. wenn das Anlegen der Bestellung danach scheitert). */
export async function restoreVoucher(code: string, cents: number) {
  const n = normalizeCode(code);
  if (!n) return;
  await db.voucher.upsert({
    where: { codeHash: hashCode(n) },
    create: { codeHash: hashCode(n), balanceCents: cents, createdDay: today() },
    update: { balanceCents: { increment: cents } },
  });
}

/** Code ungültig machen (Admin storniert den Guthaben-Kauf, z. B. bei Rückbuchung). */
export async function revokeVoucher(code: string) {
  const n = normalizeCode(code);
  if (n) await db.voucher.deleteMany({ where: { codeHash: hashCode(n) } });
}

/** Für den Admin: nur Summen, keine Codes. */
export async function voucherStats() {
  const agg = await db.voucher.aggregate({ _count: true, _sum: { balanceCents: true } });
  return { count: agg._count, openCents: agg._sum.balanceCents ?? 0 };
}

/** Unbenutzte Codes nach 3 Jahren löschen. */
export async function purgeOldVouchers(now = Date.now()) {
  const cutoff = new Date(now - VOUCHER_YEARS * 365.25 * 86_400_000);
  return (await db.voucher.deleteMany({ where: { createdDay: { lt: cutoff } } })).count;
}
