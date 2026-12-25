import { SiteFooter, SiteHeader } from "@/components/public/site-chrome";
import ChatWidget from "@/components/public/chat-widget";
import ItPromoPopup from "@/components/public/it-promo-popup";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">{children}</main>
      <SiteFooter />
      <ChatWidget />
      <ItPromoPopup />
    </>
  );
}
