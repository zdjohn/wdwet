"use client";

import type { ReactNode } from "react";
import { startTransition, useOptimistic } from "react";
import { useFormAction } from "@/components/use-form-action";
import type { FormState } from "@/lib/forms";

export function TickRow({
  action,
  id,
  checked,
  label,
  children,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  id: string;
  checked: boolean;
  label: string;
  children: ReactNode;
}) {
  const { formProps } = useFormAction(action);
  const [shown, setShown] = useOptimistic(checked);
  return (
    <form action={formProps.action} className="contents">
      <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b py-1 last:border-b-0">
        <input
          type="checkbox"
          checked={shown}
          aria-label={label}
          className="size-5 shrink-0 accent-primary"
          onChange={(event) => {
            const next = event.currentTarget.checked;
            const formData = new FormData();
            formData.set("id", id);
            formData.set("value", String(next));
            startTransition(() => {
              setShown(next);
              formProps.action(formData);
            });
          }}
        />
        <span className={shown ? "flex-1 text-muted-foreground line-through" : "flex-1"}>{children}</span>
      </label>
    </form>
  );
}

export function AddBackButton({
  action,
  id,
  name,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  id: string;
  name: string;
}) {
  const { pending, formProps } = useFormAction(action);
  return (
    <form {...formProps} className="inline-flex">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Add it back: ${name}`}
        className="flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-primary underline hover:bg-card disabled:opacity-50"
      >
        Add it back
      </button>
    </form>
  );
}
