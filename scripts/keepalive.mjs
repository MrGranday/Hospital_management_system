#!/usr/bin/env node
import process from "node:process";

const TIMEOUT_MS = 15_000;
const USER_AGENT = "medicore-keepalive/1.0";

function readEnv(name) {
  const value = (process.env[name] ?? "").trim();
  return value.length > 0 ? value : null;
}

async function requestJson(url, options) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
      ...options.headers,
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  const text = await response.text();
  let body = null;
  try {
    body = text.length > 0 ? JSON.parse(text) : null;
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return body;
}

async function checkAppHealth(url) {
  const body = await requestJson(url, { method: "GET" });
  if (!body || body.status !== "ok" || body.database !== "reachable") {
    throw new Error("Health endpoint did not report a reachable database");
  }
  return `app health ok (${url})`;
}

async function pingSupabaseDatabase(baseUrl, apiKey) {
  const url = `${baseUrl.replace(/\/+$/, "")}/rest/v1/rpc/preload_hospital`;
  const headers = {
    apikey: apiKey,
    "Content-Type": "application/json",
  };
  if (apiKey.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  await requestJson(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_code: "__keepalive__" }),
  });
  return `supabase rest ok (${baseUrl})`;
}

function log(message) {
  process.stdout.write(`${message}\n`);
}

function logError(message) {
  process.stderr.write(`${message}\n`);
}

async function main() {
  const healthUrl = readEnv("HEALTHCHECK_URL");
  if (healthUrl) {
    const detail = await checkAppHealth(healthUrl);
    log(`[keepalive] ${detail} at ${new Date().toISOString()}`);
    return;
  }

  const supabaseUrl = readEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseKey = readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (supabaseUrl && supabaseKey) {
    const detail = await pingSupabaseDatabase(supabaseUrl, supabaseKey);
    log(`[keepalive] ${detail} at ${new Date().toISOString()}`);
    return;
  }

  throw new Error(
    "Missing configuration: set HEALTHCHECK_URL or both NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY",
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  logError(`[keepalive] failed: ${message}`);
  process.exit(1);
});
