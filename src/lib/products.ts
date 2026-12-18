// Produktkatalog. Einkaufspreise: DHL Online Frankierung (Privatkunden, Stand 12/2026).
// Ändert DHL die Preise, nur costCents anpassen – der Verkaufspreis rechnet sich daraus (auf den Cent gerundet):
//   Pakete & Päckchen:       Einkaufspreis × 1,75
//   Briefe & Warensendung:  (Einkaufspreis + 2 €) × 1,5

export const PRICE_FACTOR = 1.75;
export const LETTER_SURCHARGE_CENTS = 200;
export const LETTER_FACTOR = 1.5;

export function sellingPrice(kind: ProductKind, costCents: number): number {
  return kind === "LETTER" ? Math.round((costCents + LETTER_SURCHARGE_CENTS) * LETTER_FACTOR) : Math.round(costCents * PRICE_FACTOR);
}

export type ProductKind = "PARCEL" | "LETTER";

export type Product = {
  code: string;
  kind: ProductKind;
  name: string;
  /** Kurzform für Karten, z. B. "2 kg" */
  short: string;
  dimensions: string;
  weightLabel: string;
  /** Einkaufspreis bei DHL / Deutscher Post in Cent */
  costCents: number;
  /** Verkaufspreis in Cent (berechnet über sellingPrice) */
  priceCents: number;
  /** Sendungsverfolgung möglich? (Päckchen: nein) */
  tracking: boolean;
  /** Zustellung an eine Packstation möglich? (Briefe: nur Groß-, Maxibrief und Warensendung) */
  packstation: boolean;
  /** Haftung, z. B. "bis 500 €"; null = keine */
  liability: string | null;
  /** Pakete: DHL-Produktcode der Parcel DE Shipping API (nur Geschäftskunden, ohne Päckchen) */
  dhlProduct?: "V01PAK" | "V62KP";
  maxWeightKg?: number;
  /** Pakete: Bezeichnung in der DHL Online Frankierung (Produktauswahl), z. B. "2 kg - Päckchen S" */
  dhlShopName?: string;
  /**
   * Pakete: Produktschlüssel für den CSV-Import der DHL Online Frankierung (z. B. "PAK02").
   * Pflicht für jedes Paket: Ohne Schlüssel wählt DHL beim Import selbst ein Produkt (im Test: 5 kg).
   */
  dhlCsvProduct?: string;
  /**
   * Nur für die alte Internetmarke-Anbindung (LETTER_PROVIDER=internetmarke): Produktnummer (PPL) und Porto.
   * Beides MUSS mit dem aktuellen PPL-Katalog der Deutschen Post übereinstimmen
   * (abrufbar über die Internetmarke-API, GET /app/catalog). Per .env überschreibbar.
   */
  pplEnv?: string;
  postageEnv?: string;
};

const CATALOG: Omit<Product, "priceCents">[] = [
  // ---------- Pakete & Päckchen (DHL Online Frankierung, Privatkunden) ----------
  {
    code: "PKS-2",
    dhlShopName: "2 kg - Päckchen S",
    kind: "PARCEL",
    packstation: true,
    name: "Päckchen S bis 2 kg",
    short: "Päckchen S",
    dimensions: "35 × 25 × 10 cm",
    weightLabel: "bis 2 kg",
    tracking: false,
    liability: null,
    dhlCsvProduct: "PAECKS",
    maxWeightKg: 2,
    costCents: 419,
  },
  {
    code: "PKM-2",
    dhlShopName: "2 kg - Päckchen M",
    kind: "PARCEL",
    packstation: true,
    name: "Päckchen M bis 2 kg",
    short: "Päckchen M",
    dimensions: "60 × 30 × 15 cm",
    weightLabel: "bis 2 kg",
    tracking: false,
    liability: null,
    dhlCsvProduct: "PAECK",
    maxWeightKg: 2,
    costCents: 519,
  },
  {
    code: "PAK-2",
    dhlShopName: "2 kg - Paket",
    kind: "PARCEL",
    packstation: true,
    name: "Paket bis 2 kg",
    short: "2 kg",
    dimensions: "60 × 30 × 15 cm",
    weightLabel: "bis 2 kg",
    tracking: true,
    liability: "bis 500 €",
    dhlCsvProduct: "PAK02",
    dhlProduct: "V01PAK",
    maxWeightKg: 2,
    costCents: 619,
  },
  {
    code: "PAK-5",
    dhlShopName: "5 kg - Paket",
    kind: "PARCEL",
    packstation: true,
    name: "Paket bis 5 kg",
    short: "5 kg",
    dimensions: "120 × 60 × 60 cm",
    weightLabel: "bis 5 kg",
    tracking: true,
    liability: "bis 500 €",
    dhlCsvProduct: "PAK05",
    dhlProduct: "V01PAK",
    maxWeightKg: 5,
    costCents: 769,
  },
  {
    code: "PAK-10",
    dhlShopName: "10 kg - Paket",
    kind: "PARCEL",
    packstation: true,
    name: "Paket bis 10 kg",
    short: "10 kg",
    dimensions: "120 × 60 × 60 cm",
    weightLabel: "bis 10 kg",
    tracking: true,
    liability: "bis 500 €",
    dhlCsvProduct: "PAK10",
    dhlProduct: "V01PAK",
    maxWeightKg: 10,
    costCents: 1049,
  },
  {
    code: "PAK-20",
    dhlShopName: "20 kg - Paket",
    kind: "PARCEL",
    packstation: true,
    name: "Paket bis 20 kg",
    short: "20 kg",
    dimensions: "120 × 60 × 60 cm",
    weightLabel: "bis 20 kg",
    tracking: true,
    liability: "bis 500 €",
    dhlCsvProduct: "PAK20",
    dhlProduct: "V01PAK",
    maxWeightKg: 20,
    costCents: 1899,
  },
  {
    code: "PAK-31",
    dhlShopName: "31,5 kg - Paket",
    kind: "PARCEL",
    packstation: true,
    name: "Paket bis 31,5 kg",
    short: "31,5 kg",
    dimensions: "120 × 60 × 60 cm",
    weightLabel: "bis 31,5 kg",
    tracking: true,
    liability: "bis 500 €",
    dhlCsvProduct: "PAK31",
    dhlProduct: "V01PAK",
    maxWeightKg: 31.5,
    costCents: 2399,
  },

  // ---------- Briefe & Warensendung (DHL Online Frankierung) ----------
  // dhlCsvProduct ist noch leer: DHL nennt die CSV-Schlüssel für Briefe nicht.
  // Sobald bekannt, hier eintragen; bis dahin wird das Produkt im Warenkorb von Hand gewählt.
  {
    code: "BRIEF-STD",
    kind: "LETTER",
    packstation: false,
    name: "Standardbrief bis 20 g",
    short: "Standard",
    dimensions: "23,5 × 12,5 × 0,5 cm",
    weightLabel: "bis 20 g",
    tracking: true,
    liability: null,
    costCents: 95,
  },
  {
    code: "BRIEF-KOMPAKT",
    kind: "LETTER",
    packstation: false,
    name: "Kompaktbrief bis 50 g",
    short: "Kompakt",
    dimensions: "23,5 × 12,5 × 1 cm",
    weightLabel: "bis 50 g",
    tracking: true,
    liability: null,
    costCents: 110,
  },
  {
    code: "BRIEF-GROSS",
    kind: "LETTER",
    packstation: true,
    name: "Großbrief bis 500 g",
    short: "Groß",
    dimensions: "35,3 × 25 × 2 cm",
    weightLabel: "bis 500 g",
    tracking: true,
    liability: null,
    costCents: 180,
  },
  {
    code: "BRIEF-MAXI",
    kind: "LETTER",
    packstation: true,
    name: "Maxibrief bis 1000 g",
    short: "Maxi",
    dimensions: "35,3 × 25 × 5 cm",
    weightLabel: "bis 1000 g",
    tracking: true,
    liability: null,
    costCents: 290,
  },
  {
    code: "WAREN-1000",
    kind: "LETTER",
    packstation: true,
    name: "Warensendung bis 1000 g",
    short: "Waren",
    dimensions: "35,3 × 25 × 5 cm",
    weightLabel: "bis 1000 g",
    tracking: false,
    liability: null,
    costCents: 270,
  },
];

export const PRODUCTS: Product[] = CATALOG.map((p) => ({ ...p, priceCents: sellingPrice(p.kind, p.costCents) }));

export const KIND_LABEL: Record<ProductKind, string> = {
  PARCEL: "Pakete & Päckchen",
  LETTER: "Briefe & Warensendung",
};

export function getProduct(code: string): Product | undefined {
  return PRODUCTS.find((p) => p.code === code);
}

export function formatPrice(cents: number): string {
  return (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
}

/** Link zur offiziellen Sendungsverfolgung. */
export function trackingUrl(shipmentNo: string): string {
  // dhl.de verfolgt auch Briefe der Deutschen Post
  return `https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=${encodeURIComponent(shipmentNo)}`;
}

/**
 * Wo das Label von Hand gekauft wird. DHL und Post haben keine Links auf einzelne Produkte,
 * deshalb: Link zur Produktauswahl + Bezeichnung und Einkaufspreis, die man dort anklickt.
 */
export function buyInfo(p: Product): { url: string; shop: string; pick: string } {
  return p.kind === "PARCEL"
    ? {
        url: "https://www.dhl.de/de/privatkunden/pakete-versenden/online-frankieren.html?type=ShipmentEditorProductSelection",
        shop: "DHL Online Frankierung",
        pick: p.dhlShopName ?? p.name,
      }
    : { url: "https://shop.deutschepost.de/internetmarke", shop: "Deutsche Post Internetmarke", pick: p.name };
}

/** Anzeigename einer Bestellung: Produktname oder "Guthaben 25,00 €" bei einem Guthaben-Kauf (src/lib/vouchers.ts). */
export function itemName(productCode: string): string {
  if (productCode.startsWith("GUTHABEN-")) return `Guthaben ${formatPrice(Number(productCode.slice(9)))}`;
  return getProduct(productCode)?.name ?? productCode;
}
