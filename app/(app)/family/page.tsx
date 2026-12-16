import type { Metadata } from "next";
import { PeopleAndRules } from "@/components/household/people-and-rules";
import { SettingsForm } from "@/components/household/settings-form";
import { PageHeader } from "@/components/page";
import { requireMember } from "@/lib/data/access";
import { getHouseholdProfile, listCuisines } from "@/lib/data/household";

export const metadata: Metadata = { title: "Family" };

export default async function FamilyPage() {
  await requireMember();
  const [profile, cuisines] = await Promise.all([getHouseholdProfile(), listCuisines()]);
  if (profile === null) {
    return null;
  }
  return (
    <>
      <PageHeader title={profile.name} subtitle="Who eats, what's off the menu, and how your week runs." />
      <PeopleAndRules profile={profile} editable />
      <SettingsForm profile={profile} cuisines={cuisines} mode="family" />
    </>
  );
}
