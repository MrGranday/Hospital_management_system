-- Phase B.5: Encounter Lifecycle - Extend Visit Statuses
-- Add statuses: no_show, finalized, admitted, triage, in_treatment, discharged

ALTER TABLE public.visits DROP CONSTRAINT IF EXISTS visits_status_check;
ALTER TABLE public.visits ADD CONSTRAINT visits_status_check
  CHECK (status = ANY (ARRAY[
    'waiting'::text,
    'vitals'::text,
    'triage'::text,
    'consultation'::text,
    'in_treatment'::text,
    'completed'::text,
    'finalized'::text,
    'cancelled'::text,
    'no_show'::text,
    'admitted'::text,
    'discharged'::text
  ]));

-- Add index for faster status queries
CREATE INDEX IF NOT EXISTS visits_status_idx ON public.visits (status) WHERE deleted_at IS NULL;

-- Add trigger to auto-set finalized_at when status becomes finalized
CREATE OR REPLACE FUNCTION private.set_visit_finalized_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'finalized' AND OLD.status <> 'finalized' THEN
    NEW.finalized_at := NOW();
    NEW.finalized_by := COALESCE(auth.uid(), NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS visits_finalized_at ON public.visits;
CREATE TRIGGER visits_finalized_at
BEFORE UPDATE ON public.visits
FOR EACH ROW EXECUTE FUNCTION private.set_visit_finalized_at();