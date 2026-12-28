import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  dayRangeInTimeZone,
  formatIsoDateForDisplay,
  formatTimestampForDisplay,
  isCalendarSystem,
  isValidIsoDate,
  todayInTimeZone,
} from "@/lib/time/hospital-time";

describe("hospital time helpers", () => {
  it("uses the hospital timezone for today instead of UTC", () => {
    const lateUtc = new Date("2026-12-27T21:00:00.000Z");
    expect(todayInTimeZone("Asia/Kabul", lateUtc)).toBe("2026-12-28");
    expect(todayInTimeZone("UTC", lateUtc)).toBe("2026-12-27");
  });

  it("computes Kabul day boundaries with the +04:30 offset", () => {
    const range = dayRangeInTimeZone("2026-12-28", "Asia/Kabul");
    expect(range.startIso).toBe("2026-12-27T19:30:00.000Z");
    expect(range.endExclusiveIso).toBe("2026-12-28T19:30:00.000Z");
  });

  it("handles DST offsets when building local day boundaries", () => {
    const range = dayRangeInTimeZone("2026-07-01", "America/New_York");
    expect(range.startIso).toBe("2026-07-01T04:00:00.000Z");
    expect(range.endExclusiveIso).toBe("2026-07-02T04:00:00.000Z");
  });

  it("adds days across month and year boundaries", () => {
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("validates calendar dates", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("28-02-2026")).toBe(false);
  });

  it("formats date-only and timestamp values without shifting the date", () => {
    expect(formatIsoDateForDisplay("2026-12-28")).toBe("28 Dec 2026");
    expect(formatTimestampForDisplay("2026-12-27T20:00:00.000Z", "Asia/Kabul")).toBe(
      "28 Dec 2026",
    );
  });

  it("converts display dates to Solar and Lunar Hijri calendars", () => {
    expect(formatIsoDateForDisplay("2026-12-28", "Asia/Kabul", "jalali")).toBe("1405/10/07");
    expect(formatIsoDateForDisplay("2026-12-28", "Asia/Kabul", "hijri")).toBe("1448/07/19");
    expect(formatTimestampForDisplay("2026-12-27T20:00:00.000Z", "Asia/Kabul", "jalali")).toBe(
      "1405/10/07",
    );
  });

  it("recognizes supported calendar settings only", () => {
    expect(isCalendarSystem("hijri")).toBe(true);
    expect(isCalendarSystem("jalali")).toBe(true);
    expect(isCalendarSystem("gregorian")).toBe(true);
    expect(isCalendarSystem("unknown")).toBe(false);
  });
});
