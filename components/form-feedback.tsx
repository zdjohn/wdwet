import type { FormState } from "@/lib/forms";

export function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (message === undefined) {
    return null;
  }
  return (
    <p id={id} role="alert" className="text-sm font-medium text-destructive">
      {message}
    </p>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (state.status === "idle") {
    return null;
  }
  const failed = state.status !== "ok";
  return (
    <p
      role={failed ? "alert" : "status"}
      className={
        failed ? "text-sm font-medium text-destructive" : "text-sm font-medium text-accent-foreground"
      }
    >
      {state.message}
    </p>
  );
}
