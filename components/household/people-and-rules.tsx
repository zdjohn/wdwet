import { removeMemberAction, removeRuleAction } from "@/app/actions/household";
import { AddMemberForm, MemberRow } from "@/components/household/member-forms";
import { RemoveButton } from "@/components/household/remove-button";
import { AddRuleForm } from "@/components/household/rule-form";
import { Chip } from "@/components/page";
import type { HouseholdProfile } from "@/lib/data/household";

export function PeopleBody({ profile, variant }: { profile: HouseholdProfile; variant: "chips" | "rows" }) {
  return (
    <>
      {profile.members.length === 0 ? (
        <p className="text-muted-foreground">Add everyone who eats dinner at home, kids included.</p>
      ) : variant === "chips" ? (
        <ul className="flex flex-wrap gap-2">
          {profile.members.map((member) => (
            <li key={member.id} data-testid="member-card" className="max-w-full">
              <Chip tone="accent">
                <span className="truncate">{member.name}</span>
                <RemoveButton
                  action={removeMemberAction}
                  id={member.id}
                  label={`Remove ${member.name}`}
                  className="-my-3 -mr-3"
                />
              </Chip>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {profile.members.map((member) => (
            <MemberRow key={member.id} member={member} />
          ))}
        </ul>
      )}
      <AddMemberForm />
    </>
  );
}

export function RulesBody({ profile }: { profile: HouseholdProfile }) {
  return (
    <>
      {profile.rules.length === 0 ? (
        <p className="text-muted-foreground">No food rules yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {profile.rules.map((rule) => (
            <li key={rule.id} data-testid="rule-chip" className="max-w-full">
              <Chip tone={rule.isHard ? "warning" : "neutral"}>
                <span>
                  {rule.memberName ?? "Everyone"} ·{" "}
                  {rule.kind === "allergy"
                    ? `${rule.label} allergy`
                    : rule.isHard
                      ? `no ${rule.label}`
                      : `won't eat ${rule.label}`}
                  {rule.alsoBlocks.length === 0 ? "" : ` (also blocks ${rule.alsoBlocks.join(", ")})`}
                </span>
                <RemoveButton
                  action={removeRuleAction}
                  id={rule.id}
                  label={`Remove rule: ${rule.memberName ?? "Everyone"} ${rule.label}`}
                  className="-my-3 -mr-3 shrink-0"
                />
              </Chip>
            </li>
          ))}
        </ul>
      )}
      <AddRuleForm members={profile.members} />
    </>
  );
}
