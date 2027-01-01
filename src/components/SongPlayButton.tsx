"use client";

import { Pause, Play } from "lucide-react";
import type { SongWithBand } from "@/lib/supabase/database.types";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  song: SongWithBand;
  size?: "sm" | "lg";
  label?: string;
  pauseLabel?: string;
};

export function SongPlayButton({
  song,
  size = "sm",
  label,
  pauseLabel,
}: Props) {
  const { currentSong, isPlaying, playSong, togglePlay } = useStageExperience();
  const isThisPlaying = currentSong?.id === song.id && isPlaying;

  function handleClick() {
    if (currentSong?.id === song.id) {
      togglePlay();
    } else {
      playSong(song);
    }
  }

  if (size === "lg") {
    return (
      <button type="button" onClick={handleClick} className="si-btn w-full sm:w-auto">
        {isThisPlaying ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 translate-x-0.5 fill-current" />
        )}
        <span>
          {isThisPlaying
            ? (pauseLabel ?? "Pause Track")
            : (label ?? "Play Track")}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isThisPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border-2 transition-colors duration-[140ms] ${
        isThisPlaying
          ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
          : "border-[var(--si-line-strong)] bg-[#100D09] text-[#FEB400] hover:border-[#FEB400] hover:bg-[#FEB400]/15"
      }`}
    >
      {isThisPlaying ? (
        <Pause className="h-4 w-4 fill-current" />
      ) : (
        <Play className="h-4 w-4 translate-x-0.5 fill-current" />
      )}
    </button>
  );
}
