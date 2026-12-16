"use client";

import { useFormAction } from "@/components/use-form-action";
import { addMemberAction, updateMemberAction } from "@/app/actions/household";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MemberView } from "@/lib/data/household";
import { fieldError, type FormState } from "@/lib/forms";

function MemberFields({
  idPrefix,
  state,
  member,
  showPortion,
}: {
  idPrefix: string;
  state: FormState;
  member?: MemberView;
  showPortion: boolean;
}) {
  const nameError = fieldError(state, "name");
  const ageError = fieldError(state, "age");
  const portionError = fieldError(state, "portionFactor");
  return (
    <>
      <div className="flex flex-wrap items-start gap-3">
        <label className="flex min-w-40 flex-2 flex-col gap-1.5 text-sm text-muted-foreground">
          Name
          <Input
            name="name"
            defaultValue={member?.name}
            autoComplete="off"
            aria-invalid={nameError !== undefined}
            aria-describedby={nameError === undefined ? undefined : `${idPrefix}-name-error`}
          />
          <FieldError id={`${idPrefix}-name-error`} message={nameError} />
        </label>
        <label className="flex min-w-32 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
          Age (blank for adults)
          <Input
            name="age"
            inputMode="numeric"
            defaultValue={member?.age ?? ""}
            autoComplete="off"
            aria-invalid={ageError !== undefined}
            aria-describedby={ageError === undefined ? undefined : `${idPrefix}-age-error`}
          />
          <FieldError id={`${idPrefix}-age-error`} message={ageError} />
        </label>
        {showPortion ? (
          <label className="flex min-w-32 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
            Portion (1 = adult)
            <Input
              name="portionFactor"
              inputMode="decimal"
              defaultValue={member?.portionFactor}
              autoComplete="off"
              aria-invalid={portionError !== undefined}
              aria-describedby={portionError === undefined ? undefined : `${idPrefix}-portion-error`}
            />
            <FieldError id={`${idPrefix}-portion-error`} message={portionError} />
          </label>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <label className="flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            name="usuallyCooks"
            defaultChecked={member?.usuallyCooks}
            className="size-5 accent-primary"
          />
          Usually cooks
        </label>
        <label className="flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            name="kidsVersion"
            defaultChecked={member?.kidsVersion}
            className="size-5 accent-primary"
          />
          Needs a kids&apos; version
        </label>
      </div>
    </>
  );
}

export function AddMemberForm() {
  const { state, pending, resetKey, formProps } = useFormAction(addMemberAction);
  return (
    <form
      {...formProps}
      key={resetKey}
      aria-label="Add a person"
      className="flex flex-col gap-3 rounded-xl border border-dashed p-4"
    >
      <MemberFields idPrefix="new-member" state={state} showPortion={false} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          + Add a person
        </Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function EditMemberForm({ member }: { member: MemberView }) {
  const { state, pending, formProps } = useFormAction(updateMemberAction);
  return (
    <form {...formProps} aria-label={`Edit ${member.name}`} className="flex flex-col gap-3 pt-3">
      <input type="hidden" name="id" value={member.id} />
      <MemberFields idPrefix={`member-${member.id}`} state={state} member={member} showPortion />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          Save {member.name}
        </Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
