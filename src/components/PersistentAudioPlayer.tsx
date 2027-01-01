"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useStageExperience } from "@/components/StageExperienceProvider";

export function PersistentAudioPlayer() {
  const pathname = usePathname();
  const {
    currentSong,
    isPlaying,
    isMuted,
    volume,
    awaitingGesture,
    togglePlay,
    playNext,
    playPrev,
    setVolume,
    toggleMute,
  } = useStageExperience();

  // Hide site music player on /amp so it doesn't compete with the interactive guitar amp
  if (!currentSong || pathname.startsWith("/amp")) return null;

  return (
    <aside
      aria-label="Stage audio player"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--si-line)] bg-[#1C160E]/96 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <div className="si-container flex items-center justify-between gap-3 py-2.5">
        {/* Track Info */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause song" : "Play song"}
            className={`hidden h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border transition-colors duration-[140ms] sm:flex ${
              isPlaying
                ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400]"
                : "border-[var(--si-line-strong)] bg-[#100D09] text-[#D9C08A] hover:border-[#FEB400] hover:text-[#FEB400]"
            }`}
          >
            <Disc3
              className={`h-5 w-5 ${isPlaying ? "animate-spin" : ""}`}
              style={{ animationDuration: "4.5s" }}
            />
          </button>

          <div className="min-w-0 flex-1">
            <Link
              href={`/songs/${currentSong.slug}`}
              className="block truncate text-[0.9375rem] font-semibold leading-tight text-white transition-colors duration-[140ms] hover:text-[#FEB400]"
            >
              {currentSong.title}
            </Link>
            <div className="flex items-center gap-2 text-[0.875rem] leading-tight text-[#D9C08A]">
              <Link
                href={`/bands/${currentSong.band.slug}`}
                className="truncate transition-colors duration-[140ms] hover:text-white"
              >
                {currentSong.band.name}
              </Link>
              {awaitingGesture && !isPlaying && (
                <button
                  type="button"
                  onClick={togglePlay}
                  className="shrink-0 cursor-pointer font-semibold text-[#FEB400] underline decoration-[#FEB400]/60 underline-offset-2 transition-colors duration-[140ms] hover:text-[#FFC94D]"
                >
                  &middot; Tap Play
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Amber Equalizer */}
        <div
          aria-hidden="true"
          className="hidden h-7 items-end gap-1 px-2 sm:flex"
        >
          {[0, 1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className={`w-1 rounded-[2px] transition-all ${
                isPlaying ? "eq-bar bg-[#FEB400]" : "h-1.5 bg-[#3A2E1D]"
              }`}
              style={
                isPlaying
                  ? {
                      height: `${14 + ((bar * 7) % 14)}px`,
                      animationDelay: `${bar * 0.12}s`,
                    }
                  : undefined
              }
            />
          ))}
        </div>

        {/* High-Contrast Sense it Controls (min 44x44px tap targets) */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={playPrev}
            aria-label="Previous track"
            className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause music" : "Play music"}
            className="flex h-11 w-11 items-center justify-center rounded-[4px] border-2 border-[#FEB400] bg-[#FEB400] text-[#100D09] transition-colors duration-[140ms] hover:border-[#FFC94D] hover:bg-[#FFC94D] active:border-[#D99A00] active:bg-[#D99A00]"
          >
            {isPlaying ? (
              <Pause className="h-5 w-5 fill-current" />
            ) : (
              <Play className="h-5 w-5 translate-x-0.5 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={playNext}
            aria-label="Next track"
            className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        {/* Volume */}
        <div className="hidden items-center gap-2 pl-2 md:flex">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? "Unmute" : "Mute"}
            className="flex h-11 w-11 items-center justify-center rounded-[4px] text-[#D9C08A] transition-colors duration-[140ms] hover:text-[#FEB400]"
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            aria-label="Stage player volume"
            className="h-6 w-20 cursor-pointer accent-[#FEB400]"
          />
        </div>
      </div>
    </aside>
  );
}
