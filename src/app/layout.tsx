import type { Metadata, Viewport } from "next";
import { Kumbh_Sans } from "next/font/google";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { siteConfig } from "@/lib/site";
import { LanguageRuntime } from "./language";
import "./globals.css";

const kumbh = Kumbh_Sans({ variable: "--font-kumbh", subsets: ["latin", "latin-ext"], display: "swap" });
/** Kumbh Sans has no figures of one width. These are its own digits, made even by scripts/figures.mjs. */
const figures = localFont({ src: "./figures.woff2", variable: "--font-figures", weight: "100 900", display: "swap", adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0030-0039" }] });

/** Of two parts, as on every page: the words of each are looked up on their own in another language. */
const title = `${siteConfig.tagline} | ${siteConfig.name}`;
const card = { url: "/social/en.png", width: 1200, height: 630, alt: "A loan drawn as a mountain, blue for the loan and coral for its interest" };

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: title, template: `%s | ${siteConfig.name}` },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  applicationName: siteConfig.name,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { type: "website", siteName: siteConfig.name, title, description: siteConfig.description, url: "/", images: [card] },
  twitter: { card: "summary_large_image", title, description: siteConfig.description, images: ["/social/en.png"] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#dce8f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1b2e" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${kumbh.variable} ${figures.variable}`} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
