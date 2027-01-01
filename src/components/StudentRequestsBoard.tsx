"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronUp,
  Disc3,
  Info,
  Mic2,
  Plus,
  Send,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { StudentSongRequest } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/client";
import {
  addNumberToLocalStore,
  parseStoredNumberSet,
  readLocalStoreValue,
  removeNumberFromLocalStore,
  subscribeLocalStore,
} from "@/lib/utils";
import { rockSynth } from "@/lib/audio/rockSynth";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  initialRequests: StudentSongRequest[];
};

export function StudentRequestsBoard({ initialRequests }: Props) {
  const { studentSession, openLoginModal } = useStageExperience();
  const [requests, setRequests] =
    useState<StudentSongRequest[]>(initialRequests);
  const [showForm, setShowForm] = useState(false);

  const [songTitle, setSongTitle] = useState("");
  const [originalArtist, setOriginalArtist] = useState("");
  const [performerSuggestion, setPerformerSuggestion] = useState("");
  const [vibeNote, setVibeNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
    needsJoin?: boolean;
  } | null>(null);

  // Persist upvoted IDs per registered attendee across page reloads
  const upvoteStoreKey = studentSession
    ? `rn2027_req_upvotes_${studentSession.registrationId ?? `${studentSession.rollNumber}_${studentSession.contact}`}`
    : null;

  const rawStoredUpvotes = useSyncExternalStore(
    subscribeLocalStore,
    () => readLocalStoreValue(upvoteStoreKey),
    () => ""
  );

  const upvotedIds = useMemo(
    () => parseStoredNumberSet(rawStoredUpvotes),
    [rawStoredUpvotes]
  );

  async function refreshRequests() {
    const supabase = createClient();
    const { data } = await supabase
      .from("student_song_requests")
      .select("*")
      .eq("is_approved", true)
      .order("upvotes", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(60);
    if (data) setRequests(data);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!studentSession) {
      openLoginModal(
        "Count yourself in on the guest list to post a live stage song request — or confirm your roll & contact if you already registered.",
        "prompt"
      );
      return;
    }

    if (!songTitle.trim() || !originalArtist.trim()) {
      setFeedback({
        type: "err",
        text: "Enter both the song title and the original band or artist.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      // DB BEFORE INSERT trigger resolves registration_id, requested_by_name, and requested_by_batch
      // from (submitter_roll_lookup, submitter_contact_lookup) and clears both transient columns.
      const { error } = await supabase.from("student_song_requests").insert({
        submitter_roll_lookup: studentSession.rollNumber,
        submitter_contact_lookup: studentSession.contact,
        song_title: songTitle.trim(),
        original_artist: originalArtist.trim(),
        performer_suggestion: performerSuggestion.trim() || null,
        vibe_note: vibeNote.trim() || null,
      });

      if (error) {
        if (error.message?.includes("NOT_REGISTERED")) {
          setFeedback({
            type: "err",
            text: "Could not verify your registration on the guest list. Please check in on the Register page.",
            needsJoin: true,
          });
        } else {
          setFeedback({
            type: "err",
            text: "Could not submit right now. Check your entries and try again.",
          });
        }
        setSubmitting(false);
        return;
      }

      rockSynth.strumChord(55, 22);
      setFeedback({
        type: "ok",
        text: `Requested "${songTitle.trim()}" for the IBA Student Stage.`,
      });
      setSongTitle("");
      setOriginalArtist("");
      setPerformerSuggestion("");
      setVibeNote("");
      setShowForm(false);
      await refreshRequests();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpvote(requestId: number) {
    if (upvotedIds.has(requestId)) return;

    if (!studentSession || !upvoteStoreKey) {
      openLoginModal(
        "Count yourself in on the guest list to upvote live stage requests — or confirm your roll & contact if you already registered.",
        "prompt"
      );
      return;
    }

    setFeedback(null);
    addNumberToLocalStore(upvoteStoreKey, requestId);
    setRequests((prev) =>
      [...prev]
        .map((r) =>
          r.id === requestId ? { ...r, upvotes: r.upvotes + 1 } : r
        )
        .sort((a, b) => b.upvotes - a.upvotes)
    );

    const supabase = createClient();
    const { error } = await supabase
      .from("student_song_request_upvotes")
      .insert({
        request_id: requestId,
        voter_roll_lookup: studentSession.rollNumber,
        voter_contact_lookup: studentSession.contact,
      });

    if (error) {
      if (error.code === "23505") {
        // Already upvoted on another device — sync count while keeping voted state stored locally
        await refreshRequests();
        setFeedback({
          type: "ok",
          text: "You already upvoted this request.",
        });
        return;
      }

      removeNumberFromLocalStore(upvoteStoreKey, requestId);
      await refreshRequests();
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
    <div className="si-container space-y-5 py-6 pb-12 sm:space-y-6 sm:py-14 sm:pb-20">
      {/* Page Header */}
      <header className="flex flex-col items-start justify-between gap-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 sm:flex-row sm:items-end sm:gap-5 sm:p-7">
        <div className="space-y-2.5">
          <span className="si-label inline-flex items-center gap-2 text-[#FEB400]">
            <Mic2 className="h-4 w-4" />
            <span>Performed Live on Stage &middot; IBA Student Stage</span>
          </span>
          <h1 className="si-h1 text-white">
            Want someone to sing <span className="si-key">your pick?</span>
          </h1>
          <p className="si-lead max-w-[58ch] text-[#D9C08A]">
            Request a song you want IBA students to perform live on stage,
            upvote someone else&apos;s, or drop a fun bounty.
          </p>
          <div className="flex flex-col gap-2 pt-0.5 sm:flex-row sm:flex-wrap sm:items-center">
            <p className="inline-flex items-start gap-2 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-3 py-2 text-[0.875rem] leading-snug text-[#D9C08A]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FEB400]" />
              <span>
                Heads up: this is a live performance request and does not
                guarantee someone will sing it on stage.
              </span>
            </p>
            <Link
              href="/playlist"
              className="inline-flex min-h-[40px] items-center gap-1.5 text-[0.875rem] font-semibold text-[#D9C08A] transition-colors duration-[140ms] hover:text-[#FEB400]"
            >
              <Disc3 className="h-4 w-4 shrink-0 text-[#FEB400]" />
              <span>
                Looking for the shared memory playlist instead?{" "}
                <span className="underline decoration-[#FEB400]/70 underline-offset-4">
                  Open Playlist
                </span>
              </span>
            </Link>
          </div>
        </div>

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
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{showForm ? "Close" : "Request a Song"}</span>
        </button>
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

      {/* Upfront Registration Gate (prevents wasted typing) OR Request Form */}
      {showForm &&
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
              Only registered IBA attendees can post live song requests so we
              can attach your name and batch automatically. Takes 15 seconds —
              no password needed.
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
            onSubmit={handleSubmit}
            noValidate
            className="space-y-5 rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-4 [box-shadow:var(--si-glow)] sm:space-y-6 sm:p-8"
          >
            <div className="space-y-2">
              <h2 className="si-h2 text-white">
                What should <span className="si-key">IBA perform live?</span>
              </h2>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-4 py-3 text-[0.9375rem]">
                <span className="inline-flex items-center gap-2 text-[#D9C08A]">
                  <UserCheck className="h-4 w-4 shrink-0 text-[#7ED99A]" />
                  <span>
                    Requesting as{" "}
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
                <label htmlFor="req-song-title">Song title</label>
                <input
                  id="req-song-title"
                  type="text"
                  required
                  placeholder="Dhushor Shomoy"
                  value={songTitle}
                  onChange={(e) => setSongTitle(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="req-artist">Original band or artist</label>
                <input
                  id="req-artist"
                  type="text"
                  required
                  placeholder="Artcell"
                  value={originalArtist}
                  onChange={(e) => setOriginalArtist(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="req-performer">
                  Nominate an IBA singer or batch (optional)
                </label>
                <input
                  id="req-performer"
                  type="text"
                  placeholder="e.g. BBA 32 acoustic crew"
                  value={performerSuggestion}
                  onChange={(e) => setPerformerSuggestion(e.target.value)}
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="req-note">
                  Short note or bounty (optional)
                </label>
                <input
                  id="req-note"
                  type="text"
                  maxLength={160}
                  placeholder="Why the stage needs this — or drop a fun bounty"
                  value={vibeNote}
                  onChange={(e) => setVibeNote(e.target.value)}
                  className="si-input"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse items-start justify-between gap-3 pt-2 sm:flex-row sm:items-center">
              <p className="si-small text-[0.8125rem]">
                Just a song request &mdash; posting does not guarantee someone
                will sing it.
              </p>
              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="si-btn w-full shrink-0 sm:w-auto sm:min-w-[180px]"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? "Posting" : "Post Request"}</span>
              </button>
            </div>
          </form>
        ))}

      {/* Student Stage Song Requests List — compact single-row layout */}
      <div className="space-y-2.5">
        {requests.length === 0 ? (
          <div className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-10 text-center">
            <h2 className="si-h3 text-white">No requests yet</h2>
            <p className="si-body mt-2 text-[#D9C08A]">
              Be the first to put a track on the IBA student stage shortlist.
            </p>
          </div>
        ) : (
          requests.map((req) => {
            const voted = upvotedIds.has(req.id);

            return (
              <article
                key={req.id}
                className="flex flex-col gap-3 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] px-4 py-3.5 transition-[border-color,box-shadow] duration-[240ms] [transition-timing-function:cubic-bezier(.2,.7,.2,1)] hover:border-[#FEB400] hover:[box-shadow:var(--si-glow)] sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:px-5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="break-words text-[1.0625rem] font-semibold leading-snug text-white">
                      {req.song_title}
                    </h3>
                    <span className="text-[#D9C08A]" aria-hidden="true">
                      &mdash;
                    </span>
                    <span className="break-words text-[0.9375rem] font-semibold text-[#FEB400]">
                      {req.original_artist}
                    </span>
                  </div>

                  <p className="break-words text-[0.875rem] leading-snug text-[#D9C08A]">
                    Requested by{" "}
                    <strong className="font-semibold text-white">
                      {req.requested_by_name}
                    </strong>{" "}
                    ({req.requested_by_batch})
                    {req.vibe_note && (
                      <>
                        {" "}
                        &middot;{" "}
                        <span className="italic text-white/85">
                          &ldquo;{req.vibe_note}&rdquo;
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 sm:flex-nowrap sm:justify-end sm:gap-3">
                  {req.performer_suggestion && (
                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-2.5 py-1 text-[0.8125rem] font-semibold text-white">
                      <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#FEB400]" />
                      <span className="truncate">
                        {req.performer_suggestion}
                      </span>
                    </span>
                  )}

                  {/* Compact Single-Row High-Contrast Upvote Button */}
                  <button
                    type="button"
                    onClick={() => handleUpvote(req.id)}
                    disabled={voted}
                    aria-pressed={voted}
                    aria-label={
                      voted
                        ? `Upvoted ${req.song_title} (${req.upvotes} votes)`
                        : `Upvote ${req.song_title} (${req.upvotes} votes)`
                    }
                    className={`ml-auto inline-flex min-h-[44px] min-w-[70px] shrink-0 items-center justify-center gap-1.5 rounded-[4px] border-2 px-3 transition-colors duration-[140ms] sm:ml-0 ${
                      voted
                        ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                        : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                    }`}
                  >
                    <ChevronUp className="h-4 w-4 stroke-[2.5]" />
                    <span className="si-num text-base leading-none">
                      {req.upvotes}
                    </span>
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
