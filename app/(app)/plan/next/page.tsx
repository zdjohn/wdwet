import type { Metadata } from "next";
import Link from "next/link";
import { Chip, EmptyState, PageHeader, StepBadge } from "@/components/page";
import { NightActions, PlanFooterActions } from "@/components/plan/night-actions";
import { today } from "@/lib/clock";
import { requireMember } from "@/lib/data/access";
import { getPlanView, type PlanNightView } from "@/lib/data/plans";
import {
  formatDayMonth,
  formatWeekRange,
  nextWeekStart,
  WEEKDAY_LABELS,
  WEEKDAY_NAMES,
  weekdayOf,
} from "@/lib/dates";

export const metadata: Metadata = { title: "Next week's plan" };

function joinWords(words: readonly string[]): string {
  return words.length <= 1
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function nightMeta(night: PlanNightView): string {
  if (night.kind === "leftovers") {
    return "No cooking";
  }
  const parts = [`${night.minutes} min`];
  if (night.cookName !== null) {
    parts.push(`${night.cookName} cooks`);
  }
  parts.push(`serves ${night.servings}`);
  return parts.join(" · ");
}

export default async function NextPlanPage() {
  const access = await requireMember();
  const weekStart = nextWeekStart(await today());
  const plan = await getPlanView(access, weekStart);

  if (plan === null) {
    return (
      <>
        <PageHeader title="Next week's plan" subtitle={formatWeekRange(weekStart)} />
        <EmptyState title="No plan yet">
          <p>Tell us who&apos;s home and what&apos;s in the pantry, and we&apos;ll build the week.</p>
          <Link href="/plan/next/check-in" className="font-semibold">
            Start the check-in
          </Link>
        </EmptyState>
      </>
    );
  }

  const cookedCount = plan.nights.filter((night) => night.kind === "cook").length;
  const leftoversCount = plan.nights.filter((night) => night.kind === "leftovers").length;
  const conflictCount = plan.nights.filter((night) => night.conflict !== null).length;
  const unfilledCount = plan.nights.filter((night) => night.kind === "unfilled").length;

  return (
    <>
      <PageHeader
        title="Next week's plan"
        subtitle={`${formatWeekRange(weekStart)} · ${plan.status}`}
        aside={<StepBadge>Step 2 of 2</StepBadge>}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4">
          <div className="text-sm text-muted-foreground">Dinners</div>
          <div className="text-lg font-semibold" data-testid="dinner-summary">
            {cookedCount} cooked · {leftoversCount} leftovers
            {unfilledCount === 0 ? "" : ` · ${unfilledCount} open`}
          </div>
        </div>
        <div className="rounded-2xl border border-primary bg-accent p-4">
          <div className="text-sm text-accent-foreground">Food rules</div>
          <div className="text-lg font-semibold text-accent-foreground" data-testid="rule-summary">
            {plan.hardRules.length === 0
              ? "No food rules set"
              : conflictCount === 0
                ? "Every dinner fits your food rules"
                : `${conflictCount} ${conflictCount === 1 ? "dinner needs" : "dinners need"} attention`}
          </div>
          {plan.hardRules.length === 0 ? null : (
            <div className="text-sm text-accent-foreground" data-testid="rule-list">
              Checked against {joinWords(plan.hardRules)}. Still check labels on packaged food.
            </div>
          )}
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <div className="text-sm text-muted-foreground">Estimated cost</div>
          <div className="text-lg font-semibold">
            {plan.budget === null
              ? `$${Math.round(plan.estCost)}`
              : `$${Math.round(plan.estCost)} of $${Math.round(plan.budget)}`}
          </div>
        </div>
      </div>

      <section aria-label="Dinners" className="overflow-hidden rounded-2xl border bg-card">
        <ul>
          {plan.nights.map((night) => {
            const weekday = weekdayOf(night.date);
            return (
              <li
                key={night.date}
                data-testid="plan-night"
                data-date={night.date}
                data-kind={night.kind}
                data-recipe={night.recipeId ?? ""}
                className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b px-4 py-4 last:border-b-0 sm:px-6"
              >
                <div className="w-14 shrink-0">
                  <div className="font-semibold">{WEEKDAY_LABELS[weekday]}</div>
                  <div className="text-sm text-muted-foreground">{formatDayMonth(night.date)}</div>
                </div>
                <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5">
                  {night.kind === "unfilled" ? (
                    <>
                      <h3 className="text-lg font-semibold">Nothing planned</h3>
                      <p
                        role="status"
                        className="text-sm font-medium text-destructive"
                        data-testid="night-message"
                      >
                        {night.message}
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="text-lg font-semibold" data-testid="night-title">
                        {night.kind === "leftovers" ? "Leftovers night" : night.title}
                      </h3>
                      <div className="text-sm text-muted-foreground">{nightMeta(night)}</div>
                      {night.conflict === null ? null : (
                        <p
                          role="alert"
                          data-testid="night-conflict"
                          className="text-sm font-semibold text-destructive"
                        >
                          {night.conflict} Swap it before you lock the plan.
                        </p>
                      )}
                      <ul
                        aria-label={`Why this meal on ${WEEKDAY_NAMES[weekday]}`}
                        className="flex flex-wrap gap-1.5"
                      >
                        {night.reasons.map((reason) => (
                          <li key={reason} data-testid="night-reason">
                            <Chip>{reason}</Chip>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
                {night.kind === "leftovers" ? null : (
                  <NightActions
                    weekStart={weekStart}
                    date={night.date}
                    dayName={WEEKDAY_NAMES[weekday]}
                    locked={night.kind === "cook" && night.locked}
                    canLock={night.kind === "cook"}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/plan/next/check-in" className="flex min-h-11 items-center">
          Back to check-in
        </Link>
        <PlanFooterActions weekStart={weekStart} locked={plan.status === "locked"} />
      </div>
    </>
  );
}
