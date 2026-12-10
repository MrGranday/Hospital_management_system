-- Phase F.1: Cashier Discount, Credit Notes, Refunds
-- Discount with reason, max discount % setting, credit note & refund workflow with approval

-- 1. Enhance credit_notes table
ALTER TABLE public.credit_notes
  ADD COLUMN IF NOT EXISTS credit_note_no text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'rejected', 'applied', 'cancelled')),
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejected_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS rejected_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS applied_at timestamptz,
  ADD COLUMN IF NOT EXISTS applied_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

-- 2. Add unique constraint for credit_note_no per hospital
CREATE UNIQUE INDEX IF NOT EXISTS credit_notes_credit_note_no_unique 
  ON public.credit_notes (hospital_id, credit_note_no) 
  WHERE deleted_at IS NULL;

-- 3. Create refunds table
CREATE TABLE IF NOT EXISTS public.refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  refund_no text NOT NULL,
  credit_note_id uuid REFERENCES public.credit_notes(id),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id),
  patient_id uuid NOT NULL REFERENCES public.patients(id),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'processed', 'cancelled')),
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  rejected_by uuid REFERENCES auth.users(id),
  rejected_at timestamptz,
  rejection_reason text,
  processed_by uuid REFERENCES auth.users(id),
  processed_at timestamptz,
  payment_method text CHECK (payment_method IN ('cash', 'card', 'transfer', 'original_method')),
  reference text, -- e.g., original payment reference
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  version integer NOT NULL DEFAULT 1
);

-- 4. Unique constraint for refund_no
CREATE UNIQUE INDEX IF NOT EXISTS refunds_refund_no_unique 
  ON public.refunds (hospital_id, refund_no) 
  WHERE deleted_at IS NULL;

-- 5. RLS policies
ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;

CREATE POLICY credit_notes_hospital ON public.credit_notes
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY refunds_hospital ON public.refunds
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 6. Indexes
CREATE INDEX IF NOT EXISTS credit_notes_invoice_idx ON public.credit_notes (invoice_id);
CREATE INDEX IF NOT EXISTS credit_notes_status_idx ON public.credit_notes (status);
CREATE INDEX IF NOT EXISTS refunds_credit_note_idx ON public.refunds (credit_note_id);
CREATE INDEX IF NOT EXISTS refunds_invoice_idx ON public.refunds (invoice_id);
CREATE INDEX IF NOT EXISTS refunds_status_idx ON public.refunds (status);

-- 7. Triggers for updated_at
CREATE OR REPLACE FUNCTION private.set_credit_notes_updated_at()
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

DROP TRIGGER IF EXISTS credit_notes_updated_at ON public.credit_notes;
CREATE TRIGGER credit_notes_updated_at
BEFORE UPDATE ON public.credit_notes
FOR EACH ROW EXECUTE FUNCTION private.set_credit_notes_updated_at();

CREATE OR REPLACE FUNCTION private.set_refunds_updated_at()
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

DROP TRIGGER IF EXISTS refunds_updated_at ON public.refunds;
CREATE TRIGGER refunds_updated_at
BEFORE UPDATE ON public.refunds
FOR EACH ROW EXECUTE FUNCTION private.set_refunds_updated_at();

-- 8. Function to create credit note (with auto-number)
CREATE OR REPLACE FUNCTION public.create_credit_note(
  p_hospital_id uuid,
  p_invoice_id uuid,
  p_amount_minor integer,
  p_currency text,
  p_reason text,
  p_created_by uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_credit_note_id uuid;
  v_credit_note_no text;
  v_invoice record;
BEGIN
  -- Verify invoice exists and belongs to hospital
  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id AND hospital_id = p_hospital_id AND deleted_at IS NULL;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found';
  END IF;
  
  -- Verify amount doesn't exceed invoice balance
  IF p_amount_minor > v_invoice.balance_minor THEN
    RAISE EXCEPTION 'Credit note amount exceeds invoice balance';
  END IF;
  
  -- Generate credit note number
  v_credit_note_no := 'CN-' || to_char(now(), 'YYYYMMDD') || '-' || LPAD(nextval('credit_notes_seq'::regclass)::text, 4, '0');
  
  INSERT INTO public.credit_notes (
    hospital_id, credit_note_no, invoice_id, amount_minor, currency, reason, created_by
  ) VALUES (
    p_hospital_id, v_credit_note_no, p_invoice_id, p_amount_minor, p_currency, p_reason, p_created_by
  ) RETURNING id INTO v_credit_note_id;
  
  RETURN v_credit_note_id;
END;
$$;

-- 9. Function to approve/reject credit note
CREATE OR REPLACE FUNCTION public.process_credit_note(
  p_credit_note_id uuid,
  p_action text, -- 'approve' or 'reject'
  p_user_id uuid,
  p_rejection_reason text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_credit_note record;
  v_invoice record;
BEGIN
  SELECT * INTO v_credit_note
  FROM public.credit_notes
  WHERE id = p_credit_note_id AND deleted_at IS NULL;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Credit note not found';
  END IF;
  
  IF v_credit_note.status != 'draft' THEN
    RAISE EXCEPTION 'Credit note must be in draft status';
  END IF;
  
  IF p_action = 'approve' THEN
    UPDATE public.credit_notes
    SET status = 'approved', approved_by = p_user_id, approved_at = now()
    WHERE id = p_credit_note_id;
    
  ELSIF p_action = 'reject' THEN
    UPDATE public.credit_notes
    SET status = 'rejected', rejected_by = p_user_id, rejected_at = now(), rejection_reason = p_rejection_reason
    WHERE id = p_credit_note_id;
  END IF;
  
  RETURN TRUE;
END;
$$;

-- 10. Function to apply credit note to invoice
CREATE OR REPLACE FUNCTION public.apply_credit_note(
  p_credit_note_id uuid,
  p_applied_by uuid
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_credit_note record;
  v_invoice record;
BEGIN
  SELECT * INTO v_credit_note
  FROM public.credit_notes
  WHERE id = p_credit_note_id AND deleted_at IS NULL;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Credit note not found';
  END IF;
  
  IF v_credit_note.status != 'approved' THEN
    RAISE EXCEPTION 'Credit note must be approved before applying';
  END IF;
  
  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = v_credit_note.invoice_id AND deleted_at IS NULL;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found';
  END IF;
  
  -- Apply credit note: reduce invoice balance
  UPDATE public.invoices
  SET discount_minor = discount_minor + v_credit_note.amount_minor,
      discount_reason = COALESCE(discount_reason, '') || '; Credit Note: ' || v_credit_note.credit_note_no
  WHERE id = v_credit_note.invoice_id;
  
  UPDATE public.credit_notes
  SET status = 'applied', applied_at = now(), applied_by = p_applied_by
  WHERE id = p_credit_note_id;
  
  RETURN TRUE;
END;
$$;

-- 11. Function to create refund (requires credit note)
CREATE OR REPLACE FUNCTION public.create_refund(
  p_hospital_id uuid,
  p_credit_note_id uuid,
  p_invoice_id uuid,
  p_patient_id uuid,
  p_amount_minor integer,
  p_currency text,
  p_reason text,
  p_payment_method text DEFAULT 'original_method',
  p_reference text,
  p_created_by uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_refund_id uuid;
  v_refund_no text;
  v_credit_note record;
BEGIN
  -- Verify credit note exists and is applied
  SELECT * INTO v_credit_note
  FROM public.credit_notes
  WHERE id = p_credit_note_id AND hospital_id = p_hospital_id AND status = 'applied';
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Credit note not found or not applied';
  END IF;
  
  -- Verify amount doesn't exceed credit note amount
  IF p_amount_minor > v_credit_note.amount_minor THEN
    RAISE EXCEPTION 'Refund amount exceeds credit note amount';
  END IF;
  
  -- Generate refund number
  v_refund_no := 'RF-' || to_char(now(), 'YYYYMMDD') || '-' || LPAD(nextval('refunds_seq'::regclass)::text, 4, '0');
  
  INSERT INTO public.refunds (
    hospital_id, refund_no, credit_note_id, invoice_id, patient_id,
    amount_minor, currency, reason, payment_method, reference, created_by
  ) VALUES (
    p_hospital_id, v_refund_no, p_credit_note_id, p_invoice_id, p_patient_id,
    p_amount_minor, p_currency, p_reason, p_payment_method, p_reference, p_created_by
  ) RETURNING id INTO v_refund_id;
  
  RETURN v_refund_id;
END;
$$;

-- 12. Function to approve/reject refund
CREATE OR REPLACE FUNCTION public.process_refund(
  p_refund_id uuid,
  p_action text, -- 'approve' or 'reject'
  p_user_id uuid,
  p_rejection_reason text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_refund record;
BEGIN
  SELECT * INTO v_refund
  FROM public.refunds
  WHERE id = p_refund_id AND deleted_at IS NULL;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund not found';
  END IF;
  
  IF v_refund.status != 'pending' THEN
    RAISE EXCEPTION 'Refund must be in pending status';
  END IF;
  
  IF p_action = 'approve' THEN
    UPDATE public.refunds
    SET status = 'approved', approved_by = p_user_id, approved_at = now()
    WHERE id = p_refund_id;
    
  ELSIF p_action = 'reject' THEN
    UPDATE public.refunds
    SET status = 'rejected', rejected_by = p_user_id, rejected_at = now(), rejection_reason = p_rejection_reason
    WHERE id = p_refund_id;
  END IF;
  
  RETURN TRUE;
END;
$$;

-- 13. Function to process (pay out) refund
CREATE OR REPLACE FUNCTION public.process_refund_payment(
  p_refund_id uuid,
  p_processed_by uuid
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_refund record;
BEGIN
  SELECT * INTO v_refund
  FROM public.refunds
  WHERE id = p_refund_id AND deleted_at IS NULL;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund not found';
  END IF;
  
  IF v_refund.status != 'approved' THEN
    RAISE EXCEPTION 'Refund must be approved before processing';
  END IF;
  
  UPDATE public.refunds
  SET status = 'processed', processed_by = p_processed_by, processed_at = now()
  WHERE id = p_refund_id;
  
  RETURN TRUE;
END;
$$;

-- 14. Sequence for credit_notes and refunds
CREATE SEQUENCE IF NOT EXISTS credit_notes_seq;
CREATE SEQUENCE IF NOT EXISTS refunds_seq;

-- 15. Audit triggers
CREATE TRIGGER credit_notes_audit
AFTER INSERT ON public.credit_notes
FOR EACH ROW EXECUTE FUNCTION private.write_audit_event();

CREATE TRIGGER refunds_audit
AFTER INSERT ON public.refunds
FOR EACH ROW EXECUTE FUNCTION private.write_audit_event();

-- 16. Hospital setting for max cashier discount percent (already exists in hospital_settings)
-- Ensure it's being used in discount validation