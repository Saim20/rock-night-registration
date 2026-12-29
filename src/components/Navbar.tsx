"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Flame,
  Lightbulb,
  UserCheck,
  UserCircle2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useStageExperience } from "@/components/StageExperienceProvider";

const NAV_ITEMS = [
  { href: "/", label: "Join" },
  { href: "/bands", label: "Bands" },
  { href: "/requests", label: "Live Requests" },
  { href: "/playlist", label: "Playlist" },
  { href: "/roll-call", label: "Roll Call" },
  { href: "/amp", label: "Amp" },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const {
    stageLightsOn,
    lightersUp,
    studentSession,
    toggleStageLights,
    toggleLightersUp,
    openLoginModal,
  } = useStageExperience();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll and support Escape key when full-screen mobile menu is open
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    if (href === "/bands") {
      return pathname.startsWith("/bands") || pathname.startsWith("/songs");
    }
    return pathname.startsWith(href);
  }

  return (
    <>
      <header
        className={`sticky top-0 z-40 border-b border-[var(--si-line)] bg-[#100D09]/95 backdrop-blur-md transition-[height] duration-[240ms] [transition-timing-function:cubic-bezier(.2,.7,.2,1)] ${
          scrolled ? "h-16" : "h-20"
        }`}
      >
        <div className="si-container flex h-full items-center justify-between gap-3 sm:gap-4">
          {/* Mobile Active Section Label (no logo in navbar) */}
          <span className="si-label min-w-0 truncate text-[#FEB400] lg:hidden">
            {pathname.startsWith("/admin")
              ? "Admin"
              : (NAV_ITEMS.find((item) => isActive(item.href))?.label ??
                "Rock Night")}
          </span>

          {/* Desktop Navigation — never relies on amber alone (uses amber + bottom underline) */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 lg:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex min-h-[44px] items-center whitespace-nowrap text-[0.9375rem] font-semibold transition-colors duration-[140ms] ${
                    active
                      ? "text-[#FEB400]"
                      : "text-white hover:text-[#FEB400]"
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-1.5 h-[2px] bg-[#FEB400]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: Identity, Stage Lights, Lighters, and Mobile Menu */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => openLoginModal()}
              aria-label={
                studentSession
                  ? `Checked in as ${studentSession.fullName}, ${studentSession.batchNumber}`
                  : "Sign in with registered phone or email"
              }
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-[4px] border px-3 text-[0.875rem] font-semibold transition-colors duration-[140ms] ${
                studentSession
                  ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400] hover:bg-[#FEB400]/25"
                  : "border-[var(--si-line-strong)] bg-[#1C160E] text-white hover:border-[#D9C08A]"
              }`}
            >
              {studentSession ? (
                <>
                  <UserCheck className="h-4 w-4 shrink-0" />
                  <span className="max-w-[110px] truncate">
                    {studentSession.fullName.split(" ")[0]} &middot;{" "}
                    {studentSession.batchNumber}
                  </span>
                </>
              ) : (
                <>
                  <UserCircle2 className="h-4 w-4 shrink-0 text-[#FEB400]" />
                  <span className="hidden sm:inline">Sign In</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleStageLights}
              title={stageLightsOn ? "Turn stage lights off" : "Turn stage lights on"}
              aria-label="Toggle stage lights"
              aria-pressed={stageLightsOn}
              className={`hidden h-11 w-11 items-center justify-center rounded-[4px] border transition-colors duration-[140ms] sm:inline-flex ${
                stageLightsOn
                  ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400]"
                  : "border-[var(--si-line-strong)] bg-[#1C160E] text-[#D9C08A] hover:border-[#D9C08A] hover:text-white"
              }`}
            >
              <Lightbulb className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleLightersUp}
              title={lightersUp ? "Lower lighters" : "Raise lighters"}
              aria-label="Toggle lighters up"
              aria-pressed={lightersUp}
              className={`hidden h-11 w-11 items-center justify-center rounded-[4px] border transition-colors duration-[140ms] sm:inline-flex ${
                lightersUp
                  ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400]"
                  : "border-[var(--si-line-strong)] bg-[#1C160E] text-[#D9C08A] hover:border-[#D9C08A] hover:text-white"
              }`}
            >
              <Flame className="h-4 w-4" />
            </button>

            {/* Mobile Menu Button (right side, Camel label, min 44px) */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              aria-expanded={mobileOpen}
              className="si-label inline-flex min-h-[44px] items-center justify-center rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3.5 text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400] lg:hidden"
            >
              Menu
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen Mobile Menu in Camel at H1 size, fade-in only (no slide) */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
          className="si-menu-fade fixed inset-0 z-50 flex flex-col bg-[#100D09] lg:hidden"
        >
          <div
            className={`si-container flex items-center justify-between border-b border-[var(--si-line)] ${
              scrolled ? "h-16" : "h-20"
            }`}
          >
            <span className="si-label text-[#FEB400]">Navigation</span>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              className="si-label inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3.5 text-white hover:border-[#FEB400] hover:text-[#FEB400]"
            >
              <X className="h-4 w-4" />
              <span>Close</span>
            </button>
          </div>

          <div className="si-container flex flex-1 flex-col justify-between overflow-y-auto py-8 pb-12">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-3">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`si-h1 inline-flex items-center gap-3 py-2 transition-colors duration-[140ms] ${
                      active
                        ? "text-[#FEB400] underline decoration-2 underline-offset-8"
                        : "text-white hover:text-[#FEB400]"
                    }`}
                  >
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-8 space-y-4 border-t border-[var(--si-line)] pt-6">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={toggleStageLights}
                  aria-pressed={stageLightsOn}
                  className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[4px] border px-3 text-sm font-semibold ${
                    stageLightsOn
                      ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400]"
                      : "border-[var(--si-line-strong)] bg-[#1C160E] text-[#D9C08A]"
                  }`}
                >
                  <Lightbulb className="h-4 w-4" />
                  <span>Lights {stageLightsOn ? "On" : "Off"}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleLightersUp}
                  aria-pressed={lightersUp}
                  className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[4px] border px-3 text-sm font-semibold ${
                    lightersUp
                      ? "border-[#FEB400] bg-[#FEB400]/15 text-[#FEB400]"
                      : "border-[var(--si-line-strong)] bg-[#1C160E] text-[#D9C08A]"
                  }`}
                >
                  <Flame className="h-4 w-4" />
                  <span>Lighters {lightersUp ? "On" : "Off"}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openLoginModal();
                  }}
                  className="si-link inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold"
                >
                  {studentSession ? (
                    <>
                      <UserCheck className="h-4 w-4" />
                      <span>
                        {studentSession.fullName.split(" ")[0]} (
                        {studentSession.batchNumber})
                      </span>
                    </>
                  ) : (
                    <>
                      <UserCircle2 className="h-4 w-4" />
                      <span>Student Sign In</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
