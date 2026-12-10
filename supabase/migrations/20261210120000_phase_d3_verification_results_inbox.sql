-- Phase D.3: Verification Policy & Results Inbox
-- Hospital setting for second verifier, separate permissions, corrected results with version history
-- Doctor results inbox with critical flags, acknowledge button

-- 1. Add verification columns to lab_results (already added: verified, verified_by, verified_at)
-- Ensure they're used with require_lab_second_verifier setting

-- 2. Add version history for corrected results
CREATE TABLE IF NOT EXISTS public.lab_result_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  lab_result_id uuid NOT NULL REFERENCES public.lab_results(id),
  result_value text NOT NULL,
  result_unit text,
  reference_range text,
  is_abnormal boolean,
  auto_flag text,
  entered_by uuid NOT NULL REFERENCES auth.users(id),
  entered_at timestamptz NOT NULL DEFAULT now(),
  verified_by uuid REFERENCES auth.users(id),
  verified_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  change_reason text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. RLS
ALTER TABLE public.lab_result_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY lab_result_versions_hospital ON public.lab_result_versions
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 4. Index
CREATE INDEX IF NOT EXISTS lab_result_versions_result_idx ON public.lab_result_versions (lab_result_id);

-- 5. Trigger to create version on lab_results update (correction)
CREATE OR REPLACE FUNCTION private.create_lab_result_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Only create version if result_value or auto_flag changed
  IF NEW.result_value IS DISTINCT FROM OLD.result_value
     OR NEW.auto_flag IS DISTINCT FROM OLD.auto_flag
     OR NEW.is_abnormal IS DISTINCT FROM OLD.is_abnormal THEN
    
    INSERT INTO public.lab_result_versions (
      hospital_id, lab_result_id, result_value, result_unit,
      reference_range, is_abnormal, auto_flag,
      entered_by, verified_by, verified_at, version, change_reason
    ) VALUES (
      OLD.hospital_id, OLD.id, OLD.result_value, OLD.result_unit,
      OLD.reference_range, OLD.is_abnormal, OLD.auto_flag,
      OLD.entered_by, OLD.verified_by, OLD.verified_at,
      OLD.version, 'Corrected from version ' || OLD.version
    );
    
    NEW.version := OLD.version + 1;
    NEW.entered_by := COALESCE(auth.uid(), NEW.updated_by);
    NEW.entered_at := now();
    NEW.verified := false;
    NEW.verified_by := NULL;
    NEW.verified_at := NULL;
  END IF;
  
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS lab_results_version ON public.lab_results;
CREATE TRIGGER lab_results_version
BEFORE UPDATE ON public.lab_results
FOR EACH ROW EXECUTE FUNCTION private.create_lab_result_version();

-- 6. Doctor results inbox - notifications already handle this via create_notification
-- But add a dedicated view for unread critical results
CREATE OR REPLACE VIEW public.doctor_critical_results_inbox AS
SELECT
  n.id AS notification_id,
  n.title,
  n.message,
  n.created_at AS notification_time,
  n.is_read,
  n.reference_id AS lab_order_item_id,
  n.metadata->>'auto_flag' AS auto_flag,
  loi.lab_test_id,
  lt.name AS test_name,
  lo.patient_id,
  p.full_name AS patient_name,
  p.mrn,
  lo.provider_id
FROM public.notifications n
JOIN public.lab_order_items loi ON loi.id = (n.metadata->>'lab_order_item_id')::uuid
JOIN public.lab_orders lo ON lo.id = loi.lab_order_id
JOIN public.lab_tests lt ON lt.id = loi.lab_test_id
JOIN public.patients p ON p.id = lo.patient_id
WHERE n.hospital_id = (SELECT private.current_hospital_id())
  AND n.type = 'lab_critical'
  AND n.is_read = false
  AND n.deleted_at IS NULL
ORDER BY n.created_at DESC;

-- 7. Function to mark notification as read
CREATE OR REPLACE FUNCTION public.mark_notification_read(
  p_notification_id uuid
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.notifications
  SET is_read = true, read_at = now()
  WHERE id = p_notification_id
    AND user_id = auth.uid()
    AND hospital_id = (SELECT private.current_hospital_id());
  
  RETURN FOUND;
END;
$$;

-- 8. Function to acknowledge critical result (marks read and logs acknowledgment)
CREATE OR REPLACE FUNCTION public.acknowledge_critical_result(
  p_notification_id uuid,
  p_lab_order_item_id uuid
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Mark notification as read
  UPDATE public.notifications
  SET is_read = true, read_at = now()
  WHERE id = p_notification_id
    AND user_id = auth.uid()
    AND hospital_id = (SELECT private.current_hospital_id());
  
  -- Log acknowledgment in lab_results if applicable
  UPDATE public.lab_results
  SET verified = true,
      verified_by = auth.uid(),
      verified_at = now()
  WHERE lab_order_item_id = p_lab_order_item_id
    AND hospital_id = (SELECT private.current_hospital_id())
    AND auto_flag = 'C';
  
  RETURN TRUE;
END;
$$;