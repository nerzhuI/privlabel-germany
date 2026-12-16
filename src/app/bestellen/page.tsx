import { CheckoutHeader } from "@/components/CheckoutChrome";
import { MaintenanceNotice } from "@/components/MaintenanceNotice";
import { delay } from "@/components/ui";
import { enabledPaymentProviders } from "@/lib/payments";
import { formatPrice } from "@/lib/products";
import { availableProducts, getShopSettings } from "@/lib/settings";
import { OrderForm } from "../OrderForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bestellen – Privlabel Germany" };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const [settings, available, providers] = await Promise.all([getShopSettings(), availableProducts(), enabledPaymentProviders()]);
  const products = available.map((x) => ({
    code: x.code,
    kind: x.kind,
    name: x.name,
    short: x.short,
    description: `${x.dimensions} · ${x.weightLabel}${x.tracking ? "" : " · ohne Tracking"}`,
    tracking: x.tracking,
    packstation: x.packstation,
    price: formatPrice(x.priceCents),
  }));
  const paymentMethods = providers.map((x) => ({ id: x.id, label: x.label, hint: x.hint }));
  const initialProduct = p && available.some((x) => x.code === p) ? p : undefined;
  const unavailable = settings.maintenance
    ? settings.maintenanceMessage
    : products.length === 0 || paymentMethods.length === 0
      ? "Gerade sind keine Bestellungen möglich. Bitte versuche es später noch einmal."
      : null;

  return (
    <>
      <CheckoutHeader step={1} />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
        <div className="mb-8 animate-fade-up">
          <h1 className="text-gradient text-3xl font-semibold tracking-tight sm:text-4xl">Bestellung</h1>
          <p className="mt-2 text-mint/55" style={delay(60)}>
            Produkt wählen, Empfänger eintragen, bezahlen. Danach liegt dein Label bereit.
          </p>
        </div>
        {unavailable !== null ? (
          <MaintenanceNotice message={unavailable} />
        ) : (
          <OrderForm products={products} paymentMethods={paymentMethods} initialProduct={initialProduct} />
        )}
      </main>
    </>
  );
}
