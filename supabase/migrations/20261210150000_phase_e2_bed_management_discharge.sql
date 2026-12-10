-- Phase E.2: Bed Management & Discharge
-- Bed board with filtering, bed transfer history, bed status UI, discharge summary printing, daily bed charge job

-- 1. Add bed status enum values (cleaning, maintenance, blocked)
ALTER TABLE public.beds DROP CONSTRAINT IF EXISTS beds_status_check;
ALTER TABLE public.beds ADD CONSTRAINT beds_status_check
  CHECK (status = ANY (ARRAY[
    'available'::text,
    'occupied'::text,
    'cleaning'::text,
    'maintenance'::text,
    'blocked'::text
  ]));

-- 2. Add bed type and daily price (already exists: daily_price_minor, currency)
-- Add discharge summary to admissions (already exists: discharge_summary)

-- 3. Add discharge printing columns
ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS discharge_printed_at timestamptz,
  ADD COLUMN IF NOT EXISTS discharge_printed_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS discharge_print_count integer NOT NULL DEFAULT 0;

-- 4. Add billing clearance check for discharge
ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS billing_cleared boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS billing_cleared_at timestamptz,
  ADD COLUMN IF NOT EXISTS billing_cleared_by uuid REFERENCES auth.users(id);

-- 5. Function to check billing clearance before discharge
CREATE OR REPLACE FUNCTION public.check_billing_clearance_for_discharge(
  p_admission_id uuid
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_has_unpaid boolean;
BEGIN
  -- Check for unpaid invoices for this patient during admission
  SELECT EXISTS (
    SELECT 1 FROM public.invoices i
    JOIN public.admissions a ON a.patient_id = i.patient_id
    WHERE a.id = p_admission_id
      AND i.hospital_id = (SELECT hospital_id FROM public.admissions WHERE id = p_admission_id)
      AND i.deleted_at IS NULL
      AND i.status IN ('issued', 'partially_paid')
      AND i.balance_minor > 0
  ) INTO v_has_unpaid;
  
  RETURN NOT v_has_unpaid;
END;
$$;

-- 6. Function to print discharge summary (marks as printed)
CREATE OR REPLACE FUNCTION public.print_discharge_summary(
  p_admission_id uuid
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_discharge_summary text;
BEGIN
  SELECT discharge_summary INTO v_discharge_summary
  FROM public.admissions
  WHERE id = p_admission_id;
  
  IF v_discharge_summary IS NULL THEN
    RAISE EXCEPTION 'No discharge summary found';
  END IF;
  
  UPDATE public.admissions
  SET discharge_printed_at = now(),
      discharge_printed_by = auth.uid(),
      discharge_print_count = discharge_print_count + 1
  WHERE id = p_admission_id;
  
  RETURN v_discharge_summary;
END;
$$;

-- 7. Daily bed charge generation function (idempotent)
CREATE OR REPLACE FUNCTION public.generate_daily_bed_charges(
  p_date date DEFAULT CURRENT_DATE
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_charge_count integer := 0;
  v_admission record;
  v_currency text;
  v_price_minor integer;
  v_charge_id uuid;
BEGIN
  -- Loop through active admissions that need bed charges
  FOR v_admission IN
    SELECT a.id, a.patient_id, a.bed_id, a.hospital_id, b.daily_price_minor, b.currency
    FROM public.admissions a
    JOIN public.beds b ON b.id = a.bed_id
    WHERE a.status = 'admitted'
      AND a.deleted_at IS NULL
      AND b.daily_price_minor > 0
      AND NOT EXISTS (
        SELECT 1 FROM public.charges c
        WHERE c.hospital_id = a.hospital_id
          AND c.patient_id = a.patient_id
          AND c.service_id IS NULL
          AND c.description ILIKE '%bed charge%'
          AND c.created_at::date = p_date
          AND c.deleted_at IS NULL
      )
  LOOP
    -- Create charge for bed day
    INSERT INTO public.charges (
      hospital_id, patient_id, visit_id, description, quantity,
      unit_price_minor, currency, department, source_module, source_ref, status
    ) VALUES (
      v_admission.hospital_id,
      v_admission.patient_id,
      (SELECT id FROM public.visits WHERE patient_id = v_admission.patient_id AND status IN ('consultation', 'completed', 'finalized') ORDER BY created_at DESC LIMIT 1),
      'Daily Bed Charge - ' || (SELECT bed_number FROM public.beds WHERE id = v_admission.bed_id) || ' (' || (SELECT name FROM public.wards WHERE id = (SELECT ward_id FROM public.beds WHERE id = v_admission.bed_id)) || ')',
      1,
      v_admission.daily_price_minor,
      v_admission.currency,
      'inpatient',
      'inpatient',
      'bed_charge:' || v_admission.bed_id || ':' || p_date,
      'pending'
    ) RETURNING id INTO v_charge_id;
    
    v_charge_count := v_charge_count + 1;
  END LOOP;
  
  RETURN v_charge_count;
END;
$$;

-- 8. Function to discharge patient with billing check
CREATE OR REPLACE FUNCTION public.discharge_patient(
  p_admission_id uuid,
  p_discharge_summary text,
  p_discharge_type text DEFAULT 'routine',
  p_force_discharge boolean DEFAULT false
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_billing_cleared boolean;
  v_bed_id uuid;
BEGIN
  -- Check billing clearance unless forced
  IF NOT p_force_discharge THEN
    v_billing_cleared := public.check_billing_clearance_for_discharge(p_admission_id);
    IF NOT v_billing_cleared THEN
      RAISE EXCEPTION 'Patient has unpaid invoices. Clear billing or force discharge.';
    END IF;
  END IF;
  
  -- Get bed_id
  SELECT bed_id INTO v_bed_id FROM public.admissions WHERE id = p_admission_id;
  
  -- Update admission
  UPDATE public.admissions
  SET status = 'discharged',
      discharged_at = now(),
      discharge_summary = p_discharge_summary,
      discharge_type = p_discharge_type,
      billing_cleared = true,
      billing_cleared_at = now(),
      billing_cleared_by = auth.uid()
  WHERE id = p_admission_id;
  
  -- Free the bed
  UPDATE public.beds
  SET status = 'cleaning'
  WHERE id = v_bed_id;
  
  RETURN p_admission_id;
END;
$$;