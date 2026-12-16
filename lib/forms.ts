import type { z } from "zod";
import type { WriteResult } from "@/lib/data/access";

export type FormState =
  | { readonly status: "idle" }
  | { readonly status: "ok"; readonly message: string }
  | {
      readonly status: "invalid";
      readonly message: string;
      readonly fieldErrors: Readonly<Record<string, string>>;
    }
  | { readonly status: "unauthorized"; readonly message: string }
  | { readonly status: "not_found"; readonly message: string };

export const IDLE: FormState = { status: "idle" };

export function invalidFromZod(error: z.ZodError): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path.map(String).join(".") || "form";
    fieldErrors[field] ??= issue.message;
  }
  return { status: "invalid", message: "Check the highlighted fields.", fieldErrors };
}

export function stateFromWrite(result: WriteResult, okMessage: string): FormState {
  switch (result.kind) {
    case "ok":
      return { status: "ok", message: result.note ?? okMessage };
    case "unauthorized":
      return { status: "unauthorized", message: "Sign in again to continue." };
    case "not_found":
      return { status: "not_found", message: "That item no longer exists." };
    case "rejected":
      return { status: "invalid", message: result.message, fieldErrors: { [result.field]: result.message } };
    default: {
      const _exhaustive: never = result;
      return _exhaustive;
    }
  }
}

export function fieldError(state: FormState, field: string): string | undefined {
  return state.status === "invalid" ? state.fieldErrors[field] : undefined;
}
