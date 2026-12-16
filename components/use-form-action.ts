"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { IDLE, type FormState } from "@/lib/forms";

type FormAction = (previous: FormState, formData: FormData) => Promise<FormState>;

type Tracked = { readonly state: FormState; readonly successes: number };

const INITIAL: Tracked = { state: IDLE, successes: 0 };

export function useFormAction(action: FormAction) {
  const [tracked, dispatch, pending] = useActionState(async (previous: Tracked, formData: FormData) => {
    const state = await action(previous.state, formData);
    return { state, successes: previous.successes + (state.status === "ok" ? 1 : 0) };
  }, INITIAL);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return {
    state: tracked.state,
    pending,
    resetKey: tracked.successes,
    formProps: { action: dispatch, onSubmit, noValidate: true },
  };
}
