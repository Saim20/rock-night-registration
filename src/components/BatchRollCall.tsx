"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Lock,
  Mic2,
  Music,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  AttendanceRollcall,
  RecentCheckin,
} from "@/lib/supabase/database.types";
import {
  IBA_SUGGESTED_BATCHES,
  extractBatchDigits,
  formatRelativeTime,
  isValidContact,
  isValidFacebookUrl,
  normalizeBatchNumber,
  normalizeContact,
  normalizeFacebookUrl,
  parseRollNumber,
} from "@/lib/utils";
import { rockSynth } from "@/lib/audio/rockSynth";
import { FacebookIcon } from "@/components/Icons";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  initialRollcall: AttendanceRollcall[];
  initialRecentCheckins: RecentCheckin[];
  facebookGroupName: string;
  facebookGroupUrl: string;
  initialUpdateMode?: boolean;
};

type FormMode = "auto" | "update" | "friend" | "confirmed";

type ConfirmedGuest = {
  firstName: string;
  batchNumber: string;
  rollNumber: number;
  isFriend: boolean;
};

export function BatchRollCall({
  initialRollcall,
  initialRecentCheckins,
  facebookGroupName,
  facebookGroupUrl,
  initialUpdateMode = false,
}: Props) {
  const { studentSession, loginWithCredentials, openLoginModal } =
    useStageExperience();

  const [rollcall, setRollcall] =
    useState<AttendanceRollcall[]>(initialRollcall);
  const [recentCheckins, setRecentCheckins] = useState<RecentCheckin[]>(
    initialRecentCheckins
  );

  const [formMode, setFormMode] = useState<FormMode>(
    initialUpdateMode ? "update" : "auto"
  );
  const [lastConfirmed, setLastConfirmed] = useState<ConfirmedGuest | null>(
    null
  );

  // Nullable drafts let `/roll-call?update=1` derive defaults from `studentSession`
  // once it hydrates without calling setState inside an effect.
  const [fullName, setFullName] = useState<string | null>(null);
  const [batchNumber, setBatchNumber] = useState<string | null>(null);
  const [rollNumber, setRollNumber] = useState<string | null>(null);
  const [contact, setContact] = useState<string | null>(null);
  const [facebookUrl, setFacebookUrl] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const displayedName =
    fullName ?? (formMode === "update" ? (studentSession?.fullName ?? "") : "");
  const displayedBatchDigits =
    batchNumber ??
    (formMode === "update"
      ? extractBatchDigits(studentSession?.batchNumber ?? "33")
      : "33");
  const displayedRoll =
    rollNumber ??
    (formMode === "update" && studentSession?.rollNumber
      ? String(studentSession.rollNumber)
      : "");
  const displayedContact =
    contact ?? (formMode === "update" ? (studentSession?.contact ?? "") : "");

  const totalGoing = rollcall.reduce((acc, r) => acc + r.attendee_count, 0);

  // Unranked: sort naturally by batch label (BBA 31, BBA 32, BBA 33...)
  const sortedBatches = [...rollcall].sort((a, b) =>
    a.batch_number.localeCompare(b.batch_number, undefined, { numeric: true })
  );

  const showingConfirmation =
    formMode === "confirmed" ||
    (formMode === "auto" && Boolean(studentSession));

  function openUpdateForm() {
    setErrorMsg(null);
    setFullName(studentSession?.fullName ?? "");
    setBatchNumber(extractBatchDigits(studentSession?.batchNumber ?? "33"));
    setRollNumber(
      studentSession?.rollNumber ? String(studentSession.rollNumber) : ""
    );
    setContact(studentSession?.contact ?? "");
    setFacebookUrl("");
    setFormMode("update");
  }

  function openFriendForm() {
    setErrorMsg(null);
    setFullName("");
    setBatchNumber("33");
    setRollNumber("");
    setContact("");
    setFacebookUrl("");
    setFormMode("friend");
  }

  async function refreshAttendanceStats() {
    const supabase = createClient();
    const [rollRes, checkinsRes] = await Promise.all([
      supabase
        .from("attendance_rollcall")
        .select("*")
        .order("batch_number", { ascending: true }),
      supabase
        .from("recent_checkins")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(12),
    ]);
    if (rollRes.data) setRollcall(rollRes.data);
    if (checkinsRes.data) setRecentCheckins(checkinsRes.data);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const cleanedName = displayedName.trim();
    const cleanedBatch = normalizeBatchNumber(displayedBatchDigits);
    const parsedRoll = parseRollNumber(displayedRoll);
    const cleanedContact = normalizeContact(displayedContact);
    const cleanedFb = normalizeFacebookUrl(facebookUrl);

    if (cleanedName.length < 2) {
      setErrorMsg(
        "Enter your full name (at least 2 characters) so we know who is coming."
      );
      return;
    }
    if (!cleanedBatch) {
      setErrorMsg(
        "Pick an IBA batch button or type a valid BBA batch number (e.g. 30, 31, 33)."
      );
      return;
    }
    if (!parsedRoll) {
      setErrorMsg("Enter your numeric roll number (e.g. 1, 15, 112).");
      return;
    }
    if (!isValidContact(cleanedContact)) {
      setErrorMsg(
        "Enter a valid mobile number (e.g. 017XXXXXXXX) or email address."
      );
      return;
    }
    if (!isValidFacebookUrl(cleanedFb)) {
      setErrorMsg(
        "Paste a valid Facebook profile link, such as https://facebook.com/yourname."
      );
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      // Anon insert only — DB trigger upserts by contact and rejects duplicate (batch, roll) owned by another contact
      const { error } = await supabase.from("registrations").insert({
        full_name: cleanedName,
        contact: cleanedContact,
        batch_number: cleanedBatch,
        roll_number: parsedRoll,
        facebook_url: cleanedFb,
      });

      if (error) {
        if (
          error.message?.includes("ROLL_TAKEN") ||
          error.code === "23505"
        ) {
          setErrorMsg(
            `${cleanedBatch} Roll ${parsedRoll} is already registered. If that is you, use the same phone or email you registered with to update your details.`
          );
        } else if (error.message?.includes("INVALID_BATCH")) {
          setErrorMsg(
            "Batch number must be a single positive number (e.g. 30, 31, 33)."
          );
        } else if (error.message?.includes("INVALID_ROLL")) {
          setErrorMsg("Roll number must be a positive number (e.g. 1, 15, 112).");
        } else {
          setErrorMsg(
            "Could not save right now. Check your details and Facebook profile link, then try again."
          );
        }
        setSubmitting(false);
        return;
      }

      await refreshAttendanceStats();

      // Keep student signed in across Live Requests, Playlist, and Upvotes
      // (preserve existing session when registering a friend)
      const registeringFriend = formMode === "friend" && Boolean(studentSession);
      if (!registeringFriend) {
        await loginWithCredentials(parsedRoll, cleanedContact);
      }

      rockSynth.strumChord(52, 24);
      setLastConfirmed({
        firstName: cleanedName.split(" ")[0],
        batchNumber: cleanedBatch,
        rollNumber: parsedRoll,
        isFriend: registeringFriend,
      });
      setFormMode("confirmed");
    } catch {
      setErrorMsg("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const confirmedFirstName =
    lastConfirmed?.firstName ??
    studentSession?.fullName.split(" ")[0] ??
    "Rockstar";
  const confirmedBatch =
    lastConfirmed?.batchNumber ?? studentSession?.batchNumber ?? "IBA";
  const confirmedRoll =
    lastConfirmed?.rollNumber ?? studentSession?.rollNumber ?? null;

  return (
    <div className="si-container space-y-8 py-10 pb-16 sm:py-14 sm:pb-20">
      {/* Crowd Summary Header */}
      <header className="flex flex-col items-start justify-between gap-6 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="space-y-2.5">
          <span className="si-label inline-flex items-center gap-2 text-[#FEB400]">
            <Users className="h-4 w-4" />
            <span>IBA Roll Call &amp; Check-In</span>
          </span>
          <h1 className="si-h1 text-white">
            Count yourself <span className="si-key">in</span>
          </h1>
          <p className="si-lead max-w-[54ch] text-[#D9C08A]">
            Lock your spot with your IBA batch and see who is coming to Rock
            Night 2027.
          </p>
        </div>

        <div className="w-full rounded-[4px] border border-[#FEB400] bg-[#100D09] px-7 py-5 text-center sm:w-auto sm:min-w-[210px]">
          <div className="si-num text-5xl leading-none text-[#FEB400] sm:text-6xl">
            {totalGoing}
          </div>
          <div className="si-label mt-2 text-white">Going Together</div>
          {sortedBatches.length > 0 && (
            <div className="si-small mt-1 text-[0.8125rem]">
              Across {sortedBatches.length}{" "}
              {sortedBatches.length === 1 ? "batch" : "batches"}
            </div>
          )}
        </div>
      </header>

      {/* Main Two-Column Section: Registration Form (Left) + Live Attendance Stats (Right) */}
      <div className="grid items-start gap-8 lg:grid-cols-12">
        {/* LEFT COLUMN: REGISTRATION FORM OR CONFIRMED PASS */}
        <section className="lg:col-span-7">
          {showingConfirmation ? (
            <div className="space-y-6 rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-6 [box-shadow:var(--si-glow)] sm:p-8">
              <div className="si-success-box flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#7ED99A]" />
                <span>
                  <strong className="font-bold text-[#7ED99A]">
                    {lastConfirmed?.isFriend
                      ? "Friend added."
                      : "You are in."}
                  </strong>{" "}
                  {confirmedBatch}
                  {confirmedRoll ? ` (Roll ${confirmedRoll})` : ""} is
                  officially on the Rock Night guest list.
                </span>
              </div>

              <div className="space-y-2.5">
                <h2 className="si-h1 text-white">
                  See you there,{" "}
                  <span className="si-key">{confirmedFirstName}!</span>
                </h2>
                <p className="si-lead max-w-[50ch] text-[#D9C08A]">
                  Tap below to join {facebookGroupName} for gates, passes, and
                  set times.
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                <a
                  href={facebookGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="si-btn min-h-[52px] w-full sm:w-auto"
                >
                  <FacebookIcon className="h-5 w-5" />
                  <span>Join Facebook Group</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>

              {/* Next Portals */}
              <div className="grid gap-3 border-t border-[var(--si-line)] pt-6 sm:grid-cols-3">
                <Link
                  href="/bands"
                  className="si-card si-card--interactive flex-row items-center justify-between p-4"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-white">
                    <Mic2 className="h-4 w-4 text-[#FEB400]" />
                    <span>Band Lineup</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#FEB400]" />
                </Link>
                <Link
                  href="/requests"
                  className="si-card si-card--interactive flex-row items-center justify-between p-4"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-white">
                    <Sparkles className="h-4 w-4 text-[#FEB400]" />
                    <span>Live Requests</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#FEB400]" />
                </Link>
                <Link
                  href="/playlist"
                  className="si-card si-card--interactive flex-row items-center justify-between p-4"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-white">
                    <Music className="h-4 w-4 text-[#FEB400]" />
                    <span>IBA Playlist</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#FEB400]" />
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-[var(--si-line)] pt-4">
                {studentSession && (
                  <button
                    type="button"
                    onClick={openUpdateForm}
                    className="si-link inline-flex min-h-[44px] items-center text-[0.9375rem] font-semibold"
                  >
                    Update my registration
                  </button>
                )}
                <button
                  type="button"
                  onClick={openFriendForm}
                  className="si-link inline-flex min-h-[44px] items-center gap-1.5 text-[0.9375rem] font-semibold"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Register a friend</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="space-y-6 rounded-[4px] border border-[#FEB400]/60 bg-[#1C160E] p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="si-h2 text-white">
                    {formMode === "update" ? (
                      <>
                        Update your <span className="si-key">details</span>
                      </>
                    ) : formMode === "friend" ? (
                      <>
                        Register a <span className="si-key">friend</span>
                      </>
                    ) : (
                      <>
                        Reserve your <span className="si-key">spot</span>
                      </>
                    )}
                  </h2>
                  <p className="si-small">
                    No account or password needed. Takes 15 seconds.
                  </p>
                </div>

                {!studentSession ? (
                  <button
                    type="button"
                    onClick={() =>
                      openLoginModal(
                        "Already registered? Enter your roll number and phone or email to sign back in."
                      )
                    }
                    className="si-link inline-flex min-h-[44px] items-center text-[0.875rem] font-semibold"
                  >
                    Already registered? Sign in
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setFormMode("auto");
                    }}
                    className="si-link inline-flex min-h-[44px] items-center text-[0.875rem] font-semibold"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div className="space-y-5">
                {/* 1. Name */}
                <div className="si-field">
                  <label htmlFor="rc-full-name">Name</label>
                  <input
                    id="rc-full-name"
                    type="text"
                    required
                    placeholder="Anika Rahman"
                    value={displayedName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="si-input"
                  />
                  <span className="si-help">
                    Only your first name appears in places.
                  </span>
                </div>

                {/* 2. IBA Batch */}
                <div className="space-y-3">
                  <div className="si-field">
                    <label htmlFor="rc-batch-number">IBA batch</label>
                    <div className="space-y-2.5">
                      {/* BBA 31: distinct full-width pill shape */}
                      {(() => {
                        const batch31 = IBA_SUGGESTED_BATCHES[0];
                        const active =
                          normalizeBatchNumber(displayedBatchDigits) ===
                          batch31;
                        return (
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setBatchNumber(extractBatchDigits(batch31))
                            }
                            className={`si-label inline-flex min-h-[48px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border-2 px-5 text-[0.875rem] transition-colors duration-[140ms] ${
                              active
                                ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                                : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                            }`}
                          >
                            {active && (
                              <Check className="h-4 w-4 shrink-0" />
                            )}
                            <span>{batch31}</span>
                          </button>
                        );
                      })()}

                      {/* BBA 32–35: uniform 4-up grid (2x2 mobile, 4x1 desktop) */}
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {IBA_SUGGESTED_BATCHES.slice(1).map((batch) => {
                          const active =
                            normalizeBatchNumber(displayedBatchDigits) ===
                            batch;
                          return (
                            <button
                              key={batch}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                setBatchNumber(extractBatchDigits(batch))
                              }
                              className={`si-label inline-flex min-h-[48px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border-2 px-3 text-[0.8125rem] transition-colors duration-[140ms] ${
                                active
                                  ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                                  : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                              }`}
                            >
                              {active && (
                                <Check className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span>{batch}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="si-field">
                    <div className="flex items-stretch">
                      <span
                        aria-hidden="true"
                        className="si-label inline-flex min-h-[48px] shrink-0 items-center rounded-l-[4px] border border-r-0 border-[var(--si-line-strong)] bg-[#100D09] px-4 text-[#FEB400]"
                      >
                        BBA
                      </span>
                      <input
                        id="rc-batch-number"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={3}
                        required
                        aria-label="BBA batch number"
                        placeholder="Or type another batch number (e.g. 30, 36)"
                        value={displayedBatchDigits}
                        onChange={(e) =>
                          setBatchNumber(
                            e.target.value.replace(/\D/g, "").slice(0, 3)
                          )
                        }
                        className="si-input !rounded-l-none"
                      />
                    </div>
                    <span className="si-help">
                      Single BBA batch number only (e.g. 30, 31, 33).
                    </span>
                  </div>
                </div>

                {/* 3. Roll Number */}
                <div className="si-field">
                  <label htmlFor="rc-roll-number">Roll number</label>
                  <input
                    id="rc-roll-number"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={5}
                    required
                    placeholder="e.g. 15 or 112"
                    value={displayedRoll}
                    onChange={(e) =>
                      setRollNumber(
                        e.target.value.replace(/\D/g, "").slice(0, 5)
                      )
                    }
                    className="si-input"
                  />
                  <span className="si-help">
                    Numeric roll number only (e.g. 1, 15, 112). One registration
                    per batch and roll.
                  </span>
                </div>

                {/* 4. Contact */}
                <div className="si-field">
                  <label htmlFor="rc-contact">Mobile number or email</label>
                  <input
                    id="rc-contact"
                    type="text"
                    required
                    placeholder="017XXXXXXXX or anika@mail.com"
                    value={displayedContact}
                    onChange={(e) => setContact(e.target.value)}
                    className="si-input"
                  />
                  <span className="si-help">
                    Kept strictly private. Used with your roll number to sign in
                    for requests, playlist picks, and upvotes.
                  </span>
                </div>

                {/* 5. Facebook URL */}
                <div className="si-field">
                  <label htmlFor="rc-facebook">Facebook profile URL</label>
                  <input
                    id="rc-facebook"
                    type="text"
                    required
                    placeholder="https://facebook.com/your.profile"
                    value={facebookUrl}
                    onChange={(e) => setFacebookUrl(e.target.value)}
                    className="si-input"
                  />
                  <span className="si-help">
                    Paste your full link or username so organizers can approve
                    you into{" "}
                    <strong className="font-semibold text-white">
                      {facebookGroupName}
                    </strong>
                    .
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="si-error-box flex items-start gap-2.5"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Error: {errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="si-btn min-h-[54px] w-full text-[1.0625rem] [box-shadow:var(--si-glow)]"
              >
                <span>
                  {submitting
                    ? "Locking In"
                    : formMode === "update"
                      ? "Save Changes"
                      : "Count Me In"}
                </span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </form>
          )}
        </section>

        {/* RIGHT COLUMN: LIVE ATTENDANCE STATS & RECENT CHECK-INS */}
        <aside className="space-y-6 lg:col-span-5">
          {/* IBA Batches Turnout */}
          <section className="space-y-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="si-h3 text-white">
                IBA <span className="si-key">batches</span>
              </h2>
              <span className="si-label text-[12px] text-[#D9C08A]">
                {totalGoing} total
              </span>
            </div>

            {sortedBatches.length === 0 ? (
              <div className="rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-6 text-center">
                <p className="font-semibold text-white">Roll call is open</p>
                <p className="si-small mt-1">
                  Check in to kick off the IBA crowd list.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {sortedBatches.map((row) => (
                  <div
                    key={row.batch_number}
                    className="flex items-center justify-between gap-3 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-4 py-3.5"
                  >
                    <span className="si-h3 min-w-0 break-words text-white">
                      {row.batch_number}
                    </span>
                    <div className="shrink-0 text-right">
                      <div className="si-h3 si-num leading-none text-[#FEB400]">
                        {row.attendee_count}
                      </div>
                      <div className="si-small mt-0.5 text-[0.75rem]">
                        {row.attendee_count === 1 ? "student" : "students"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Check-ins */}
          <section className="flex flex-col justify-between rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6">
            <div>
              <h2 className="si-h3 text-white">
                Recent <span className="si-key">check-ins</span>
              </h2>
              <div className="mt-4 space-y-2.5">
                {recentCheckins.length === 0 ? (
                  <p className="si-body py-6 text-center text-[#D9C08A]">
                    Check-ins appear here live.
                  </p>
                ) : (
                  recentCheckins.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-4 py-3 text-[0.9375rem]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="truncate font-semibold text-white">
                          {item.first_name}
                        </span>
                        <span className="si-label shrink-0 rounded-[4px] bg-[#FEB400]/15 px-2 py-0.5 text-[11px] text-[#FEB400]">
                          {item.batch_number}
                        </span>
                      </div>
                      <span
                        suppressHydrationWarning
                        className="si-small shrink-0 text-[0.8125rem]"
                      >
                        {formatRelativeTime(item.created_at)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 border-t border-[var(--si-line)] pt-4 text-[0.875rem] text-[#D9C08A]">
              <Lock className="h-4 w-4 shrink-0 text-[#7ED99A]" />
              <span>
                First names and batch counts only. Contacts stay private.
              </span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
