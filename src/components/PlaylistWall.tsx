"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Disc3,
  ExternalLink,
  Flame,
  Mic2,
  Plus,
  Send,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { PlaylistSubmission } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/client";
import {
  addNumberToLocalStore,
  parseStoredNumberSet,
  readLocalStoreValue,
  removeNumberFromLocalStore,
  subscribeLocalStore,
  writeLocalStoreValue,
} from "@/lib/utils";
import { rockSynth } from "@/lib/audio/rockSynth";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  initialItems: PlaylistSubmission[];
};

export function PlaylistWall({ initialItems }: Props) {
  const { studentSession, openLoginModal } = useStageExperience();
  const [items, setItems] = useState<PlaylistSubmission[]>(initialItems);
  const [showForm, setShowForm] = useState(false);

  const [songTitle, setSongTitle] = useState("");
  const [artistName, setArtistName] = useState("");
  const [songLink, setSongLink] = useState("");
  const [shoutout, setShoutout] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
    needsJoin?: boolean;
  } | null>(null);

  const sessionKeySuffix = studentSession
    ? String(
        studentSession.registrationId ??
          `${studentSession.rollNumber}_${studentSession.contact}`
      )
    : null;

  const upvoteStoreKey = sessionKeySuffix
    ? `rn2027_pl_upvotes_${sessionKeySuffix}`
    : null;

  const submittedStoreKey = sessionKeySuffix
    ? `rn2027_pl_submitted_${sessionKeySuffix}`
    : null;

  const rawStoredUpvotes = useSyncExternalStore(
    subscribeLocalStore,
    () => readLocalStoreValue(upvoteStoreKey),
    () => ""
  );

  const storedSubmittedTitle = useSyncExternalStore(
    subscribeLocalStore,
    () => readLocalStoreValue(submittedStoreKey),
    () => ""
  );

  const upvotedIds = useMemo(
    () => parseStoredNumberSet(rawStoredUpvotes),
    [rawStoredUpvotes]
  );

  // Detect upfront if this registered attendee has already added their 1 song
  const existingUserItem = useMemo(() => {
    if (!studentSession?.registrationId) return null;
    return (
      items.find((i) => i.registration_id === studentSession.registrationId) ??
      null
    );
  }, [items, studentSession]);

  const alreadySubmittedSongTitle =
    existingUserItem?.song_title || storedSubmittedTitle || null;
  const hasAlreadySubmitted = Boolean(alreadySubmittedSongTitle);

  async function refreshPlaylist() {
    const supabase = createClient();
    const { data } = await supabase
      .from("playlist_submissions")
      .select("*")
      .eq("is_approved", true)
      .order("upvotes", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50);
    if (data) setItems(data);
  }

  async function handleAddSong(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!studentSession) {
      openLoginModal(
        "Count yourself in on the guest list to add your 1 song to the Rock Night playlist — or confirm your roll & contact if you already registered.",
        "prompt"
      );
      return;
    }

    if (!songTitle.trim() || !artistName.trim()) {
      setFeedback({
        type: "err",
        text: "Enter both the song title and artist name.",
      });
      return;
    }
    if (songLink.trim() && !/^https?:\/\/.+/i.test(songLink.trim())) {
      setFeedback({
        type: "err",
        text: "Add https:// at the start of the Spotify or YouTube link.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      // DB BEFORE INSERT trigger resolves registration_id, name, batch, and submitter_key
      // from (submitter_roll_lookup, submitter_contact_lookup) and wipes both lookup fields.
      const { error } = await supabase.from("playlist_submissions").insert({
        submitter_roll_lookup: studentSession.rollNumber,
        submitter_contact_lookup: studentSession.contact,
        song_title: songTitle.trim(),
        artist_name: artistName.trim(),
        song_link: songLink.trim() || null,
        shoutout: shoutout.trim() || null,
      });

      if (error) {
        if (error.code === "23505") {
          if (submittedStoreKey) {
            writeLocalStoreValue(submittedStoreKey, "1");
          }
          setShowForm(false);
          setFeedback({
            type: "err",
            text: "You already added your 1 song to the Rock Night playlist.",
          });
        } else if (error.message?.includes("NOT_REGISTERED")) {
          setFeedback({
            type: "err",
            text: "Could not verify your registration on the guest list. Please check in on the Register page.",
            needsJoin: true,
          });
        } else {
          setFeedback({
            type: "err",
            text: "Could not add right now. Check your entries and try again.",
          });
        }
        setSubmitting(false);
        return;
      }

      if (submittedStoreKey) {
        writeLocalStoreValue(submittedStoreKey, songTitle.trim());
      }

      rockSynth.strumChord(57, 22);
      setFeedback({
        type: "ok",
        text: `"${songTitle.trim()}" is now on the Rock Night playlist.`,
      });
      setSongTitle("");
      setArtistName("");
      setSongLink("");
      setShoutout("");
      setShowForm(false);
      await refreshPlaylist();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpvote(submissionId: number) {
    if (upvotedIds.has(submissionId)) return;

    if (!studentSession || !upvoteStoreKey) {
      openLoginModal(
        "Count yourself in on the guest list to upvote playlist tracks — or confirm your roll & contact if you already registered.",
        "prompt"
      );
      return;
    }

    setFeedback(null);
    addNumberToLocalStore(upvoteStoreKey, submissionId);
    setItems((prev) =>
      prev.map((item) =>
        item.id === submissionId ? { ...item, upvotes: item.upvotes + 1 } : item
      )
    );

    const supabase = createClient();
    const { error } = await supabase.from("playlist_upvotes").insert({
      submission_id: submissionId,
      voter_roll_lookup: studentSession.rollNumber,
      voter_contact_lookup: studentSession.contact,
    });

    if (error) {
      if (error.code === "23505") {
        // Already upvoted on another device — sync count while keeping voted state stored locally
        await refreshPlaylist();
        setFeedback({
          type: "ok",
          text: "You already upvoted this track.",
        });
        return;
      }

      removeNumberFromLocalStore(upvoteStoreKey, submissionId);
      await refreshPlaylist();
      setFeedback({
        type: "err",
        text: error.message?.includes("NOT_REGISTERED")
          ? "Please register on the Register page first to upvote."
          : "Could not save your upvote right now. Try again.",
        needsJoin: error.message?.includes("NOT_REGISTERED"),
      });
    }
  }

  return (
    <div className="si-container max-w-5xl space-y-6 py-6 pb-12 sm:space-y-8 sm:py-14 sm:pb-20">
      {/* Header */}
      <header className="flex flex-col items-start justify-between gap-5 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 sm:flex-row sm:items-end sm:gap-6 sm:p-8">
        <div className="space-y-3">
          <span className="si-label inline-flex items-center gap-2 text-[#FEB400]">
            <Disc3 className="h-4 w-4" />
            <span>Shared Keepsake Soundtrack &middot; 1 Song Per Person</span>
          </span>
          <h1 className="si-h1 text-white">
            Rock Night <span className="si-key">playlist</span>
          </h1>
          <p className="si-lead max-w-[56ch] text-[#D9C08A]">
            A collaborative playlist we&apos;re putting together in memory of
            Rock Night — drop your one favorite track so everyone leaves a piece
            of the night to look back on.
          </p>
          <Link
            href="/requests"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-[0.875rem] font-semibold text-[#D9C08A] transition-colors duration-[140ms] hover:text-[#FEB400]"
          >
            <Mic2 className="h-4 w-4 shrink-0 text-[#FEB400]" />
            <span>
              Want someone to sing a song live on stage?{" "}
              <span className="underline decoration-[#FEB400]/70 underline-offset-4">
                Go to Live Requests
              </span>
            </span>
          </Link>
        </div>

        {hasAlreadySubmitted ? (
          <div className="si-success-box inline-flex w-full shrink-0 items-center justify-center gap-2 sm:w-auto">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#7ED99A]" />
            <span className="font-semibold">
              {alreadySubmittedSongTitle && alreadySubmittedSongTitle !== "1"
                ? `Added: ${alreadySubmittedSongTitle}`
                : "Your 1 song is added"}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowForm((s) => !s);
            }}
            className={`w-full shrink-0 sm:w-auto ${
              showForm ? "si-btn si-btn--line" : "si-btn"
            }`}
          >
            {showForm ? (
              <X className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{showForm ? "Close" : "Add My Song"}</span>
          </button>
        )}
      </header>

      {feedback && (
        <div
          role="alert"
          className={
            feedback.type === "ok"
              ? "si-success-box flex flex-wrap items-center justify-between gap-3"
              : "si-error-box flex flex-wrap items-center justify-between gap-3"
          }
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === "ok" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#7ED99A]" />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            )}
            <span>
              {feedback.type === "ok" ? (
                <>
                  <strong className="font-bold text-[#7ED99A]">Done.</strong>{" "}
                  {feedback.text}
                </>
              ) : (
                <>Error: {feedback.text}</>
              )}
            </span>
          </div>

          {feedback.needsJoin && (
            <Link
              href="/roll-call"
              className="si-link inline-flex min-h-[44px] items-center font-semibold"
            >
              Count me in first
            </Link>
          )}
        </div>
      )}

      {/* Upfront Registration Gate (prevents wasted typing) OR Submission Form */}
      {showForm &&
        !hasAlreadySubmitted &&
        (!studentSession ? (
          <div className="space-y-4 rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-5 [box-shadow:var(--si-glow)] sm:p-8">
            <span className="si-label inline-flex items-center gap-2 text-[#FEB400]">
              <Users className="h-4 w-4" />
              <span>Guest List Required</span>
            </span>
            <h2 className="si-h2 text-white">
              Count yourself <span className="si-key">in first</span>
            </h2>
            <p className="si-body max-w-[54ch] text-[#D9C08A]">
              Only registered IBA attendees can add their 1 song to the memory
              playlist (and upvote). Takes 15 seconds — no password needed.
            </p>
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <Link href="/roll-call" className="si-btn w-full sm:w-auto">
                <span>Count Me In</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() =>
                  openLoginModal(
                    "Enter the class roll number and phone or email you used when registering.",
                    "confirm"
                  )
                }
                className="si-btn si-btn--line w-full sm:w-auto"
              >
                <span>Already registered? Confirm roll &amp; contact</span>
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleAddSong}
            noValidate
            className="space-y-5 rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-4 [box-shadow:var(--si-glow)] sm:space-y-6 sm:p-8"
          >
            <div className="space-y-2">
              <h2 className="si-h2 text-white">
                Your 1 song for the{" "}
                <span className="si-key">Rock Night playlist</span>
              </h2>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-4 py-3 text-[0.9375rem]">
                <span className="inline-flex items-center gap-2 text-[#D9C08A]">
                  <UserCheck className="h-4 w-4 shrink-0 text-[#7ED99A]" />
                  <span>
                    Adding as{" "}
                    <strong className="font-semibold text-white">
                      {studentSession.fullName}
                    </strong>{" "}
                    ({studentSession.batchNumber}, Roll{" "}
                    {studentSession.rollNumber})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => openLoginModal()}
                  className="si-link inline-flex min-h-[44px] items-center text-[0.875rem] font-semibold"
                >
                  Not you? Change person
                </button>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="si-field">
                <label htmlFor="pl-song-title">Song title</label>
                <input
                  id="pl-song-title"
                  type="text"
                  required
                  placeholder="Oniket Prantor"
                  value={songTitle}
                  onChange={(e) => setSongTitle(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="pl-artist">Artist or band</label>
                <input
                  id="pl-artist"
                  type="text"
                  required
                  placeholder="Artcell"
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field sm:col-span-2">
                <label htmlFor="pl-link">
                  Spotify or YouTube link (optional)
                </label>
                <input
                  id="pl-link"
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="https://open.spotify.com/track/..."
                  value={songLink}
                  onChange={(e) => setSongLink(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field sm:col-span-2">
                <label htmlFor="pl-shoutout">
                  Note or memory to leave with your song (optional)
                </label>
                <input
                  id="pl-shoutout"
                  type="text"
                  maxLength={180}
                  placeholder="The song that'll always remind me of IBA"
                  value={shoutout}
                  onChange={(e) => setShoutout(e.target.value)}
                  className="si-input"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="si-btn w-full sm:w-auto sm:min-w-[180px]"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? "Adding" : "Add to Playlist"}</span>
              </button>
            </div>
          </form>
        ))}

      {/* Track Cards Grid */}
      <div className="grid gap-5 md:grid-cols-2">
        {items.length === 0 ? (
          <div className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-10 text-center md:col-span-2">
            <h2 className="si-h3 text-white">Start the playlist</h2>
            <p className="si-body mt-2 text-[#D9C08A]">
              Add the first song to kick off our Rock Night memory playlist.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const voted = upvotedIds.has(item.id);
            return (
              <article
                key={item.id}
                className="si-card si-card--interactive justify-between p-5 sm:p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 break-words text-[1.25rem] font-semibold leading-snug text-white">
                        {item.song_title}
                      </h3>
                      <p className="mt-0.5 break-words text-[1rem] font-semibold text-[#FEB400]">
                        {item.artist_name}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUpvote(item.id)}
                      disabled={voted}
                      aria-pressed={voted}
                      aria-label={
                        voted
                          ? `Upvoted ${item.song_title} (${item.upvotes} votes)`
                          : `Upvote ${item.song_title} (${item.upvotes} votes)`
                      }
                      className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[4px] border-2 px-3 transition-colors duration-[140ms] ${
                        voted
                          ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                          : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                      }`}
                    >
                      <Flame className="h-4 w-4" />
                      <span className="si-num text-base">{item.upvotes}</span>
                    </button>
                  </div>

                  {item.shoutout && (
                    <p className="si-small mt-3 break-words italic text-white/90">
                      &ldquo;{item.shoutout}&rdquo;
                    </p>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[var(--si-line)] pt-3.5 text-[0.875rem] text-[#D9C08A]">
                  <span className="min-w-0 break-words">
                    <strong className="font-semibold text-white">
                      {item.submitter_name}
                    </strong>{" "}
                    &middot;{" "}
                    <span className="font-semibold text-[#FEB400]">
                      {item.batch_number}
                    </span>
                  </span>

                  {item.song_link && (
                    <a
                      href={item.song_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="si-link inline-flex min-h-[44px] items-center gap-1 font-semibold"
                    >
                      <span>Listen</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
