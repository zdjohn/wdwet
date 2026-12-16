"use client";

import { clearNightAction, lockPlanAction, swapMealAction } from "@/app/actions/plan";
import { FormMessage } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/components/use-form-action";

export function SwapThisWeek({
  weekStart,
  date,
  dayLabel,
}: {
  weekStart: string;
  date: string;
  dayLabel: string;
}) {
  const { state, pending, formProps } = useFormAction(swapMealAction);
  return (
    <form {...formProps} className="flex flex-col items-end gap-1">
      <input type="hidden" name="week" value={weekStart} />
      <input type="hidden" name="date" value={date} />
      <Button
        type="submit"
        variant="outline"
        size="sm"
        disabled={pending}
        aria-label={`Swap ${dayLabel}'s dinner`}
      >
        Swap
      </Button>
      {state.status === "idle" || state.status === "ok" ? null : <FormMessage state={state} />}
    </form>
  );
}

export function LeaveNightOpen({
  weekStart,
  date,
  dayLabel,
}: {
  weekStart: string;
  date: string;
  dayLabel: string;
}) {
  const { state, pending, formProps } = useFormAction(clearNightAction);
  return (
    <form {...formProps} className="flex flex-col items-end gap-1">
      <input type="hidden" name="week" value={weekStart} />
      <input type="hidden" name="date" value={date} />
      <Button
        type="submit"
        variant="outline"
        size="sm"
        disabled={pending}
        aria-label={`Leave ${dayLabel} open`}
      >
        Leave open
      </Button>
      {state.status === "idle" || state.status === "ok" ? null : <FormMessage state={state} />}
    </form>
  );
}

export function LockThisWeekAgain({ weekStart }: { weekStart: string }) {
  const { state, pending, formProps } = useFormAction(lockPlanAction);
  return (
    <form {...formProps} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="week" value={weekStart} />
      <input type="hidden" name="stay" value="1" />
      <Button type="submit" disabled={pending}>
        Lock this week again
      </Button>
      {state.status === "idle" || state.status === "ok" ? null : <FormMessage state={state} />}
    </form>
  );
}
