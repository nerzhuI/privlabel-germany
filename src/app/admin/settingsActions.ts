"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireAdminRole } from "@/lib/adminSession";
import { verifyPassword } from "@/lib/password";
import { paymentProviderStatus } from "@/lib/payments";
import { PRODUCTS } from "@/lib/products";
import { hit } from "@/lib/rateLimit";
import { ENV_FIELDS, envValueProblem, getShopSettings, setDisabled, setEnvOverride, setMaintenance } from "@/lib/settings";
import type { FormState } from "./actions";
import { audit } from "@/lib/audit";

// Einstellungen im Admin. Jede Aktion prüft Sitzung und ggf. Admin-Rolle selbst.

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/", "layout");
}

/** Zahlart oder Produkt an- oder abschalten. Dürfen alle Benutzer. */
export async function toggleAvailability(formData: FormData) {
  const me = await requireAdmin();
  const kind = formData.get("kind") === "payments" ? "payments" : "products";
  const id = String(formData.get("id") ?? "");
  const on = formData.get("on") === "true";
  const valid = kind === "payments" ? (await paymentProviderStatus()).map((p) => p.id) : PRODUCTS.map((p) => p.code);
  if (!valid.includes(id)) return;

  const settings = await getShopSettings();
  const current = kind === "payments" ? settings.disabledPayments : settings.disabledProducts;
  const next = on ? current.filter((x) => x !== id) : [...current, id];
  await setDisabled(kind, next.filter((x) => valid.includes(x)), me.username);
  await audit(me.username, "SETTING_CHANGED", `${kind === "payments" ? "Zahlart" : "Produkt"} ${id} ${on ? "an" : "aus"}geschaltet`);
  refresh();
}

/** Wartungsmodus. Nur Admin-Rolle. */
export async function maintenanceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdminRole();
  const on = formData.get("on") === "true";
  const message = String(formData.get("message") ?? "");
  await setMaintenance(on, message, me.username);
  await audit(me.username, "SETTING_CHANGED", `Wartungsmodus ${on ? "AN" : "aus"}`);
  refresh();
  return { ok: on ? "Wartungsmodus ist an: Neue Bestellungen sind gesperrt." : "Wartungsmodus ist aus: Der Shop ist wieder offen." };
}

/**
 * .env-Wert überschreiben oder auf den Server-Wert zurücksetzen. Nur Admin-Rolle und nur mit dem eigenen Passwort,
 * denn wer z. B. die PayPal-Zugangsdaten ändert, kann Zahlungen umleiten.
 */
export async function saveEnvAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdminRole();
  const key = String(formData.get("key") ?? "");
  const field = ENV_FIELDS.find((f) => f.key === key);
  if (!field) return { error: "Unbekannter Wert" };

  if (!hit(`env-password:${me.id}`, 10, 15 * 60_000).ok) return { error: "Zu viele Versuche. Bitte in 15 Minuten noch einmal." };
  if (!(await verifyPassword(String(formData.get("password") ?? ""), me.passwordHash))) {
    await audit(me.username, "SECURITY", `Falsches Passwort beim Ändern von ${key}`);
    return { error: "Passwort stimmt nicht" };
  }

  if (formData.get("reset") === "true") {
    await setEnvOverride(key, null, me.username);
    await audit(me.username, "CONFIG_CHANGED", `${key} auf den Wert aus der Server-.env zurückgesetzt`);
    refresh();
    return { ok: "Zurückgesetzt: Es gilt wieder der Wert aus der Server-.env." };
  }

  const value = String(formData.get("value") ?? "").trim();
  if (!value && field.type === "secret") return { error: "Bitte den neuen Wert eingeben" };
  const problem = value ? envValueProblem(field, value) : null;
  if (problem) return { error: problem };

  await setEnvOverride(key, value, me.username);
  // Nie den Wert ins Log, nur dass er geändert wurde
  await audit(me.username, "CONFIG_CHANGED", `${key} ${value ? "geändert" : "geleert"}`);
  refresh();
  return { ok: value ? "Gespeichert. Gilt ab sofort." : "Gespeichert (leer). Gilt ab sofort." };
}
