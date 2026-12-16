import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";

// E-Mail-Versand über SMTP (beliebiger Anbieter: IONOS, Mailbox.org, Brevo, web.de …).
// Nötig in .env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM.
// Ohne SMTP wird nichts verschickt. Im Entwicklungsmodus landen die Mails dann als Datei in storage/mails/.

export type Mail = { to: string | string[]; subject: string; text: string; html?: string };
export type MailResult = { status: "sent" | "skipped" | "failed"; error?: string };

export function smtpConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

// Neu aufbauen, wenn sich die SMTP-Werte ändern (z. B. im Admin unter Konfiguration)
let transporter: { t: Transporter; for: string } | null = null;
function transport(): Transporter {
  const config = [process.env.SMTP_HOST, process.env.SMTP_PORT, process.env.SMTP_USER, process.env.SMTP_PASSWORD].join("|");
  if (transporter?.for === config) return transporter.t;
  transporter?.t.close();
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    // 465 = TLS von Anfang an, 587 = STARTTLS (wird dann erzwungen)
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    requireTLS: Number(process.env.SMTP_PORT ?? 587) !== 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  transporter = { t, for: config };
  return t;
}

const DEV_DIR = path.join(process.cwd(), "storage", "mails");

export async function sendMail(mail: Mail): Promise<MailResult> {
  const to = (Array.isArray(mail.to) ? mail.to : [mail.to]).filter(Boolean);
  if (to.length === 0) return { status: "skipped" };

  if (!smtpConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      // Entwicklung: Mail als Datei ablegen, damit man sie ansehen kann
      await mkdir(DEV_DIR, { recursive: true });
      const file = path.join(DEV_DIR, `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 7)}.txt`);
      await writeFile(file, `An: ${to.join(", ")}\nBetreff: ${mail.subject}\n\n${mail.text}\n`);
    }
    return { status: "skipped" };
  }

  try {
    await transport().sendMail({
      from: process.env.MAIL_FROM,
      replyTo: process.env.MAIL_REPLY_TO || undefined,
      // Mehrere Empfänger nie sichtbar füreinander
      to: to.length === 1 ? to[0] : process.env.MAIL_FROM,
      bcc: to.length > 1 ? to : undefined,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    return { status: "sent" };
  } catch (err) {
    // Fehlermeldungen von Mailservern enthalten oft die Empfängeradresse: nie in Logs oder Protokoll übernehmen
    const error = (err instanceof Error ? err.message : String(err)).replace(/[^\s<>"']+@[^\s<>"']+/g, "<adresse>");
    console.error(`[mail] Versand fehlgeschlagen: ${error}`);
    return { status: "failed", error };
  }
}

/** Mail im Hintergrund schicken: Fehler landen im Log, der eigentliche Ablauf (Bestellung, Zahlung) wartet nicht. */
export function sendInBackground(job: () => Promise<unknown>) {
  job().catch((err) =>
    console.error("[mail] Hintergrund-Versand:", (err instanceof Error ? err.message : String(err)).replace(/[^\s<>"']+@[^\s<>"']+/g, "<adresse>")),
  );
}
