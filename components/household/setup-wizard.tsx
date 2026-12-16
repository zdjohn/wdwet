"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { saveHouseholdAction } from "@/app/actions/household";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { BudgetAndShopFields, CuisineFields, WeeknightFields } from "@/components/household/settings-fields";
import { SETUP_STEPS, stepIndexOfFirstError } from "@/components/household/setup-steps";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/components/use-form-action";
import type { HouseholdProfile } from "@/lib/data/household";
import { WEEKDAYS } from "@/lib/dates";
import { fieldError } from "@/lib/forms";

const FORM_ID = "setup-settings";
const LAST = SETUP_STEPS.length - 1;

export function SetupWizard({
  profile,
  cuisines,
  people,
  rules,
}: {
  profile: HouseholdProfile;
  cuisines: readonly string[];
  people: ReactNode;
  rules: ReactNode;
}) {
  const { state, pending, formProps } = useFormAction(saveHouseholdAction);
  const [index, setIndex] = useState(0);
  const [handled, setHandled] = useState(state);
  const [needsPerson, setNeedsPerson] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  if (handled !== state) {
    setHandled(state);
    if (state.status === "invalid") {
      const target = stepIndexOfFirstError(state.fieldErrors);
      if (target !== undefined) {
        setIndex(target);
      }
    }
  }

  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, [index]);

  const step = SETUP_STEPS[index] ?? SETUP_STEPS[0];
  const hasPeople = profile.members.length > 0;

  function next() {
    if (index === 0 && !hasPeople) {
      setNeedsPerson(true);
      return;
    }
    setIndex(Math.min(index + 1, LAST));
  }

  function body(id: (typeof SETUP_STEPS)[number]["id"]): ReactNode {
    switch (id) {
      case "people":
        return (
          <>
            {people}
            {needsPerson && !hasPeople ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                Add at least one person to continue.
              </p>
            ) : null}
            <FieldError id="members-error" message={fieldError(state, "members")} />
          </>
        );
      case "rules":
        return rules;
      case "weeknights":
        return <WeeknightFields profile={profile} weekdays={WEEKDAYS.slice(0, 5)} />;
      case "cuisines":
        return <CuisineFields profile={profile} cuisines={cuisines} />;
      case "shopping":
        return <BudgetAndShopFields profile={profile} state={state} />;
    }
  }

  const slot = (id: (typeof SETUP_STEPS)[number]["id"]) => (
    <div key={id} hidden={step.id !== id} className="flex flex-col gap-4">
      {body(id)}
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-heading text-2xl font-bold text-primary">Weekly Table</p>
          <p className="text-sm text-muted-foreground">
            Step {index + 1} of {SETUP_STEPS.length}
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={SETUP_STEPS.length}
          aria-valuenow={index + 1}
          aria-valuetext={`Step ${index + 1} of ${SETUP_STEPS.length}`}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
            style={{ width: `${((index + 1) / SETUP_STEPS.length) * 100}%` }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-3xl leading-tight font-bold outline-none sm:text-4xl"
          >
            {step.title}
          </h1>
          <p className="text-base text-muted-foreground">
            {step.optional ? (
              <span className="mr-2 rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium text-foreground">
                Optional
              </span>
            ) : null}
            {step.purpose}
          </p>
        </div>
      </header>

      <div className="flex flex-col gap-4">
        {slot("people")}
        {slot("rules")}
        <form id={FORM_ID} {...formProps} className="contents">
          <input type="hidden" name="intent" value="complete-setup" />
          {slot("weeknights")}
          {slot("cuisines")}
          {slot("shopping")}
        </form>
        <FormMessage state={state} />
      </div>

      <nav
        aria-label="Setup steps"
        className="sticky bottom-0 z-10 -mx-4 mt-auto flex flex-col gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:mx-0 sm:px-0"
      >
        <div className="flex gap-3">
          {index > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => setIndex(index - 1)}
              className="min-w-20"
            >
              Back
            </Button>
          ) : null}
          {index === LAST ? (
            <Button key="finish" type="submit" form={FORM_ID} size="lg" disabled={pending} className="flex-1">
              Build my first plan
            </Button>
          ) : (
            <Button key="next" type="button" size="lg" onClick={next} className="flex-1">
              Next
            </Button>
          )}
        </div>
        {index > 0 && index < LAST ? (
          <Button type="submit" form={FORM_ID} variant="ghost" disabled={pending} className="w-full">
            Skip the rest and build my plan
          </Button>
        ) : null}
      </nav>
    </div>
  );
}
