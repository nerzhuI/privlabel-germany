import type { AdminUser } from "@prisma/client";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, verifySessionToken } from "./adminAuth";
import { db } from "./db";
import { hashPassword } from "./password";

/** Angemeldeter Admin laut Cookie UND Datenbank (Benutzer existiert, Sitzungsversion stimmt) – sonst null. */
export async function currentAdmin(): Promise<AdminUser | null> {
  const session = await verifySessionToken((await cookies()).get(ADMIN_COOKIE)?.value);
  if (!session) return null;
  const user = await db.adminUser.findUnique({ where: { id: session.userId } });
  return user && user.sessionVersion === session.version ? user : null;
}

/**
 * Für jede Admin-Seite und jede Admin-Aktion. Leitet ohne gültige Sitzung zum Login um.
 * Muss das Passwort noch geändert werden, geht es nur zur Passwortseite (außer allowPasswordChange).
 */
export async function requireAdmin(opts: { allowPasswordChange?: boolean } = {}): Promise<AdminUser> {
  const user = await currentAdmin();
  if (!user) redirect("/admin/login");
  if (user.mustChangePassword && !opts.allowPasswordChange) redirect("/admin/passwort");
  return user;
}

/** Für API-Routen: gibt den Admin oder eine 401-Antwort zurück (kein Redirect). */
export async function adminOrUnauthorized(): Promise<AdminUser | Response> {
  const user = await currentAdmin();
  if (!user || user.mustChangePassword) return new Response("Nicht angemeldet", { status: 401 });
  return user;
}

export const DEFAULT_ADMIN = { username: "admin", password: "admin" };

/**
 * Gibt es noch keinen Admin, wird der Standardzugang admin/admin angelegt – mit Pflicht zum Passwortwechsel
 * beim ersten Login. Nach dem ersten Deployment also sofort anmelden und ein eigenes Passwort setzen.
 */
export async function ensureDefaultAdmin() {
  if ((await db.adminUser.count()) > 0) return;
  await db.adminUser
    .create({ data: { username: DEFAULT_ADMIN.username, passwordHash: await hashPassword(DEFAULT_ADMIN.password), mustChangePassword: true } })
    .catch(() => {}); // gleichzeitiger Aufruf: der andere hat ihn schon angelegt
}
