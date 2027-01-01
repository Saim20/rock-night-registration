"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, UserCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useStageExperience } from "@/components/StageExperienceProvider";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/bands", label: "Bands" },
  { href: "/requests", label: "Live Requests" },
  { href: "/playlist", label: "Playlist" },
  { href: "/roll-call", label: "Register" },
  { href: "/amp", label: "Stage Amp" },
];

export function Navbar() {
  const pathname = usePathname();
  // Store the pathname on which the menu was opened so route changes close it automatically
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const { studentSession, openLoginModal } = useStageExperience();

  const mobileOpen = openedPath === pathname;
  const onRegisterPage = pathname === "/roll-call";

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock page scroll and support Escape key while full-screen mobile menu is open
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenedPath(null);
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
  }, [mobileOpen]);

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    if (href === "/bands") {
      return pathname.startsWith("/bands") || pathname.startsWith("/songs");
    }
    return pathname.startsWith(href);
  }

  const mobileMenuPortal =
    mobileOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            className="si-menu-fade fixed inset-0 z-[60] flex h-dvh w-full flex-col overscroll-contain bg-[#100D09] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] lg:hidden"
          >
            <div className="si-container flex h-16 shrink-0 items-center justify-between border-b border-[var(--si-line)]">
              <span className="si-label text-[#FEB400]">Navigation</span>

              <button
                type="button"
                onClick={() => setOpenedPath(null)}
                aria-label="Close menu"
                className="si-label inline-flex min-h-[44px] cursor-pointer select-none items-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3.5 text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400] active:scale-[0.98]"
              >
                <X className="h-4 w-4" />
                <span>Close</span>
              </button>
            </div>

            <div className="si-container flex flex-1 flex-col justify-between overflow-y-auto overscroll-contain py-6 pb-8">
              <nav
                aria-label="Mobile navigation"
                className="flex flex-col gap-1.5"
              >
                {NAV_ITEMS.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpenedPath(null)}
                      aria-current={active ? "page" : undefined}
                      className={`si-h1 inline-flex min-h-[52px] items-center gap-3 py-2 transition-colors duration-[140ms] ${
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

              <div className="mt-6 border-t border-[var(--si-line)] pt-5">
                {studentSession ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenedPath(null);
                      openLoginModal();
                    }}
                    className="si-link inline-flex min-h-[48px] cursor-pointer items-center gap-2 text-[0.9375rem] font-semibold"
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>
                      Checked in: {studentSession.fullName.split(" ")[0]} (
                      {studentSession.batchNumber})
                    </span>
                  </button>
                ) : (
                  <Link
                    href="/roll-call"
                    onClick={() => setOpenedPath(null)}
                    className="si-btn w-full"
                  >
                    <span>Count Me In</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <header
        className={`sticky top-0 z-40 border-b border-[var(--si-line)] bg-[#100D09]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md transition-[height] duration-[240ms] [transition-timing-function:cubic-bezier(.2,.7,.2,1)] ${
          scrolled ? "h-16" : "h-16 sm:h-20"
        }`}
      >
        <div className="si-container flex h-full items-center justify-between gap-2.5 sm:gap-4">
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

          {/* Right Controls: Count Me In CTA (unregistered) OR Checked-In Badge + Mobile Menu */}
          <div className="flex shrink-0 items-center gap-2">
            {studentSession ? (
              <button
                type="button"
                onClick={() => openLoginModal()}
                aria-label={`Checked in as ${studentSession.fullName}, ${studentSession.batchNumber} Roll ${studentSession.rollNumber}`}
                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[4px] border border-[#FEB400] bg-[#FEB400]/15 px-2.5 text-[0.875rem] font-semibold text-[#FEB400] transition-colors duration-[140ms] hover:bg-[#FEB400]/25 sm:gap-2 sm:px-3"
              >
                <UserCheck className="h-4 w-4 shrink-0" />
                <span className="max-w-[88px] truncate sm:max-w-[130px]">
                  {studentSession.fullName.split(" ")[0]} &middot;{" "}
                  {studentSession.batchNumber}
                </span>
              </button>
            ) : (
              !onRegisterPage && (
                <Link
                  href="/roll-call"
                  className="si-btn !min-h-[44px] whitespace-nowrap !px-3 !text-[0.875rem] sm:!px-4 sm:!text-[0.9375rem]"
                >
                  <span>Count Me In</span>
                  <ArrowRight className="hidden h-4 w-4 sm:inline" />
                </Link>
              )
            )}

            {/* Mobile Menu Button (right side, Camel label + icon, min 44px) */}
            <button
              type="button"
              onClick={() => setOpenedPath(mobileOpen ? null : pathname)}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              className="si-label inline-flex min-h-[44px] shrink-0 cursor-pointer select-none items-center justify-center gap-1.5 rounded-[4px] border border-[var(--si-line-strong)] bg-[#1C160E] px-3 text-white transition-colors duration-[140ms] hover:border-[#FEB400] hover:text-[#FEB400] active:scale-[0.98] active:border-[#FEB400] active:text-[#FEB400] lg:hidden"
            >
              <Menu className="h-4 w-4 shrink-0 text-[#FEB400]" />
              <span>Menu</span>
            </button>
          </div>
        </div>
      </header>

      {mobileMenuPortal}
    </>
  );
}
