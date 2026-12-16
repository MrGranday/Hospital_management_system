
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admissions": {
                  Row: {
                    "admitted_at": string,"admitting_provider_id": string,"bed_id": string,"condition": string,"created_at": string,"created_by": string | null,"diagnosis": string,"discharged_at": string | null,"expected_stay_days": number | null,"hospital_id": string,"id": string,"notes": string | null,"patient_id": string,"status": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "admitted_at"?: string,"admitting_provider_id": string,"bed_id": string,"condition"?: string,"created_at"?: string,"created_by"?: string | null,"diagnosis": string,"discharged_at"?: string | null,"expected_stay_days"?: number | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"patient_id": string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "admitted_at"?: string,"admitting_provider_id"?: string,"bed_id"?: string,"condition"?: string,"created_at"?: string,"created_by"?: string | null,"diagnosis"?: string,"discharged_at"?: string | null,"expected_stay_days"?: number | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"patient_id"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "admissions_admitting_provider_id_fkey"
      columns: ["admitting_provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "admissions_bed_id_fkey"
      columns: ["bed_id"]
isOneToOne: false
      referencedRelation: "beds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admissions_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admissions_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"allergies": {
                  Row: {
                    "allergen": string,"created_at": string,"deleted_at": string | null,"hospital_id": string,"id": string,"is_active": boolean,"patient_id": string,"reaction": string | null,"recorded_at": string,"recorded_by": string,"severity": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "allergen": string,"created_at"?: string,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"patient_id": string,"reaction"?: string | null,"recorded_at"?: string,"recorded_by": string,"severity"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "allergen"?: string,"created_at"?: string,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"patient_id"?: string,"reaction"?: string | null,"recorded_at"?: string,"recorded_by"?: string,"severity"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "allergies_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "allergies_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "allergies_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"ends_at": string,"hospital_id": string,"id": string,"no_show_at": string | null,"notes": string | null,"patient_id": string,"provider_id": string,"reason": string,"starts_at": string,"status": string,"type": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"ends_at": string,"hospital_id": string,"id"?: string,"no_show_at"?: string | null,"notes"?: string | null,"patient_id": string,"provider_id": string,"reason": string,"starts_at": string,"status": string,"type": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"ends_at"?: string,"hospital_id"?: string,"id"?: string,"no_show_at"?: string | null,"notes"?: string | null,"patient_id"?: string,"provider_id"?: string,"reason"?: string,"starts_at"?: string,"status"?: string,"type"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"attendance": {
                  Row: {
                    "attendance_date": string,"clock_in": string | null,"clock_out": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"notes": string | null,"shift_id": string | null,"staff_id": string,"status": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "attendance_date": string,"clock_in"?: string | null,"clock_out"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"shift_id"?: string | null,"staff_id": string,"status": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "attendance_date"?: string,"clock_in"?: string | null,"clock_out"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"shift_id"?: string | null,"staff_id"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"beds": {
                  Row: {
                    "bed_number": string,"created_at": string,"created_by": string | null,"currency": string,"daily_price_minor": number,"hospital_id": string,"id": string,"status": string,"updated_at": string,"updated_by": string | null,"version": number,"ward_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bed_number": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"daily_price_minor"?: number,"hospital_id": string,"id"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"ward_id": string
                  }
                  Update: {
                    "bed_number"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"daily_price_minor"?: number,"hospital_id"?: string,"id"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"ward_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "beds_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "beds_ward_id_fkey"
      columns: ["ward_id"]
isOneToOne: false
      referencedRelation: "wards"
      referencedColumns: ["id"]
    }
                  ]
                },"charges": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"department": string | null,"description": string,"hospital_id": string,"id": string,"invoice_line_id": string | null,"patient_id": string | null,"quantity": number,"service_id": string | null,"source_module": string,"source_ref": string,"status": string,"unit_price_minor": number,"updated_at": string,"updated_by": string | null,"version": number,"visit_id": string | null,"walk_in_customer_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"department"?: string | null,"description": string,"hospital_id": string,"id"?: string,"invoice_line_id"?: string | null,"patient_id"?: string | null,"quantity"?: number,"service_id"?: string | null,"source_module": string,"source_ref": string,"status"?: string,"unit_price_minor": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null,"walk_in_customer_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"department"?: string | null,"description"?: string,"hospital_id"?: string,"id"?: string,"invoice_line_id"?: string | null,"patient_id"?: string | null,"quantity"?: number,"service_id"?: string | null,"source_module"?: string,"source_ref"?: string,"status"?: string,"unit_price_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null,"walk_in_customer_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "charges_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "charges_invoice_line_id_fkey"
      columns: ["invoice_line_id"]
isOneToOne: false
      referencedRelation: "invoice_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "charges_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "charges_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "charges_walk_in_customer_id_fkey"
      columns: ["walk_in_customer_id"]
isOneToOne: false
      referencedRelation: "walk_in_customers"
      referencedColumns: ["id"]
    }
                  ]
                },"clinical_notes": {
                  Row: {
                    "content": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"is_confidential": boolean,"note_type": string,"provider_id": string,"title": string,"updated_at": string,"updated_by": string | null,"version": number,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"is_confidential"?: boolean,"note_type": string,"provider_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id": string
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"is_confidential"?: boolean,"note_type"?: string,"provider_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinical_notes_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_notes_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "clinical_notes_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"clinical_documents": {
                  Row: {
                    "clinical_summary": string | null,"created_at": string,"created_by": string | null,"diagnosis": string | null,"document_number": string,"document_type": string,"fit_status": string | null,"hospital_id": string,"id": string,"issue_date": string,"issued_at": string,"notes": string | null,"patient_id": string,"print_count": number,"printed_at": string | null,"provider_id": string,"provider_license": string | null,"recommendations": string | null,"referral_urgency": string | null,"referred_specialty": string | null,"referred_to": string | null,"rest_days": number | null,"status": string,"updated_at": string,"updated_by": string | null,"valid_from": string | null,"valid_until": string | null,"version": number,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clinical_summary"?: string | null,"created_at"?: string,"created_by"?: string | null,"diagnosis"?: string | null,"document_number": string,"document_type": string,"fit_status"?: string | null,"hospital_id": string,"id"?: string,"issue_date"?: string,"issued_at"?: string,"notes"?: string | null,"patient_id": string,"print_count"?: number,"printed_at"?: string | null,"provider_id": string,"provider_license"?: string | null,"recommendations"?: string | null,"referral_urgency"?: string | null,"referred_specialty"?: string | null,"referred_to"?: string | null,"rest_days"?: number | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"valid_from"?: string | null,"valid_until"?: string | null,"version"?: number,"visit_id"?: string | null
                  }
                  Update: {
                    "clinical_summary"?: string | null,"created_at"?: string,"created_by"?: string | null,"diagnosis"?: string | null,"document_number"?: string,"document_type"?: string,"fit_status"?: string | null,"hospital_id"?: string,"id"?: string,"issue_date"?: string,"issued_at"?: string,"notes"?: string | null,"patient_id"?: string,"print_count"?: number,"printed_at"?: string | null,"provider_id"?: string,"provider_license"?: string | null,"recommendations"?: string | null,"referral_urgency"?: string | null,"referred_specialty"?: string | null,"referred_to"?: string | null,"rest_days"?: number | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"valid_from"?: string | null,"valid_until"?: string | null,"version"?: number,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinical_documents_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_documents_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_documents_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "clinical_documents_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_notes": {
                  Row: {
                    "amount_minor": number,"approved_at": string | null,"approved_by": string | null,"created_at": string,"created_by": string | null,"credit_note_no": string | null,"currency": string,"hospital_id": string,"id": string,"invoice_id": string,"reason": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_note_no"?: string | null,"currency"?: string,"hospital_id": string,"id"?: string,"invoice_id": string,"reason": string,"status"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_note_no"?: string | null,"currency"?: string,"hospital_id"?: string,"id"?: string,"invoice_id"?: string,"reason"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_notes_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_summaries": {
                  Row: {
                    "computed_at": string,"hospital_id": string,"metric_key": string,"module_key": string,"period": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "computed_at"?: string,"hospital_id": string,"metric_key": string,"module_key": string,"period": string,"value"?: NonNullable<Json>
                  }
                  Update: {
                    "computed_at"?: string,"hospital_id"?: string,"metric_key"?: string,"module_key"?: string,"period"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_summaries_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"hospital_id": string,"id": string,"is_active": boolean,"name": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"diagnoses": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string,"diagnosed_at": string,"hospital_id": string,"icd_code": string,"id": string,"is_chronic": boolean,"is_primary": boolean,"patient_id": string,"provider_id": string,"updated_at": string,"updated_by": string | null,"version": number,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description": string,"diagnosed_at"?: string,"hospital_id": string,"icd_code": string,"id"?: string,"is_chronic"?: boolean,"is_primary"?: boolean,"patient_id": string,"provider_id": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string,"diagnosed_at"?: string,"hospital_id"?: string,"icd_code"?: string,"id"?: string,"is_chronic"?: boolean,"is_primary"?: boolean,"patient_id"?: string,"provider_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "diagnoses_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "diagnoses_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "diagnoses_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "diagnoses_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"dispensations": {
                  Row: {
                    "batch_id": string | null,"charge_id": string | null,"created_at": string,"created_by": string | null,"currency": string | null,"deleted_at": string | null,"dispensed_at": string,"dispensed_by": string,"hospital_id": string,"id": string,"is_substitution": boolean,"item_id": string | null,"notes": string | null,"prescription_id": string,"prescription_item_id": string,"quantity": number | null,"release_reason": string | null,"released_unpaid": boolean,"stock_movement_id": string,"substitution_reason": string | null,"unit_price_minor": number | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"charge_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string | null,"deleted_at"?: string | null,"dispensed_at"?: string,"dispensed_by": string,"hospital_id": string,"id"?: string,"is_substitution"?: boolean,"item_id"?: string | null,"notes"?: string | null,"prescription_id": string,"prescription_item_id": string,"quantity"?: number | null,"release_reason"?: string | null,"released_unpaid"?: boolean,"stock_movement_id": string,"substitution_reason"?: string | null,"unit_price_minor"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "batch_id"?: string | null,"charge_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string | null,"deleted_at"?: string | null,"dispensed_at"?: string,"dispensed_by"?: string,"hospital_id"?: string,"id"?: string,"is_substitution"?: boolean,"item_id"?: string | null,"notes"?: string | null,"prescription_id"?: string,"prescription_item_id"?: string,"quantity"?: number | null,"release_reason"?: string | null,"released_unpaid"?: boolean,"stock_movement_id"?: string,"substitution_reason"?: string | null,"unit_price_minor"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "dispensations_dispensed_by_fkey"
      columns: ["dispensed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "dispensations_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensations_prescription_id_fkey"
      columns: ["prescription_id"]
isOneToOne: false
      referencedRelation: "prescriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensations_prescription_item_id_fkey"
      columns: ["prescription_item_id"]
isOneToOne: false
      referencedRelation: "prescription_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensations_stock_movement_id_fkey"
      columns: ["stock_movement_id"]
isOneToOne: false
      referencedRelation: "stock_movements"
      referencedColumns: ["id"]
    }
                  ]
                },"emergency_cases": {
                  Row: {
                    "arrival_mode": string,"arrived_at": string,"assessed_at": string | null,"blood_pressure_diastolic": number | null,"blood_pressure_systolic": number | null,"chief_complaint": string,"created_at": string,"created_by": string | null,"heart_rate": number | null,"hospital_id": string,"id": string,"notes": string | null,"outcome_notes": string | null,"oxygen_saturation": number | null,"patient_id": string,"provider_id": string | null,"respiratory_rate": number | null,"status": string,"temperature_c": number | null,"triage_level": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "arrival_mode"?: string,"arrived_at"?: string,"assessed_at"?: string | null,"blood_pressure_diastolic"?: number | null,"blood_pressure_systolic"?: number | null,"chief_complaint": string,"created_at"?: string,"created_by"?: string | null,"heart_rate"?: number | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"outcome_notes"?: string | null,"oxygen_saturation"?: number | null,"patient_id": string,"provider_id"?: string | null,"respiratory_rate"?: number | null,"status"?: string,"temperature_c"?: number | null,"triage_level": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "arrival_mode"?: string,"arrived_at"?: string,"assessed_at"?: string | null,"blood_pressure_diastolic"?: number | null,"blood_pressure_systolic"?: number | null,"chief_complaint"?: string,"created_at"?: string,"created_by"?: string | null,"heart_rate"?: number | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"outcome_notes"?: string | null,"oxygen_saturation"?: number | null,"patient_id"?: string,"provider_id"?: string | null,"respiratory_rate"?: number | null,"status"?: string,"temperature_c"?: number | null,"triage_level"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "emergency_cases_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emergency_cases_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emergency_cases_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount_minor": number,"category": string,"created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"description": string,"expense_date": string,"expense_no": string,"hospital_id": string,"id": string,"notes": string | null,"paid_at": string | null,"payment_method": string,"status": string,"updated_at": string,"updated_by": string | null,"vendor": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"category": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"description": string,"expense_date"?: string,"expense_no": string,"hospital_id": string,"id"?: string,"notes"?: string | null,"paid_at"?: string | null,"payment_method"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"vendor"?: string | null,"version"?: number
                  }
                  Update: {
                    "amount_minor"?: number,"category"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"description"?: string,"expense_date"?: string,"expense_no"?: string,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"paid_at"?: string | null,"payment_method"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"vendor"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"goods_receipts": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"location_id": string | null,"notes": string | null,"purchase_order_id": string,"receipt_no": string,"received_at": string,"received_by": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"location_id"?: string | null,"notes"?: string | null,"purchase_order_id": string,"receipt_no": string,"received_at"?: string,"received_by": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"location_id"?: string | null,"notes"?: string | null,"purchase_order_id"?: string,"receipt_no"?: string,"received_at"?: string,"received_by"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "goods_receipts_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_purchase_order_id_fkey"
      columns: ["purchase_order_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"grn_lines": {
                  Row: {
                    "batch_id": string,"created_at": string,"created_by": string | null,"goods_receipt_id": string,"hospital_id": string,"id": string,"item_id": string,"po_line_id": string,"quantity": number,"unit_cost_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"created_by"?: string | null,"goods_receipt_id": string,"hospital_id": string,"id"?: string,"item_id": string,"po_line_id": string,"quantity": number,"unit_cost_minor": number
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"created_by"?: string | null,"goods_receipt_id"?: string,"hospital_id"?: string,"id"?: string,"item_id"?: string,"po_line_id"?: string,"quantity"?: number,"unit_cost_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "grn_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "item_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "grn_lines_goods_receipt_id_fkey"
      columns: ["goods_receipt_id"]
isOneToOne: false
      referencedRelation: "goods_receipts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "grn_lines_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "grn_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "grn_lines_po_line_id_fkey"
      columns: ["po_line_id"]
isOneToOne: false
      referencedRelation: "po_lines"
      referencedColumns: ["id"]
    }
                  ]
                },"hospital_counters": {
                  Row: {
                    "hospital_id": string,"name": string,"next_value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "hospital_id": string,"name": string,"next_value"?: number
                  }
                  Update: {
                    "hospital_id"?: string,"name"?: string,"next_value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospital_counters_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"hospital_modules": {
                  Row: {
                    "disabled_at": string | null,"disabled_by": string | null,"enabled": boolean,"enabled_at": string,"enabled_by": string | null,"hospital_id": string,"id": string,"module_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "disabled_at"?: string | null,"disabled_by"?: string | null,"enabled"?: boolean,"enabled_at"?: string,"enabled_by"?: string | null,"hospital_id": string,"id"?: string,"module_key": string
                  }
                  Update: {
                    "disabled_at"?: string | null,"disabled_by"?: string | null,"enabled"?: boolean,"enabled_at"?: string,"enabled_by"?: string | null,"hospital_id"?: string,"id"?: string,"module_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospital_modules_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospital_modules_module_key_fkey"
      columns: ["module_key"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["key"]
    }
                  ]
                },"hospital_settings": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"hospital_id": string,"logo_path": string | null,"max_cashier_discount_percent": number | null,"notification_preferences": NonNullable<Json>,"number_formats": NonNullable<Json>,"require_lab_second_verifier": boolean,"require_payment_before_release": boolean,"tax_rate": number,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency": string,"hospital_id": string,"logo_path"?: string | null,"max_cashier_discount_percent"?: number | null,"notification_preferences"?: NonNullable<Json>,"number_formats"?: NonNullable<Json>,"require_lab_second_verifier"?: boolean,"require_payment_before_release"?: boolean,"tax_rate"?: number,"timezone": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"hospital_id"?: string,"logo_path"?: string | null,"max_cashier_discount_percent"?: number | null,"notification_preferences"?: NonNullable<Json>,"number_formats"?: NonNullable<Json>,"require_lab_second_verifier"?: boolean,"require_payment_before_release"?: boolean,"tax_rate"?: number,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospital_settings_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: true
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"hospitals": {
                  Row: {
                    "address": string | null,"auth_version": number,"code": string,"country": string,"created_at": string,"created_by": string | null,"currency": string,"id": string,"name": string,"phone": string | null,"status": string,"timezone": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"auth_version"?: number,"code": string,"country": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"name": string,"phone"?: string | null,"status"?: string,"timezone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"auth_version"?: number,"code"?: string,"country"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"name"?: string,"phone"?: string | null,"status"?: string,"timezone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [

                  ]
                },"invoice_lines": {
                  Row: {
                    "charge_id": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"department": string | null,"description": string,"hospital_id": string,"id": string,"invoice_id": string,"line_total_minor": number,"quantity": number,"service_id": string | null,"unit_price_minor": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "charge_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"department"?: string | null,"description": string,"hospital_id": string,"id"?: string,"invoice_id": string,"line_total_minor": number,"quantity": number,"service_id"?: string | null,"unit_price_minor": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "charge_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"department"?: string | null,"description"?: string,"hospital_id"?: string,"id"?: string,"invoice_id"?: string,"line_total_minor"?: number,"quantity"?: number,"service_id"?: string | null,"unit_price_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_lines_charge_id_fkey"
      columns: ["charge_id"]
isOneToOne: false
      referencedRelation: "charges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_lines_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_lines_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_lines_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    }
                  ]
                },"imaging_exams": {
                  Row: {
                    "body_part": string | null,"code": string,"created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"hospital_id": string,"id": string,"is_active": boolean,"modality": string,"name": string,"prep_instructions": string | null,"price_minor": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body_part"?: string | null,"code": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"modality": string,"name": string,"prep_instructions"?: string | null,"price_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "body_part"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"modality"?: string,"name"?: string,"prep_instructions"?: string | null,"price_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: []
                },"radiology_attachments": {
                  Row: {
                    "attachment_type": string,"created_at": string,"deleted_at": string | null,"file_name": string,"file_path": string,"file_size": number | null,"hospital_id": string,"id": string,"mime_type": string | null,"order_id": string,"radiology_report_id": string | null,"updated_at": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_type": string,"created_at"?: string,"deleted_at"?: string | null,"file_name": string,"file_path": string,"file_size"?: number | null,"hospital_id": string,"id"?: string,"mime_type"?: string | null,"order_id": string,"radiology_report_id"?: string | null,"updated_at"?: string,"uploaded_by": string
                  }
                  Update: {
                    "attachment_type"?: string,"created_at"?: string,"deleted_at"?: string | null,"file_name"?: string,"file_path"?: string,"file_size"?: number | null,"hospital_id"?: string,"id"?: string,"mime_type"?: string | null,"order_id"?: string,"radiology_report_id"?: string | null,"updated_at"?: string,"uploaded_by"?: string
                  }
                  Relationships: []
                },"radiology_reports": {
                  Row: {
                    "amended_reason": string | null,"created_at": string,"created_by": string | null,"finalized_at": string | null,"findings": string,"hospital_id": string,"id": string,"impression": string | null,"order_id": string,"radiologist_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amended_reason"?: string | null,"created_at"?: string,"created_by"?: string | null,"finalized_at"?: string | null,"findings": string,"hospital_id": string,"id"?: string,"impression"?: string | null,"order_id": string,"radiologist_id"?: string | null,"version": number
                  }
                  Update: {
                    "amended_reason"?: string | null,"created_at"?: string,"created_by"?: string | null,"finalized_at"?: string | null,"findings"?: string,"hospital_id"?: string,"id"?: string,"impression"?: string | null,"order_id"?: string,"radiologist_id"?: string | null,"version"?: number
                  }
                  Relationships: []
                },"invoices": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"discount_minor": number,"discount_reason": string | null,"hospital_id": string,"id": string,"invoice_no": string,"issued_at": string | null,"patient_id": string | null,"source": string,"status": string,"subtotal_minor": number,"tax_minor": number,"total_minor": number,"updated_at": string,"updated_by": string | null,"version": number,"visit_id": string | null,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null,"walk_in_customer_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"discount_minor"?: number,"discount_reason"?: string | null,"hospital_id": string,"id"?: string,"invoice_no": string,"issued_at"?: string | null,"patient_id"?: string | null,"source"?: string,"status": string,"subtotal_minor": number,"tax_minor": number,"total_minor": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"walk_in_customer_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"discount_minor"?: number,"discount_reason"?: string | null,"hospital_id"?: string,"id"?: string,"invoice_no"?: string,"issued_at"?: string | null,"patient_id"?: string | null,"source"?: string,"status"?: string,"subtotal_minor"?: number,"tax_minor"?: number,"total_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"walk_in_customer_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_walk_in_customer_id_fkey"
      columns: ["walk_in_customer_id"]
isOneToOne: false
      referencedRelation: "walk_in_customers"
      referencedColumns: ["id"]
    }
                  ]
                },"item_batches": {
                  Row: {
                    "batch_no": string,"cost_price_minor": number,"created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"expiry_date": string,"hospital_id": string,"id": string,"item_id": string,"received_at": string,"received_by": string | null,"sale_price_minor": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_no": string,"cost_price_minor": number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"expiry_date": string,"hospital_id": string,"id"?: string,"item_id": string,"received_at"?: string,"received_by"?: string | null,"sale_price_minor": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "batch_no"?: string,"cost_price_minor"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"expiry_date"?: string,"hospital_id"?: string,"id"?: string,"item_id"?: string,"received_at"?: string,"received_by"?: string | null,"sale_price_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_batches_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_batches_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"items": {
                  Row: {
                    "category": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"dosage_form": string | null,"generic_name": string | null,"hospital_id": string,"id": string,"is_active": boolean,"is_controlled": boolean,"medicine_id": string | null,"name": string,"reorder_level": number,"requires_prescription": boolean,"sku": string,"strength": string | null,"unit": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"dosage_form"?: string | null,"generic_name"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"is_controlled"?: boolean,"medicine_id"?: string | null,"name": string,"reorder_level"?: number,"requires_prescription"?: boolean,"sku": string,"strength"?: string | null,"unit"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "category"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"dosage_form"?: string | null,"generic_name"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"is_controlled"?: boolean,"medicine_id"?: string | null,"name"?: string,"reorder_level"?: number,"requires_prescription"?: boolean,"sku"?: string,"strength"?: string | null,"unit"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "items_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_order_items": {
                  Row: {
                    "acknowledged_at": string | null,"acknowledged_by": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"entered_at": string | null,"entered_by": string | null,"flag": string | null,"flag_override_reason": string | null,"hospital_id": string,"id": string,"is_abnormal": boolean | null,"lab_order_id": string,"lab_test_id": string | null,"reference_range": string | null,"result_unit": string | null,"result_value": string | null,"sample_type": string | null,"status": string,"test_code": string | null,"test_name": string,"updated_at": string,"updated_by": string | null,"verified": boolean,"verified_at": string | null,"verified_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"entered_at"?: string | null,"entered_by"?: string | null,"flag"?: string | null,"flag_override_reason"?: string | null,"hospital_id": string,"id"?: string,"is_abnormal"?: boolean | null,"lab_order_id": string,"lab_test_id"?: string | null,"reference_range"?: string | null,"result_unit"?: string | null,"result_value"?: string | null,"sample_type"?: string | null,"status": string,"test_code"?: string | null,"test_name": string,"updated_at"?: string,"updated_by"?: string | null,"verified"?: boolean,"verified_at"?: string | null,"verified_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"entered_at"?: string | null,"entered_by"?: string | null,"flag"?: string | null,"flag_override_reason"?: string | null,"hospital_id"?: string,"id"?: string,"is_abnormal"?: boolean | null,"lab_order_id"?: string,"lab_test_id"?: string | null,"reference_range"?: string | null,"result_unit"?: string | null,"result_value"?: string | null,"sample_type"?: string | null,"status"?: string,"test_code"?: string | null,"test_name"?: string,"updated_at"?: string,"updated_by"?: string | null,"verified"?: boolean,"verified_at"?: string | null,"verified_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_order_items_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_order_items_lab_order_id_fkey"
      columns: ["lab_order_id"]
isOneToOne: false
      referencedRelation: "lab_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_orders": {
                  Row: {
                    "cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"collected_at": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"is_walk_in": boolean,"notes": string | null,"order_no": string,"ordered_at": string,"patient_id": string | null,"priority": string,"provider_id": string | null,"status": string,"updated_at": string,"updated_by": string | null,"version": number,"visit_id": string | null,"walk_in_customer_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"collected_at"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"is_walk_in"?: boolean,"notes"?: string | null,"order_no": string,"ordered_at"?: string,"patient_id"?: string | null,"priority": string,"provider_id"?: string | null,"status": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null,"walk_in_customer_id"?: string | null
                  }
                  Update: {
                    "cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"collected_at"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"is_walk_in"?: boolean,"notes"?: string | null,"order_no"?: string,"ordered_at"?: string,"patient_id"?: string | null,"priority"?: string,"provider_id"?: string | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null,"walk_in_customer_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_orders_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_orders_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_orders_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "lab_orders_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_results": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"entered_at": string,"entered_by": string,"hospital_id": string,"id": string,"is_abnormal": boolean | null,"lab_order_item_id": string,"reference_range": string | null,"result_unit": string | null,"result_value": string,"status": string,"verified_at": string | null,"verified_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"entered_at"?: string,"entered_by": string,"hospital_id": string,"id"?: string,"is_abnormal"?: boolean | null,"lab_order_item_id": string,"reference_range"?: string | null,"result_unit"?: string | null,"result_value": string,"status": string,"verified_at"?: string | null,"verified_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"entered_at"?: string,"entered_by"?: string,"hospital_id"?: string,"id"?: string,"is_abnormal"?: boolean | null,"lab_order_item_id"?: string,"reference_range"?: string | null,"result_unit"?: string | null,"result_value"?: string,"status"?: string,"verified_at"?: string | null,"verified_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_results_entered_by_fkey"
      columns: ["entered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "lab_results_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_results_lab_order_item_id_fkey"
      columns: ["lab_order_item_id"]
isOneToOne: false
      referencedRelation: "lab_order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_test_panel_items": {
                  Row: {
                    "created_at": string,"hospital_id": string,"id": string,"lab_test_id": string,"panel_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hospital_id": string,"id"?: string,"lab_test_id": string,"panel_id": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"hospital_id"?: string,"id"?: string,"lab_test_id"?: string,"panel_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_test_panel_items_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_test_panel_items_lab_test_id_fkey"
      columns: ["lab_test_id"]
isOneToOne: false
      referencedRelation: "lab_tests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_test_panel_items_panel_id_fkey"
      columns: ["panel_id"]
isOneToOne: false
      referencedRelation: "lab_test_panels"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_test_panels": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"is_active": boolean,"name": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_test_panels_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_tests": {
                  Row: {
                    "category": string,"code": string,"created_at": string,"created_by": string | null,"critical_high": number | null,"critical_low": number | null,"currency": string,"deleted_at": string | null,"hospital_id": string,"id": string,"is_active": boolean,"name": string,"price_minor": number,"reference_high": number | null,"reference_low": number | null,"reference_text": string | null,"sample_type": string,"unit": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"code": string,"created_at"?: string,"created_by"?: string | null,"critical_high"?: number | null,"critical_low"?: number | null,"currency": string,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"name": string,"price_minor"?: number,"reference_high"?: number | null,"reference_low"?: number | null,"reference_text"?: string | null,"sample_type"?: string,"unit"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "category"?: string,"code"?: string,"created_at"?: string,"created_by"?: string | null,"critical_high"?: number | null,"critical_low"?: number | null,"currency"?: string,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"price_minor"?: number,"reference_high"?: number | null,"reference_low"?: number | null,"reference_text"?: string | null,"sample_type"?: string,"unit"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_tests_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"specimens": {
                  Row: {
                    "collected_at": string | null,"collected_by": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"lab_order_id": string,"notes": string | null,"received_at": string | null,"received_by": string | null,"recollection_requested": boolean,"rejected_at": string | null,"rejected_by": string | null,"rejection_reason": string | null,"sample_type": string,"specimen_no": string,"status": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "collected_at"?: string | null,"collected_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"lab_order_id": string,"notes"?: string | null,"received_at"?: string | null,"received_by"?: string | null,"recollection_requested"?: boolean,"rejected_at"?: string | null,"rejected_by"?: string | null,"rejection_reason"?: string | null,"sample_type"?: string,"specimen_no": string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "collected_at"?: string | null,"collected_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"lab_order_id"?: string,"notes"?: string | null,"received_at"?: string | null,"received_by"?: string | null,"recollection_requested"?: boolean,"rejected_at"?: string | null,"rejected_by"?: string | null,"rejection_reason"?: string | null,"sample_type"?: string,"specimen_no"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "specimens_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "specimens_lab_order_id_fkey"
      columns: ["lab_order_id"]
isOneToOne: false
      referencedRelation: "lab_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_requests": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"created_at": string,"created_by": string | null,"days": number,"deleted_at": string | null,"end_date": string,"hospital_id": string,"id": string,"leave_type": string,"reason": string,"rejection_reason": string | null,"staff_id": string,"start_date": string,"status": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"days": number,"deleted_at"?: string | null,"end_date": string,"hospital_id": string,"id"?: string,"leave_type": string,"reason": string,"rejection_reason"?: string | null,"staff_id": string,"start_date": string,"status": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"days"?: number,"deleted_at"?: string | null,"end_date"?: string,"hospital_id"?: string,"id"?: string,"leave_type"?: string,"reason"?: string,"rejection_reason"?: string | null,"staff_id"?: string,"start_date"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_requests_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_requests_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"modules": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"id": string,"is_core": boolean,"is_deferred": boolean,"key": string,"name": string,"requires": (string)[],"soft_requires": (string)[],"sort": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"is_core"?: boolean,"is_deferred"?: boolean,"key": string,"name": string,"requires"?: (string)[],"soft_requires"?: (string)[],"sort"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"is_core"?: boolean,"is_deferred"?: boolean,"key"?: string,"name"?: string,"requires"?: (string)[],"soft_requires"?: (string)[],"sort"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [

                  ]
                },"nursing_tasks": {
                  Row: {
                    "admission_id": string,"completed_at": string | null,"completed_by": string | null,"created_at": string,"created_by": string | null,"due_at": string | null,"hospital_id": string,"id": string,"notes": string | null,"status": string,"task_type": string,"title": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id": string,"completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_at"?: string | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"status"?: string,"task_type"?: string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "admission_id"?: string,"completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_at"?: string | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"status"?: string,"task_type"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "nursing_tasks_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nursing_tasks_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "nursing_tasks_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"order_status_history": {
                  Row: {
                    "changed_by": string | null,"created_at": string,"from_status": string | null,"hospital_id": string,"id": string,"order_id": string,"reason": string | null,"routing": string | null,"to_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"created_at"?: string,"from_status"?: string | null,"hospital_id": string,"id"?: string,"order_id": string,"reason"?: string | null,"routing"?: string | null,"to_status": string
                  }
                  Update: {
                    "changed_by"?: string | null,"created_at"?: string,"from_status"?: string | null,"hospital_id"?: string,"id"?: string,"order_id"?: string,"reason"?: string | null,"routing"?: string | null,"to_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_status_history_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_status_history_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "body_part": string | null,"cancel_reason": string | null,"clinical_note": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"destination_module": string | null,"exam_id": string | null,"exam_name": string | null,"external_ref": string | null,"hospital_id": string,"id": string,"kind": string,"modality": string | null,"ordered_by": string,"paper_ref": string | null,"patient_id": string,"patient_prepared": boolean,"performed_at": string | null,"performed_by": string | null,"prepared_at": string | null,"priority": string,"report": string | null,"report_finalized_at": string | null,"report_version": number,"reported_at": string | null,"reported_by": string | null,"routing": string,"scheduled_at": string | null,"source": string,"status": string,"updated_at": string,"updated_by": string | null,"version": number,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body_part"?: string | null,"cancel_reason"?: string | null,"clinical_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"destination_module"?: string | null,"exam_id"?: string | null,"exam_name"?: string | null,"external_ref"?: string | null,"hospital_id": string,"id"?: string,"kind": string,"modality"?: string | null,"ordered_by": string,"paper_ref"?: string | null,"patient_id": string,"patient_prepared"?: boolean,"performed_at"?: string | null,"performed_by"?: string | null,"prepared_at"?: string | null,"priority"?: string,"report"?: string | null,"report_finalized_at"?: string | null,"report_version"?: number,"reported_at"?: string | null,"reported_by"?: string | null,"routing"?: string,"scheduled_at"?: string | null,"source": string,"status": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null
                  }
                  Update: {
                    "body_part"?: string | null,"cancel_reason"?: string | null,"clinical_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"destination_module"?: string | null,"exam_id"?: string | null,"exam_name"?: string | null,"external_ref"?: string | null,"hospital_id"?: string,"id"?: string,"kind"?: string,"modality"?: string | null,"ordered_by"?: string,"paper_ref"?: string | null,"patient_id"?: string,"patient_prepared"?: boolean,"performed_at"?: string | null,"performed_by"?: string | null,"prepared_at"?: string | null,"priority"?: string,"report"?: string | null,"report_finalized_at"?: string | null,"report_version"?: number,"reported_at"?: string | null,"reported_by"?: string | null,"routing"?: string,"scheduled_at"?: string | null,"source"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_ordered_by_fkey"
      columns: ["ordered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "orders_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "orders_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"patient_documents": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"file_name": string,"hospital_id": string,"id": string,"mime_type": string,"patient_id": string,"size_bytes": number,"storage_path": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"file_name": string,"hospital_id": string,"id"?: string,"mime_type": string,"patient_id": string,"size_bytes": number,"storage_path": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"file_name"?: string,"hospital_id"?: string,"id"?: string,"mime_type"?: string,"patient_id"?: string,"size_bytes"?: number,"storage_path"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "patient_documents_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patient_documents_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"patient_merges": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"reason": string,"source_full_name": string,"source_mrn": string,"source_patient_id": string,"target_patient_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"reason": string,"source_full_name": string,"source_mrn": string,"source_patient_id": string,"target_patient_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"reason"?: string,"source_full_name"?: string,"source_mrn"?: string,"source_patient_id"?: string,"target_patient_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "patient_merges_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patient_merges_source_patient_id_fkey"
      columns: ["source_patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patient_merges_target_patient_id_fkey"
      columns: ["target_patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"patients": {
                  Row: {
                    "address": string | null,"blood_group": string | null,"created_at": string,"created_by": string | null,"date_of_birth": string | null,"deleted_at": string | null,"email": string | null,"full_name": string,"hospital_id": string,"id": string,"merged_into_id": string | null,"mrn": string,"notes": string | null,"phone": string | null,"sex": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"blood_group"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string | null,"deleted_at"?: string | null,"email"?: string | null,"full_name": string,"hospital_id": string,"id"?: string,"merged_into_id"?: string | null,"mrn": string,"notes"?: string | null,"phone"?: string | null,"sex"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "address"?: string | null,"blood_group"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string | null,"deleted_at"?: string | null,"email"?: string | null,"full_name"?: string,"hospital_id"?: string,"id"?: string,"merged_into_id"?: string | null,"mrn"?: string,"notes"?: string | null,"phone"?: string | null,"sex"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "patients_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patients_merged_into_id_fkey"
      columns: ["merged_into_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_minor": number,"change_minor": number | null,"created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"hospital_id": string,"id": string,"invoice_id": string,"paid_at": string,"payment_method": string,"received_minor": number | null,"reference": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"change_minor"?: number | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"invoice_id": string,"paid_at"?: string,"payment_method": string,"received_minor"?: number | null,"reference"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "amount_minor"?: number,"change_minor"?: number | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"invoice_id"?: string,"paid_at"?: string,"payment_method"?: string,"received_minor"?: number | null,"reference"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "action": string,"clinical_authoring": boolean,"created_at": string,"description": string | null,"id": string,"key": string,"label": string,"module": string,"sod_group": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"clinical_authoring"?: boolean,"created_at"?: string,"description"?: string | null,"id"?: string,"key": string,"label"?: string,"module": string,"sod_group"?: string | null
                  }
                  Update: {
                    "action"?: string,"clinical_authoring"?: boolean,"created_at"?: string,"description"?: string | null,"id"?: string,"key"?: string,"label"?: string,"module"?: string,"sod_group"?: string | null
                  }
                  Relationships: [

                  ]
                },"pharmacy_sale_items": {
                  Row: {
                    "cost_price_minor": number,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"item_id": string,"item_name": string,"quantity": number,"sale_id": string,"total_minor": number,"unit_price_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_price_minor"?: number,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"item_id": string,"item_name": string,"quantity": number,"sale_id": string,"total_minor": number,"unit_price_minor": number
                  }
                  Update: {
                    "cost_price_minor"?: number,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"item_id"?: string,"item_name"?: string,"quantity"?: number,"sale_id"?: string,"total_minor"?: number,"unit_price_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "pharmacy_sale_items_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pharmacy_sale_items_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pharmacy_sale_items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "pharmacy_sales"
      referencedColumns: ["id"]
    }
                  ]
                },"pharmacy_sales": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"customer_name": string | null,"discount_minor": number,"hospital_id": string,"id": string,"invoice_id": string | null,"notes": string | null,"patient_id": string | null,"payment_method": string | null,"prescription_id": string | null,"receipt_no": string,"sale_type": string,"subtotal_minor": number,"total_minor": number,"walk_in_customer_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency": string,"customer_name"?: string | null,"discount_minor"?: number,"hospital_id": string,"id"?: string,"invoice_id"?: string | null,"notes"?: string | null,"patient_id"?: string | null,"payment_method"?: string | null,"prescription_id"?: string | null,"receipt_no": string,"sale_type"?: string,"subtotal_minor": number,"total_minor": number,"walk_in_customer_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_name"?: string | null,"discount_minor"?: number,"hospital_id"?: string,"id"?: string,"invoice_id"?: string | null,"notes"?: string | null,"patient_id"?: string | null,"payment_method"?: string | null,"prescription_id"?: string | null,"receipt_no"?: string,"sale_type"?: string,"subtotal_minor"?: number,"total_minor"?: number,"walk_in_customer_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pharmacy_sales_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pharmacy_sales_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pharmacy_sales_prescription_id_fkey"
      columns: ["prescription_id"]
isOneToOne: false
      referencedRelation: "prescriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"po_lines": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string,"hospital_id": string,"id": string,"item_id": string | null,"line_total_minor": number,"purchase_order_id": string,"quantity": number,"received_quantity": number,"unit_price_minor": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description": string,"hospital_id": string,"id"?: string,"item_id"?: string | null,"line_total_minor": number,"purchase_order_id": string,"quantity": number,"received_quantity"?: number,"unit_price_minor": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string,"hospital_id"?: string,"id"?: string,"item_id"?: string | null,"line_total_minor"?: number,"purchase_order_id"?: string,"quantity"?: number,"received_quantity"?: number,"unit_price_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "po_lines_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "po_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "po_lines_purchase_order_id_fkey"
      columns: ["purchase_order_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"prescription_items": {
                  Row: {
                    "created_at": string,"created_by": string | null,"dosage": string,"duration": string | null,"frequency": string,"hospital_id": string,"id": string,"instructions": string | null,"item_id": string | null,"medication_name": string,"medicine_id": string | null,"prescription_id": string,"quantity": number | null,"refills": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"dosage": string,"duration"?: string | null,"frequency": string,"hospital_id": string,"id"?: string,"instructions"?: string | null,"item_id"?: string | null,"medication_name": string,"medicine_id"?: string | null,"prescription_id": string,"quantity"?: number | null,"refills"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"dosage"?: string,"duration"?: string | null,"frequency"?: string,"hospital_id"?: string,"id"?: string,"instructions"?: string | null,"item_id"?: string | null,"medication_name"?: string,"medicine_id"?: string | null,"prescription_id"?: string,"quantity"?: number | null,"refills"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescription_items_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescription_items_prescription_id_fkey"
      columns: ["prescription_id"]
isOneToOne: false
      referencedRelation: "prescriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"prescriptions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"notes": string | null,"patient_id": string,"prepared_at": string | null,"prepared_by": string | null,"prescribed_at": string,"provider_id": string,"signed_at": string,"status": string,"substitution_allowed": boolean,"updated_at": string,"updated_by": string | null,"valid_until": string | null,"version": number,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"patient_id": string,"prepared_at"?: string | null,"prepared_by"?: string | null,"prescribed_at"?: string,"provider_id": string,"signed_at"?: string,"status": string,"substitution_allowed"?: boolean,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null,"version"?: number,"visit_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"patient_id"?: string,"prepared_at"?: string | null,"prepared_by"?: string | null,"prescribed_at"?: string,"provider_id"?: string,"signed_at"?: string,"status"?: string,"substitution_allowed"?: boolean,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null,"version"?: number,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescriptions_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "prescriptions_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"problems": {
                  Row: {
                    "condition": string,"created_at": string,"deleted_at": string | null,"hospital_id": string,"icd_code": string | null,"id": string,"is_active": boolean,"onset_date": string | null,"patient_id": string,"recorded_by": string,"resolved_date": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "condition": string,"created_at"?: string,"deleted_at"?: string | null,"hospital_id": string,"icd_code"?: string | null,"id"?: string,"is_active"?: boolean,"onset_date"?: string | null,"patient_id": string,"recorded_by": string,"resolved_date"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "condition"?: string,"created_at"?: string,"deleted_at"?: string | null,"hospital_id"?: string,"icd_code"?: string | null,"id"?: string,"is_active"?: boolean,"onset_date"?: string | null,"patient_id"?: string,"recorded_by"?: string,"resolved_date"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "problems_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "problems_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "problems_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"full_name": string,"hospital_id": string | null,"is_active": boolean,"must_change_password": boolean,"role_id": string | null,"updated_at": string,"user_id": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"full_name": string,"hospital_id"?: string | null,"is_active"?: boolean,"must_change_password"?: boolean,"role_id"?: string | null,"updated_at"?: string,"user_id": string,"username"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"full_name"?: string,"hospital_id"?: string | null,"is_active"?: boolean,"must_change_password"?: boolean,"role_id"?: string | null,"updated_at"?: string,"user_id"?: string,"username"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_orders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"hospital_id": string,"id": string,"notes": string | null,"ordered_at": string,"po_no": string,"received_at": string | null,"status": string,"subtotal_minor": number,"supplier_id": string,"tax_minor": number,"total_minor": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"ordered_at"?: string,"po_no": string,"received_at"?: string | null,"status": string,"subtotal_minor": number,"supplier_id": string,"tax_minor": number,"total_minor": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"ordered_at"?: string,"po_no"?: string,"received_at"?: string | null,"status"?: string,"subtotal_minor"?: number,"supplier_id"?: string,"tax_minor"?: number,"total_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_orders_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_return_lines": {
                  Row: {
                    "batch_id": string,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"item_id": string,"line_total_minor": number,"po_line_id": string | null,"purchase_return_id": string,"quantity": number,"unit_cost_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"item_id": string,"line_total_minor": number,"po_line_id"?: string | null,"purchase_return_id": string,"quantity": number,"unit_cost_minor": number
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"item_id"?: string,"line_total_minor"?: number,"po_line_id"?: string | null,"purchase_return_id"?: string,"quantity"?: number,"unit_cost_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_return_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "item_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_return_lines_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_return_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_return_lines_po_line_id_fkey"
      columns: ["po_line_id"]
isOneToOne: false
      referencedRelation: "po_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_return_lines_purchase_return_id_fkey"
      columns: ["purchase_return_id"]
isOneToOne: false
      referencedRelation: "purchase_returns"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_returns": {
                  Row: {
                    "amount_minor": number,"created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"goods_receipt_id": string | null,"hospital_id": string,"id": string,"purchase_order_id": string | null,"reason": string,"return_no": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"goods_receipt_id"?: string | null,"hospital_id": string,"id"?: string,"purchase_order_id"?: string | null,"reason": string,"return_no": string,"status": string
                  }
                  Update: {
                    "amount_minor"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"goods_receipt_id"?: string | null,"hospital_id"?: string,"id"?: string,"purchase_order_id"?: string | null,"reason"?: string,"return_no"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_returns_goods_receipt_id_fkey"
      columns: ["goods_receipt_id"]
isOneToOne: false
      referencedRelation: "goods_receipts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_returns_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_returns_purchase_order_id_fkey"
      columns: ["purchase_order_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"receipts": {
                  Row: {
                    "amount_minor": number,"cashier_id": string | null,"cashier_name": string | null,"created_at": string,"currency": string,"hospital_id": string,"id": string,"invoice_id": string,"is_copy": boolean,"issued_at": string,"receipt_no": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"cashier_id"?: string | null,"cashier_name"?: string | null,"created_at"?: string,"currency": string,"hospital_id": string,"id"?: string,"invoice_id": string,"is_copy"?: boolean,"issued_at"?: string,"receipt_no": string
                  }
                  Update: {
                    "amount_minor"?: number,"cashier_id"?: string | null,"cashier_name"?: string | null,"created_at"?: string,"currency"?: string,"hospital_id"?: string,"id"?: string,"invoice_id"?: string,"is_copy"?: boolean,"issued_at"?: string,"receipt_no"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipts_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipts_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "hospital_id": string | null,"permission_id": string,"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hospital_id"?: string | null,"permission_id": string,"role_id": string
                  }
                  Update: {
                    "hospital_id"?: string | null,"permission_id"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_permissions_permission_id_fkey"
      columns: ["permission_id"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"hospital_id": string | null,"id": string,"is_system": boolean,"key": string,"name": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"hospital_id"?: string | null,"id"?: string,"is_system"?: boolean,"key": string,"name": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"hospital_id"?: string | null,"id"?: string,"is_system"?: boolean,"key"?: string,"name"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"service_price_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"currency": string,"hospital_id": string,"id": string,"new_price_minor": number,"old_price_minor": number,"reason": string | null,"service_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"currency": string,"hospital_id": string,"id"?: string,"new_price_minor": number,"old_price_minor": number,"reason"?: string | null,"service_id": string
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"currency"?: string,"hospital_id"?: string,"id"?: string,"new_price_minor"?: number,"old_price_minor"?: number,"reason"?: string | null,"service_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_price_history_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_price_history_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    }
                  ]
                },"services": {
                  Row: {
                    "category": string,"code": string,"created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"department": string | null,"description": string | null,"hospital_id": string,"id": string,"is_active": boolean,"is_taxable": boolean,"name": string,"unit_price_minor": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"code": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"department"?: string | null,"description"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"is_taxable"?: boolean,"name": string,"unit_price_minor": number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "category"?: string,"code"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"department"?: string | null,"description"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"is_taxable"?: boolean,"name"?: string,"unit_price_minor"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"shifts": {
                  Row: {
                    "break_minutes": number,"created_at": string,"created_by": string | null,"deleted_at": string | null,"end_time": string,"hospital_id": string,"id": string,"notes": string | null,"shift_date": string,"staff_id": string,"start_time": string,"status": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "break_minutes"?: number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"end_time": string,"hospital_id": string,"id"?: string,"notes"?: string | null,"shift_date": string,"staff_id": string,"start_time": string,"status": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "break_minutes"?: number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"end_time"?: string,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"shift_date"?: string,"staff_id"?: string,"start_time"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "shifts_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shifts_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"deleted_at": string | null,"department_id": string | null,"employee_id": string,"employment_type": string,"hire_date": string,"hospital_id": string,"id": string,"is_active": boolean,"job_title": string,"salary_annual_minor": number | null,"termination_date": string | null,"updated_at": string,"updated_by": string | null,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"employee_id": string,"employment_type": string,"hire_date": string,"hospital_id": string,"id"?: string,"is_active"?: boolean,"job_title": string,"salary_annual_minor"?: number | null,"termination_date"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_id": string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"employee_id"?: string,"employment_type"?: string,"hire_date"?: string,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"job_title"?: string,"salary_annual_minor"?: number | null,"termination_date"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"stock_adjustments": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"movement_id": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"movement_id": string,"reason": string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"movement_id"?: string,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_adjustments_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_adjustments_movement_id_fkey"
      columns: ["movement_id"]
isOneToOne: false
      referencedRelation: "stock_movements"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_locations": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"is_active": boolean,"name": string,"type": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"name": string,"type": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"type"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_locations_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "batch_id": string | null,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"item_id": string,"location_id": string | null,"movement_type": string,"notes": string | null,"quantity": number,"reference_id": string | null,"reference_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"item_id": string,"location_id"?: string | null,"movement_type": string,"notes"?: string | null,"quantity": number,"reference_id"?: string | null,"reference_type"?: string | null
                  }
                  Update: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"item_id"?: string,"location_id"?: string | null,"movement_type"?: string,"notes"?: string | null,"quantity"?: number,"reference_id"?: string | null,"reference_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "item_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_ledger": {
                  Row: {
                    "amount_minor": number,"created_at": string,"created_by": string | null,"currency": string,"description": string | null,"hospital_id": string,"id": string,"reference_id": string,"reference_type": string,"supplier_id": string,"transaction_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"hospital_id": string,"id"?: string,"reference_id": string,"reference_type": string,"supplier_id": string,"transaction_date"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"hospital_id"?: string,"id"?: string,"reference_id"?: string,"reference_type"?: string,"supplier_id"?: string,"transaction_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_ledger_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_ledger_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "address": string | null,"contact_email": string | null,"contact_name": string | null,"contact_phone": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"hospital_id": string,"id": string,"is_active": boolean,"name": string,"payment_terms": string | null,"supplier_code": string,"tax_id": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"contact_email"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"name": string,"payment_terms"?: string | null,"supplier_code": string,"tax_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "address"?: string | null,"contact_email"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"payment_terms"?: string | null,"supplier_code"?: string,"tax_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "suppliers_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"support_sessions": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"created_at": string,"created_by": string | null,"ended_at": string | null,"ended_by": string | null,"expires_at": string,"hospital_id": string,"id": string,"mode": string,"reason": string,"requested_at": string,"starts_at": string | null,"status": string,"super_admin_id": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"ended_at"?: string | null,"ended_by"?: string | null,"expires_at": string,"hospital_id": string,"id"?: string,"mode"?: string,"reason": string,"requested_at"?: string,"starts_at"?: string | null,"status"?: string,"super_admin_id": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"ended_at"?: string | null,"ended_by"?: string | null,"expires_at"?: string,"hospital_id"?: string,"id"?: string,"mode"?: string,"reason"?: string,"requested_at"?: string,"starts_at"?: string | null,"status"?: string,"super_admin_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_sessions_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "assigned_at": string,"assigned_by": string | null,"hospital_id": string | null,"role_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"hospital_id"?: string | null,"role_id": string,"user_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"hospital_id"?: string | null,"role_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"visits": {
                  Row: {
                    "appointment_id": string | null,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"chief_complaint": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"finalized_at": string | null,"hospital_id": string,"id": string,"notes": string | null,"patient_id": string,"provider_id": string,"queue_position": number | null,"started_at": string | null,"status": string,"updated_at": string,"updated_by": string | null,"version": number,"visit_no": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"chief_complaint"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"finalized_at"?: string | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"patient_id": string,"provider_id": string,"queue_position"?: number | null,"started_at"?: string | null,"status": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_no"?: string | null
                  }
                  Update: {
                    "appointment_id"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"chief_complaint"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"finalized_at"?: string | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"patient_id"?: string,"provider_id"?: string,"queue_position"?: number | null,"started_at"?: string | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_no"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visits_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"vitals": {
                  Row: {
                    "admission_id": string | null,"bmi": number | null,"blood_pressure_diastolic": number | null,"blood_pressure_systolic": number | null,"created_at": string,"created_by": string | null,"heart_rate": number | null,"height_cm": number | null,"hospital_id": string,"id": string,"notes": string | null,"oxygen_saturation": number | null,"pain_score": number | null,"recorded_at": string,"recorded_by": string,"respiratory_rate": number | null,"temperature_c": number | null,"updated_at": string,"updated_by": string | null,"version": number,"visit_id": string | null,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id"?: string | null,"blood_pressure_diastolic"?: number | null,"blood_pressure_systolic"?: number | null,"created_at"?: string,"created_by"?: string | null,"heart_rate"?: number | null,"height_cm"?: number | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"oxygen_saturation"?: number | null,"pain_score"?: number | null,"recorded_at"?: string,"recorded_by": string,"respiratory_rate"?: number | null,"temperature_c"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null,"weight_kg"?: number | null
                  }
                  Update: {
                    "admission_id"?: string | null,"blood_pressure_diastolic"?: number | null,"blood_pressure_systolic"?: number | null,"created_at"?: string,"created_by"?: string | null,"heart_rate"?: number | null,"height_cm"?: number | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"oxygen_saturation"?: number | null,"pain_score"?: number | null,"recorded_at"?: string,"recorded_by"?: string,"respiratory_rate"?: number | null,"temperature_c"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"visit_id"?: string | null,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vitals_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vitals_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "vitals_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"nursing_medication_administrations": {
                  Row: {
                    "administered_at": string | null,"administered_by": string | null,"admission_id": string,"created_at": string,"created_by": string | null,"dose": string,"hospital_id": string,"id": string,"medicine_name": string,"notes": string | null,"route": string,"scheduled_at": string,"status": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "administered_at"?: string | null,"administered_by"?: string | null,"admission_id": string,"created_at"?: string,"created_by"?: string | null,"dose": string,"hospital_id": string,"id"?: string,"medicine_name": string,"notes"?: string | null,"route"?: string,"scheduled_at": string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "administered_at"?: string | null,"administered_by"?: string | null,"admission_id"?: string,"created_at"?: string,"created_by"?: string | null,"dose"?: string,"hospital_id"?: string,"id"?: string,"medicine_name"?: string,"notes"?: string | null,"route"?: string,"scheduled_at"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: []
                },"nursing_handovers": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"pending_items": string | null,"shift": string,"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"pending_items"?: string | null,"shift": string,"summary": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"pending_items"?: string | null,"shift"?: string,"summary"?: string
                  }
                  Relationships: []
                },"walk_in_customers": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"full_name": string,"hospital_id": string,"id": string,"notes": string | null,"phone": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"full_name": string,"hospital_id": string,"id"?: string,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"full_name"?: string,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "walk_in_customers_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"wards": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"is_active": boolean,"name": string,"updated_at": string,"updated_by": string | null,"version": number,"ward_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"ward_type"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"ward_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wards_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                }
            ,"stock_requests": {
              Row: {
                id: string; hospital_id: string; request_no: string; department: string;
                destination_location_id: string | null; requested_by: string; status: string;
                reviewed_by: string | null; reviewed_at: string | null; reject_reason: string | null;
                notes: string | null; created_at: string; updated_at: string;
              };
              Insert: {
                id?: string; hospital_id: string; request_no: string; department: string;
                destination_location_id?: string | null; requested_by?: string; status?: string;
                reviewed_by?: string | null; reviewed_at?: string | null; reject_reason?: string | null;
                notes?: string | null; created_at?: string; updated_at?: string;
              };
              Update: {
                status?: string; reviewed_by?: string | null; reviewed_at?: string | null;
                reject_reason?: string | null; notes?: string | null; updated_at?: string;
              };
              Relationships: [];
            }
            ,"stock_request_lines": {
              Row: {
                id: string; hospital_id: string; request_id: string; item_id: string;
                requested_qty: number; issued_qty: number; notes: string | null; created_at: string;
              };
              Insert: {
                id?: string; hospital_id: string; request_id: string; item_id: string;
                requested_qty: number; issued_qty?: number; notes?: string | null; created_at?: string;
              };
              Update: { issued_qty?: number; notes?: string | null };
              Relationships: [];
            }
            ,"stock_counts": {
              Row: {
                id: string; hospital_id: string; count_no: string; location_id: string | null;
                status: string; counted_by: string; completed_at: string | null;
                notes: string | null; created_at: string;
              };
              Insert: {
                id?: string; hospital_id: string; count_no: string; location_id?: string | null;
                status?: string; counted_by?: string; completed_at?: string | null;
                notes?: string | null; created_at?: string;
              };
              Update: { status?: string; completed_at?: string | null; notes?: string | null };
              Relationships: [];
            }
            ,"stock_count_lines": {
              Row: {
                id: string; hospital_id: string; count_id: string; item_id: string;
                system_qty: number; counted_qty: number; variance_qty: number;
                reason: string | null; created_at: string;
              };
              Insert: {
                id?: string; hospital_id: string; count_id: string; item_id: string;
                system_qty: number; counted_qty: number; reason?: string | null; created_at?: string;
              };
              Update: { counted_qty?: number; reason?: string | null };
              Relationships: [];
            }
            ,"patient_deposits": {
              Row: {
                id: string; hospital_id: string; patient_id: string; deposit_no: string;
                amount_minor: number; applied_minor: number; refunded_minor: number;
                currency: string; payment_method: string; status: string;
                received_by: string; notes: string | null; created_at: string;
              };
              Insert: {
                id?: string; hospital_id: string; patient_id: string; deposit_no: string;
                amount_minor: number; applied_minor?: number; refunded_minor?: number;
                currency?: string; payment_method?: string; status?: string;
                received_by?: string; notes?: string | null; created_at?: string;
              };
              Update: { applied_minor?: number; refunded_minor?: number; status?: string; notes?: string | null };
              Relationships: [];
            }
            ,"cash_shifts": {
              Row: {
                id: string; hospital_id: string; shift_no: string; cashier_id: string;
                status: string; opening_float_minor: number; expected_cash_minor: number;
                counted_cash_minor: number | null; variance_minor: number | null;
                currency: string; opened_at: string; closed_at: string | null;
                reviewed_by: string | null; reviewed_at: string | null; notes: string | null;
              };
              Insert: {
                id?: string; hospital_id: string; shift_no: string; cashier_id?: string;
                status?: string; opening_float_minor?: number; expected_cash_minor?: number;
                counted_cash_minor?: number | null; variance_minor?: number | null;
                currency?: string; opened_at?: string; closed_at?: string | null;
                reviewed_by?: string | null; reviewed_at?: string | null; notes?: string | null;
              };
              Update: {
                status?: string; expected_cash_minor?: number; counted_cash_minor?: number | null;
                variance_minor?: number | null; closed_at?: string | null;
                reviewed_by?: string | null; reviewed_at?: string | null; notes?: string | null;
              };
              Relationships: [];
            }
            ,"exchange_rates": {
              Row: {
                id: string; hospital_id: string; base_currency: string; quote_currency: string;
                rate_numerator: number; rate_denominator: number; effective_date: string;
                is_active: boolean; created_by: string | null; created_at: string;
              };
              Insert: {
                id?: string; hospital_id: string; base_currency: string; quote_currency: string;
                rate_numerator: number; rate_denominator?: number; effective_date?: string;
                is_active?: boolean; created_by?: string | null; created_at?: string;
              };
              Update: { is_active?: boolean };
              Relationships: [];
            }
            ,"expense_categories": {
              Row: {
                id: string; hospital_id: string; name: string;
                approval_threshold_minor: number; is_active: boolean; created_at: string;
              };
              Insert: {
                id?: string; hospital_id: string; name: string;
                approval_threshold_minor?: number; is_active?: boolean; created_at?: string;
              };
              Update: { approval_threshold_minor?: number; is_active?: boolean };
              Relationships: [];
            }
            ,"supplier_payments": {
              Row: {
                id: string; hospital_id: string; supplier_id: string; payment_no: string;
                amount_minor: number; currency: string; payment_method: string;
                reference_no: string | null; paid_by: string; paid_at: string;
                notes: string | null; created_at: string;
              };
              Insert: {
                id?: string; hospital_id: string; supplier_id: string; payment_no: string;
                amount_minor: number; currency?: string; payment_method?: string;
                reference_no?: string | null; paid_by?: string; paid_at?: string;
                notes?: string | null; created_at?: string;
              };
              Update: never;
              Relationships: [];
            }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "acknowledge_lab_item":
{ Args: { "p_item_id": string }; Returns: boolean
                           },
            "admit_patient":
{ Args: { "p_bed_id": string,"p_condition": string,"p_diagnosis": string,"p_expected_stay_days"?: number,"p_notes"?: string,"p_patient_id": string }; Returns: string
                           },
            "admit_emergency_case":
{ Args: { "p_bed_id": string,"p_case_id": string,"p_condition": string,"p_diagnosis": string,"p_expected_stay_days"?: number,"p_notes"?: string }; Returns: string
                           },
            "administer_medication":
{ Args: { "p_administration_id": string,"p_notes"?: string,"p_status": string }; Returns: undefined
                           },
"apply_invoice_discount":
{ Args: { "p_discount_minor": number,"p_invoice_id": string,"p_reason": string }; Returns: boolean
                           },
"approve_purchase_order":
{ Args: { "p_purchase_order_id": string }; Returns: undefined
                           },
"approve_purchase_return":
{ Args: { "p_purchase_return_id": string }; Returns: undefined
                           },
"archive_partition_rows":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_partition_name": string }; Returns: {
              "record": Json
            }[]
                           },
"archive_patient":
{ Args: { "p_patient_id": string }; Returns: boolean
                           },
"cancel_lab_order":
{ Args: { "p_order_id": string,"p_reason": string }; Returns: boolean
                           },
"cancel_purchase_order":
{ Args: { "p_purchase_order_id": string,"p_reason": string }; Returns: undefined
                           },
"cancel_visit":
{ Args: { "p_reason": string,"p_visit_id": string }; Returns: boolean
                           },
"check_in_appointment":
{ Args: { "p_appointment_id": string }; Returns: {
              "appointment_id": string | null,
"cancel_reason": string | null,
"cancelled_at": string | null,
"cancelled_by": string | null,
"chief_complaint": string | null,
"completed_at": string | null,
"created_at": string,
"created_by": string | null,
"deleted_at": string | null,
"finalized_at": string | null,
"hospital_id": string,
"id": string,
"notes": string | null,
"patient_id": string,
"provider_id": string,
"queue_position": number | null,
"started_at": string | null,
"status": string,
"updated_at": string,
"updated_by": string | null,
"version": number,
"visit_no": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "visits"
        isOneToOne: true
        isSetofReturn: false
      } },
"complete_nursing_task":
{ Args: { "p_task_id": string,"p_version": number }; Returns: undefined
                           },
"complete_purchase_return":
{ Args: { "p_purchase_return_id": string }; Returns: undefined
                           },
"create_clinical_document":
{ Args: { "p_clinical_summary"?: string,"p_diagnosis"?: string,"p_document_type"?: string,"p_fit_status"?: string,"p_issue_date"?: string,"p_notes"?: string,"p_patient_id": string,"p_provider_license"?: string,"p_recommendations"?: string,"p_referral_urgency"?: string,"p_referred_specialty"?: string,"p_referred_to"?: string,"p_rest_days"?: number,"p_valid_from"?: string,"p_valid_until"?: string,"p_visit_id"?: string }; Returns: {
              "clinical_summary": string | null,
"created_at": string,
"created_by": string | null,
"diagnosis": string | null,
"document_number": string,
"document_type": string,
"fit_status": string | null,
"hospital_id": string,
"id": string,
"issue_date": string,
"issued_at": string,
"notes": string | null,
"patient_id": string,
"print_count": number,
"printed_at": string | null,
"provider_id": string,
"provider_license": string | null,
"recommendations": string | null,
"referral_urgency": string | null,
"referred_specialty": string | null,
"referred_to": string | null,
"rest_days": number | null,
"status": string,
"updated_at": string,
"updated_by": string | null,
"valid_from": string | null,
"valid_until": string | null,
"version": number,
"visit_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "clinical_documents"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_appointment":
{ Args: { "p_ends_at": string,"p_notes"?: string,"p_patient_id": string,"p_provider_id": string,"p_reason": string,"p_starts_at": string,"p_type": string }; Returns: {
              "cancel_reason": string | null,
"cancelled_at": string | null,
"cancelled_by": string | null,
"created_at": string,
"created_by": string | null,
"deleted_at": string | null,
"ends_at": string,
"hospital_id": string,
"id": string,
"no_show_at": string | null,
"notes": string | null,
"patient_id": string,
"provider_id": string,
"reason": string,
"starts_at": string,
"status": string,
"type": string,
"updated_at": string,
"updated_by": string | null,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "appointments"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_expense":
{ Args: { "p_amount_minor": number,"p_category": string,"p_currency": string,"p_description": string,"p_expense_date": string,"p_notes": string,"p_payment_method": string,"p_vendor": string }; Returns: string
                           },
"create_hospital":
{ Args: { "p_input": Json,"p_user_id": string }; Returns: string
                           },
"create_hospital_admin":
{ Args: { "p_full_name": string,"p_hospital_id": string,"p_user_id": string,"p_username": string }; Returns: string
                           },
"create_inventory_item":
{ Args: { "p_category": string,"p_description"?: string,"p_name": string,"p_reorder_level": number,"p_sku": string,"p_unit": string }; Returns: string
                           },
"create_imaging_exam":
{ Args: { "p_body_part"?: string,"p_code": string,"p_modality": string,"p_name": string,"p_prep_instructions"?: string,"p_price_minor"?: number }; Returns: string
                           },
"create_radiology_order_catalog":
{ Args: { "p_clinical_note": string,"p_exam_id": string,"p_patient_id": string,"p_priority": string,"p_provider_id": string,"p_scheduled_at"?: string,"p_visit_id"?: string }; Returns: string
                           },
"delete_radiology_attachment":
{ Args: { "p_attachment_id": string }; Returns: boolean
                           },
"save_radiology_report":
{ Args: { "p_amend_reason"?: string,"p_findings": string,"p_finalize"?: boolean,"p_impression"?: string,"p_order_id": string }; Returns: number
                           },
"start_lab_order":
{ Args: { "p_order_id": string }; Returns: boolean
                           },
"start_radiology_study":
{ Args: { "p_order_id": string,"p_override_reason"?: string }; Returns: boolean
                           },
"update_imaging_exam":
{ Args: { "p_body_part": string,"p_exam_id": string,"p_is_active": boolean,"p_modality": string,"p_name": string,"p_prep_instructions": string,"p_price_minor": number }; Returns: boolean
                           },
"create_invoice":
{ Args: { "p_currency"?: string,"p_lines"?: Json,"p_patient_id": string,"p_status"?: string,"p_tax_minor"?: number }; Returns: string
                           },
"create_invoice_from_charges":
{ Args: { "p_charge_ids"?: (string)[],"p_discount_minor"?: number,"p_discount_reason"?: string,"p_patient_id": string,"p_status"?: string,"p_tax_minor"?: number,"p_visit_id"?: string }; Returns: string
                           },
"create_invoice_v2":
{ Args: { "p_currency"?: string,"p_discount_minor"?: number,"p_discount_reason"?: string,"p_lines"?: Json,"p_patient_id": string,"p_status"?: string,"p_tax_minor"?: number,"p_visit_id"?: string }; Returns: string
                           },
"create_lab_order":
{ Args: { "p_notes"?: string,"p_patient_id": string,"p_priority": string,"p_provider_id": string,"p_tests"?: (string)[],"p_visit_id"?: string }; Returns: string
                           },
"create_lab_order_catalog":
{ Args: { "p_notes"?: string,"p_patient_id": string,"p_priority": string,"p_provider_id": string,"p_test_ids": (string)[],"p_visit_id"?: string }; Returns: string
                           },
"create_lab_panel":
{ Args: { "p_code": string,"p_name": string,"p_test_ids": (string)[] }; Returns: string
                           },
"create_lab_test":
{ Args: { "p_category": string,"p_code": string,"p_critical_high"?: number,"p_critical_low"?: number,"p_name": string,"p_price_minor"?: number,"p_reference_high"?: number,"p_reference_low"?: number,"p_reference_text"?: string,"p_sample_type": string,"p_unit"?: string }; Returns: string
                           },
"create_nursing_handover":
{ Args: { "p_pending_items"?: string,"p_shift": string,"p_summary": string }; Returns: string
                           },
"create_pharmacy_item":
{ Args: { "p_category": string,"p_dosage_form": string,"p_generic_name": string,"p_is_controlled": boolean,"p_name": string,"p_reorder_level": number,"p_requires_prescription": boolean,"p_sku": string,"p_strength": string,"p_unit": string }; Returns: string
                           },
"create_pharmacy_sale":
{ Args: { "p_customer_name"?: string,"p_customer_notes"?: string,"p_customer_phone"?: string,"p_discount_minor"?: number,"p_items": Json,"p_notes"?: string,"p_patient_id"?: string,"p_payment_method"?: string,"p_walk_in_customer_id"?: string }; Returns: string
                           },
"create_prescription_with_item":
{ Args: { "p_dosage"?: string,"p_duration"?: string,"p_frequency"?: string,"p_instructions"?: string,"p_medication_name"?: string,"p_notes"?: string,"p_patient_id": string,"p_provider_id": string,"p_quantity"?: number,"p_refills"?: number,"p_visit_id"?: string }; Returns: string
                           },
 "create_prescription_with_items":
 { Args: { "p_allow_allergy_override"?: boolean,"p_items"?: Json,"p_notes"?: string,"p_patient_id": string,"p_provider_id": string,"p_substitution_allowed"?: boolean,"p_visit_id"?: string }; Returns: string
                           },
"create_purchase_order":
{ Args: { "p_lines": Json,"p_notes"?: string,"p_supplier_id": string }; Returns: string
                           },
"create_purchase_return":
{ Args: { "p_goods_receipt_id": string,"p_lines": Json,"p_purchase_order_id": string,"p_reason": string }; Returns: string
                           },
"create_visit":
{ Args: { "p_appointment_id"?: string,"p_chief_complaint"?: string,"p_patient_id": string,"p_provider_id": string }; Returns: {
              "appointment_id": string | null,
"cancel_reason": string | null,
"cancelled_at": string | null,
"cancelled_by": string | null,
"chief_complaint": string | null,
"completed_at": string | null,
"created_at": string,
"created_by": string | null,
"deleted_at": string | null,
"finalized_at": string | null,
"hospital_id": string,
"id": string,
"notes": string | null,
"patient_id": string,
"provider_id": string,
"queue_position": number | null,
"started_at": string | null,
"status": string,
"updated_at": string,
"updated_by": string | null,
"version": number,
"visit_no": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "visits"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_walk_in_customer":
{ Args: { "p_full_name": string,"p_notes"?: string,"p_phone": string }; Returns: string
                           },
"create_walk_in_invoice":
{ Args: { "p_currency"?: string,"p_customer_id": string,"p_discount_minor"?: number,"p_discount_reason"?: string,"p_lines"?: Json,"p_status"?: string,"p_tax_minor"?: number }; Returns: string
                           },
"create_walk_in_lab_order":
{ Args: { "p_customer_id"?: string,"p_customer_notes"?: string,"p_full_name"?: string,"p_notes"?: string,"p_phone"?: string,"p_priority"?: string,"p_provider_id"?: string,"p_test_ids"?: (string)[] }; Returns: string
                           },
"current_user_access":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"custom_access_token_hook":
{ Args: { "event": Json }; Returns: Json
                           },
"delete_patient_document":
{ Args: { "p_document_id": string }; Returns: boolean
                           },
"discharge_admission":
{ Args: { "p_admission_id": string,"p_discharge_summary"?: string,"p_discharge_type"?: string,"p_outcome_notes"?: string,"p_override_reason"?: string }; Returns: undefined
                           },
 "dispense_prescription_item":
 { Args: { "p_item_id"?: string,"p_prescription_item_id": string,"p_quantity"?: number,"p_release_reason"?: string,"p_release_unpaid"?: boolean,"p_substitution_reason"?: string }; Returns: undefined
                           },
"finalize_archive_partition":
{ Args: { "p_partition_name": string,"p_row_count": number,"p_sha256_checksum": string,"p_storage_path": string }; Returns: undefined
                           },
"finalize_visit":
{ Args: { "p_follow_up_provider_id"?: string,"p_follow_up_reason"?: string,"p_follow_up_starts_at"?: string,"p_visit_id": string }; Returns: string
                           },
"get_cashier_invoice":
{ Args: { "p_invoice_id": string }; Returns: Json
                           },
"hospital_dashboard_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"hospital_radiology_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"list_appointments":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_provider_id"?: string,"p_query"?: string,"p_status"?: string }; Returns: {
              "created_at": string,"ends_at": string,"id": string,"patient_id": string,"patient_mrn": string,"patient_name": string,"provider_id": string,"provider_name": string,"reason": string,"starts_at": string,"status": string,"total_count": number,"type": string
            }[]
                           },
"list_archivable_partitions":
{ Args: Record<PropertyKey, never>; Returns: {
              "cold_bucket": string,"cutoff_date": string,"partition_name": string,"table_name": string,"table_schema": string
            }[]
                           },
"list_cashier_invoices":
{ Args: { "p_limit"?: number,"p_query"?: string }; Returns: {
              "balance_minor": number,"created_at": string,"credit_minor": number,"currency": string,"id": string,"invoice_no": string,"issued_at": string,"owner_mrn": string,"owner_name": string,"owner_phone": string,"paid_minor": number,"status": string,"total_minor": number,"visit_id": string
            }[]
                           },
"list_clinical_documents":
{ Args: { "p_limit"?: number,"p_patient_id": string,"p_visit_id"?: string }; Returns: {
              "clinical_summary": string | null,"diagnosis": string | null,"document_number": string,"document_type": string,"fit_status": string | null,"id": string,"issue_date": string,"issued_at": string,"notes": string | null,"patient_id": string,"print_count": number,"printed_at": string | null,"provider_id": string,"provider_license": string | null,"provider_name": string,"recommendations": string | null,"referral_urgency": string | null,"referred_specialty": string | null,"referred_to": string | null,"rest_days": number | null,"status": string,"valid_from": string | null,"valid_until": string | null,"visit_id": string | null
            }[]
                           },
"list_hospital_audit_events":
{ Args: { "p_action"?: string,"p_limit"?: number,"p_offset"?: number,"p_table"?: string }; Returns: {
              "action": string,"actor_id": string,"actor_role": string,"after": Json,"before": Json,"id": number,"occurred_at": string,"reason": string,"record_id": string,"table_name": string,"total_count": number
            }[]
                           },
"list_hospitals":
{ Args: Record<PropertyKey, never>; Returns: {
              "code": string,"country": string,"created_at": string,"currency": string,"id": string,"name": string,"status": string,"timezone": string
            }[]
                           },
"list_invoices":
{ Args: { "p_limit"?: number }; Returns: {
              "created_at": string,"credit_minor": number,"currency": string,"id": string,"invoice_no": string,"issued_at": string,"paid_minor": number,"patient_id": string,"patient_mrn": string,"patient_name": string,"status": string,"subtotal_minor": number,"tax_minor": number,"total_minor": number,"version": number
            }[]
                           },
"list_lab_orders":
{ Args: { "p_limit"?: number }; Returns: {
              "collected_at": string | null,"completed_at": string | null,"customer_phone": string | null,"id": string,"is_walk_in": boolean,"order_no": string,"ordered_at": string,"patient_id": string | null,"patient_mrn": string,"patient_name": string,"priority": string,"provider_id": string | null,"provider_name": string,"status": string,"version": number,"walk_in_customer_id": string | null
            }[]
                           },
"list_lab_providers":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"user_id": string
            }[]
                           },
"list_lab_results_inbox":
{ Args: { "p_limit"?: number }; Returns: {
              "flag": string,"item_id": string,"lab_order_id": string,"order_no": string,"patient_id": string,"patient_mrn": string,"patient_name": string,"priority": string,"reference_range": string,"result_unit": string,"result_value": string,"test_name": string,"verified_at": string
            }[]
                           },
"list_lab_tests":
{ Args: { "p_include_inactive"?: boolean,"p_query"?: string }; Returns: {
              "category": string,"code": string,"critical_high": number,"critical_low": number,"currency": string,"id": string,"is_active": boolean,"name": string,"price_minor": number,"reference_high": number,"reference_low": number,"reference_text": string,"sample_type": string,"unit": string
            }[]
                           },
"list_opd_queue":
{ Args: { "p_limit"?: number }; Returns: {
              "blood_pressure_diastolic": number,"blood_pressure_systolic": number,"bmi": number,"check_in_time": string,"chief_complaint": string,"completed_at": string,"created_at": string,"heart_rate": number,"height_cm": number,"id": string,"oxygen_saturation": number,"pain_score": number,"patient_age": number,"patient_id": string,"patient_mrn": string,"patient_name": string,"patient_sex": string,"provider_id": string,"provider_name": string,"queue_position": number,"recorded_at": string,"respiratory_rate": number,"started_at": string,"status": string,"temperature_c": number,"version": number,"weight_kg": number
            }[]
                           },
"list_patients":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string }; Returns: {
              "created_at": string,"date_of_birth": string,"full_name": string,"id": string,"mrn": string,"phone": string,"sex": string,"total_count": number
            }[]
                           },
"list_pending_charges_for_visit":
{ Args: { "p_patient_id": string,"p_visit_id"?: string }; Returns: {
              "created_at": string,"currency": string,"description": string,"id": string,"quantity": number,"service_id": string,"status": string,"unit_price_minor": number,"visit_id": string
            }[]
                           },
 "list_pharmacy_inventory":
 { Args: { "p_limit"?: number }; Returns: {
              "category": string,"cost_price_minor": number,"currency": string,"dosage_form": string,"generic_name": string,"id": string,"is_active": boolean,"is_controlled": boolean,"medicine_id": string,"name": string,"nearest_expiry": string,"reorder_level": number,"requires_prescription": boolean,"sale_price_minor": number,"sku": string,"stock": number,"strength": string,"unit": string
            }[]
                           },
 "list_pharmacy_prescription_items":
 { Args: { "p_limit"?: number }; Returns: {
              "dispensed_quantity": number,"dosage": string,"duration": string,"frequency": string,"id": string,"instructions": string,"item_id": string,"medication_name": string,"medicine_id": string,"payment_status": string,"prepared": boolean,"prescription_id": string,"quantity": number,"substitution_allowed": boolean,"unit_price_minor": number
            }[]
                           },
 "list_pharmacy_prescriptions":
 { Args: { "p_limit"?: number }; Returns: {
              "id": string,"item_count": number,"patient_id": string,"patient_mrn": string,"patient_name": string,"payment_status": string,"prepared": boolean,"prescribed_at": string,"provider_name": string,"status": string,"substitution_allowed": boolean
            }[]
                           },
"list_pharmacy_sales":
{ Args: { "p_limit"?: number }; Returns: {
              "created_at": string,"currency": string,"customer_name": string,"customer_phone": string | null,"id": string,"invoice_id": string | null,"invoice_no": string | null,"invoice_status": string | null,"item_count": number,"patient_id": string | null,"payment_method": string | null,"receipt_no": string,"total_minor": number,"walk_in_customer_id": string | null
            }[]
                           },
"list_pharmacy_suppliers":
{ Args: { "p_limit"?: number }; Returns: {
              "contact_email": string,"contact_name": string,"contact_phone": string,"id": string,"is_active": boolean,"name": string,"supplier_code": string
            }[]
                           },
"list_platform_audit_events":
{ Args: { "p_limit"?: number }; Returns: {
              "action": string,"actor_role": string,"hospital_id": string,"id": number,"occurred_at": string,"record_id": string,"table_name": string
            }[]
                           },
 "list_prescription_medications":
 { Args: { "p_limit"?: number }; Returns: {
              "dosage_form": string,"generic_name": string,"id": string,"is_controlled": boolean,"medicine_id": string,"name": string,"requires_prescription": boolean,"strength": string,"unit": string
            }[]
                           },
"list_providers":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"user_id": string
            }[]
                           },
"list_imaging_exams":
{ Args: { "p_include_inactive"?: boolean,"p_query"?: string }; Returns: {
              "body_part": string | null,"code": string,"currency": string,"id": string,"is_active": boolean,"modality": string,"name": string,"prep_instructions": string | null,"price_minor": number
            }[]
                           },
"list_radiology_orders":
{ Args: { "p_limit"?: number }; Returns: {
              "attachment_count": number,"body_part": string | null,"clinical_note": string | null,"created_at": string,"exam_id": string | null,"exam_name": string | null,"id": string,"modality": string | null,"ordered_by": string,"patient_id": string,"patient_mrn": string,"patient_name": string,"patient_prepared": boolean,"performed_at": string | null,"performed_by": string | null,"performed_by_name": string | null,"prep_instructions": string | null,"priority": string,"provider_name": string,"report": string | null,"report_findings": string | null,"report_finalized_at": string | null,"report_impression": string | null,"report_version": number,"scheduled_at": string | null,"status": string,"updated_at": string,"version": number
            }[]
                           },
"list_services":
{ Args: { "p_include_inactive"?: boolean,"p_query"?: string }; Returns: {
              "category": string,"code": string,"currency": string,"department": string,"description": string,"id": string,"is_active": boolean,"is_taxable": boolean,"name": string,"unit_price_minor": number,"updated_at": string,"version": number
            }[]
                           },
"list_visits":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_status"?: string }; Returns: {
              "appointment_id": string,"chief_complaint": string,"completed_at": string,"created_at": string,"id": string,"patient_id": string,"patient_mrn": string,"patient_name": string,"provider_id": string,"provider_name": string,"queue_position": number,"started_at": string,"status": string,"total_count": number
            }[]
                           },
 "log_patient_document_access":
{ Args: { "p_document_id": string }; Returns: undefined
                           },
"mark_clinical_document_printed":
{ Args: { "p_document_id": string }; Returns: {
              "clinical_summary": string | null,
"created_at": string,
"created_by": string | null,
"diagnosis": string | null,
"document_number": string,
"document_type": string,
"fit_status": string | null,
"hospital_id": string,
"id": string,
"issue_date": string,
"issued_at": string,
"notes": string | null,
"patient_id": string,
"print_count": number,
"printed_at": string | null,
"provider_id": string,
"provider_license": string | null,
"recommendations": string | null,
"referral_urgency": string | null,
"referred_specialty": string | null,
"referred_to": string | null,
"rest_days": number | null,
"status": string,
"updated_at": string,
"updated_by": string | null,
"valid_from": string | null,
"valid_until": string | null,
"version": number,
"visit_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "clinical_documents"
        isOneToOne: true
        isSetofReturn: false
      } },
"merge_patients":
{ Args: { "p_reason": string,"p_source_id": string,"p_target_id": string }; Returns: string
                           },
"pay_expense":
{ Args: { "p_expense_id": string }; Returns: undefined
                           },
"preload_hospital":
{ Args: { "p_code": string }; Returns: Json
                           },
"post_inpatient_bed_charges":
{ Args: { "p_admission_id": string }; Returns: number
                           },
 "prepare_prescription":
 { Args: { "p_prescription_id": string }; Returns: number
                           },
"receive_inventory_stock":
{ Args: { "p_batch_no": string,"p_cost_price_minor": number,"p_currency": string,"p_expiry_date": string,"p_item_id": string,"p_location_id": string,"p_notes"?: string,"p_quantity": number,"p_sale_price_minor": number }; Returns: string
                           },
"collect_lab_specimen":
{ Args: { "p_order_id": string,"p_override_reason"?: string,"p_sample_type"?: string }; Returns: string
                           },
"receive_lab_specimen":
{ Args: { "p_specimen_id": string }; Returns: boolean
                           },
"receive_pharmacy_stock":
{ Args: { "p_batch_no": string,"p_cost_price_minor": number,"p_currency": string,"p_expiry_date": string,"p_item_id": string,"p_notes"?: string,"p_quantity": number,"p_sale_price_minor": number }; Returns: string
                           },
"receive_purchase_order":
{ Args: { "p_lines": Json,"p_location_id"?: string,"p_notes"?: string,"p_purchase_order_id": string }; Returns: string
                           },
"reject_lab_specimen":
{ Args: { "p_reason": string,"p_specimen_id": string }; Returns: boolean
                           },
"record_inventory_movement":
{ Args: { "p_batch_id": string,"p_item_id": string,"p_location_id": string,"p_movement_type": string,"p_notes"?: string,"p_quantity": number }; Returns: string
                           },
"record_invoice_payment":
{ Args: { "p_amount_minor": number,"p_invoice_id": string,"p_payment_method": string,"p_reference"?: string }; Returns: string
                           },
"record_platform_audit_event":
{ Args: { "p_action": string,"p_details"?: Json,"p_hospital_id": string,"p_reason"?: string,"p_target_id": string,"p_target_table": string }; Returns: undefined
                           },
"record_split_payment":
{ Args: { "p_create_receipt"?: boolean,"p_invoice_id": string,"p_payments": Json }; Returns: Json
                           },
"record_inpatient_vitals":
{ Args: { "p_admission_id": string,"p_blood_pressure_diastolic"?: number,"p_blood_pressure_systolic"?: number,"p_height_cm"?: number,"p_heart_rate"?: number,"p_notes"?: string,"p_oxygen_saturation"?: number,"p_respiratory_rate"?: number,"p_temperature_c"?: number,"p_weight_kg"?: number }; Returns: string
                           },
"record_vitals":
{ Args: { "p_blood_pressure_diastolic"?: number,"p_blood_pressure_systolic"?: number,"p_heart_rate"?: number,"p_height_cm"?: number,"p_notes"?: string,"p_oxygen_saturation"?: number,"p_pain_score"?: number,"p_respiratory_rate"?: number,"p_temperature_c"?: number,"p_visit_id": string,"p_weight_kg"?: number }; Returns: {
              "bmi": number | null,
"blood_pressure_diastolic": number | null,
"blood_pressure_systolic": number | null,
"created_at": string,
"created_by": string | null,
"heart_rate": number | null,
"height_cm": number | null,
"hospital_id": string,
"id": string,
"notes": string | null,
"oxygen_saturation": number | null,
"pain_score": number | null,
"recorded_at": string,
"recorded_by": string,
"respiratory_rate": number | null,
"temperature_c": number | null,
"updated_at": string,
"updated_by": string | null,
"version": number,
"visit_id": string,
"weight_kg": number | null
            }
                          SetofOptions: {
        from: "*"
        to: "vitals"
        isOneToOne: true
        isSetofReturn: false
      } },
"refresh_all_dashboard_summaries":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"refresh_hospital_dashboard_summary":
{ Args: { "p_hospital_id": string }; Returns: undefined
                           },
"register_patient":
{ Args: { "p_address"?: string,"p_blood_group"?: string,"p_date_of_birth"?: string,"p_email"?: string,"p_full_name": string,"p_notes"?: string,"p_phone"?: string,"p_sex"?: string }; Returns: {
              "address": string | null,
"blood_group": string | null,
"created_at": string,
"created_by": string | null,
"date_of_birth": string | null,
"deleted_at": string | null,
"email": string | null,
"full_name": string,
"hospital_id": string,
"id": string,
"merged_into_id": string | null,
"mrn": string,
"notes": string | null,
"phone": string | null,
"sex": string,
"updated_at": string,
"updated_by": string | null,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "patients"
        isOneToOne: true
        isSetofReturn: false
      } },
"save_lab_result_by_test":
{ Args: { "p_flag_override"?: string,"p_item_id": string,"p_override_reason"?: string,"p_value": string }; Returns: string
                           },
"search_walk_in_customers":
{ Args: { "p_query"?: string }; Returns: {
              "created_at": string,"full_name": string,"id": string,"phone": string
            }[]
                           },
"set_appointment_status":
{ Args: { "p_appointment_id": string,"p_reason"?: string,"p_status": string }; Returns: boolean
                           },
"schedule_medication_administration":
{ Args: { "p_admission_id": string,"p_dose": string,"p_medicine_name": string,"p_notes"?: string,"p_route": string,"p_scheduled_at": string }; Returns: string
                           },
"set_hospital_modules":
{ Args: { "p_hospital_id": string,"p_modules": (string)[],"p_reason": string }; Returns: undefined
                           },
"set_hospital_status":
{ Args: { "p_hospital_id": string,"p_reason"?: string,"p_status": string }; Returns: undefined
                           },
"transfer_admission":
{ Args: { "p_admission_id": string,"p_reason": string,"p_to_bed_id": string }; Returns: undefined
                           },
"transfer_inventory_stock":
{ Args: { "p_batch_id": string,"p_from_location_id": string,"p_item_id": string,"p_notes"?: string,"p_quantity": number,"p_to_location_id": string }; Returns: undefined
                           },
"update_hospital":
{ Args: { "p_address": string,"p_country": string,"p_currency": string,"p_hospital_id": string,"p_name": string,"p_phone": string,"p_tax_rate": number,"p_timezone": string }; Returns: undefined
                           },
"update_lab_test":
{ Args: { "p_category": string,"p_critical_high"?: number,"p_critical_low"?: number,"p_id": string,"p_is_active"?: boolean,"p_name": string,"p_price_minor"?: number,"p_reference_high"?: number,"p_reference_low"?: number,"p_reference_text"?: string,"p_sample_type": string,"p_unit"?: string }; Returns: boolean
                           },
"verify_lab_order_with_policy":
{ Args: { "p_order_id": string }; Returns: number
                           },
"verify_lab_result":
{ Args: { "p_result_id": string,"p_verified"?: boolean }; Returns: boolean
                           },
"void_invoice":
{ Args: { "p_invoice_id": string,"p_reason": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {

          }
        },"public": {
          Enums: {

          }
        }
} as const
