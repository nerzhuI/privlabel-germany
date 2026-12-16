import { Faq } from "@/components/home/Faq";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const metadata = { title: "FAQ – Privlabel Germany" };

export default function FaqPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pb-16 pt-6">
        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
