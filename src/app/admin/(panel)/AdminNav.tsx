"use client";

import {
  Activity,
  Bell,
  ChevronDown,
  FileSpreadsheet,
  KeyRound,
  Layers,
  LayoutList,
  LifeBuoy,
  LogOut,
  ScrollText,
  Settings,
  ShieldCheck,
  Ticket,
  SlidersHorizontal,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { logout } from "../actions";

type Item = { href: string; label: string; short?: string; icon: LucideIcon; hint?: string; download?: boolean; match?: (p: string) => boolean };

const PRIMARY: Item[] = [
  { href: "/admin", label: "Bestellungen", icon: LayoutList, match: (p) => p === "/admin" || p.startsWith("/admin/orders") },
  { href: "/admin/batches", label: "Sammelaufträge", short: "Sammelauftr.", icon: Layers },
  { href: "/admin/support", label: "Support", icon: LifeBuoy },
  { href: "/admin/traffic", label: "Traffic", icon: Activity },
];

const isActive = (item: Item, path: string) => (item.match ? item.match(path) : path === item.href || path.startsWith(`${item.href}/`));

/** Aufklappmenü: schließt bei Klick daneben, Escape und Seitenwechsel. */
function Menu({ label, icon: Icon, active, children, labelClass = "" }: { label: string; icon: LucideIcon; active?: boolean; children: React.ReactNode; labelClass?: string }) {
  const path = usePathname();
  // Merkt sich, auf welcher Seite das Menü geöffnet wurde: nach einem Seitenwechsel ist es automatisch zu
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (o: boolean | ((prev: boolean) => boolean)) => setOpenOn((typeof o === "function" ? o(open) : o) ? path : null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpenOn(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        className={`btn gap-1.5 px-3 py-2 text-sm ${active || open ? "bg-mint/10 text-mint" : "text-mint/65 hover:bg-mint/5 hover:text-mint"}`}
      >
        <Icon className="h-4 w-4" />
        <span className={labelClass}>{label}</span>
        <ChevronDown className={`h-3.5 w-3.5 opacity-60 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-2 w-72 animate-scale-in rounded-xl border border-mint/10 bg-ink-900/95 p-1.5 shadow-2xl backdrop-blur-xl">
          {children}
        </div>
      )}
    </div>
  );
}

function MenuLink({ item, path }: { item: Item; path: string }) {
  const active = isActive(item, path);
  const cls = `flex items-start gap-3 rounded-lg px-3 py-2 text-sm transition ${active ? "bg-jade/15 text-mint" : "text-mint/75 hover:bg-mint/5 hover:text-mint"}`;
  const body = (
    <>
      <item.icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-jade" : "text-mint/45"}`} />
      <span>
        <span className="block font-medium">{item.label}</span>
        {item.hint && <span className="block text-xs text-mint/40">{item.hint}</span>}
      </span>
    </>
  );
  // CSV-Export ist ein Download, kein Seitenwechsel
  return item.download ? (
    <a role="menuitem" href={item.href} className={cls}>
      {body}
    </a>
  ) : (
    <Link role="menuitem" href={item.href} className={cls}>
      {body}
    </Link>
  );
}

export function AdminNav({ isAdmin, username, openTickets }: { isAdmin: boolean; username: string; openTickets: number }) {
  const path = usePathname();
  const manage: Item[] = [
    { href: "/admin/einstellungen", label: "Einstellungen", icon: SlidersHorizontal, hint: "Zahlarten, Produkte, Wartungsmodus" },
    ...(isAdmin ? [{ href: "/admin/konfiguration", label: "Konfiguration", icon: Settings, hint: ".env-Werte: PayPal, BTCPay, E-Mail" }] : []),
    { href: "/admin/guthaben", label: "Guthaben", icon: Ticket, hint: "Offene Codes, Code von Hand erstellen" },
    { href: "/admin/benachrichtigungen", label: "Benachrichtigungen", icon: Bell, hint: "E-Mails an das Team" },
    ...(isAdmin ? [{ href: "/admin/benutzer", label: "Benutzer", icon: Users, hint: "Zugänge und Rollen" }] : []),
    ...(isAdmin ? [{ href: "/admin/protokoll", label: "Protokoll", icon: ShieldCheck, hint: "Wer hat wann was gemacht" }] : []),
    { href: "/admin/logs", label: "Logs", icon: ScrollText, hint: "Server-Log live" },
    { href: "/api/admin/export", label: "CSV-Export", icon: FileSpreadsheet, hint: "Alle Bestellungen herunterladen", download: true },
  ];
  const manageActive = manage.some((i) => !i.download && isActive(i, path));

  return (
    <>
      {/* Hauptbereiche: unter xl eigene Zeile unter Logo und Menüs */}
      <nav aria-label="Hauptbereiche" className="order-last grid w-full grid-cols-4 gap-1 border-t border-mint/5 pt-2 sm:flex sm:items-center xl:order-none xl:w-auto xl:border-0 xl:pt-0">
        {PRIMARY.map((item) => {
          const active = isActive(item, path);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-w-0 shrink-0 flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition sm:flex-row sm:gap-2 sm:px-2.5 sm:py-2 sm:text-sm ${
                active ? "bg-jade/15 text-mint" : "text-mint/55 hover:bg-mint/5 hover:text-mint"
              }`}
            >
              <item.icon className={`h-4 w-4 ${active ? "text-jade" : ""}`} />
              <span className="max-w-full truncate sm:hidden">{item.short ?? item.label}</span>
              <span className="hidden sm:inline">{item.label}</span>
              {item.href === "/admin/support" && openTickets > 0 && (
                <span className="absolute right-1 top-0.5 grid h-5 sm:static min-w-5 place-items-center rounded-full bg-jade px-1 text-[10px] font-bold text-ink" title={`${openTickets} offene Tickets`}>
                  {openTickets}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-1">
        <Menu label="Verwaltung" icon={Settings} active={manageActive} labelClass="hidden sm:inline">
          {manage.map((i) => (
            <MenuLink key={i.href} item={i} path={path} />
          ))}
        </Menu>
        <Menu label={username} icon={UserRound} active={path.startsWith("/admin/passwort")} labelClass="hidden max-w-28 truncate sm:inline xl:hidden 2xl:inline">
          <p className="px-3 pb-2 pt-1.5 text-xs text-mint/40">
            Angemeldet als <span className="text-mint/75">{username}</span>
            {isAdmin && <span className="ml-1.5 rounded bg-jade/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-jade">Admin</span>}
          </p>
          <MenuLink item={{ href: "/admin/passwort", label: "Passwort ändern", icon: KeyRound }} path={path} />
          <form action={logout}>
            <button role="menuitem" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-mint/75 transition hover:bg-danger/10 hover:text-danger">
              <LogOut className="h-4 w-4 text-mint/45" />
              <span className="font-medium">Abmelden</span>
            </button>
          </form>
        </Menu>
      </div>
    </>
  );
}
