
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "audit": {
          Tables: {
            "events": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_role": string | null,"after": Json | null,"before": Json | null,"hospital_id": string,"id": number,"occurred_at": string,"reason": string | null,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_role"?: string | null,"after"?: Json | null,"before"?: Json | null,"hospital_id": string,"id"?: never,"occurred_at"?: string,"reason"?: string | null,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_role"?: string | null,"after"?: Json | null,"before"?: Json | null,"hospital_id"?: string,"id"?: never,"occurred_at"?: string,"reason"?: string | null,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            [_ in never]: never
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"platform": {
          Tables: {
            "audit_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_role": string | null,"details": Json | null,"hospital_id": string | null,"id": number,"occurred_at": string,"reason": string | null,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_role"?: string | null,"details"?: Json | null,"hospital_id"?: string | null,"id"?: never,"occurred_at"?: string,"reason"?: string | null,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_role"?: string | null,"details"?: Json | null,"hospital_id"?: string | null,"id"?: never,"occurred_at"?: string,"reason"?: string | null,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            [_ in never]: never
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
                    "admitted_at": string,"bed_id": string,"created_at": string,"created_by": string | null,"discharge_note": string,"discharged_at": string | null,"hospital_id": string,"id": string,"updated_at": string,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admitted_at"?: string,"bed_id": string,"created_at"?: string,"created_by"?: string | null,"discharge_note"?: string,"discharged_at"?: string | null,"hospital_id": string,"id"?: string,"updated_at"?: string,"visit_id": string
                  }
                  Update: {
                    "admitted_at"?: string,"bed_id"?: string,"created_at"?: string,"created_by"?: string | null,"discharge_note"?: string,"discharged_at"?: string | null,"hospital_id"?: string,"id"?: string,"updated_at"?: string,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admissions_bed_fk"
      columns: ["bed_id","hospital_id"]
isOneToOne: false
      referencedRelation: "beds"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "admissions_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admissions_visit_fk"
      columns: ["visit_id","hospital_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"allergies": {
                  Row: {
                    "allergy": string,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"note": string,"patient_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allergy": string,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"note"?: string,"patient_id": string,"updated_at"?: string
                  }
                  Update: {
                    "allergy"?: string,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"note"?: string,"patient_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "allergies_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "allergies_patient_fk"
      columns: ["patient_id","hospital_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "appointment_date": string,"appointment_time": string | null,"created_at": string,"created_by": string | null,"department_id": string | null,"doctor_id": string,"fee_minor": number,"hospital_id": string,"id": string,"patient_id": string,"status": string,"token_number": number,"updated_at": string,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_date"?: string,"appointment_time"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"doctor_id": string,"fee_minor"?: number,"hospital_id": string,"id"?: string,"patient_id": string,"status"?: string,"token_number": number,"updated_at"?: string,"visit_id": string
                  }
                  Update: {
                    "appointment_date"?: string,"appointment_time"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"doctor_id"?: string,"fee_minor"?: number,"hospital_id"?: string,"id"?: string,"patient_id"?: string,"status"?: string,"token_number"?: number,"updated_at"?: string,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_department_fk"
      columns: ["department_id","hospital_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "appointments_doctor_fk"
      columns: ["doctor_id","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    },{
      foreignKeyName: "appointments_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_patient_fk"
      columns: ["patient_id","hospital_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "appointments_visit_fk"
      columns: ["visit_id","hospital_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"beds": {
                  Row: {
                    "bed_number": string,"created_at": string,"created_by": string | null,"daily_price_minor": number,"hospital_id": string,"id": string,"status": string,"updated_at": string,"ward_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bed_number": string,"created_at"?: string,"created_by"?: string | null,"daily_price_minor"?: number,"hospital_id": string,"id"?: string,"status"?: string,"updated_at"?: string,"ward_id": string
                  }
                  Update: {
                    "bed_number"?: string,"created_at"?: string,"created_by"?: string | null,"daily_price_minor"?: number,"hospital_id"?: string,"id"?: string,"status"?: string,"updated_at"?: string,"ward_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "beds_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "beds_ward_fk"
      columns: ["ward_id","hospital_id"]
isOneToOne: false
      referencedRelation: "wards"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"checkups": {
                  Row: {
                    "bp": string,"complaint": string,"created_at": string,"created_by": string | null,"diagnosis": string,"doctor_id": string,"examination": string,"follow_up_date": string | null,"history": string,"hospital_id": string,"id": string,"plan": string,"pulse": string,"temperature": string,"updated_at": string,"visit_id": string,"weight": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bp"?: string,"complaint"?: string,"created_at"?: string,"created_by"?: string | null,"diagnosis"?: string,"doctor_id": string,"examination"?: string,"follow_up_date"?: string | null,"history"?: string,"hospital_id": string,"id"?: string,"plan"?: string,"pulse"?: string,"temperature"?: string,"updated_at"?: string,"visit_id": string,"weight"?: string
                  }
                  Update: {
                    "bp"?: string,"complaint"?: string,"created_at"?: string,"created_by"?: string | null,"diagnosis"?: string,"doctor_id"?: string,"examination"?: string,"follow_up_date"?: string | null,"history"?: string,"hospital_id"?: string,"id"?: string,"plan"?: string,"pulse"?: string,"temperature"?: string,"updated_at"?: string,"visit_id"?: string,"weight"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkups_doctor_fk"
      columns: ["doctor_id","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    },{
      foreignKeyName: "checkups_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkups_visit_fk"
      columns: ["visit_id","hospital_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"name"?: string,"updated_at"?: string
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
                },"dispensations": {
                  Row: {
                    "batch_id": string | null,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"prescription_id": string,"prescription_item_id": string,"quantity": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"prescription_id": string,"prescription_item_id": string,"quantity": number,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"prescription_id"?: string,"prescription_item_id"?: string,"quantity"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dispensations_batch_fk"
      columns: ["batch_id","hospital_id"]
isOneToOne: false
      referencedRelation: "item_batches"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "dispensations_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensations_item_fk"
      columns: ["prescription_item_id","hospital_id"]
isOneToOne: false
      referencedRelation: "prescription_items"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "dispensations_prescription_fk"
      columns: ["prescription_id","hospital_id"]
isOneToOne: false
      referencedRelation: "prescriptions"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"doctor_profiles": {
                  Row: {
                    "consultation_fee_minor": number,"created_at": string,"created_by": string | null,"department_id": string | null,"hospital_id": string,"id": string,"license_no": string,"phone": string,"prescription_footer": string,"prescription_header": string,"print_language": string,"print_paper_size": string,"print_show_allergies": boolean,"print_show_complaint": boolean,"print_show_diagnosis": boolean,"print_show_examination": boolean,"print_show_history": boolean,"print_show_tests": boolean,"qualification_en": string,"qualification_local": string,"specialty_en": string,"specialty_local": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consultation_fee_minor"?: number,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"hospital_id": string,"id"?: string,"license_no"?: string,"phone"?: string,"prescription_footer"?: string,"prescription_header"?: string,"print_language"?: string,"print_paper_size"?: string,"print_show_allergies"?: boolean,"print_show_complaint"?: boolean,"print_show_diagnosis"?: boolean,"print_show_examination"?: boolean,"print_show_history"?: boolean,"print_show_tests"?: boolean,"qualification_en"?: string,"qualification_local"?: string,"specialty_en"?: string,"specialty_local"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "consultation_fee_minor"?: number,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"hospital_id"?: string,"id"?: string,"license_no"?: string,"phone"?: string,"prescription_footer"?: string,"prescription_header"?: string,"print_language"?: string,"print_paper_size"?: string,"print_show_allergies"?: boolean,"print_show_complaint"?: boolean,"print_show_diagnosis"?: boolean,"print_show_examination"?: boolean,"print_show_history"?: boolean,"print_show_tests"?: boolean,"qualification_en"?: string,"qualification_local"?: string,"specialty_en"?: string,"specialty_local"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "doctor_profiles_department_fk"
      columns: ["department_id","hospital_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "doctor_profiles_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "doctor_profiles_user_fk"
      columns: ["user_id","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    }
                  ]
                },"expense_categories": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_categories_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount_minor": number,"category_id": string,"created_at": string,"created_by": string | null,"description": string,"hospital_id": string,"id": string,"spent_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"category_id": string,"created_at"?: string,"created_by"?: string | null,"description": string,"hospital_id": string,"id"?: string,"spent_on"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"category_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"hospital_id"?: string,"id"?: string,"spent_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_category_fk"
      columns: ["category_id","hospital_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "expenses_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"hospital_counters": {
                  Row: {
                    "counter_key": string,"hospital_id": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "counter_key": string,"hospital_id": string,"value"?: number
                  }
                  Update: {
                    "counter_key"?: string,"hospital_id"?: string,"value"?: number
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
                },"hospital_settings": {
                  Row: {
                    "calendar": string,"created_at": string,"created_by": string | null,"hospital_id": string,"print_language": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar"?: string,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"print_language"?: string,"updated_at"?: string
                  }
                  Update: {
                    "calendar"?: string,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"print_language"?: string,"updated_at"?: string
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
                    "address": string,"code": string,"created_at": string,"currency": string,"has_ipd": boolean,"id": string,"logo_path": string | null,"name_en": string,"name_local": string,"phones": (string)[],"status": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"code": string,"created_at"?: string,"currency"?: string,"has_ipd"?: boolean,"id"?: string,"logo_path"?: string | null,"name_en": string,"name_local"?: string,"phones"?: (string)[],"status"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"code"?: string,"created_at"?: string,"currency"?: string,"has_ipd"?: boolean,"id"?: string,"logo_path"?: string | null,"name_en"?: string,"name_local"?: string,"phones"?: (string)[],"status"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"invoice_lines": {
                  Row: {
                    "category": string,"created_at": string,"created_by": string | null,"description": string,"hospital_id": string,"id": string,"invoice_id": string,"line_total_minor": number,"quantity": number,"unit_price_minor": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"created_by"?: string | null,"description": string,"hospital_id": string,"id"?: string,"invoice_id": string,"line_total_minor": number,"quantity": number,"unit_price_minor": number,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"hospital_id"?: string,"id"?: string,"invoice_id"?: string,"line_total_minor"?: number,"quantity"?: number,"unit_price_minor"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_lines_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_lines_invoice_fk"
      columns: ["invoice_id","hospital_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "bill_no": string,"cancel_reason": string,"cancelled_at": string | null,"cancelled_by": string | null,"category": string,"created_at": string,"created_by": string | null,"discount_approved_by": string | null,"discount_minor": number,"discount_reason": string,"hospital_id": string,"id": string,"paid_minor": number,"patient_id": string | null,"status": string,"total_minor": number,"updated_at": string,"visit_id": string | null,"walk_in_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bill_no": string,"cancel_reason"?: string,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"category": string,"created_at"?: string,"created_by"?: string | null,"discount_approved_by"?: string | null,"discount_minor"?: number,"discount_reason"?: string,"hospital_id": string,"id"?: string,"paid_minor"?: number,"patient_id"?: string | null,"status"?: string,"total_minor"?: number,"updated_at"?: string,"visit_id"?: string | null,"walk_in_name"?: string
                  }
                  Update: {
                    "bill_no"?: string,"cancel_reason"?: string,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"category"?: string,"created_at"?: string,"created_by"?: string | null,"discount_approved_by"?: string | null,"discount_minor"?: number,"discount_reason"?: string,"hospital_id"?: string,"id"?: string,"paid_minor"?: number,"patient_id"?: string | null,"status"?: string,"total_minor"?: number,"updated_at"?: string,"visit_id"?: string | null,"walk_in_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_cancelled_by_fk"
      columns: ["cancelled_by","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    },{
      foreignKeyName: "invoices_discount_approver_fk"
      columns: ["discount_approved_by","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    },{
      foreignKeyName: "invoices_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_patient_fk"
      columns: ["patient_id","hospital_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "invoices_visit_fk"
      columns: ["visit_id","hospital_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"item_batches": {
                  Row: {
                    "created_at": string,"created_by": string | null,"expiry_date": string,"hospital_id": string,"id": string,"item_id": string,"purchase_price_minor": number,"quantity": number,"supplier_name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"expiry_date": string,"hospital_id": string,"id"?: string,"item_id": string,"purchase_price_minor"?: number,"quantity"?: number,"supplier_name"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"expiry_date"?: string,"hospital_id"?: string,"id"?: string,"item_id"?: string,"purchase_price_minor"?: number,"quantity"?: number,"supplier_name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_batches_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_batches_item_fk"
      columns: ["item_id","hospital_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"items": {
                  Row: {
                    "brand_name": string,"created_at": string,"created_by": string | null,"form": string,"generic_name": string,"hospital_id": string,"id": string,"low_stock_level": number,"sale_price_minor": number,"strength": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_name": string,"created_at"?: string,"created_by"?: string | null,"form"?: string,"generic_name"?: string,"hospital_id": string,"id"?: string,"low_stock_level"?: number,"sale_price_minor"?: number,"strength"?: string,"updated_at"?: string
                  }
                  Update: {
                    "brand_name"?: string,"created_at"?: string,"created_by"?: string | null,"form"?: string,"generic_name"?: string,"hospital_id"?: string,"id"?: string,"low_stock_level"?: number,"sale_price_minor"?: number,"strength"?: string,"updated_at"?: string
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
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"lab_order_id": string,"result": string,"result_at": string | null,"result_by": string | null,"status": string,"test_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"lab_order_id": string,"result"?: string,"result_at"?: string | null,"result_by"?: string | null,"status"?: string,"test_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"lab_order_id"?: string,"result"?: string,"result_at"?: string | null,"result_by"?: string | null,"status"?: string,"test_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_order_items_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_order_items_order_fk"
      columns: ["lab_order_id","hospital_id"]
isOneToOne: false
      referencedRelation: "lab_orders"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "lab_order_items_test_fk"
      columns: ["test_id","hospital_id"]
isOneToOne: false
      referencedRelation: "lab_tests"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"lab_orders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"doctor_id": string | null,"hospital_id": string,"id": string,"invoice_id": string | null,"patient_id": string | null,"status": string,"updated_at": string,"visit_id": string | null,"walk_in_age": number | null,"walk_in_name": string,"walk_in_sex": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"doctor_id"?: string | null,"hospital_id": string,"id"?: string,"invoice_id"?: string | null,"patient_id"?: string | null,"status"?: string,"updated_at"?: string,"visit_id"?: string | null,"walk_in_age"?: number | null,"walk_in_name"?: string,"walk_in_sex"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"doctor_id"?: string | null,"hospital_id"?: string,"id"?: string,"invoice_id"?: string | null,"patient_id"?: string | null,"status"?: string,"updated_at"?: string,"visit_id"?: string | null,"walk_in_age"?: number | null,"walk_in_name"?: string,"walk_in_sex"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_orders_doctor_fk"
      columns: ["doctor_id","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    },{
      foreignKeyName: "lab_orders_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_orders_invoice_fk"
      columns: ["invoice_id","hospital_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "lab_orders_patient_fk"
      columns: ["patient_id","hospital_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "lab_orders_visit_fk"
      columns: ["visit_id","hospital_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"lab_tests": {
                  Row: {
                    "category": string,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"name": string,"normal_range": string,"price_minor": number,"unit": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"name": string,"normal_range"?: string,"price_minor"?: number,"unit"?: string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"name"?: string,"normal_range"?: string,"price_minor"?: number,"unit"?: string,"updated_at"?: string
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
                },"patients": {
                  Row: {
                    "address": string,"age_years": number,"created_at": string,"created_by": string | null,"father_name": string,"full_name": string,"hospital_id": string,"id": string,"mrn": string,"phone": string,"sex": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"age_years": number,"created_at"?: string,"created_by"?: string | null,"father_name"?: string,"full_name": string,"hospital_id": string,"id"?: string,"mrn": string,"phone"?: string,"sex": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"age_years"?: number,"created_at"?: string,"created_by"?: string | null,"father_name"?: string,"full_name"?: string,"hospital_id"?: string,"id"?: string,"mrn"?: string,"phone"?: string,"sex"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "patients_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_minor": number,"cashier_id": string,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"invoice_id": string,"paid_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"cashier_id": string,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"invoice_id": string,"paid_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"cashier_id"?: string,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"invoice_id"?: string,"paid_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_cashier_fk"
      columns: ["cashier_id","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    },{
      foreignKeyName: "payments_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_invoice_fk"
      columns: ["invoice_id","hospital_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"pharmacy_sale_items": {
                  Row: {
                    "batch_id": string | null,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"item_id": string,"line_total_minor": number,"quantity": number,"sale_id": string,"unit_price_minor": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"item_id": string,"line_total_minor": number,"quantity": number,"sale_id": string,"unit_price_minor": number,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"item_id"?: string,"line_total_minor"?: number,"quantity"?: number,"sale_id"?: string,"unit_price_minor"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pharmacy_sale_items_batch_fk"
      columns: ["batch_id","hospital_id"]
isOneToOne: false
      referencedRelation: "item_batches"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "pharmacy_sale_items_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pharmacy_sale_items_item_fk"
      columns: ["item_id","hospital_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "pharmacy_sale_items_sale_fk"
      columns: ["sale_id","hospital_id"]
isOneToOne: false
      referencedRelation: "pharmacy_sales"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"pharmacy_sales": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"invoice_id": string | null,"patient_id": string | null,"status": string,"updated_at": string,"walk_in_name": string,"walk_in_phone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"invoice_id"?: string | null,"patient_id"?: string | null,"status"?: string,"updated_at"?: string,"walk_in_name"?: string,"walk_in_phone"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"invoice_id"?: string | null,"patient_id"?: string | null,"status"?: string,"updated_at"?: string,"walk_in_name"?: string,"walk_in_phone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pharmacy_sales_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pharmacy_sales_invoice_fk"
      columns: ["invoice_id","hospital_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "pharmacy_sales_patient_fk"
      columns: ["patient_id","hospital_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"prescription_items": {
                  Row: {
                    "created_at": string,"created_by": string | null,"days": number,"dose": string,"frequency": string,"hospital_id": string,"id": string,"instruction": string,"medicine_id": string | null,"medicine_name": string,"prescription_id": string,"quantity": number,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"days"?: number,"dose": string,"frequency": string,"hospital_id": string,"id"?: string,"instruction"?: string,"medicine_id"?: string | null,"medicine_name"?: string,"prescription_id": string,"quantity": number,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"days"?: number,"dose"?: string,"frequency"?: string,"hospital_id"?: string,"id"?: string,"instruction"?: string,"medicine_id"?: string | null,"medicine_name"?: string,"prescription_id"?: string,"quantity"?: number,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescription_items_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescription_items_medicine_fk"
      columns: ["medicine_id","hospital_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "prescription_items_prescription_fk"
      columns: ["prescription_id","hospital_id"]
isOneToOne: false
      referencedRelation: "prescriptions"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"prescriptions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"doctor_id": string,"hospital_id": string,"id": string,"invoice_id": string | null,"patient_id": string,"status": string,"updated_at": string,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"doctor_id": string,"hospital_id": string,"id"?: string,"invoice_id"?: string | null,"patient_id": string,"status"?: string,"updated_at"?: string,"visit_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"doctor_id"?: string,"hospital_id"?: string,"id"?: string,"invoice_id"?: string | null,"patient_id"?: string,"status"?: string,"updated_at"?: string,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescriptions_doctor_fk"
      columns: ["doctor_id","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    },{
      foreignKeyName: "prescriptions_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_invoice_fk"
      columns: ["invoice_id","hospital_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "prescriptions_patient_fk"
      columns: ["patient_id","hospital_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "prescriptions_visit_fk"
      columns: ["visit_id","hospital_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"full_name": string,"hospital_id": string | null,"is_active": boolean,"must_change_password": boolean,"role": string,"updated_at": string,"user_id": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"full_name": string,"hospital_id"?: string | null,"is_active"?: boolean,"must_change_password"?: boolean,"role": string,"updated_at"?: string,"user_id": string,"username": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"full_name"?: string,"hospital_id"?: string | null,"is_active"?: boolean,"must_change_password"?: boolean,"role"?: string,"updated_at"?: string,"user_id"?: string,"username"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"refunds": {
                  Row: {
                    "amount_minor": number,"approved_at": string | null,"approved_by": string | null,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"invoice_id": string,"payment_id": string | null,"reason": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"invoice_id": string,"payment_id"?: string | null,"reason": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"invoice_id"?: string,"payment_id"?: string | null,"reason"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_approver_fk"
      columns: ["approved_by","hospital_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id","hospital_id"]
    },{
      foreignKeyName: "refunds_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_invoice_fk"
      columns: ["invoice_id","hospital_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "refunds_payment_fk"
      columns: ["payment_id","hospital_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"services": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"name": string,"price_minor": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"name": string,"price_minor"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"name"?: string,"price_minor"?: number,"updated_at"?: string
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
                },"stock_movements": {
                  Row: {
                    "batch_id": string | null,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"item_id": string,"movement_type": string,"note": string,"quantity_change": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"item_id": string,"movement_type": string,"note"?: string,"quantity_change": number,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"item_id"?: string,"movement_type"?: string,"note"?: string,"quantity_change"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_batch_fk"
      columns: ["batch_id","hospital_id"]
isOneToOne: false
      referencedRelation: "item_batches"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "stock_movements_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_item_fk"
      columns: ["item_id","hospital_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"visits": {
                  Row: {
                    "closed_at": string | null,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"opened_at": string,"patient_id": string,"status": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"opened_at"?: string,"patient_id": string,"status"?: string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"opened_at"?: string,"patient_id"?: string,"status"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visits_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_patient_fk"
      columns: ["patient_id","hospital_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","hospital_id"]
    }
                  ]
                },"ward_notes": {
                  Row: {
                    "admission_id": string,"created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"note": string,"note_date": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id": string,"created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"note": string,"note_date"?: string,"updated_at"?: string
                  }
                  Update: {
                    "admission_id"?: string,"created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"note"?: string,"note_date"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ward_notes_admission_fk"
      columns: ["admission_id","hospital_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id","hospital_id"]
    },{
      foreignKeyName: "ward_notes_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    }
                  ]
                },"wards": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hospital_id": string,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id": string,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hospital_id"?: string,"id"?: string,"name"?: string,"updated_at"?: string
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
          }
          Views: {
            "hospital_audit_events": {
              Row: {
                "action": string,"actor_id": string | null,"actor_role": string | null,"after": Json | null,"before": Json | null,"hospital_id": string,"id": number,"occurred_at": string,"reason": string | null,"record_id": string | null,"table_name": string
              }
              Insert: {
                "action": string,"actor_id"?: string | null,"actor_role"?: string | null,"after"?: Json | null,"before"?: Json | null,"hospital_id": string,"id"?: never,"occurred_at"?: string,"reason"?: string | null,"record_id"?: string | null,"table_name": string
              }
              Update: {
                "action"?: string,"actor_id"?: string | null,"actor_role"?: string | null,"after"?: Json | null,"before"?: Json | null,"hospital_id"?: string,"id"?: never,"occurred_at"?: string,"reason"?: string | null,"record_id"?: string | null,"table_name"?: string
              }
              Relationships: []
            },
            "platform_audit_events": {
              Row: {
                "action": string,"actor_id": string | null,"actor_role": string | null,"details": Json | null,"hospital_id": string | null,"id": number,"occurred_at": string,"reason": string | null,"record_id": string | null,"table_name": string
              }
              Insert: {
                "action": string,"actor_id"?: string | null,"actor_role"?: string | null,"details"?: Json | null,"hospital_id"?: string | null,"id"?: never,"occurred_at"?: string,"reason"?: string | null,"record_id"?: string | null,"table_name": string
              }
              Update: {
                "action"?: string,"actor_id"?: string | null,"actor_role"?: string | null,"details"?: Json | null,"hospital_id"?: string | null,"id"?: never,"occurred_at"?: string,"reason"?: string | null,"record_id"?: string | null,"table_name"?: string
              }
              Relationships: []
            }
          }
          Functions: {
            "admit_patient_to_bed":
{ Args: { "p_actor_user_id": string; "p_bed_id": string; "p_hospital_id": string; "p_visit_id": string }; Returns: Json
                           },
"collect_invoice_payment":
{ Args: { "p_actor_user_id": string; "p_amount_minor": number; "p_hospital_id": string; "p_invoice_id": string }; Returns: Json
                           },
"current_user_access":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"custom_access_token_hook":
{ Args: { "event": Json }; Returns: Json
                           },
"dispense_prescription_stock":
{ Args: { "p_actor_user_id": string; "p_hospital_id": string; "p_prescription_id": string; "p_today": string }; Returns: Json
                           },
"handover_walk_in_sale":
{ Args: { "p_actor_user_id": string; "p_hospital_id": string; "p_sale_id": string; "p_today": string }; Returns: Json
                           },
"preload_hospital":
{ Args: { "p_code": string }; Returns: Json
                           },
"receive_stock_batch":
{ Args: { "p_actor_user_id": string; "p_expiry_date": string; "p_hospital_id": string; "p_item_id": string; "p_purchase_price_minor": number; "p_quantity": number; "p_supplier_name": string }; Returns: Json
                           },
"release_admission_bed":
{ Args: { "p_actor_user_id": string; "p_admission_id": string; "p_discharge_note": string; "p_hospital_id": string }; Returns: Json
                           },
"transfer_admission_bed":
{ Args: { "p_actor_user_id": string; "p_admission_id": string; "p_hospital_id": string; "p_new_bed_id": string }; Returns: Json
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
  "audit": {
          Enums: {
            
          }
        },"platform": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
