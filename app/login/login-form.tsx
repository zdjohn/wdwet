"use client";

import { useFormAction } from "@/components/use-form-action";
import { sendMagicLinkAction } from "@/app/login/actions";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldError } from "@/lib/forms";

export function LoginForm() {
  const { state, pending, formProps } = useFormAction(sendMagicLinkAction);
  const emailError = fieldError(state, "email");
  return (
    <form {...formProps} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          aria-invalid={emailError !== undefined}
          aria-describedby={emailError === undefined ? undefined : "email-error"}
        />
        <FieldError id="email-error" message={emailError} />
      </div>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}
