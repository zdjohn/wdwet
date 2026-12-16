"use client";

import { saveRatingsAction } from "@/app/actions/ratings";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useFormAction } from "@/components/use-form-action";
import type { MealToRate } from "@/lib/data/ratings";
import { RATING_LABELS, type RatingChoice } from "@/lib/domain/schemas";
import { fieldError } from "@/lib/forms";

const CHOICES: readonly RatingChoice[] = ["loved", "ok", "not_again"];

export function RatingForm({ meal }: { meal: MealToRate }) {
  const { state, pending, formProps } = useFormAction(saveRatingsAction);
  const ratingsError = fieldError(state, "ratings");
  return (
    <form {...formProps} className="flex flex-col gap-6">
      <input type="hidden" name="mealId" value={meal.mealId} />
      <section className="rounded-2xl border bg-card px-5 py-2 sm:px-6">
        {meal.members.map((member) => (
          <fieldset key={member.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3.5">
            <legend className="sr-only">Rating from {member.name}</legend>
            <span aria-hidden="true" className="min-w-24 flex-1 font-semibold">
              {member.name}
            </span>
            <div className="flex flex-wrap gap-2">
              {CHOICES.map((choice) => (
                <label
                  key={choice}
                  className="relative flex min-h-11 cursor-pointer items-center rounded-full border border-input bg-card px-4 has-checked:border-primary has-checked:bg-primary has-checked:font-semibold has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                >
                  <input
                    type="radio"
                    name={`rating_${member.id}`}
                    value={choice}
                    defaultChecked={member.choice === choice}
                    className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                  />
                  {RATING_LABELS[choice]}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="flex flex-col gap-2 py-4">
          <label htmlFor="note" className="text-sm text-muted-foreground">
            Anything to remember? (optional)
          </label>
          <Textarea id="note" name="note" rows={2} defaultValue={meal.note} />
        </div>
      </section>
      <FieldError id="ratings-error" message={ratingsError} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            name="inRotation"
            defaultChecked={meal.inRotation}
            className="size-5 accent-primary"
          />
          Add to our regular rotation
        </label>
        <div className="flex flex-wrap items-center gap-3">
          {state.status === "ok" ? <FormMessage state={state} /> : null}
          <Button type="submit" size="lg" disabled={pending}>
            Save rating
          </Button>
        </div>
      </div>
    </form>
  );
}
