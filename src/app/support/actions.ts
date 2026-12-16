"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { notifySupportMessage } from "@/lib/notify";
import { clientIp, hit } from "@/lib/rateLimit";
import { SUBJECTS } from "@/lib/supportSubjects";

export type TicketFormState = { errors?: Record<string, string>; values?: Record<string, string> };

const NewTicket = z.object({
  subject: z.enum(SUBJECTS, { error: "Bitte ein Thema wählen" }),
  message: z.string().trim().min(10, "Bitte beschreibe dein Anliegen etwas genauer").max(4000, "Maximal 4000 Zeichen"),
  email: z
    .string()
    .trim()
    .email("Bitte eine gültige E-Mail angeben oder das Feld leer lassen")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  // Bestell-Link oder nur der Token daraus
  orderRef: z.string().trim().max(300).optional(),
});

/** Holt den Bestell-Token aus einem eingefügten Link wie https://…/order/<token> */
function tokenFromRef(ref?: string): string | undefined {
  if (!ref) return undefined;
  const m = ref.match(/order\/([A-Za-z0-9_-]{20,})/) ?? ref.match(/^([A-Za-z0-9_-]{20,})$/);
  return m?.[1];
}

export async function createTicket(_prev: TicketFormState, formData: FormData): Promise<TicketFormState> {
  const values = Object.fromEntries(
    [...formData.entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string"),
  ) as Record<string, string>;

  // Honeypot: von Menschen unsichtbares Feld, Bots füllen es aus
  if (values.website) return {};
  if (!hit(`ticket:${await clientIp()}`, 5, 60 * 60_000).ok) {
    return { errors: { message: "Zu viele neue Anfragen in kurzer Zeit. Bitte versuche es später noch einmal." }, values };
  }

  const parsed = NewTicket.safeParse(values);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, values };
  }
  const v = parsed.data;

  let orderId: string | undefined;
  let orderEmail: string | null = null;
  const orderToken = tokenFromRef(v.orderRef);
  if (v.orderRef && !orderToken) return { errors: { orderRef: "Das sieht nicht nach einem Bestell-Link aus" }, values };
  if (orderToken) {
    const order = await db.order.findUnique({ where: { publicToken: orderToken } });
    if (!order) return { errors: { orderRef: "Bestellung nicht gefunden" }, values };
    orderId = order.id;
    orderEmail = order.email;
    // Missbrauch begrenzen
    const open = await db.supportTicket.count({ where: { orderId, status: { not: "CLOSED" } } });
    if (open >= 3) return { errors: { message: "Zu dieser Bestellung sind schon mehrere Anfragen offen. Antworte bitte dort." }, values };
  }

  const ticket = await db.supportTicket.create({
    data: {
      publicToken: randomBytes(24).toString("base64url"),
      orderId,
      email: v.email?.toLowerCase() ?? orderEmail,
      subject: v.subject,
      messages: { create: { author: "CUSTOMER", body: v.message } },
    },
  });

  notifySupportMessage(ticket, true);

  if (orderToken && formData.get("returnTo") === "order") {
    revalidatePath(`/order/${orderToken}`);
    redirect(`/order/${orderToken}#support`);
  }
  redirect(`/support/${ticket.publicToken}`);
}

export async function replyTicket(_prev: TicketFormState, formData: FormData): Promise<TicketFormState> {
  const token = String(formData.get("token") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  if (message.length < 2) return { errors: { message: "Nachricht ist leer" } };
  if (message.length > 4000) return { errors: { message: "Maximal 4000 Zeichen" }, values: { message } };
  if (!hit(`reply:${await clientIp()}`, 30, 60 * 60_000).ok) return { errors: { message: "Zu viele Nachrichten. Bitte später erneut." }, values: { message } };

  const ticket = await db.supportTicket.findUnique({ where: { publicToken: token }, include: { order: true } });
  if (!ticket) return { errors: { message: "Anfrage nicht gefunden" } };
  if (ticket.status === "CLOSED") return { errors: { message: "Diese Anfrage ist geschlossen. Bitte stelle eine neue." } };

  await db.supportTicket.update({
    where: { id: ticket.id },
    data: { status: "OPEN", messages: { create: { author: "CUSTOMER", body: message } } },
  });
  notifySupportMessage(ticket, false);

  revalidatePath(`/support/${token}`);
  if (ticket.order) revalidatePath(`/order/${ticket.order.publicToken}`);
  return {};
}
