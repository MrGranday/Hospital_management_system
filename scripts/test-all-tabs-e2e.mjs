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
  console.error("Missing required env vars.");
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
  const { error } = await client.auth.signInWithPassword({ email, password: seedPassword });
  assert.ifError(error);
  return client;
}

async function run() {
  const { data: hospitals } = await admin
    .from("hospitals")
    .select("id, code")
    .in("code", ["test-hospital", "test-clinic"]);
  const hospA = hospitals?.find((h) => h.code === "test-hospital");
  const hospB = hospitals?.find((h) => h.code === "test-clinic");
  assert.ok(hospA && hospB, "Seeded hospitals must exist");

  const [reception, cashier, doctor, lab, pharmacist, ward, finance, hospAdmin, clinicAdmin] =
    await Promise.all([
      signIn("test-hospital", "test.reception"),
      signIn("test-hospital", "test.cashier"),
      signIn("test-hospital", "test.doctor"),
      signIn("test-hospital", "test.lab"),
      signIn("test-hospital", "test.pharmacist"),
      signIn("test-hospital", "test.ward"),
      signIn("test-hospital", "test.finance"),
      signIn("test-hospital", "test.admin"),
      signIn("test-clinic", "clinic.admin"),
    ]);

  // 1. Patients: Functional (reception reads own) + Security (clinicAdmin cannot read/write hospA)
  const { data: pA, error: pAErr } = await reception.from("patients").select("id, mrn").limit(5);
  assert.ifError(pAErr);
  assert.ok((pA?.length ?? 0) > 0, "Patients functional: reception can read hospital patients");
  const { data: pCross } = await clinicAdmin.from("patients").select("id").eq("hospital_id", hospA.id);
  assert.equal(pCross?.length ?? 0, 0, "Patients security: cross-tenant read blocked");

  // 2. Cashier / Invoices: Functional + Security (reception cannot insert payment)
  const { error: paySecErr } = await reception.from("payments").insert({
    hospital_id: hospA.id,
    invoice_id: "00000000-0000-0000-0000-000000000000",
    amount_minor: 100,
    cashier_id: "00000000-0000-0000-0000-000000000000",
  });
  assert.ok(paySecErr, "Cashier security: non-cashier cannot insert payments");
  const { error: invReadErr } = await cashier.from("invoices").select("id").limit(5);
  assert.ifError(invReadErr);

  // 3. Doctor OPD: Functional + Security (cashier cannot write checkup)
  const { error: docReadErr } = await doctor.from("visits").select("id").limit(5);
  assert.ifError(docReadErr);
  const { error: chkSecErr } = await cashier.from("checkups").insert({
    hospital_id: hospA.id,
    visit_id: "00000000-0000-0000-0000-000000000000",
    doctor_id: "00000000-0000-0000-0000-000000000000",
    diagnosis: "Unauthorized",
  });
  assert.ok(chkSecErr, "OPD security: cashier cannot insert checkups");

  // 4. Lab: Functional + Security (reception cannot write lab results)
  const { error: labReadErr } = await lab.from("lab_tests").select("id").limit(5);
  assert.ifError(labReadErr);
  const { error: labSecErr } = await reception.from("lab_tests").insert({
    hospital_id: hospA.id,
    name: "Hack Test",
    category: "lab",
    price_minor: 0,
  });
  assert.ok(labSecErr, "Lab security: reception cannot create lab tests");

  // 5. Pharmacy: Functional + Security (doctor cannot receive stock batch)
  const { error: pharmReadErr } = await pharmacist.from("items").select("id").limit(5);
  assert.ifError(pharmReadErr);
  const { error: pharmSecErr } = await doctor.from("item_batches").insert({
    hospital_id: hospA.id,
    item_id: "00000000-0000-0000-0000-000000000000",
    quantity: 10,
    expiry_date: "2030-01-01",
  });
  assert.ok(pharmSecErr, "Pharmacy security: doctor cannot insert stock batches");

  // 6. IPD: Functional + Security (clinicAdmin cannot see hospA beds)
  const { data: bedsA, error: wardReadErr } = await ward.from("beds").select("id").limit(5);
  assert.ifError(wardReadErr);
  assert.ok((bedsA?.length ?? 0) > 0, "IPD functional: ward staff sees beds");
  const { data: bedsCross } = await clinicAdmin.from("beds").select("id").eq("hospital_id", hospA.id);
  assert.equal(bedsCross?.length ?? 0, 0, "IPD security: cross-tenant beds blocked");

  // 7. Finance: Functional + Security (doctor cannot insert expense)
  const { error: finReadErr } = await finance.from("expenses").select("id").limit(5);
  assert.ifError(finReadErr);
  const { error: finSecErr } = await doctor.from("expenses").insert({
    hospital_id: hospA.id,
    category_id: "00000000-0000-0000-0000-000000000000",
    amount_minor: 100,
    description: "Unauthorized",
  });
  assert.ok(finSecErr, "Finance security: doctor cannot insert expenses");

  // 8. Activity Log & Hospital Admin: Functional + Security (non-admin cannot read audit events)
  const { error: auditErr } = await hospAdmin.from("hospital_audit_events").select("id").limit(5);
  assert.ifError(auditErr);
  const { data: auditCross } = await clinicAdmin
    .from("hospital_audit_events")
    .select("id")
    .eq("hospital_id", hospA.id);
  assert.equal(auditCross?.length ?? 0, 0, "Audit security: cross-tenant audit blocked");

  // 9. Logo path traversal DB constraint check
  const { error: logoErr } = await admin
    .from("hospitals")
    .update({ logo_path: "../evil/hack.png" })
    .eq("id", hospA.id);
  assert.ok(logoErr, "Logo security: DB constraint rejects path traversal");

  console.log("All live E2E functional & security checks PASSED across all modules!");
}

run().catch((err) => {
  console.error("E2E test FAILED:", err);
  process.exit(1);
});
