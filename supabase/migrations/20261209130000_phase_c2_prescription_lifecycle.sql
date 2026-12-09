-- Phase C.2: Multi-Item Prescription Lifecycle
-- Extend prescriptions statuses, add versioning, replaces_id, print tracking
-- Extend prescription_items with structured dosage, route, frequency, PRN, refills

-- 1. Extend prescriptions status check
ALTER TABLE public.prescriptions DROP CONSTRAINT IF EXISTS prescriptions_status_check;
ALTER TABLE public.prescriptions ADD CONSTRAINT prescriptions_status_check
  CHECK (status = ANY (ARRAY[
    'draft'::text,
    'signed'::text,
    'partially_dispensed'::text,
    'dispensed'::text,
    'cancelled'::text,
    'amended'::text,
    'expired'::text
  ]));

-- 2. Add versioning and amendment tracking columns
ALTER TABLE public.prescriptions
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS replaces_id uuid REFERENCES public.prescriptions(id),
  ADD COLUMN IF NOT EXISTS print_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_printed_at timestamptz,
  ADD COLUMN IF NOT EXISTS signed_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS signed_at timestamptz;

-- 3. Extend prescription_items with structured fields
ALTER TABLE public.prescription_items
  ADD COLUMN IF NOT EXISTS dose_amount numeric,
  ADD COLUMN IF NOT EXISTS dose_unit text,
  ADD COLUMN IF NOT EXISTS route text,
  ADD COLUMN IF NOT EXISTS frequency_code text,        -- e.g., 'BID', 'TID', 'QD', 'PRN'
  ADD COLUMN IF NOT EXISTS frequency_text text,       -- human readable
  ADD COLUMN IF NOT EXISTS timing text,               -- e.g., 'before meals', 'at bedtime'
  ADD COLUMN IF NOT EXISTS is_prn boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS prn_reason text,
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS end_date date,
  ADD COLUMN IF NOT EXISTS refills_allowed integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS refills_used integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS substitution_allowed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS instructions text;

-- 4. Add indexes
CREATE INDEX IF NOT EXISTS prescriptions_replaces_id_idx ON public.prescriptions (replaces_id);
CREATE INDEX IF NOT EXISTS prescriptions_status_idx ON public.prescriptions (status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS prescription_items_medicine_id_idx ON public.prescription_items (medicine_id);

-- 5. Trigger to auto-increment version on amendment
CREATE OR REPLACE FUNCTION private.set_prescription_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = 'amended' AND OLD.status <> 'amended' THEN
    NEW.version := OLD.version + 1;
    NEW.replaces_id := OLD.id;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status = 'signed' AND OLD.status = 'draft' THEN
    NEW.signed_at := NOW();
    NEW.signed_by := COALESCE(auth.uid(), NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prescriptions_version ON public.prescriptions;
CREATE TRIGGER prescriptions_version
BEFORE UPDATE ON public.prescriptions
FOR EACH ROW EXECUTE FUNCTION private.set_prescription_version();