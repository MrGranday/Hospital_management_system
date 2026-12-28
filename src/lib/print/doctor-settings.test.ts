import { describe, expect, it } from "vitest";

import {
  parseDoctorSettingsFormData,
  mapDoctorProfileSettings,
} from "@/lib/print/doctor-settings";
import {
  isRtlPrintLanguage,
  printFrequency,
  printInstruction,
} from "@/lib/i18n/print-labels";

describe("doctor prescription settings", () => {
  it("maps missing database settings to safe defaults", () => {
    const settings = mapDoctorProfileSettings(null);
    expect(settings.printPaperSize).toBe("A4");
    expect(settings.printLanguage).toBe("en");
    expect(settings.printShowAllergies).toBe(true);
  });

  it("parses unchecked toggles as false and keeps checked toggles", () => {
    const form = new FormData();
    form.set("printPaperSize", "A5");
    form.set("printLanguage", "fa");
    form.set("printShowComplaint", "on");
    form.set("printShowAllergies", "on");
    const settings = parseDoctorSettingsFormData(form);
    expect(settings.printPaperSize).toBe("A5");
    expect(settings.printLanguage).toBe("fa");
    expect(settings.printShowComplaint).toBe(true);
    expect(settings.printShowHistory).toBe(false);
    expect(settings.printShowAllergies).toBe(true);
  });
});

describe("print translations", () => {
  it("marks Dari and Pashto as right-to-left", () => {
    expect(isRtlPrintLanguage("fa")).toBe(true);
    expect(isRtlPrintLanguage("ps")).toBe(true);
    expect(isRtlPrintLanguage("en")).toBe(false);
  });

  it("translates structured frequency and instruction labels", () => {
    expect(printFrequency("Morning + Night", "fa")).toBe("صبح + شب");
    expect(printFrequency("Morning + Night", "ps")).toBe("سهار + شپه");
    expect(printInstruction("After food", "ps")).toBe("د خوړو وروسته");
    expect(printFrequency("Morning + Night", "en")).toBe("Morning + Night");
  });
});
