export const DEFAULT_HOSPITAL_TIMEZONE = "Asia/Kabul";

export type CalendarSystem = "gregorian" | "jalali" | "hijri";

export function isCalendarSystem(value: unknown): value is CalendarSystem {
  return value === "gregorian" || value === "jalali" || value === "hijri";
}

function calendarLocale(calendar: CalendarSystem): string {
  if (calendar === "jalali") return "en-u-ca-persian";
  if (calendar === "hijri") return "en-u-ca-islamic-umalqura";
  return "en-GB";
}

function formatCalendarDate(date: Date, calendar: CalendarSystem, timeZone: string): string {
  if (calendar === "gregorian") {
    return date.toLocaleDateString("en-GB", {
      timeZone,
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  const formatter = new Intl.DateTimeFormat(calendarLocale(calendar), {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let year = "";
  let month = "";
  let day = "";
  for (const part of formatter.formatToParts(date)) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
  }
  return `${year}/${month}/${day}`;
}

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const result: ZonedParts = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const part of formatter.formatToParts(date)) {
    if (part.type === "literal") continue;
    const value = Number(part.value);
    if (part.type === "year") result.year = value;
    else if (part.type === "month") result.month = value;
    else if (part.type === "day") result.day = value;
    else if (part.type === "hour") result.hour = value;
    else if (part.type === "minute") result.minute = value;
    else if (part.type === "second") result.second = value;
  }
  return result;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function offsetMs(date: Date, timeZone: string): number {
  const parts = zonedParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function todayInTimeZone(
  timeZone = DEFAULT_HOSPITAL_TIMEZONE,
  now = new Date(),
): string {
  const parts = zonedParts(now, timeZone);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

function parseIsoDate(isoDate: string): [number, number, number] {
  const parts = isoDate.split("-").map(Number);
  return [parts[0] ?? 0, parts[1] ?? 1, parts[2] ?? 1];
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = parseIsoDate(value);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = parseIsoDate(isoDate);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function zonedMidnightUtc(isoDate: string, timeZone: string): Date {
  const [year, month, day] = parseIsoDate(isoDate);
  const wall = Date.UTC(year, month - 1, day, 0, 0, 0);
  const firstGuess = wall - offsetMs(new Date(wall), timeZone);
  const secondOffset = offsetMs(new Date(firstGuess), timeZone);
  return new Date(wall - secondOffset);
}

export function dayRangeInTimeZone(
  isoDate: string,
  timeZone = DEFAULT_HOSPITAL_TIMEZONE,
): { startIso: string; endExclusiveIso: string } {
  const start = zonedMidnightUtc(isoDate, timeZone);
  const end = zonedMidnightUtc(addDaysIso(isoDate, 1), timeZone);
  return { startIso: start.toISOString(), endExclusiveIso: end.toISOString() };
}

export function formatIsoDateForDisplay(
  isoDate: string,
  timeZone = DEFAULT_HOSPITAL_TIMEZONE,
  calendar: CalendarSystem = "gregorian",
): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [year, month, day] = parseIsoDate(isoDate);
  return formatCalendarDate(new Date(Date.UTC(year, month - 1, day)), calendar, "UTC");
}

export function formatTimestampForDisplay(
  timestamp: string | Date,
  timeZone = DEFAULT_HOSPITAL_TIMEZONE,
  calendar: CalendarSystem = "gregorian",
): string {
  return formatCalendarDate(new Date(timestamp), calendar, timeZone);
}
