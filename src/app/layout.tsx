import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Anek_Bangla } from "next/font/google";
import "./globals.css";
import { getSiteBootstrapData } from "@/lib/data";
import { StageExperienceProvider } from "@/components/StageExperienceProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { PersistentAudioPlayer } from "@/components/PersistentAudioPlayer";

const camel = localFont({
  src: "./fonts/camel-bold.woff2",
  weight: "700",
  style: "normal",
  display: "swap",
  preload: true,
  variable: "--font-camel",
});

const anekBangla = Anek_Bangla({
  weight: ["400", "600", "700", "800"],
  subsets: ["latin", "bengali"],
  display: "swap",
  preload: false,
  variable: "--font-anek-bangla",
});

export const metadata: Metadata = {
  title: "Sense it Presents Rock Night 2027 — IBA, University of Dhaka",
  description:
    "Check in with your IBA batch for Rock Night 2027, explore the performing bands, vote on IBA student stage song requests, and add a song to our Rock Night memory playlist.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#100D09",
  colorScheme: "dark",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { settings, songs, defaultSong } = await getSiteBootstrapData();

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${camel.variable} ${anekBangla.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#100D09] text-white">
        {/* Sense it amber duotone SVG filter (pasted once inside body; never display:none) */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="0"
          height="0"
          aria-hidden="true"
          focusable="false"
          style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}
        >
          <filter id="si-duotone" colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues=".035 .259 .588 .984 1" />
              <feFuncG type="table" tableValues=".027 .165 .396 .718 .941" />
              <feFuncB type="table" tableValues=".016 .016 .020 .112 .784" />
            </feComponentTransfer>
          </filter>
        </svg>

        {/* Skip link — first in tab order (WCAG 2.2 AA) */}
        <a href="#main-content" className="si-skip-link">
          Skip to content
        </a>

        <StageExperienceProvider
          initialSettings={settings}
          initialSongs={songs}
          initialDefaultSong={defaultSong}
        >
          <Navbar />
          <main id="main-content" className="relative z-10 flex flex-1 flex-col">
            {children}
          </main>
          <Footer
            eventName={settings?.event_name ?? "Rock Night 2027"}
            venue={
              settings?.venue ?? "IBA Courtyard & Auditorium, University of Dhaka"
            }
            venueMapUrl={settings?.venue_map_url ?? null}
          />
          <PersistentAudioPlayer />
        </StageExperienceProvider>
      </body>
    </html>
  );
}
