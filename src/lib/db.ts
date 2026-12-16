import { PrismaClient } from "@prisma/client";

// Eine Instanz wiederverwenden, sonst entstehen beim Hot-Reload ständig neue Verbindungen.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export async function logEvent(orderId: string, type: string, data?: unknown) {
  // Auch ins Server-Log (Logviewer): nur gekürzte Bestell-ID, Ereignis und Daten – Ereignisdaten enthalten keine Adressen
  // Freitext-Notizen der Admins nicht (könnten Kundendaten enthalten)
  const json = data === undefined || type === "ADMIN_NOTE" ? "" : ` ${JSON.stringify(data)}`;
  console.info(`[order ${orderId.slice(-8)}] ${type}${json.length > 300 ? `${json.slice(0, 300)} …` : json}`);
  await db.orderEvent.create({
    data: { orderId, type, data: data === undefined ? null : JSON.stringify(data) },
  });
}
