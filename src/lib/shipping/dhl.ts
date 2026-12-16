import type { Sender, ShippingProvider } from "./types";

// DHL Parcel DE Shipping API v2 (Geschäftskunden).
// Doku: https://developer.dhl.com/api-reference/parcel-de-shipping-post-parcel-germany-v2
// Liefert ein PDF-Label zum Ausdrucken.

const SANDBOX_URL = "https://api-sandbox.dhl.com/parcel/de/shipping/v2";
const PRODUCTION_URL = "https://api-eu.dhl.com/parcel/de/shipping/v2";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Umgebungsvariable ${name} fehlt`);
  return v;
}

function shipper(own?: Sender) {
  // Eigener Absender des Kunden hat Vorrang vor unserer Firma
  if (own) {
    return {
      name1: own.name,
      ...(own.name2 ? { name2: own.name2 } : {}),
      addressStreet: own.street,
      addressHouse: own.houseNumber,
      postalCode: own.postalCode,
      city: own.city,
      country: "DEU",
    };
  }
  if (process.env.SHIPPER_REF) return { shipperRef: process.env.SHIPPER_REF };
  return {
    name1: env("SHIPPER_NAME"),
    addressStreet: env("SHIPPER_STREET"),
    addressHouse: env("SHIPPER_HOUSE"),
    postalCode: env("SHIPPER_ZIP"),
    city: env("SHIPPER_CITY"),
    country: "DEU",
    email: process.env.SHIPPER_EMAIL,
  };
}

/**
 * Abrechnungsnummer (14 Stellen) = EKP (10) + Verfahren (2) + Teilnahme (2).
 * Das Verfahren hängt vom Produkt ab: 01 = DHL Paket, 62 = DHL Kleinpaket.
 * DHL_BILLING_NUMBER ist die Nummer für DHL Paket. Für Kleinpaket wird sie
 * abgeleitet, außer DHL_BILLING_NUMBER_KLEINPAKET ist gesetzt.
 */
function billingNumber(product: "V01PAK" | "V62KP"): string {
  const paket = env("DHL_BILLING_NUMBER");
  if (product === "V01PAK") return paket;
  return process.env.DHL_BILLING_NUMBER_KLEINPAKET || paket.slice(0, 10) + "62" + paket.slice(12);
}

function baseUrl() {
  return process.env.DHL_SANDBOX === "false" ? PRODUCTION_URL : SANDBOX_URL;
}

function authHeaders() {
  const auth = Buffer.from(`${env("DHL_USERNAME")}:${env("DHL_PASSWORD")}`).toString("base64");
  return {
    Accept: "application/json",
    "Accept-Language": "de-DE",
    "dhl-api-key": env("DHL_API_KEY"),
    Authorization: `Basic ${auth}`,
  };
}

export const dhlShipping: ShippingProvider = {
  id: "dhl",

  async cancelShipment(shipmentNo) {
    const query = new URLSearchParams({ profile: "STANDARD_GRUPPENPROFIL", shipment: shipmentNo });
    const res = await fetch(`${baseUrl()}/orders?${query}`, { method: "DELETE", headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    const status = data?.items?.[0]?.sstatus?.statusCode;
    if (!res.ok || (status !== undefined && status !== 200)) {
      throw new Error(`DHL-Storno fehlgeschlagen (HTTP ${res.status}): ${JSON.stringify(data?.items?.[0] ?? data)}`);
    }
  },

  async createShipment(req) {
    const r = req.recipient;
    if (req.product.kind !== "PARCEL" || !req.product.dhlProduct) {
      throw new Error(`Produkt ${req.product.code} ist kein DHL-Paket`);
    }

    const consignee = r.packstation
      ? {
          name: r.name,
          lockerID: Number(r.packstation.lockerId),
          postNumber: r.packstation.postNumber,
          postalCode: r.postalCode,
          city: r.city,
          country: "DEU",
        }
      : {
          name1: r.name,
          addressStreet: r.street,
          addressHouse: r.houseNumber,
          postalCode: r.postalCode,
          city: r.city,
          country: "DEU",
        };

    const body = {
      profile: "STANDARD_GRUPPENPROFIL",
      shipments: [
        {
          product: req.product.dhlProduct,
          billingNumber: billingNumber(req.product.dhlProduct),
          refNo: req.reference.padEnd(8, "0").slice(0, 35),
          shipper: shipper(req.sender),
          consignee,
          details: { weight: { uom: "kg", value: req.product.maxWeightKg } },
        },
      ],
    };

    const query = new URLSearchParams({ docFormat: "PDF", printFormat: "A4", includeDocs: "include" });

    const res = await fetch(`${baseUrl()}/orders?${query}`, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    const item = data?.items?.[0];

    if (!res.ok || item?.sstatus?.statusCode !== 200 || !item?.shipmentNo) {
      throw new Error(`DHL-Fehler (HTTP ${res.status}): ${JSON.stringify(item ?? data)}`);
    }

    return {
      shipmentNo: item.shipmentNo,
      labelPdf: item.label?.b64 ? Buffer.from(item.label.b64, "base64") : undefined,
      raw: { validationMessages: item.validationMessages },
    };
  },
};
