-- Phase C.5: Walk-in Sale + Returns
-- Walk-in pharmacy sales with customer, returns with restock decision

-- 1. Walk-in sales table (already have walk_in_customers, pharmacy_sales)
-- Let's check and enhance pharmacy_sales for walk-in

-- 2. Add walk-in customer reference to pharmacy_sales
ALTER TABLE public.pharmacy_sales
  ADD COLUMN IF NOT EXISTS walk_in_customer_id uuid REFERENCES public.walk_in_customers(id);

-- 3. Add sale type to distinguish walk-in vs prescription
ALTER TABLE public.pharmacy_sales
  ADD COLUMN IF NOT EXISTS sale_type text NOT NULL DEFAULT 'walk_in' CHECK (sale_type IN ('walk_in', 'prescription'));

-- 4. Create pharmacy_returns table
CREATE TABLE IF NOT EXISTS public.pharmacy_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  sale_id uuid NOT NULL REFERENCES public.pharmacy_sales(id),
  walk_in_customer_id uuid REFERENCES public.walk_in_customers(id),
  return_reason text NOT NULL,
  return_type text NOT NULL CHECK (return_type IN ('customer_return', 'expired', 'damaged', 'recall')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  restock_decision text CHECK (restock_decision IN ('resaleable', 'write_off', 'quarantine')),
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  processed_by uuid REFERENCES auth.users(id),
  processed_at timestamptz,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  version integer NOT NULL DEFAULT 1
);

-- 5. Return lines
CREATE TABLE IF NOT EXISTS public.pharmacy_return_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id uuid NOT NULL REFERENCES public.pharmacy_returns(id),
  item_id uuid NOT NULL REFERENCES public.items(id),
  batch_id uuid REFERENCES public.item_batches(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_minor integer NOT NULL,
  currency text NOT NULL,
  line_total_minor integer NOT NULL,
  restock_quantity integer DEFAULT 0,
  write_off_quantity integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. RLS
ALTER TABLE public.pharmacy_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_return_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY pharmacy_returns_hospital ON public.pharmacy_returns
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY pharmacy_return_lines_hospital ON public.pharmacy_return_lines
  FOR ALL TO authenticated
  USING (return_id IN (SELECT id FROM public.pharmacy_returns WHERE hospital_id = (SELECT private.current_hospital_id())))
  WITH CHECK (return_id IN (SELECT id FROM public.pharmacy_returns WHERE hospital_id = (SELECT private.current_hospital_id())));

-- 7. Indexes
CREATE INDEX IF NOT EXISTS pharmacy_returns_sale_id_idx ON public.pharmacy_returns (sale_id);
CREATE INDEX IF NOT EXISTS pharmacy_returns_status_idx ON public.pharmacy_returns (status);
CREATE INDEX IF NOT EXISTS pharmacy_return_lines_return_id_idx ON public.pharmacy_return_lines (return_id);

-- 8. Triggers
CREATE OR REPLACE FUNCTION private.set_pharmacy_return_updated_at()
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

DROP TRIGGER IF EXISTS pharmacy_return_updated_at ON public.pharmacy_returns;
CREATE TRIGGER pharmacy_return_updated_at
BEFORE UPDATE ON public.pharmacy_returns
FOR EACH ROW EXECUTE FUNCTION private.set_pharmacy_return_updated_at();

-- 9. Add audit trigger
CREATE TRIGGER pharmacy_returns_audit
AFTER INSERT ON public.pharmacy_returns
FOR EACH ROW EXECUTE FUNCTION private.write_audit_event();

CREATE TRIGGER pharmacy_return_lines_audit
AFTER INSERT ON public.pharmacy_return_lines
FOR EACH ROW EXECUTE FUNCTION private.write_audit_event();