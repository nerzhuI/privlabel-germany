// Legt 24 bezahlte Testaufträge an (nur für die Entwicklung).
//   node scripts/seed-test-orders.mjs           anlegen
//   node scripts/seed-test-orders.mjs --delete  alle damit angelegten Aufträge wieder löschen
// Erkennbar an paymentRef "seed_…". Namen und E-Mails sind ausgedacht (example.com/.org/.net).

import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

// Wie in src/lib/products.ts: Pakete Einkaufspreis × 1,75, Briefe (Einkaufspreis + 2 €) × 1,5
const PRICES = {
  "PKS-2": 733, "PKM-2": 908, "PAK-2": 1083, "PAK-5": 1346, "PAK-10": 1836, "PAK-20": 3323, "PAK-31": 4198,
  "BRIEF-STD": 443, "BRIEF-KOMPAKT": 465, "BRIEF-GROSS": 570, "BRIEF-MAXI": 735, "WAREN-1000": 705,
};

// [Produkt, Name, Straße, Nr., PLZ, Ort, E-Mail | null, Packstation?]
const ORDERS = [
  ["PAK-2", "Lena Hoffmann", "Bergmannstraße", "41", "10961", "Berlin", "lena.h@example.com"],
  ["PKS-2", "Mehmet Yılmaz", "Keupstraße", "22", "51063", "Köln", null],
  ["PAK-5", "Sophie Wagner", "Leopoldstraße", "118", "80802", "München", "s.wagner@example.org"],
  ["PAK-2", "Jonas Becker", "Packstation", "", "20457", "Hamburg", "jonas.becker@example.net", { lockerId: "112", postNumber: "48211937" }],
  ["PKM-2", "Marie-Luise Schäfer", "Königstraße", "7", "70173", "Stuttgart", null],
  ["PAK-10", "Thomas Müller", "Zeil", "56", "60313", "Frankfurt am Main", "t.mueller@example.com"],
  ["BRIEF-STD", "Rechtsanwälte Krüger & Partner", "Am Wehrhahn", "33", "40211", "Düsseldorf", "kanzlei@example.org"],
  ["PAK-2", "Ayşe Demir", "Holstenstraße", "15b", "22767", "Hamburg", null],
  ["PAK-5", "Felix Neumann", "Karl-Liebknecht-Straße", "9", "04107", "Leipzig", "felix.n@example.net"],
  ["PKS-2", "Hannah Schulz", "Packstation", "", "01067", "Dresden", null, { lockerId: "205", postNumber: "73019284" }],
  ["PAK-20", "Bernd Richter", "Industriestraße", "4", "44147", "Dortmund", "b.richter@example.com"],
  ["BRIEF-STD", "Emilia Wolf", "Lange Straße", "61", "26122", "Oldenburg", "emilia.wolf@example.org"],
  ["BRIEF-GROSS", "Dr. Katharina Braun", "Prinzipalmarkt", "12", "48143", "Münster", null],
  ["PKM-2", "Luca Rossi", "Kaiserstraße", "88", "76133", "Karlsruhe", "luca.r@example.net"],
  ["PAK-5", "Anna-Lena Krause", "Breite Straße", "3", "23552", "Lübeck", null],
  ["PAK-2", "Paul Zimmermann", "Packstation", "", "90402", "Nürnberg", "p.zimmermann@example.com", { lockerId: "131", postNumber: "51928374" }],
  ["PAK-31", "Familie Schröder", "Am Lindenhof", "17", "30159", "Hannover", "schroeder.familie@example.org"],
  ["PKS-2", "Nina Lehmann", "Schweizer Straße", "29", "60594", "Frankfurt am Main", null],
  ["WAREN-1000", "Oliver Schmitt", "Rüttenscheider Straße", "140", "45130", "Essen", "oli.schmitt@example.net"],
  ["BRIEF-MAXI", "Gabriele Hartmann", "Domplatz", "5", "39104", "Magdeburg", "g.hartmann@example.com"],
  ["PAK-5", "Jan-Hendrik Peters", "Ostertorsteinweg", "44", "28203", "Bremen", null],
  ["PKM-2", "Clara Fischer", "Hauptstraße", "201", "69117", "Heidelberg", "clara.f@example.org"],
  ["BRIEF-KOMPAKT", "Stefan Weber", "Bahnhofstraße", "10a", "97070", "Würzburg", null],
  ["PAK-5", "Julia König", "Packstation", "", "18055", "Rostock", "julia.koenig@example.net", { lockerId: "104", postNumber: "60482917" }],
];

async function main() {
  if (process.argv.includes("--delete")) {
    // In SQLite wird startsWith zu LIKE, dort ist "_" ein Platzhalter – deshalb exakt in JS prüfen
    const orders = await db.order.findMany({ where: { paymentRef: { startsWith: "seed" } }, select: { id: true, paymentRef: true } });
    const ids = orders.filter((o) => o.paymentRef?.startsWith("seed_")).map((o) => o.id);
    await db.orderEvent.deleteMany({ where: { orderId: { in: ids } } });
    await db.supportTicket.updateMany({ where: { orderId: { in: ids } }, data: { orderId: null } });
    await db.order.deleteMany({ where: { id: { in: ids } } });
    // Leere Sammelaufträge aufräumen
    await db.labelBatch.deleteMany({ where: { orders: { none: {} } } });
    console.log(`${ids.length} Testaufträge gelöscht`);
    return;
  }

  // Über die letzten ~10 Stunden verteilt, älteste zuerst
  const now = Date.now();
  for (const [i, [code, name, street, house, plz, city, email, packstation]] of ORDERS.entries()) {
    const created = new Date(now - (ORDERS.length - i) * 25 * 60_000 - Math.floor(Math.random() * 10 * 60_000));
    const paid = new Date(created.getTime() + (1 + Math.floor(Math.random() * 4)) * 60_000);
    const recipient = packstation
      ? { name, street: "", houseNumber: "", postalCode: plz, city, packstation }
      : { name, street, houseNumber: house, postalCode: plz, city };
    const ref = `seed_${randomBytes(6).toString("hex")}`;

    await db.order.create({
      data: {
        publicToken: randomBytes(24).toString("base64url"),
        email,
        productCode: code,
        priceCents: PRICES[code],
        recipientJson: JSON.stringify(recipient),
        status: "PAID",
        paymentProvider: "test",
        paymentRef: ref,
        createdAt: created,
        events: {
          create: [
            { type: "ORDER_CREATED", data: JSON.stringify({ product: code, priceCents: PRICES[code] }), createdAt: created },
            { type: "PAYMENT_STARTED", data: JSON.stringify({ provider: "test", ref }), createdAt: created },
            { type: "PAYMENT_CONFIRMED", data: JSON.stringify({ paymentRef: ref }), createdAt: paid },
            { type: "AWAITING_LABEL", createdAt: paid },
          ],
        },
      },
    });
  }
  console.log(`${ORDERS.length} Testaufträge angelegt (Status: Bezahlt · Label offen)`);
}

main().finally(() => db.$disconnect());
