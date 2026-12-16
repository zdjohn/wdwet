import type { Metadata } from "next";
import Link from "next/link";
import { removeEventAction, removePantryItemAction } from "@/app/actions/plan";
import { RemoveButton } from "@/components/household/remove-button";
import { Chip, PageHeader, Panel, StepBadge } from "@/components/page";
import {
  AddEventForm,
  AddPantryForm,
  AttendanceGrid,
  CHECK_IN_FORM_ID,
  CheckInForm,
} from "@/components/plan/check-in-forms";
import { today } from "@/lib/clock";
import { requireMember } from "@/lib/data/access";
import { getCheckIn } from "@/lib/data/check-in";
import { formatWeekRange, nextWeekStart, WEEKDAY_LABELS, weekdayOf } from "@/lib/dates";

export const metadata: Metadata = { title: "Plan next week" };

export default async function CheckInPage() {
  const access = await requireMember();
  const view = await getCheckIn(access, nextWeekStart(await today()));
  return (
    <>
      <PageHeader
        title="Plan next week"
        subtitle={`${formatWeekRange(view.weekStart)} · about 2 minutes`}
        aside={<StepBadge>Step 1 of 2</StepBadge>}
      />

      {view.hasPlan ? (
        <p data-testid="existing-plan" className="rounded-lg border bg-card p-3 text-sm">
          You already built a plan for this week.{" "}
          <Link href="/plan/next" className="font-semibold underline">
            Open the plan
          </Link>{" "}
          to keep it as it is. Building again picks new dinners for every night you haven&apos;t locked.
        </p>
      ) : null}

      <Panel title="Who's home for dinner?" hint="Tap a night to change it">
        <AttendanceGrid view={view} />
      </Panel>

      <Panel title="Anything different this week?">
        {view.events.length === 0 ? null : (
          <ul className="flex flex-wrap gap-2">
            {view.events.map((event) => (
              <li key={event.id} data-testid="event-chip">
                <Chip>
                  <span>
                    {WEEKDAY_LABELS[weekdayOf(event.date)]} · {event.label}
                    {event.portions === null ? "" : ` (+${event.portions})`}
                  </span>
                  <RemoveButton action={removeEventAction} id={event.id} label={`Remove ${event.label}`} />
                </Chip>
              </li>
            ))}
          </ul>
        )}
        <AddEventForm view={view} />
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title="Use up first" hint="From your pantry">
          {view.pantry.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing in your pantry yet. Add what you already have and we&apos;ll leave it off the shopping
              list.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {view.pantry.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2"
                  data-testid="pantry-item"
                >
                  <label className="flex min-h-11 items-center gap-2.5">
                    <input
                      type="checkbox"
                      form={CHECK_IN_FORM_ID}
                      name="useFirst"
                      value={item.id}
                      defaultChecked={item.useFirst}
                      className="size-5 accent-primary"
                    />
                    {item.name} · {item.qty} {item.unit}
                  </label>
                  <RemoveButton
                    action={removePantryItemAction}
                    id={item.id}
                    label={`Remove ${item.name} from pantry`}
                  />
                </li>
              ))}
            </ul>
          )}
          <AddPantryForm view={view} />
        </Panel>
        <Panel title="Budget and requests">
          <CheckInForm view={view} />
        </Panel>
      </div>
    </>
  );
}
