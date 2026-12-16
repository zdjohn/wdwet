"use client";

import { useEffect, useRef, useState } from "react";
import { useFormAction } from "@/components/use-form-action";
import { addMemberAction, removeMemberAction, updateMemberAction } from "@/app/actions/household";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { RemoveButton } from "@/components/household/remove-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MemberView } from "@/lib/data/household";
import { fieldError, type FormState } from "@/lib/forms";

function MemberFields({
  idPrefix,
  state,
  member,
}: {
  idPrefix: string;
  state: FormState;
  member: MemberView;
}) {
  const nameError = fieldError(state, "name");
  const ageError = fieldError(state, "age");
  const portionError = fieldError(state, "portionFactor");
  return (
    <>
      <div className="grid grid-cols-2 items-start gap-3">
        <label className="col-span-2 flex flex-col gap-1.5 text-sm text-muted-foreground">
          Name
          <Input
            name="name"
            defaultValue={member.name}
            autoComplete="off"
            aria-invalid={nameError !== undefined}
            aria-describedby={nameError === undefined ? undefined : `${idPrefix}-name-error`}
          />
          <FieldError id={`${idPrefix}-name-error`} message={nameError} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Age (blank for adults)
          <Input
            name="age"
            inputMode="numeric"
            defaultValue={member.age ?? ""}
            autoComplete="off"
            aria-invalid={ageError !== undefined}
            aria-describedby={ageError === undefined ? undefined : `${idPrefix}-age-error`}
          />
          <FieldError id={`${idPrefix}-age-error`} message={ageError} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Portion (1 = adult)
          <Input
            name="portionFactor"
            inputMode="decimal"
            defaultValue={member.portionFactor}
            autoComplete="off"
            aria-invalid={portionError !== undefined}
            aria-describedby={portionError === undefined ? undefined : `${idPrefix}-portion-error`}
          />
          <FieldError id={`${idPrefix}-portion-error`} message={portionError} />
        </label>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <label className="flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            name="usuallyCooks"
            defaultChecked={member.usuallyCooks}
            className="size-5 accent-primary"
          />
          Usually cooks
        </label>
        <label className="flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            name="kidsVersion"
            defaultChecked={member.kidsVersion}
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
  const nameInput = useRef<HTMLInputElement>(null);
  const nameError = fieldError(state, "name");
  useEffect(() => {
    if (resetKey > 0) {
      nameInput.current?.focus();
    }
  }, [resetKey]);
  return (
    <form key={resetKey} {...formProps} aria-label="Add a person" className="flex flex-col gap-2">
      <div className="flex items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
          Name
          <Input
            ref={nameInput}
            name="name"
            autoComplete="off"
            aria-invalid={nameError !== undefined}
            aria-describedby={nameError === undefined ? undefined : "new-member-name-error"}
          />
        </label>
        <Button type="submit" variant="outline" disabled={pending}>
          Add
        </Button>
      </div>
      <FieldError id="new-member-name-error" message={nameError} />
      {nameError === undefined ? <FormMessage state={state} /> : null}
    </form>
  );
}

export function EditMemberForm({ member }: { member: MemberView }) {
  const { state, pending, formProps } = useFormAction(updateMemberAction);
  return (
    <form {...formProps} aria-label={`Edit ${member.name}`} className="flex flex-col gap-3 pt-3">
      <input type="hidden" name="id" value={member.id} />
      <MemberFields idPrefix={`member-${member.id}`} state={state} member={member} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          Save {member.name}
        </Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

function describeMember(member: MemberView): string {
  const parts: string[] = [];
  if (member.age !== null) {
    parts.push(`Age ${member.age}`);
  }
  if (member.usuallyCooks) {
    parts.push("usually cooks");
  }
  if (member.kidsVersion) {
    parts.push("kids' version");
  }
  return parts.join(" · ");
}

export function MemberRow({ member }: { member: MemberView }) {
  const [open, setOpen] = useState(false);
  const facts = describeMember(member);
  return (
    <li className="rounded-xl border px-3.5 py-1" data-testid="member-card">
      <div className="flex min-h-12 items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{member.name}</div>
          {facts === "" ? null : <div className="text-sm text-muted-foreground">{facts}</div>}
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-primary hover:bg-muted"
        >
          Edit {member.name}
        </button>
        <RemoveButton
          action={removeMemberAction}
          id={member.id}
          label={`Remove ${member.name}`}
          className="-mr-2"
        />
      </div>
      {open ? (
        <div className="pb-3">
          <EditMemberForm member={member} />
        </div>
      ) : null}
    </li>
  );
}
