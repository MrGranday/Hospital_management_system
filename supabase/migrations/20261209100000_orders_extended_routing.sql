-- Phase B.3: Orders Extended with Routing & Status History
-- Extend orders.kind, orders.status, add status_history column

-- 1. Extend kind check to include medication, procedure, referral, nursing_task, supply_request
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_kind_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_kind_check
  CHECK (kind = ANY (ARRAY['lab'::text, 'radiology'::text, 'medication'::text, 'procedure'::text, 'referral'::text, 'nursing_task'::text, 'supply_request'::text]));

-- 2. Extend status check to include more statuses
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status = ANY (ARRAY[
    'ordered'::text,
    'sample_collected'::text,
    'in_progress'::text,
    'completed'::text,
    'cancelled'::text,
    'pending'::text,
    'scheduled'::text,
    'dispensed'::text,
    'administered'::text,
    'transferred'::text,
    'returned'::text
  ]));

-- 3. Add status_history column for append-only audit trail
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status_history jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 4. Add index for status_history queries
CREATE INDEX IF NOT EXISTS orders_status_history_idx ON public.orders USING gin (status_history);

-- 5. Update destination_module_check to include all modules (already includes lab, radiology, pharmacy, inventory, nursing, finance)
-- No change needed - already comprehensive

-- 6. Add trigger to automatically maintain status_history on status change
CREATE OR REPLACE FUNCTION private.record_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_history := OLD.status_history || jsonb_build_object(
      'from', OLD.status,
      'to', NEW.status,
      'at', NOW(),
      'by', COALESCE(auth.uid(), NEW.updated_by),
      'reason', NEW.cancel_reason
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_status_history ON public.orders;
CREATE TRIGGER orders_status_history
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION private.record_order_status_change();