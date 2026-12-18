import { adminOrUnauthorized } from "@/lib/adminSession";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";

// CSV mit der Zuordnung Sendungsnummer ↔ Bestellung ↔ Zahlung (Dokumentation für DHL)
export async function GET() {
  const admin = await adminOrUnauthorized();
  if (admin instanceof Response) return admin;

  const orders = await db.order.findMany({ orderBy: { createdAt: "asc" } });
  await audit(admin.username, "CSV_EXPORT", `${orders.length} Bestellungen`);
  const header = ["bestell_id", "erstellt", "status", "email", "produkt", "preis_eur", "zahlart", "zahlungs_id", "versandanbieter", "sendungsnummer"];

  // Werte mit ; " oder Zeilenumbruch quoten; führende = + - @ entschärfen (Formel-Injection in Excel)
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const rows = orders.map((o) =>
    [
      o.id,
      o.createdAt.toISOString(),
      o.status,
      o.email,
      o.productCode,
      (o.priceCents / 100).toFixed(2).replace(".", ","),
      o.paymentProvider,
      o.paymentRef,
      o.shippingProvider,
      o.shipmentNo,
    ]
      .map(cell)
      .join(";"),
  );

  const csv = "﻿" + [header.join(";"), ...rows].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sendungen-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
