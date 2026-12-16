"use client";

import { lockPlanAction, rebuildPlanAction, swapMealAction, toggleMealLockAction } from "@/app/actions/plan";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/components/use-form-action";

export function NightActions({
  weekStart,
  date,
  dayName,
  locked,
  canLock,
}: {
  weekStart: string;
  date: string;
  dayName: string;
  locked: boolean;
  canLock: boolean;
}) {
  const swap = useFormAction(swapMealAction);
  const lock = useFormAction(toggleMealLockAction);
  const problem =
    [swap.state, lock.state].flatMap((state) =>
      state.status === "idle" || state.status === "ok" ? [] : [state.message],
    )[0] ?? null;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <form {...swap.formProps}>
          <input type="hidden" name="week" value={weekStart} />
          <input type="hidden" name="date" value={date} />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={swap.pending || locked}
            aria-label={`Swap ${dayName}`}
          >
            Swap
          </Button>
        </form>
        {canLock ? (
          <form {...lock.formProps}>
            <input type="hidden" name="week" value={weekStart} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="locked" value={locked ? "false" : "true"} />
            <Button
              type="submit"
              variant={locked ? "secondary" : "outline"}
              size="sm"
              disabled={lock.pending}
              aria-pressed={locked}
              aria-label={locked ? `Unlock ${dayName}` : `Lock ${dayName}`}
            >
              {locked ? "Unlock" : "Lock"}
            </Button>
          </form>
        ) : null}
      </div>
      {problem === null ? null : (
        <p role="alert" className="text-sm font-medium text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

export function PlanFooterActions({ weekStart, locked }: { weekStart: string; locked: boolean }) {
  const rebuild = useFormAction(rebuildPlanAction);
  const lockPlan = useFormAction(lockPlanAction);
  const failure = [rebuild.state, lockPlan.state].flatMap((state) =>
    state.status === "idle" || state.status === "ok" ? [] : [state],
  )[0];
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <form {...rebuild.formProps}>
          <input type="hidden" name="week" value={weekStart} />
          <Button type="submit" variant="outline" disabled={rebuild.pending}>
            Rebuild unlocked nights
          </Button>
        </form>
        <form {...lockPlan.formProps}>
          <input type="hidden" name="week" value={weekStart} />
          <Button type="submit" size="lg" disabled={lockPlan.pending}>
            {locked ? "Update shopping list" : "Lock plan and make shopping list"}
          </Button>
        </form>
      </div>
      {failure === undefined ? null : (
        <p role="alert" className="text-sm font-medium text-destructive">
          {failure.message}
        </p>
      )}
    </div>
  );
}
