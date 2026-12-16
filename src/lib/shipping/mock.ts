import { buildTextPdf } from "../minipdf";
import type { ShippingProvider } from "./types";

// Erzeugt Test-Sendungen ohne echten Versanddienstleister.
// Die Nummern beginnen bewusst mit "TEST" und das PDF ist ein schlichter Platzhalter,
// damit nichts davon mit einem echten Label verwechselt werden kann.
export const mockShipping: ShippingProvider = {
  id: "mock",
  async createShipment(req) {
    const shipmentNo = "TEST" + Array.from({ length: 14 }, () => Math.floor(Math.random() * 10)).join("");
    const r = req.recipient;
    const p = req.product;
    const address = r.packstation
      ? [`Packstation ${r.packstation.lockerId}`, `Postnummer ${r.packstation.postNumber}`]
      : [`${r.street} ${r.houseNumber}`];

    const labelPdf = buildTextPdf([
      "PLATZHALTER - KEIN GUELTIGES LABEL - NICHT VERSENDEN",
      "",
      "Im Live-Betrieb steht hier das Original-PDF von",
        p.kind === "LETTER" ? "der Deutschen Post (Internetmarke)." : "DHL (Parcel DE Shipping API).",
      "",
      `Produkt: ${p.name} (${p.weightLabel})`,
      `Testnummer: ${shipmentNo}`,
      `Referenz: ${req.reference}`,
      "",
      `Absender: ${req.sender ? `${req.sender.name}, ${req.sender.postalCode} ${req.sender.city}` : "unsere Firma"}`,
      "",
      "Empfaenger:",
      r.name,
      ...address,
      `${r.postalCode} ${r.city}`,
    ]);

    return { shipmentNo, labelPdf };
  },
  async cancelShipment() {
    // Nichts zu tun, es gibt keine echte Sendung
  },
};
