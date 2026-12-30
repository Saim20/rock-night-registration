"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  Pause,
  Play,
  Volume2,
} from "lucide-react";
import type { BandWithSongs, SongWithBand } from "@/lib/supabase/database.types";
import { getBandFallbackImage } from "@/lib/utils";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  bands: BandWithSongs[];
};

function toSongWithBand(band: BandWithSongs, songIndex = 0): SongWithBand | null {
  const song = band.songs[songIndex];
  if (!song) return null;
  return {
    ...song,
    band: {
      id: band.id,
      slug: band.slug,
      name: band.name,
      genre: band.genre,
      accent_color: band.accent_color,
      stage_slot: band.stage_slot,
      image_url: band.image_url,
    },
  };
}

export function BandCarousel({ bands }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const {
    currentSong,
    isPlaying,
    loginModalOpen,
    setBackdropImage,
    transitionToSong,
    playSong,
    togglePlay,
  } = useStageExperience();

  const safeIndex = bands.length > 0 ? activeIndex % bands.length : 0;
  const activeBand = bands[safeIndex] ?? null;

  // Sync blurred full-screen backdrop AND fade music into this band's signature track
  useEffect(() => {
    if (!activeBand) return;
    const cover = activeBand.image_url || getBandFallbackImage(activeBand.slug);
    setBackdropImage(cover);

    const leadTrack = toSongWithBand(activeBand, 0);
    if (leadTrack) {
      transitionToSong(leadTrack, false);
    }
  }, [activeBand, setBackdropImage, transitionToSong]);

  const goPrev = useCallback(() => {
    setActiveIndex((idx) => (idx - 1 + bands.length) % bands.length);
  }, [bands.length]);

  const goNext = useCallback(() => {
    setActiveIndex((idx) => (idx + 1) % bands.length);
  }, [bands.length]);

  function handleTouchStart(e: React.TouchEvent) {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch || bands.length <= 1) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0) goNext();
      else goPrev();
    }
  }

  // Manual keyboard arrow navigation (NO auto-advance!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (loginModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goPrev, goNext, loginModalOpen]);

  // Sense it Edge Case: No bands visible -> Sense it logo on light ribbon + sign-up link
  if (!activeBand) {
    return (
      <div className="si-container flex flex-1 flex-col items-center justify-center py-16">
        <div className="si-card w-full max-w-lg text-center">
          <div className="si-grain relative flex aspect-[16/9] items-center justify-center overflow-hidden bg-[#100D09]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/backgrounds/light-ribbon-2.jpg"
              alt=""
              className="h-full w-full object-cover"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo/sense-it-yellow.svg"
              alt="Sense it"
              width={160}
              height={61}
              className="absolute w-[140px]"
            />
          </div>
          <div className="si-card__body items-center">
            <h1 className="si-h2 text-white">
              Lineup <span className="si-key">dropping soon</span>
            </h1>
            <p className="si-body max-w-[40ch] text-[#D9C08A]">
              Bands are being confirmed backstage. Check in now so you hear
              first when the bill goes live.
            </p>
            <Link href="/roll-call" className="si-btn mt-2 w-full sm:w-auto">
              <span>Count Me In</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const cover = activeBand.image_url || getBandFallbackImage(activeBand.slug);
  const leadTrack = toSongWithBand(activeBand, 0);
  const isBandPlaying =
    isPlaying && activeBand.songs.some((s) => s.id === currentSong?.id);

  return (
    <div className="si-container flex flex-1 flex-col justify-center py-6 pb-12 sm:py-14 sm:pb-20">
      <div className="space-y-5 sm:space-y-6">
        {/* Page Heading + Manual Band Selector Strip (01 / 02 / 03 — NO auto-advance) */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-5">
          <div className="flex items-end justify-between gap-3">
            <div className="space-y-1.5 sm:space-y-2">
              <p className="si-label text-[#D9C08A]">Music &middot; Lineup</p>
              <h1 className="si-h1 text-white">
                Performing <span className="si-key">bands</span>
              </h1>
            </div>

            {/* Compact mobile Prev/Next controls right beside heading */}
            <div className="flex shrink-0 items-center gap-2 sm:hidden">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous band"
                className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next band"
                className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="si-no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {bands.map((band, idx) => {
                const selected = idx === safeIndex;
                return (
                  <button
                    key={band.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActiveIndex(idx)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[4px] border-2 px-3 text-left text-[0.875rem] font-semibold transition-colors duration-[140ms] sm:max-w-full sm:px-4 sm:text-[0.9375rem] ${
                      selected
                        ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                        : "border-[var(--si-line-strong)] bg-[#1C160E] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                    }`}
                  >
                    <span
                      className={`si-label shrink-0 ${
                        selected ? "text-[#100D09]" : "text-[#D9C08A]"
                      }`}
                    >
                      0{idx + 1}
                    </span>
                    <span className="truncate">{band.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden shrink-0 items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous band"
                className="flex h-12 w-12 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next band"
                className="flex h-12 w-12 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Focused Single-Band Sense it Stage Card (touch-swipe enabled on mobile) */}
        <article
          key={activeBand.id}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="si-card si-card--interactive"
        >
          <div className="grid lg:grid-cols-12">
            {/* Poster Visual — Amber Duotone + Halftone Grain */}
            <div className="si-grain relative aspect-[16/10] max-h-[300px] w-full overflow-hidden bg-[#100D09] sm:max-h-[360px] lg:col-span-5 lg:aspect-auto lg:h-full lg:min-h-[420px] lg:max-h-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={cover}
                alt={`${activeBand.name} — ${activeBand.genre} at ${activeBand.stage_slot}`}
                className="si-duotone h-full w-full object-cover"
              />
              {/* >= 60% dark scrim behind overlaid controls (WCAG 2.2 AA) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#100D09]/92 via-[#100D09]/20 to-[#100D09]/60"
              />

              <div className="absolute left-4 top-4 inline-flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-[4px] border border-[var(--si-line)] bg-[#100D09]/88 px-3 py-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#FEB400]" />
                <span className="si-label truncate text-white">
                  {activeBand.stage_slot}
                </span>
              </div>

              {/* Soundtracking Control Bar */}
              {leadTrack && (
                <button
                  type="button"
                  onClick={() =>
                    isBandPlaying ? togglePlay() : playSong(leadTrack)
                  }
                  className="absolute bottom-4 left-4 right-4 flex min-h-[60px] items-center justify-between gap-3 rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09]/92 px-3.5 py-2.5 text-left transition-colors duration-[140ms] hover:border-[#FEB400]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] bg-[#FEB400] text-[#100D09]">
                      {isBandPlaying ? (
                        <Pause className="h-4 w-4 fill-current" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="si-label flex items-center gap-1.5 text-[12px] text-[#FEB400]">
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>
                          {isBandPlaying ? "Playing Now" : "Play Band Track"}
                        </span>
                      </div>
                      <div className="truncate text-[0.9375rem] font-semibold text-white">
                        {currentSong &&
                        activeBand.songs.some((s) => s.id === currentSong.id)
                          ? currentSong.title
                          : leadTrack.title}
                      </div>
                    </div>
                  </div>
                </button>
              )}
            </div>

            {/* Right: Camel Bold Band Info + Tracklist */}
            <div className="flex flex-col justify-between p-4 sm:p-8 lg:col-span-7 lg:p-10">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="si-label rounded-[4px] bg-[#FEB400] px-2.5 py-1 text-[#100D09]">
                    Band 0{safeIndex + 1} / 0{bands.length}
                  </span>
                  <span className="si-label rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-2.5 py-1 text-[#D9C08A]">
                    {activeBand.genre}
                  </span>
                </div>

                <h2 className="si-h1 text-white">{activeBand.name}</h2>

                <p className="si-lead max-w-[55ch] text-[#D9C08A]">
                  {activeBand.tagline}
                </p>

                {/* Band Songs */}
                <div className="space-y-2.5 pt-3">
                  {activeBand.songs.map((song, sIdx) => {
                    const swb = toSongWithBand(activeBand, sIdx);
                    const playingThis = currentSong?.id === song.id && isPlaying;
                    return (
                      <div
                        key={song.id}
                        className="flex items-center justify-between gap-3 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-3.5 py-2.5 transition-colors duration-[140ms] hover:border-[#FEB400]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {swb && (
                            <button
                              type="button"
                              onClick={() =>
                                playingThis ? togglePlay() : playSong(swb)
                              }
                              aria-label={
                                playingThis
                                  ? `Pause ${song.title}`
                                  : `Play ${song.title}`
                              }
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border-2 transition-colors duration-[140ms] ${
                                playingThis
                                  ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                                  : "border-[var(--si-line-strong)] bg-[#1C160E] text-[#FEB400] hover:border-[#FEB400]"
                              }`}
                            >
                              {playingThis ? (
                                <Pause className="h-4 w-4 fill-current" />
                              ) : (
                                <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                              )}
                            </button>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={`/songs/${song.slug}`}
                              className="block truncate text-[1rem] font-semibold text-white transition-colors duration-[140ms] hover:text-[#FEB400]"
                            >
                              {song.title}
                            </Link>
                            <div className="si-small text-[0.8125rem]">
                              {song.duration_label} &middot; {song.musical_key}
                            </div>
                          </div>
                        </div>

                        <Link
                          href={`/songs/${song.slug}`}
                          className="si-link inline-flex min-h-[44px] shrink-0 items-center px-2.5 text-[0.875rem] font-semibold"
                        >
                          Lyrics
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Single Primary Action */}
              <div className="mt-8 pt-2">
                <Link
                  href={`/bands/${activeBand.slug}`}
                  className="si-btn w-full sm:w-auto"
                >
                  <Disc3 className="h-4 w-4" />
                  <span>Artist Info &amp; Members</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
