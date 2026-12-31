"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Disc3,
  ExternalLink,
  MapPin,
  Mic2,
  Music,
  Navigation,
  Users,
} from "lucide-react";
import { rockSynth } from "@/lib/audio/rockSynth";
import { getVenueDirectionsUrl, getVenueMapUrl } from "@/lib/utils";
import { FacebookIcon } from "@/components/Icons";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  eventName: string;
  eventSubtitle: string;
  eventDate: string;
  venue: string;
  venueMapUrl?: string | null;
  facebookGroupUrl: string;
  initialTotalGoing: number;
};

type TimeLeft = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

function getTimeLeft(targetIso: string): TimeLeft {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

function splitHeadline(text: string): { main: string; accent: string } {
  const parts = text.trim().split(/\s+/);
  if (parts.length <= 1) return { main: text.trim(), accent: "" };
  const accent = parts.pop() ?? "";
  return { main: parts.join(" "), accent };
}

export function JoinQuest({
  eventName,
  eventSubtitle,
  eventDate,
  venue,
  venueMapUrl,
  facebookGroupUrl,
  initialTotalGoing,
}: Props) {
  const { studentSession, openLoginModal } = useStageExperience();
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null);
  const locationUrl = getVenueMapUrl(venue, venueMapUrl);
  const directionsUrl = getVenueDirectionsUrl(venue, venueMapUrl);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      setTimeLeft(getTimeLeft(eventDate));
    }, 0);
    const interval = window.setInterval(() => {
      setTimeLeft(getTimeLeft(eventDate));
    }, 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [eventDate]);

  // Sense it date format: "19 February 2027" + time
  const dateObj = new Date(eventDate);
  const formattedDay = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(dateObj);

  const formattedTime = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  }).format(dateObj);

  const headline = splitHeadline(eventName);

  return (
    <div className="flex flex-1 flex-col">
      {/* HERO SECTION — Centered over global dimmed & blurred amber-duotone stage background */}
      <section className="flex flex-1 flex-col items-center justify-center py-8 sm:py-16 lg:py-20">
        <div className="si-container flex max-w-3xl flex-col items-center space-y-5 text-center sm:space-y-6">
          {/* Event Branding: Sense it by Let's Vibe lockup + PRESENTS (Page 16 centered event header) */}
          <div className="si-hero-rise flex flex-col items-center gap-2.5 pt-1 sm:gap-3 sm:pt-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo/sense-it-by-lets-vibe.png"
              alt="Sense it by Let's Vibe"
              width={180}
              height={62}
              className="h-auto w-[140px] sm:w-[180px]"
            />
            <span className="si-label text-[#D9C08A]">Presents</span>
          </div>

          {/* Display Headline — Camel Bold, tight tracking, one part in amber */}
          <h1 className="si-display si-hero-rise si-rise-delay-1 text-white">
            {headline.main}{" "}
            {headline.accent && (
              <span className="si-key">{headline.accent}</span>
            )}
          </h1>

          {/* Support Line */}
          <p className="si-lead si-hero-rise si-rise-delay-2 max-w-[46ch] text-white">
            {eventSubtitle}
          </p>

          {/* Specific Date & Venue */}
          <div className="si-hero-rise si-rise-delay-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[0.9375rem] font-semibold text-[#D9C08A]">
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#FEB400]" />
              <span>
                {formattedDay} &middot; {formattedTime}
              </span>
            </span>
            <a
              href={locationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 underline decoration-[#FEB400]/50 underline-offset-4 transition-colors duration-[140ms] hover:text-[#FEB400] hover:decoration-[#FEB400]"
            >
              <MapPin className="h-4 w-4 text-[#FEB400]" />
              <span>{venue}</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#FEB400]/80" />
            </a>
          </div>

          {/* Crisp Countdown Tiles */}
          <div className="si-hero-rise si-rise-delay-3 grid w-full max-w-md grid-cols-4 gap-2 sm:gap-3">
            {[
              {
                k: "Days",
                v: timeLeft ? String(timeLeft.days).padStart(2, "0") : "--",
              },
              {
                k: "Hrs",
                v: timeLeft ? String(timeLeft.hours).padStart(2, "0") : "--",
              },
              {
                k: "Min",
                v: timeLeft ? String(timeLeft.minutes).padStart(2, "0") : "--",
              },
              {
                k: "Sec",
                v: timeLeft ? String(timeLeft.seconds).padStart(2, "0") : "--",
              },
            ].map((item) => (
              <div
                key={item.k}
                className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E]/90 px-1.5 py-2.5 text-center backdrop-blur-sm sm:px-2 sm:py-3"
              >
                <div className="si-num text-2xl leading-none text-white min-[400px]:text-3xl sm:text-4xl">
                  {item.v}
                </div>
                <div className="si-label mt-1.5 text-[11px] text-[#D9C08A]">
                  {item.k}
                </div>
              </div>
            ))}
          </div>

          {/* Primary Hero CTA — strong focus on Count Me In -> /roll-call */}
          {studentSession ? (
            <div className="si-hero-rise si-rise-delay-3 flex w-full flex-col items-center space-y-4 pt-3">
              <div className="si-success-box inline-flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#7ED99A]" />
                <span>
                  <strong className="font-bold text-[#7ED99A]">
                    You are in.
                  </strong>{" "}
                  {studentSession.fullName.split(" ")[0]} (
                  {studentSession.batchNumber}, Roll {studentSession.rollNumber}
                  )
                </span>
              </div>

              <div className="flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
                <Link
                  href="/roll-call"
                  className="si-btn min-h-[56px] w-full px-8 text-[1.125rem] [box-shadow:var(--si-glow)] sm:w-auto sm:min-w-[230px]"
                >
                  <Users className="h-5 w-5" />
                  <span>Open Roll Call</span>
                  <ArrowRight className="h-5 w-5" />
                </Link>

                <a
                  href={facebookGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="si-btn si-btn--line min-h-[56px] w-full sm:w-auto"
                >
                  <FacebookIcon className="h-4 w-4" />
                  <span>Facebook Group</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>

              {/* Google Maps Venue Actions (visible after joining) */}
              <div className="flex w-full flex-col items-center justify-center gap-2.5 sm:w-auto sm:flex-row">
                <a
                  href={locationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-4 text-[0.9375rem] font-semibold text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400] sm:w-auto"
                >
                  <MapPin className="h-4 w-4 text-[#FEB400]" />
                  <span>Open Location</span>
                </a>
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-4 text-[0.9375rem] font-semibold text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400] sm:w-auto"
                >
                  <Navigation className="h-4 w-4 text-[#FEB400]" />
                  <span>Get Directions</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-[0.9375rem]">
                <Link
                  href="/bands"
                  className="si-link inline-flex min-h-[44px] items-center font-semibold"
                >
                  See Lineup
                </Link>
                <Link
                  href="/roll-call?update=1"
                  className="si-link inline-flex min-h-[44px] items-center font-semibold"
                >
                  Update my registration info
                </Link>
              </div>
            </div>
          ) : (
            <div className="si-hero-rise si-rise-delay-3 flex w-full flex-col items-center space-y-4 pt-4">
              {/* Spotlight Primary CTA */}
              <div className="flex w-full flex-col items-center gap-2.5 sm:w-auto">
                <Link
                  href="/roll-call"
                  onClick={() => rockSynth.strumChord(52, 20)}
                  className="si-btn min-h-[60px] w-full px-10 text-[1.1875rem] tracking-normal [box-shadow:var(--si-glow)] sm:w-auto sm:min-w-[280px]"
                >
                  <span>Count Me In</span>
                  <ArrowRight className="h-5 w-5" />
                </Link>

                <span className="inline-flex items-center gap-1.5 text-[0.9375rem] font-semibold text-[#D9C08A]">
                  <Users className="h-4 w-4 shrink-0 text-[#FEB400]" />
                  <span>
                    {initialTotalGoing === 0
                      ? "Be the first from your IBA batch to check in"
                      : `${initialTotalGoing} already going — add your batch on Roll Call`}
                  </span>
                </span>
              </div>

              {/* Quiet Secondary Links */}
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 pt-1 text-[0.9375rem]">
                <Link
                  href="/bands"
                  className="si-link inline-flex min-h-[44px] items-center font-semibold"
                >
                  See Lineup
                </Link>

                <button
                  type="button"
                  onClick={() =>
                    openLoginModal(
                      "Already registered? Enter your roll number and phone or email to sign back in."
                    )
                  }
                  className="si-link inline-flex min-h-[44px] items-center font-semibold"
                >
                  Already registered? Sign in
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ONE FULL AMBER SECTION — Turn in the story (Bronze #483701 headline + Black #100D09 copy, zero white on amber) */}
      <section className="si-on-amber w-full bg-[#FEB400] py-12 text-[#100D09] sm:py-24">
        <div className="si-container flex flex-col items-center space-y-6 text-center">
          <p className="si-label text-[#100D09]">
            Live Requests &middot; Student Stage
          </p>
          <h2 className="si-h1 max-w-[18ch] text-[#483701]">
            Want someone to sing your pick?
          </h2>
          <p className="si-lead max-w-[54ch] font-semibold text-[#100D09]">
            Put in your request, upvote someone else&apos;s &mdash; or drop
            something fun, like a bounty.
          </p>
          <div className="flex w-full justify-center pt-2 sm:w-auto">
            <Link
              href="/requests"
              className="si-btn si-btn--dark w-full sm:w-auto"
            >
              <Mic2 className="h-4 w-4" />
              <span>Request a Song</span>
            </Link>
          </div>
        </div>
      </section>

      {/* SEPARATE MEMORY PLAYLIST SECTION — Distinct dark section for the shared Rock Night keepsake playlist */}
      <section className="w-full py-12 sm:py-24">
        <div className="si-container flex flex-col items-center space-y-6 text-center">
          <p className="si-label inline-flex items-center gap-2 text-[#FEB400]">
            <Disc3 className="h-4 w-4" />
            <span>Rock Night Playlist &middot; 1 Song From Everyone</span>
          </p>
          <h2 className="si-h1 max-w-[18ch] text-white">
            A playlist in memory of{" "}
            <span className="si-key">Rock Night</span>
          </h2>
          <p className="si-lead max-w-[54ch] text-[#D9C08A]">
            Just a shared playlist we&apos;re putting together with songs from
            all of us &mdash; drop your track so everyone leaves a piece of the
            night to look back on.
          </p>
          <div className="flex w-full justify-center pt-2 sm:w-auto">
            <Link
              href="/playlist"
              className="si-btn w-full sm:w-auto"
            >
              <Music className="h-4 w-4" />
              <span>Open Playlist</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
