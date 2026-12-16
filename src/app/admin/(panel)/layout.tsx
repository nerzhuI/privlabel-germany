import { Activity, Bell, ExternalLink, FileSpreadsheet, KeyRound, Layers, LayoutList, LifeBuoy, LogOut, ScrollText, SlidersHorizontal, Users, Wrench } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { db } from "@/lib/db";
import { getShopSettings, quickLinks } from "@/lib/settings";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Zusätzlich zur Middleware: Sitzung gegen die Datenbank prüfen (jede Seite tut das noch einmal selbst)
  const me = await requireAdmin();
  const [openTickets, settings, links] = await Promise.all([db.supportTicket.count({ where: { status: "OPEN" } }), getShopSettings(), quickLinks()]);
  const navItem = "btn px-3 py-2 text-mint/70 hover:bg-mint/5 hover:text-mint";

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 animate-fade-in border-b border-mint/10 bg-ink/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2.5">
          <Brand href="/admin" suffix="Admin" />
          <nav className="flex flex-wrap items-center justify-end gap-0.5 text-sm sm:gap-1">
            <Link href="/admin" className={navItem}>
              <LayoutList className="h-4 w-4" />
              <span className="hidden md:inline">Bestellungen</span>
            </Link>
            <Link href="/admin/batches" className={navItem}>
              <Layers className="h-4 w-4" />
              <span className="hidden md:inline">Sammelaufträge</span>
            </Link>
            <Link href="/admin/support" className={`${navItem} relative`}>
              <LifeBuoy className="h-4 w-4" />
              <span className="hidden md:inline">Support</span>
              {openTickets > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 animate-scale-in place-items-center rounded-full bg-jade px-1 text-[10px] font-bold text-ink">
                  {openTickets}
                </span>
              )}
            </Link>
            <a href="/api/admin/export" className={navItem}>
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden xl:inline">CSV-Export</span>
            </a>
            <Link href="/admin/benachrichtigungen" className={navItem} title="Benachrichtigungen">
              <Bell className="h-4 w-4" />
            </Link>
            <Link href="/admin/einstellungen" className={navItem} title="Einstellungen: Zahlarten, Produkte, Wartungsmodus">
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden lg:inline">Einstellungen</span>
            </Link>
            <Link href="/admin/traffic" className={navItem} title="Traffic (anonym)">
              <Activity className="h-4 w-4" />
              <span className="hidden lg:inline">Traffic</span>
            </Link>
            <Link href="/admin/logs" className={navItem} title="Logs">
              <ScrollText className="h-4 w-4" />
              <span className="hidden lg:inline">Logs</span>
            </Link>
            {me.isAdmin && (
              <Link href="/admin/benutzer" className={navItem} title="Benutzer">
                <Users className="h-4 w-4" />
              </Link>
            )}
            <Link href="/admin/passwort" className={navItem} title={`Angemeldet als ${me.username} · Passwort ändern`}>
              <KeyRound className="h-4 w-4" />
              <span className="hidden xl:inline">{me.username}</span>
            </Link>
            <form action={logout}>
              <button className="btn px-3 py-2 text-mint/40 hover:bg-mint/5 hover:text-mint" aria-label="Abmelden">
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </nav>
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
