import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/shell/app-shell";
import { homeOg, SITE_NAME, SITE_URL } from "@/lib/seo";
import "./globals.css";

const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"], weight: "variable", display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  metadataBase: new URL(`${SITE_URL}/`),
  title: { default: "Steam Profile Enhancer: free animated Steam showcase maker", template: "%s · Steam Profile Enhancer" },
  description:
    "Free Steam profile showcase maker: animated workshop (tiers 1–3), artwork, featured and guide showcases, background cutter, designer, AI background removal, profile preview, GIF optimizer and text tools. Nothing is uploaded.",
  applicationName: SITE_NAME,
  keywords: ["steam profile", "steam showcase", "steam workshop showcase", "steam artwork showcase", "animated steam profile", "steam profile background", "gif hex fix", "steam profile maker"],
  authors: [{ name: "Avishake Adhikary", url: "https://github.com/AvishakeAdhikary" }],
  creator: "Avishake Adhikary",
  category: "multimedia",
  manifest: `${BASE}/manifest.webmanifest`,
  icons: {
    icon: [{ url: `${BASE}/icon.svg`, type: "image/svg+xml" }, { url: `${BASE}/icon-192.png`, sizes: "192x192", type: "image/png" }],
    apple: [{ url: `${BASE}/apple-touch-icon.png`, sizes: "180x180" }],
  },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", images: [homeOg] },
  twitter: { card: "summary_large_image", images: [homeOg.url] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  // set GOOGLE_SITE_VERIFICATION / BING_SITE_VERIFICATION as repository variables to verify ownership
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } : undefined,
  },
};

export const viewport: Viewport = { themeColor: "#080606", colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${jetbrains.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
