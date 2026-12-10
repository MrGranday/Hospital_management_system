-- Phase C.6: Controlled-Drug Register
-- Every controlled substance dispense logged with prescriber, patient, quantity, running balance

-- 1. Create controlled_drug_register table
CREATE TABLE IF NOT EXISTS public.controlled_drug_register (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  item_id uuid NOT NULL REFERENCES public.items(id),
  batch_id uuid REFERENCES public.item_batches(id),
  prescription_id uuid REFERENCES public.prescriptions(id),
  prescription_item_id uuid REFERENCES public.prescription_items(id),
  -- Transaction details
  transaction_type text NOT NULL CHECK (transaction_type IN ('dispense', 'receipt', 'adjustment', 'write_off', 'transfer_in', 'transfer_out')),
  quantity integer NOT NULL,
  unit text NOT NULL,
  -- Balance tracking
  previous_balance integer NOT NULL,
  new_balance integer NOT NULL,
  -- References
  prescriber_id uuid REFERENCES auth.users(id),
  patient_id uuid REFERENCES public.patients(id),
  -- Metadata
  reference_number text, -- e.g., prescription number, PO number
  reason text, -- for adjustments/write-offs
  performed_by uuid NOT NULL REFERENCES auth.users(id),
  verified_by uuid REFERENCES auth.users(id), -- second verifier for controlled substances
  performed_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  version integer NOT NULL DEFAULT 1
);

-- 2. RLS
ALTER TABLE public.controlled_drug_register ENABLE ROW LEVEL SECURITY;

CREATE POLICY controlled_drug_register_hospital ON public.controlled_drug_register
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 3. Indexes
CREATE INDEX IF NOT EXISTS controlled_drug_register_item_idx ON public.controlled_drug_register (item_id);
CREATE INDEX IF NOT EXISTS controlled_drug_register_patient_idx ON public.controlled_drug_register (patient_id);
CREATE INDEX IF NOT EXISTS controlled_drug_register_prescription_idx ON public.controlled_drug_register (prescription_id);
CREATE INDEX IF NOT EXISTS controlled_drug_register_performed_at_idx ON public.controlled_drug_register (performed_at);

-- 4. Trigger for updated_at
CREATE OR REPLACE FUNCTION private.set_controlled_drug_register_updated_at()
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

DROP TRIGGER IF EXISTS controlled_drug_register_updated_at ON public.controlled_drug_register;
CREATE TRIGGER controlled_drug_register_updated_at
BEFORE UPDATE ON public.controlled_drug_register
FOR EACH ROW EXECUTE FUNCTION private.set_controlled_drug_register_updated_at();

-- 5. Audit trigger
CREATE TRIGGER controlled_drug_register_audit
AFTER INSERT ON public.controlled_drug_register
FOR EACH ROW EXECUTE FUNCTION private.write_audit_event();

-- 6. Add controlled flag index on items for quick lookup
CREATE INDEX IF NOT EXISTS items_is_controlled_idx ON public.items (is_controlled) WHERE is_controlled = true;

-- 7. Function to log controlled drug dispense (called from pharmacy dispense action)
CREATE OR REPLACE FUNCTION private.log_controlled_drug_dispense(
  p_hospital_id uuid,
  p_item_id uuid,
  p_batch_id uuid,
  p_prescription_id uuid,
  p_prescription_item_id uuid,
  p_quantity integer,
  p_unit text,
  p_previous_balance integer,
  p_new_balance integer,
  p_prescriber_id uuid,
  p_patient_id uuid,
  p_reference_number text,
  p_performed_by uuid,
  p_verified_by uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  -- Verify item is controlled
  IF NOT EXISTS (SELECT 1 FROM public.items WHERE id = p_item_id AND is_controlled = true) THEN
    RAISE EXCEPTION 'Item is not a controlled substance';
  END IF;

  INSERT INTO public.controlled_drug_register (
    hospital_id, item_id, batch_id, prescription_id, prescription_item_id,
    transaction_type, quantity, unit, previous_balance, new_balance,
    prescriber_id, patient_id, reference_number,
    performed_by, verified_by
  ) VALUES (
    p_hospital_id, p_item_id, p_batch_id, p_prescription_id, p_prescription_item_id,
    'dispense', p_quantity, p_unit, p_previous_balance, p_new_balance,
    p_prescriber_id, p_patient_id, p_reference_number,
    p_performed_by, p_verified_by
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- 8. Function to get current balance for controlled item
CREATE OR REPLACE FUNCTION private.get_controlled_drug_balance(
  p_hospital_id uuid,
  p_item_id uuid
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance integer;
BEGIN
  SELECT COALESCE(new_balance, 0) INTO v_balance
  FROM public.controlled_drug_register
  WHERE hospital_id = p_hospital_id
    AND item_id = p_item_id
    AND deleted_at IS NULL
  ORDER BY performed_at DESC, created_at DESC
  LIMIT 1;

  RETURN COALESCE(v_balance, 0);
END;
$$;