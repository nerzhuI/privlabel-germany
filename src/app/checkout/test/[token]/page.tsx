import { FlaskConical, Package, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { confirmTestPayment } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { CheckoutHeader } from "@/components/CheckoutChrome";
import { delay } from "@/components/ui";
import { db } from "@/lib/db";
import { testPaymentEnabled } from "@/lib/payments";
import { formatPrice, getProduct } from "@/lib/products";

export default async function TestCheckout({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await db.order.findUnique({ where: { publicToken: token } });
  if (!order || order.paymentProvider !== "test" || !testPaymentEnabled()) notFound();

  return (
    <>
      <CheckoutHeader step={2} backHref="/bestellen" backLabel="Zurück zur Bestellung" />
      <main className="mx-auto grid min-h-[70vh] max-w-md place-items-center px-5 pb-24 pt-10">
        <div className="card w-full animate-fade-up p-8">
          <span className="chip border-dashed">
            <FlaskConical className="h-3.5 w-3.5 text-jade" />
            Testzahlung
          </span>

          <div className="mt-6 flex animate-fade-up items-center gap-4" style={delay(100)}>
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-jade/40 to-forest/40">
              <Package className="h-7 w-7 text-mint" strokeWidth={1.5} />
            </span>
            <div>
              <p className="text-sm text-mint/50">{getProduct(order.productCode)?.name}</p>
              <p className="text-4xl font-semibold tracking-tight text-mint">{formatPrice(order.priceCents)}</p>
            </div>
          </div>

          <div className="mt-8 animate-fade-up" style={delay(200)}>
            {order.status === "PENDING_PAYMENT" ? (
              <form action={confirmTestPayment}>
                <input type="hidden" name="token" value={token} />
                <SubmitButton className="btn-primary w-full py-3.5" pendingText="Zahlung wird bestätigt …">
                  <ShieldCheck className="h-4 w-4" />
                  Zahlung simulieren
                </SubmitButton>
              </form>
            ) : (
              <Link href={`/order/${token}`} className="btn-secondary w-full">
                Bereits bezahlt – zur Bestellung
              </Link>
            )}

          </div>
        </div>
      </main>
    </>
  );
}
