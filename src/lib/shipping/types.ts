export type Recipient = {
  name: string;
  street: string;
  houseNumber: string;
  postalCode: string;
  city: string;
  // Optional: Packstation statt Hausadresse (nur Pakete)
  packstation?: { lockerId: string; postNumber: string };
};

/** Vom Kunden gewählter Absender. Fehlt er, steht unsere Firma auf der Sendung. */
export type Sender = {
  name: string;
  /** Zusatz, z. B. Firma oder c/o */
  name2?: string;
  street: string;
  houseNumber: string;
  postalCode: string;
  city: string;
};

export type ShipmentRequest = {
  reference: string;
  product: import("../products").Product;
  recipient: Recipient;
  sender?: Sender;
};

export type ShipmentResult = {
  shipmentNo: string;
  labelPdf?: Buffer;
  raw?: unknown;
};

export interface ShippingProvider {
  id: string;
  createShipment(req: ShipmentRequest): Promise<ShipmentResult>;
  /** Storniert ein Label. Wirft bei Fehler. */
  cancelShipment(shipmentNo: string): Promise<void>;
}
