export type VitalsReading = {
  bp: string;
  pulse: number | string;
  temp: number | string;
  spo2: number | string;
  pain: number | string;
  bmi: number | string;
};

export type VitalAlertKey = "bp" | "pulse" | "temperature" | "oxygen" | "pain" | "bmi";

export type VitalAlert = {
  key: VitalAlertKey;
  label: string;
};

function toNumber(value: number | string | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function calculateBmi(
  weightKg: number | string | null | undefined,
  heightCm: number | string | null | undefined,
): number | null {
  const weight = toNumber(weightKg);
  const height = toNumber(heightCm);
  if (weight === null || height === null || weight <= 0 || height <= 0) return null;
  const heightM = height / 100;
  return Math.round((weight / (heightM * heightM)) * 10) / 10;
}

export function getVitalAlerts(vitals: VitalsReading): VitalAlert[] {
  const alerts: VitalAlert[] = [];
  const [systolicText, diastolicText] = vitals.bp.split("/");
  const systolic = toNumber(systolicText);
  const diastolic = toNumber(diastolicText);
  const pulse = toNumber(vitals.pulse);
  const temperature = toNumber(vitals.temp);
  const oxygen = toNumber(vitals.spo2);
  const pain = toNumber(vitals.pain);
  const bmi = toNumber(vitals.bmi);

  if (
    (systolic !== null && systolic >= 140) ||
    (diastolic !== null && diastolic >= 90)
  ) {
    alerts.push({ key: "bp", label: "High blood pressure" });
  } else if (
    (systolic !== null && systolic < 90) ||
    (diastolic !== null && diastolic < 60)
  ) {
    alerts.push({ key: "bp", label: "Low blood pressure" });
  }

  if (pulse !== null && pulse > 100) {
    alerts.push({ key: "pulse", label: "High pulse" });
  } else if (pulse !== null && pulse < 60) {
    alerts.push({ key: "pulse", label: "Low pulse" });
  }

  if (temperature !== null && temperature >= 100.4) {
    alerts.push({ key: "temperature", label: "Fever" });
  } else if (temperature !== null && temperature <= 95) {
    alerts.push({ key: "temperature", label: "Low temperature" });
  }

  if (oxygen !== null && oxygen < 95) {
    alerts.push({ key: "oxygen", label: "Low oxygen saturation" });
  }

  if (pain !== null && pain >= 7) {
    alerts.push({ key: "pain", label: "Severe pain" });
  }

  if (bmi !== null && bmi >= 30) {
    alerts.push({ key: "bmi", label: "High BMI" });
  } else if (bmi !== null && bmi < 18.5) {
    alerts.push({ key: "bmi", label: "Low BMI" });
  }

  return alerts;
}
