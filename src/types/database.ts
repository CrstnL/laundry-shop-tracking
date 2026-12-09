// AUTO-GENERATED from the live Supabase schema (Supabase "Generate TypeScript types").
// Do not edit by hand. Regenerate after changing supabase/schema.sql:
//   npx supabase gen types typescript --project-id <project-ref> > src/types/database.ts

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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      laundry_intakes: {
        Row: {
          bag_label: string
          id: string
          inspection_notes: string | null
          item_count: number
          order_id: string
          received_at: string
          received_by: string
          weight_kg: number
        }
        Insert: {
          bag_label: string
          id?: string
          inspection_notes?: string | null
          item_count?: number
          order_id: string
          received_at?: string
          received_by: string
          weight_kg: number
        }
        Update: {
          bag_label?: string
          id?: string
          inspection_notes?: string | null
          item_count?: number
          order_id?: string
          received_at?: string
          received_by?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "laundry_intakes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_financials"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "laundry_intakes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "laundry_intakes_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          order_id: string | null
          recipient_id: string
          title: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          order_id?: string | null
          recipient_id: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          order_id?: string | null
          recipient_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_financials"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_hours: {
        Row: {
          closes_at: string | null
          day_of_week: number
          is_closed: boolean
          opens_at: string | null
          updated_at: string
        }
        Insert: {
          closes_at?: string | null
          day_of_week: number
          is_closed?: boolean
          opens_at?: string | null
          updated_at?: string
        }
        Update: {
          closes_at?: string | null
          day_of_week?: number
          is_closed?: boolean
          opens_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      order_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          id: string
          is_active: boolean
          notes: string | null
          order_id: string
          staff_id: string
          task: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          order_id: string
          staff_id: string
          task?: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          order_id?: string
          staff_id?: string
          task?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_assignments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_financials"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_assignments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_assignments_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_services: {
        Row: {
          applied_minimum_charge: number
          applied_rate: number | null
          confirmed_quantity: number | null
          created_at: string
          estimated_quantity: number | null
          id: string
          line_total: number | null
          notes: string | null
          order_id: string
          pricing_unit: string
          service_id: string
        }
        Insert: {
          applied_minimum_charge?: number
          applied_rate?: number | null
          confirmed_quantity?: number | null
          created_at?: string
          estimated_quantity?: number | null
          id?: string
          line_total?: never
          notes?: string | null
          order_id: string
          pricing_unit: string
          service_id: string
        }
        Update: {
          applied_minimum_charge?: number
          applied_rate?: number | null
          confirmed_quantity?: number | null
          created_at?: string
          estimated_quantity?: number | null
          id?: string
          line_total?: never
          notes?: string | null
          order_id?: string
          pricing_unit?: string
          service_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_services_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_financials"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_services_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_logs: {
        Row: {
          changed_by: string | null
          created_at: string
          from_status: string | null
          id: number
          order_id: string
          remarks: string | null
          to_status: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_status?: string | null
          id?: never
          order_id: string
          remarks?: string | null
          to_status: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_status?: string | null
          id?: never
          order_id?: string
          remarks?: string | null
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_logs_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_logs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_financials"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_status_logs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          cancel_reason: string | null
          client_request_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          delivery_address: string | null
          discount_amount: number
          estimated_completion: string | null
          hold_reason: string | null
          id: string
          preferred_schedule: string | null
          reference_no: string
          release_method: string
          released_at: string | null
          special_instructions: string | null
          status: string
          updated_at: string
        }
        Insert: {
          cancel_reason?: string | null
          client_request_id?: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          delivery_address?: string | null
          discount_amount?: number
          estimated_completion?: string | null
          hold_reason?: string | null
          id?: string
          preferred_schedule?: string | null
          reference_no: string
          release_method?: string
          released_at?: string | null
          special_instructions?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          cancel_reason?: string | null
          client_request_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          delivery_address?: string | null
          discount_amount?: number
          estimated_completion?: string | null
          hold_reason?: string | null
          id?: string
          preferred_schedule?: string | null
          reference_no?: string
          release_method?: string
          released_at?: string | null
          special_instructions?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          notes: string | null
          order_id: string
          paid_at: string
          payment_type: string
          recorded_by: string | null
          reference_no: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method: string
          notes?: string | null
          order_id: string
          paid_at?: string
          payment_type?: string
          recorded_by?: string | null
          reference_no?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          order_id?: string
          paid_at?: string
          payment_type?: string
          recorded_by?: string | null
          reference_no?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_financials"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          role: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          email: string
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          minimum_charge: number
          name: string
          pricing_unit: string
          rate: number | null
          turnaround_hours: number
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          minimum_charge?: number
          name: string
          pricing_unit: string
          rate?: number | null
          turnaround_hours?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          minimum_charge?: number
          name?: string
          pricing_unit?: string
          rate?: number | null
          turnaround_hours?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      daily_revenue: {
        Row: {
          gross_collected: number | null
          net_revenue: number | null
          payment_count: number | null
          refunds: number | null
          revenue_date: string | null
        }
        Relationships: []
      }
      order_financials: {
        Row: {
          amount_paid: number | null
          amount_pending_verification: number | null
          amount_refunded: number | null
          balance: number | null
          created_at: string | null
          customer_id: string | null
          discount_amount: number | null
          has_unpriced_items: boolean | null
          net_paid: number | null
          order_id: string | null
          order_status: string | null
          payment_status: string | null
          reference_no: string | null
          subtotal: number | null
          total_due: number | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      get_admin_dashboard_summary: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      get_staff_dashboard_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      place_order: {
        Args: {
          p_client_request_id: string
          p_customer_id?: string
          p_delivery_address?: string
          p_items: Json
          p_preferred_schedule?: string
          p_release_method?: string
          p_special_instructions?: string
        }
        Returns: Database["public"]["Tables"]["orders"]["Row"]
      }
      update_order_status: {
        Args: {
          p_new_status: string
          p_order_id: string
          p_reason?: string
          p_remarks?: string
        }
        Returns: Database["public"]["Tables"]["orders"]["Row"]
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

type PublicSchema = Database["public"]

/** Row type of a table or view, e.g. Tables<"orders">. */
export type Tables<T extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])> =
  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never

/** Insert type of a table, e.g. TablesInsert<"payments">. */
export type TablesInsert<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Insert"]

/** Update type of a table, e.g. TablesUpdate<"profiles">. */
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Update"]
