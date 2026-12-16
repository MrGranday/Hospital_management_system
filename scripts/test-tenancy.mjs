/* eslint-disable no-console */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const seedPassword = process.env.SEED_PASSWORD;

if (!supabaseUrl || !anonKey || !serviceKey || !seedPassword) {
  console.error("Missing env vars (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, SEED_PASSWORD).");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function signIn(hospitalCode, username) {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const email = `${username}@${hospitalCode}.medicore.binarycode.tech`;
  const { error } = await client.auth.signInWithPassword({
    email,
    password: seedPassword,
  });
  assert.ifError(error);
  return client;
}

async function run() {
  // 1. Anon cannot read patients
  const anon = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: anonPatients } = await anon.from("patients").select("id");
  assert.equal(anonPatients?.length ?? 0, 0, "Anon must not read patients");

  // 2. Get Test Hospital and Test Clinic IDs
  const { data: hospitals } = await admin
    .from("hospitals")
    .select("id, code")
    .in("code", ["test-hospital", "test-clinic"]);
  const testHospital = hospitals?.find((h) => h.code === "test-hospital");
  const testClinic = hospitals?.find((h) => h.code === "test-clinic");
  assert.ok(testHospital && testClinic, "Seeded hospitals must exist");

  // 3. Sign in as clinic.admin (Hospital B) and verify it sees 0 rows from Test Hospital (Hospital A)
  const clinicAdmin = await signIn("test-clinic", "clinic.admin");
  const { data: crossPatients, error: crossErr } = await clinicAdmin
    .from("patients")
    .select("id")
    .eq("hospital_id", testHospital.id);
  assert.ifError(crossErr);
  assert.equal(
    crossPatients?.length ?? 0,
    0,
    "Hospital B user must see 0 patients from Hospital A",
  );

  // 4. Hospital B user cannot insert a patient into Hospital A
  const { error: insertErr } = await clinicAdmin.from("patients").insert({
    hospital_id: testHospital.id,
    mrn: "CROSS-999",
    full_name: "Cross Tenant Attack",
    age_years: 25,
    sex: "male",
  });
  assert.ok(insertErr, "Hospital B user must not be able to insert into Hospital A");

  // 5. Sign in as test.admin (Hospital A) and verify it sees its own seeded patients
  const hospitalAdmin = await signIn("test-hospital", "test.admin");
  const { data: ownPatients, error: ownErr } = await hospitalAdmin
    .from("patients")
    .select("id, full_name");
  assert.ifError(ownErr);
  assert.ok(
    (ownPatients?.length ?? 0) >= 3,
    "Hospital A admin must see its own seeded patients",
  );

  console.log("Tenancy isolation test PASSED: Hospital B cannot read or write Hospital A.");
}

run().catch((err) => {
  console.error("Tenancy isolation test FAILED:", err);
  process.exit(1);
});
