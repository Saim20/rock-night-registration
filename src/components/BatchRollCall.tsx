"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Lock,
  MapPin,
  Mic2,
  Music,
  Navigation,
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
  getVenueDirectionsUrl,
  getVenueMapUrl,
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
  venue: string;
  venueMapUrl?: string | null;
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
  venue,
  venueMapUrl,
  initialUpdateMode = false,
}: Props) {
  const { studentSession, loginWithCredentials, openLoginModal } =
    useStageExperience();

  const locationUrl = getVenueMapUrl(venue, venueMapUrl);
  const directionsUrl = getVenueDirectionsUrl(venue, venueMapUrl);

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
  const [fbAssistStatus, setFbAssistStatus] = useState<
    "idle" | "waiting" | "pasted" | "err"
  >("idle");
  const [fbAssistTip, setFbAssistTip] = useState<string | null>(null);
  const fbInputRef = useRef<HTMLInputElement | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // When returning from the Facebook app after tapping "Open FB app",
  // silently auto-fill ONLY if clipboard-read permission is already granted.
  useEffect(() => {
    if (fbAssistStatus !== "waiting") return;
    const trySilentAutoFill = async () => {
      if (document.visibilityState !== "visible") return;
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard?.readText ||
        !navigator.permissions?.query
      ) {
        return;
      }
      try {
        const perm = await navigator.permissions.query({
          name: "clipboard-read" as PermissionName,
        });
        if (perm.state !== "granted") return;
        const text = await navigator.clipboard.readText();
        const normalized = normalizeFacebookUrl(text);
        if (isValidFacebookUrl(normalized)) {
          setFacebookUrl(normalized);
          setFbAssistStatus("pasted");
          setFbAssistTip("Facebook profile link auto-filled.");
          setErrorMsg(null);
        }
      } catch {
        // Ignore — user can still tap Paste
      }
    };
    document.addEventListener("visibilitychange", trySilentAutoFill);
    return () => {
      document.removeEventListener("visibilitychange", trySilentAutoFill);
    };
  }, [fbAssistStatus]);

  function handleOpenFacebookProfile(e: React.MouseEvent<HTMLAnchorElement>) {
    setErrorMsg(null);
    setFbAssistStatus("waiting");

    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const isAndroid = /Android/i.test(ua);
    const isIOS =
      /iPhone|iPad|iPod/i.test(ua) ||
      (typeof navigator !== "undefined" &&
        navigator.platform === "MacIntel" &&
        navigator.maxTouchPoints > 1);

    if (isAndroid || isIOS) {
      e.preventDefault();
      setFbAssistTip(
        "In Facebook: open your profile (tap your photo if needed) → ⋯ → Copy link, then come back here."
      );

      if (isAndroid) {
        // Launches native Facebook app directly to the logged-in user's profile,
        // with automatic fallback to mobile web if the app isn't installed.
        window.location.href =
          "intent://profile#Intent;scheme=fb;package=com.facebook.katana;S.browser_fallback_url=https%3A%2F%2Fm.facebook.com%2Fprofile.php;end";
        return;
      }

      // iOS: launch native Facebook app to user's own profile via fb://profile;
      // only fall back to mobile web if the browser stays active and visible.
      let leftBrowser = false;
      const markLeft = () => {
        leftBrowser = true;
      };
      document.addEventListener("visibilitychange", markLeft, { once: true });
      window.addEventListener("pagehide", markLeft, { once: true });
      window.addEventListener("blur", markLeft, { once: true });
      window.location.href = "fb://profile";

      window.setTimeout(() => {
        document.removeEventListener("visibilitychange", markLeft);
        window.removeEventListener("pagehide", markLeft);
        window.removeEventListener("blur", markLeft);
        if (!leftBrowser && document.visibilityState === "visible") {
          window.location.href = "https://m.facebook.com/profile.php";
        }
      }, 1600);
      return;
    }

    // Desktop browser: normal <a href="https://www.facebook.com/me" target="_blank"> resolves cleanly to own profile.
    setFbAssistTip(
      "Copy your profile URL from Facebook, then come back and click Paste."
    );
  }

  async function handlePasteFacebookUrl() {
    setErrorMsg(null);
    const isSecure = typeof window !== "undefined" && window.isSecureContext;

    if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
      setFbAssistStatus("err");
      setFbAssistTip(
        !isSecure
          ? "One-tap Paste needs HTTPS (works automatically once live). Tap inside the box and paste from your keyboard bar."
          : "Tap inside the box and choose Paste to drop in your Facebook link."
      );
      fbInputRef.current?.focus();
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      const normalized = normalizeFacebookUrl(text);
      if (isValidFacebookUrl(normalized)) {
        setFacebookUrl(normalized);
        setFbAssistStatus("pasted");
        setFbAssistTip("Facebook profile link pasted.");
      } else if (!text.trim()) {
        setFbAssistStatus("err");
        setFbAssistTip(
          "Your clipboard is empty — in Facebook, open your profile and tap ⋯ → Copy link first."
        );
      } else {
        setFbAssistStatus("err");
        setFbAssistTip(
          "No Facebook link in clipboard yet — in Facebook, open your profile and tap ⋯ → Copy link first."
        );
      }
    } catch {
      setFbAssistStatus("err");
      setFbAssistTip(
        "Browser blocked auto-paste — tap inside the box and paste directly."
      );
      fbInputRef.current?.focus();
    }
  }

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
    setFbAssistStatus("idle");
    setFbAssistTip(null);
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
    setFbAssistStatus("idle");
    setFbAssistTip(null);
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
    <div className="si-container space-y-5 py-6 pb-12 sm:space-y-6 sm:py-10 sm:pb-16">
      {/* Crowd Summary Header */}
      <header className="flex flex-col items-start justify-between gap-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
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

        <div className="w-full rounded-[4px] border border-[#FEB400] bg-[#100D09] px-5 py-3.5 text-center sm:w-auto sm:min-w-[190px] sm:px-6 sm:py-4">
          <div className="si-num text-4xl leading-none text-[#FEB400] sm:text-5xl">
            {totalGoing}
          </div>
          <div className="si-label mt-1.5 text-white">Going Together</div>
          {sortedBatches.length > 0 && (
            <div className="si-small mt-0.5 text-[0.8125rem]">
              Across {sortedBatches.length}{" "}
              {sortedBatches.length === 1 ? "batch" : "batches"}
            </div>
          )}
        </div>
      </header>

      {/* Main Two-Column Section: Registration Form (Left) + Live Attendance Stats (Right) */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: REGISTRATION FORM OR CONFIRMED PASS */}
        <section className="lg:col-span-7">
          {showingConfirmation ? (
            <div className="space-y-5 rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-4 [box-shadow:var(--si-glow)] sm:space-y-6 sm:p-8">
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

              {/* Venue & Google Maps Convenience Actions */}
              <div className="space-y-3 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-4">
                <div className="flex items-center gap-2 text-[0.9375rem] font-semibold text-white">
                  <MapPin className="h-4 w-4 shrink-0 text-[#FEB400]" />
                  <span>{venue}</span>
                </div>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <a
                    href={locationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="si-btn si-btn--line !min-h-[44px] w-full !px-4 !text-[0.875rem] sm:w-auto"
                  >
                    <MapPin className="h-4 w-4" />
                    <span>Open Location</span>
                  </a>
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="si-btn si-btn--line !min-h-[44px] w-full !px-4 !text-[0.875rem] sm:w-auto"
                  >
                    <Navigation className="h-4 w-4" />
                    <span>Get Directions</span>
                  </a>
                </div>
              </div>

              {/* Next Portals */}
              <div className="grid gap-3 border-t border-[var(--si-line)] pt-6 sm:grid-cols-3">
                <Link
                  href="/bands"
                  className="si-card si-card--interactive flex-row items-center justify-between gap-2 p-4"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-2 font-semibold text-white">
                      <Mic2 className="h-4 w-4 shrink-0 text-[#FEB400]" />
                      <span>Band Lineup</span>
                    </span>
                    <span className="mt-1 block text-[0.75rem] text-[#D9C08A]">
                      Performing bands &amp; songs
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#FEB400]" />
                </Link>
                <Link
                  href="/requests"
                  className="si-card si-card--interactive flex-row items-center justify-between gap-2 p-4"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-2 font-semibold text-white">
                      <Sparkles className="h-4 w-4 shrink-0 text-[#FEB400]" />
                      <span>Live Requests</span>
                    </span>
                    <span className="mt-1 block text-[0.75rem] text-[#D9C08A]">
                      Student stage song requests
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#FEB400]" />
                </Link>
                <Link
                  href="/playlist"
                  className="si-card si-card--interactive flex-row items-center justify-between gap-2 p-4"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-2 font-semibold text-white">
                      <Music className="h-4 w-4 shrink-0 text-[#FEB400]" />
                      <span>Playlist</span>
                    </span>
                    <span className="mt-1 block text-[0.75rem] text-[#D9C08A]">
                      In memory of Rock Night
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#FEB400]" />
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
              className="space-y-4 rounded-[4px] border border-[#FEB400]/60 bg-[#1C160E] p-4 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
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
                    No password needed. Takes 15 seconds.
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

              <div className="space-y-3.5">
                {/* 1. Name */}
                <div className="si-field !gap-1.5">
                  <label
                    htmlFor="rc-full-name"
                    className="flex flex-wrap items-baseline justify-between gap-x-2"
                  >
                    <span>Name</span>
                    <span className="text-[0.75rem] font-normal text-[#D9C08A]">
                      Only your first name appears publicly
                    </span>
                  </label>
                  <input
                    id="rc-full-name"
                    type="text"
                    required
                    autoComplete="name"
                    autoCapitalize="words"
                    enterKeyHint="next"
                    placeholder="Anika Rahman"
                    value={displayedName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="si-input !min-h-[44px] !py-2"
                  />
                </div>

                {/* 2. IBA Batch quick picks */}
                <div className="space-y-2">
                  <span className="block text-[0.875rem] font-semibold text-white">
                    IBA batch
                  </span>
                  <div className="space-y-2">
                    {/* BBA 31: distinct full-width pill shape */}
                    {(() => {
                      const batch31 = IBA_SUGGESTED_BATCHES[0];
                      const active =
                        normalizeBatchNumber(displayedBatchDigits) === batch31;
                      return (
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setBatchNumber(extractBatchDigits(batch31))
                          }
                          className={`si-label inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border-2 px-4 text-[0.875rem] transition-colors duration-[140ms] ${
                            active
                              ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                              : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                          }`}
                        >
                          {active && <Check className="h-4 w-4 shrink-0" />}
                          <span>{batch31}</span>
                        </button>
                      );
                    })()}

                    {/* BBA 32–35: uniform 4-up grid (2x2 mobile, 4x1 desktop) */}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {IBA_SUGGESTED_BATCHES.slice(1).map((batch) => {
                        const active =
                          normalizeBatchNumber(displayedBatchDigits) === batch;
                        return (
                          <button
                            key={batch}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setBatchNumber(extractBatchDigits(batch))
                            }
                            className={`si-label inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border-2 px-3 text-[0.8125rem] transition-colors duration-[140ms] ${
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

                {/* 3. Batch # + Roll # side-by-side */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="si-field !gap-1.5">
                    <label htmlFor="rc-batch-number">Batch number</label>
                    <div className="flex items-stretch">
                      <span
                        aria-hidden="true"
                        className="si-label inline-flex min-h-[44px] shrink-0 items-center rounded-l-[4px] border border-r-0 border-[var(--si-line-strong)] bg-[#100D09] px-3 text-[0.8125rem] text-[#FEB400]"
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
                        enterKeyHint="next"
                        aria-label="BBA batch number"
                        placeholder="e.g. 30"
                        value={displayedBatchDigits}
                        onChange={(e) =>
                          setBatchNumber(
                            e.target.value.replace(/\D/g, "").slice(0, 3)
                          )
                        }
                        className="si-input min-w-0 flex-1 !min-h-[44px] !rounded-l-none !px-3 !py-2"
                      />
                    </div>
                  </div>

                  <div className="si-field !gap-1.5">
                    <label htmlFor="rc-roll-number">Roll number</label>
                    <input
                      id="rc-roll-number"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={5}
                      required
                      enterKeyHint="next"
                      placeholder="e.g. 15 or 112"
                      value={displayedRoll}
                      onChange={(e) =>
                        setRollNumber(
                          e.target.value.replace(/\D/g, "").slice(0, 5)
                        )
                      }
                      className="si-input !min-h-[44px] !px-3 !py-2"
                    />
                  </div>
                </div>

                {/* 4. Mobile or email */}
                <div className="si-field !gap-1.5">
                  <label htmlFor="rc-contact">Mobile or email</label>
                  <input
                    id="rc-contact"
                    type="text"
                    required
                    autoComplete="tel"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="017XXXXXXXX or mail@iba.edu"
                    value={displayedContact}
                    onChange={(e) => setContact(e.target.value)}
                    className="si-input !min-h-[44px] !py-2"
                  />
                </div>

                {/* 5. Facebook profile URL — merged single box with distinct welcoming Open button */}
                <div className="si-field !gap-1.5">
                  <label htmlFor="rc-facebook">Facebook profile URL</label>

                  <div className="rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] transition-colors duration-[140ms] hover:border-[#D9C08A] focus-within:border-white">
                    <a
                      href="https://www.facebook.com/me"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleOpenFacebookProfile}
                      className="group flex min-h-[52px] w-full items-center justify-between gap-3 rounded-t-[3px] border-b border-[#FEB400]/45 bg-[#FEB400]/16 px-3.5 py-2.5 text-left transition-colors duration-[140ms] hover:bg-[#FEB400]/24 active:bg-[#FEB400]/30"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#FEB400] text-[#100D09] transition-transform duration-[140ms] group-hover:scale-[1.04]">
                          <FacebookIcon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[0.9375rem] font-bold leading-tight text-white transition-colors duration-[140ms] group-hover:text-[#FFC94D]">
                            Open my Facebook profile
                          </span>
                          <span className="mt-0.5 block text-[0.78125rem] leading-snug text-[#D9C08A]">
                            Copy your profile link there, then tap Paste below
                          </span>
                        </span>
                      </span>
                      <span className="si-label inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-[#FEB400]/70 bg-[#100D09] px-2 py-1 text-[11px] text-[#FEB400] transition-colors duration-[140ms] group-hover:border-[#FEB400] group-hover:bg-[#FEB400] group-hover:text-[#100D09] sm:px-2.5">
                        <span className="hidden min-[400px]:inline">Open</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </span>
                    </a>

                    <div className="flex items-stretch">
                      <input
                        ref={fbInputRef}
                        id="rc-facebook"
                        type="url"
                        inputMode="url"
                        required
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="done"
                        placeholder="facebook.com/your.profile"
                        value={facebookUrl}
                        onPaste={(e) => {
                          const pasted = e.clipboardData?.getData("text") ?? "";
                          if (!pasted.trim()) return;
                          const normalized = normalizeFacebookUrl(pasted);
                          if (isValidFacebookUrl(normalized)) {
                            e.preventDefault();
                            setFacebookUrl(normalized);
                            setFbAssistStatus("pasted");
                            setFbAssistTip("Facebook profile link pasted.");
                            setErrorMsg(null);
                          }
                        }}
                        onChange={(e) => {
                          setFacebookUrl(e.target.value);
                          if (fbAssistStatus !== "idle") {
                            setFbAssistStatus("idle");
                            setFbAssistTip(null);
                          }
                        }}
                        className="si-input min-w-0 flex-1 !min-h-[46px] !rounded-none !rounded-bl-[3px] !border-0 !bg-transparent !py-2"
                      />
                      <button
                        type="button"
                        onClick={() => void handlePasteFacebookUrl()}
                        title="Paste copied Facebook profile link"
                        className={`inline-flex min-h-[46px] shrink-0 cursor-pointer items-center gap-1.5 rounded-br-[3px] border-l px-3.5 text-[0.8125rem] font-semibold transition-colors duration-[140ms] ${
                          fbAssistStatus === "pasted"
                            ? "border-[#7ED99A]/40 bg-[#102317] text-[#7ED99A]"
                            : fbAssistStatus === "waiting"
                              ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                              : "border-[var(--si-line)] bg-[#100D09] text-[#FEB400] hover:bg-[#FEB400]/15"
                        }`}
                      >
                        {fbAssistStatus === "pasted" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <ClipboardPaste className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {fbAssistStatus === "pasted" ? "Pasted" : "Paste"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {fbAssistTip && (
                  <p
                    className={`text-[0.8125rem] font-medium ${
                      fbAssistStatus === "pasted"
                        ? "text-[#7ED99A]"
                        : fbAssistStatus === "err"
                          ? "text-[#FF8A70]"
                          : "text-[#FEB400]"
                    }`}
                  >
                    {fbAssistTip}
                  </p>
                )}

                <p className="si-help text-[0.8125rem]">
                  Roll &amp; contact stay private and sign you in for song
                  requests, the Rock Night playlist, and upvotes. Facebook link
                  is for{" "}
                  <strong className="font-semibold text-white">
                    {facebookGroupName}
                  </strong>{" "}
                  approval.
                </p>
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
                className="si-btn min-h-[48px] w-full text-[1.0625rem] [box-shadow:var(--si-glow)]"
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
          <section className="space-y-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 sm:p-6">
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
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                {sortedBatches.map((row) => (
                  <div
                    key={row.batch_number}
                    className="flex items-center justify-between gap-2 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] px-3 py-3 sm:gap-3 sm:px-4 sm:py-3.5"
                  >
                    <span className="si-h3 min-w-0 break-words text-[1rem] text-white sm:text-[1.1875rem]">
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
          <section className="flex flex-col justify-between rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 sm:p-6">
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
