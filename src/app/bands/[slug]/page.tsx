import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  MapPin,
  Music2,
  Radio,
} from "lucide-react";
import { getBandBySlug, getSiteBootstrapData } from "@/lib/data";
import type {
  BandMember,
  BandSocialLinks,
  SongWithBand,
} from "@/lib/supabase/database.types";
import { getBandFallbackImage } from "@/lib/utils";
import { SongPlayButton } from "@/components/SongPlayButton";
import { StagePageSync } from "@/components/StagePageSync";

export const dynamic = "force-dynamic";

export default async function BandDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [band, bootstrap] = await Promise.all([
    getBandBySlug(slug),
    getSiteBootstrapData(),
  ]);

  if (!band) notFound();

  const cover = band.image_url || getBandFallbackImage(band.slug);
  const members = Array.isArray(band.members)
    ? (band.members as unknown as BandMember[])
    : [];
  const socials = (band.social_links ?? {}) as BandSocialLinks;
  const defaultSongId = bootstrap.settings?.default_song_id;

  const leadSong: SongWithBand | null = band.songs[0]
    ? {
        ...band.songs[0],
        band: {
          id: band.id,
          slug: band.slug,
          name: band.name,
          genre: band.genre,
          accent_color: band.accent_color,
          stage_slot: band.stage_slot,
          image_url: band.image_url,
        },
      }
    : null;

  return (
    <div className="si-container space-y-10 py-6 pb-12 sm:space-y-12 sm:py-14 sm:pb-20">
      <StagePageSync backdropUrl={cover} song={leadSong} />

      <div className="space-y-5">
        <div>
          <Link
            href="/bands"
            className="si-link inline-flex min-h-[44px] items-center gap-2 text-[0.9375rem] font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Bands</span>
          </Link>
        </div>

        {/* Band Hero Card */}
        <section className="si-card">
          <div className="grid lg:grid-cols-12">
            <div className="si-grain relative aspect-[4/3] w-full overflow-hidden bg-[#100D09] sm:aspect-[16/10] lg:col-span-5 lg:aspect-auto lg:h-full lg:min-h-[420px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={cover}
                alt={`${band.name} — ${band.genre}`}
                className="si-duotone h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-center space-y-4 p-4 sm:space-y-5 sm:p-10 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="si-label rounded-[4px] bg-[#FEB400] px-2.5 py-1 text-[#100D09]">
                  {band.genre}
                </span>
                <span className="si-label inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-2.5 py-1 text-white">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#FEB400]" />
                  <span>{band.stage_slot}</span>
                </span>
                <span className="si-label inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-2.5 py-1 text-[#D9C08A]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FEB400]" />
                  <span>{band.origin}</span>
                </span>
              </div>

              <h1 className="si-h1 text-white">{band.name}</h1>

              <p className="si-body max-w-[62ch] text-white/95">{band.bio}</p>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
                {leadSong && (
                  <SongPlayButton
                    size="lg"
                    label={`Play "${leadSong.title}"`}
                    song={leadSong}
                  />
                )}

                {Object.entries(socials)
                  .filter(
                    ([, url]) => typeof url === "string" && url.trim().length > 0
                  )
                  .map(([platform, url]) => (
                    <a
                      key={platform}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="si-btn si-btn--line w-full sm:w-auto"
                    >
                      <span>{platform}</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Band Members & Songs */}
      <div className="grid gap-10 lg:grid-cols-12">
        {/* Members */}
        <section className="space-y-4 lg:col-span-5">
          <h2 className="si-h2 text-white">
            Band <span className="si-key">members</span>
          </h2>
          {members.length === 0 ? (
            <div className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6">
              <p className="si-small">
                Band member roster will be posted soon.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {members.map((member, idx) => (
                <div
                  key={`${member.name}-${idx}`}
                  className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4"
                >
                  <div className="text-[1.0625rem] font-semibold text-white">
                    {member.name}
                  </div>
                  <div className="si-small font-semibold text-[#FEB400]">
                    {member.role}
                  </div>
                  {member.note && (
                    <p className="si-small mt-1">{member.note}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Songs */}
        <section className="space-y-4 lg:col-span-7">
          <h2 className="si-h2 text-white">
            Songs &amp; <span className="si-key">lyrics</span>
          </h2>
          {band.songs.length === 0 ? (
            <div className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6">
              <p className="si-small">
                Setlist tracks and lyrics are coming soon.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {band.songs.map((song) => {
                const songWithBand: SongWithBand = {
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
                const isDefault = defaultSongId === song.id;

                return (
                  <div
                    key={song.id}
                    className="si-card si-card--interactive flex-row flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                      <SongPlayButton song={songWithBand} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/songs/${song.slug}`}
                            className="truncate text-[1.125rem] font-semibold text-white transition-colors duration-[140ms] hover:text-[#FEB400]"
                          >
                            {song.title}
                          </Link>
                          {isDefault && (
                            <span className="si-label inline-flex items-center gap-1 rounded-[4px] bg-[#FEB400] px-2 py-0.5 text-[11px] text-[#100D09]">
                              <Radio className="h-3 w-3" />
                              <span>Default</span>
                            </span>
                          )}
                        </div>
                        <div className="si-meta">
                          {song.duration_label} &middot; {song.bpm} BPM &middot;{" "}
                          {song.musical_key}
                        </div>
                      </div>
                    </div>

                    <Link
                      href={`/songs/${song.slug}`}
                      className="si-btn si-btn--line !min-h-[44px] w-full !px-4 sm:w-auto"
                    >
                      <Music2 className="h-4 w-4" />
                      <span>Song Page</span>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
