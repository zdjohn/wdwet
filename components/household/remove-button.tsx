"use client";

import { useFormAction } from "@/components/use-form-action";
import type { FormState } from "@/lib/forms";

export function RemoveButton({
  action,
  id,
  label,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  id: string;
  label: string;
}) {
  const { pending, formProps } = useFormAction(action);
  return (
    <form {...formProps} className="inline-flex">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        aria-label={label}
        className="-my-1 -mr-1.5 inline-flex size-8 items-center justify-center rounded-full text-base leading-none hover:bg-foreground/10 disabled:opacity-50"
      >
        <span aria-hidden="true">×</span>
      </button>
    </form>
  );
}
