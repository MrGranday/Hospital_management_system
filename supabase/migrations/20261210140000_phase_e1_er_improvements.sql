-- Phase E.1: Emergency → IPD Admission + ER Improvements
-- Add ER admit to ward in single transaction, in_treatment status, re-triage, quick registration

-- 1. Extend emergency_cases status for in_treatment and re-triage
ALTER TABLE public.emergency_cases DROP CONSTRAINT IF EXISTS emergency_cases_status_check;
ALTER TABLE public.emergency_cases ADD CONSTRAINT emergency_cases_status_check
  CHECK (status = ANY (ARRAY[
    'arrived'::text,
    'triaged'::text,
    'in_treatment'::text,
    'admitted'::text,
    'discharged'::text,
    'transferred'::text,
    'left_without_being_seen'::text
  ]));

-- 2. Add re-triage columns
ALTER TABLE public.emergency_cases
  ADD COLUMN IF NOT EXISTS re_triage_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_triage_level text,
  ADD COLUMN IF NOT EXISTS last_triaged_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS last_triaged_at timestamptz;

-- 3. Add quick registration columns (for ER quick patient creation)
ALTER TABLE public.emergency_cases
  ADD COLUMN IF NOT EXISTS quick_registered boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS temp_mrn text; -- temporary MRN before full registration

-- 4. Function to admit ER patient to ward (single transaction)
CREATE OR REPLACE FUNCTION public.admit_er_patient_to_ward(
  p_emergency_case_id uuid,
  p_bed_id uuid,
  p_admitting_provider_id uuid,
  p_condition text,
  p_diagnosis text,
  p_expected_stay_days integer DEFAULT 3
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hospital_id uuid;
  v_patient_id uuid;
  v_admission_id uuid;
  v_ward_id uuid;
BEGIN
  -- Get emergency case details
  SELECT hospital_id, patient_id INTO v_hospital_id, v_patient_id
  FROM public.emergency_cases
  WHERE id = p_emergency_case_id;
  
  IF v_patient_id IS NULL THEN
    RAISE EXCEPTION 'Emergency case has no linked patient';
  END IF;
  
  -- Get ward from bed
  SELECT ward_id INTO v_ward_id
  FROM public.beds
  WHERE id = p_bed_id;
  
  -- Start transaction (implicit in function)
  -- 1. Create admission
  INSERT INTO public.admissions (
    hospital_id, patient_id, bed_id, admitting_provider_id,
    status, condition, diagnosis, expected_stay_days, admitted_at
  ) VALUES (
    v_hospital_id, v_patient_id, p_bed_id, p_admitting_provider_id,
    'admitted', p_condition, p_diagnosis, p_expected_stay_days, now()
  ) RETURNING id INTO v_admission_id;
  
  -- 2. Update bed status
  UPDATE public.beds
  SET status = 'occupied'
  WHERE id = p_bed_id;
  
  -- 3. Update emergency case
  UPDATE public.emergency_cases
  SET status = 'admitted',
      outcome_notes = CONCAT(COALESCE(outcome_notes, ''), '\nAdmitted to ward via bed ', (SELECT bed_number FROM public.beds WHERE id = p_bed_id), ' at ', now())
  WHERE id = p_emergency_case_id;
  
  RETURN v_admission_id;
END;
$$;

-- 5. Function for ER re-triage
CREATE OR REPLACE FUNCTION public.re_triage_emergency_case(
  p_emergency_case_id uuid,
  p_new_triage_level text,
  p_triaged_by uuid,
  p_notes text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.emergency_cases
  SET status = 'triaged',
      triage_level = p_new_triage_level,
      re_triage_count = re_triage_count + 1,
      last_triage_level = triage_level,
      last_triaged_by = p_triaged_by,
      last_triaged_at = now(),
      notes = CONCAT(COALESCE(notes, ''), '\nRe-triage: ', p_new_triage_level, ' - ', COALESCE(p_notes, ''))
  WHERE id = p_emergency_case_id;
END;
$$;

-- 6. Function for ER "Start Treatment"
CREATE OR REPLACE FUNCTION public.start_er_treatment(
  p_emergency_case_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.emergency_cases
  SET status = 'in_treatment'
  WHERE id = p_emergency_case_id
    AND status IN ('triaged', 'arrived');
END;
$$;

-- 7. Function for ER quick patient registration (creates patient + emergency case)
CREATE OR REPLACE FUNCTION public.er_quick_register_patient(
  p_hospital_id uuid,
  p_full_name text,
  p_gender text,
  p_date_of_birth date,
  p_phone text,
  p_chief_complaint text,
  p_triage_level text,
  p_provider_id uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_patient_id uuid;
  v_case_id uuid;
  v_temp_mrn text;
BEGIN
  -- Create patient with minimal info
  v_temp_mrn := 'ER-' || to_char(now(), 'YYYYMMDD') || '-' || LPAD(nextval('patients_mrn_seq'::regclass)::text, 4, '0');
  
  INSERT INTO public.patients (
    hospital_id, full_name, gender, date_of_birth, phone, mrn, temp_mrn
  ) VALUES (
    p_hospital_id, p_full_name, p_gender, p_date_of_birth, p_phone, v_temp_mrn, v_temp_mrn
  ) RETURNING id INTO v_patient_id;
  
  -- Create emergency case
  INSERT INTO public.emergency_cases (
    hospital_id, patient_id, provider_id, chief_complaint, triage_level, status, quick_registered, temp_mrn
  ) VALUES (
    p_hospital_id, v_patient_id, p_provider_id, p_chief_complaint, p_triage_level, 'triaged', true, v_temp_mrn
  ) RETURNING id INTO v_case_id;
  
  RETURN v_case_id;
END;
$$;