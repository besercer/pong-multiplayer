import type { Metadata, Viewport } from "next";
import { Press_Start_2P, Space_Grotesk, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { Toaster } from "@/components/ui/sonner";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Providers } from "./providers";
import "./globals.css";

const pressStart2P = Press_Start_2P({
  variable: "--font-pixel",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-body",
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://pong.example.com";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: "Pong Multiplayer — Play Online for Free",
    template: "%s | Pong Multiplayer",
  },
  description:
    "Fast-paced multiplayer Pong in your browser. Play 1v1, 2v2, vs AI, or free-for-all Polygon with up to 8 players — no download, no signup required. 7 arenas, power-ups, and a global leaderboard.",
  keywords: ["pong", "multiplayer", "online game", "browser game", "1v1", "2v2", "polygon", "free"],
  authors: [{ name: "Pong Multiplayer" }],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: APP_URL,
    siteName: "Pong Multiplayer",
    title: "Pong Multiplayer — Play Online for Free",
    description:
      "Fast-paced multiplayer Pong in your browser. No download required.",
    images: [
      {
        url: `${APP_URL}/og.png`,
        width: 1200,
        height: 630,
        alt: "Pong Multiplayer — neon arcade game",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Pong Multiplayer — Play Online for Free",
    description:
      "Fast-paced multiplayer Pong in your browser. No download required.",
    images: [`${APP_URL}/og.png`],
  },
  metadataBase: new URL(APP_URL),
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} className="dark overflow-x-hidden">
      <body
        className={`${pressStart2P.variable} ${spaceGrotesk.variable} ${geistMono.variable} flex min-h-dvh flex-col overflow-x-hidden antialiased`}
      >
        <NextIntlClientProvider messages={messages}>
          <Providers>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
            <Toaster />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
