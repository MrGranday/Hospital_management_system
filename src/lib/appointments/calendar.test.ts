import { describe, expect, it } from "vitest";

import { addDays, startOfWeek, toDateKey, weekDateKeys } from "@/lib/appointments/calendar";

describe("appointment calendar helpers", () => {
  it("starts the week on Monday", () => {
    expect(toDateKey(startOfWeek(new Date(2026, 11, 13)))).toBe("2026-12-07");
  });

  it("treats Sunday as the end of the week", () => {
    expect(toDateKey(startOfWeek(new Date(2026, 11, 20)))).toBe("2026-12-14");
  });

  it("returns seven consecutive day keys across a month boundary", () => {
    expect(weekDateKeys(new Date(2026, 11, 30))).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  it("adds days without mutating the input", () => {
    const input = new Date(2026, 0, 1);
    expect(toDateKey(addDays(input, -1))).toBe("2025-12-31");
    expect(toDateKey(input)).toBe("2026-01-01");
  });
});
