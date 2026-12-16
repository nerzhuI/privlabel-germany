import { ShieldAlert, SlidersHorizontal } from "lucide-react";
import { delay } from "@/components/ui";
import { requireAdminRole } from "@/lib/adminSession";
import { ENV_FIELDS, getShopSettings, originalEnv, settingMeta } from "@/lib/settings";
import { EnvFieldForm } from "./forms";

export const metadata = { title: "Konfiguration – Admin" };

/** Geheime Werte nie vollständig anzeigen, nur dass sie gesetzt sind und die letzten Zeichen. */
function mask(value: string | undefined) {
  if (!value) return "";
  return value.length > 12 ? `•••••••• ${value.slice(-4)}` : "••••••••";
}

export default async function ConfigPage() {
  await requireAdminRole();
  const [settings, meta] = await Promise.all([getShopSettings(), settingMeta()]);
  const groups = [...new Set(ENV_FIELDS.map((f) => f.group))];
  const fmt = (d: Date) => d.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex animate-fade-up items-center gap-2 text-2xl font-semibold tracking-tight text-mint">
          <SlidersHorizontal className="h-6 w-6 text-jade" /> Konfiguration
        </h1>
        <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
          Werte aus der Server-.env hier überschreiben, ohne Neustart. Eine Überschreibung gilt, bis du sie zurücksetzt; danach gilt
          wieder die .env. Gespeichert wird verschlüsselt in der Datenbank. Jede Änderung braucht dein Passwort und landet (ohne Wert)
          im Log.
        </p>
      </div>

      <div className="card flex animate-fade-up items-start gap-3 border-amber-400/30 p-4 text-sm text-mint/65" style={delay(90)}>
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p>
          Wer hier Zugangsdaten ändert, kann Zahlungen umleiten oder den Shop lahmlegen. Datenbank, Login-Schlüssel und die Shop-Adresse
          sind deshalb nur in der Server-.env änderbar. Neue Werte vorher am besten mit einer Testbestellung prüfen.
        </p>
      </div>

      {settings.envBroken.length > 0 && (
        <p className="card border-danger/40 p-4 text-sm text-danger">
          Nicht lesbar (wird ignoriert, vermutlich wurde ADMIN_SESSION_SECRET geändert): {settings.envBroken.join(", ")}. Bitte neu
          setzen oder zurücksetzen.
        </p>
      )}

      {groups.map((group, gi) => (
        <section key={group} className="card animate-fade-up divide-y divide-mint/5" style={delay(120 + gi * 50)}>
          <h2 className="label p-6 pb-4">{group}</h2>
          {ENV_FIELDS.filter((f) => f.group === group).map((f) => {
            const overridden = settings.envOverrides.includes(f.key);
            const current = process.env[f.key];
            const fromEnv = originalEnv(f.key);
            const secret = f.type === "secret";
            const m = meta[`env.${f.key}`];
            return (
              <div key={f.key} className="space-y-3 px-6 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-mint">
                      {f.label} <code className="ml-1 text-xs font-normal text-mint/40">{f.key}</code>
                    </p>
                    {f.hint && <p className="text-xs text-mint/40">{f.hint}</p>}
                  </div>
                  <span className={`chip shrink-0 ${overridden ? "border-jade/50 text-jade" : ""}`}>
                    {overridden ? "im Admin gesetzt" : current ? "aus Server-.env" : "nicht gesetzt"}
                  </span>
                </div>
                <div className="space-y-1 text-sm">
                  <p className="break-all text-mint/75">
                    <span className="text-mint/40">Aktuell: </span>
                    {current ? secret ? mask(current) : current : <span className="text-mint/35">leer</span>}
                  </p>
                  {overridden && (
                    <p className="break-all text-xs text-mint/40">
                      Server-.env: {fromEnv ? (secret ? mask(fromEnv) : fromEnv) : "leer"}
                      {m && ` · geändert ${fmt(m.updatedAt)}${m.updatedBy ? ` von ${m.updatedBy}` : ""}`}
                    </p>
                  )}
                </div>
                <EnvFieldForm field={f} defaultValue={secret ? "" : (current ?? "")} overridden={overridden} />
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
