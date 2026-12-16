import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/app/login/login-form";

export const metadata: Metadata = { title: "Sign in" };

async function LinkProblem({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (error !== "link") {
    return null;
  }
  return (
    <p role="alert" className="rounded-lg bg-destructive-soft px-3 py-2 text-sm font-medium text-destructive">
      That sign-in link didn&apos;t work. It may have expired or been used already. Ask for a new one.
    </p>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex flex-col gap-2">
        <p className="font-heading text-2xl font-bold text-primary">Weekly Table</p>
        <h1 className="text-4xl leading-tight font-bold">Sign in</h1>
        <p className="text-base text-muted-foreground">
          We&apos;ll email you a link. No password to remember.
        </p>
      </div>
      <Suspense fallback={null}>
        <LinkProblem searchParams={searchParams} />
      </Suspense>
      <div className="rounded-2xl border bg-card p-6">
        <LoginForm />
      </div>
    </main>
  );
}
