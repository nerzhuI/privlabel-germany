import { Bell, CircleCheck, TriangleAlert } from "lucide-react";
import { delay } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { db } from "@/lib/db";
import { smtpConfigured } from "@/lib/mail";
import { getShopSettings } from "@/lib/settings";
import { ADMIN_EVENTS, ADMIN_EVENT_KEYS } from "@/lib/notify";
import { RecipientForm, TestMailForm } from "./forms";

export default async function Notifications() {
  await requireAdmin();
  await getShopSettings(); // .env-Überschreibungen aus dem Admin aktuell halten
  const recipients = await db.notificationRecipient.findMany({ orderBy: { createdAt: "asc" } });
  const events = ADMIN_EVENT_KEYS.map((key) => ({ key, ...ADMIN_EVENTS[key] }));
  const smtp = smtpConfigured();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex animate-fade-up items-center gap-2 text-2xl font-semibold tracking-tight text-mint">
          <Bell className="h-6 w-6 text-jade" /> Benachrichtigungen
        </h1>
        <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
          E-Mail-Verteiler für den Betrieb: Wer bekommt welche Info? Kunden bekommen ihre Mails (Zahlung eingegangen, Label fertig,
          Support-Antwort) automatisch, wenn sie eine Adresse angegeben haben.
        </p>
      </div>

      <section className={`card animate-fade-up space-y-3 p-6 ${smtp ? "" : "border-danger/40"}`} style={delay(100)}>
        <h2 className="label">E-Mail-Versand</h2>
        {smtp ? (
          <p className="flex items-center gap-2 text-sm text-jade">
            <CircleCheck className="h-4 w-4" /> SMTP eingerichtet, Absender: {process.env.MAIL_FROM}
          </p>
        ) : (
          <p className="flex items-start gap-2 text-sm text-danger">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            Kein SMTP eingerichtet: Es werden keine E-Mails verschickt. SMTP-Server, Benutzer, Passwort und Absender unter Einstellungen →
            Konfiguration eintragen (Admin-Rolle) oder in der Server-.env setzen und die App neu starten.
          </p>
        )}
        <TestMailForm defaultEmail={recipients[0]?.email ?? ""} />
      </section>

      <section className="card animate-fade-up divide-y divide-mint/5" style={delay(160)}>
        <div className="p-6 pb-4">
          <h2 className="label">Verteiler</h2>
        </div>
        {recipients.length === 0 && <p className="px-6 pb-6 text-sm text-mint/45">Noch niemand im Verteiler.</p>}
        {recipients.map((r) => (
          <div key={r.id} className="p-6">
            <RecipientForm events={events} recipient={{ id: r.id, email: r.email, events: r.events.split(",").filter(Boolean), active: r.active }} />
          </div>
        ))}
      </section>

      <section className="card animate-fade-up space-y-4 p-6" style={delay(220)}>
        <h2 className="label">Adresse hinzufügen</h2>
        <RecipientForm events={events} />
      </section>
    </div>
  );
}
