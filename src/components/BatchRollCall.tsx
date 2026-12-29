"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock, Users } from "lucide-react";
import type {
  AttendanceRollcall,
  RecentCheckin,
} from "@/lib/supabase/database.types";
import { formatRelativeTime } from "@/lib/utils";
import { useStageExperience } from "@/components/StageExperienceProvider";

type Props = {
  rollcall: AttendanceRollcall[];
  recentCheckins: RecentCheckin[];
};

export function BatchRollCall({ rollcall, recentCheckins }: Props) {
  const { studentSession } = useStageExperience();
  const totalGoing = rollcall.reduce((acc, r) => acc + r.attendee_count, 0);

  // Unranked: sort naturally by batch label (BBA 31, BBA 32, BBA 33...)
  const sortedBatches = [...rollcall].sort((a, b) =>
    a.batch_number.localeCompare(b.batch_number, undefined, { numeric: true })
  );

  return (
    <div className="si-container max-w-5xl space-y-10 py-10 pb-16 sm:py-14 sm:pb-20">
      {/* Crowd Summary Header */}
      <header className="flex flex-col items-start justify-between gap-6 rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 sm:flex-row sm:items-center sm:p-10">
        <div className="space-y-4">
          <span className="si-label inline-flex items-center gap-2 text-[#FEB400]">
            <Users className="h-4 w-4" />
            <span>IBA Roll Call</span>
          </span>
          <h1 className="si-h1 text-white">
            Who&apos;s <span className="si-key">going?</span>
          </h1>
          {studentSession ? (
            <div className="inline-flex items-center gap-2 text-[0.9375rem] font-semibold text-[#7ED99A]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                You&apos;re on the list ({studentSession.batchNumber})
              </span>
            </div>
          ) : (
            <div className="pt-1">
              <Link href="/" className="si-btn w-full sm:w-auto">
                <span>Add Yourself</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>

        <div className="w-full rounded-[4px] border border-[#FEB400] bg-[#100D09] px-8 py-6 text-center sm:w-auto sm:min-w-[200px]">
          <div className="si-num text-5xl leading-none text-[#FEB400] sm:text-6xl">
            {totalGoing}
          </div>
          <div className="si-label mt-2 text-white">Going Together</div>
        </div>
      </header>

      {/* Unranked Batch Turnout + Recent Check-ins */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7">
          <h2 className="si-h2 text-white">
            IBA <span className="si-key">batches</span>
          </h2>

          {sortedBatches.length === 0 ? (
            <div className="rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-10 text-center">
              <p className="si-h3 text-white">Roll call is open</p>
              <p className="si-body mt-2 text-[#D9C08A]">
                Check in to kick off the IBA crowd list.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {sortedBatches.map((row) => (
                <div
                  key={row.batch_number}
                  className="si-card si-card--interactive flex-row items-center justify-between gap-4 px-6 py-5"
                >
                  <span className="si-h2 min-w-0 break-words text-white">
                    {row.batch_number}
                  </span>
                  <div className="shrink-0 text-right">
                    <div className="si-h2 si-num leading-none text-[#FEB400]">
                      {row.attendee_count}
                    </div>
                    <div className="si-small mt-1 text-[0.8125rem]">
                      {row.attendee_count === 1 ? "student" : "students"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Check-ins */}
        <section className="flex flex-col justify-between rounded-[4px] border border-[var(--si-line)] bg-[#1C160E] p-6 lg:col-span-5">
          <div>
            <h2 className="si-h3 text-white">
              Recent <span className="si-key">check-ins</span>
            </h2>
            <div className="mt-4 space-y-2.5">
              {recentCheckins.length === 0 ? (
                <p className="si-body py-8 text-center text-[#D9C08A]">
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
                      <span className="si-label rounded-[4px] bg-[#FEB400]/15 px-2 py-0.5 text-[11px] text-[#FEB400]">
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

          <div className="mt-6 flex items-center gap-2 border-t border-[var(--si-line)] pt-4 text-[0.875rem] text-[#D9C08A]">
            <Lock className="h-4 w-4 shrink-0 text-[#7ED99A]" />
            <span>First names and batch counts only. Contacts stay private.</span>
          </div>
        </section>
      </div>
    </div>
  );
}
