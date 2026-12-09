-- Phase C.3: Doctor Print Profile & Prescription PDF Templates (Part 2 - RLS, Triggers, Seeds)

-- 1. RLS policies
ALTER TABLE public.doctor_print_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_print_log ENABLE ROW LEVEL SECURITY;

-- Doctor print profiles: users can manage their own, admins can manage all
CREATE POLICY doctor_print_profile_own ON public.doctor_print_profiles
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (user_id = auth.uid() AND hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY doctor_print_profile_admin ON public.doctor_print_profiles
  FOR ALL TO authenticated
  USING (
    hospital_id = (SELECT private.current_hospital_id())
    AND (SELECT private.has_permission('opd:prescription:print'))
  )
  WITH CHECK (
    hospital_id = (SELECT private.current_hospital_id())
    AND (SELECT private.has_permission('opd:prescription:print'))
  );

-- Prescription templates: all can read, admins manage
CREATE POLICY prescription_templates_read ON public.prescription_templates
  FOR SELECT TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY prescription_templates_admin ON public.prescription_templates
  FOR ALL TO authenticated
  USING (
    hospital_id = (SELECT private.current_hospital_id())
    AND (SELECT private.has_permission('opd:prescription:print'))
  )
  WITH CHECK (
    hospital_id = (SELECT private.current_hospital_id())
    AND (SELECT private.has_permission('opd:prescription:print'))
  );

-- Prescription print log: all can insert (audit), readers can read
CREATE POLICY prescription_print_log_insert ON public.prescription_print_log
  FOR INSERT TO authenticated
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY prescription_print_log_read ON public.prescription_print_log
  FOR SELECT TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()));

-- 2. Triggers for updated_at
CREATE OR REPLACE FUNCTION private.set_doctor_print_profile_updated_at()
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

DROP TRIGGER IF EXISTS doctor_print_profile_updated_at ON public.doctor_print_profiles;
CREATE TRIGGER doctor_print_profile_updated_at
BEFORE UPDATE ON public.doctor_print_profiles
FOR EACH ROW EXECUTE FUNCTION private.set_doctor_print_profile_updated_at();

CREATE OR REPLACE FUNCTION private.set_prescription_template_updated_at()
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

DROP TRIGGER IF EXISTS prescription_template_updated_at ON public.prescription_templates;
CREATE TRIGGER prescription_template_updated_at
BEFORE UPDATE ON public.prescription_templates
FOR EACH ROW EXECUTE FUNCTION private.set_prescription_template_updated_at();

-- 3. Ensure one default template per hospital
CREATE UNIQUE INDEX IF NOT EXISTS prescription_templates_one_default_per_hospital
  ON public.prescription_templates (hospital_id)
  WHERE is_default = true;

-- 4. Seed default templates
INSERT INTO public.prescription_templates (hospital_id, name, description, template_type, hospital_name_en, is_default, font_family, rtl_support)
SELECT
  h.id,
  'Standard A4',
  'Standard A4 prescription with full details',
  'standard_a4',
  h.name,
  true,
  'Noto Naskh Arabic',
  true
FROM public.hospitals h
WHERE NOT EXISTS (
  SELECT 1 FROM public.prescription_templates pt
  WHERE pt.hospital_id = h.id AND pt.is_default = true
);