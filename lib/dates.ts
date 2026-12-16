export type IsoDate = string & { readonly __brand: "IsoDate" };

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};

export const WEEKDAY_NAMES: Record<Weekday, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtc(date: IsoDate): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function fromUtc(ms: number): IsoDate {
  const iso = new Date(ms).toISOString().slice(0, 10);
  if (!isIsoDate(iso)) {
    throw new RangeError(`not a calendar date: ${ms}`);
  }
  return iso;
}

export function isIsoDate(value: string): value is IsoDate {
  if (!ISO_DATE.test(value)) {
    return false;
  }
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

export function toIsoDate(value: string): IsoDate {
  if (!isIsoDate(value)) {
    throw new RangeError(`not a calendar date: ${value}`);
  }
  return value;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function isoWeekdayNumber(date: IsoDate): number {
  const day = new Date(toUtc(date)).getUTCDay();
  return day === 0 ? 7 : day;
}

export function weekdayOf(date: IsoDate): Weekday {
  const weekday = WEEKDAYS[isoWeekdayNumber(date) - 1];
  if (weekday === undefined) {
    throw new RangeError(`no weekday for ${date}`);
  }
  return weekday;
}

export function weekdayFromNumber(isoWeekday: number): Weekday {
  const weekday = WEEKDAYS[isoWeekday - 1];
  if (weekday === undefined) {
    throw new RangeError(`weekday number out of range: ${isoWeekday}`);
  }
  return weekday;
}

export function weekdayNumber(weekday: Weekday): number {
  return WEEKDAYS.indexOf(weekday) + 1;
}

export function startOfWeek(date: IsoDate): IsoDate {
  return addDays(date, 1 - isoWeekdayNumber(date));
}

export function nextWeekStart(today: IsoDate): IsoDate {
  return addDays(startOfWeek(today), 7);
}

export type Seven<T> = readonly [T, T, T, T, T, T, T];

export function weekDates(weekStart: IsoDate): Seven<IsoDate> {
  return [
    weekStart,
    addDays(weekStart, 1),
    addDays(weekStart, 2),
    addDays(weekStart, 3),
    addDays(weekStart, 4),
    addDays(weekStart, 5),
    addDays(weekStart, 6),
  ];
}

export function formatDayMonth(date: IsoDate): string {
  const utc = new Date(toUtc(date));
  return `${utc.getUTCDate()} ${MONTHS[utc.getUTCMonth()]}`;
}

export function formatWeekRange(weekStart: IsoDate): string {
  const end = addDays(weekStart, 6);
  return `${WEEKDAY_LABELS.mon} ${formatDayMonth(weekStart)} – ${WEEKDAY_LABELS.sun} ${formatDayMonth(end)}`;
}

export function formatLongDate(date: IsoDate): string {
  return `${WEEKDAY_NAMES[weekdayOf(date)]} ${formatDayMonth(date)}`;
}

export function todayInTimeZone(now: Date, timeZone: string): IsoDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  if (!isIsoDate(parts)) {
    throw new RangeError(`could not format today in ${timeZone}`);
  }
  return parts;
}
