"use client";

import Link from "next/link";
import { addEventAction, addPantryItemAction, saveCheckInAction } from "@/app/actions/plan";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useFormAction } from "@/components/use-form-action";
import type { CheckInView } from "@/lib/data/check-in";
import { formatDayMonth, WEEKDAY_LABELS, WEEKDAY_NAMES, weekDates, weekdayOf } from "@/lib/dates";
import { fieldError } from "@/lib/forms";

export const CHECK_IN_FORM_ID = "check-in";

export function CheckInForm({ view }: { view: CheckInView }) {
  const { state, pending, formProps } = useFormAction(saveCheckInAction);
  const budgetError = fieldError(state, "budget");
  const requestsError = fieldError(state, "requests");
  return (
    <>
      <form id={CHECK_IN_FORM_ID} {...formProps}>
        <input type="hidden" name="week" value={view.weekStart} />
      </form>
      <div className="grid grid-cols-1 gap-4">
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          This week&apos;s budget (AUD)
          <Input
            form={CHECK_IN_FORM_ID}
            name="budget"
            inputMode="decimal"
            defaultValue={view.budget ?? ""}
            placeholder={
              view.householdBudget === null ? "No budget set" : `Same as usual ($${view.householdBudget})`
            }
            autoComplete="off"
            aria-invalid={budgetError !== undefined}
            aria-describedby={budgetError === undefined ? undefined : "budget-error"}
          />
          <FieldError id="budget-error" message={budgetError} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Requests
          <Textarea
            form={CHECK_IN_FORM_ID}
            name="requests"
            rows={2}
            defaultValue={view.requests}
            placeholder="e.g. Mia asked for tacos"
            aria-invalid={requestsError !== undefined}
            aria-describedby={requestsError === undefined ? "requests-hint" : "requests-hint requests-error"}
          />
          <span id="requests-hint" data-testid="requests-hint">
            Requests only add dinners you&apos;d like. To keep a food out, add a food rule on the{" "}
            <Link href="/family" className="font-semibold underline">
              Family page
            </Link>
            .
          </span>
          <FieldError id="requests-error" message={requestsError} />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-4">
        <FormMessage state={state} />
        <Button type="submit" size="lg" form={CHECK_IN_FORM_ID} disabled={pending}>
          {pending ? "Building…" : "Build next week's plan"}
        </Button>
      </div>
    </>
  );
}

export function AddEventForm({ view }: { view: CheckInView }) {
  const { state, pending, resetKey, formProps } = useFormAction(addEventAction);
  const labelError = fieldError(state, "label") ?? fieldError(state, "portions") ?? fieldError(state, "date");
  return (
    <form key={resetKey} {...formProps} aria-label="Add something different" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-32 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
          Day
          <NativeSelect name="date" defaultValue={view.weekStart}>
            {weekDates(view.weekStart).map((date) => (
              <NativeSelectOption key={date} value={date}>
                {WEEKDAY_LABELS[weekdayOf(date)]} {formatDayMonth(date)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-36 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
          Type
          <NativeSelect name="kind" defaultValue="note">
            <NativeSelectOption value="note">Note</NativeSelectOption>
            <NativeSelectOption value="guest">Guests for dinner</NativeSelectOption>
          </NativeSelect>
        </label>
        <label className="flex min-w-44 flex-2 flex-col gap-1.5 text-sm text-muted-foreground">
          What&apos;s different
          <Input name="label" placeholder="e.g. Grandma for dinner" autoComplete="off" />
        </label>
        <label className="flex w-28 flex-col gap-1.5 text-sm text-muted-foreground">
          Extra people
          <Input name="portions" inputMode="decimal" placeholder="0" autoComplete="off" />
        </label>
        <Button type="submit" variant="outline" disabled={pending}>
          + Add
        </Button>
      </div>
      <FieldError id="event-error" message={labelError} />
    </form>
  );
}

export function AddPantryForm({ view }: { view: CheckInView }) {
  const { state, pending, resetKey, formProps } = useFormAction(addPantryItemAction);
  const error = fieldError(state, "ingredientId") ?? fieldError(state, "qty");
  return (
    <form key={resetKey} {...formProps} aria-label="Add to pantry" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-40 flex-2 flex-col gap-1.5 text-sm text-muted-foreground">
          In your pantry
          <NativeSelect name="ingredientId" defaultValue="">
            <NativeSelectOption value="" disabled>
              Pick an ingredient
            </NativeSelectOption>
            {view.ingredients.map((ingredient) => (
              <NativeSelectOption key={ingredient.id} value={ingredient.id}>
                {ingredient.name} ({ingredient.unit})
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="flex w-28 flex-col gap-1.5 text-sm text-muted-foreground">
          Amount
          <Input name="qty" inputMode="decimal" autoComplete="off" />
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="useFirst" className="size-5 accent-primary" />
          Use up first
        </label>
        <Button type="submit" variant="outline" disabled={pending}>
          + Add
        </Button>
      </div>
      <FieldError id="pantry-error" message={error} />
    </form>
  );
}

export function AttendanceGrid({ view }: { view: CheckInView }) {
  const dates = weekDates(view.weekStart);
  const away = new Set(view.away);
  return (
    <div
      role="grid"
      aria-label="Who's home for dinner"
      className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] items-center gap-1 sm:grid-cols-[7rem_repeat(7,minmax(0,1fr))] sm:gap-2"
    >
      <div role="row" className="contents">
        <span role="columnheader" />
        {dates.map((date) => (
          <span key={date} role="columnheader" className="text-center text-sm font-semibold">
            {WEEKDAY_LABELS[weekdayOf(date)]}
          </span>
        ))}
      </div>
      {view.members.map((member) => (
        <div key={member.id} role="row" className="contents">
          <span role="rowheader" className="truncate font-semibold">
            <input type="hidden" form={CHECK_IN_FORM_ID} name="shown" value={member.id} />
            {member.name}
          </span>
          {dates.map((date) => (
            <label
              key={date}
              role="gridcell"
              className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-dashed border-input bg-card text-xs text-muted-foreground has-checked:border-solid has-checked:border-primary has-checked:bg-accent has-checked:font-semibold has-checked:text-accent-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 sm:text-sm"
            >
              <input
                type="checkbox"
                form={CHECK_IN_FORM_ID}
                name="home"
                value={`${member.id}:${date}`}
                defaultChecked={!away.has(`${member.id}:${date}`)}
                aria-label={`${member.name} home on ${WEEKDAY_NAMES[weekdayOf(date)]}`}
                className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              />
              <span aria-hidden="true" className="hidden peer-checked:inline">
                Home
              </span>
              <span aria-hidden="true" className="peer-checked:hidden">
                Out
              </span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}
