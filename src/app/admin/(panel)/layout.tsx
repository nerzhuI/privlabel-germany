import { ExternalLink, Wrench } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { db } from "@/lib/db";
import { getShopSettings, quickLinks } from "@/lib/settings";
import { AdminNav } from "./AdminNav";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Zusätzlich zur Middleware: Sitzung gegen die Datenbank prüfen (jede Seite tut das noch einmal selbst)
  const me = await requireAdmin();
  const [openTickets, settings, links] = await Promise.all([db.supportTicket.count({ where: { status: "OPEN" } }), getShopSettings(), quickLinks()]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 animate-fade-in border-b border-mint/10 bg-ink/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2.5">
          <Brand href="/admin" suffix="Admin" />
          <AdminNav isAdmin={me.isAdmin} username={me.username} openTickets={openTickets} />
        </div>
        {(links.length > 0 || settings.maintenance) && (
          <div className="border-t border-mint/5">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-5 py-1.5 text-xs">
              {settings.maintenance && (
                <Link href="/admin/einstellungen" className="flex items-center gap-1.5 font-medium text-amber-300 hover:underline">
                  <Wrench className="h-3.5 w-3.5" /> Wartungsmodus an: Shop gesperrt
                </Link>
              )}
              {links.map((l) => (
                <a
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-mint/45 transition hover:text-mint"
                >
                  {l.label}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  );
}
