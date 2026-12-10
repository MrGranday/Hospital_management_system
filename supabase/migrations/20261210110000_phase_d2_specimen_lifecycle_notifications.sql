-- Phase D.2: Specimen Lifecycle & Rejection, Verification Policy, Notifications
-- Add specimen lifecycle, lab verification policy, in-app notifications

-- 1. Add specimen lifecycle statuses (already has: collected, received, rejected, recollection)
-- Check current status constraint
-- ALTER TABLE public.specimens DROP CONSTRAINT IF EXISTS specimens_status_check;
-- ALTER TABLE public.specimens ADD CONSTRAINT specimens_status_check
--   CHECK (status = ANY (ARRAY['collected'::text, 'received'::text, 'in_progress'::text, 'resulted'::text, 'verified'::text, 'published'::text, 'rejected'::text, 'recollection_requested'::text]));

-- 2. Add second verifier requirement to hospital_settings (already exists: require_lab_second_verifier)
-- Ensure it's being used in lab_results verification

-- 3. Notifications table for in-app alerts
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  user_id uuid NOT NULL REFERENCES auth.users(id), -- recipient
  type text NOT NULL CHECK (type IN ('lab_critical', 'lab_result', 'imaging_result', 'low_stock', 'expiring_soon', 'pending_approval', 'task_assigned', 'system')),
  title text NOT NULL,
  message text,
  reference_id uuid, -- e.g., lab_order_id, prescription_id
  reference_type text, -- 'lab_order', 'prescription', 'item', etc.
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'critical')),
  metadata jsonb,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Outbox events for reliable event publishing
CREATE TABLE IF NOT EXISTS public.outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  event_type text NOT NULL, -- e.g., 'lab.result.critical', 'notification.created'
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_attempt_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. RLS for notifications
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outbox_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY notifications_user ON public.notifications
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (user_id = auth.uid() AND hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY outbox_events_hospital ON public.outbox_events
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 6. Indexes
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON public.notifications (user_id, is_read) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS outbox_events_status_idx ON public.outbox_events (status, created_at) WHERE status = 'pending';

-- 7. Triggers for updated_at
CREATE OR REPLACE FUNCTION private.set_notifications_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notifications_updated_at ON public.notifications;
CREATE TRIGGER notifications_updated_at
BEFORE UPDATE ON public.notifications
FOR EACH ROW EXECUTE FUNCTION private.set_notifications_updated_at();

CREATE OR REPLACE FUNCTION private.set_outbox_events_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS outbox_events_updated_at ON public.outbox_events;
CREATE TRIGGER outbox_events_updated_at
BEFORE UPDATE ON public.outbox_events
FOR EACH ROW EXECUTE FUNCTION private.set_outbox_events_updated_at();

-- 8. Function to create notification with outbox event
CREATE OR REPLACE FUNCTION public.create_notification(
  p_hospital_id uuid,
  p_user_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_reference_id uuid,
  p_reference_type text,
  p_priority text DEFAULT 'normal',
  p_metadata jsonb DEFAULT '{}'
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_notification_id uuid;
BEGIN
  INSERT INTO public.notifications (
    hospital_id, user_id, type, title, message,
    reference_id, reference_type, priority, metadata
  ) VALUES (
    p_hospital_id, p_user_id, p_type, p_title, p_message,
    p_reference_id, p_reference_type, p_priority, p_metadata
  ) RETURNING id INTO v_notification_id;
  
  -- Also create outbox event for potential external processing
  INSERT INTO public.outbox_events (hospital_id, event_type, payload)
  VALUES (
    p_hospital_id,
    'notification.created',
    jsonb_build_object(
      'notification_id', v_notification_id,
      'user_id', p_user_id,
      'type', p_type,
      'title', p_title
    )
  );
  
  RETURN v_notification_id;
END;
$$;

-- 9. Trigger to notify doctor on critical lab result
CREATE OR REPLACE FUNCTION private.notify_critical_lab_result()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_provider_id uuid;
  v_patient_name text;
  v_test_name text;
BEGIN
  -- Only trigger on critical results
  IF NEW.auto_flag <> 'C' THEN
    RETURN NEW;
  END IF;
  
  -- Get ordering provider and patient info
  SELECT lo.provider_id, p.full_name, lt.name
  INTO v_provider_id, v_patient_name, v_test_name
  FROM public.lab_order_items loi
  JOIN public.lab_orders lo ON lo.id = loi.lab_order_id
  JOIN public.lab_tests lt ON lt.id = loi.lab_test_id
  JOIN public.patients p ON p.id = lo.patient_id
  WHERE loi.id = NEW.lab_order_item_id;
  
  IF v_provider_id IS NOT NULL THEN
    PERFORM public.create_notification(
      NEW.hospital_id,
      v_provider_id,
      'lab_critical',
      'Critical Lab Result: ' || v_test_name,
      'Patient ' || v_patient_name || ' has a critical result for ' || v_test_name || ': ' || NEW.result_value || ' ' || COALESCE(NEW.result_unit, ''),
      NEW.lab_order_item_id,
      'lab_order_item',
      'critical',
      jsonb_build_object('lab_order_item_id', NEW.lab_order_item_id, 'auto_flag', NEW.auto_flag)
    );
  END IF;
  
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_critical_lab_result ON public.lab_results;
CREATE TRIGGER notify_critical_lab_result
AFTER INSERT ON public.lab_results
FOR EACH ROW EXECUTE FUNCTION private.notify_critical_lab_result();

-- 10. Trigger to notify on imaging report finalized
-- (Will be added in D.4 when imaging_exams exists)