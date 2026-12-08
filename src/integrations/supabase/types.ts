export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          company_id: string | null
          created_at: string
          details: Json | null
          entity: string
          entity_id: string | null
          id: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id?: string | null
          created_at?: string
          details?: Json | null
          entity: string
          entity_id?: string | null
          id?: number
          user_id?: string | null
        }
        Update: {
          action?: string
          company_id?: string | null
          created_at?: string
          details?: Json | null
          entity?: string
          entity_id?: string | null
          id?: number
          user_id?: string | null
        }
        Relationships: []
      }
      authorization_requests: {
        Row: {
          amount: number | null
          company_id: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          payload: NonNullable<Json>
          reason: string
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["auth_status"]
          store_id: string | null
          type: Database["public"]["Enums"]["auth_type"]
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          company_id: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          payload?: NonNullable<Json>
          reason: string
          requested_at?: string
          requested_by: string
          status?: Database["public"]["Enums"]["auth_status"]
          store_id?: string | null
          type: Database["public"]["Enums"]["auth_type"]
          used_at?: string | null
        }
        Update: {
          amount?: number | null
          company_id?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          payload?: NonNullable<Json>
          reason?: string
          requested_at?: string
          requested_by?: string
          status?: Database["public"]["Enums"]["auth_status"]
          store_id?: string | null
          type?: Database["public"]["Enums"]["auth_type"]
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "authorization_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authorization_requests_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      business_segments: {
        Row: {
          category: string
          family: string
          features: NonNullable<Json>
          id: string
          labels: NonNullable<Json>
          name: string
        }
        ComputedFields: never
        Insert: {
          category: string
          family: string
          features?: NonNullable<Json>
          id: string
          labels?: NonNullable<Json>
          name: string
        }
        Update: {
          category?: string
          family?: string
          features?: NonNullable<Json>
          id?: string
          labels?: NonNullable<Json>
          name?: string
        }
        Relationships: []
      }
      cash_movements: {
        Row: {
          amount: number
          company_id: string
          created_at: string
          created_by: string
          id: string
          reason: string | null
          session_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          company_id: string
          created_at?: string
          created_by: string
          id?: string
          reason?: string | null
          session_id: string
          type: string
        }
        Update: {
          amount?: number
          company_id?: string
          created_at?: string
          created_by?: string
          id?: string
          reason?: string | null
          session_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_movements_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_registers: {
        Row: {
          active: boolean
          company_id: string
          id: string
          name: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          id?: string
          name: string
          store_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: string
          name?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_registers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_registers_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_sessions: {
        Row: {
          closed_at: string | null
          company_id: string
          declared_amount: number | null
          difference: number | null
          expected_amount: number | null
          id: string
          opened_at: string
          opening_amount: number
          operator_id: string
          register_id: string
          status: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          company_id: string
          declared_amount?: number | null
          difference?: number | null
          expected_amount?: number | null
          id?: string
          opened_at?: string
          opening_amount: number
          operator_id: string
          register_id: string
          status?: string
          store_id: string
        }
        Update: {
          closed_at?: string | null
          company_id?: string
          declared_amount?: number | null
          difference?: number | null
          expected_amount?: number | null
          id?: string
          opened_at?: string
          opening_amount?: number
          operator_id?: string
          register_id?: string
          status?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_sessions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sessions_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "cash_registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sessions_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          company_id: string
          id: string
          name: string
          parent_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          id?: string
          name: string
          parent_id?: string | null
        }
        Update: {
          company_id?: string
          id?: string
          name?: string
          parent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_records: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          customer_id: string | null
          details: NonNullable<Json>
          ends_at: string | null
          id: string
          kind: string
          name: string
          professional_id: string | null
          starts_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string
          customer_id?: string | null
          details?: NonNullable<Json>
          ends_at?: string | null
          id?: string
          kind: string
          name: string
          professional_id?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          customer_id?: string | null
          details?: NonNullable<Json>
          ends_at?: string | null
          id?: string
          kind?: string
          name?: string
          professional_id?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_records_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_records_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "commercial_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_records_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "commercial_records"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          cnpj: string | null
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          cnpj?: string | null
          created_at?: string
          created_by: string
          id?: string
          name: string
        }
        Update: {
          cnpj?: string | null
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      company_business_profiles: {
        Row: {
          company_id: string
          custom_name: string | null
          feature_overrides: NonNullable<Json>
          label_overrides: NonNullable<Json>
          segment_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          custom_name?: string | null
          feature_overrides?: NonNullable<Json>
          label_overrides?: NonNullable<Json>
          segment_id?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          custom_name?: string | null
          feature_overrides?: NonNullable<Json>
          label_overrides?: NonNullable<Json>
          segment_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_business_profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_business_profiles_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "business_segments"
            referencedColumns: ["id"]
          },
        ]
      }
      company_finance_settings: {
        Row: {
          company_id: string
          default_tax_percent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          default_tax_percent?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          default_tax_percent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_finance_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_receipts: {
        Row: {
          company_id: string
          debt_id: string
          id: string
          interest: number
          late_fee: number
          method: string
          note: string
          principal: number
          received_at: string
          received_by: string
          total: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          debt_id: string
          id?: string
          interest: number
          late_fee: number
          method: string
          note: string
          principal: number
          received_at?: string
          received_by: string
          total: number
        }
        Update: {
          company_id?: string
          debt_id?: string
          id?: string
          interest?: number
          late_fee?: number
          method?: string
          note?: string
          principal?: number
          received_at?: string
          received_by?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "credit_receipts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_receipts_debt_id_fkey"
            columns: ["debt_id"]
            isOneToOne: true
            referencedRelation: "credit_receivables"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_receivables: {
        Row: {
          company_id: string
          created_at: string
          customer_id: string
          daily_interest_percent: number
          due_date: string
          grace_days: number
          id: string
          late_fee_percent: number
          paid_at: string | null
          paid_total: number | null
          principal: number
          sale_id: string
          status: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          customer_id: string
          daily_interest_percent?: number
          due_date: string
          grace_days?: number
          id?: string
          late_fee_percent?: number
          paid_at?: string | null
          paid_total?: number | null
          principal: number
          sale_id: string
          status?: string
          store_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          customer_id?: string
          daily_interest_percent?: number
          due_date?: string
          grace_days?: number
          id?: string
          late_fee_percent?: number
          paid_at?: string | null
          paid_total?: number | null
          principal?: number
          sale_id?: string
          status?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_receivables_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_receivables_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "commercial_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_receivables_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: true
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_receivables_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_portal_links: {
        Row: {
          company_id: string
          customer_id: string
          email: string
          expires_at: string | null
          invitation_hash: string | null
          linked_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          customer_id: string
          email: string
          expires_at?: string | null
          invitation_hash?: string | null
          linked_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string
          customer_id?: string
          email?: string
          expires_at?: string | null
          invitation_hash?: string | null
          linked_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_portal_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_portal_links_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "commercial_records"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          email: string
          id: string
          internal_code: string | null
          job_title: string | null
          name: string
          phone: string | null
          store_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          created_at?: string
          email: string
          id?: string
          internal_code?: string | null
          job_title?: string | null
          name: string
          phone?: string | null
          store_id?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          email?: string
          id?: string
          internal_code?: string | null
          job_title?: string | null
          name?: string
          phone?: string | null
          store_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      incoming_invoice_events: {
        Row: {
          action: string
          company_id: string
          created_at: string
          details: NonNullable<Json>
          id: number
          invoice_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          invoice_id: string
          user_id?: string | null
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          invoice_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "incoming_invoice_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incoming_invoice_events_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "incoming_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      incoming_invoice_items: {
        Row: {
          barcode: string | null
          cfop: string | null
          check_status: string
          checked_at: string | null
          checked_by: string | null
          code: string | null
          company_id: string
          description: string
          discount: number
          entered_qty: number | null
          id: string
          invoice_id: string
          line: number
          ncm: string | null
          note: string | null
          photo_paths: string[]
          product_id: string | null
          quantity: number
          received_qty: number | null
          taxes: NonNullable<Json>
          total: number
          unit: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          cfop?: string | null
          check_status?: string
          checked_at?: string | null
          checked_by?: string | null
          code?: string | null
          company_id: string
          description: string
          discount?: number
          entered_qty?: number | null
          id?: string
          invoice_id: string
          line: number
          ncm?: string | null
          note?: string | null
          photo_paths?: string[]
          product_id?: string | null
          quantity: number
          received_qty?: number | null
          taxes?: NonNullable<Json>
          total?: number
          unit?: string | null
          unit_price?: number
        }
        Update: {
          barcode?: string | null
          cfop?: string | null
          check_status?: string
          checked_at?: string | null
          checked_by?: string | null
          code?: string | null
          company_id?: string
          description?: string
          discount?: number
          entered_qty?: number | null
          id?: string
          invoice_id?: string
          line?: number
          ncm?: string | null
          note?: string | null
          photo_paths?: string[]
          product_id?: string | null
          quantity?: number
          received_qty?: number | null
          taxes?: NonNullable<Json>
          total?: number
          unit?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "incoming_invoice_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incoming_invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "incoming_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incoming_invoice_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      incoming_invoices: {
        Row: {
          access_key: string
          approved_at: string | null
          approved_by: string | null
          company_id: string
          conference_finished_at: string | null
          conference_started_at: string | null
          conference_status: string
          created_at: string
          created_by: string
          fiscal_status: string
          id: string
          issued_at: string | null
          items_count: number
          number: string
          protocol: string | null
          received_at: string
          recipient_cnpj: string | null
          series: string | null
          source: string
          stock_status: string
          store_id: string
          supplier_cnpj: string | null
          supplier_id: string | null
          supplier_name: string
          total: number
          xml: string
        }
        ComputedFields: never
        Insert: {
          access_key: string
          approved_at?: string | null
          approved_by?: string | null
          company_id: string
          conference_finished_at?: string | null
          conference_started_at?: string | null
          conference_status?: string
          created_at?: string
          created_by: string
          fiscal_status?: string
          id?: string
          issued_at?: string | null
          items_count?: number
          number: string
          protocol?: string | null
          received_at?: string
          recipient_cnpj?: string | null
          series?: string | null
          source?: string
          stock_status?: string
          store_id: string
          supplier_cnpj?: string | null
          supplier_id?: string | null
          supplier_name: string
          total?: number
          xml: string
        }
        Update: {
          access_key?: string
          approved_at?: string | null
          approved_by?: string | null
          company_id?: string
          conference_finished_at?: string | null
          conference_started_at?: string | null
          conference_status?: string
          created_at?: string
          created_by?: string
          fiscal_status?: string
          id?: string
          issued_at?: string | null
          items_count?: number
          number?: string
          protocol?: string | null
          received_at?: string
          recipient_cnpj?: string | null
          series?: string | null
          source?: string
          stock_status?: string
          store_id?: string
          supplier_cnpj?: string | null
          supplier_id?: string | null
          supplier_name?: string
          total?: number
          xml?: string
        }
        Relationships: [
          {
            foreignKeyName: "incoming_invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incoming_invoices_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incoming_invoices_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_count_flags: {
        Row: {
          barcode: string | null
          company_id: string
          count_id: string
          created_at: string
          created_by: string
          id: string
          kind: string
          note: string
          product_id: string | null
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          company_id: string
          count_id: string
          created_at?: string
          created_by: string
          id?: string
          kind: string
          note: string
          product_id?: string | null
        }
        Update: {
          barcode?: string | null
          company_id?: string
          count_id?: string
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          note?: string
          product_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_count_flags_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_flags_count_id_fkey"
            columns: ["count_id"]
            isOneToOne: false
            referencedRelation: "inventory_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_flags_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_count_items: {
        Row: {
          company_id: string
          count_id: string
          counted_at: string
          counted_by: string
          counted_qty: number
          expected_qty: number | null
          id: string
          note: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          count_id: string
          counted_at?: string
          counted_by: string
          counted_qty: number
          expected_qty?: number | null
          id?: string
          note?: string | null
          product_id: string
        }
        Update: {
          company_id?: string
          count_id?: string
          counted_at?: string
          counted_by?: string
          counted_qty?: number
          expected_qty?: number | null
          id?: string
          note?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_count_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_count_id_fkey"
            columns: ["count_id"]
            isOneToOne: false
            referencedRelation: "inventory_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_counts: {
        Row: {
          authorization_id: string | null
          company_id: string
          created_at: string
          created_by: string
          id: string
          name: string
          status: string
          store_id: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          authorization_id?: string | null
          company_id: string
          created_at?: string
          created_by: string
          id?: string
          name: string
          status?: string
          store_id: string
          submitted_at?: string | null
        }
        Update: {
          authorization_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          status?: string
          store_id?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_counts_authorization_id_fkey"
            columns: ["authorization_id"]
            isOneToOne: false
            referencedRelation: "authorization_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_counts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_counts_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_accounts: {
        Row: {
          account_label: string | null
          active: boolean
          company_id: string
          created_at: string
          display_name: string
          environment: string
          id: string
          is_default: boolean
          methods: string[]
          provider: string
          receiving_account: string | null
          status: string
          status_detail: string | null
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_label?: string | null
          active?: boolean
          company_id: string
          created_at?: string
          display_name: string
          environment?: string
          id?: string
          is_default?: boolean
          methods?: string[]
          provider: string
          receiving_account?: string | null
          status?: string
          status_detail?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          account_label?: string | null
          active?: boolean
          company_id?: string
          created_at?: string
          display_name?: string
          environment?: string
          id?: string
          is_default?: boolean
          methods?: string[]
          provider?: string
          receiving_account?: string | null
          status?: string
          status_detail?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_credentials: {
        Row: {
          access_token: string
          account_id: string
          client_id: string
          company_id: string
          merchant_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          account_id: string
          client_id: string
          company_id: string
          merchant_code?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string
          account_id?: string
          client_id?: string
          company_id?: string
          merchant_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_credentials_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "payment_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_credentials_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_fees: {
        Row: {
          account_id: string
          anticipation_percent: number | null
          company_id: string
          fixed_amount: number
          id: string
          installments: number
          method: string
          percent: number
          settlement_days: number
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          anticipation_percent?: number | null
          company_id: string
          fixed_amount?: number
          id?: string
          installments?: number
          method: string
          percent: number
          settlement_days?: number
          source?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          anticipation_percent?: number | null
          company_id?: string
          fixed_amount?: number
          id?: string
          installments?: number
          method?: string
          percent?: number
          settlement_days?: number
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_fees_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "payment_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_fees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_operator_access: {
        Row: {
          account_id: string
          company_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          company_id: string
          user_id: string
        }
        Update: {
          account_id?: string
          company_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_operator_access_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "payment_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_operator_access_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_settlements: {
        Row: {
          account_id: string
          company_id: string
          destination: string | null
          expected_date: string | null
          fee_amount: number
          gross_amount: number
          id: string
          net_amount: number
          provider_reference: string | null
          settled_date: string | null
          status: string
          transaction_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          company_id: string
          destination?: string | null
          expected_date?: string | null
          fee_amount?: number
          gross_amount: number
          id?: string
          net_amount: number
          provider_reference?: string | null
          settled_date?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          company_id?: string
          destination?: string | null
          expected_date?: string | null
          fee_amount?: number
          gross_amount?: number
          id?: string
          net_amount?: number
          provider_reference?: string | null
          settled_date?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_settlements_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "payment_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_settlements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_settlements_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "payment_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_terminals: {
        Row: {
          account_id: string
          active: boolean
          company_id: string
          created_at: string
          id: string
          label: string | null
          logical_number: string | null
          model: string | null
          serial_number: string
          source: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          active?: boolean
          company_id: string
          created_at?: string
          id?: string
          label?: string | null
          logical_number?: string | null
          model?: string | null
          serial_number: string
          source?: string
        }
        Update: {
          account_id?: string
          active?: boolean
          company_id?: string
          created_at?: string
          id?: string
          label?: string | null
          logical_number?: string | null
          model?: string | null
          serial_number?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_terminals_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "payment_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_terminals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_transactions: {
        Row: {
          account_id: string
          amount: number
          company_id: string
          confirmed_at: string | null
          created_at: string
          environment: string
          fee_amount: number | null
          id: string
          idempotency_key: string
          installments: number
          method: string
          net_amount: number | null
          operator_id: string
          provider_reference: string | null
          sale_id: string | null
          sale_token: string | null
          session_id: string | null
          status: string
          terminal_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          company_id: string
          confirmed_at?: string | null
          created_at?: string
          environment: string
          fee_amount?: number | null
          id?: string
          idempotency_key: string
          installments?: number
          method: string
          net_amount?: number | null
          operator_id: string
          provider_reference?: string | null
          sale_id?: string | null
          sale_token?: string | null
          session_id?: string | null
          status?: string
          terminal_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          amount?: number
          company_id?: string
          confirmed_at?: string | null
          created_at?: string
          environment?: string
          fee_amount?: number | null
          id?: string
          idempotency_key?: string
          installments?: number
          method?: string
          net_amount?: number | null
          operator_id?: string
          provider_reference?: string | null
          sale_id?: string | null
          sale_token?: string | null
          session_id?: string | null
          status?: string
          terminal_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "payment_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_carts: {
        Row: {
          commercial_context: NonNullable<Json>
          company_id: string
          discount: number
          items: NonNullable<Json>
          last_seen_at: string | null
          operator_id: string
          payments: NonNullable<Json>
          revision: number
          sale_token: string
          session_id: string
          stage: string
          surcharge: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commercial_context?: NonNullable<Json>
          company_id: string
          discount?: number
          items?: NonNullable<Json>
          last_seen_at?: string | null
          operator_id: string
          payments?: NonNullable<Json>
          revision?: number
          sale_token?: string
          session_id: string
          stage?: string
          surcharge?: number
          updated_at?: string
        }
        Update: {
          commercial_context?: NonNullable<Json>
          company_id?: string
          discount?: number
          items?: NonNullable<Json>
          last_seen_at?: string | null
          operator_id?: string
          payments?: NonNullable<Json>
          revision?: number
          sale_token?: string
          session_id?: string
          stage?: string
          surcharge?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_carts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_carts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_events: {
        Row: {
          action: string
          company_id: string
          created_at: string
          details: NonNullable<Json>
          id: number
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          session_id: string
          user_id: string
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_requests: {
        Row: {
          action: string
          authorized_payload: Json | null
          clarification: string | null
          company_id: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          operator_reply: string | null
          payload: NonNullable<Json>
          reason: string
          requested_at: string
          requested_by: string
          revision: number
          sale_token: string
          session_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          action: string
          authorized_payload?: Json | null
          clarification?: string | null
          company_id: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          operator_reply?: string | null
          payload: NonNullable<Json>
          reason: string
          requested_at?: string
          requested_by: string
          revision: number
          sale_token: string
          session_id: string
          status?: string
        }
        Update: {
          action?: string
          authorized_payload?: Json | null
          clarification?: string | null
          company_id?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          operator_reply?: string | null
          payload?: NonNullable<Json>
          reason?: string
          requested_at?: string
          requested_by?: string
          revision?: number
          sale_token?: string
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_requests_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_role_permissions: {
        Row: {
          action: string
          allowed: boolean
          company_id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          action: string
          allowed?: boolean
          company_id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          action?: string
          allowed?: boolean
          company_id?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "pdv_role_permissions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_settings: {
        Row: {
          allow_price_change: boolean
          company_id: string
          merge_items: boolean
          operator_discount_percent: number
          require_removal_approval: boolean
        }
        ComputedFields: never
        Insert: {
          allow_price_change?: boolean
          company_id: string
          merge_items?: boolean
          operator_discount_percent?: number
          require_removal_approval?: boolean
        }
        Update: {
          allow_price_change?: boolean
          company_id?: string
          merge_items?: boolean
          operator_discount_percent?: number
          require_removal_approval?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "pdv_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      product_costs: {
        Row: {
          company_id: string
          cost: number
          product_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          cost?: number
          product_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          cost?: number
          product_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_costs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_costs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          barcode: string | null
          brand: string | null
          category_id: string | null
          cbs: string | null
          cbs_rate: number | null
          cest: string | null
          company_id: string
          conversion_factor: number
          created_at: string
          description: string
          expected_monthly_units: number | null
          ibs: string | null
          ibs_cbs_classification: string | null
          ibs_cbs_cst: string | null
          ibs_rate: number | null
          id: string
          internal_code: string
          is_classification: string | null
          is_cst: string | null
          is_demo: boolean
          is_rate: number | null
          is_tax: string | null
          item_kind: string
          min_stock: number
          nac_profile: string | null
          ncm: string | null
          photo_path: string | null
          pricing_tax_percent: number
          purchase_unit: string
          sale_price: number
          sale_unit: string
          sold_by_weight: boolean
          subcategory: string | null
          supplier_id: string | null
          target_margin_percent: number | null
          uses_default_tax: boolean
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          cbs?: string | null
          cbs_rate?: number | null
          cest?: string | null
          company_id: string
          conversion_factor?: number
          created_at?: string
          description: string
          expected_monthly_units?: number | null
          ibs?: string | null
          ibs_cbs_classification?: string | null
          ibs_cbs_cst?: string | null
          ibs_rate?: number | null
          id?: string
          internal_code: string
          is_classification?: string | null
          is_cst?: string | null
          is_demo?: boolean
          is_rate?: number | null
          is_tax?: string | null
          item_kind?: string
          min_stock?: number
          nac_profile?: string | null
          ncm?: string | null
          photo_path?: string | null
          pricing_tax_percent?: number
          purchase_unit?: string
          sale_price?: number
          sale_unit?: string
          sold_by_weight?: boolean
          subcategory?: string | null
          supplier_id?: string | null
          target_margin_percent?: number | null
          uses_default_tax?: boolean
        }
        Update: {
          active?: boolean
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          cbs?: string | null
          cbs_rate?: number | null
          cest?: string | null
          company_id?: string
          conversion_factor?: number
          created_at?: string
          description?: string
          expected_monthly_units?: number | null
          ibs?: string | null
          ibs_cbs_classification?: string | null
          ibs_cbs_cst?: string | null
          ibs_rate?: number | null
          id?: string
          internal_code?: string
          is_classification?: string | null
          is_cst?: string | null
          is_demo?: boolean
          is_rate?: number | null
          is_tax?: string | null
          item_kind?: string
          min_stock?: number
          nac_profile?: string | null
          ncm?: string | null
          photo_path?: string | null
          pricing_tax_percent?: number
          purchase_unit?: string
          sale_price?: number
          sale_unit?: string
          sold_by_weight?: boolean
          subcategory?: string | null
          supplier_id?: string | null
          target_margin_percent?: number | null
          uses_default_tax?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_expenses: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          id: string
          monthly_amount: number
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          created_at?: string
          id?: string
          monthly_amount: number
          name: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          id?: string
          monthly_amount?: number
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_expenses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_items: {
        Row: {
          company_id: string
          description: string
          discount: number
          id: string
          item_kind: string
          product_id: string
          quantity: number
          sale_id: string
          total: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          description: string
          discount?: number
          id?: string
          item_kind?: string
          product_id: string
          quantity: number
          sale_id: string
          total: number
          unit_price: number
        }
        Update: {
          company_id?: string
          description?: string
          discount?: number
          id?: string
          item_kind?: string
          product_id?: string
          quantity?: number
          sale_id?: string
          total?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_payments: {
        Row: {
          amount: number
          change_amount: number
          company_id: string
          id: string
          method: string
          payment_transaction_id: string | null
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          change_amount?: number
          company_id: string
          id?: string
          method: string
          payment_transaction_id?: string | null
          sale_id: string
        }
        Update: {
          amount?: number
          change_amount?: number
          company_id?: string
          id?: string
          method?: string
          payment_transaction_id?: string | null
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_payments_payment_transaction_id_fkey"
            columns: ["payment_transaction_id"]
            isOneToOne: true
            referencedRelation: "payment_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          cancelled_at: string | null
          commercial_context: NonNullable<Json>
          company_id: string
          created_at: string
          discount: number
          discount_authorization_id: string | null
          finalized_at: string | null
          id: string
          idempotency_key: string | null
          operator_id: string
          session_id: string
          status: string
          store_id: string
          subtotal: number
          surcharge: number
          total: number
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          commercial_context?: NonNullable<Json>
          company_id: string
          created_at?: string
          discount?: number
          discount_authorization_id?: string | null
          finalized_at?: string | null
          id?: string
          idempotency_key?: string | null
          operator_id: string
          session_id: string
          status: string
          store_id: string
          subtotal?: number
          surcharge?: number
          total?: number
        }
        Update: {
          cancelled_at?: string | null
          commercial_context?: NonNullable<Json>
          company_id?: string
          created_at?: string
          discount?: number
          discount_authorization_id?: string | null
          finalized_at?: string | null
          id?: string
          idempotency_key?: string | null
          operator_id?: string
          session_id?: string
          status?: string
          store_id?: string
          subtotal?: number
          surcharge?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_discount_authorization_id_fkey"
            columns: ["discount_authorization_id"]
            isOneToOne: false
            referencedRelation: "authorization_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_levels: {
        Row: {
          company_id: string
          product_id: string
          quantity: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          product_id: string
          quantity?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          product_id?: string
          quantity?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_levels_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          authorization_id: string | null
          balance_after: number
          company_id: string
          created_at: string
          created_by: string
          id: string
          idempotency_key: string | null
          product_id: string
          quantity: number
          reason: string | null
          reference_id: string | null
          store_id: string
          type: Database["public"]["Enums"]["movement_type"]
        }
        ComputedFields: never
        Insert: {
          authorization_id?: string | null
          balance_after: number
          company_id: string
          created_at?: string
          created_by: string
          id?: string
          idempotency_key?: string | null
          product_id: string
          quantity: number
          reason?: string | null
          reference_id?: string | null
          store_id: string
          type: Database["public"]["Enums"]["movement_type"]
        }
        Update: {
          authorization_id?: string | null
          balance_after?: number
          company_id?: string
          created_at?: string
          created_by?: string
          id?: string
          idempotency_key?: string | null
          product_id?: string
          quantity?: number
          reason?: string | null
          reference_id?: string | null
          store_id?: string
          type?: Database["public"]["Enums"]["movement_type"]
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_authorization_id_fkey"
            columns: ["authorization_id"]
            isOneToOne: false
            referencedRelation: "authorization_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_credit_settings: {
        Row: {
          company_id: string
          daily_interest_percent: number
          grace_days: number
          late_fee_percent: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          daily_interest_percent?: number
          grace_days?: number
          late_fee_percent?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          daily_interest_percent?: number
          grace_days?: number
          late_fee_percent?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_credit_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_credit_settings_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          active: boolean
          address: string | null
          code: string | null
          company_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          code?: string | null
          company_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          address?: string | null
          code?: string | null
          company_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "stores_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          active: boolean
          cnpj: string | null
          company_id: string
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          is_demo: boolean
          name: string
          payment_terms_days: number
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          cnpj?: string | null
          company_id: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_demo?: boolean
          name: string
          payment_terms_days?: number
          phone?: string | null
        }
        Update: {
          active?: boolean
          cnpj?: string | null
          company_id?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          payment_terms_days?: number
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          company_id: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          company_id?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _apply_stock: {
        Args: {
          p_auth: string
          p_company: string
          p_idem: string
          p_product: string
          p_qty: number
          p_reason: string
          p_ref: string
          p_store: string
          p_type: Database["public"]["Enums"]["movement_type"]
        }
        Returns: number
      }
      _nfe_log: {
        Args: {
          p_action: string
          p_company: string
          p_details: Json
          p_inv: string
        }
        Returns: undefined
      }
      approve_invoice_entry: {
        Args: { p_invoice: string; p_mode: string }
        Returns: Json
      }
      business_feature: {
        Args: { p_company: string; p_feature: string }
        Returns: boolean
      }
      can_see_finance: { Args: { _company: string }; Returns: boolean }
      cancel_my_request: { Args: { p_id: string }; Returns: undefined }
      cancel_sale: {
        Args: { p_auth: string; p_sale: string }
        Returns: undefined
      }
      cash_movement: {
        Args: {
          p_amount: number
          p_reason: string
          p_session: string
          p_type: string
        }
        Returns: string
      }
      check_invoice_item: {
        Args: {
          p_item: string
          p_note: string
          p_photos: string[]
          p_received: number
          p_status: string
        }
        Returns: undefined
      }
      close_cash_session: {
        Args: { p_declared: number; p_session: string }
        Returns: Json
      }
      count_item_note: {
        Args: { p_count: string; p_note: string; p_product: string }
        Returns: undefined
      }
      create_company: {
        Args: {
          p_cnpj: string
          p_name: string
          p_owner_name: string
          p_store_name: string
        }
        Returns: string
      }
      create_inventory: {
        Args: { p_name: string; p_store: string }
        Returns: string
      }
      credit_amounts: {
        Args: {
          p_as_of: string
          p_daily: number
          p_due: string
          p_fee: number
          p_grace: number
          p_principal: number
        }
        Returns: Json
      }
      credit_claim: { Args: { p_token: string }; Returns: boolean }
      credit_invite: { Args: { p_customer: string }; Returns: string }
      credit_list: {
        Args: { p_company?: string; p_page?: number }
        Returns: Json
      }
      credit_settle: {
        Args: {
          p_amount: number
          p_debt: string
          p_method: string
          p_note: string
        }
        Returns: boolean
      }
      credit_validate_payment: {
        Args: { p_company: string; p_pay: Json }
        Returns: undefined
      }
      dashboard_summary: { Args: { p_company: string }; Returns: Json }
      decide_authorization: {
        Args: { p_approve: boolean; p_id: string; p_note: string }
        Returns: Database["public"]["Enums"]["auth_status"]
      }
      finalize_sale: {
        Args: {
          p_discount_auth: string
          p_idem: string
          p_items: Json
          p_payments: Json
          p_session: string
          p_suspend: boolean
        }
        Returns: Json
      }
      finish_invoice_conference: {
        Args: { p_invoice: string }
        Returns: string
      }
      fiscal_connector_audit: {
        Args: { p_action: string; p_company: string; p_environment: string }
        Returns: undefined
      }
      fiscal_manifestation_approval: {
        Args: {
          p_company: string
          p_environment: string
          p_event: string
          p_justification?: string
          p_key: string
        }
        Returns: string
      }
      fiscal_science_approval: {
        Args: { p_company: string; p_environment: string; p_key: string }
        Returns: string
      }
      flag_count_issue: {
        Args: {
          p_barcode: string
          p_count: string
          p_kind: string
          p_note: string
          p_product: string
        }
        Returns: string
      }
      has_any_role: {
        Args: {
          _company: string
          _roles: Database["public"]["Enums"]["app_role"][]
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _company: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_incoming_invoice: {
        Args: { p_store: string; p_xml: string }
        Returns: string
      }
      inventory_divergence: {
        Args: { p_count: string }
        Returns: {
          counted: number
          description: string
          difference: number
          expected: number
          product_id: string
        }[]
      }
      is_member: { Args: { _company: string }; Returns: boolean }
      is_owner: { Args: { _company: string }; Returns: boolean }
      link_invoice_item: {
        Args: { p_item: string; p_product: string }
        Returns: undefined
      }
      log_invoice_occurrence: {
        Args: { p_invoice: string; p_note: string }
        Returns: undefined
      }
      my_context: { Args: Record<PropertyKey, never>; Returns: Json }
      open_cash_session: {
        Args: { p_opening: number; p_register: string }
        Returns: string
      }
      owner_stock_adjustment: {
        Args: {
          p_idem: string
          p_product: string
          p_qty: number
          p_reason: string
          p_store: string
          p_type: Database["public"]["Enums"]["movement_type"]
        }
        Returns: number
      }
      pdv_adjustment_value: {
        Args: { p_original: number; p_type: string; p_value: number }
        Returns: number
      }
      pdv_can_authorize: {
        Args: { p_action: string; p_company: string }
        Returns: boolean
      }
      pdv_cancel_sale: {
        Args: { p_reason: string; p_sale: string }
        Returns: undefined
      }
      pdv_command: {
        Args: {
          p_action: string
          p_payload?: Json
          p_revision?: number
          p_session: string
        }
        Returns: Json
      }
      pdv_decide: {
        Args: { p_approve: boolean; p_note?: string; p_request: string }
        Returns: Json
      }
      pdv_heartbeat: { Args: { p_session: string }; Returns: undefined }
      pdv_history: {
        Args: {
          p_action?: string
          p_company: string
          p_from?: string
          p_operator?: string
          p_page?: number
          p_session?: string
          p_status?: string
          p_to?: string
        }
        Returns: Json
      }
      pdv_open: {
        Args: { p_opening: number; p_operator?: string; p_register: string }
        Returns: string
      }
      pdv_register_availability: {
        Args: { p_company: string }
        Returns: {
          occupied: boolean
          register_id: string
        }[]
      }
      pdv_request_sale_cancel: {
        Args: { p_reason: string; p_sale: string }
        Returns: string
      }
      pdv_review: {
        Args: {
          p_decision: string
          p_note?: string
          p_payload?: Json
          p_request: string
        }
        Returns: Json
      }
      pdv_session_summary: { Args: { p_session: string }; Returns: Json }
      pdv_supervisor: { Args: { p_company: string }; Returns: boolean }
      register_stock_entry: {
        Args: {
          p_idem: string
          p_product: string
          p_qty: number
          p_reason: string
          p_store: string
        }
        Returns: number
      }
      request_authorization: {
        Args: {
          p_amount: number
          p_payload: Json
          p_reason: string
          p_store: string
          p_type: Database["public"]["Enums"]["auth_type"]
        }
        Returns: string
      }
      resume_sale: { Args: { p_sale: string }; Returns: Json }
      session_expected_cash: { Args: { p_session: string }; Returns: number }
      start_invoice_conference: {
        Args: { p_invoice: string }
        Returns: undefined
      }
      submit_inventory: { Args: { p_count: string }; Returns: string }
      upsert_count_item: {
        Args: { p_count: string; p_product: string; p_qty: number }
        Returns: undefined
      }
      write_audit: {
        Args: {
          _action: string
          _company: string
          _details: Json
          _entity: string
          _entity_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "proprietario"
        | "gerente_geral"
        | "operador_caixa"
        | "estoquista"
        | "conferente"
        | "comprador"
        | "financeiro"
        | "contador"
        | "fiscal"
      auth_status:
        | "pendente"
        | "aprovada"
        | "recusada"
        | "utilizada"
        | "cancelada"
      auth_type:
        | "desconto"
        | "cancelamento_venda"
        | "ajuste_estoque"
        | "baixa_mercadoria"
        | "divergencia_inventario"
        | "alteracao_preco"
        | "outro"
      movement_type:
        | "entrada"
        | "saida"
        | "perda"
        | "ajuste"
        | "venda"
        | "cancelamento_venda"
        | "inventario"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "proprietario",
        "gerente_geral",
        "operador_caixa",
        "estoquista",
        "conferente",
        "comprador",
        "financeiro",
        "contador",
        "fiscal",
      ],
      auth_status: [
        "pendente",
        "aprovada",
        "recusada",
        "utilizada",
        "cancelada",
      ],
      auth_type: [
        "desconto",
        "cancelamento_venda",
        "ajuste_estoque",
        "baixa_mercadoria",
        "divergencia_inventario",
        "alteracao_preco",
        "outro",
      ],
      movement_type: [
        "entrada",
        "saida",
        "perda",
        "ajuste",
        "venda",
        "cancelamento_venda",
        "inventario",
      ],
    },
  },
} as const
