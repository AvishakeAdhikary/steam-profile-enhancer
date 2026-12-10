import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/shell/app-shell";
import "./globals.css";

const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"], weight: "variable", display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Steam Profile Enhancer — showcase maker suite", template: "%s · Steam Profile Enhancer" },
  description:
    "Free, local-first Steam profile toolkit: workshop showcases (tiers 1–3, two showcases), artwork, featured, guide covers, background cutter, designer, profile preview, GIF optimizer, converter and text tools. Nothing is uploaded.",
  applicationName: "Steam Profile Enhancer",
  manifest: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/manifest.webmanifest`,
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
