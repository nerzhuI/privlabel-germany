import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { delay } from "@/components/ui";
import { requireAdminRole } from "@/lib/adminSession";
import { AUDIT_ACTIONS, type AuditAction } from "@/lib/audit";
import { db } from "@/lib/db";

const FILTERS = {
  alle: { label: "Alle", where: {} },
  sicherheit: {
    label: "Nur Sicherheit",
    where: { action: { in: (Object.keys(AUDIT_ACTIONS) as AuditAction[]).filter((a) => "alert" in AUDIT_ACTIONS[a] || a === "LOGIN_FAILED") } },
  },
} as const;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  await requireAdminRole();
  const f = (await searchParams).f === "sicherheit" ? "sicherheit" : "alle";
  const entries = await db.auditLog.findMany({ where: FILTERS[f].where, orderBy: { at: "desc" }, take: 500 });
  const fmt = (d: Date) => d.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Berlin" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="animate-fade-up text-2xl font-semibold tracking-tight text-mint">Protokoll</h1>
        <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
          Wer hat im Admin wann was gemacht: Anmeldungen, Änderungen an Benutzern, Konfiguration und Einstellungen, Stornos, Labels,
          CSV-Exporte. Ohne IP-Adressen, bei Konfigurationswerten nur der Name, nie der Wert. Einträge werden nach 180 Tagen gelöscht.
          Rot markierte Ereignisse gehen zusätzlich per E-Mail an alle, die unter Benachrichtigungen „Sicherheit“ abonniert haben.
        </p>
      </div>

      <div className="flex animate-fade-up gap-2" style={delay(80)}>
        {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((k) => (
          <Link
            key={k}
            href={k === "alle" ? "/admin/protokoll" : `/admin/protokoll?f=${k}`}
            className={`chip ${f === k ? "border-jade/60 bg-jade/15 text-mint" : "hover:border-mint/30"}`}
          >
            {FILTERS[k].label}
          </Link>
        ))}
      </div>

      <div className="card animate-fade-up overflow-x-auto" style={delay(100)}>
        {entries.length === 0 ? (
          <p className="p-6 text-sm text-mint/45">Noch keine Einträge.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-mint/40">
              <tr className="border-b border-mint/5">
                <th className="px-4 py-3 font-medium">Zeit</th>
                <th className="px-4 py-3 font-medium">Wer</th>
                <th className="px-4 py-3 font-medium">Was</th>
                <th className="px-4 py-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mint/5">
              {entries.map((e) => {
                const def = AUDIT_ACTIONS[e.action as AuditAction] as { label: string; alert?: string } | undefined;
                const alert = def?.alert === "SECURITY" || e.action === "LOGIN_FAILED";
                return (
                  <tr key={e.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-mint/50">{fmt(e.at)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-mint/80">{e.actor ?? <span className="text-mint/35">System</span>}</td>
                    <td className={`whitespace-nowrap px-4 py-2.5 ${alert ? "text-danger" : "text-mint/85"}`}>
                      {alert && <ShieldAlert className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" />}
                      {def?.label ?? e.action}
                    </td>
                    <td className="break-all px-4 py-2.5 text-mint/55">{e.detail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
