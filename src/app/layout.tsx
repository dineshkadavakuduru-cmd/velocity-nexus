import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ReactNode } from "react";

// Next ships these Latin Geist variable fonts with its dev tools.
const geist = localFont({
  src: "../../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
  variable: "--font-geist",
  weight: "100 900",
});
const geistMono = localFont({
  src: "../../node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  preload: false,
});
const barlowCondensed = localFont({
  src: [
    { path: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2", weight: "600" },
    { path: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2", weight: "700" },
    { path: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-900-normal.woff2", weight: "900" },
    { path: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-italic.woff2", weight: "700", style: "italic" },
  ],
  variable: "--font-barlow-condensed",
});

const SITE_URL = "https://gt-umber-alpha.vercel.app";

export const metadata: Metadata = {
  title: "Velocity Nexus | Browser Racing",
  description: "A focused browser racing game with readable circuits, responsive handling, and online rooms.",
  keywords: ["3D racing", "supercar", "multiplayer", "WebGL", "game", "racing", "three.js"],
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: SITE_URL },
  openGraph: {
    title: "Velocity Nexus | Browser Racing",
    description: "Pick a car, learn the circuit, and chase a better lap. 6 cars, 3 tracks, online rooms for up to 8 racers.",
    url: SITE_URL,
    siteName: "Velocity Nexus",
    images: [{ url: "/tracks/neon-tokyo.jpg", width: 1200, height: 630, alt: "Velocity Nexus — browser racing" }],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Velocity Nexus | Browser Racing",
    description: "A focused browser racer built around clean handling, readable tracks, and real competition.",
    images: ["/tracks/neon-tokyo.jpg"],
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="icon" href="/vercel.svg" />
      </head>
      <body
        className={`${geist.variable} ${geistMono.variable} ${barlowCondensed.variable} min-h-screen bg-background text-foreground font-sans antialiased overflow-x-hidden`}
      >
        {children}
      </body>
    </html>
  );
}
