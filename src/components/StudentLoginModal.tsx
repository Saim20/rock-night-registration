"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Hash, LogOut, UserCheck, X } from "lucide-react";
import { useStageExperience } from "@/components/StageExperienceProvider";

export function StudentLoginModal() {
  const {
    loginModalOpen,
    loginModalReason,
    studentSession,
    closeLoginModal,
    loginWithCredentials,
    logoutStudent,
  } = useStageExperience();

  const [rollInput, setRollInput] = useState("");
  const [contactInput, setContactInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!loginModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLoginModal();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [loginModalOpen, closeLoginModal]);

  if (!loginModalOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await loginWithCredentials(rollInput, contactInput);
      if (!res.ok) {
        setErrorMsg(
          res.error ??
            "Roll number and phone/email did not match. Register on the Roll Call page first."
        );
        return;
      }
      setRollInput("");
      setContactInput("");
      closeLoginModal();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="si-menu-fade fixed inset-0 z-50 flex items-center justify-center bg-[#100D09]/88 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeLoginModal();
      }}
    >
      <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[4px] border border-[#FEB400] bg-[#1C160E] p-6 [box-shadow:var(--si-glow)] sm:p-8">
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
              <h2 id="student-modal-heading" className="si-h2 break-words text-white">
                {studentSession.fullName}
              </h2>
              <p className="si-meta break-all">
                {studentSession.batchNumber} &middot; Roll{" "}
                {studentSession.rollNumber} &middot; {studentSession.contact}
              </p>
              <p className="si-small pt-1 text-white/90">
                Your requests and upvotes stay linked to your registration.
              </p>
            </div>
            <div className="flex flex-col gap-3 pt-2">
              <button
                type="button"
                onClick={closeLoginModal}
                className="si-btn w-full"
              >
                Continue
              </button>
              <button
                type="button"
                onClick={() => logoutStudent()}
                className="si-btn si-btn--line w-full"
              >
                <LogOut className="h-4 w-4" />
                <span>Switch Account</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2 pr-12">
              <span className="si-label inline-flex items-center gap-1.5 text-[#FEB400]">
                <Hash className="h-3.5 w-3.5" />
                <span>IBA Check-In</span>
              </span>
              <h2 id="student-modal-heading" className="si-h2 text-white">
                Enter your <span className="si-key">roll &amp; contact</span>
              </h2>
              <p className="si-small">
                {loginModalReason ||
                  "Use the same roll number and phone or email you registered with so your song requests and upvotes stay linked to you."}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="si-field">
                <label htmlFor="student-roll-input">Roll number</label>
                <input
                  id="student-roll-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={5}
                  autoFocus
                  required
                  aria-invalid={Boolean(errorMsg)}
                  placeholder="e.g. 15 or 112"
                  value={rollInput}
                  onChange={(e) =>
                    setRollInput(e.target.value.replace(/\D/g, ""))
                  }
                  className="si-input"
                />
              </div>

              <div className="si-field">
                <label htmlFor="student-contact-input">Phone or email</label>
                <input
                  id="student-contact-input"
                  type="text"
                  required
                  aria-invalid={Boolean(errorMsg)}
                  placeholder="017XXXXXXXX or you@gmail.com"
                  value={contactInput}
                  onChange={(e) => setContactInput(e.target.value)}
                  className="si-input"
                />
                <span className="si-help">
                  Both must match what you entered on the Roll Call page.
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
                <span>{loading ? "Checking" : "Sign In"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="border-t border-[var(--si-line)] pt-4 text-[0.9375rem] text-[#D9C08A]">
              Not on the guest list yet?{" "}
              <Link
                href="/roll-call"
                onClick={closeLoginModal}
                className="si-link inline-flex min-h-[44px] items-center font-semibold"
              >
                Count me in first
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
