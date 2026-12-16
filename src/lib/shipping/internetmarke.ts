import type { ShippingProvider } from "./types";

// Deutsche Post INTERNETMARKE (REST) für Einschreiben.
// Doku: https://developer.dhl.com/api-reference/deutsche-post-internetmarke-post-parcel-germany
// Voraussetzungen: freigeschalteter API-Zugang + Portokasse (Guthaben wird pro Marke abgebucht).
//
// Ablauf: Token holen → Warenkorb anlegen (shopOrderId) → Warenkorb als PDF auschecken.
// Feldnamen bitte vor dem Live-Gang mit der Postman-Collection auf developer.dhl.com abgleichen.

const BASE_URL = "https://api-eu.dhl.com/post/de/shipping/im/v1";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Umgebungsvariable ${name} fehlt`);
  return v;
}

/** Token holen. Zugangsdaten: API-Key/Secret (developer.dhl.com) + Portokasse-Login. */
async function getToken(): Promise<string> {
  const res = await fetch(`${BASE_URL}/user`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: env("IM_CLIENT_ID"),
      client_secret: env("IM_CLIENT_SECRET"),
      username: env("IM_PORTOKASSE_USER"),
      password: env("IM_PORTOKASSE_PASSWORD"),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Internetmarke-Login fehlgeschlagen (HTTP ${res.status}): ${JSON.stringify(data)}`);
  return data.access_token;
}

async function call(token: string, path: string, body?: unknown) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Internetmarke-Fehler ${path} (HTTP ${res.status}): ${JSON.stringify(data)}`);
  return data;
}

export const internetmarkeShipping: ShippingProvider = {
  id: "internetmarke",

  async createShipment(req) {
    const p = req.product;
    if (p.kind !== "LETTER" || !p.pplEnv || !p.postageEnv) throw new Error(`Produkt ${p.code} ist kein Brief`);
    if (req.recipient.packstation) throw new Error("Einschreiben können nicht an eine Packstation gehen");

    const productCode = Number(env(p.pplEnv));
    const postage = Number(env(p.postageEnv));
    const r = req.recipient;

    const token = await getToken();
    const cart = await call(token, "/app/shoppingcart");
    const shopOrderId: string = cart.shopOrderId;

    const checkout = await call(token, "/app/shoppingcart/pdf?validate=false", {
      type: "AppShoppingCartPDFRequest",
      shopOrderId,
      total: postage, // muss exakt der Summe des Portos entsprechen
      createManifest: true,
      createShippingList: "0",
      dpi: "DPI300",
      pageFormatId: Number(process.env.IM_PAGE_FORMAT_ID ?? 1),
      positions: [
        {
          productCode,
          voucherLayout: "ADDRESS_ZONE",
          positionType: "AppShoppingCartPDFPosition",
          position: { labelX: 1, labelY: 1, page: 1 },
          address: {
            // Absender ist immer die Firma
            sender: {
              name: env("SHIPPER_NAME"),
              addressLine1: `${env("SHIPPER_STREET")} ${env("SHIPPER_HOUSE")}`,
              postalCode: env("SHIPPER_ZIP"),
              city: env("SHIPPER_CITY"),
              country: "DEU",
            },
            receiver: {
              name: r.name,
              addressLine1: `${r.street} ${r.houseNumber}`,
              postalCode: r.postalCode,
              city: r.city,
              country: "DEU",
            },
          },
        },
      ],
    });

    const voucher = checkout?.shoppingCart?.voucherList?.[0];
    // Bei Einschreiben ist trackId die Sendungsnummer. Fehlt sie, lieber abbrechen als
    // eine Bestellung ohne Nachverfolgung als "fertig" zu markieren.
    if (!voucher?.trackId) {
      throw new Error(`Internetmarke lieferte keine Sendungsnummer (trackId). Antwort: ${JSON.stringify(checkout)}`);
    }
    if (!checkout.link) throw new Error("Internetmarke lieferte keinen PDF-Link");

    const pdfRes = await fetch(checkout.link);
    if (!pdfRes.ok) throw new Error(`PDF-Download fehlgeschlagen (HTTP ${pdfRes.status})`);

    return {
      shipmentNo: voucher.trackId,
      labelPdf: Buffer.from(await pdfRes.arrayBuffer()),
      raw: { shopOrderId, voucherId: voucher.voucherId, walletBalance: checkout.walletBallance ?? checkout.walletBalance },
    };
  },

  async cancelShipment() {
    // Internetmarken lassen sich nicht per API stornieren. Erstattung nicht genutzter
    // Marken läuft über das Portokasse-Konto der Deutschen Post.
    throw new Error("Internetmarken können nicht per API storniert werden. Erstattung über die Portokasse beantragen.");
  },
};
