import type { Metadata, Viewport } from "next";
import {
  Anek_Devanagari,
  Anek_Gujarati,
  Anek_Tamil,
  Mulish,
} from "next/font/google";
import localFont from "next/font/local";
import { Suspense } from "react";
import { CountVisits } from "@/components/count-visits";
import { PopoverCloser } from "@/components/popover-closer";
import { DISPLAY_SCRIPT } from "@/lib/display";
import { pageMetadata, site, siteUrl } from "@/lib/site";
import "./globals.css";

// Headlines: Anek, one family drawn in India for every language Toran is in
// (DESIGN.md), so a Gujarati, Hindi or Tamil page looks as designed as an
// English one. Only the Latin is fetched ahead: a browser downloads the
// others only on pages with those letters (their unicode ranges).
const anek = localFont({
  variable: "--font-anek",
  // Bold, the one weight headlines have, with the letters of Western
  // European languages and a few with macrons (ā, ī, ū, ś): a quarter
  // lighter than the whole font. Its licence is beside it.
  src: "../assets/fonts/anek-latin-700-subset.woff2",
  weight: "700",
});
const anekGujarati = Anek_Gujarati({
  variable: "--font-anek-gujarati",
  subsets: ["gujarati"],
  preload: false,
});
const anekDevanagari = Anek_Devanagari({
  variable: "--font-anek-devanagari",
  subsets: ["devanagari"],
  preload: false,
});
const anekTamil = Anek_Tamil({
  variable: "--font-anek-tamil",
  subsets: ["tamil"],
  preload: false,
});

// Reading: Mulish, open and clear at 17px for every age.
const mulish = Mulish({
  variable: "--font-mulish",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Page addresses in metadata are completed with the live site's address.
  metadataBase: new URL(siteUrl()),
  ...pageMetadata(),
  robots: site.launched ? undefined : { index: false, follow: false },
  // The toran monogram, in the browser tab and on the home screen.
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: site.name, statusBarStyle: "default" },
};

// The phone's status bar matches the page, in light and dark mode.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf8f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1026" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-GB"
      // Jumps within a page glide (app/globals.css); going from page to
      // page still starts at the top at once.
      data-scroll-behavior="smooth"
      className={`${anek.variable} ${anekGujarati.variable} ${anekDevanagari.variable} ${anekTamil.variable} ${mulish.variable} h-full antialiased`}
      // The visitor's text size and contrast are set on <html> before the
      // page is drawn (lib/display.ts), so it differs from the server's.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: DISPLAY_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <PopoverCloser />
        <Suspense fallback={null}>
          <CountVisits />
        </Suspense>
      </body>
    </html>
  );
}
