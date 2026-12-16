import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PeopleBody, RulesBody } from "@/components/household/people-and-rules";
import { SetupWizard } from "@/components/household/setup-wizard";
import { PageSkeleton } from "@/components/page";
import { getHouseholdProfile, listCuisines } from "@/lib/data/household";

export const metadata: Metadata = { title: "Set up your family" };

async function SetupContent() {
  const [profile, cuisines] = await Promise.all([getHouseholdProfile(), listCuisines()]);
  if (profile === null) {
    redirect("/login");
  }
  if (profile.setupComplete) {
    redirect("/family");
  }
  return (
    <SetupWizard
      profile={profile}
      cuisines={cuisines}
      people={<PeopleBody profile={profile} variant="chips" />}
      rules={<RulesBody profile={profile} />}
    />
  );
}

export default function SetupPage() {
  return (
    <main className="flex min-h-dvh min-w-0 flex-col px-4 pt-6 sm:px-8 md:pt-10">
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-xl">
            <PageSkeleton />
          </div>
        }
      >
        <SetupContent />
      </Suspense>
    </main>
  );
}
