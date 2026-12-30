import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Gauge,
  Music,
  Radio,
} from "lucide-react";
import { getSongBySlug } from "@/lib/data";
import type { SongWithBand } from "@/lib/supabase/database.types";
import { getBandFallbackImage } from "@/lib/utils";
import { SongPlayButton } from "@/components/SongPlayButton";
import { StagePageSync } from "@/components/StagePageSync";

export const dynamic = "force-dynamic";

export default async function SongDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getSongBySlug(slug);

  if (!data) notFound();

  const { song, band, bandSongs, isDefaultSong } = data;
  const cover = band.image_url || getBandFallbackImage(band.slug);
  const otherSongs = bandSongs.filter((s) => s.id !== song.id);

  return (
    <div className="si-container max-w-4xl space-y-8 py-6 pb-12 sm:space-y-10 sm:py-14 sm:pb-20">
      <StagePageSync backdropUrl={cover} song={song} />

      <div className="space-y-5">
        <div>
          <Link
            href={`/bands/${band.slug}`}
            className="si-link inline-flex min-h-[44px] items-center gap-2 text-[0.9375rem] font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to {band.name}</span>
          </Link>
        </div>

        {/* Song Hero Card */}
        <section className="si-card p-4 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
            <div className="si-grain mx-auto aspect-square w-full max-w-[220px] shrink-0 overflow-hidden border border-[var(--si-line)] bg-[#100D09] sm:mx-0 sm:h-48 sm:w-48 sm:max-w-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={cover}
                alt={`${band.name} — ${song.title}`}
                className="si-duotone h-full w-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/bands/${band.slug}`}
                  className="si-label inline-flex min-h-[36px] items-center rounded-[4px] bg-[#FEB400] px-2.5 py-1 text-[#100D09] transition-colors duration-[140ms] hover:bg-[#FFC94D]"
                >
                  {band.name}
                </Link>
                {isDefaultSong && (
                  <span className="si-label inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-[#FEB400] bg-[#100D09] px-2.5 py-1 text-[#FEB400]">
                    <Radio className="h-3.5 w-3.5" />
                    <span>Default Track</span>
                  </span>
                )}
              </div>

              <h1 className="si-h1 text-white">{song.title}</h1>

              <div className="si-meta flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[#FEB400]" />
                  {song.duration_label}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Gauge className="h-4 w-4 text-[#FEB400]" />
                  {song.bpm} BPM
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Music className="h-4 w-4 text-[#FEB400]" />
                  {song.musical_key}
                </span>
              </div>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <SongPlayButton song={song} size="lg" />
                {song.external_link && (
                  <a
                    href={song.external_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="si-btn si-btn--line w-full sm:w-auto"
                  >
                    <span>Stream Track</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Liner Notes (clean surface, no grain over reading text) */}
      {song.story && (
        <section className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 sm:p-8">
          <h2 className="si-h3 text-[#FEB400]">Behind the song</h2>
          <p className="si-lead mt-3 max-w-[65ch] text-white">{song.story}</p>
        </section>
      )}

      {/* Lyrics */}
      <section className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-5 sm:p-10">
        <h2 className="si-h2 text-white">Lyrics</h2>
        <pre className="mt-4 max-w-[65ch] whitespace-pre-wrap break-words font-sans text-[1rem] leading-8 text-white/95 sm:mt-5 sm:text-[1.125rem] sm:leading-9">
          {song.lyrics || "Lyrics coming soon."}
        </pre>
      </section>

      {otherSongs.length > 0 && (
        <section className="space-y-4">
          <h2 className="si-h2 text-white">
            More from <span className="si-key">{band.name}</span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {otherSongs.map((other) => {
              const otherWithBand: SongWithBand = { ...other, band: song.band };
              return (
                <div
                  key={other.id}
                  className="si-card si-card--interactive flex-row items-center gap-3.5 p-4"
                >
                  <SongPlayButton song={otherWithBand} size="sm" />
                  <Link
                    href={`/songs/${other.slug}`}
                    className="min-w-0 flex-1"
                  >
                    <div className="truncate text-[1.0625rem] font-semibold text-white transition-colors duration-[140ms] hover:text-[#FEB400]">
                      {other.title}
                    </div>
                    <div className="si-meta">
                      {other.duration_label} &middot; {other.musical_key}
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
