// Erkennen und Protokollieren von Angriffsversuchen (Scanner, die nach .env-Dateien, WordPress, Path Traversal oder
// bekannten Next.js-Lücken suchen). Ohne Datenbank-Import, damit der Proxy (src/proxy.ts) die Datei nutzen kann.
// Gespeichert wird nie eine IP: nur die Kategorie und der angefragte Pfad (den der Angreifer selbst gewählt hat).

export const PROBE_LABEL = {
  env: ".env / Zugangsdaten",
  repo: "Versteckte Dateien (.git, .aws …)",
  wordpress: "WordPress",
  php: "PHP / cgi-bin",
  traversal: "Path Traversal (../)",
  backup: "Backups / Datenbanken",
  "server-action": "Next.js-Exploit (Server Action)",
  "admin-login": "Admin-Login fehlgeschlagen",
  "login-lock": "Login-Sperre ausgelöst",
  webhook: "Webhook mit falscher Signatur",
} as const;

/** Interner Header für die Umleitung Proxy → /api/probe (Wert: ADMIN_SESSION_SECRET, verlässt den Server nie). */
export const PROBE_HEADER = "x-privlabel-probe";

export type ProbeCategory = keyof typeof PROBE_LABEL;

export function isProbeCategory(c: string): c is ProbeCategory {
  return Object.hasOwn(PROBE_LABEL, c);
}

/** Bis zu zweimal URL-dekodieren (Scanner kodieren ../ gern doppelt). */
function decode(s: string) {
  let out = s;
  for (let i = 0; i < 2; i++) {
    try {
      const d = decodeURIComponent(out);
      if (d === out) break;
      out = d;
    } catch {
      break;
    }
  }
  return out;
}

/**
 * Ist diese Anfrage ein typischer Scanner-Versuch? Unsere eigenen Seiten treffen keines dieser Muster.
 * Query-Strings werden im Admin-Bereich nicht geprüft (dort gibt es Suchfelder).
 */
export function classifyProbe(pathname: string, search: string, nextAction: string | null): ProbeCategory | null {
  // Echte Server-Action-IDs sind 42 Hex-Zeichen. Alles andere sind Exploit-Scanner (z. B. "React2Shell").
  if (nextAction !== null && !/^[0-9a-f]{42}$/i.test(nextAction)) return "server-action";

  const path = decode(pathname).toLowerCase();
  const isAdmin = path.startsWith("/admin") || path.startsWith("/api/admin");
  const full = isAdmin ? path : `${path}${decode(search).toLowerCase()}`;

  if (/\.\.[/\\]|\/etc\/(passwd|shadow|hosts|protocols|services)|\/proc\/self|\\windows\\|win\.ini/.test(full)) return "traversal";
  if (/(^|\/)\.env/.test(path) || /\/(\.?aws|\.?secrets?|credentials)(\.|\/|$)/.test(path)) return "env";
  if (/\/\.(git|svn|hg|ssh|docker|ds_store|htaccess|htpasswd|vscode|idea|npmrc|bash_history)(\/|$)/.test(path)) return "repo";
  if (/wp-(admin|login|content|includes|json|config)|xmlrpc\.php|\/wordpress/.test(path)) return "wordpress";
  if (/\.php\d?(\/|$)|phpmyadmin|\/cgi-bin\//.test(path)) return "php";
  if (/\.(sql|bak|old|backup|sqlite3?|db|tar|tgz|zip|7z|rar)(\.gz)?$/.test(path)) return "backup";
  return null;
}

/** Pfad fürs Log: gekürzt, ohne Steuerzeichen. */
export function probeSample(pathname: string, search: string) {
  return `${pathname}${search}`.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 160);
}

const g = globalThis as unknown as { __secLog?: { minute: number; count: number; dropped: number } };

/**
 * Sicherheitsmeldung ins Server-Log (Logviewer). Höchstens 60 Zeilen pro Minute, damit ein Scanner das Log nicht flutet;
 * gezählt wird trotzdem alles (Traffic-Seite).
 */
export function securityLog(message: string) {
  const minute = Math.floor(Date.now() / 60_000);
  const s = (g.__secLog ??= { minute, count: 0, dropped: 0 });
  if (s.minute !== minute) {
    if (s.dropped) console.warn(`[security] … ${s.dropped} weitere Meldung(en) in der letzten Minute nicht einzeln protokolliert`);
    s.minute = minute;
    s.count = 0;
    s.dropped = 0;
  }
  if (++s.count > 60) {
    s.dropped++;
    return;
  }
  console.warn(`[security] ${message}`);
}
