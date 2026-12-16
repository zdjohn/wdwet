import { removeMemberAction, removeRuleAction } from "@/app/actions/household";
import { AddMemberForm, EditMemberForm } from "@/components/household/member-forms";
import { RemoveButton } from "@/components/household/remove-button";
import { AddRuleForm } from "@/components/household/rule-form";
import { Chip, Panel } from "@/components/page";
import type { HouseholdProfile, MemberView } from "@/lib/data/household";

function describeMember(member: MemberView): string {
  const parts = [member.age === null ? "Adult" : `Age ${member.age}`];
  if (member.usuallyCooks) {
    parts.push("usually cooks");
  }
  parts.push(member.kidsVersion ? "kids' version" : "same dinner");
  return parts.join(" · ");
}

export function PeopleAndRules({ profile, editable }: { profile: HouseholdProfile; editable: boolean }) {
  return (
    <>
      <Panel id="people" title="Who's eating">
        {profile.members.length === 0 ? (
          <p className="text-muted-foreground">Add everyone who eats dinner at home, kids included.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {profile.members.map((member) => (
              <li key={member.id} className="rounded-xl border p-3.5" data-testid="member-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{member.name}</div>
                    <div className="text-sm text-muted-foreground">{describeMember(member)}</div>
                  </div>
                  <RemoveButton action={removeMemberAction} id={member.id} label={`Remove ${member.name}`} />
                </div>
                {editable ? (
                  <details className="mt-2">
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary">
                      Edit {member.name}
                    </summary>
                    <EditMemberForm member={member} />
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <AddMemberForm />
      </Panel>

      <Panel id="rules" title="Food rules" hint="Recipes that break these are never suggested">
        {profile.rules.length === 0 ? (
          <p className="text-muted-foreground">No rules yet. Add allergies first.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {profile.rules.map((rule) => (
              <li key={rule.id} data-testid="rule-chip">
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
                  />
                </Chip>
              </li>
            ))}
          </ul>
        )}
        <AddRuleForm members={profile.members} />
      </Panel>
    </>
  );
}
