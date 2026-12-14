import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import PageTransition from "@/components/PageTransition";
import TawkChat from "@/components/support/TawkChat";
import MetaPixelConsent from "@/components/MetaPixelConsent";
import "./globals.css";

const siteUrl = "https://www.beauraegypt.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Find Makeup Artists in Egypt | Beaura",
    template: "%s | Beaura",
  },
  description:
    "Find makeup artists in Egypt with Beaura. Explore artist portfolios, compare makeup services and prices, and discover the right artist for your wedding or special occasion.",
  applicationName: "Beaura",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Beaura",
    title: "Find Makeup Artists in Egypt | Beaura",
    description:
      "Explore makeup artist portfolios, compare services and prices, and find your artist for weddings and special occasions in Egypt.",
    url: siteUrl,
    locale: "en_EG",
  },
  twitter: {
    card: "summary",
    title: "Find Makeup Artists in Egypt | Beaura",
    description:
      "Explore makeup artist portfolios, compare services and prices, and find your artist in Egypt.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#fffafc",
  colorScheme: "light",
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "Beaura",
      url: siteUrl,
      description:
        "A beauty booking platform helping clients discover makeup artists in Egypt.",
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: "Beaura",
      url: siteUrl,
      publisher: { "@id": `${siteUrl}/#organization` },
      inLanguage: "en",
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <PageTransition>{children}</PageTransition>
        <TawkChat />
        <Analytics />
        <MetaPixelConsent />
      </body>
    </html>
  );
}
