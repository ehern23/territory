import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import localFont from "next/font/local";
import "./globals.css";
import { GENESIS_BOOT_SCRIPT } from "@/three/genesis/timeline";

// Territory's own voice, used only where it speaks (the morning round). Fetched when first needed.
const voice = localFont({ src: "./fonts/newsreader-latin-opsz.woff2", variable: "--font-voice", weight: "200 800", display: "swap", preload: false });

const DESCRIPTION =
  "Territory turns a seller's accounts into a living forest. Trees are accounts, canopy is engagement health, fruit is pipeline. An illustrative enterprise GTM demo.";

// Link previews (LinkedIn, iMessage, Slack): the image is app/opengraph-image.jpg; on Vercel,
// Next resolves its absolute URL from the deployment, so no metadataBase is needed there.
export const metadata: Metadata = {
  title: "Territory — a living map of your book of business",
  description: DESCRIPTION,
  applicationName: "Territory",
  openGraph: {
    title: "Territory — every account is alive",
    description: DESCRIPTION,
    siteName: "Territory",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Territory — every account is alive",
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0e110f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The boot script marks which opening plays (data-genesis) before first paint; React leaves it alone.
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${voice.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: GENESIS_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
