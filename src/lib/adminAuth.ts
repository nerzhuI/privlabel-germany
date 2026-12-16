// Signiertes Session-Cookie für den Admin-Bereich.
// Nur Web Crypto, damit es auch in der Middleware (Edge Runtime) läuft.
// Inhalt: Benutzer-ID, Sitzungsversion, Ablaufzeit. Die Middleware prüft nur Signatur und Ablauf;
// ob der Benutzer noch existiert und die Version passt, prüft requireAdmin (lib/adminSession.ts) gegen die Datenbank.

export const ADMIN_COOKIE = "admin_session";
export const SESSION_HOURS = 12;

const enc = new TextEncoder();

async function hmac(data: string): Promise<string> {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("ADMIN_SESSION_SECRET fehlt oder ist zu kurz (mind. 32 Zeichen)");
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Vergleich in konstanter Zeit, damit die Länge des passenden Präfixes nicht messbar ist. */
export function safeEqual(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < Math.max(ab.length, bb.length); i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export async function createSessionToken(userId: string, version: number): Promise<{ token: string; maxAge: number }> {
  const expires = Date.now() + SESSION_HOURS * 3600_000;
  const payload = `${userId}.${version}.${expires}`;
  return { token: `${payload}.${await hmac(payload)}`, maxAge: SESSION_HOURS * 3600 };
}

/** Signatur und Ablauf prüfen. Gibt Benutzer-ID und Sitzungsversion zurück oder null. */
export async function verifySessionToken(token: string | undefined): Promise<{ userId: string; version: number } | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [userId, version, expires, sig] = parts;
  if (!/^[a-z0-9]{10,40}$/.test(userId) || !/^\d+$/.test(version) || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return null;
  try {
    if (!safeEqual(sig, await hmac(`${userId}.${version}.${expires}`))) return null;
  } catch {
    return null;
  }
  return { userId, version: Number(version) };
}
