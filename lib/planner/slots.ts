import { startOfWeek, weekDates, weekdayOf, type IsoDate, type Seven } from "@/lib/dates";
import type { CookSlot, LeftoversSlot, PlannerInput, PlannerMember, Slot } from "@/lib/planner/types";

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function byNameThenId(left: PlannerMember, right: PlannerMember): number {
  return left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
}

type Seat = {
  readonly date: IsoDate;
  readonly attendees: readonly PlannerMember[];
  readonly guestPortions: number;
  readonly servings: number;
};

function seatFor(input: PlannerInput, date: IsoDate): Seat {
  const away = new Set(
    input.events.flatMap((event) => (event.kind === "away" && event.date === date ? [event.memberId] : [])),
  );
  const attendees = input.members.filter((member) => !away.has(member.id)).sort(byNameThenId);
  const guestPortions = round2(
    input.events.reduce(
      (sum, event) => (event.kind === "guests" && event.date === date ? sum + event.portions : sum),
      0,
    ),
  );
  const servings = round2(attendees.reduce((sum, member) => sum + member.portionFactor, 0) + guestPortions);
  return { date, attendees, guestPortions, servings };
}

function cookFor(attendees: readonly PlannerMember[]): string | null {
  const usual = attendees.find((member) => member.usuallyCooks);
  const adult = attendees.find((member) => member.portionFactor >= 1);
  return (usual ?? adult ?? attendees[0])?.id ?? null;
}

export function buildSlots(input: PlannerInput): Seven<Slot> {
  const dates = weekDates(startOfWeek(input.weekOf));
  const seats = dates.map((date) => seatFor(input, date));

  const sourceOf = new Map<IsoDate, IsoDate | null>();
  let lastCookDate: IsoDate | null = null;
  for (const seat of seats) {
    const setting = input.household.dinners[weekdayOf(seat.date)];
    if (setting.kind === "cook" && seat.servings > 0) {
      lastCookDate = seat.date;
    } else if (setting.kind === "leftovers") {
      sourceOf.set(seat.date, lastCookDate);
    }
  }

  const slotFor = (seat: Seat): Slot => {
    const weekday = weekdayOf(seat.date);
    const setting = input.household.dinners[weekday];
    const base = {
      date: seat.date,
      weekday,
      attendees: seat.attendees.map((member) => member.id),
      guestPortions: seat.guestPortions,
      servings: seat.servings,
    };
    if (setting.kind === "leftovers") {
      const leftovers: LeftoversSlot = {
        ...base,
        kind: "leftovers",
        sourceDate: sourceOf.get(seat.date) ?? null,
      };
      return leftovers;
    }
    const fed = seats.filter((other) => sourceOf.get(other.date) === seat.date);
    const cook: CookSlot = {
      ...base,
      kind: "cook",
      maxMinutes: setting.maxMinutes,
      feeds: fed.map((other) => other.date),
      servingsToCook: round2(seat.servings + fed.reduce((sum, other) => sum + other.servings, 0)),
      cookMemberId: cookFor(seat.attendees),
    };
    return cook;
  };

  const [mon, tue, wed, thu, fri, sat, sun] = seats.map(slotFor);
  if (
    mon === undefined ||
    tue === undefined ||
    wed === undefined ||
    thu === undefined ||
    fri === undefined ||
    sat === undefined ||
    sun === undefined
  ) {
    throw new RangeError("a week must have seven nights");
  }
  return [mon, tue, wed, thu, fri, sat, sun];
}
