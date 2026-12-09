-- Phase C.4: Pharmacy Queue by medicine_id + Partial Dispense
-- Match prescriptions to stock by medicine_id, FEFO batch selection, partial dispense tracking

-- 1. Add dispensed tracking to prescription_items
ALTER TABLE public.prescription_items
  ADD COLUMN IF NOT EXISTS dispensed_quantity integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS remaining_quantity integer GENERATED ALWAYS AS (
    COALESCE(quantity, 0) - COALESCE(dispensed_quantity, 0)
  ) STORED;

-- 2. Add substitution tracking
ALTER TABLE public.prescription_items
  ADD COLUMN IF NOT EXISTS substitution_reason text,
  ADD COLUMN IF NOT EXISTS substituted_item_id uuid REFERENCES public.items(id);

-- 3. Create pharmacy_dispense_batches for FEFO tracking
CREATE TABLE IF NOT EXISTS public.pharmacy_dispense_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  prescription_item_id uuid NOT NULL REFERENCES public.prescription_items(id),
  item_batch_id uuid NOT NULL REFERENCES public.item_batches(id),
  dispensed_quantity integer NOT NULL CHECK (dispensed_quantity > 0),
  dispensed_at timestamptz NOT NULL DEFAULT now(),
  dispensed_by uuid REFERENCES auth.users(id),
  UNIQUE (prescription_item_id, item_batch_id)
);

-- 4. RLS
ALTER TABLE public.pharmacy_dispense_batches ENABLE ROW LEVEL SECURITY;

CREATE POLICY pharmacy_dispense_batches_hospital ON public.pharmacy_dispense_batches
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 5. Index
CREATE INDEX IF NOT EXISTS pharmacy_dispense_batches_item_idx ON public.pharmacy_dispense_batches (prescription_item_id);

-- 6. Add pharmacy queue view (match by medicine_id)
-- This will be used by the pharmacy UI to find prescriptions needing dispense
CREATE OR REPLACE VIEW public.pharmacy_dispense_queue AS
SELECT
  pi.id AS prescription_item_id,
  p.id AS prescription_id,
  p.patient_id,
  pt.full_name AS patient_name,
  pt.mrn,
  p.provider_id,
  pr.full_name AS provider_name,
  p.status AS prescription_status,
  p.prescribed_at,
  pi.medication_name,
  pi.medicine_id,
  pi.item_id,
  pi.dose_amount,
  pi.dose_unit,
  pi.route,
  pi.frequency_code,
  pi.frequency_text,
  pi.timing,
  pi.is_prn,
  pi.prn_reason,
  pi.instructions,
  pi.quantity,
  pi.dispensed_quantity,
  (pi.quantity - pi.dispensed_quantity) AS remaining_quantity,
  pi.substitution_allowed,
  i.sku,
  i.name AS item_name,
  i.category,
  i.unit,
  -- Available stock per item (from stock_movements)
  COALESCE((
    SELECT SUM(
      CASE
        WHEN sm.movement_type = 'in' THEN sm.quantity
        WHEN sm.movement_type = 'out' THEN -sm.quantity
        WHEN sm.movement_type = 'adjustment' THEN sm.quantity
        ELSE 0
      END
    )
    FROM public.stock_movements sm
    WHERE sm.hospital_id = p.hospital_id
      AND sm.item_id = pi.item_id
  ), 0) AS available_stock,
  -- FEFO batches for auto-selection (with available qty calculated from movements)
  (
    SELECT jsonb_agg(jsonb_build_object(
      'batch_id', ib.id,
      'batch_no', ib.batch_no,
      'expiry_date', ib.expiry_date,
      'available_qty', COALESCE((
        SELECT SUM(
          CASE
            WHEN sm.movement_type = 'in' THEN sm.quantity
            WHEN sm.movement_type = 'out' THEN -sm.quantity
            WHEN sm.movement_type = 'adjustment' THEN sm.quantity
            ELSE 0
          END
        )
        FROM public.stock_movements sm
        WHERE sm.hospital_id = p.hospital_id
          AND sm.batch_id = ib.id
      ), 0),
      'cost_price_minor', ib.cost_price_minor,
      'sale_price_minor', ib.sale_price_minor,
      'currency', ib.currency
    ) ORDER BY ib.expiry_date ASC, ib.created_at ASC)
    FROM public.item_batches ib
    WHERE ib.hospital_id = p.hospital_id
      AND ib.item_id = pi.item_id
      AND ib.expiry_date >= CURRENT_DATE
      AND ib.deleted_at IS NULL
      AND (
        SELECT SUM(
          CASE
            WHEN sm.movement_type = 'in' THEN sm.quantity
            WHEN sm.movement_type = 'out' THEN -sm.quantity
            WHEN sm.movement_type = 'adjustment' THEN sm.quantity
            ELSE 0
          END
        )
        FROM public.stock_movements sm
        WHERE sm.hospital_id = p.hospital_id
          AND sm.batch_id = ib.id
      ) > 0
    LIMIT 5
  ) AS fefo_batches
FROM public.prescription_items pi
JOIN public.prescriptions p ON p.id = pi.prescription_id
JOIN public.patients pt ON pt.id = p.patient_id
LEFT JOIN public.profiles pr ON pr.user_id = p.provider_id
LEFT JOIN public.items i ON i.id = pi.item_id
WHERE p.hospital_id = (SELECT private.current_hospital_id())
  AND p.deleted_at IS NULL
  AND pt.deleted_at IS NULL
  AND p.status IN ('signed', 'partially_dispensed')
  AND (pi.quantity - pi.dispensed_quantity) > 0
  AND (pi.medicine_id IS NOT NULL OR pi.item_id IS NOT NULL)
ORDER BY p.prescribed_at ASC;

-- 7. Grant access
GRANT SELECT ON public.pharmacy_dispense_queue TO authenticated;