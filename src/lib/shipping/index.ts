import type { ProductKind } from "../products";
import { dhlShipping } from "./dhl";
import { internetmarkeShipping } from "./internetmarke";
import { manualShipping } from "./manual";
import { mockShipping } from "./mock";
import type { ShippingProvider } from "./types";

/**
 * Anbieter für neue Sendungen, je nach Produktart (laut .env).
 * Standard ist "manual": Label wird von Hand gekauft und im Admin hochgeladen.
 */
export function getShippingProvider(kind: ProductKind = "PARCEL"): ShippingProvider {
  const setting = kind === "LETTER" ? process.env.LETTER_PROVIDER : process.env.SHIPPING_PROVIDER;
  if (kind === "LETTER" && setting === "internetmarke") return internetmarkeShipping;
  if (kind === "PARCEL" && setting === "dhl") return dhlShipping;
  if (setting === "mock") return mockShipping;
  return manualShipping;
}

/** Anbieter, mit dem eine bestehende Sendung erstellt wurde (z. B. für Stornos). */
export function getShippingProviderById(id: string): ShippingProvider {
  if (id === "dhl") return dhlShipping;
  if (id === "internetmarke") return internetmarkeShipping;
  if (id === "mock") return mockShipping;
  if (id === "manual") return manualShipping;
  throw new Error(`Unbekannter Versandanbieter ${id}`);
}
