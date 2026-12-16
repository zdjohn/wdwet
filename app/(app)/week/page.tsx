import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page";
import { LeaveNightOpen, LockThisWeekAgain, SwapThisWeek } from "@/components/plan/week-actions";
import { today } from "@/lib/clock";
import { requireMember } from "@/lib/data/access";
import { getWeek } from "@/lib/data/ratings";
import { formatDayMonth, formatWeekRange, startOfWeek, WEEKDAY_LABELS, weekdayOf } from "@/lib/dates";

export const metadata: Metadata = { title: "This week" };

export default async function WeekPage() {
  const access = await requireMember();
  const currentDay = await today();
  const week = await getWeek(access, currentDay);

  if (week === null) {
    return (
      <>
        <PageHeader title="This week" subtitle={formatWeekRange(startOfWeek(currentDay))} />
        <EmptyState title="No locked plan for this week">
          <p>Plan next week now, and it shows up here on Monday with a link to rate each dinner.</p>
          <Link href="/plan/next/check-in" className="font-semibold">
            Plan next week
          </Link>
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader title="This week" subtitle={formatWeekRange(week.weekStart)} />
      {week.needsLock ? (
        <div className="flex flex-col gap-3 rounded-xl bg-highlight px-4 py-3 text-highlight-foreground">
          <p role="status" className="font-medium">
            This week&apos;s plan changed. Swap any flagged dinner that is still ahead, then lock the week
            again so shopping and prep match.
          </p>
          <LockThisWeekAgain weekStart={week.weekStart} />
        </div>
      ) : null}
      <section aria-label="This week's dinners" className="overflow-hidden rounded-2xl border bg-card">
        <ul>
          {week.nights.map((night) => (
            <li
              key={night.date}
              data-testid="week-night"
              data-date={night.date}
              aria-current={night.date === currentDay ? "date" : undefined}
              className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-4 py-4 last:border-b-0 aria-[current=date]:bg-accent sm:px-6"
            >
              <div className="w-14 shrink-0">
                <div className="font-semibold">{WEEKDAY_LABELS[weekdayOf(night.date)]}</div>
                <div className="text-sm text-muted-foreground">{formatDayMonth(night.date)}</div>
              </div>
              <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
                <h2 className="font-sans text-lg font-semibold">
                  {night.kind === "unfilled"
                    ? "Nothing planned"
                    : night.kind === "leftovers"
                      ? `Leftovers: ${night.title}`
                      : night.title}
                </h2>
                {night.conflict === null ? null : (
                  <p
                    role="alert"
                    data-testid="night-conflict"
                    className="text-sm font-semibold text-destructive"
                  >
                    {night.conflict} Cook something else that night.
                  </p>
                )}
                <div className="text-sm text-muted-foreground">
                  {night.ratingSummary ?? (night.kind === "cook" ? `${night.minutes} min` : "No cooking")}
                </div>
              </div>
              {night.ahead && (night.conflict !== null || night.kind === "unfilled") ? (
                <div className="flex gap-2">
                  {night.swappable ? (
                    <SwapThisWeek
                      weekStart={week.weekStart}
                      date={night.date}
                      dayLabel={WEEKDAY_LABELS[weekdayOf(night.date)]}
                    />
                  ) : null}
                  {night.conflict === null ? null : (
                    <LeaveNightOpen
                      weekStart={week.weekStart}
                      date={night.date}
                      dayLabel={WEEKDAY_LABELS[weekdayOf(night.date)]}
                    />
                  )}
                </div>
              ) : null}
              {night.rateable ? (
                <Link
                  href={`/tonight?date=${night.date}`}
                  className="flex min-h-11 items-center rounded-lg border border-input bg-card px-4 font-medium text-foreground no-underline"
                  aria-label={`${night.ratingSummary === null ? "Rate" : "Change rating for"} ${WEEKDAY_LABELS[weekdayOf(night.date)]}'s dinner`}
                >
                  {night.ratingSummary === null ? "Rate" : "Change rating"}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
