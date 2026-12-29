"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  MapPin,
  Mic2,
  Music,
  Sparkles,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  IBA_SUGGESTED_BATCHES,
  isValidContact,
  isValidFacebookUrl,
  normalizeBatchNumber,
  normalizeContact,
  normalizeFacebookUrl,
} from "@/lib/utils";
import { rockSynth } from "@/lib/audio/rockSynth";
import { FacebookIcon } from "@/components/Icons";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  eventName: string;
  eventSubtitle: string;
  eventDate: string;
  venue: string;
  facebookGroupName: string;
  facebookGroupUrl: string;
  initialTotalGoing: number;
};

type TimeLeft = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

function getTimeLeft(targetIso: string): TimeLeft {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

function splitHeadline(text: string): { main: string; accent: string } {
  const parts = text.trim().split(/\s+/);
  if (parts.length <= 1) return { main: text.trim(), accent: "" };
  const accent = parts.pop() ?? "";
  return { main: parts.join(" "), accent };
}

export function JoinQuest({
  eventName,
  eventSubtitle,
  eventDate,
  venue,
  facebookGroupName,
  facebookGroupUrl,
  initialTotalGoing,
}: Props) {
  const {
    lightersUp,
    toggleLightersUp,
    studentSession,
    loginWithContact,
    openLoginModal,
  } = useStageExperience();

  // Steps: 0 = Invitation, 1 = Name, 2 = Batch, 3 = Contact, 4 = Facebook, 5 = Done
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [totalGoing, setTotalGoing] = useState(initialTotalGoing);
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null);

  const [fullName, setFullName] = useState("");
  const [batchNumber, setBatchNumber] = useState("BBA 33");
  const [contact, setContact] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      setTimeLeft(getTimeLeft(eventDate));
    }, 0);
    const interval = window.setInterval(() => {
      setTimeLeft(getTimeLeft(eventDate));
    }, 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [eventDate]);

  // Sense it date format: "19 February 2027" + time
  const dateObj = new Date(eventDate);
  const formattedDay = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(dateObj);

  const formattedTime = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  }).format(dateObj);

  const headline = splitHeadline(eventName);

  function goToStep(next: 0 | 1 | 2 | 3 | 4 | 5) {
    setErrorMsg(null);
    setStep(next);
  }

  function handleStepNext(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (step === 1) {
      if (fullName.trim().length < 2) {
        setErrorMsg(
          "Enter your full name (at least 2 characters) so we know who is coming."
        );
        return;
      }
      goToStep(2);
      return;
    }

    if (step === 2) {
      if (!normalizeBatchNumber(batchNumber)) {
        setErrorMsg("Pick an IBA batch button or type your batch number.");
        return;
      }
      goToStep(3);
      return;
    }

    if (step === 3) {
      if (!isValidContact(contact)) {
        setErrorMsg(
          "Enter a valid mobile number (e.g. 017XXXXXXXX) or email address."
        );
        return;
      }
      goToStep(4);
      return;
    }

    if (step === 4) {
      void handleFinalSubmit();
    }
  }

  async function handleFinalSubmit() {
    const cleanedName = fullName.trim();
    const cleanedBatch = normalizeBatchNumber(batchNumber);
    const cleanedContact = normalizeContact(contact);
    const cleanedFb = normalizeFacebookUrl(facebookUrl);

    if (!isValidFacebookUrl(cleanedFb)) {
      setErrorMsg(
        "Paste a valid Facebook profile link, such as https://facebook.com/yourname."
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      // Anon insert only — a DB trigger automatically updates existing records matching email/phone
      const { error } = await supabase.from("registrations").insert({
        full_name: cleanedName,
        contact: cleanedContact,
        batch_number: cleanedBatch,
        facebook_url: cleanedFb,
      });

      if (error) {
        setErrorMsg(
          "Could not save right now. Check your Facebook profile link and try again."
        );
        setSubmitting(false);
        return;
      }

      const { data: rollRows } = await supabase
        .from("attendance_rollcall")
        .select("attendee_count");
      if (rollRows) {
        setTotalGoing(rollRows.reduce((acc, r) => acc + r.attendee_count, 0));
      }

      // Keep student signed in across Live Requests, Playlist, and Upvotes
      await loginWithContact(cleanedContact);

      rockSynth.strumChord(52, 24);
      setStep(5);
    } catch {
      setErrorMsg("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // STEP 0: CENTERED SENSE IT HERO OVER DIMMED, BLURRED STAGE BACKGROUND
  if (step === 0) {
    return (
      <div className="flex flex-1 flex-col">
        {/* HERO SECTION — Centered over global dimmed & blurred amber-duotone stage background */}
        <section className="flex flex-1 flex-col items-center justify-center py-12 sm:py-16 lg:py-20">
          <div className="si-container flex max-w-3xl flex-col items-center space-y-6 text-center">
            {/* Event Branding: Sense it by Let's Vibe lockup + PRESENTS (Page 16 centered event header) */}
            <div className="si-hero-rise flex flex-col items-center gap-3 pt-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/logo/sense-it-by-lets-vibe.png"
                alt="Sense it by Let's Vibe"
                width={180}
                height={62}
                className="h-auto w-[156px] sm:w-[180px]"
              />
              <span className="si-label text-[#D9C08A]">Presents</span>
            </div>

            {/* Display Headline — Camel Bold, tight tracking, one part in amber */}
            <h1 className="si-display si-hero-rise si-rise-delay-1 text-white">
              {headline.main}{" "}
              {headline.accent && (
                <span className="si-key">{headline.accent}</span>
              )}
            </h1>

            {/* Support Line */}
            <p className="si-lead si-hero-rise si-rise-delay-2 max-w-[46ch] text-white">
              {eventSubtitle}
            </p>

            {/* Specific Date & Venue */}
            <div className="si-hero-rise si-rise-delay-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[0.9375rem] font-semibold text-[#D9C08A]">
              <span className="inline-flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#FEB400]" />
                <span>
                  {formattedDay} &middot; {formattedTime}
                </span>
              </span>
              <span className="inline-flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#FEB400]" />
                <span>{venue}</span>
              </span>
            </div>

            {/* Crisp Countdown Tiles */}
            <div className="si-hero-rise si-rise-delay-3 grid w-full max-w-md grid-cols-4 gap-2.5 sm:gap-3">
              {[
                {
                  k: "Days",
                  v: timeLeft ? String(timeLeft.days).padStart(2, "0") : "--",
                },
                {
                  k: "Hrs",
                  v: timeLeft ? String(timeLeft.hours).padStart(2, "0") : "--",
                },
                {
                  k: "Min",
                  v: timeLeft
                    ? String(timeLeft.minutes).padStart(2, "0")
                    : "--",
                },
                {
                  k: "Sec",
                  v: timeLeft
                    ? String(timeLeft.seconds).padStart(2, "0")
                    : "--",
                },
              ].map((item) => (
                <div
                  key={item.k}
                  className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E]/90 px-2 py-3 text-center backdrop-blur-sm"
                >
                  <div className="si-num text-2xl leading-none text-white min-[400px]:text-3xl sm:text-4xl">
                    {item.v}
                  </div>
                  <div className="si-label mt-1.5 text-[11px] text-[#D9C08A]">
                    {item.k}
                  </div>
                </div>
              ))}
            </div>

            {/* Primary Action: Count Me In for new visitors, or Confirmed Hub if already signed in */}
            {studentSession ? (
              <div className="si-hero-rise si-rise-delay-3 flex w-full flex-col items-center space-y-4 pt-2">
                <div className="si-success-box inline-flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#7ED99A]" />
                  <span>
                    <strong className="font-bold text-[#7ED99A]">
                      You are in.
                    </strong>{" "}
                    {studentSession.fullName.split(" ")[0]} (
                    {studentSession.batchNumber})
                  </span>
                </div>

                <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                  <a
                    href={facebookGroupUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="si-btn w-full sm:w-auto"
                  >
                    <FacebookIcon className="h-5 w-5" />
                    <span>Join Facebook Group</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>

                  <Link
                    href="/bands"
                    className="si-btn si-btn--line w-full sm:w-auto"
                  >
                    <span>See Lineup</span>
                  </Link>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 pt-1 text-[0.9375rem]">
                  <Link
                    href="/roll-call"
                    className="si-link inline-flex min-h-[44px] items-center gap-1.5 font-semibold"
                  >
                    <Users className="h-4 w-4" />
                    <span>{totalGoing} going</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setFullName(studentSession.fullName);
                      setBatchNumber(studentSession.batchNumber);
                      setContact(studentSession.contact);
                      goToStep(1);
                    }}
                    className="si-link inline-flex min-h-[44px] items-center font-semibold"
                  >
                    Update my registration info
                  </button>
                </div>
              </div>
            ) : (
              <div className="si-hero-rise si-rise-delay-3 flex w-full flex-col items-center space-y-4 pt-2">
                <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={() => {
                      rockSynth.strumChord(52, 20);
                      goToStep(1);
                    }}
                    className="si-btn w-full sm:w-auto"
                  >
                    <span>Count Me In</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <Link
                    href="/bands"
                    className="si-btn si-btn--line w-full sm:w-auto"
                  >
                    <span>See Lineup</span>
                  </Link>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[0.9375rem]">
                  <Link
                    href="/roll-call"
                    className="si-link inline-flex min-h-[44px] items-center gap-1.5 font-semibold"
                  >
                    <Users className="h-4 w-4 shrink-0" />
                    <span>
                      {totalGoing === 0
                        ? "Be the first from your batch to check in"
                        : `${totalGoing} going — Roll Call`}
                    </span>
                  </Link>

                  <button
                    type="button"
                    onClick={() =>
                      openLoginModal(
                        "Already registered? Enter your phone or email to sign back in."
                      )
                    }
                    className="si-link inline-flex min-h-[44px] items-center font-semibold"
                  >
                    Already registered? Sign in
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ONE FULL AMBER SECTION — Turn in the story (Bronze #483701 headline + Black #100D09 copy, zero white on amber) */}
        <section className="si-on-amber w-full bg-[#FEB400] py-16 text-[#100D09] sm:py-24">
          <div className="si-container flex flex-col items-center space-y-6 text-center">
            <p className="si-label text-[#100D09]">
              Sense Check &middot; IBA Student Stage
            </p>
            <h2 className="si-h1 max-w-[18ch] text-[#483701]">
              Which song takes IBA straight to the floor?
            </h2>
            <p className="si-lead max-w-[54ch] font-semibold text-[#100D09]">
              Vote on songs for people to sing, or drop your one
              track onto the official Rock Night 2027 playlist.
            </p>
            <div className="flex w-full flex-col justify-center gap-3 pt-2 sm:w-auto sm:flex-row">
              <Link
                href="/requests"
                className="si-btn si-btn--dark w-full sm:w-auto"
              >
                <Mic2 className="h-4 w-4" />
                <span>Request a Song</span>
              </Link>
              <Link
                href="/playlist"
                className="si-btn si-btn--dark-line w-full sm:w-auto"
              >
                <Music className="h-4 w-4" />
                <span>Open Playlist</span>
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // STEPS 1 - 5: FOCUSED CHECK-IN QUEST & CONFIRMATION (no grain over forms!)
  return (
    <div className="si-container flex flex-1 flex-col items-center justify-center py-12 pb-16 sm:py-16 sm:pb-20">
      <div className="w-full max-w-2xl">
        {/* STEPS 1 - 4: 1-QUESTION-AT-A-TIME CHECK-IN */}
        {step >= 1 && step <= 4 && (
          <form
            onSubmit={handleStepNext}
            noValidate
            className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 sm:p-10"
          >
            {/* Step Progress HUD */}
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => goToStep((step - 1) as 0 | 1 | 2 | 3)}
                className="si-btn si-btn--line !min-h-[44px] !px-4"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>

              <span className="si-label text-[#FEB400]">
                Step 0{step} / 04
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={step}
              aria-valuemin={1}
              aria-valuemax={4}
              aria-label="Registration progress"
              className="mt-5 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#2B2316]"
            >
              <div
                className="h-full bg-[#FEB400] transition-[width] duration-[240ms] [transition-timing-function:cubic-bezier(.2,.7,.2,1)]"
                style={{ width: `${(step / 4) * 100}%` }}
              />
            </div>

            {/* Step 1: Name */}
            {step === 1 && (
              <div className="mt-8 space-y-6">
                <h2 className="si-h1 text-white">
                  What&apos;s your <span className="si-key">name?</span>
                </h2>
                <div className="si-field">
                  <label htmlFor="join-full-name">Your full name</label>
                  <input
                    id="join-full-name"
                    type="text"
                    autoFocus
                    required
                    aria-invalid={Boolean(errorMsg)}
                    placeholder="Anika Rahman"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="si-input"
                  />
                  <span className="si-help">
                    First name appears on the live IBA roll call.
                  </span>
                </div>
              </div>
            )}

            {/* Step 2: IBA Batch */}
            {step === 2 && (
              <div className="mt-8 space-y-6">
                <h2 className="si-h1 text-white">
                  Which <span className="si-key">IBA batch?</span>
                </h2>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {IBA_SUGGESTED_BATCHES.map((batch) => {
                    const active = normalizeBatchNumber(batchNumber) === batch;
                    return (
                      <button
                        key={batch}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setBatchNumber(batch)}
                        className={`si-label inline-flex min-h-[48px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border-2 px-2 text-[0.8125rem] transition-colors duration-[140ms] last:col-span-2 sm:last:col-span-1 ${
                          active
                            ? "border-[#FEB400] bg-[#FEB400] text-[#100D09]"
                            : "border-[var(--si-line-strong)] bg-[#100D09] text-white hover:border-[#FEB400] hover:text-[#FEB400]"
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        <span>{batch}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="si-field">
                  <label htmlFor="join-batch-number">
                    Or type another batch
                  </label>
                  <input
                    id="join-batch-number"
                    type="text"
                    aria-invalid={Boolean(errorMsg)}
                    placeholder="BBA 30, MBA 64, or Alumni"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="si-input"
                  />
                </div>
              </div>
            )}

            {/* Step 3: Contact */}
            {step === 3 && (
              <div className="mt-8 space-y-6">
                <div className="space-y-2">
                  <h2 className="si-h1 text-white">
                    Email or <span className="si-key">phone?</span>
                  </h2>
                  <p className="si-body text-[#D9C08A]">
                    No account or password required. Kept strictly private.
                  </p>
                </div>

                <div className="si-field">
                  <label htmlFor="join-contact">Mobile number or email</label>
                  <input
                    id="join-contact"
                    type="text"
                    autoFocus
                    required
                    aria-invalid={Boolean(errorMsg)}
                    placeholder="017XXXXXXXX or anika@mail.com"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    className="si-input"
                  />
                  <span className="si-help">
                    Use this same contact later to link your song requests and
                    votes.
                  </span>
                </div>
              </div>
            )}

            {/* Step 4: Facebook Link */}
            {step === 4 && (
              <div className="mt-8 space-y-6">
                <div className="space-y-2">
                  <h2 className="si-h1 text-white">
                    Your <span className="si-key">Facebook link</span>
                  </h2>
                  <p className="si-body text-[#D9C08A]">
                    So organizers can approve you into{" "}
                    <strong className="font-semibold text-white">
                      {facebookGroupName}
                    </strong>
                    .
                  </p>
                </div>

                <div className="si-field">
                  <label htmlFor="join-facebook">Facebook profile URL</label>
                  <input
                    id="join-facebook"
                    type="text"
                    autoFocus
                    required
                    aria-invalid={Boolean(errorMsg)}
                    placeholder="https://facebook.com/your.profile"
                    value={facebookUrl}
                    onChange={(e) => setFacebookUrl(e.target.value)}
                    className="si-input"
                  />
                  <span className="si-help">
                    You can paste your full link or just your Facebook username.
                  </span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="si-error-box mt-6 flex items-start gap-2.5"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Error: {errorMsg}</span>
              </div>
            )}

            <div className="mt-8 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="si-btn w-full sm:w-auto sm:min-w-[180px]"
              >
                <span>
                  {step === 4
                    ? submitting
                      ? "Locking In"
                      : "Count Me In"
                    : "Next Step"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 5: SPOT CONFIRMED — PRIVATE FACEBOOK GROUP HANDOFF */}
        {step === 5 && (
          <div className="space-y-6 rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-6 [box-shadow:var(--si-glow)] sm:p-10">
            <div className="si-success-box flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#7ED99A]" />
              <span>
                <strong className="font-bold text-[#7ED99A]">
                  You are in.
                </strong>{" "}
                {normalizeBatchNumber(batchNumber)} is officially on the Rock
                Night guest list.
              </span>
            </div>

            <div className="space-y-3">
              <h2 className="si-h1 text-white">
                See you there,{" "}
                <span className="si-key">
                  {fullName.trim().split(" ")[0]}!
                </span>
              </h2>
              <p className="si-lead max-w-[50ch] text-[#D9C08A]">
                Tap below to join {facebookGroupName} for gates, passes, and set
                times.
              </p>
            </div>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <a
                href={facebookGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="si-btn w-full sm:w-auto"
              >
                <FacebookIcon className="h-5 w-5" />
                <span>Join Facebook Group</span>
                <ExternalLink className="h-4 w-4" />
              </a>

              {!lightersUp && (
                <button
                  type="button"
                  onClick={toggleLightersUp}
                  className="si-btn si-btn--line w-full sm:w-auto"
                >
                  <Flame className="h-4 w-4" />
                  <span>Raise Lighters</span>
                </button>
              )}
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
                  <span>Student Stage</span>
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

            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  setFullName("");
                  setContact("");
                  setFacebookUrl("");
                  goToStep(0);
                }}
                className="si-link inline-flex min-h-[44px] items-center text-[0.9375rem] font-semibold"
              >
                Register a friend
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
