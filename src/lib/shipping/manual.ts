import type { ShippingProvider } from "./types";

// Manueller Versand: Das Label wird von Hand gekauft (z. B. DHL Online-Frankierung / Internetmarke)
// und im Admin-Bereich mit Sendungsnummer hochgeladen. Hier wird deshalb nichts automatisch erstellt.
export const manualShipping: ShippingProvider = {
  id: "manual",
  async createShipment() {
    throw new Error("Manueller Versand: Label bitte im Admin-Bereich hochladen");
  },
  async cancelShipment() {
    // Das Label wurde außerhalb gekauft und muss dort storniert/erstattet werden
  },
};
