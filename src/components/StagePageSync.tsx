"use client";

import { useEffect } from "react";
import type { SongWithBand } from "@/lib/supabase/database.types";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  backdropUrl: string;
  song?: SongWithBand | null;
};

export function StagePageSync({ backdropUrl, song }: Props) {
  const { setBackdropImage, transitionToSong } = useStageExperience();

  useEffect(() => {
    setBackdropImage(backdropUrl);
    if (song) {
      transitionToSong(song, false);
    }
  }, [backdropUrl, song, setBackdropImage, transitionToSong]);

  return null;
}
