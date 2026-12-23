import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Anek_Gujarati, Anek_Tamil } from "next/font/google";
import localFont from "next/font/local";
import { Suspense } from "react";
import { CountVisits } from "@/components/count-visits";
import { PopoverCloser } from "@/components/popover-closer";
import { DISPLAY_SCRIPT } from "@/lib/display";
import { pageMetadata, site, siteUrl } from "@/lib/site";
import "./globals.css";

// Headlines: Yrsa, a serif drawn together with Rasa for Gujarati, close to
// the letters of Toran's own name (DESIGN.md). Hindi's partner is Eczar and
// Tamil's Noto Serif Tamil. One weight each. Yrsa's letters are small for
// their size, so they're set 12% larger; the ascent and descent are evened
// out so a headline sits in the middle of its line. The files have only the
// letters Toran writes; their licences are beside them.
const head = localFont({
  variable: "--font-head",
  src: "../assets/fonts/yrsa-600-latin.woff2",
  weight: "600 900",
  adjustFontFallback: "Times New Roman",
  declarations: [
    { prop: "size-adjust", value: "112%" },
    { prop: "ascent-override", value: "80%" },
    { prop: "descent-override", value: "26%" },
    { prop: "line-gap-override", value: "0%" },
  ],
});
// Each only on its own language's pages (app/globals.css), so never
// fetched ahead.
const headGujarati = localFont({
  variable: "--font-head-gujarati",
  src: "../assets/fonts/rasa-600-gujarati.woff2",
  weight: "600 900",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "size-adjust", value: "112%" },
    { prop: "unicode-range", value: "U+0964-0965, U+0A80-0AFF, U+200C-200D" },
  ],
});
const headDevanagari = localFont({
  variable: "--font-head-devanagari",
  src: "../assets/fonts/eczar-600-devanagari.woff2",
  weight: "600 900",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0900-097F, U+200C-200D" }],
});
const headTamil = localFont({
  variable: "--font-head-tamil",
  src: "../assets/fonts/noto-serif-tamil-600-tamil.woff2",
  weight: "600 900",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "size-adjust", value: "92%" },
    { prop: "unicode-range", value: "U+0964-0965, U+0B80-0BFF, U+200C-200D" },
  ],
});

// Reading: Mukta, plain and open at 17px for every age, in two weights
// (its semibold does for bold too). Other scripts read in Anek, by the same
// studio.
const read = localFont({
  variable: "--font-read",
  src: [
    { path: "../assets/fonts/mukta-400-latin.woff2", weight: "400 500" },
    { path: "../assets/fonts/mukta-600-latin.woff2", weight: "600 900" },
  ],
  declarations: [{ prop: "size-adjust", value: "104%" }],
});
const readGujarati = Anek_Gujarati({
  variable: "--font-read-gujarati",
  subsets: ["gujarati"],
  preload: false,
});
const readDevanagari = Anek_Devanagari({
  variable: "--font-read-devanagari",
  subsets: ["devanagari"],
  preload: false,
});
const readTamil = Anek_Tamil({
  variable: "--font-read-tamil",
  subsets: ["tamil"],
  preload: false,
});
const fonts = [
  head,
  headGujarati,
  headDevanagari,
  headTamil,
  read,
  readGujarati,
  readDevanagari,
  readTamil,
]
  .map((f) => f.variable)
  .join(" ");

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
      className={`${fonts} h-full antialiased`}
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
