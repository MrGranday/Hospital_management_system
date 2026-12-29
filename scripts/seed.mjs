/* eslint-disable no-console */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnv();

const allowFlag =
  process.argv.includes("--allow-seed") || process.env.ALLOW_SEED === "true";
if (!allowFlag) {
  console.error(
    "Refusing to seed: pass --allow-seed or set ALLOW_SEED=true.",
  );
  process.exit(1);
}

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const seedPassword = process.env.SEED_PASSWORD;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.");
  process.exit(1);
}

if (!seedPassword || seedPassword.length < 12) {
  console.error(
    "Missing or too-short SEED_PASSWORD env var (must be at least 12 characters).",
  );
  process.exit(1);
}

const OLD_PROJECT_REF = "ptzkkbqxjampmukdmkfx";

const projectRef = (() => {
  try {
    return new URL(supabaseUrl).hostname.split(".")[0];
  } catch {
    return "unknown";
  }
})();

if (projectRef === OLD_PROJECT_REF && process.env.ALLOW_RESET_PROJECT_SEED !== "true") {
  console.error(
    `Refusing to seed (${OLD_PROJECT_REF}) without ALLOW_RESET_PROJECT_SEED=true.`,
  );
  process.exit(1);
}

console.log(`Seeding target Supabase project: ${projectRef} (${supabaseUrl})`);

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const LOGIN_DOMAIN = "medicore.binarycode.tech";
const toEmail = (code, username) => `${username}@${code}.${LOGIN_DOMAIN}`;

async function ensureAuthUser(email, password) {
  const { data: listed, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listErr) throw listErr;
  const existing = listed.users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase(),
  );
  if (existing) {
    const { error: updErr } = await admin.auth.admin.updateUserById(
      existing.id,
      { password, email_confirm: true },
    );
    if (updErr) throw updErr;
    return existing.id;
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  return data.user.id;
}

async function ensureHospital({ code, name_en, name_local, has_ipd }) {
  const { data: existing, error: selErr } = await admin
    .from("hospitals")
    .select("id")
    .eq("code", code)
    .maybeSingle();
  if (selErr) throw selErr;

  if (existing) return existing.id;

  const { data: inserted, error: insErr } = await admin
    .from("hospitals")
    .insert({
      code,
      name_en,
      name_local,
      address: "Kabul, Afghanistan",
      phones: ["0700000000"],
      status: "active",
      has_ipd,
      timezone: "Asia/Kabul",
      currency: "AFN",
    })
    .select("id")
    .single();
  if (insErr) throw insErr;

  const { error: setErr } = await admin.from("hospital_settings").upsert({
    hospital_id: inserted.id,
    calendar: "gregorian",
    print_language: "en",
  });
  if (setErr) throw setErr;

  return inserted.id;
}

async function ensureDefaultExpenseCategory(hospitalId, createdBy) {
  const { data: existing, error: selectErr } = await admin
    .from("expense_categories")
    .select("id")
    .eq("hospital_id", hospitalId)
    .eq("name", "General")
    .maybeSingle();
  if (selectErr) throw selectErr;
  if (existing) return;

  const { error } = await admin.from("expense_categories").insert({
    hospital_id: hospitalId,
    name: "General",
    created_by: createdBy,
  });
  if (error) throw error;
}

async function ensureUser({ hospitalId, hospitalCode, username, fullName, role }) {
  const email = toEmail(hospitalCode, username);
  const userId = await ensureAuthUser(email, seedPassword);

  const { error } = await admin.from("profiles").upsert(
    {
      user_id: userId,
      hospital_id: hospitalId,
      username,
      full_name: fullName,
      role,
      is_active: true,
      must_change_password: false,
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
  return userId;
}

async function run() {
  // 1. Super admin
  await ensureUser({
    hospitalId: null,
    hospitalCode: "platform",
    username: "super.admin",
    fullName: "Platform Super Admin",
    role: "super_admin",
  });

  // 2. Test Hospital (with IPD) and Test Clinic (without IPD)
  const testHospitalId = await ensureHospital({
    code: "test-hospital",
    name_en: "Test Hospital",
    name_local: "شفاخانه آزمایشی",
    has_ipd: true,
  });

  const testClinicId = await ensureHospital({
    code: "test-clinic",
    name_en: "Test Clinic",
    name_local: "کلینیک آزمایشی",
    has_ipd: false,
  });

  // 3. One user per role in Test Hospital + 2nd doctor + Test Clinic admin
  const adminId = await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.admin",
    fullName: "Test Hospital Admin",
    role: "hospital_admin",
  });
  await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.reception",
    fullName: "Test Receptionist",
    role: "receptionist",
  });
  const doc1Id = await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.doctor",
    fullName: "Dr. Karim Rahimi",
    role: "doctor",
  });
  const doc2Id = await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.doctor2",
    fullName: "Dr. Nadia Ahmadi",
    role: "doctor",
  });
  await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.cashier",
    fullName: "Test Cashier",
    role: "cashier",
  });
  await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.pharmacist",
    fullName: "Test Pharmacist",
    role: "pharmacist",
  });
  await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.lab",
    fullName: "Test Lab Technician",
    role: "lab_technician",
  });
  await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.ward",
    fullName: "Test Ward Staff",
    role: "ward_staff",
  });
  await ensureUser({
    hospitalId: testHospitalId,
    hospitalCode: "test-hospital",
    username: "test.finance",
    fullName: "Test Finance Manager",
    role: "finance_manager",
  });
  const clinicAdminId = await ensureUser({
    hospitalId: testClinicId,
    hospitalCode: "test-clinic",
    username: "clinic.admin",
    fullName: "Test Clinic Admin",
    role: "hospital_admin",
  });

  await ensureDefaultExpenseCategory(testHospitalId, adminId);
  await ensureDefaultExpenseCategory(testClinicId, clinicAdminId);

  // 4. 2 Departments
  const deptNames = ["General Medicine", "Pediatrics"];
  const deptIds = {};
  for (const name of deptNames) {
    const { data: existing } = await admin
      .from("departments")
      .select("id")
      .eq("hospital_id", testHospitalId)
      .eq("name", name)
      .maybeSingle();
    if (existing) {
      deptIds[name] = existing.id;
    } else {
      const { data, error } = await admin
        .from("departments")
        .insert({ hospital_id: testHospitalId, name, created_by: adminId })
        .select("id")
        .single();
      if (error) throw error;
      deptIds[name] = data.id;
    }
  }

  // 5. 2 Doctor profiles
  const doctors = [
    {
      user_id: doc1Id,
      department_id: deptIds["General Medicine"],
      consultation_fee_minor: 500,
      prescription_header: "Dr. Karim Rahimi — MD, General Physician (License: AF-MD-101)",
      prescription_footer: "Follow up as advised.",
    },
    {
      user_id: doc2Id,
      department_id: deptIds["Pediatrics"],
      consultation_fee_minor: 600,
      prescription_header: "Dr. Nadia Ahmadi — MD, Pediatrician (License: AF-MD-102)",
      prescription_footer: "Follow up as advised.",
    },
  ];
  for (const doc of doctors) {
    const { error } = await admin.from("doctor_profiles").upsert(
      {
        hospital_id: testHospitalId,
        created_by: adminId,
        ...doc,
      },
      { onConflict: "hospital_id,user_id" },
    );
    if (error) throw error;
  }

  // 6. 10 Medicines (1 expired, 1 low stock)
  const medicines = [
    { brand: "Panadol", generic: "Paracetamol", form: "Tablet", strength: "500mg", price: 20, low: 10, qty: 100, exp: "2028-12-31" },
    { brand: "Amoxil", generic: "Amoxicillin", form: "Capsule", strength: "500mg", price: 50, low: 10, qty: 80, exp: "2028-06-30" },
    { brand: "Augmentin", generic: "Co-amoxiclav", form: "Tablet", strength: "625mg", price: 120, low: 10, qty: 50, exp: "2028-09-30" },
    { brand: "Brufen", generic: "Ibuprofen", form: "Tablet", strength: "400mg", price: 30, low: 10, qty: 90, exp: "2028-10-31" },
    { brand: "Flagyl", generic: "Metronidazole", form: "Tablet", strength: "400mg", price: 25, low: 10, qty: 60, exp: "2028-11-30" },
    { brand: "Omeprazole", generic: "Omeprazole", form: "Capsule", strength: "20mg", price: 40, low: 10, qty: 70, exp: "2028-07-31" },
    { brand: "Cetirizine", generic: "Cetirizine", form: "Tablet", strength: "10mg", price: 20, low: 10, qty: 60, exp: "2028-08-31" },
    { brand: "ORS", generic: "Oral Rehydration Salts", form: "Sachet", strength: "20.5g", price: 15, low: 15, qty: 120, exp: "2029-01-31" },
    { brand: "Azithro", generic: "Azithromycin", form: "Tablet", strength: "500mg", price: 100, low: 20, qty: 5, exp: "2028-05-31" }, // low stock
    { brand: "CiproOld", generic: "Ciprofloxacin", form: "Tablet", strength: "500mg", price: 60, low: 10, qty: 25, exp: "2024-01-01" }, // expired
  ];

  for (const m of medicines) {
    const { data: existing } = await admin
      .from("items")
      .select("id")
      .eq("hospital_id", testHospitalId)
      .eq("brand_name", m.brand)
      .maybeSingle();

    let itemId = existing?.id;
    if (!itemId) {
      const { data: ins, error: itemErr } = await admin
        .from("items")
        .insert({
          hospital_id: testHospitalId,
          brand_name: m.brand,
          generic_name: m.generic,
          form: m.form,
          strength: m.strength,
          sale_price_minor: m.price,
          low_stock_level: m.low,
          created_by: adminId,
        })
        .select("id")
        .single();
      if (itemErr) throw itemErr;
      itemId = ins.id;
    }

    const { data: batchExist } = await admin
      .from("item_batches")
      .select("id")
      .eq("hospital_id", testHospitalId)
      .eq("item_id", itemId)
      .maybeSingle();
    let batchId = batchExist?.id;
    if (!batchExist) {
      const purchasePriceMinor = Math.max(1, Math.floor(m.price * 0.6));
      const { data: batch, error: batchErr } = await admin
        .from("item_batches")
        .insert({
          hospital_id: testHospitalId,
          item_id: itemId,
          quantity: m.qty,
          expiry_date: m.exp,
          purchase_price_minor: purchasePriceMinor,
          supplier_name: "Kabul Pharma Wholesale",
          created_by: adminId,
        })
        .select("id")
        .single();
      if (batchErr) throw batchErr;
      batchId = batch.id;
    }

    const { data: receiveMovement } = await admin
      .from("stock_movements")
      .select("id")
      .eq("hospital_id", testHospitalId)
      .eq("batch_id", batchId)
      .eq("movement_type", "receive")
      .maybeSingle();
    if (!receiveMovement) {
      const { error: movementErr } = await admin.from("stock_movements").insert({
        hospital_id: testHospitalId,
        item_id: itemId,
        batch_id: batchId,
        quantity_change: m.qty,
        movement_type: "receive",
        note: "Supplier: Kabul Pharma Wholesale",
        created_by: adminId,
      });
      if (movementErr) throw movementErr;
    }
  }

  // 7. 5 Lab & Radiology tests
  const tests = [
    { name: "CBC (Complete Blood Count)", category: "lab", price_minor: 300, unit: "10^9/L", normal_range: "4.0 - 11.0" },
    { name: "Blood Sugar (FBS)", category: "lab", price_minor: 150, unit: "mg/dL", normal_range: "70 - 100" },
    { name: "Urinalysis", category: "lab", price_minor: 150, unit: "-", normal_range: "Normal" },
    { name: "Chest X-Ray", category: "radiology", price_minor: 600, unit: "-", normal_range: "Clear lung fields" },
    { name: "Abdominal Ultrasound", category: "radiology", price_minor: 800, unit: "-", normal_range: "Normal" },
  ];
  for (const t of tests) {
    const { data: existing } = await admin
      .from("lab_tests")
      .select("id")
      .eq("hospital_id", testHospitalId)
      .eq("name", t.name)
      .maybeSingle();
    if (!existing) {
      const { error } = await admin.from("lab_tests").insert({
        hospital_id: testHospitalId,
        created_by: adminId,
        ...t,
      });
      if (error) throw error;
    }
  }

  // 8. 1 Ward with 4 Beds
  let wardId;
  const { data: wardExist } = await admin
    .from("wards")
    .select("id")
    .eq("hospital_id", testHospitalId)
    .eq("name", "General Ward")
    .maybeSingle();
  if (wardExist) {
    wardId = wardExist.id;
  } else {
    const { data: wardIns, error: wardErr } = await admin
      .from("wards")
      .insert({ hospital_id: testHospitalId, name: "General Ward", created_by: adminId })
      .select("id")
      .single();
    if (wardErr) throw wardErr;
    wardId = wardIns.id;
  }

  for (const bedNumber of ["B-101", "B-102", "B-103", "B-104"]) {
    const { data: bedExist } = await admin
      .from("beds")
      .select("id")
      .eq("hospital_id", testHospitalId)
      .eq("ward_id", wardId)
      .eq("bed_number", bedNumber)
      .maybeSingle();
    if (!bedExist) {
      const { error: bedErr } = await admin.from("beds").insert({
        hospital_id: testHospitalId,
        ward_id: wardId,
        bed_number: bedNumber,
        daily_price_minor: 1000,
        status: "free",
        created_by: adminId,
      });
      if (bedErr) throw bedErr;
    }
  }

  // 9. Fake patients
  const patients = [
    { mrn: "P-1001", full_name: "Ahmad", father_name: "Mahmood", phone: "0700200001", age_years: 32, sex: "male", address: "Karte 4, Kabul" },
    { mrn: "P-1002", full_name: "Fatima", father_name: "Hassan", phone: "0700200002", age_years: 27, sex: "female", address: "Shahr-e-Naw, Kabul" },
    { mrn: "P-1003", full_name: "Bilal", father_name: "Karim", phone: "0700200003", age_years: 8, sex: "male", address: "Khair Khana, Kabul" },
  ];
  for (const p of patients) {
    const { error } = await admin.from("patients").upsert(
      {
        hospital_id: testHospitalId,
        created_by: adminId,
        ...p,
      },
      { onConflict: "hospital_id,mrn" },
    );
    if (error) throw error;
  }
  const { data: existingMrnCounter } = await admin
    .from("hospital_counters")
    .select("value")
    .eq("hospital_id", testHospitalId)
    .eq("counter_key", "patient_mrn")
    .maybeSingle();
  const highestSeedMrn = Math.max(
    ...patients.map((p) => Number(p.mrn.replace(/\D/g, ""))),
  );
  const { error: mrnCounterError } = await admin.from("hospital_counters").upsert(
    {
      hospital_id: testHospitalId,
      counter_key: "patient_mrn",
      value: Math.max(Number(existingMrnCounter?.value ?? 0), highestSeedMrn),
    },
    { onConflict: "hospital_id,counter_key" },
  );
  if (mrnCounterError) throw mrnCounterError;

  console.log("Seed completed successfully.");
  console.log("Hospital code: test-hospital (has_ipd=true), test-clinic (has_ipd=false)");
  console.log("Users: super.admin (platform), test.admin, test.reception, test.doctor, test.doctor2, test.cashier, test.pharmacist, test.lab, test.ward, test.finance");
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
