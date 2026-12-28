-- Seed pharmacy data for Al Noor Hospital
-- Hospital ID: a35023d7-05ad-494d-8499-460f71c301c9
-- Run this against the remote database with: npx supabase db query --remote ptzkkbqxjampmukdmkfx --yes -f supabase/seed_alnoor_pharmacy.sql

-- First, ensure we have a default stock location for this hospital
INSERT INTO public.stock_locations (hospital_id, name, type, is_active)
VALUES ('a35023d7-05ad-494d-8499-460f71c301c9', 'Main Pharmacy', 'pharmacy', true)
ON CONFLICT DO NOTHING;

-- Get the stock location ID for batch inserts
-- (We'll reference it in the batch inserts)

-- Insert all pharmacy items
-- We use a CTE to generate UUIDs and then insert items and batches

WITH medicine_data AS (
  SELECT * FROM (VALUES
    -- (sku, name, generic_name, strength, dosage_form, category, unit, reorder_level, requires_prescription, is_controlled, batch_no, expiry_date, cost_price_minor, sale_price_minor, currency)
    ('AAM-PAN-001', 'Aam Panna', 'Sodium Chloride 265 mg + Potassium Chloride 300 mg + Magnesium Sulphate 100 mg + Zinc Sulphate 43.5 mg + Vitamin C 40 mg', 'per effervescent tablet', 'Effervescent Tablet', 'Nutrition – Electrolyte and hydration support', 'piece', 10, false, false, 'BATCH001', '2026-12-31', 20000, 29900, 'AFN'),
    ('ABI-ASP-150', 'Abiclop-ASP 150', 'Clopidogrel 75 mg + Aspirin 150 mg (Pellets Form)', '', 'Capsule', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH002', '2026-12-31', 80000, 99000, 'AFN'),
    ('ABO-CRM-001', 'Abonil', 'Permethrin Cream 5%', '', 'Topical Cream', 'Dermatology', 'tube', 10, false, false, 'BATCH003', '2026-12-31', 5000, 6216, 'AFN'),
    ('ABO-LOT-001', 'Abonil', 'Permethrin Lotion 5% + Cetrimide 0.01%', '', 'Topical Lotion', 'Dermatology', 'bottle', 10, false, false, 'BATCH004', '2026-12-31', 20000, 24900, 'AFN'),
    ('ACA-MET-500', 'Acarest-M (50/500)', 'Acarbose 50 mg + Metformin 500 mg', '', 'Tablet', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH005', '2026-12-31', 120000, 149000, 'AFN'),
    ('ACA-25-001', 'Acarest-25', 'Acarbose 25 mg', '', 'Tablet', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH006', '2026-12-31', 60000, 79500, 'AFN'),
    ('ACA-50-001', 'Acarest-50', 'Acarbose 50 mg', '', 'Tablet', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH007', '2026-12-31', 100000, 135000, 'AFN'),
    ('ACC-SPA-001', 'Accu-Spas', 'Dicyclomine 20 mg + Paracetamol 325 mg', '', 'Tablet', 'G.P. + Gynaecology', 'piece', 10, false, false, 'BATCH008', '2026-12-31', 50000, 60000, 'AFN'),
    ('ACE-PAR-001', 'Truace-P', 'Aceclofenac 100 mg + Paracetamol 325 mg', '', 'Tablet', 'Orthopaedics', 'piece', 10, false, false, 'BATCH009', '2026-12-31', 90000, 110000, 'AFN'),
    ('ACE-250-001', 'Acetawise-250', 'Acetazolamide 250 mg', '', 'Tablet', 'Ophthalmology / Neurology', 'piece', 10, true, false, 'BATCH010', '2026-12-31', 30000, 38500, 'AFN'),
    ('ACI-SUS-001', 'Acicam-3X', 'Sodium Alginate 250 mg + Sodium Bicarbonate 133.5 mg + Calcium Carbonate 80 mg per 5 ml', '', 'Oral Suspension', 'Gastroenterology', 'bottle', 10, false, false, 'BATCH011', '2026-12-31', 13000, 16000, 'AFN'),
    ('ACI-CRM-001', 'Aciron', 'Aciclovir 5% Cream', '', 'Topical Cream', 'Dermatology', 'tube', 10, false, false, 'BATCH012', '2026-12-31', 6000, 7500, 'AFN'),
    ('ACI-OIN-001', 'ACIRON Eye Ointment', 'Aciclovir IP 3% w/w (sterile ophthalmic ointment base)', '', 'Eye Ointment', 'Ophthalmology – herpes simplex keratitis', 'tube', 10, true, false, 'BATCH013', '2026-12-31', 5000, 6273, 'AFN'),
    ('ACI-INJ-250', 'Aciron-250', 'Acyclovir 250 mg (Lyophilised)', '', 'Injection (IV)', 'Injectable / Antibiotic / Dermatology', 'vial', 5, true, false, 'BATCH014', '2026-12-31', 40000, 48500, 'AFN'),
    ('ACI-400-001', 'Aciron-400', 'Acyclovir 400 mg', '', 'Tablet', 'Dermatology / Gynaecology', 'piece', 10, true, false, 'BATCH015', '2026-12-31', 120000, 152990, 'AFN'),
    ('ACI-INJ-500', 'Aciron-500', 'Acyclovir 500 mg (Lyophilised)', '', 'Injection (IV)', 'Injectable / Antibiotic / Dermatology', 'vial', 5, true, false, 'BATCH016', '2026-12-31', 50000, 60200, 'AFN'),
    ('ACI-800-001', 'Aciron-800', 'Acyclovir 800 mg', '', 'Tablet', 'Dermatology / Gynaecology', 'piece', 10, true, false, 'BATCH017', '2026-12-31', 200000, 249000, 'AFN'),
    ('ACI-25-001', 'Acitzone-25', 'Acitretin IP 25 mg', '', 'Capsule', 'Dermatology', 'piece', 10, true, false, 'BATCH018', '2026-12-31', 500000, 699000, 'AFN'),
    ('ACN-CRM-001', 'Acnerol', 'Hydroquinone Topical 0.2% + Tretinoin Topical 0.025% + Mometasone Topical 0.1%', '', 'Topical Cream', 'Dermatology', 'tube', 10, true, false, 'BATCH019', '2026-12-31', 11000, 14000, 'AFN'),
    ('ACN-SOP-001', 'Acnerol', 'Hydroquinone + Titanium Dioxide + Coconut Oil', '', 'Medicated Soap', 'Dermatology', 'bar', 10, false, false, 'BATCH020', '2026-12-31', 9000, 11000, 'AFN'),
    ('ACN-SOP-002', 'Acnus', 'Triclosan + Zinc Oxide + Tea Tree Oil + Wheat Germ', '', 'Medicated Soap', 'Dermatology', 'bar', 10, false, false, 'BATCH021', '2026-12-31', 9000, 11000, 'AFN'),
    ('ACO-100-001', 'Acomust-100', 'Acotiamide 100 mg', '', 'Tablet', 'G.P. + Gastroenterology', 'piece', 10, true, false, 'BATCH022', '2026-12-31', 200000, 249000, 'AFN'),
    ('ACO-300-001', 'Acomust-300', 'Acotiamide 300 mg (Sustained Release)', '', 'Sustained Release Tablet', 'G.P. + Gastroenterology', 'piece', 10, true, false, 'BATCH023', '2026-12-31', 400000, 490000, 'AFN'),
    ('ACT-DYN-001', 'Actidyn', 'Multivitamin, Multimineral & Antioxidant Tablets', '', 'Tablet', 'G.P. + Gynaecology / Nutraceutical', 'piece', 10, false, false, 'BATCH024', '2026-12-31', 120000, 145000, 'AFN'),
    ('ADE-400-001', 'Adenoset-400', 'S-Adenosyl L-Methionine (SAMe) 400 mg', '', 'Enteric-Coated Tablet', 'G.P. / Hepatology / Psychiatry', 'piece', 10, true, false, 'BATCH025', '2026-12-31', 500000, 599000, 'AFN'),
    ('ADE-200-001', 'ADEVATE-200', 'Ademetionine 200 mg', '', 'Tablet (gastro-resistant)', 'Hepatology – Cholestasis', 'piece', 10, true, false, 'BATCH026', '2026-12-31', 350000, 450000, 'AFN'),
    ('ADE-400-002', 'ADEVATE-400', 'Ademetionine 400 mg', '', 'Tablet (gastro-resistant)', 'Hepatology – Cholestasis', 'piece', 10, true, false, 'BATCH027', '2026-12-31', 600000, 788000, 'AFN'),
    ('ALC-333-001', 'ALCOBAR-333', 'Acamprosate Calcium BP 333 mg (gastro-resistant)', '', 'Gastro-resistant Tablet', 'Psychiatry – De-addiction', 'piece', 10, true, false, 'BATCH028', '2026-12-31', 200000, 249000, 'AFN'),
    ('ALD-D3-001', 'ALDOWISE-D3', 'Sodium Alendronate eq. to Alendronic Acid 70 mg + Cholecalciferol (Vitamin D3) 5600 IU', '', 'Tablet (once weekly)', 'Orthopaedics – Osteoporosis', 'piece', 10, true, false, 'BATCH029', '2026-12-31', 200000, 245000, 'AFN'),
    ('ALF-10-001', 'Alfuzest-10', 'Alfuzosin 10 mg (Prolonged Release)', '', 'Prolonged Release Tablet', 'G.P. + Urology', 'piece', 10, true, false, 'BATCH030', '2026-12-31', 120000, 155000, 'AFN'),
    ('ALF-D-001', 'Alfuzest-D', 'Alfuzosin 10 mg Extended Release + Dutasteride 0.5 mg', '', 'Bilayered Extended Release Tablet', 'G.P. + Urology', 'piece', 10, true, false, 'BATCH031', '2026-12-31', 130000, 165000, 'AFN'),
    ('ALK-SYR-001', 'Alkite-B6', 'Potassium Citrate 1100 mg + Magnesium Citrate 375 mg + Vitamin B6 20 mg / 5 ml', '', 'Oral Syrup', 'G.P. + Gynaecology + Urology', 'bottle', 10, false, false, 'BATCH032', '2026-12-31', 13000, 16500, 'AFN'),
    ('ALK-TAB-001', 'Alkite-B6', 'Potassium Magnesium Citrate 978 mg + Magnesium Citrate 263.10 mg + Vitamin B6 15 mg', '', 'Tablet', 'G.P. + Gynaecology + Urology', 'piece', 10, false, false, 'BATCH033', '2026-12-31', 100000, 132000, 'AFN'),
    ('ALO-FSH-001', 'Alomust', 'Neem & Aloe Vera Face Wash', '', 'Face Wash (Liquid Cleanser)', 'Dermatology + Herbal / Cosmetic', 'bottle', 10, false, false, 'BATCH034', '2026-12-31', 10000, 13500, 'AFN'),
    ('ALO-GEL-001', 'Alomust', 'Neem 5% + Aloe Vera 15% + Wheat Germ Oil', '', 'Topical Gel', 'Ayurveda / Dermatology', 'jar', 10, false, false, 'BATCH035', '2026-12-31', 10000, 12500, 'AFN'),
    ('ALO-CRM-001', 'Alomust-E', 'Vitamin E Acetate 0.5% w/w + Aloe Vera', '', 'Topical Cream', 'Dermatology / Cosmetics', 'tube', 10, false, false, 'BATCH036', '2026-12-31', 15000, 19500, 'AFN'),
    ('ALO-SOP-001', 'Alomust-E', 'Aloe Vera + Vitamin E + Glycerine', '', 'Medicated Soap', 'Dermatology / Cosmetics', 'bar', 10, false, false, 'BATCH037', '2026-12-31', 10000, 12000, 'AFN'),
    ('ALV-SUS-001', 'Alvect', 'Albendazole 200 mg + Ivermectin 1.5 mg / 10 ml', '', 'Oral Suspension', 'Paediatric + Antibiotic / Antiparasitic', 'bottle', 10, true, false, 'BATCH038', '2026-12-31', 4000, 4950, 'AFN'),
    ('ALV-PLUS-001', 'Alvect-Plus', 'Albendazole 400 mg + Ivermectin 12 mg', '', 'Tablet', 'G.P. / Gastro', 'piece', 10, true, false, 'BATCH039', '2026-12-31', 80000, 98400, 'AFN'),
    ('AMA-100-001', 'Amanzil-100', 'Amantadine 100 mg', '', 'Tablet', 'Neurology', 'piece', 10, true, false, 'BATCH040', '2026-12-31', 120000, 155000, 'AFN'),
    ('AMB-DRP-001', 'Ambrojoy', 'Ambroxol Hydrochloride 7.5 mg / ml', '', 'Oral Drops', 'Paediatric + Anti-Cough', 'bottle', 10, false, false, 'BATCH041', '2026-12-31', 6000, 7900, 'AFN'),
    ('AMN-TAB-001', 'Aminocap', 'L-Isoleucine, L-Leucine, L-Valine, L-Lysine HCl, L-Methionine, L-Threonine, L-Phenylalanine, L-Tryptophan, L-Proline, L-Glutamine, L-Arginine + Biotin + Pyridoxine + Folic Acid + Mecobalamin + Carbonyl Iron + Zinc', '', 'Tablet', 'Gynaecology + G.P. / Nutraceutical', 'piece', 10, false, false, 'BATCH042', '2026-12-31', 110000, 135000, 'AFN'),
    ('AMN-IV-001', 'Aminowise-3 IV', 'Essential Amino Acid Infusion', '', 'IV Infusion (Glass Bottle)', 'Infusion + G.P.', 'bottle', 5, true, false, 'BATCH043', '2026-12-31', 20000, 24900, 'AFN'),
    ('AMN-BCA-001', 'Aminowise-BCAA', 'L-Valine 1144 mg + L-Isoleucine 952 mg + L-Leucine 1904 mg per sachet', '', 'Oral Sachet (Powder)', 'Gynaecology + G.P. / Nutraceutical', 'sachet', 10, false, false, 'BATCH044', '2026-12-31', 60000, 74500, 'AFN'),
    ('AMN-IV-L', 'Aminowise-L IV', 'L-Alanyl L-Glutamine 20% Solution', '', 'IV Infusion (Glass Bottle)', 'Infusion + G.P.', 'bottle', 5, true, false, 'BATCH045', '2026-12-31', 130000, 159900, 'AFN'),
    ('AMN-MAX-001', 'AMINOWISE-MAX Sachet', 'Amino acids and vitamins granules, 5 g per sachet', '', 'Granules (Sachet)', 'Gynaecology / General Practice – Nutritional supplement', 'sachet', 10, false, false, 'BATCH046', '2026-12-31', 90000, 110000, 'AFN'),
    ('AMI-100-001', 'Amiopace-100', 'Amiodarone 100 mg', '', 'Tablet', 'Cardiac', 'piece', 10, true, false, 'BATCH047', '2026-12-31', 50000, 60000, 'AFN'),
    ('AMI-10-001', 'Amivate-10', 'Amitriptyline 10 mg', '', 'Tablet', 'Neurology + Orthopaedics + G.P. + Gynaecology', 'piece', 10, true, false, 'BATCH048', '2026-12-31', 20000, 26600, 'AFN'),
    ('AMI-25-001', 'Amivate-25', 'Amitriptyline 25 mg', '', 'Tablet', 'Neurology + Orthopaedics + G.P. + Gynaecology', 'piece', 10, true, false, 'BATCH049', '2026-12-31', 20000, 27700, 'AFN'),
    ('AMI-75-001', 'AMIVATE-75', 'Amitriptyline Hydrochloride IP 75 mg', '', 'Tablet', 'Psychiatry / Neurology – Depression', 'piece', 10, true, false, 'BATCH050', '2026-12-31', 45000, 58500, 'AFN'),
    ('AMI-M10-001', 'Amivate-M 10/1500', 'Amitriptyline 10 mg + Methylcobalamin 1500 mcg', '', 'Tablet', 'Neurology', 'piece', 10, true, false, 'BATCH051', '2026-12-31', 130000, 165000, 'AFN'),
    ('AMI-M5-001', 'Amivate-M 5/1500', 'Amitriptyline 5 mg + Methylcobalamin 1500 mcg', '', 'Tablet', 'Neurology', 'piece', 10, true, false, 'BATCH052', '2026-12-31', 120000, 148500, 'AFN'),
    ('AMI-SUL-100', 'Amiwise-100', 'Amisulpride 100 mg', '', 'Tablet', 'Neurology / Psychiatry', 'piece', 10, true, false, 'BATCH053', '2026-12-31', 110000, 145000, 'AFN'),
    ('AMI-SUL-200', 'AMIWISE-200', 'Amisulpride 200 mg', '', 'Tablet', 'Psychiatry – Schizophrenia', 'piece', 10, true, false, 'BATCH054', '2026-12-31', 220000, 290000, 'AFN'),
    ('AMI-SUL-50', 'Amiwise-50', 'Amisulpride 50 mg', '', 'Tablet', 'Neurology / Psychiatry', 'piece', 10, true, false, 'BATCH055', '2026-12-31', 60000, 80000, 'AFN'),
    ('AMZ-100-001', 'Amiza-100', 'Amikacin 100 mg / 2 ml', '', 'Injection (IV/IM)', 'Injectable + Antibiotic', 'vial', 10, true, false, 'BATCH056', '2026-12-31', 2500, 3190, 'AFN'),
    ('AMZ-250-001', 'Amiza-250', 'Amikacin 250 mg / 2 ml', '', 'Injection (IV/IM)', 'Injectable + Antibiotic', 'vial', 10, true, false, 'BATCH057', '2026-12-31', 6000, 8500, 'AFN'),
    ('AMZ-500-001', 'Amiza-500', 'Amikacin 500 mg / 2 ml', '', 'Injection (IV/IM)', 'Injectable + Antibiotic', 'vial', 10, true, false, 'BATCH058', '2026-12-31', 9000, 11370, 'AFN'),
    ('AML-10-001', 'Amlot-10', 'Amlodipine 10 mg', '', 'Tablet', 'Cardiac', 'piece', 10, true, false, 'BATCH059', '2026-12-31', 45000, 56000, 'AFN'),
    ('AML-2.5-001', 'Amlot-2.5', 'Amlodipine 2.5 mg', '', 'Tablet', 'Cardiac', 'piece', 10, true, false, 'BATCH060', '2026-12-31', 30000, 40000, 'AFN'),
    ('AML-5-001', 'Amlot-5', 'Amlodipine 5 mg', '', 'Tablet', 'Cardiac', 'piece', 10, true, false, 'BATCH061', '2026-12-31', 22000, 28000, 'AFN'),
    ('AML-AT-001', 'Amlot-AT', 'Amlodipine 5 mg + Atenolol 50 mg', '', 'Tablet', 'Cardiac', 'piece', 10, true, false, 'BATCH062', '2026-12-31', 100000, 135000, 'AFN'),
    ('AML-M-001', 'Amlot-M', 'Amlodipine 5 mg + Metoprolol 50 mg', '', 'Tablet', 'Cardiac', 'piece', 10, true, false, 'BATCH063', '2026-12-31', 60000, 79500, 'AFN'),
    ('AMO-CRM-001', 'Amofil', 'Amorolfine 0.25%', '', 'Topical Cream', 'Dermatology', 'tube', 10, false, false, 'BATCH064', '2026-12-31', 15000, 19800, 'AFN'),
    ('AMX-250-001', 'Amoxirut-250', 'Amoxicillin 250 mg (Dispersible)', '', 'Dispersible Tablet', 'G.P. + Orthopaedics + Gynaecology + Dental + ENT', 'piece', 10, true, false, 'BATCH065', '2026-12-31', 40000, 49500, 'AFN'),
    ('AMX-250-LB', 'Amoxirut-250 LB', 'Amoxicillin 250 mg + Lactobacillus 1.66 Billion Spores', '', 'Capsule', 'G.P. + Orthopaedics + Gynaecology + Dental + ENT', 'piece', 10, true, false, 'BATCH066', '2026-12-31', 45000, 55000, 'AFN'),
    ('AMX-500-001', 'Amoxirut-500', 'Amoxicillin 500 mg', '', 'Capsule', 'G.P. + Orthopaedics + Gynaecology + Dental + ENT', 'piece', 10, true, false, 'BATCH067', '2026-12-31', 130000, 160000, 'AFN'),
    ('AMX-500-DT', 'AMOXIRUT-500 DT', 'Amoxycillin IP 500 mg (dispersible)', '', 'Dispersible Tablet', 'General Practice / ENT / Dental – Bacterial infections', 'piece', 10, true, false, 'BATCH068', '2026-12-31', 110000, 139000, 'AFN'),
    ('AMX-500-LB', 'Amoxirut-500 LB', 'Amoxicillin 500 mg + Lactobacillus 60 Million Spores', '', 'Capsule', 'G.P. + Orthopaedics + Gynaecology + Dental + ENT', 'piece', 10, true, false, 'BATCH069', '2026-12-31', 80000, 99000, 'AFN'),
    ('AMP-C-001', 'AMPIWISE-C', 'Ampicillin Trihydrate eq. to Ampicillin 250 mg + Cloxacillin Sodium eq. to Cloxacillin 250 mg', '', 'Capsule', 'Antibiotics – Skin & soft-tissue infections', 'piece', 10, true, false, 'BATCH070', '2026-12-31', 130000, 169000, 'AFN'),
    ('AMP-DS-001', 'AMPIWISE-DS', 'Ampicillin 250 mg + Dicloxacillin 250 mg', '', 'Capsule', 'General Practice / ENT / Orthopaedics / Gynaecology – Bacterial infections', 'piece', 10, true, false, 'BATCH071', '2026-12-31', 150000, 199000, 'AFN'),
    ('AMR-250-001', 'Amrocip-250', 'Ciprofloxacin 250 mg', '', 'Tablet', 'Antibiotic + G.P. + Orthopaedics + Gynaecology', 'piece', 10, true, false, 'BATCH072', '2026-12-31', 20000, 24500, 'AFN'),
    ('AMR-500-001', 'Amrocip-500', 'Ciprofloxacin Hydrochloride 500 mg', '', 'Tablet', 'Antibiotic + G.P. + Orthopaedics + Gynaecology', 'piece', 10, true, false, 'BATCH073', '2026-12-31', 38000, 47600, 'AFN'),
    ('AMR-D-001', 'Amrocip-D', 'Ciprofloxacin 0.3% + Betamethasone 0.01%', '', 'Eye/Ear Drops', 'Ophthalmology + ENT', 'bottle', 10, true, false, 'BATCH074', '2026-12-31', 3500, 4500, 'AFN'),
    ('AMR-TZ-001', 'Amrocip-TZ', 'Ciprofloxacin HCl 500 mg + Tinidazole 600 mg', '', 'Tablet', 'Antibiotic + G.P. + Orthopaedics + Gynaecology', 'piece', 10, true, false, 'BATCH075', '2026-12-31', 100000, 125000, 'AFN'),
    ('ANA-1-001', 'ANASTAT-1', 'Anastrozole IP 1 mg', '', 'Tablet', 'Oncology – Breast cancer', 'piece', 10, true, false, 'BATCH076', '2026-12-31', 380000, 479000, 'AFN'),
    ('ANO-CRM-001', 'Anowise', 'Lidocaine 1.5% w/w + Nifedipine 0.3% w/w', '', 'Topical Cream', 'Anti-Piles + G.P.', 'tube', 10, false, false, 'BATCH077', '2026-12-31', 12000, 14900, 'AFN'),
    ('API-2.5-001', 'Apixer-2.5', 'Apixaban 2.5 mg', '', 'Tablet', 'Neurology + Cardiac + Diabetic + G.P.', 'piece', 10, true, false, 'BATCH078', '2026-12-31', 180000, 220000, 'AFN'),
    ('API-5-001', 'Apixer-5', 'Apixaban 5 mg', '', 'Tablet', 'Neurology + Cardiac + Diabetic + G.P.', 'piece', 10, true, false, 'BATCH079', '2026-12-31', 240000, 295000, 'AFN'),
    ('ARB-LOT-001', 'Arbec', 'Beclometasone 0.025% w/v', '', 'Topical Lotion', 'Dermatology', 'bottle', 10, false, false, 'BATCH080', '2026-12-31', 11000, 14500, 'AFN'),
    ('ARB-CT-001', 'Arbec-CT', 'Beclometasone 0.025% w/v + Clotrimazole 1% w/v', '', 'Topical Lotion', 'Dermatology', 'bottle', 10, false, false, 'BATCH081', '2026-12-31', 11000, 14000, 'AFN'),
    ('ARC-S-001', 'Arcotar-S', 'Coal Tar 4.25% + Salicylic Acid 2%', '', 'Topical Lotion', 'Dermatology', 'bottle', 10, false, false, 'BATCH082', '2026-12-31', 20000, 24900, 'AFN'),
    ('ARG-SCH-001', 'Arginep', 'L-Arginine (60%) 3 g + Proanthocyanidin (10%) 75 mg per sachet', '', 'Oral Sachet (Sugar Free)', 'Gynaecology + G.P. + Infertility', 'sachet', 10, false, false, 'BATCH083', '2026-12-31', 70000, 90000, 'AFN'),
    ('ARG-TAB-001', 'Arginep', 'L-Arginine 1000 mg + L-Lysine Mono HCl 200 mg + Zinc Sulphate 61.8 mg + Calcium Citrate 100 mg + Vitamin B6 1.5 mg', '', 'Tablet', 'Gynaecology + G.P. + Infertility', 'piece', 10, false, false, 'BATCH084', '2026-12-31', 300000, 390000, 'AFN'),
    ('ARG-FOR-001', 'ARGINEP-FORTE', 'L-Arginine 1000 mg + L-Lysine Hydrochloride 200 mg + Zinc Sulphate Monohydrate 61.8 mg + Ascorbic Acid (Vitamin C) 300 mg + Pyridoxine Hydrochloride (Vitamin B6) 10 mg', '', 'Tablet', 'Gynaecology / General Practice / Surgery – Nutritional supplement', 'piece', 10, false, false, 'BATCH085', '2026-12-31', 450000, 598500, 'AFN'),
    ('ARG-PLS-001', 'Arginep-Plus', 'L-Arginine 3 g + Folic Acid 1.5 mg + Methylcobalamin 1500 mcg + Zinc 4 mg per sachet', '', 'Oral Sachet', 'Gynaecology + G.P. + Infertility', 'sachet', 10, false, false, 'BATCH086', '2026-12-31', 90000, 110000, 'AFN'),
    ('ARI-10-001', 'ARIWISE-10', 'Aripiprazole 10 mg', '', 'Tablet', 'Psychiatry – Schizophrenia & bipolar disorder', 'piece', 10, true, false, 'BATCH087', '2026-12-31', 110000, 138000, 'AFN'),
    ('ARI-5-001', 'ARIWISE-5', 'Aripiprazole 5 mg', '', 'Tablet', 'Psychiatry – Schizophrenia & bipolar disorder', 'piece', 10, true, false, 'BATCH088', '2026-12-31', 80000, 99000, 'AFN'),
    ('ARM-SOP-001', 'Armosol', 'Monosulfiram 5%', '', 'Medicated Soap', 'Dermatology', 'bar', 10, false, false, 'BATCH089', '2026-12-31', 11000, 13900, 'AFN'),
    ('ATI-INJ-001', 'ATIM Injection', 'Piracetam IP 200 mg/ml (3 g per 15 ml ampoule)', '', 'Injection (IV)', 'Neurology / Critical care', 'ampoule', 10, true, false, 'BATCH090', '2026-12-31', 12000, 14700, 'AFN'),
    ('ATI-SYR-100', 'ATIM Syrup', 'Piracetam 500 mg', '', 'Syrup', 'Neurology', 'bottle', 10, true, false, 'BATCH091', '2026-12-31', 14000, 17000, 'AFN'),
    ('ATI-SYR-200', 'ATIM Syrup 200 ml', 'Piracetam IP 500 mg per 5 ml', '', 'Syrup', 'Neurology – Cognitive function', 'bottle', 10, true, false, 'BATCH092', '2026-12-31', 26000, 32000, 'AFN'),
    ('ATI-400-001', 'ATIM-400', 'Piracetam IP 400 mg', '', 'Tablet', 'Neurology – Cognitive function', 'piece', 10, true, false, 'BATCH093', '2026-12-31', 75000, 95000, 'AFN'),
    ('ATI-800-001', 'ATIM-800', 'Piracetam 800 mg', '', 'Tablet', 'Neurology', 'piece', 10, true, false, 'BATCH094', '2026-12-31', 110000, 135000, 'AFN'),
    ('ATO-20-001', 'Atorcam-20', 'Atorvastatin Calcium 20 mg', '', 'Tablet', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH095', '2026-12-31', 75000, 95000, 'AFN'),
    ('ATO-40-001', 'Atorcam-40', 'Atorvastatin Calcium 40 mg', '', 'Tablet', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH096', '2026-12-31', 120000, 155000, 'AFN'),
    ('ATO-5-001', 'Atorcam-5', 'Atorvastatin Calcium 5 mg', '', 'Tablet', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH097', '2026-12-31', 35000, 45000, 'AFN'),
    ('ATO-80-001', 'Atorcam-80', 'Atorvastatin Calcium 80 mg', '', 'Tablet', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH098', '2026-12-31', 240000, 299000, 'AFN'),
    ('ATO-ASP-001', 'Atorcam-ASP 10/150', 'Atorvastatin 10 mg + Aspirin 150 mg (Pellets Form)', '', 'Capsule', 'Cardiac + Diabetic', 'piece', 10, true, false, 'BATCH099', '2026-12-31', 70000, 85000, 'AFN')
  ) AS t(sku, name, generic_name, strength, dosage_form, category, unit, reorder_level, requires_prescription, is_controlled, batch_no, expiry_date, cost_price_minor, sale_price_minor, currency)
),
inserted_items AS (
  INSERT INTO public.items (hospital_id, sku, name, description, category, unit, is_active, requires_prescription, is_controlled, created_by)
  SELECT 
    'a35023d7-05ad-494d-8499-460f71c301c9'::uuid,
    md.sku,
    md.name,
    md.generic_name,
    md.category,
    md.unit,
    true,
    md.requires_prescription,
    md.is_controlled,
    (SELECT id FROM auth.users LIMIT 1)
  FROM medicine_data md
  ON CONFLICT (hospital_id, sku) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    unit = EXCLUDED.unit,
    requires_prescription = EXCLUDED.requires_prescription,
    is_controlled = EXCLUDED.is_controlled,
    updated_at = now()
  RETURNING id, sku
),
item_batches_insert AS (
  INSERT INTO public.item_batches (hospital_id, item_id, batch_no, expiry_date, cost_price_minor, sale_price_minor, currency, received_by)
  SELECT 
    'a35023d7-05ad-494d-8499-460f71c301c9'::uuid,
    ii.id,
    md.batch_no,
    md.expiry_date::date,
    md.cost_price_minor,
    md.sale_price_minor,
    md.currency,
    (SELECT id FROM auth.users LIMIT 1)
  FROM medicine_data md
  JOIN inserted_items ii ON ii.sku = md.sku
  ON CONFLICT (hospital_id, item_id, batch_no) DO UPDATE SET
    expiry_date = EXCLUDED.expiry_date,
    cost_price_minor = EXCLUDED.cost_price_minor,
    sale_price_minor = EXCLUDED.sale_price_minor,
    currency = EXCLUDED.currency,
    updated_at = now()
  RETURNING id, item_id, batch_no
),
stock_movements_insert AS (
  INSERT INTO public.stock_movements (hospital_id, item_id, batch_id, location_id, movement_type, quantity, reference_type, reference_id, notes, created_by)
  SELECT 
    'a35023d7-05ad-494d-8499-460f71c301c9'::uuid,
    ibi.item_id,
    ibi.id,
    sl.id,
    'in',
    100, -- Initial stock quantity
    'seed',
    gen_random_uuid(),
    'Initial seed stock for Al Noor Hospital',
    (SELECT id FROM auth.users LIMIT 1)
  FROM item_batches_insert ibi
  CROSS JOIN (
    SELECT id FROM public.stock_locations 
    WHERE hospital_id = 'a35023d7-05ad-494d-8499-460f71c301c9' 
    AND name = 'Main Pharmacy'
    LIMIT 1
  ) sl
  RETURNING id, item_id, batch_id
)
SELECT 
  (SELECT count(*) FROM inserted_items) as items_inserted,
  (SELECT count(*) FROM item_batches_insert) as batches_inserted,
  (SELECT count(*) FROM stock_movements_insert) as movements_inserted;