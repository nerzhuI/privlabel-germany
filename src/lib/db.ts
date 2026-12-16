import { PrismaClient } from "@prisma/client";

// Eine Instanz wiederverwenden, sonst entstehen beim Hot-Reload ständig neue Verbindungen.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export async function logEvent(orderId: string, type: string, data?: unknown) {
  await db.orderEvent.create({
    data: { orderId, type, data: data === undefined ? null : JSON.stringify(data) },
  });
}
