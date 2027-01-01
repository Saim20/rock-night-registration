"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  ExternalLink,
  GraduationCap,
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
  IBA_ALUMNI_BATCHES,
  IBA_CURRENT_BATCHES,
  formatRelativeTime,
  getVenueDirectionsUrl,
  getVenueMapUrl,
  isAlumniBatch,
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
  bringingPlusOne: boolean | null;
  isFriend: boolean;
  wasUpdate?: boolean;
};

type RegistrationDraft = {
  fullName?: string;
  batchNumber?: string;
  rollNumber?: string;
  contact?: string;
  facebookUrl?: string;
  bringingPlusOne?: boolean | null;
};

const DRAFT_STORAGE_KEY = "rn2027_reg_draft";
const DRAFT_EVENT = "rn2027-reg-draft-change";

function subscribeDraft(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(DRAFT_EVENT, callback);
  return () => window.removeEventListener(DRAFT_EVENT, callback);
}

function getDraftSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(DRAFT_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeDraft(draft: RegistrationDraft) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    window.dispatchEvent(new Event(DRAFT_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

function clearDraft() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    window.dispatchEvent(new Event(DRAFT_EVENT));
  } catch {
    // ignore
  }
}

export function BatchRollCall({
  initialRollcall,
  initialRecentCheckins,
  facebookGroupName,
  facebookGroupUrl,
  venue,
  venueMapUrl,
  initialUpdateMode = false,
}: Props) {
  const { studentSession, sessionHydrated, loginWithCredentials } =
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

  // If someone visits /roll-call?update=1 while not checked in, fall back cleanly to new registration
  const effectiveFormMode: FormMode =
    formMode === "update" && sessionHydrated && !studentSession
      ? "auto"
      : formMode;

  const isUpdateForm = effectiveFormMode === "update" && Boolean(studentSession);
  const isFriendForm = effectiveFormMode === "friend";
  const isNewSelfForm = !isUpdateForm && !isFriendForm;

  // Persist unsaved registration fields in sessionStorage so returning from Facebook in-app browser never wipes progress
  const rawDraft = useSyncExternalStore(
    subscribeDraft,
    getDraftSnapshot,
    () => ""
  );
  const savedDraft = useMemo<RegistrationDraft>(() => {
    if (!rawDraft) return {};
    try {
      const parsed = JSON.parse(rawDraft) as RegistrationDraft;
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }, [rawDraft]);

  // Nullable local edits let update mode derive defaults from studentSession
  // and new registration mode derive defaults from sessionStorage draft cleanly.
  const [fullName, setFullName] = useState<string | null>(null);
  const [batchNumber, setBatchNumber] = useState<string | null>(null);
  const [rollNumber, setRollNumber] = useState<string | null>(null);
  const [contact, setContact] = useState<string | null>(null);
  const [facebookUrl, setFacebookUrl] = useState<string | null>(null);
  const [bringingPlusOne, setBringingPlusOne] = useState<
    boolean | null | undefined
  >(undefined);

  const [alumniOpen, setAlumniOpen] = useState(false);
  const [rollStripHint, setRollStripHint] = useState(false);
  const [fbAssistStatus, setFbAssistStatus] = useState<
    "idle" | "waiting" | "pasted" | "err"
  >("idle");
  const [fbAssistTip, setFbAssistTip] = useState<string | null>(null);
  const fbInputRef = useRef<HTMLInputElement | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const displayedName =
    fullName ??
    (isUpdateForm
      ? (studentSession?.fullName ?? "")
      : isNewSelfForm
        ? (savedDraft.fullName ?? "")
        : "");

  const displayedBatch =
    batchNumber ??
    (isUpdateForm
      ? (studentSession?.batchNumber ?? "")
      : isNewSelfForm
        ? (savedDraft.batchNumber ?? "")
        : "");

  const displayedRoll =
    rollNumber ??
    (isUpdateForm && studentSession?.rollNumber
      ? String(studentSession.rollNumber)
      : isNewSelfForm
        ? (savedDraft.rollNumber ?? "")
        : "");

  const displayedContact =
    contact ??
    (isUpdateForm
      ? (studentSession?.contact ?? "")
      : isNewSelfForm
        ? (savedDraft.contact ?? "")
        : "");

  const displayedFacebook =
    facebookUrl ?? (isNewSelfForm ? (savedDraft.facebookUrl ?? "") : "");

  const displayedPlusOne: boolean | null =
    bringingPlusOne !== undefined
      ? bringingPlusOne
      : isUpdateForm
        ? (studentSession?.bringingPlusOne ?? null)
        : isNewSelfForm
          ? (savedDraft.bringingPlusOne ?? null)
          : null;

  const normalizedSelectedBatch = normalizeBatchNumber(displayedBatch);
  const selectedIsAlumni = isAlumniBatch(normalizedSelectedBatch);

  function saveDraftPatch(patch: Partial<RegistrationDraft>) {
    if (!isNewSelfForm) return;
    writeDraft({
      fullName: displayedName,
      batchNumber: displayedBatch,
      rollNumber: displayedRoll,
      contact: displayedContact,
      facebookUrl: displayedFacebook,
      bringingPlusOne: displayedPlusOne,
      ...patch,
    });
  }

  // When returning from the Facebook app after tapping "Open my Facebook profile",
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
    // Ensure current progress is safely written before leaving to Facebook app
    saveDraftPatch({});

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
        window.location.href =
          "intent://profile#Intent;scheme=fb;package=com.facebook.katana;S.browser_fallback_url=https%3A%2F%2Fm.facebook.com%2Fprofile.php;end";
        return;
      }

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
        saveDraftPatch({ facebookUrl: normalized });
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

  const totalGoing = rollcall.reduce((acc, r) => acc + r.attendee_count, 0);

  // Sort naturally by batch label (BBA 1, ..., BBA 31, BBA 32, BBA 33...)
  const sortedBatches = [...rollcall].sort((a, b) =>
    a.batch_number.localeCompare(b.batch_number, undefined, { numeric: true })
  );

  const showingConfirmation =
    effectiveFormMode === "confirmed" ||
    (effectiveFormMode === "auto" && Boolean(studentSession));

  function openUpdateForm() {
    setErrorMsg(null);
    setRollStripHint(false);
    setAlumniOpen(false);
    setFbAssistStatus("idle");
    setFbAssistTip(null);
    setFullName(studentSession?.fullName ?? "");
    setBatchNumber(studentSession?.batchNumber ?? "");
    setRollNumber(
      studentSession?.rollNumber ? String(studentSession.rollNumber) : ""
    );
    setContact(studentSession?.contact ?? "");
    setFacebookUrl("");
    setBringingPlusOne(studentSession?.bringingPlusOne ?? null);
    setFormMode("update");
  }

  function openFriendForm() {
    setErrorMsg(null);
    setRollStripHint(false);
    setAlumniOpen(false);
    setFbAssistStatus("idle");
    setFbAssistTip(null);
    setFullName("");
    setBatchNumber("");
    setRollNumber("");
    setContact("");
    setFacebookUrl("");
    setBringingPlusOne(null);
    setFormMode("friend");
  }

  function handleSelectCurrentBatch(batch: string) {
    setBatchNumber(batch);
    setAlumniOpen(false);
    saveDraftPatch({ batchNumber: batch });
    if (errorMsg) setErrorMsg(null);
  }

  function handleSelectAlumniBatch(batch: string) {
    setBatchNumber(batch);
    setAlumniOpen(false);
    saveDraftPatch({ batchNumber: batch });
    if (errorMsg) setErrorMsg(null);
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
    const cleanedBatch = normalizeBatchNumber(displayedBatch);
    const parsedRoll = parseRollNumber(displayedRoll);
    const cleanedContact = normalizeContact(displayedContact);
    const rawFb = displayedFacebook.trim();
    const cleanedFb = rawFb ? normalizeFacebookUrl(rawFb) : "";

    if (cleanedName.length < 2) {
      setErrorMsg(
        "Enter your full name (at least 2 characters) so we know who is coming."
      );
      return;
    }
    if (!cleanedBatch) {
      setErrorMsg(
        "Select your IBA BBA batch (choose a current batch or tap Alumni for BBA 1–30)."
      );
      return;
    }
    if (!parsedRoll) {
      setErrorMsg(
        "Enter your numeric class roll number (e.g. 15 or 112 — numbers only)."
      );
      return;
    }
    if (!isValidContact(cleanedContact)) {
      setErrorMsg(
        "Enter a valid mobile number (e.g. 017XXXXXXXX) or email address."
      );
      return;
    }

    // In Update mode, leaving Facebook URL blank preserves their saved profile link.
    // For new registrations & registering a friend, a valid Facebook link is required.
    if (isUpdateForm) {
      if (cleanedFb && !isValidFacebookUrl(cleanedFb)) {
        setErrorMsg(
          "Paste a valid Facebook profile link, or leave it blank to keep your current one."
        );
        return;
      }
    } else if (!isValidFacebookUrl(cleanedFb)) {
      setErrorMsg(
        "Paste a valid Facebook profile link, such as https://facebook.com/yourname."
      );
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("registrations").insert({
        full_name: cleanedName,
        contact: cleanedContact,
        batch_number: cleanedBatch,
        roll_number: parsedRoll,
        facebook_url: cleanedFb,
        bringing_plus_one: displayedPlusOne,
        previous_roll_lookup:
          isUpdateForm && studentSession ? studentSession.rollNumber : null,
        previous_contact_lookup:
          isUpdateForm && studentSession ? studentSession.contact : null,
      });

      if (error) {
        if (error.message?.includes("CONTACT_TAKEN")) {
          setErrorMsg(
            "That phone number or email is already used by another registration."
          );
        } else if (
          error.message?.includes("ROLL_TAKEN") ||
          error.code === "23505"
        ) {
          setErrorMsg(
            `${cleanedBatch} Roll ${parsedRoll} is already registered. If that is you, use the same phone or email you originally registered with.`
          );
        } else if (error.message?.includes("NOT_REGISTERED")) {
          setErrorMsg(
            "Could not verify your previous check-in details. Please register again."
          );
        } else if (error.message?.includes("INVALID_FACEBOOK_URL")) {
          setErrorMsg(
            "Paste a valid Facebook profile link, such as https://facebook.com/yourname."
          );
        } else if (error.message?.includes("INVALID_BATCH")) {
          setErrorMsg("Select a valid IBA BBA batch.");
        } else if (error.message?.includes("INVALID_ROLL")) {
          setErrorMsg("Roll number must be a positive number (e.g. 15, 112).");
        } else {
          setErrorMsg(
            "Could not save right now. Check your details and Facebook profile link, then try again."
          );
        }
        setSubmitting(false);
        return;
      }

      await refreshAttendanceStats();

      // Keep student checked in across Live Requests, Playlist, and Upvotes
      // (preserve existing session when registering a friend)
      const registeringFriend = isFriendForm && Boolean(studentSession);
      if (!registeringFriend) {
        await loginWithCredentials(parsedRoll, cleanedContact);
        clearDraft();
      }

      rockSynth.strumChord(52, 24);
      setLastConfirmed({
        firstName: cleanedName.split(" ")[0],
        batchNumber: cleanedBatch,
        rollNumber: parsedRoll,
        bringingPlusOne: displayedPlusOne,
        isFriend: registeringFriend,
        wasUpdate: isUpdateForm,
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
  const confirmedPlusOne =
    lastConfirmed !== null
      ? lastConfirmed.bringingPlusOne
      : (studentSession?.bringingPlusOne ?? null);

  return (
    <div className="si-container space-y-5 py-6 pb-12 sm:space-y-6 sm:py-10 sm:pb-16">
      {/* Crowd Summary Header */}
      <header className="flex flex-col items-start justify-between gap-4 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-4 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <span className="si-label inline-flex items-center gap-2 text-[#FEB400]">
            <Users className="h-4 w-4" />
            <span>Register &amp; IBA Roll Call</span>
          </span>
          <h1 className="si-h1 text-white">
            Count yourself <span className="si-key">in</span>
          </h1>
          <p className="si-lead max-w-[54ch] text-[#D9C08A]">
            Register with your IBA BBA batch — current students and alumni — and
            see who is coming to Rock Night 2027.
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
            lastConfirmed?.isFriend ? (
              /* Dedicated confirmation screen after registering a friend */
              <div className="space-y-5 rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-4 [box-shadow:var(--si-glow)] sm:space-y-6 sm:p-8">
                <div className="si-success-box flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#7ED99A]" />
                  <span>
                    <strong className="font-bold text-[#7ED99A]">
                      Friend added.
                    </strong>{" "}
                    {confirmedBatch}
                    {confirmedRoll ? ` (Roll ${confirmedRoll})` : ""}
                    {confirmedPlusOne === true ? " +1" : ""} is officially on
                    the Rock Night guest list.
                  </span>
                </div>

                <div className="space-y-2.5">
                  <h2 className="si-h1 text-white">
                    <span className="si-key">{confirmedFirstName}</span> is on
                    the list!
                  </h2>
                  <p className="si-lead max-w-[50ch] text-[#D9C08A]">
                    Remind them to request to join {facebookGroupName} so admins
                    can approve them using the Facebook link you added.
                  </p>
                </div>

                <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={openFriendForm}
                    className="si-btn min-h-[52px] w-full sm:w-auto"
                  >
                    <UserPlus className="h-5 w-5" />
                    <span>Register Another Friend</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLastConfirmed(null);
                      setFormMode("auto");
                    }}
                    className="si-btn si-btn--line min-h-[52px] w-full sm:w-auto"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back to My Check-In</span>
                  </button>
                </div>
              </div>
            ) : (
              /* User's own confirmed check-in pass */
              <div className="space-y-5 rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-4 [box-shadow:var(--si-glow)] sm:space-y-6 sm:p-8">
                <div className="si-success-box flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#7ED99A]" />
                  <span>
                    <strong className="font-bold text-[#7ED99A]">
                      {lastConfirmed?.wasUpdate
                        ? "Details updated."
                        : "You are in."}
                    </strong>{" "}
                    {confirmedBatch}
                    {confirmedRoll ? ` (Roll ${confirmedRoll})` : ""}
                    {confirmedPlusOne === true ? " +1" : ""} is officially on
                    the Rock Night guest list.
                  </span>
                </div>

                <div className="space-y-2.5">
                  <h2 className="si-h1 text-white">
                    See you there,{" "}
                    <span className="si-key">{confirmedFirstName}!</span>
                  </h2>
                  <p className="si-lead max-w-[50ch] text-[#D9C08A]">
                    Request to join {facebookGroupName} for gates, passes, and
                    set times — admins will approve you using your Facebook link.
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
                        Songs to sing live on stage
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
                        Shared memory soundtrack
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
            )
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="space-y-4 rounded-[4px] border border-[#FEB400]/60 bg-[#1C160E] p-4 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="si-h2 text-white">
                    {isUpdateForm ? (
                      <>
                        Update your <span className="si-key">details</span>
                      </>
                    ) : isFriendForm ? (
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
                    {isUpdateForm
                      ? "Edit any field below. You can change your contact or leave Facebook blank to keep your saved link."
                      : "No password needed. Takes 15 seconds."}
                  </p>
                </div>

                {studentSession && (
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

              <div className="space-y-4">
                {/* 1. Name */}
                <div className="si-field !gap-1.5">
                  <label
                    htmlFor="rc-full-name"
                    className="flex flex-wrap items-baseline justify-between gap-x-2"
                  >
                    <span>Full name</span>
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
                    onChange={(e) => {
                      setFullName(e.target.value);
                      saveDraftPatch({ fullName: e.target.value });
                    }}
                    className="si-input !min-h-[44px] !py-2"
                  />
                </div>

                {/* 2. Explicit IBA BBA Batch Selection — Current Students First + Alumni (BBA 1–30) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[0.9375rem] font-semibold text-white">
                      Your IBA BBA batch
                    </span>
                    <span
                      className={`si-label rounded-[4px] px-2 py-0.5 text-[11px] ${
                        normalizedSelectedBatch
                          ? "bg-[#FEB400]/20 text-[#FEB400]"
                          : "border border-[var(--si-line)] bg-[#100D09] text-[#D9C08A]"
                      }`}
                    >
                      {normalizedSelectedBatch
                        ? `Selected: ${normalizedSelectedBatch}`
                        : "Select one"}
                    </span>
                  </div>

                  {/* Current Students (BBA 31–35) — uniform buttons, zero default pre-selection */}
                  <div className="space-y-1.5">
                    <span className="block text-[0.75rem] font-semibold uppercase tracking-wide text-[#D9C08A]">
                      Current students
                    </span>
                    <div
                      role="group"
                      aria-label="Current IBA BBA batches"
                      className="grid grid-cols-3 gap-2 sm:grid-cols-5"
                    >
                      {IBA_CURRENT_BATCHES.map((batch) => {
                        const active = normalizedSelectedBatch === batch;
                        return (
                          <button
                            key={batch}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleSelectCurrentBatch(batch)}
                            className={`si-label inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border-2 px-2.5 text-[0.8125rem] transition-colors duration-[140ms] ${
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

                  {/* Alumni Toggle Button (BBA 1–30) */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      aria-expanded={alumniOpen}
                      onClick={() => setAlumniOpen((o) => !o)}
                      className={`flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-2 rounded-[4px] border-2 px-3.5 text-left transition-colors duration-[140ms] ${
                        selectedIsAlumni
                          ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                          : alumniOpen
                            ? "border-[#FEB400] bg-[#100D09] text-[#FEB400]"
                            : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-[0.875rem] font-semibold">
                        <GraduationCap
                          className={`h-4 w-4 shrink-0 ${
                            selectedIsAlumni
                              ? "text-[#100D09]"
                              : "text-[#FEB400]"
                          }`}
                        />
                        <span>
                          {selectedIsAlumni
                            ? `Alumni · ${normalizedSelectedBatch}`
                            : "Alumni (BBA 1 – 30)"}
                        </span>
                      </span>
                      <span className="si-label inline-flex shrink-0 items-center gap-1 text-[11px]">
                        <span>
                          {alumniOpen
                            ? "Hide"
                            : selectedIsAlumni
                              ? "Change"
                              : "Choose batch"}
                        </span>
                        {alumniOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </button>

                    {alumniOpen && (
                      <div
                        role="group"
                        aria-label="Alumni IBA BBA batches 1 to 30"
                        className="rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-3"
                      >
                        <p className="mb-2.5 text-[0.8125rem] text-[#D9C08A]">
                          Select your BBA alumni batch (newest first):
                        </p>
                        <div className="grid grid-cols-3 gap-1.5 min-[420px]:grid-cols-5 sm:grid-cols-6">
                          {IBA_ALUMNI_BATCHES.map((batch) => {
                            const active = normalizedSelectedBatch === batch;
                            return (
                              <button
                                key={batch}
                                type="button"
                                aria-pressed={active}
                                onClick={() => handleSelectAlumniBatch(batch)}
                                className={`si-label inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-[4px] border px-2 text-[0.75rem] transition-colors duration-[140ms] ${
                                  active
                                    ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                                    : "border-[var(--si-line-strong)] bg-[#1C160E] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                                }`}
                              >
                                {active && (
                                  <Check className="h-3 w-3 shrink-0" />
                                )}
                                <span>{batch}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Class Roll Number */}
                <div className="si-field !gap-1.5">
                  <label htmlFor="rc-roll-number">Class roll number</label>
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
                    onChange={(e) => {
                      const raw = e.target.value;
                      const digits = raw.replace(/\D/g, "").slice(0, 5);
                      if (raw !== digits) {
                        setRollStripHint(true);
                      } else if (rollStripHint && digits.length > 0) {
                        setRollStripHint(false);
                      }
                      setRollNumber(digits);
                      saveDraftPatch({ rollNumber: digits });
                    }}
                    className="si-input !min-h-[44px] !py-2"
                  />
                  <span className="si-help text-[0.8125rem]">
                    {rollStripHint
                      ? "Numbers only — skip letters like ZR- or RH- (for ZR-15, just enter 15)."
                      : "Numbers only — skip letters like ZR- or RH- (not your DU registration number)."}
                  </span>
                </div>

                {/* 4. Mobile or email */}
                <div className="si-field !gap-1.5">
                  <label htmlFor="rc-contact">Mobile number or email</label>
                  <input
                    id="rc-contact"
                    type="text"
                    required
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="017XXXXXXXX or you@gmail.com"
                    value={displayedContact}
                    onChange={(e) => {
                      setContact(e.target.value);
                      saveDraftPatch({ contact: e.target.value });
                    }}
                    className="si-input !min-h-[44px] !py-2"
                  />
                  <span className="si-help text-[0.8125rem]">
                    Stays private. Remember whichever one you enter here — it
                    pairs with your roll if you confirm check-in on another
                    device.
                  </span>
                </div>

                {/* 5. Facebook profile URL — upfront explanation + merged Open/Paste assist */}
                <div className="si-field !gap-1.5">
                  <label htmlFor="rc-facebook">
                    {isUpdateForm
                      ? "Facebook profile link (optional)"
                      : "Facebook profile link"}
                  </label>
                  <span className="si-help text-[0.8125rem]">
                    {isUpdateForm ? (
                      <>
                        Leave blank to keep your saved Facebook link, or paste a
                        new link to replace it.
                      </>
                    ) : (
                      <>
                        Required so admins can verify and approve your request to
                        join{" "}
                        <strong className="font-semibold text-white">
                          {facebookGroupName}
                        </strong>
                        .
                      </>
                    )}
                  </span>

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
                        required={!isUpdateForm}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="done"
                        placeholder={
                          isUpdateForm
                            ? "Leave blank to keep current link"
                            : "facebook.com/your.profile"
                        }
                        value={displayedFacebook}
                        onPaste={(e) => {
                          const pasted =
                            e.clipboardData?.getData("text") ?? "";
                          if (!pasted.trim()) return;
                          const normalized = normalizeFacebookUrl(pasted);
                          if (isValidFacebookUrl(normalized)) {
                            e.preventDefault();
                            setFacebookUrl(normalized);
                            saveDraftPatch({ facebookUrl: normalized });
                            setFbAssistStatus("pasted");
                            setFbAssistTip("Facebook profile link pasted.");
                            setErrorMsg(null);
                          }
                        }}
                        onChange={(e) => {
                          setFacebookUrl(e.target.value);
                          saveDraftPatch({ facebookUrl: e.target.value });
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

                {/* 6. Optional +1 toggle (Yes / No / Empty) */}
                <div className="space-y-2 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[0.9375rem] font-semibold text-white">
                      Bringing a +1?{" "}
                      <span className="text-[0.8125rem] font-normal text-[#D9C08A]">
                        (optional)
                      </span>
                    </span>
                    {displayedPlusOne !== null ? (
                      <button
                        type="button"
                        onClick={() => {
                          setBringingPlusOne(null);
                          saveDraftPatch({ bringingPlusOne: null });
                        }}
                        className="si-link text-[0.8125rem] font-semibold"
                      >
                        Clear
                      </button>
                    ) : (
                      <span className="si-label text-[11px] text-[#D9C08A]">
                        Not set
                      </span>
                    )}
                  </div>
                  <p className="text-[0.8125rem] text-[#D9C08A]">
                    Leave unselected if you&apos;re not sure yet — you can
                    always update this later.
                  </p>
                  <div
                    role="group"
                    aria-label="Bringing a plus one"
                    className="grid grid-cols-2 gap-2 pt-0.5"
                  >
                    {(
                      [
                        { value: true, label: "Yes, bringing +1" },
                        { value: false, label: "No, just me" },
                      ] as const
                    ).map((option) => {
                      const active = displayedPlusOne === option.value;
                      return (
                        <button
                          key={String(option.value)}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            const next = active ? null : option.value;
                            setBringingPlusOne(next);
                            saveDraftPatch({ bringingPlusOne: next });
                          }}
                          className={`si-label inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 rounded-[4px] border-2 px-3 text-[0.8125rem] transition-colors duration-[140ms] ${
                            active
                              ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                              : "border-[var(--si-line-strong)] bg-[#1C160E] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                          <span>{option.label}</span>
                        </button>
                      );
                    })}
                  </div>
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
                className="si-btn min-h-[48px] w-full text-[1.0625rem] [box-shadow:var(--si-glow)]"
              >
                <span>
                  {submitting
                    ? "Locking In"
                    : isUpdateForm
                      ? "Save Changes"
                      : isFriendForm
                        ? "Add Friend"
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
                  Register to kick off the IBA crowd list.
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
                        {row.attendee_count === 1 ? "person" : "people"}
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
