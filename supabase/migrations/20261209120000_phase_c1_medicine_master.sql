-- Phase C.1: Medicine Master & Hospital Catalog Link
-- Platform medicines table (super admin), hospital items link to medicines via medicine_id

-- 1. Platform medicines master catalog
CREATE TABLE IF NOT EXISTS platform.medicines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inn text NOT NULL,                    -- International Nonproprietary Name
  strength text NOT NULL,               -- e.g., "500 mg"
  form text NOT NULL,                   -- tablet, capsule, injection, syrup, etc.
  route text NOT NULL,                  -- oral, iv, im, topical, etc.
  atc_code text,                        -- WHO ATC classification
  is_controlled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  UNIQUE (inn, strength, form)
);

-- 2. RLS for platform.medicines
ALTER TABLE platform.medicines ENABLE ROW LEVEL SECURITY;

-- Super admin can manage
CREATE POLICY medicines_super_admin ON platform.medicines
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      JOIN public.roles r ON r.id = p.role_id
      WHERE p.user_id = auth.uid() AND r.key = 'super_admin'
    )
  );

-- Hospital users can read (for prescribing)
CREATE POLICY medicines_hospital_read ON platform.medicines
  FOR SELECT TO authenticated
  USING (true);

-- 3. Add medicine_id to hospital items (already exists, will be populated in Phase C.2)
-- items.medicine_id will reference platform.medicines(id) - FK added later after data migration
-- ALTER TABLE public.items
--   DROP CONSTRAINT IF EXISTS items_medicine_id_fkey,
--   ADD CONSTRAINT items_medicine_id_fkey
--   FOREIGN KEY (medicine_id) REFERENCES platform.medicines(id);

-- 4. Add unverified flag for custom items
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS is_unverified boolean NOT NULL DEFAULT false;

-- 5. Add index for medicine lookups
CREATE INDEX IF NOT EXISTS items_medicine_id_idx ON public.items (medicine_id);

-- 6. Add trigger for updated_at on platform.medicines
CREATE OR REPLACE FUNCTION platform.set_medicines_updated_at()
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

DROP TRIGGER IF EXISTS medicines_updated_at ON platform.medicines;
CREATE TRIGGER medicines_updated_at
BEFORE UPDATE ON platform.medicines
FOR EACH ROW EXECUTE FUNCTION platform.set_medicines_updated_at();

-- 7. Seed with WHO Essential Medicines + Afghan national list (sample)
INSERT INTO platform.medicines (inn, strength, form, route, atc_code, is_controlled) VALUES
  ('Paracetamol', '500 mg', 'tablet', 'oral', 'N02BE01', false),
  ('Ibuprofen', '400 mg', 'tablet', 'oral', 'M01AE01', false),
  ('Amoxicillin', '500 mg', 'capsule', 'oral', 'J01CA04', false),
  ('Ciprofloxacin', '500 mg', 'tablet', 'oral', 'J01MA02', false),
  ('Metformin', '500 mg', 'tablet', 'oral', 'A10BA02', false),
  ('Amlodipine', '5 mg', 'tablet', 'oral', 'C08CA01', false),
  ('Atorvastatin', '20 mg', 'tablet', 'oral', 'C10AA05', false),
  ('Omeprazole', '20 mg', 'capsule', 'oral', 'A02BC01', false),
  ('Salbutamol', '100 mcg/dose', 'inhaler', 'inhalation', 'R03AC02', false),
  ('Diazepam', '5 mg', 'tablet', 'oral', 'N05BA01', true),
  ('Morphine', '10 mg/ml', 'injection', 'iv', 'N02AA01', true),
  ('Insulin Human', '100 IU/ml', 'injection', 'sc', 'A10AB01', false),
  ('Warfarin', '5 mg', 'tablet', 'oral', 'B01AA03', false),
  ('Furosemide', '40 mg', 'tablet', 'oral', 'C03CA01', false),
  ('Prednisolone', '5 mg', 'tablet', 'oral', 'H02AB06', false)
ON CONFLICT (inn, strength, form) DO NOTHING;