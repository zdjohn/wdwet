import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PeopleAndRules } from "@/components/household/people-and-rules";
import { SettingsForm } from "@/components/household/settings-form";
import { PageHeader, PageSkeleton } from "@/components/page";
import { getHouseholdProfile, listCuisines } from "@/lib/data/household";

export const metadata: Metadata = { title: "Set up your family" };

const STEPS = [
  { href: "#people", label: "1. Who's eating" },
  { href: "#rules", label: "2. Food rules" },
  { href: "#weeknights", label: "3. Weeknights" },
  { href: "#budget", label: "4. Budget and shopping" },
  { href: "#taste", label: "5. Taste (optional)" },
] as const;

async function SetupContent() {
  const [profile, cuisines] = await Promise.all([getHouseholdProfile(), listCuisines()]);
  if (profile === null) {
    redirect("/login");
  }
  if (profile.setupComplete) {
    redirect("/family");
  }
  return (
    <>
      <PeopleAndRules profile={profile} editable={false} />
      <SettingsForm profile={profile} cuisines={cuisines} mode="setup" />
    </>
  );
}

export default function SetupPage() {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav
        aria-label="Setup steps"
        className="flex flex-col gap-4 border-b bg-card px-4 py-4 md:w-60 md:shrink-0 md:gap-6 md:border-r md:border-b-0 md:px-6 md:py-8"
      >
        <p className="font-heading text-2xl font-bold text-primary">Weekly Table</p>
        <ol className="flex flex-row flex-wrap gap-1 md:flex-col">
          {STEPS.map((step) => (
            <li key={step.href}>
              <a
                href={step.href}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-muted-foreground no-underline hover:bg-muted"
              >
                {step.label}
              </a>
            </li>
          ))}
        </ol>
        <p className="hidden text-sm text-muted-foreground md:block">
          About 5 minutes. Anything optional we&apos;ll learn from your ratings.
        </p>
      </nav>
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 md:px-10 md:py-12">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
          <PageHeader
            title="Set up your family"
            subtitle="Just the essentials. Your first week's plan is ready as soon as you finish."
          />
          <Suspense fallback={<PageSkeleton />}>
            <SetupContent />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
