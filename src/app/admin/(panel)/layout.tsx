import { Bell, FileSpreadsheet, KeyRound, Layers, LayoutList, LifeBuoy, LogOut, Users } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { db } from "@/lib/db";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Zusätzlich zur Middleware: Sitzung gegen die Datenbank prüfen (jede Seite tut das noch einmal selbst)
  const me = await requireAdmin();
  const openTickets = await db.supportTicket.count({ where: { status: "OPEN" } });
  const navItem = "btn px-3 py-2 text-mint/70 hover:bg-mint/5 hover:text-mint";

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 animate-fade-in border-b border-mint/10 bg-ink/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2.5">
          <Brand href="/admin" suffix="Admin" />
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/admin" className={navItem}>
              <LayoutList className="h-4 w-4" />
              <span className="hidden sm:inline">Bestellungen</span>
            </Link>
            <Link href="/admin/batches" className={navItem}>
              <Layers className="h-4 w-4" />
              <span className="hidden sm:inline">Sammelaufträge</span>
            </Link>
            <Link href="/admin/support" className={`${navItem} relative`}>
              <LifeBuoy className="h-4 w-4" />
              <span className="hidden sm:inline">Support</span>
              {openTickets > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 animate-scale-in place-items-center rounded-full bg-jade px-1 text-[10px] font-bold text-ink">
                  {openTickets}
                </span>
              )}
            </Link>
            <a href="/api/admin/export" className={navItem}>
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden sm:inline">CSV-Export</span>
            </a>
            <Link href="/admin/benachrichtigungen" className={navItem} title="Benachrichtigungen">
              <Bell className="h-4 w-4" />
              <span className="hidden lg:inline">Benachrichtigungen</span>
            </Link>
            <Link href="/admin/benutzer" className={navItem}>
              <Users className="h-4 w-4" />
              <span className="hidden md:inline">Benutzer</span>
            </Link>
            <Link href="/admin/passwort" className={navItem} title={`Angemeldet als ${me.username} · Passwort ändern`}>
              <KeyRound className="h-4 w-4" />
              <span className="hidden md:inline">{me.username}</span>
            </Link>
            <form action={logout}>
              <button className="btn px-3 py-2 text-mint/40 hover:bg-mint/5 hover:text-mint" aria-label="Abmelden">
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  );
}
