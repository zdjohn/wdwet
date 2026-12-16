import type { Metadata } from "next";
import { PeopleBody, RulesBody } from "@/components/household/people-and-rules";
import { SettingsForm } from "@/components/household/settings-form";
import { PageHeader, Panel } from "@/components/page";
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
      <Panel id="people" title="Who's eating">
        <PeopleBody profile={profile} variant="rows" />
      </Panel>
      <Panel id="rules" title="Food rules" hint="Recipes that break these are never suggested">
        <RulesBody profile={profile} />
      </Panel>
      <SettingsForm profile={profile} cuisines={cuisines} />
    </>
  );
}
