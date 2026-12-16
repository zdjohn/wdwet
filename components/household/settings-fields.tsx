import { FieldError } from "@/components/form-feedback";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { HouseholdProfile } from "@/lib/data/household";
import { WEEKDAY_LABELS, WEEKDAY_NAMES, WEEKDAYS, weekdayFromNumber, type Weekday } from "@/lib/dates";
import { dinnerOptionOf } from "@/lib/domain/dinner";
import { EQUIPMENT, STORE_LABELS, STORES } from "@/lib/domain/food-tags";
import { DINNER_OPTIONS } from "@/lib/domain/schemas";
import { fieldError, type FormState } from "@/lib/forms";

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

export function WeeknightFields({
  profile,
  weekdays = WEEKDAYS,
}: {
  profile: HouseholdProfile;
  weekdays?: readonly Weekday[];
}) {
  const omitted = WEEKDAYS.filter((weekday) => !weekdays.includes(weekday));
  return (
    <>
      {omitted.map((weekday) => (
        <input
          key={weekday}
          type="hidden"
          name={`dinner_${weekday}`}
          value={dinnerOptionOf(profile.dinners[weekday])}
        />
      ))}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
          className="size-5 shrink-0 accent-primary"
        />
        We can prep for about an hour on the weekend
      </label>
    </>
  );
}

export function CuisineFields({
  profile,
  cuisines,
}: {
  profile: HouseholdProfile;
  cuisines: readonly string[];
}) {
  return (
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
  );
}

export function BudgetAndShopFields({ profile, state }: { profile: HouseholdProfile; state: FormState }) {
  const budgetError = fieldError(state, "weeklyBudget");
  const storesError = fieldError(state, "stores");
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Weekly food budget (AUD)
          <Input
            name="weeklyBudget"
            inputMode="decimal"
            defaultValue={profile.weeklyBudget ?? ""}
            placeholder="Optional"
            autoComplete="off"
            aria-invalid={budgetError !== undefined}
            aria-describedby={budgetError === undefined ? undefined : "budget-error"}
          />
          <FieldError id="budget-error" message={budgetError} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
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
      <fieldset className="flex flex-wrap gap-x-6 gap-y-1">
        <legend className="mb-2 text-sm text-muted-foreground">Where you shop</legend>
        {STORES.map((store) => (
          <label key={store} className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              name="stores"
              value={store}
              defaultChecked={profile.stores.includes(store)}
              className="size-5 shrink-0 accent-primary"
            />
            {STORE_LABELS[store]}
          </label>
        ))}
      </fieldset>
      <FieldError id="stores-error" message={storesError} />
    </>
  );
}

export function EquipmentFields({ profile }: { profile: HouseholdProfile }) {
  return (
    <>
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
    </>
  );
}
