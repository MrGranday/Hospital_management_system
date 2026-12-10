-- Phase E.3: Nursing - MAR, Tasks, Vitals, Intake/Output, Shift Handover
-- MAR from dispensed meds, task completion, vitals chart, I/O, shift handover

-- 1. Vitals table for inpatients
CREATE TABLE IF NOT EXISTS public.inpatient_vital_signs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  admission_id uuid NOT NULL REFERENCES public.admissions(id),
  patient_id uuid NOT NULL REFERENCES public.patients(id),
  -- Vital signs
  temperature_c numeric,
  heart_rate integer,
  respiratory_rate integer,
  blood_pressure_systolic integer,
  blood_pressure_diastolic integer,
  oxygen_saturation integer,
  pain_score integer, -- 0-10
  gcs_score integer, -- Glasgow Coma Scale 3-15
  weight_kg numeric,
  height_cm numeric,
  bmi numeric,
  -- Metadata
  recorded_by uuid NOT NULL REFERENCES auth.users(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Intake/Output table
CREATE TABLE IF NOT EXISTS public.inpatient_intake_output (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  admission_id uuid NOT NULL REFERENCES public.admissions(id),
  patient_id uuid NOT NULL REFERENCES public.patients(id),
  -- Type
  io_type text NOT NULL CHECK (io_type IN ('intake', 'output')),
  -- Route
  route text NOT NULL CHECK (route IN ('oral', 'iv', 'ng_tube', 'foley', 'drain', 'wound', 'other')),
  -- Volume
  volume_ml numeric NOT NULL,
  -- Substance/Description
  substance text,
  -- Time
  io_time timestamptz NOT NULL DEFAULT now(),
  -- Metadata
  recorded_by uuid NOT NULL REFERENCES auth.users(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. RLS
ALTER TABLE public.inpatient_vital_signs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inpatient_intake_output ENABLE ROW LEVEL SECURITY;

CREATE POLICY inpatient_vital_signs_hospital ON public.inpatient_vital_signs
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

CREATE POLICY inpatient_intake_output_hospital ON public.inpatient_intake_output
  FOR ALL TO authenticated
  USING (hospital_id = (SELECT private.current_hospital_id()))
  WITH CHECK (hospital_id = (SELECT private.current_hospital_id()));

-- 4. Indexes
CREATE INDEX IF NOT EXISTS inpatient_vital_signs_admission_idx ON public.inpatient_vital_signs (admission_id);
CREATE INDEX IF NOT EXISTS inpatient_vital_signs_recorded_at_idx ON public.inpatient_vital_signs (recorded_at);
CREATE INDEX IF NOT EXISTS inpatient_intake_output_admission_idx ON public.inpatient_intake_output (admission_id);
CREATE INDEX IF NOT EXISTS inpatient_intake_output_io_time_idx ON public.inpatient_intake_output (io_time);

-- 5. Triggers for updated_at
CREATE OR REPLACE FUNCTION private.set_inpatient_vital_signs_updated_at()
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

DROP TRIGGER IF EXISTS inpatient_vital_signs_updated_at ON public.inpatient_vital_signs;
CREATE TRIGGER inpatient_vital_signs_updated_at
BEFORE UPDATE ON public.inpatient_vital_signs
FOR EACH ROW EXECUTE FUNCTION private.set_inpatient_vital_signs_updated_at();

CREATE OR REPLACE FUNCTION private.set_inpatient_intake_output_updated_at()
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

DROP TRIGGER IF EXISTS inpatient_intake_output_updated_at ON public.inpatient_intake_output;
CREATE TRIGGER inpatient_intake_output_updated_at
BEFORE UPDATE ON public.inpatient_intake_output
FOR EACH ROW EXECUTE FUNCTION private.set_inpatient_intake_output_updated_at();

-- 6. Enhance nursing_medication_administrations (MAR) - add prescription_item_id, medication_id
ALTER TABLE public.nursing_medication_administrations
  ADD COLUMN IF NOT EXISTS prescription_item_id uuid REFERENCES public.prescription_items(id),
  ADD COLUMN IF NOT EXISTS medicine_id uuid REFERENCES public.items(id),
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS administered_at timestamptz,
  ADD COLUMN IF NOT EXISTS was_late boolean NOT NULL DEFAULT false;

-- 7. Add overdue alert to nursing_tasks
ALTER TABLE public.nursing_tasks
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'routine' CHECK (priority IN ('routine', 'urgent', 'stat')),
  ADD COLUMN IF NOT EXISTS overdue_alerted boolean NOT NULL DEFAULT false;

-- 8. Function to create MAR entries from dispensed prescriptions for admitted patients
CREATE OR REPLACE FUNCTION public.create_mar_from_dispensed_prescription(
  p_prescription_id uuid
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
  v_item record;
  v_admission_id uuid;
  v_schedule timestamptz[];
  v_freq_interval interval;
  v_start_date date;
  v_end_date date;
  v_dose_time text;
BEGIN
  -- Get admission for patient
  SELECT a.id INTO v_admission_id
  FROM public.admissions a
  JOIN public.prescriptions p ON p.patient_id = a.patient_id
  WHERE p.id = p_prescription_id
    AND a.status = 'admitted'
  LIMIT 1;
  
  IF v_admission_id IS NULL THEN
    RETURN 0;
  END IF;
  
  -- Loop through prescription items
  FOR v_item IN
    SELECT pi.*, i.medicine_id
    FROM public.prescription_items pi
    LEFT JOIN public.items i ON i.id = pi.item_id
    WHERE pi.prescription_id = p_prescription_id
      AND (pi.quantity - pi.dispensed_quantity) > 0
  LOOP
    -- Parse frequency to create schedule
    v_schedule := ARRAY[]::timestamptz[];
    v_start_date := COALESCE(v_item.start_date, CURRENT_DATE);
    v_end_date := COALESCE(v_item.end_date, v_start_date + (COALESCE(v_item.duration::integer, 7) * INTERVAL '1 day'))::date;
    
    -- Simple frequency parsing (BID, TID, QID, QD, Q6H, Q8H, Q12H)
    IF v_item.frequency_code ILIKE 'QD' THEN
      v_freq_interval := INTERVAL '24 hours';
    ELSIF v_item.frequency_code ILIKE 'BID' THEN
      v_freq_interval := INTERVAL '12 hours';
    ELSIF v_item.frequency_code ILIKE 'TID' THEN
      v_freq_interval := INTERVAL '8 hours';
    ELSIF v_item.frequency_code ILIKE 'QID' THEN
      v_freq_interval := INTERVAL '6 hours';
    ELSIF v_item.frequency_code ILIKE 'Q6H' THEN
      v_freq_interval := INTERVAL '6 hours';
    ELSIF v_item.frequency_code ILIKE 'Q8H' THEN
      v_freq_interval := INTERVAL '8 hours';
    ELSIF v_item.frequency_code ILIKE 'Q12H' THEN
      v_freq_interval := INTERVAL '12 hours';
    ELSE
      v_freq_interval := INTERVAL '24 hours';
    END IF;
    
    -- Generate scheduled times
    FOR i IN 0..(v_end_date - v_start_date) LOOP
      FOR j IN 1..(24 / EXTRACT(hour FROM v_freq_interval)) LOOP
        INSERT INTO public.nursing_medication_administrations (
          hospital_id, admission_id, patient_id,
          medicine_name, dose, route, scheduled_at,
          status, prescription_item_id, medicine_id
        ) VALUES (
          (SELECT hospital_id FROM public.admissions WHERE id = v_admission_id),
          v_admission_id,
          (SELECT patient_id FROM public.admissions WHERE id = v_admission_id),
          v_item.medication_name,
          v_item.dose_amount || ' ' || COALESCE(v_item.dose_unit, 'mg'),
          COALESCE(v_item.route, 'oral'),
          v_start_date + (i * INTERVAL '1 day') + (j * v_freq_interval) - v_freq_interval,
          'pending',
          v_item.id,
          v_item.medicine_id
        );
        v_count := v_count + 1;
      END LOOP;
    END LOOP;
  END LOOP;
  
  RETURN v_count;
END;
$$;

-- 9. Function to complete nursing task with overdue alert
CREATE OR REPLACE FUNCTION public.complete_nursing_task(
  p_task_id uuid,
  p_completed_by uuid,
  p_notes text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_was_overdue boolean;
BEGIN
  UPDATE public.nursing_tasks
  SET status = 'completed',
      completed_by = p_completed_by,
      completed_at = now(),
      notes = COALESCE(p_notes, notes)
  WHERE id = p_task_id
    AND status != 'completed'
  RETURNING (due_at < now()) INTO v_was_overdue;
  
  IF v_was_overdue THEN
    -- Log overdue completion
    INSERT INTO public.audit_log (hospital_id, action, category, module, target_record_id, target_record_type, details)
    VALUES (
      (SELECT hospital_id FROM public.nursing_tasks WHERE id = p_task_id),
      'Task completed (was overdue)', 'nursing', 'inpatient', p_task_id, 'NursingTask',
      'Overdue task completed by ' || p_completed_by
    );
  END IF;
  
  RETURN TRUE;
END;
$$;

-- 10. Function to alert overdue tasks (run periodically)
CREATE OR REPLACE FUNCTION public.alert_overdue_nursing_tasks()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
  v_task record;
BEGIN
  FOR v_task IN
    SELECT * FROM public.nursing_tasks
    WHERE status = 'pending'
      AND due_at < now()
      AND overdue_alerted = false
      AND hospital_id = (SELECT private.current_hospital_id())
  LOOP
    UPDATE public.nursing_tasks
    SET overdue_alerted = true
    WHERE id = v_task.id;
    
    -- Create notification for assigned nurse or ward
    PERFORM public.create_notification(
      v_task.hospital_id,
      v_task.created_by, -- fallback to creator
      'task_overdue',
      'Overdue Nursing Task: ' || v_task.title,
      'Task "' || v_task.title || '" for admission ' || v_task.admission_id || ' is overdue',
      v_task.id,
      'nursing_task',
      'high'
    );
    
    v_count := v_count + 1;
  END LOOP;
  
  RETURN v_count;
END;
$$;