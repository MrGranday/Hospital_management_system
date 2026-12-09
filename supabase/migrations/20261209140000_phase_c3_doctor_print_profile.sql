-- Phase C.3: Doctor Print Profile & Prescription PDF Templates (Part 1 - Tables)

-- 1. Doctor print profiles
CREATE TABLE IF NOT EXISTS public.doctor_print_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  name_en text NOT NULL,
  name_ps text,
  name_pr text,
  specialty_en text,
  specialty_ps text,
  specialty_pr text,
  qualifications_en text,
  qualifications_ps text,
  qualifications_pr text,
  phone text,
  license_number text,
  signature_url text,
  stamp_url text,
  default_template_id uuid,  -- FK added after prescription_templates created
  show_diagnosis boolean NOT NULL DEFAULT true,
  show_allergies boolean NOT NULL DEFAULT true,
  show_vitals boolean NOT NULL DEFAULT false,
  show_notes boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  UNIQUE (hospital_id, user_id)
);

-- 2. Hospital prescription templates
CREATE TABLE IF NOT EXISTS public.prescription_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  name text NOT NULL,
  description text,
  template_type text NOT NULL CHECK (template_type IN ('standard_a4', 'compact_a5', 'detailed_a4', 'plain_letterhead')),
  logo_url text,
  hospital_name_en text NOT NULL,
  hospital_name_ps text,
  hospital_name_pr text,
  address_en text,
  address_ps text,
  address_pr text,
  phone text,
  email text,
  registration_number text,
  footer_text_en text,
  footer_text_ps text,
  footer_text_pr text,
  show_doctor_signature boolean NOT NULL DEFAULT true,
  show_doctor_stamp boolean NOT NULL DEFAULT true,
  show_qr boolean NOT NULL DEFAULT true,
  font_family text NOT NULL DEFAULT 'Noto Naskh Arabic',
  rtl_support boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id)
);

-- 3. Add FK from doctor_print_profiles to prescription_templates
ALTER TABLE public.doctor_print_profiles
  ADD CONSTRAINT doctor_print_profiles_default_template_id_fkey
  FOREIGN KEY (default_template_id) REFERENCES public.prescription_templates(id);

-- 4. Prescription print log
CREATE TABLE IF NOT EXISTS public.prescription_print_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  prescription_id uuid NOT NULL REFERENCES public.prescriptions(id),
  printed_by uuid NOT NULL REFERENCES auth.users(id),
  template_id uuid REFERENCES public.prescription_templates(id),
  is_copy boolean NOT NULL DEFAULT false,
  print_number integer NOT NULL DEFAULT 1,
  printed_at timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text
);