export type DinnerSetting =
  { readonly kind: "cook"; readonly maxMinutes: number } | { readonly kind: "leftovers" };

export function dinnerOptionOf(setting: DinnerSetting): string {
  return setting.kind === "leftovers" ? "leftovers" : String(setting.maxMinutes);
}

const WEEKNIGHT: DinnerSetting = { kind: "cook", maxMinutes: 30 };
const WEEKEND: DinnerSetting = { kind: "cook", maxMinutes: 60 };

export const DEFAULT_DINNERS = {
  mon: WEEKNIGHT,
  tue: WEEKNIGHT,
  wed: WEEKNIGHT,
  thu: WEEKNIGHT,
  fri: WEEKNIGHT,
  sat: WEEKEND,
  sun: WEEKEND,
} as const;
