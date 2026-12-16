import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// Passwort-Hashing mit scrypt (in Node eingebaut, speicherhart gegen GPU-Angriffe).
// Format: scrypt$N$r$p$salt(base64)$hash(base64) – Parameter stehen mit drin, damit sie später erhöht werden können.

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;
const N = 2 ** 15;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 128 * N * R * 2;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, salt.toString("base64"), hash.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const params = { N: Number(n), r: Number(r), p: Number(p), maxmem: 128 * Number(n) * Number(r) * 2 };
  const actual = await scrypt(password, Buffer.from(salt, "base64"), expected.length, params);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Fester Dummy-Hash: Bei unbekanntem Benutzernamen wird trotzdem gerechnet, damit die Antwortzeit nichts verrät
let dummyHash: Promise<string> | null = null;
export function dummyVerify(password: string): Promise<boolean> {
  dummyHash ??= hashPassword(randomBytes(16).toString("hex"));
  return dummyHash.then((h) => verifyPassword(password, h));
}

/** Anforderungen an neue Passwörter. Gibt eine Fehlermeldung zurück oder null. */
export function passwordProblem(password: string, username: string): string | null {
  if (password.length < 12) return "Mindestens 12 Zeichen";
  if (password.length > 200) return "Höchstens 200 Zeichen";
  const lower = password.toLowerCase();
  if (lower.includes(username.toLowerCase()) || ["admin", "password", "passwort", "123456"].some((w) => lower.includes(w))) {
    return "Bitte kein naheliegendes Passwort (Benutzername, „admin“, „passwort“ …)";
  }
  if (new Set(password).size < 6) return "Zu wenig verschiedene Zeichen";
  return null;
}

/** Benutzernamen: 3–32 Zeichen, Kleinbuchstaben, Ziffern, Punkt, Bindestrich, Unterstrich. */
export function normalizeUsername(input: string): string | null {
  const u = input.trim().toLowerCase();
  return /^[a-z0-9._-]{3,32}$/.test(u) ? u : null;
}
