"use client";

import { useFormAction } from "@/components/use-form-action";
import { addRuleAction } from "@/app/actions/household";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { MemberView } from "@/lib/data/household";
import { RULE_KIND_LABELS, RULE_KINDS } from "@/lib/domain/schemas";
import { fieldError } from "@/lib/forms";

export function AddRuleForm({ members }: { members: readonly MemberView[] }) {
  const { state, pending, resetKey, formProps } = useFormAction(addRuleAction);
  const foodError = fieldError(state, "food") ?? fieldError(state, "who");
  return (
    <form key={resetKey} {...formProps} aria-label="Add a food rule" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-muted-foreground">
          Who
          <NativeSelect name="who" defaultValue="everyone">
            <NativeSelectOption value="everyone">Everyone</NativeSelectOption>
            {members.map((member) => (
              <NativeSelectOption key={member.id} value={member.id}>
                {member.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-muted-foreground">
          Rule type
          <NativeSelect name="kind" defaultValue="allergy">
            {RULE_KINDS.map((kind) => (
              <NativeSelectOption key={kind} value={kind}>
                {RULE_KIND_LABELS[kind]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="col-span-2 flex flex-col gap-1.5 text-sm text-muted-foreground">
          Food or ingredient
          <Input
            name="food"
            placeholder="e.g. sesame, shellfish, gluten"
            autoComplete="off"
            aria-invalid={foodError !== undefined}
            aria-describedby={foodError === undefined ? undefined : "rule-food-error"}
          />
        </label>
        <Button
          type="submit"
          variant="secondary"
          disabled={pending}
          className="col-span-2 w-full sm:w-auto sm:justify-self-start"
        >
          Add rule
        </Button>
      </div>
      <FieldError id="rule-food-error" message={foodError} />
      {state.status === "ok" ? <FormMessage state={state} /> : null}
    </form>
  );
}
