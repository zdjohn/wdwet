import type { Metadata } from "next";
import Link from "next/link";
import { toggleTaskAction } from "@/app/actions/shopping";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { TickRow } from "@/components/shopping/tick";
import { requireMember } from "@/lib/data/access";
import { getPrep } from "@/lib/data/shopping";
import { formatLongDate, formatWeekRange } from "@/lib/dates";

export const metadata: Metadata = { title: "Prep" };

export default async function PrepPage() {
  const access = await requireMember();
  const prep = await getPrep(access);
  if (prep === null) {
    return (
      <>
        <PageHeader title="Prep" />
        <EmptyState title="No prep list yet">
          <p>Lock next week&apos;s plan and the weekend and night-before jobs appear here.</p>
          <Link href="/plan/next" className="font-semibold">
            Go to next week&apos;s plan
          </Link>
        </EmptyState>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Prep" subtitle={`For ${formatWeekRange(prep.weekStart)}`} />
      {prep.planChanged ? (
        <p role="status" className="rounded-xl bg-highlight px-4 py-3 font-medium text-highlight-foreground">
          The plan changed after this list was made.{" "}
          <Link href={prep.fixAt} className="font-semibold text-highlight-foreground underline">
            Lock it again
          </Link>{" "}
          to update the prep.
        </p>
      ) : null}
      {prep.groups.length === 0 ? (
        <p className="text-muted-foreground">
          Nothing to prep ahead this week. Every dinner is cook-on-the-night.
        </p>
      ) : null}
      {prep.groups.map((group) => (
        <Panel
          key={`${group.dueAt}-${group.timing}`}
          title={`${group.timing === "weekend" ? "Weekend prep" : "The night before"} · ${formatLongDate(group.dueAt)}`}
        >
          <div data-testid="prep-group" data-due={group.dueAt} data-timing={group.timing}>
            {group.tasks.map((task) => (
              <div key={task.id} data-testid="prep-task" data-meal={task.mealTitle}>
                <TickRow action={toggleTaskAction} id={task.id} checked={task.done} label={task.description}>
                  <span className="font-medium">{task.description}</span>{" "}
                  <span className="text-sm text-muted-foreground">
                    · for {task.mealDay}&apos;s {task.mealTitle}
                  </span>
                </TickRow>
              </div>
            ))}
          </div>
        </Panel>
      ))}
      {prep.mealsWithoutPrep.length === 0 ? null : (
        <p className="text-sm text-muted-foreground">
          No prep needed for: {prep.mealsWithoutPrep.join(", ")}.
        </p>
      )}
    </>
  );
}
