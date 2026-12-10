-- Phase D.4: Lab & Radiology Printing, Walk-in Orders (Fixed for existing schema)
-- Lab report templates, imaging exam catalog, report templates, attachments
-- Walk-in lab/radiology orders with invoice

-- 1. Lab report templates
CREATE TABLE IF NOT EXISTS public.lab_report_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  name text NOT NULL,
  description text,
  template_type text NOT NULL DEFAULT 'standard' CHECK (template_type IN ('standard', 'detailed', 'minimal')),
  show_patient_info boolean NOT NULL DEFAULT true,
  show_doctor_info boolean NOT NULL DEFAULT true,
  show_reference_ranges boolean NOT NULL DEFAULT true,
  show_abnormal_flags boolean NOT NULL DEFAULT true,
  show_technician boolean NOT NULL DEFAULT true,
  show_verifier boolean NOT NULL DEFAULT true,
  show_qr boolean NOT NULL DEFAULT true,
  header_html text,
  footer_html text,
  css_styles text,
  is_default boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  version integer NOT NULL DEFAULT 1
);

-- 2. RLS
ALTER TABLE public.lab_report_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY lab_report_templates_hospital ON public.lab_report_templates
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 3. Index
CREATE UNIQUE INDEX IF NOT EXISTS lab_report_templates_one_default ON public.lab_report_templates (hospital_id) WHERE is_default = true;

-- 4. Trigger for updated_at
CREATE OR REPLACE FUNCTION private.set_lab_report_template_updated_at()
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

DROP TRIGGER IF EXISTS lab_report_template_updated_at ON public.lab_report_templates;
CREATE TRIGGER lab_report_template_updated_at
BEFORE UPDATE ON public.lab_report_templates
FOR EACH ROW EXECUTE FUNCTION private.set_lab_report_template_updated_at();

-- 5. Imaging exam catalog - add missing columns
ALTER TABLE public.imaging_exams
  ADD COLUMN IF NOT EXISTS body_part text,
  ADD COLUMN IF NOT EXISTS preparation text,
  ADD COLUMN IF NOT EXISTS modality text NOT NULL DEFAULT 'xray' CHECK (modality IN ('xray', 'ct', 'mri', 'ultrasound', 'mammography', 'fluoroscopy', 'nuclear_medicine')),
  ADD COLUMN IF NOT EXISTS requires_contrast boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS contrast_type text,
  ADD COLUMN IF NOT EXISTS estimated_duration_minutes integer,
  ADD COLUMN IF NOT EXISTS price_minor integer,
  ADD COLUMN IF NOT EXISTS currency text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 6. Radiology report templates
CREATE TABLE IF NOT EXISTS public.radiology_report_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  imaging_exam_id uuid REFERENCES public.imaging_exams(id),
  name text NOT NULL,
  description text,
  template_type text NOT NULL DEFAULT 'standard' CHECK (template_type IN ('standard', 'structured', 'birsads', 'lung_rads')),
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  show_findings boolean NOT NULL DEFAULT true,
  show_impression boolean NOT NULL DEFAULT true,
  show_recommendation boolean NOT NULL DEFAULT true,
  show_qr boolean NOT NULL DEFAULT true,
  header_html text,
  footer_html text,
  css_styles text,
  is_default boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  version integer NOT NULL DEFAULT 1
);

-- 7. RLS for radiology templates
ALTER TABLE public.radiology_report_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY radiology_report_templates_hospital ON public.radiology_report_templates
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 8. Index
CREATE UNIQUE INDEX IF NOT EXISTS radiology_report_templates_one_default ON public.radiology_report_templates (hospital_id) WHERE is_default = true;

-- 9. Radiology attachments - recreate with correct schema
DROP TABLE IF EXISTS public.radiology_attachments CASCADE;
CREATE TABLE public.radiology_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  radiology_report_id uuid REFERENCES public.radiology_reports(id),
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size integer,
  mime_type text,
  attachment_type text NOT NULL CHECK (attachment_type IN ('report_pdf', 'dicom', 'image', 'other')),
  uploaded_by uuid NOT NULL REFERENCES auth.users(id),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 10. RLS for attachments
ALTER TABLE public.radiology_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY radiology_attachments_hospital ON public.radiology_attachments
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 11. Index
CREATE INDEX IF NOT EXISTS radiology_attachments_order_idx ON public.radiology_attachments (order_id);
CREATE INDEX IF NOT EXISTS radiology_attachments_report_idx ON public.radiology_attachments (radiology_report_id);

-- 12. Walk-in lab orders
ALTER TABLE public.lab_orders
  ADD COLUMN IF NOT EXISTS walk_in_customer_id uuid REFERENCES public.walk_in_customers(id);

-- 13. Walk-in radiology orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS walk_in_customer_id uuid REFERENCES public.walk_in_customers(id);

-- 14. Add is_walk_in flag
ALTER TABLE public.lab_orders
  ADD COLUMN IF NOT EXISTS is_walk_in boolean NOT NULL DEFAULT false;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS is_walk_in boolean NOT NULL DEFAULT false;

-- 15. Function to create walk-in lab order
CREATE OR REPLACE FUNCTION public.create_walk_in_lab_order(
  p_hospital_id uuid,
  p_walk_in_customer_id uuid,
  p_lab_test_ids uuid[],
  p_provider_id uuid,
  p_clinical_note text,
  p_priority text DEFAULT 'routine'
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order_id uuid;
  v_test_id uuid;
BEGIN
  INSERT INTO public.lab_orders (
    hospital_id, walk_in_customer_id, provider_id, clinical_note, priority, is_walk_in, status
  ) VALUES (
    p_hospital_id, p_walk_in_customer_id, p_provider_id, p_clinical_note, p_priority, true, 'ordered'
  ) RETURNING id INTO v_order_id;
  
  FOREACH v_test_id IN ARRAY p_lab_test_ids LOOP
    INSERT INTO public.lab_order_items (lab_order_id, lab_test_id)
    VALUES (v_order_id, v_test_id);
  END LOOP;
  
  RETURN v_order_id;
END;
$$;

-- 16. Function to create walk-in radiology order
CREATE OR REPLACE FUNCTION public.create_walk_in_radiology_order(
  p_hospital_id uuid,
  p_walk_in_customer_id uuid,
  p_imaging_exam_id uuid,
  p_body_part text,
  p_clinical_note text,
  p_provider_id uuid,
  p_priority text DEFAULT 'routine'
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order_id uuid;
BEGIN
  INSERT INTO public.orders (
    hospital_id, walk_in_customer_id, kind, source, ordered_by, status, priority,
    destination_module, routing, clinical_note, is_walk_in, modality, body_part, exam_id
  ) VALUES (
    p_hospital_id, p_walk_in_customer_id, 'radiology', 'walk_in', p_provider_id, 'ordered', p_priority,
    'radiology', 'routed', p_clinical_note, true, 
    (SELECT modality FROM public.imaging_exams WHERE id = p_imaging_exam_id),
    p_body_part,
    p_imaging_exam_id
  ) RETURNING id INTO v_order_id;
  
  RETURN v_order_id;
END;
$$;

-- 17. Seed default lab report template
INSERT INTO public.lab_report_templates (hospital_id, name, description, template_type, is_default, show_qr)
SELECT
  h.id,
  'Standard Lab Report',
  'Standard lab report with all sections',
  'standard',
  true,
  true
FROM public.hospitals h
WHERE NOT EXISTS (
  SELECT 1 FROM public.lab_report_templates lrt
  WHERE lrt.hospital_id = h.id AND lrt.is_default = true
);

-- 18. Seed default radiology report template
INSERT INTO public.radiology_report_templates (hospital_id, name, description, template_type, is_default, show_qr)
SELECT
  h.id,
  'Standard Radiology Report',
  'Standard radiology report template',
  'standard',
  true,
  true
FROM public.hospitals h
WHERE NOT EXISTS (
  SELECT 1 FROM public.radiology_report_templates rrt
  WHERE rrt.hospital_id = h.id AND rrt.is_default = true
);