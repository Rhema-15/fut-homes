import { VercelAnalytics } from "@/components/public/vercel-analytics";
import { TrackPageView } from "@/components/public/track";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import "./globals.css";

// latin-ext carries the ₦ sign. Variable font: one file covers 400–800.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  variable: "--font-bricolage",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://fut-homes.name.ng"),
  title: {
    default: "FUT Homes · Verified rooms near FUTMINNA",
    template: "%s · FUT Homes",
  },
  description:
    "Self-con, single rooms, shared rooms and flats near FUTMINNA — Gidan Kwano (GK), Bosso, Dama and Gidan Mangoro, Minna. Real room videos, verified agents, pay safely through FUT Homes.",
  keywords: [
    "rooms near FUTMINNA", "self-con near FUT Minna", "accommodation FUTMINNA",
    "off-campus accommodation Minna", "rooms in Gidan Kwano", "GK rooms FUT",
    "rooms near Bosso campus", "student rooms Minna", "FUT Homes",
    "single room self-con Minna", "roommate FUTMINNA", "hostel near FUT Minna",
  ],
  twitter: { card: "summary_large_image" },
  openGraph: { siteName: "FUT Homes", locale: "en_NG", type: "website", images: ["/icon.png"] },
};

export const viewport: Viewport = {
  themeColor: "#F3EEFF",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NG" className={`${bricolage.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-bg font-sans text-ink">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "RealEstateAgent",
              name: "FUT Homes",
              url: "https://fut-homes.name.ng",
              description:
                "Verified off-campus student accommodation near FUTMINNA, Minna — Gidan Kwano, Bosso, Dama and Gidan Mangoro.",
              areaServed: ["Gidan Kwano, Minna", "Bosso, Minna", "Dama, Minna", "Gidan Mangoro, Minna"],
              telephone: "+2349133615232",
            }),
          }}
        />
        {children}
        <VercelAnalytics />
        <TrackPageView />
      </body>
    </html>
  );
}
