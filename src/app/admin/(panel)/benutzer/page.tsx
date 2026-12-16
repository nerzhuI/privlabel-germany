import { Clock, ShieldAlert, UserRound } from "lucide-react";
import { delay } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { db } from "@/lib/db";
import { CreateUserForm, DeleteUserButton, ResetPasswordForm } from "./forms";

export default async function AdminUsers() {
  const me = await requireAdmin();
  const users = await db.adminUser.findMany({ orderBy: { createdAt: "asc" } });
  const fmt = (d: Date | null) => (d ? d.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "noch nie");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="animate-fade-up text-2xl font-semibold tracking-tight text-mint">Benutzer</h1>
        <p className="animate-fade-up text-sm text-mint/45" style={delay(60)}>
          Zugänge zum Admin-Bereich. Alle Benutzer haben dieselben Rechte. Neue Benutzer und zurückgesetzte Passwörter müssen beim
          nächsten Login ein eigenes Passwort setzen.
        </p>
      </div>

      <div className="card animate-fade-up divide-y divide-mint/5" style={delay(100)}>
        {users.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-forest/40 text-mint">
                <UserRound className="h-5 w-5" />
              </span>
              <div>
                <p className="font-medium text-mint">
                  {u.username}
                  {u.id === me.id && <span className="ml-2 text-xs text-mint/40">(du)</span>}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-mint/45">
                  <Clock className="h-3 w-3" /> Letzter Login: {fmt(u.lastLoginAt)}
                  {u.mustChangePassword && (
                    <span className="ml-2 inline-flex items-center gap-1 text-danger">
                      <ShieldAlert className="h-3 w-3" /> muss Passwort ändern
                    </span>
                  )}
                </p>
              </div>
            </div>
            {u.id !== me.id && (
              <div className="flex flex-wrap items-center gap-2">
                <ResetPasswordForm id={u.id} username={u.username} />
                {users.length > 1 && <DeleteUserButton id={u.id} username={u.username} />}
              </div>
            )}
          </div>
        ))}
      </div>

      <section className="card animate-fade-up space-y-4 p-6" style={delay(160)}>
        <h2 className="label">Neuen Benutzer anlegen</h2>
        <CreateUserForm />
      </section>
    </div>
  );
}
