import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="si-container flex flex-1 flex-col items-center justify-center py-16 text-center">
      <div className="w-full max-w-lg space-y-6 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-8 sm:p-10">
        <p className="si-label text-[#FEB400]">404 &middot; Off Stage</p>
        <h1 className="si-h1 text-white">
          Page <span className="si-key">not found</span>
        </h1>
        <p className="si-body mx-auto max-w-[42ch] text-[#D9C08A]">
          This track or band page isn&apos;t on the setlist. Head back to the
          main stage to check in or browse the lineup.
        </p>
        <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
          <Link href="/" className="si-btn w-full sm:w-auto">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
          <Link href="/bands" className="si-btn si-btn--line w-full sm:w-auto">
            <span>See Lineup</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
