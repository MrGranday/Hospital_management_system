-- Phase E.5: Role Task Dashboards & Notifications
-- Replace count cards with role-based task queues
-- In-app notifications for low stock, expiring, critical results, pending approvals

-- 1. Add role-specific task queue views
-- These will be used by the frontend to show task queues instead of count cards

-- Doctor task queue
CREATE OR REPLACE VIEW public.doctor_task_queue AS
SELECT
  'prescription_pending' AS task_type,
  p.id::text AS reference_id,
  p.patient_id,
  pt.full_name AS patient_name,
  pt.mrn,
  p.prescribed_at AS created_at,
  'Sign pending prescriptions' AS title,
  'You have ' || COUNT(*) OVER() || ' prescriptions awaiting signature' AS description,
  'high' AS priority
FROM public.prescriptions p
JOIN public.patients pt ON pt.id = p.patient_id
WHERE p.hospital_id = (SELECT private.current_hospital_id())
  AND p.status = 'draft'
  AND p.provider_id = auth.uid()
  AND p.deleted_at IS NULL
UNION ALL
SELECT
  'lab_result_critical' AS task_type,
  n.id::text AS reference_id,
  n.reference_id::uuid AS patient_id, -- lab_order_item_id
  '' AS patient_name,
  '' AS mrn,
  n.created_at,
  n.title,
  n.message,
  n.priority
FROM public.notifications n
WHERE n.hospital_id = (SELECT private.current_hospital_id())
  AND n.user_id = auth.uid()
  AND n.type = 'lab_critical'
  AND n.is_read = false
  AND n.deleted_at IS NULL
UNION ALL
SELECT
  'imaging_result' AS task_type,
  n.id::text AS reference_id,
  n.reference_id::uuid AS patient_id,
  '' AS patient_name,
  '' AS mrn,
  n.created_at,
  n.title,
  n.message,
  n.priority
FROM public.notifications n
WHERE n.hospital_id = (SELECT private.current_hospital_id())
  AND n.user_id = auth.uid()
  AND n.type = 'imaging_result'
  AND n.is_read = false
  AND n.deleted_at IS NULL
ORDER BY created_at DESC;

-- Nurse task queue
CREATE OR REPLACE VIEW public.nurse_task_queue AS
SELECT
  'med_admin_due' AS task_type,
  nma.id::text AS reference_id,
  nma.admission_id AS patient_id,
  p.full_name AS patient_name,
  p.mrn,
  nma.scheduled_at AS created_at,
  'Medication due: ' || nma.medicine_name || ' ' || nma.dose AS title,
  'Scheduled for ' || to_char(nma.scheduled_at, 'HH24:MI') AS description,
  CASE 
    WHEN nma.scheduled_at < now() THEN 'high'
    WHEN nma.scheduled_at < now() + INTERVAL '1 hour' THEN 'normal'
    ELSE 'low'
  END AS priority
FROM public.nursing_medication_administrations nma
JOIN public.admissions a ON a.id = nma.admission_id
JOIN public.patients p ON p.id = a.patient_id
WHERE nma.hospital_id = (SELECT private.current_hospital_id())
  AND nma.status = 'pending'
  AND nma.scheduled_at <= now() + INTERVAL '4 hours'
UNION ALL
SELECT
  'nursing_task_due' AS task_type,
  nt.id::text AS reference_id,
  nt.admission_id AS patient_id,
  p.full_name AS patient_name,
  p.mrn,
  nt.due_at AS created_at,
  'Task: ' || nt.title AS title,
  nt.task_type AS description,
  CASE 
    WHEN nt.due_at < now() THEN 'high'
    ELSE 'normal'
  END AS priority
FROM public.nursing_tasks nt
JOIN public.admissions a ON a.id = nt.admission_id
JOIN public.patients p ON p.id = a.patient_id
WHERE nt.hospital_id = (SELECT private.current_hospital_id())
  AND nt.status = 'pending'
  AND nt.due_at <= now() + INTERVAL '2 hours'
UNION ALL
SELECT
  'vitals_due' AS task_type,
  'vitals:' || a.id::text AS reference_id,
  a.patient_id,
  p.full_name AS patient_name,
  p.mrn,
  (now() + INTERVAL '4 hours') AS created_at,
  'Vitals check due' AS title,
  'Next vitals check in 4 hours for ' || p.full_name AS description,
  'normal' AS priority
FROM public.admissions a
JOIN public.patients p ON p.id = a.patient_id
WHERE a.hospital_id = (SELECT private.current_hospital_id())
  AND a.status = 'admitted'
  AND NOT EXISTS (
    SELECT 1 FROM public.inpatient_vital_signs ivs
    WHERE ivs.admission_id = a.id
      AND ivs.recorded_at > now() - INTERVAL '4 hours'
  )
ORDER BY priority DESC, created_at;

-- Pharmacist task queue
CREATE OR REPLACE VIEW public.pharmacist_task_queue AS
SELECT
  'prescription_dispense' AS task_type,
  pi.id::text AS reference_id,
  p.patient_id,
  pt.full_name AS patient_name,
  pt.mrn,
  p.prescribed_at AS created_at,
  'Dispense: ' || pi.medication_name AS title,
  'Qty: ' || (pi.quantity - pi.dispensed_quantity) || ' remaining' AS description,
  'high' AS priority
FROM public.prescription_items pi
JOIN public.prescriptions p ON p.id = pi.prescription_id
JOIN public.patients pt ON pt.id = p.patient_id
WHERE p.hospital_id = (SELECT private.current_hospital_id())
  AND p.status IN ('signed', 'partially_dispensed')
  AND (pi.quantity - pi.dispensed_quantity) > 0
UNION ALL
SELECT
  'low_stock_alert' AS task_type,
  'low_stock:' || i.id::text AS reference_id,
  NULL::uuid AS patient_id,
  '' AS patient_name,
  '' AS mrn,
  n.created_at,
  n.title,
  n.message,
  n.priority
FROM public.notifications n
JOIN public.items i ON i.id = (n.metadata->>'item_id')::uuid
WHERE n.hospital_id = (SELECT private.current_hospital_id())
  AND n.type = 'low_stock'
  AND n.is_read = false
  AND n.deleted_at IS NULL
UNION ALL
SELECT
  'expiring_soon' AS task_type,
  'expiring:' || i.id::text AS reference_id,
  NULL::uuid AS patient_id,
  '' AS patient_name,
  '' AS mrn,
  n.created_at,
  n.title,
  n.message,
  n.priority
FROM public.notifications n
JOIN public.items i ON i.id = (n.metadata->>'item_id')::uuid
WHERE n.hospital_id = (SELECT private.current_hospital_id())
  AND n.type = 'expiring_soon'
  AND n.is_read = false
  AND n.deleted_at IS NULL
ORDER BY priority DESC, created_at;

-- Cashier task queue
CREATE OR REPLACE VIEW public.cashier_task_queue AS
SELECT
  'unpaid_invoice' AS task_type,
  i.id::text AS reference_id,
  i.patient_id,
  pt.full_name AS patient_name,
  pt.mrn,
  i.issued_at AS created_at,
  'Collect: ' || pt.full_name || ' - ' || (i.total_minor / 100.0) || ' ' || i.currency AS title,
  EXTRACT(day FROM now() - i.issued_at)::integer || ' days since issued' AS description,
  CASE WHEN EXTRACT(day FROM now() - i.issued_at) > 30 THEN 'high' ELSE 'normal' END AS priority
FROM public.invoices i
JOIN public.patients pt ON pt.id = i.patient_id
WHERE i.hospital_id = (SELECT private.current_hospital_id())
  AND i.deleted_at IS NULL
  AND i.status IN ('issued', 'partially_paid')
  AND (i.total_minor - COALESCE((
    SELECT SUM(p.amount_minor) FROM public.payments p WHERE p.invoice_id = i.id AND p.deleted_at IS NULL
  ), 0)) > 0
ORDER BY i.issued_at;

-- Admin task queue (pending approvals)
CREATE OR REPLACE VIEW public.admin_task_queue AS
SELECT
  'stock_request_approval' AS task_type,
  sr.id::text AS reference_id,
  NULL::uuid AS patient_id,
  '' AS patient_name,
  '' AS mrn,
  sr.created_at,
  'Stock Request: ' || sr.request_no AS title,
  sr.requesting_module || ' needs ' || (
    SELECT COUNT(*) FROM public.stock_request_lines srl WHERE srl.request_id = sr.id
  ) || ' items' AS description,
  CASE sr.priority WHEN 'stat' THEN 'high' WHEN 'urgent' THEN 'high' ELSE 'normal' END AS priority
FROM public.stock_requests sr
WHERE sr.hospital_id = (SELECT private.current_hospital_id())
  AND sr.status = 'pending'
UNION ALL
SELECT
  'purchase_order_approval' AS task_type,
  po.id::text AS reference_id,
  NULL::uuid AS patient_id,
  '' AS patient_name,
  '' AS mrn,
  po.created_at,
  'PO: ' || po.po_no AS title,
  'Supplier: ' || s.name || ' - ' || (po.total_minor / 100.0) || ' ' || po.currency AS description,
  'normal' AS priority
FROM public.purchase_orders po
JOIN public.suppliers s ON s.id = po.supplier_id
WHERE po.hospital_id = (SELECT private.current_hospital_id())
  AND po.status = 'pending_approval'
UNION ALL
SELECT
  'expense_approval' AS task_type,
  e.id::text AS reference_id,
  NULL::uuid AS patient_id,
  '' AS patient_name,
  '' AS mrn,
  e.created_at,
  'Expense: ' || e.description AS title,
  'Amount: ' || (e.amount_minor / 100.0) || ' ' || e.currency || ' - ' || e.category AS description,
  'normal' AS priority
FROM public.expenses e
WHERE e.hospital_id = (SELECT private.current_hospital_id())
  AND e.status = 'pending_approval'
ORDER BY priority DESC, created_at;

-- 2. Notification triggers for low stock, expiring soon
CREATE OR REPLACE FUNCTION private.check_low_stock_alerts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.current_qty <= (SELECT reorder_level FROM public.items WHERE id = NEW.item_id) THEN
    PERFORM public.create_notification(
      NEW.hospital_id,
      (SELECT user_id FROM public.profiles WHERE role_id = (SELECT id FROM public.roles WHERE key = 'pharmacist') AND hospital_id = NEW.hospital_id LIMIT 1),
      'low_stock',
      'Low Stock Alert: ' || (SELECT name FROM public.items WHERE id = NEW.item_id),
      'Item ' || (SELECT name FROM public.items WHERE id = NEW.item_id) || ' has ' || NEW.current_qty || ' units remaining (reorder level: ' || (SELECT reorder_level FROM public.items WHERE id = NEW.item_id) || ')',
      NEW.item_id,
      'item',
      'high',
      jsonb_build_object('item_id', NEW.item_id, 'current_qty', NEW.current_qty)
    );
  END IF;
  RETURN NEW;
END;
$$;

-- 3. Function to check expiring soon (run daily)
CREATE OR REPLACE FUNCTION public.check_expiring_items()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
  v_batch record;
BEGIN
  FOR v_batch IN
    SELECT ib.*, i.name
    FROM public.item_batches ib
    JOIN public.items i ON i.id = ib.item_id
    WHERE ib.hospital_id = (SELECT private.current_hospital_id())
      AND ib.expiry_date <= CURRENT_DATE + INTERVAL '30 days'
      AND ib.expiry_date >= CURRENT_DATE
      AND ib.current_qty > 0
      AND ib.deleted_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.type = 'expiring_soon'
          AND n.reference_id = ib.id
          AND n.is_read = false
          AND n.deleted_at IS NULL
      )
  LOOP
    PERFORM public.create_notification(
      v_batch.hospital_id,
      (SELECT user_id FROM public.profiles WHERE role_id = (SELECT id FROM public.roles WHERE key = 'pharmacist') AND hospital_id = v_batch.hospital_id LIMIT 1),
      'expiring_soon',
      'Expiring Soon: ' || v_batch.name,
      'Batch ' || v_batch.batch_no || ' of ' || v_batch.name || ' expires on ' || v_batch.expiry_date || ' (' || v_batch.current_qty || ' units)',
      v_batch.id,
      'item_batch',
      'normal',
      jsonb_build_object('batch_id', v_batch.id, 'expiry_date', v_batch.expiry_date, 'qty', v_batch.current_qty)
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

-- 4. Function to get task queue for current user based on role
CREATE OR REPLACE FUNCTION public.get_my_task_queue()
RETURNS TABLE (
  task_type text,
  reference_id uuid,
  patient_id uuid,
  patient_name text,
  mrn text,
  created_at timestamptz,
  title text,
  description text,
  priority text
) LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT r.key INTO v_role
  FROM public.profiles p
  JOIN public.roles r ON r.id = p.role_id
  WHERE p.user_id = auth.uid();
  
  IF v_role IN ('doctor', 'specialist') THEN
    RETURN QUERY SELECT * FROM public.doctor_task_queue;
  ELSIF v_role IN ('nurse', 'charge_nurse') THEN
    RETURN QUERY SELECT * FROM public.nurse_task_queue;
  ELSIF v_role IN ('pharmacist', 'pharmacy_tech') THEN
    RETURN QUERY SELECT * FROM public.pharmacist_task_queue;
  ELSIF v_role IN ('cashier', 'billing_clerk') THEN
    RETURN QUERY SELECT * FROM public.cashier_task_queue;
  ELSIF v_role IN ('admin', 'hospital_admin', 'medical_director') THEN
    RETURN QUERY SELECT * FROM public.admin_task_queue;
  ELSE
    RETURN QUERY SELECT * FROM (SELECT NULL::text AS task_type, NULL::uuid AS reference_id, NULL::uuid AS patient_id, NULL::text AS patient_name, NULL::text AS mrn, NULL::timestamptz AS created_at, NULL::text AS title, NULL::text AS description, NULL::text AS priority WHERE FALSE) AS empty;
  END IF;
END;
$$;