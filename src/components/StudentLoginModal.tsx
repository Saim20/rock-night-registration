"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Hash,
  LogOut,
  MapPin,
  Navigation,
  Pencil,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { getVenueDirectionsUrl, getVenueMapUrl } from "@/lib/utils";
import { useStageExperience } from "@/components/StageExperienceProvider";

function UnverifiedModalBody({
  initialConfirmOpen,
  reason,
  onClose,
}: {
  initialConfirmOpen: boolean;
  reason: string | null;
  onClose: () => void;
}) {
  const { loginWithCredentials } = useStageExperience();
  const [showConfirm, setShowConfirm] = useState(initialConfirmOpen);
  const [rollInput, setRollInput] = useState("");
  const [contactInput, setContactInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await loginWithCredentials(rollInput, contactInput);
      if (!res.ok) {
        setErrorMsg(
          res.error ??
            "Roll number and phone/email did not match. Register on the Register page first."
        );
        return;
      }
      setRollInput("");
      setContactInput("");
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {!showConfirm ? (
        <>
          <div className="space-y-2 pr-12">
            <span className="si-label inline-flex items-center gap-1.5 text-[#FEB400]">
              <Users className="h-3.5 w-3.5" />
              <span>Guest List Required</span>
            </span>
            <h2 id="student-modal-heading" className="si-h2 text-white">
              Count yourself <span className="si-key">in first</span>
            </h2>
            <p className="si-small">
              {reason ||
                "Join the Rock Night guest list to upvote songs, post live requests, and add your track to the memory playlist. Takes 15 seconds — no password needed."}
            </p>
          </div>

          <Link
            href="/roll-call"
            onClick={onClose}
            className="si-btn w-full [box-shadow:var(--si-glow)]"
          >
            <span>Count Me In</span>
            <ArrowRight className="h-4 w-4" />
          </Link>

          <div className="border-t border-[var(--si-line)] pt-4">
            <button
              type="button"
              onClick={() => setShowConfirm(true)}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] px-3.5 py-2.5 text-left text-[0.9375rem] font-semibold text-[#D9C08A] transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
            >
              <span>Already registered? Confirm roll &amp; contact</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[#FEB400]" />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-2 pr-12">
            <span className="si-label inline-flex items-center gap-1.5 text-[#FEB400]">
              <Hash className="h-3.5 w-3.5" />
              <span>Confirm Check-In</span>
            </span>
            <h2 id="student-modal-heading" className="si-h2 text-white">
              Confirm your <span className="si-key">roll &amp; contact</span>
            </h2>
            <p className="si-small">
              Already registered on another device? Enter the same class roll
              number and phone or email you registered with.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="si-field">
              <label htmlFor="student-roll-input">Class roll number</label>
              <input
                id="student-roll-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={5}
                enterKeyHint="next"
                required
                aria-invalid={Boolean(errorMsg)}
                placeholder="e.g. 15 or 112"
                value={rollInput}
                onChange={(e) =>
                  setRollInput(e.target.value.replace(/\D/g, ""))
                }
                className="si-input"
              />
              <span className="si-help">
                Numbers only — skip letters like ZR- or RH-.
              </span>
            </div>

            <div className="si-field">
              <label htmlFor="student-contact-input">
                Registered phone or email
              </label>
              <input
                id="student-contact-input"
                type="text"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                aria-invalid={Boolean(errorMsg)}
                placeholder="017XXXXXXXX or you@gmail.com"
                value={contactInput}
                onChange={(e) => setContactInput(e.target.value)}
                className="si-input"
              />
              <span className="si-help">
                Must match what you entered when you registered.
              </span>
            </div>

            {errorMsg && (
              <div role="alert" className="si-error-box flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Error: {errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="si-btn w-full"
            >
              <span>{loading ? "Checking" : "Confirm Check-In"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="border-t border-[var(--si-line)] pt-4 text-[0.9375rem] text-[#D9C08A]">
            Not on the guest list yet?{" "}
            <Link
              href="/roll-call"
              onClick={onClose}
              className="si-link inline-flex min-h-[44px] items-center font-semibold"
            >
              Count me in first
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

export function StudentLoginModal() {
  const {
    settings,
    loginModalOpen,
    loginModalReason,
    loginModalMode,
    studentSession,
    closeLoginModal,
    logoutStudent,
  } = useStageExperience();

  const venueName =
    settings?.venue ?? "IBA Courtyard & Auditorium, University of Dhaka";
  const locationUrl = getVenueMapUrl(venueName, settings?.venue_map_url);
  const directionsUrl = getVenueDirectionsUrl(
    venueName,
    settings?.venue_map_url
  );

  useEffect(() => {
    if (!loginModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLoginModal();
    };
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [loginModalOpen, closeLoginModal]);

  if (!loginModalOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="si-menu-fade fixed inset-0 z-[70] flex items-center justify-center overscroll-contain bg-[#100D09]/88 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeLoginModal();
      }}
    >
      <div className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-5 [box-shadow:var(--si-glow)] sm:p-8">
        <button
          type="button"
          onClick={closeLoginModal}
          aria-label="Close dialog"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#100D09] text-[#D9C08A] transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {studentSession ? (
          <div className="space-y-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-[4px] border border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400]">
              <UserCheck className="h-6 w-6" />
            </div>
            <div className="space-y-1.5 pr-12">
              <p className="si-label text-[#FEB400]">Checked in</p>
              <h2
                id="student-modal-heading"
                className="si-h2 break-words text-white"
              >
                {studentSession.fullName}
              </h2>
              <p className="si-meta break-all">
                {studentSession.batchNumber} &middot; Roll{" "}
                {studentSession.rollNumber}
                {studentSession.bringingPlusOne === true
                  ? " · Bringing +1"
                  : studentSession.bringingPlusOne === false
                    ? " · No +1"
                    : ""}{" "}
                &middot; {studentSession.contact}
              </p>
              <p className="si-small pt-1 text-white/90">
                Your live requests, playlist pick, and upvotes stay linked to
                your registration.
              </p>
            </div>
            <div className="space-y-2.5 rounded-[4px] border border-[var(--si-line)] bg-[#100D09] p-3.5">
              <div className="flex items-center gap-2 text-[0.875rem] font-semibold text-white">
                <MapPin className="h-4 w-4 shrink-0 text-[#FEB400]" />
                <span className="truncate">{venueName}</span>
              </div>
              <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                <a
                  href={locationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3 text-[0.8125rem] font-semibold text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#FEB400]" />
                  <span>Open Location</span>
                </a>
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3 text-[0.8125rem] font-semibold text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400]"
                >
                  <Navigation className="h-3.5 w-3.5 text-[#FEB400]" />
                  <span>Get Directions</span>
                </a>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <Link
                href="/roll-call?update=1"
                onClick={closeLoginModal}
                className="si-btn w-full"
              >
                <Pencil className="h-4 w-4" />
                <span>Update My Details</span>
              </Link>
              <button
                type="button"
                onClick={() => logoutStudent()}
                className="si-btn si-btn--line w-full"
              >
                <LogOut className="h-4 w-4" />
                <span>Not You? Change Person</span>
              </button>
            </div>
          </div>
        ) : (
          <UnverifiedModalBody
            key={`${loginModalMode}-${loginModalReason ?? ""}`}
            initialConfirmOpen={loginModalMode === "confirm"}
            reason={loginModalReason}
            onClose={closeLoginModal}
          />
        )}
      </div>
    </div>,
    document.body
  );
}
