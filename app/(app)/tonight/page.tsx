import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { RatingForm } from "@/components/ratings/rating-form";
import { today } from "@/lib/clock";
import { requireMember } from "@/lib/data/access";
import { getMealToRate } from "@/lib/data/ratings";
import { formatLongDate, isIsoDate, WEEKDAY_LABELS, weekdayOf } from "@/lib/dates";

export const metadata: Metadata = { title: "Rate dinner" };

export default async function TonightPage({ searchParams }: PageProps<"/tonight">) {
  const access = await requireMember();
  const { date: requested } = await searchParams;
  const currentDay = await today();
  const date =
    typeof requested === "string" && isIsoDate(requested) && requested <= currentDay ? requested : currentDay;
  const meal = await getMealToRate(access, date, currentDay);

  if (meal === null) {
    return (
      <>
        <PageHeader eyebrow={`${formatLongDate(date)} · dinner`} title="Nothing to rate tonight" />
        <EmptyState title="No dinner planned for this night">
          <p>Ratings appear here once a locked plan covers the night.</p>
          <Link href="/week" className="font-semibold">
            See this week
          </Link>
        </EmptyState>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-2 flex-col gap-6">
        <PageHeader
          eyebrow={`${formatLongDate(date)} · ${meal.isLeftovers ? "leftovers" : "dinner"}`}
          title={`How was the ${meal.title}?`}
          subtitle="One tap each. It takes 10 seconds and shapes next week's plan."
        />
        {meal.conflict === null ? null : (
          <p
            role="alert"
            data-testid="tonight-conflict"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-semibold text-destructive"
          >
            {meal.conflict} Cook something else tonight.{" "}
            <Link href="/week" className="underline">
              Change it on this week&apos;s page
            </Link>
          </p>
        )}
        <RatingForm meal={meal} />
      </div>
      <aside className="min-w-0 flex-1">
        <Panel title="This week so far">
          {meal.weekSoFar.length === 0 ? (
            <p className="text-sm text-muted-foreground">This is the first dinner of the week.</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {meal.weekSoFar.map((earlier) => (
                <li key={earlier.date} className="flex flex-col gap-0.5 border-b pb-2.5 last:border-b-0">
                  <span className="text-sm text-muted-foreground">
                    {WEEKDAY_LABELS[weekdayOf(earlier.date)]}
                  </span>
                  <span className="font-semibold">{earlier.title}</span>
                  <span className="text-sm">{earlier.summary ?? "Not rated yet"}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">
            Favourites come back more often. Meals marked &quot;Not again&quot; leave the rotation.
          </p>
        </Panel>
      </aside>
    </div>
  );
}
