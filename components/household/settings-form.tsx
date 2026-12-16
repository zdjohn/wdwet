"use client";

import Link from "next/link";
import { saveHouseholdAction } from "@/app/actions/household";
import { FieldError, FormMessage } from "@/components/form-feedback";
import {
  BudgetAndShopFields,
  CuisineFields,
  EquipmentFields,
  WeeknightFields,
} from "@/components/household/settings-fields";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormAction } from "@/components/use-form-action";
import type { HouseholdProfile } from "@/lib/data/household";
import { fieldError } from "@/lib/forms";

export function SettingsForm({
  profile,
  cuisines,
}: {
  profile: HouseholdProfile;
  cuisines: readonly string[];
}) {
  const { state, pending, formProps } = useFormAction(saveHouseholdAction);
  const membersError = fieldError(state, "members");
  const nameError = fieldError(state, "householdName");

  return (
    <form {...formProps} className="flex flex-col gap-6">
      <input type="hidden" name="intent" value="save" />

      <Panel id="weeknights" title="Weeknights" hint="How long dinner can take each night">
        <WeeknightFields profile={profile} />
      </Panel>

      <Panel id="taste" title="Cuisines you cook" hint="Optional">
        <CuisineFields profile={profile} cuisines={cuisines} />
      </Panel>

      <Panel title="Kitchen equipment" hint="Recipes that need something else are skipped">
        <EquipmentFields profile={profile} />
      </Panel>

      <Panel id="budget" title="Budget and shopping">
        <BudgetAndShopFields profile={profile} state={state} />
      </Panel>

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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <FormMessage state={state} />
          <FieldError id="members-error" message={membersError} />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <Link href="/week" className="flex min-h-11 items-center justify-center">
            Back to this week
          </Link>
          <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
            Save changes
          </Button>
        </div>
      </div>
    </form>
  );
}
