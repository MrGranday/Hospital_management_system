import "server-only";

const SENSITIVE_KEY_PATTERN =
  /(password|passcode|token|secret|otp|mrn|phone|email|full_?name|national_?id|ssn|address|dob|date_?of_?birth|authorization|cookie|session)/i;

const MAX_DEPTH = 4;

export function scrubSensitiveData(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }
  if (depth >= MAX_DEPTH) return "[TRUNCATED]";
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => scrubSensitiveData(item, depth + 1));
  }
  if (typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      output[k] = SENSITIVE_KEY_PATTERN.test(k) ? "[REDACTED]" : scrubSensitiveData(v, depth + 1);
    }
    return output;
  }
  return "[UNSERIALIZABLE]";
}

export type LogMeta = {
  requestId?: string;
  hospitalId?: string | null;
  userId?: string | null;
  action: string;
  errorCode?: string;
  details?: Record<string, unknown>;
};

function emit(level: "info" | "warn" | "error", meta: LogMeta): void {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    requestId: meta.requestId ?? null,
    hospitalId: meta.hospitalId ?? null,
    userId: meta.userId ?? null,
    action: meta.action,
    errorCode: meta.errorCode ?? null,
    details: meta.details ? scrubSensitiveData(meta.details) : undefined,
  });

  if (level === "error") {
    process.stderr.write(`${payload}\n`);
  } else {
    process.stdout.write(`${payload}\n`);
  }
}

export const logger = {
  info: (meta: LogMeta) => emit("info", meta),
  warn: (meta: LogMeta) => emit("warn", meta),
  error: (meta: LogMeta) => emit("error", meta),
};
