-- Phase E.4: Department Stock Requests & Stock Counts
-- Lab, Pharmacy, Nursing request from Inventory → Inventory issues/transfers/rejects/creates PO
-- Stock count sheets with variance report

-- 1. Stock requests (department requests from inventory)
CREATE TABLE IF NOT EXISTS public.stock_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  request_no text NOT NULL,
  requesting_module text NOT NULL CHECK (requesting_module IN ('lab', 'pharmacy', 'nursing', 'inpatient', 'emergency', 'opd', 'radiology')),
  requesting_department_id uuid, -- ward/unit ID
  requested_by uuid NOT NULL REFERENCES auth.users(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'partial', 'fulfilled', 'cancelled')),
  priority text NOT NULL DEFAULT 'routine' CHECK (priority IN ('routine', 'urgent', 'stat')),
  needed_by_date date,
  notes text,
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  rejected_by uuid REFERENCES auth.users(id),
  rejected_at timestamptz,
  rejection_reason text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  version integer NOT NULL DEFAULT 1
);

-- 2. Stock request lines
CREATE TABLE IF NOT EXISTS public.stock_request_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  request_id uuid NOT NULL REFERENCES public.stock_requests(id),
  item_id uuid NOT NULL REFERENCES public.items(id),
  requested_qty integer NOT NULL CHECK (requested_qty > 0),
  approved_qty integer DEFAULT 0,
  issued_qty integer DEFAULT 0,
  unit text NOT NULL,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. RLS
ALTER TABLE public.stock_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_request_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY stock_requests_hospital ON public.stock_requests
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY stock_request_lines_hospital ON public.stock_request_lines
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 4. Indexes
CREATE INDEX IF NOT EXISTS stock_requests_status_idx ON public.stock_requests (status);
CREATE INDEX IF NOT EXISTS stock_requests_module_idx ON public.stock_requests (requesting_module);
CREATE INDEX IF NOT EXISTS stock_request_lines_request_idx ON public.stock_request_lines (request_id);

-- 5. Trigger for updated_at
CREATE OR REPLACE FUNCTION private.set_stock_requests_updated_at()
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

DROP TRIGGER IF EXISTS stock_requests_updated_at ON public.stock_requests;
CREATE TRIGGER stock_requests_updated_at
BEFORE UPDATE ON public.stock_requests
FOR EACH ROW EXECUTE FUNCTION private.set_stock_requests_updated_at();

-- 6. Stock count sheets
CREATE TABLE IF NOT EXISTS public.stock_count_sheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  count_no text NOT NULL,
  location_id uuid NOT NULL REFERENCES public.stock_locations(id),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_progress', 'completed', 'approved', 'rejected')),
  counted_by uuid REFERENCES auth.users(id),
  counted_at timestamptz,
  verified_by uuid REFERENCES auth.users(id),
  verified_at timestamptz,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  version integer NOT NULL DEFAULT 1
);

-- 7. Stock count lines
CREATE TABLE IF NOT EXISTS public.stock_count_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  count_sheet_id uuid NOT NULL REFERENCES public.stock_count_sheets(id),
  item_id uuid NOT NULL REFERENCES public.items(id),
  batch_id uuid REFERENCES public.item_batches(id),
  system_qty integer NOT NULL DEFAULT 0,
  counted_qty integer NOT NULL DEFAULT 0,
  variance_qty integer GENERATED ALWAYS AS (counted_qty - system_qty) STORED,
  variance_reason text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 8. RLS
ALTER TABLE public.stock_count_sheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_count_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY stock_count_sheets_hospital ON public.stock_count_sheets
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY stock_count_lines_hospital ON public.stock_count_lines
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 9. Indexes
CREATE INDEX IF NOT EXISTS stock_count_sheets_status_idx ON public.stock_count_sheets (status);
CREATE INDEX IF NOT EXISTS stock_count_sheets_location_idx ON public.stock_count_sheets (location_id);
CREATE INDEX IF NOT EXISTS stock_count_lines_sheet_idx ON public.stock_count_lines (count_sheet_id);

-- 10. Triggers for updated_at
CREATE OR REPLACE FUNCTION private.set_stock_count_sheets_updated_at()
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

DROP TRIGGER IF EXISTS stock_count_sheets_updated_at ON public.stock_count_sheets;
CREATE TRIGGER stock_count_sheets_updated_at
BEFORE UPDATE ON public.stock_count_sheets
FOR EACH ROW EXECUTE FUNCTION private.set_stock_count_sheets_updated_at();

-- 11. Function to create stock request from department
CREATE OR REPLACE FUNCTION public.create_stock_request(
  p_hospital_id uuid,
  p_requesting_module text,
  p_requesting_department_id uuid,
  p_requested_by uuid,
  p_needed_by_date date,
  p_priority text,
  p_notes text,
  p_lines jsonb -- array of {item_id, requested_qty, unit, notes}
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_request_id uuid;
  v_request_no text;
  v_line record;
BEGIN
  -- Generate request number
  v_request_no := 'SR-' || to_char(now(), 'YYYYMMDD') || '-' || LPAD(nextval('stock_requests_seq'::regclass)::text, 4, '0');
  
  INSERT INTO public.stock_requests (
    hospital_id, request_no, requesting_module, requesting_department_id,
    requested_by, priority, needed_by_date, notes
  ) VALUES (
    p_hospital_id, v_request_no, p_requesting_module, p_requesting_department_id,
    p_requested_by, p_priority, p_needed_by_date, p_notes
  ) RETURNING id INTO v_request_id;
  
  -- Insert lines
  FOR v_line IN
    SELECT * FROM jsonb_to_recordset(p_lines) AS x(item_id uuid, requested_qty integer, unit text, notes text)
  LOOP
    INSERT INTO public.stock_request_lines (
      hospital_id, request_id, item_id, requested_qty, unit, notes
    ) VALUES (
      p_hospital_id, v_request_id, v_line.item_id, v_line.requested_qty, v_line.unit, v_line.notes
    );
  END LOOP;
  
  RETURN v_request_id;
END;
$$;

-- 12. Function to approve/reject stock request
CREATE OR REPLACE FUNCTION public.process_stock_request(
  p_request_id uuid,
  p_action text, -- 'approve' or 'reject'
  p_user_id uuid,
  p_rejection_reason text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_action = 'approve' THEN
    UPDATE public.stock_requests
    SET status = 'approved', approved_by = p_user_id, approved_at = now()
    WHERE id = p_request_id;
    
    -- Update approved quantities on lines (default to requested)
    UPDATE public.stock_request_lines
    SET approved_qty = requested_qty
    WHERE request_id = p_request_id;
    
  ELSIF p_action = 'reject' THEN
    UPDATE public.stock_requests
    SET status = 'rejected', rejected_by = p_user_id, rejected_at = now(), rejection_reason = p_rejection_reason
    WHERE id = p_request_id;
  END IF;
  
  RETURN TRUE;
END;
$$;

-- 13. Function to issue stock from inventory
CREATE OR REPLACE FUNCTION public.issue_stock_request(
  p_request_id uuid,
  p_issued_by uuid,
  p_issues jsonb -- array of {line_id, issued_qty, batch_id}
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_line record;
  v_all_issued boolean := true;
BEGIN
  FOR v_line IN
    SELECT * FROM jsonb_to_recordset(p_issues) AS x(line_id uuid, issued_qty integer, batch_id uuid)
  LOOP
    UPDATE public.stock_request_lines
    SET issued_qty = issued_qty + v_line.issued_qty
    WHERE id = v_line.line_id;
    
    -- Create stock movement
    INSERT INTO public.stock_movements (
      hospital_id, item_id, batch_id, location_id, movement_type, quantity,
      reference_type, reference_id, notes, created_by
    ) VALUES (
      (SELECT hospital_id FROM public.stock_requests WHERE id = p_request_id),
      (SELECT item_id FROM public.stock_request_lines WHERE id = v_line.line_id),
      v_line.batch_id,
      (SELECT location_id FROM public.stock_locations WHERE hospital_id = (SELECT hospital_id FROM public.stock_requests WHERE id = p_request_id) AND type = 'pharmacy' LIMIT 1),
      'out',
      v_line.issued_qty,
      'stock_request',
      p_request_id,
      'Issued for stock request',
      p_issued_by
    );
    
    IF (SELECT issued_qty FROM public.stock_request_lines WHERE id = v_line.line_id) < (SELECT requested_qty FROM public.stock_request_lines WHERE id = v_line.line_id) THEN
      v_all_issued := false;
    END IF;
  END LOOP;
  
  -- Update request status
  IF v_all_issued THEN
    UPDATE public.stock_requests SET status = 'fulfilled' WHERE id = p_request_id;
  ELSE
    UPDATE public.stock_requests SET status = 'partial' WHERE id = p_request_id;
  END IF;
  
  RETURN TRUE;
END;
$$;