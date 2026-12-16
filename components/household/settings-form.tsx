"use client";

import { useFormAction } from "@/components/use-form-action";
import Link from "next/link";
import { saveHouseholdAction } from "@/app/actions/household";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { HouseholdProfile } from "@/lib/data/household";
import { WEEKDAY_LABELS, WEEKDAY_NAMES, WEEKDAYS, weekdayFromNumber } from "@/lib/dates";
import { dinnerOptionOf } from "@/lib/domain/dinner";
import { EQUIPMENT, STORE_LABELS, STORES } from "@/lib/domain/food-tags";
import { DINNER_OPTIONS } from "@/lib/domain/schemas";
import { fieldError } from "@/lib/forms";

const EQUIPMENT_LABELS: Record<(typeof EQUIPMENT)[number], string> = {
  oven: "Oven",
  microwave: "Microwave",
  rice_cooker: "Rice cooker",
  blender: "Blender",
  wok: "Wok",
  steamer: "Steamer",
  slow_cooker: "Slow cooker",
  pressure_cooker: "Pressure cooker",
  air_fryer: "Air fryer",
  grill: "Grill or barbecue",
};

const pillClass =
  "has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground has-checked:font-semibold has-focus-visible:ring-ring/50 border-input bg-card relative flex min-h-11 cursor-pointer items-center rounded-full border px-4 has-focus-visible:ring-3";

function dinnerLabel(option: string): string {
  return option === "leftovers" ? "Leftovers" : `${option} min`;
}

export function SettingsForm({
  profile,
  cuisines,
  mode,
}: {
  profile: HouseholdProfile;
  cuisines: readonly string[];
  mode: "setup" | "family";
}) {
  const { state, pending, formProps } = useFormAction(saveHouseholdAction);
  const budgetError = fieldError(state, "weeklyBudget");
  const storesError = fieldError(state, "stores");
  const membersError = fieldError(state, "members");
  const nameError = fieldError(state, "householdName");
  const weekdays = mode === "setup" ? WEEKDAYS.slice(0, 5) : WEEKDAYS;
  const hiddenWeekdays = mode === "setup" ? WEEKDAYS.slice(5) : [];

  return (
    <form {...formProps} className="flex flex-col gap-6">
      <input type="hidden" name="intent" value={mode === "setup" ? "complete-setup" : "save"} />
      {hiddenWeekdays.map((weekday) => (
        <input
          key={weekday}
          type="hidden"
          name={`dinner_${weekday}`}
          value={dinnerOptionOf(profile.dinners[weekday])}
        />
      ))}

      {mode === "family" ? (
        <Panel title="Family name">
          <label className="flex max-w-sm flex-col gap-1.5 text-sm text-muted-foreground">
            Name
            <Input
              name="householdName"
              defaultValue={profile.name}
              autoComplete="off"
              aria-invalid={nameError !== undefined}
              aria-describedby={nameError === undefined ? undefined : "household-name-error"}
            />
            <FieldError id="household-name-error" message={nameError} />
          </label>
        </Panel>
      ) : null}

      <Panel id="weeknights" title="Weeknights">
        <p className="text-muted-foreground">How long can dinner take on each night?</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {weekdays.map((weekday) => (
            <label key={weekday} className="flex flex-col gap-1.5 font-semibold">
              <span aria-hidden="true">{WEEKDAY_LABELS[weekday]}</span>
              <span className="sr-only">{WEEKDAY_NAMES[weekday]} dinner</span>
              <NativeSelect
                name={`dinner_${weekday}`}
                defaultValue={dinnerOptionOf(profile.dinners[weekday])}
                className="font-normal"
              >
                {DINNER_OPTIONS.map((option) => (
                  <NativeSelectOption key={option} value={option}>
                    {dinnerLabel(option)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          ))}
        </div>
        <label className="flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            name="weekendPrep"
            defaultChecked={profile.weekendPrep}
            className="size-5 accent-primary"
          />
          We can prep for about an hour on the weekend
        </label>
      </Panel>

      <Panel id="budget" title="Budget and shopping">
        <div className="flex flex-wrap gap-4">
          <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
            Weekly food budget (AUD)
            <Input
              name="weeklyBudget"
              inputMode="decimal"
              defaultValue={profile.weeklyBudget ?? ""}
              autoComplete="off"
              aria-invalid={budgetError !== undefined}
              aria-describedby={budgetError === undefined ? undefined : "budget-error"}
            />
            <FieldError id="budget-error" message={budgetError} />
          </label>
          <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
            Main shop day
            <NativeSelect name="shopDay" defaultValue={String(profile.shopDay)}>
              {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                <NativeSelectOption key={day} value={String(day)}>
                  {WEEKDAY_NAMES[weekdayFromNumber(day)]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        </div>
        <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
          <legend className="mb-2 text-sm text-muted-foreground">Where you shop</legend>
          {STORES.map((store) => (
            <label key={store} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                name="stores"
                value={store}
                defaultChecked={profile.stores.includes(store)}
                className="size-5 accent-primary"
              />
              {STORE_LABELS[store]}
            </label>
          ))}
        </fieldset>
        <FieldError id="stores-error" message={storesError} />
      </Panel>

      <Panel id="taste" title="Cuisines you cook" hint="Optional">
        <div className="flex flex-wrap gap-2">
          {cuisines.map((cuisine) => (
            <label key={cuisine} className={pillClass}>
              <input
                type="checkbox"
                name="cuisines"
                value={cuisine}
                defaultChecked={profile.cuisines.includes(cuisine)}
                className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              />
              {cuisine}
            </label>
          ))}
        </div>
      </Panel>

      {mode === "family" ? (
        <Panel title="Kitchen equipment" hint="Recipes that need something else are skipped">
          <input type="hidden" name="equipmentPresent" value="1" />
          <div className="flex flex-wrap gap-2">
            {EQUIPMENT.map((item) => (
              <label key={item} className={pillClass}>
                <input
                  type="checkbox"
                  name="equipment"
                  value={item}
                  defaultChecked={profile.equipment.includes(item)}
                  className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                />
                {EQUIPMENT_LABELS[item]}
              </label>
            ))}
          </div>
        </Panel>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <FormMessage state={state} />
          <FieldError id="members-error" message={membersError} />
        </div>
        {mode === "setup" ? (
          <Button type="submit" size="lg" disabled={pending}>
            Build my first plan
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/week">Back to this week</Link>
            <Button type="submit" size="lg" disabled={pending}>
              Save changes
            </Button>
          </div>
        )}
      </div>
    </form>
  );
}
