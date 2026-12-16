"use client";

import { bringBackRecipeAction, copyRecipeAction } from "@/app/actions/recipes";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/components/use-form-action";

export function CopyRecipeButton({ id }: { id: string }) {
  const { pending, formProps } = useFormAction(copyRecipeAction);
  return (
    <form {...formProps}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" disabled={pending}>
        Copy and edit
      </Button>
    </form>
  );
}

export function BringBackButton({ id, title }: { id: string; title: string }) {
  const { pending, formProps } = useFormAction(bringBackRecipeAction);
  return (
    <form {...formProps}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" size="sm" disabled={pending} aria-label={`Bring back ${title}`}>
        Bring back
      </Button>
    </form>
  );
}
