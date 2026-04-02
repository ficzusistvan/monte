import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getSiteUrl } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = getSiteUrl();

const title = "Horizon · Monte Carlo savings lab";
const description =
  "Explore possible futures for your savings. Enter a timeline, starting balance, monthly contributions, and return assumptions—then run thousands of randomized paths to see percentile bands, distributions, and the odds of hitting your targets. Illustrative model only; not financial advice.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: title,
    template: "%s · Horizon",
  },
  description,
  applicationName: "Horizon",
  keywords: [
    "Monte Carlo simulation",
    "savings calculator",
    "investment simulation",
    "retirement planning",
    "financial planning",
    "portfolio simulation",
    "percentile",
    "inflation adjusted",
    "uncertainty",
  ],
  authors: [{ name: "Horizon", url: siteUrl }],
  creator: "Horizon",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "Horizon",
    title,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  category: "finance",
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Horizon — Monte Carlo savings lab",
  description,
  url: siteUrl,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web browser",
  browserRequirements: "Requires JavaScript",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col overflow-x-hidden">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
