import Link from "next/link";
import { getVenueMapUrl } from "@/lib/utils";

type Props = {
  eventName: string;
  venue: string;
  venueMapUrl?: string | null;
};

const FOOTER_LINKS = [
  { href: "/", label: "Home" },
  { href: "/bands", label: "Bands" },
  { href: "/requests", label: "Live Requests" },
  { href: "/playlist", label: "Playlist" },
  { href: "/roll-call", label: "Roll Call" },
  { href: "/amp", label: "Stage Amp" },
];

export function Footer({ eventName, venue, venueMapUrl }: Props) {
  const mapUrl = getVenueMapUrl(venue, venueMapUrl);

  return (
    <footer className="relative z-10 mt-auto border-t border-[var(--si-line)] bg-[#100D09] pb-[calc(6.75rem+env(safe-area-inset-bottom))] pt-10 sm:pb-24 sm:pt-14">
      <div className="si-container flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
        {/* Official Sense it by Let's Vibe parent lockup (under 400px, generous clear space) */}
        <div className="space-y-3">
          <Link
            href="/"
            aria-label="Sense it, home"
            className="inline-block py-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo/sense-it-by-lets-vibe.png"
              alt="Sense it by Let's Vibe"
              width={216}
              height={74}
              className="h-auto w-[190px] sm:w-[216px]"
            />
          </Link>
          <p className="si-small max-w-[48ch]">
            {eventName} &middot;{" "}
            <a
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[#D9C08A]/50 underline-offset-4 transition-colors duration-[140ms] hover:text-[#FEB400] hover:decoration-[#FEB400]"
            >
              {venue}
            </a>
            . Music, fashion and art in Dhaka.
          </p>
        </div>

        {/* Navigation links (min 44px touch targets) */}
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-5 gap-y-1"
        >
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-[44px] items-center text-[0.9375rem] font-semibold text-[#D9C08A] transition-colors duration-[140ms] hover:text-[#FEB400]"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
