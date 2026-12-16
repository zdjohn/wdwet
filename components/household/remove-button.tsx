"use client";

import { useFormAction } from "@/components/use-form-action";
import type { FormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

export function RemoveButton({
  action,
  id,
  label,
  className,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  id: string;
  label: string;
  className?: string;
}) {
  const { pending, formProps } = useFormAction(action);
  return (
    <form {...formProps} className="inline-flex">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        aria-label={label}
        className={cn(
          "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-lg leading-none hover:bg-foreground/10 disabled:opacity-50",
          className,
        )}
      >
        <span aria-hidden="true">×</span>
      </button>
    </form>
  );
}
