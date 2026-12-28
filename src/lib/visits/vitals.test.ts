import { describe, expect, it } from "vitest";

import { calculateBmi, getVitalAlerts, type VitalsReading } from "./vitals";

const normal: VitalsReading = {
  bp: "120/80",
  pulse: 72,
  temp: 98.6,
  spo2: 98,
  pain: 0,
  bmi: 22.9,
};

describe("clinical vitals helpers", () => {
  it("calculates BMI from weight and height", () => {
    expect(calculateBmi(70, 175)).toBe(22.9);
    expect(calculateBmi("70", "175")).toBe(22.9);
  });

  it("returns no BMI when weight or height is missing or invalid", () => {
    expect(calculateBmi(null, 175)).toBeNull();
    expect(calculateBmi(70, 0)).toBeNull();
    expect(calculateBmi("", 175)).toBeNull();
    expect(calculateBmi(70, "\u2014")).toBeNull();
  });

  it("does not flag normal vitals", () => {
    expect(getVitalAlerts(normal)).toEqual([]);
  });

  it("flags high blood pressure and fever", () => {
    expect(getVitalAlerts({ ...normal, bp: "150/95", temp: 101.2 })).toEqual([
      { key: "bp", label: "High blood pressure" },
      { key: "temperature", label: "Fever" },
    ]);
  });

  it("flags low oxygen, severe pain and high BMI", () => {
    expect(getVitalAlerts({ ...normal, spo2: 91, pain: 8, bmi: 31.2 })).toEqual([
      { key: "oxygen", label: "Low oxygen saturation" },
      { key: "pain", label: "Severe pain" },
      { key: "bmi", label: "High BMI" },
    ]);
  });

  it("flags low blood pressure, low pulse and low BMI", () => {
    expect(getVitalAlerts({ ...normal, bp: "85/55", pulse: 52, bmi: 17.4 })).toEqual([
      { key: "bp", label: "Low blood pressure" },
      { key: "pulse", label: "Low pulse" },
      { key: "bmi", label: "Low BMI" },
    ]);
  });

  it("ignores unreadable values", () => {
    expect(
      getVitalAlerts({
        ...normal,
        bp: "\u2014",
        pulse: "\u2014",
        temp: "\u2014",
        spo2: "\u2014",
        pain: "\u2014",
        bmi: "\u2014",
      }),
    ).toEqual([]);
  });
});
