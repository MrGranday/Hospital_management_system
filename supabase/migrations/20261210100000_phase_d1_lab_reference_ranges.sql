-- Phase D.1: Lab Test Catalog - Reference Ranges by Age/Sex, Auto Flags
-- Add lab_test_reference_ranges table, hospital setting for second verifier

-- 1. Lab test reference ranges by age/sex
CREATE TABLE IF NOT EXISTS public.lab_test_reference_ranges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  lab_test_id uuid NOT NULL REFERENCES public.lab_tests(id),
  -- Age range (inclusive lower, exclusive upper, in years)
  age_min numeric NOT NULL DEFAULT 0,
  age_max numeric, -- NULL = no upper limit
  -- Sex filter
  sex text CHECK (sex IN ('M', 'F', 'ALL')),
  -- Reference range
  reference_low numeric,
  reference_high numeric,
  reference_text text,
  -- Critical values
  critical_low numeric,
  critical_high numeric,
  -- Metadata
  source text, -- e.g., 'WHO', 'Local guideline', 'Manufacturer'
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  version integer NOT NULL DEFAULT 1,
  UNIQUE (hospital_id, lab_test_id, age_min, age_max, sex)
);

-- 2. RLS
ALTER TABLE public.lab_test_reference_ranges ENABLE ROW LEVEL SECURITY;

CREATE POLICY lab_test_reference_ranges_hospital ON public.lab_test_reference_ranges
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 3. Indexes
CREATE INDEX IF NOT EXISTS lab_test_reference_ranges_test_idx ON public.lab_test_reference_ranges (lab_test_id);
CREATE INDEX IF NOT EXISTS lab_test_reference_ranges_age_sex_idx ON public.lab_test_reference_ranges (age_min, age_max, sex);

-- 4. Trigger for updated_at
CREATE OR REPLACE FUNCTION private.set_lab_test_reference_ranges_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS lab_test_reference_ranges_updated_at ON public.lab_test_reference_ranges;
CREATE TRIGGER lab_test_reference_ranges_updated_at
BEFORE UPDATE ON public.lab_test_reference_ranges
FOR EACH ROW EXECUTE FUNCTION private.set_lab_test_reference_ranges_updated_at();

-- 5. Function to get reference range for patient (age/sex matched)
CREATE OR REPLACE FUNCTION public.get_lab_test_reference_range(
  p_hospital_id uuid,
  p_lab_test_id uuid,
  p_patient_age_years numeric,
  p_patient_sex text
) RETURNS TABLE (
  reference_low numeric,
  reference_high numeric,
  reference_text text,
  critical_low numeric,
  critical_high numeric
) LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ltrr.reference_low,
    ltrr.reference_high,
    ltrr.reference_text,
    ltrr.critical_low,
    ltrr.critical_high
  FROM public.lab_test_reference_ranges ltrr
  WHERE ltrr.hospital_id = p_hospital_id
    AND ltrr.lab_test_id = p_lab_test_id
    AND ltrr.is_active = true
    AND ltrr.deleted_at IS NULL
    AND ltrr.age_min <= p_patient_age_years
    AND (ltrr.age_max IS NULL OR ltrr.age_max > p_patient_age_years)
    AND (ltrr.sex = 'ALL' OR ltrr.sex = p_patient_sex)
  ORDER BY
    -- Prefer sex-specific over ALL
    CASE WHEN ltrr.sex = p_patient_sex THEN 0 ELSE 1 END,
    -- Prefer narrower age range
    COALESCE(ltrr.age_max, 999) - ltrr.age_min,
    ltrr.created_at
  LIMIT 1;
END;
$$;

-- 6. Add auto-flag columns to lab_results if not exists
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS auto_flag text CHECK (auto_flag IN ('H', 'L', 'C', 'N', 'P')),
  ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

-- 7. Function to calculate auto-flag based on reference range
CREATE OR REPLACE FUNCTION public.calculate_lab_auto_flag(
  p_result_value text,
  p_reference_low numeric,
  p_reference_high numeric,
  p_critical_low numeric,
  p_critical_high numeric
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_value numeric;
BEGIN
  -- Try to parse numeric value
  v_value := p_result_value::numeric;
  
  IF v_value IS NULL THEN
    RETURN 'P'; -- Pending/non-numeric
  END IF;
  
  -- Check critical values first
  IF p_critical_low IS NOT NULL AND v_value <= p_critical_low THEN
    RETURN 'C'; -- Critical low
  END IF;
  IF p_critical_high IS NOT NULL AND v_value >= p_critical_high THEN
    RETURN 'C'; -- Critical high
  END IF;
  
  -- Check reference range
  IF p_reference_low IS NOT NULL AND v_value < p_reference_low THEN
    RETURN 'L'; -- Low
  END IF;
  IF p_reference_high IS NOT NULL AND v_value > p_reference_high THEN
    RETURN 'H'; -- High
  END IF;
  
  RETURN 'N'; -- Normal
END;
$$;

-- 8. Trigger to auto-calculate flag on lab_results insert/update
CREATE OR REPLACE FUNCTION private.set_lab_result_auto_flag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ref record;
  v_age numeric;
  v_sex text;
  v_auto_flag text;
BEGIN
  IF NEW.result_value IS NOT NULL THEN
    -- Get patient age and sex
    SELECT 
      EXTRACT(year FROM age(p.date_of_birth))::numeric,
      p.gender
    INTO v_age, v_sex
    FROM public.lab_order_items loi
    JOIN public.lab_orders lo ON lo.id = loi.lab_order_id
    JOIN public.patients p ON p.id = lo.patient_id
    WHERE loi.id = NEW.lab_order_item_id;
    
    -- Get reference range
    SELECT * INTO v_ref
    FROM public.get_lab_test_reference_range(NEW.hospital_id, 
      (SELECT lab_test_id FROM public.lab_order_items WHERE id = NEW.lab_order_item_id),
      v_age, v_sex);
    
    -- Calculate auto flag
    v_auto_flag := public.calculate_lab_auto_flag(
      NEW.result_value,
      v_ref.reference_low,
      v_ref.reference_high,
      v_ref.critical_low,
      v_ref.critical_high
    );
    
    NEW.auto_flag := v_auto_flag;
    NEW.is_abnormal := v_auto_flag IN ('H', 'L', 'C');
  END IF;
  
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS lab_results_auto_flag ON public.lab_results;
CREATE TRIGGER lab_results_auto_flag
BEFORE INSERT OR UPDATE ON public.lab_results
FOR EACH ROW EXECUTE FUNCTION private.set_lab_result_auto_flag();