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
    PostgrestVersion: "17.2"
  }
  billing: {
    Tables: {
      coaches: {
        Row: {
          coach_user_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          coach_user_id: string
          tenant_id: string
        }
        Update: {
          coach_user_id?: string
          tenant_id?: string
        }
        Relationships: []
      }
      consents: {
        Row: {
          accepted_at: string
          amount_cents: number
          bill_interval: string
          discount_cents: number
          first_charge_at: string
          id: string
          kind: string
          plan_code: string
          referral_code: string | null
          tenant_id: string
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          amount_cents: number
          bill_interval: string
          discount_cents?: number
          first_charge_at: string
          id?: string
          kind: string
          plan_code: string
          referral_code?: string | null
          tenant_id: string
          terms_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          amount_cents?: number
          bill_interval?: string
          discount_cents?: number
          first_charge_at?: string
          id?: string
          kind?: string
          plan_code?: string
          referral_code?: string | null
          tenant_id?: string
          terms_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consents_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "consents_referral_code_fkey"
            columns: ["referral_code"]
            isOneToOne: false
            referencedRelation: "referral_codes"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "consents_referral_code_fkey"
            columns: ["referral_code"]
            isOneToOne: false
            referencedRelation: "referral_report"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "consents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      courtesies: {
        Row: {
          closed_at: string | null
          created_at: string
          ends_at: string
          granted_by: string
          id: string
          note: string | null
          plan_code: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          ends_at: string
          granted_by: string
          id?: string
          note?: string | null
          plan_code: string
          tenant_id: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          ends_at?: string
          granted_by?: string
          id?: string
          note?: string | null
          plan_code?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "courtesies_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "courtesies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      customers: {
        Row: {
          stripe_customer_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          stripe_customer_id: string
          tenant_id: string
        }
        Update: {
          stripe_customer_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      entitlements: {
        Row: {
          ends_at: string | null
          max_ai_drafts_month: number
          max_athletes: number
          max_workouts: number | null
          plan_code: string
          source: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          ends_at?: string | null
          max_ai_drafts_month?: number
          max_athletes: number
          max_workouts?: number | null
          plan_code?: string
          source?: string
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          ends_at?: string | null
          max_ai_drafts_month?: number
          max_athletes?: number
          max_workouts?: number | null
          plan_code?: string
          source?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "entitlements_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "entitlements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      inbox: {
        Row: {
          event_id: string
          event_type: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_type: string
          received_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          received_at?: string
        }
        Relationships: []
      }
      outbox: {
        Row: {
          attempts: number
          created_at: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      plan_prices: {
        Row: {
          amount_cents: number
          bill_interval: string
          is_active: boolean
          plan_code: string
          stripe_price_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          bill_interval: string
          is_active?: boolean
          plan_code: string
          stripe_price_id: string
        }
        Update: {
          amount_cents?: number
          bill_interval?: string
          is_active?: boolean
          plan_code?: string
          stripe_price_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_prices_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
        ]
      }
      plans: {
        Row: {
          code: string
          currency: string
          is_active: boolean
          max_ai_drafts_month: number
          max_athletes: number
          max_workouts: number | null
          name: string
          position: number
          price_month_cents: number
          price_year_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          currency?: string
          is_active?: boolean
          max_ai_drafts_month?: number
          max_athletes: number
          max_workouts?: number | null
          name: string
          position: number
          price_month_cents: number
          price_year_cents: number
          updated_at?: string
        }
        Update: {
          code?: string
          currency?: string
          is_active?: boolean
          max_ai_drafts_month?: number
          max_athletes?: number
          max_workouts?: number | null
          name?: string
          position?: number
          price_month_cents?: number
          price_year_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          amount_off_cents: number | null
          code: string
          created_at: string
          expires_at: string
          is_active: boolean
          max_uses: number
          owner_name: string
          percent_off: number | null
        }
        ComputedFields: never
        Insert: {
          amount_off_cents?: number | null
          code: string
          created_at?: string
          expires_at: string
          is_active?: boolean
          max_uses: number
          owner_name: string
          percent_off?: number | null
        }
        Update: {
          amount_off_cents?: number | null
          code?: string
          created_at?: string
          expires_at?: string
          is_active?: boolean
          max_uses?: number
          owner_name?: string
          percent_off?: number | null
        }
        Relationships: []
      }
      referral_redemptions: {
        Row: {
          amount_cents: number | null
          code: string
          created_at: string
          paid_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          code: string
          created_at?: string
          paid_at?: string | null
          tenant_id: string
        }
        Update: {
          amount_cents?: number | null
          code?: string
          created_at?: string
          paid_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_redemptions_code_fkey"
            columns: ["code"]
            isOneToOne: false
            referencedRelation: "referral_codes"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "referral_redemptions_code_fkey"
            columns: ["code"]
            isOneToOne: false
            referencedRelation: "referral_report"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "referral_redemptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      stripe_events: {
        Row: {
          attempts: number
          event_type: string
          id: string
          last_error: string | null
          next_try_at: string
          object_id: string | null
          processed_at: string | null
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          event_type: string
          id: string
          last_error?: string | null
          next_try_at?: string
          object_id?: string | null
          processed_at?: string | null
          received_at?: string
          status?: string
        }
        Update: {
          attempts?: number
          event_type?: string
          id?: string
          last_error?: string | null
          next_try_at?: string
          object_id?: string | null
          processed_at?: string | null
          received_at?: string
          status?: string
        }
        Relationships: []
      }
      subscription_ledger: {
        Row: {
          amount_cents: number
          created_at: string
          external_key: string
          id: string
          kind: string
          occurred_at: string
          stripe_invoice_id: string | null
          stripe_subscription_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          external_key: string
          id?: string
          kind: string
          occurred_at: string
          stripe_invoice_id?: string | null
          stripe_subscription_id: string
          tenant_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          external_key?: string
          id?: string
          kind?: string
          occurred_at?: string
          stripe_invoice_id?: string | null
          stripe_subscription_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_ledger_stripe_subscription_id_fkey"
            columns: ["stripe_subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["stripe_subscription_id"]
          },
          {
            foreignKeyName: "subscription_ledger_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          bill_interval: string
          cancel_at_period_end: boolean
          cancel_requested_at: string | null
          consent_id: string | null
          created_at: string
          current_period_end: string | null
          dispute_cleared_at: string | null
          disputed_at: string | null
          grace_until: string | null
          next_bill_interval: string | null
          next_plan_code: string | null
          plan_code: string
          rejected_reason: string | null
          status: string
          stripe_subscription_id: string
          synced_at: string
          tenant_id: string
          trial_ends_at: string | null
        }
        ComputedFields: never
        Insert: {
          bill_interval: string
          cancel_at_period_end?: boolean
          cancel_requested_at?: string | null
          consent_id?: string | null
          created_at?: string
          current_period_end?: string | null
          dispute_cleared_at?: string | null
          disputed_at?: string | null
          grace_until?: string | null
          next_bill_interval?: string | null
          next_plan_code?: string | null
          plan_code: string
          rejected_reason?: string | null
          status: string
          stripe_subscription_id: string
          synced_at: string
          tenant_id: string
          trial_ends_at?: string | null
        }
        Update: {
          bill_interval?: string
          cancel_at_period_end?: boolean
          cancel_requested_at?: string | null
          consent_id?: string | null
          created_at?: string
          current_period_end?: string | null
          dispute_cleared_at?: string | null
          disputed_at?: string | null
          grace_until?: string | null
          next_bill_interval?: string | null
          next_plan_code?: string | null
          plan_code?: string
          rejected_reason?: string | null
          status?: string
          stripe_subscription_id?: string
          synced_at?: string
          tenant_id?: string
          trial_ends_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_consent_id_fkey"
            columns: ["consent_id"]
            isOneToOne: false
            referencedRelation: "consents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_next_plan_code_fkey"
            columns: ["next_plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "subscriptions_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      trial_cards: {
        Row: {
          fingerprint: string
          tenant_id: string
          used_at: string
        }
        ComputedFields: never
        Insert: {
          fingerprint: string
          tenant_id: string
          used_at?: string
        }
        Update: {
          fingerprint?: string
          tenant_id?: string
          used_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_cards_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      trials: {
        Row: {
          started_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          started_at?: string
          tenant_id: string
        }
        Update: {
          started_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
    }
    Views: {
      referral_report: {
        Row: {
          code: string | null
          expires_at: string | null
          in_trial: number | null
          is_active: boolean | null
          max_uses: number | null
          owner_name: string | null
          paid_cents: number | null
          paid_coaches: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      active_price_id: {
        Args: { p_interval: string; p_plan_code: string }
        Returns: string
      }
      attach_customer: {
        Args: { p_stripe_customer_id: string; p_tenant_id: string }
        Returns: string
      }
      claim_stripe_events: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          event_type: string
          id: string
          last_error: string | null
          next_try_at: string
          object_id: string | null
          processed_at: string | null
          received_at: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "stripe_events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      clear_dispute: { Args: { p_tenant_id: string }; Returns: undefined }
      create_referral_code: {
        Args: {
          p_amount_off_cents: number
          p_code: string
          p_expires_at: string
          p_max_uses: number
          p_owner_name: string
          p_percent_off: number
        }
        Returns: string
      }
      dispute_won: { Args: { p_subscription_id: string }; Returns: undefined }
      end_courtesy: { Args: { p_tenant_id: string }; Returns: undefined }
      expire_courtesies: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      expire_grace: { Args: Record<PropertyKey, never>; Returns: undefined }
      finish_stripe_event: {
        Args: { p_error?: string; p_id: string }
        Returns: undefined
      }
      get_checkout_context: { Args: { p_consent_id: string }; Returns: Json }
      get_quote: {
        Args: { p_code?: string; p_interval?: string; p_plan_code?: string }
        Returns: Json
      }
      grant_courtesy: {
        Args: {
          p_ends_at: string
          p_note?: string
          p_plan_code: string
          p_tenant_id: string
        }
        Returns: string
      }
      on_coach_role_granted: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_user_deactivated: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      prepare_change: {
        Args: {
          p_accepted: boolean
          p_interval: string
          p_plan_code: string
          p_terms_version: string
        }
        Returns: Json
      }
      prepare_checkout: {
        Args: {
          p_accepted: boolean
          p_code: string
          p_expected_cents: number
          p_interval: string
          p_plan_code: string
          p_terms_version: string
        }
        Returns: Json
      }
      prices_to_publish: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_cents: number
          bill_interval: string
          plan_code: string
          plan_name: string
        }[]
      }
      quote_for: {
        Args: {
          p_code: string
          p_interval: string
          p_plan_code: string
          p_tenant: string
        }
        Returns: Json
      }
      receive_stripe_event: {
        Args: { p_id: string; p_object_id: string; p_type: string }
        Returns: boolean
      }
      record_movement: {
        Args: {
          p_amount_cents: number
          p_external_key: string
          p_invoice_id: string
          p_kind: string
          p_occurred_at: string
          p_subscription_id: string
        }
        Returns: Json
      }
      refresh_entitlements: {
        Args: { p_tenant_id: string }
        Returns: undefined
      }
      save_plan_price: {
        Args: {
          p_amount_cents: number
          p_interval: string
          p_plan_code: string
          p_stripe_price_id: string
        }
        Returns: undefined
      }
      set_referral_code_active: {
        Args: { p_active: boolean; p_code: string }
        Returns: undefined
      }
      subscriptions_to_check: { Args: { p_limit?: number }; Returns: string[] }
      sync_subscription: { Args: { p_data: Json }; Returns: Json }
      upcoming_charges: {
        Args: { p_until: string }
        Returns: {
          amount_cents: number
          bill_interval: string
          charge_at: string
          kind: string
          plan_name: string
          stripe_subscription_id: string
          tenant_id: string
          user_id: string
        }[]
      }
      wake_worker: { Args: Record<PropertyKey, never>; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  coaching: {
    Tables: {
      athlete_access: {
        Row: {
          athlete_user_id: string
          status: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          status: string
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          athlete_user_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      blocks: {
        Row: {
          created_at: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      certifications: {
        Row: {
          created_at: string
          id: string
          issuer: string | null
          name: string
          tenant_id: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          issuer?: string | null
          name: string
          tenant_id: string
          year?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          issuer?: string | null
          name?: string
          tenant_id?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "certifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_contacts: {
        Row: {
          booking_url: string | null
          contact_email: string | null
          contact_visibility: string
          contact_whatsapp: string | null
          reply_hours: string | null
          tenant_id: string
          updated_at: string
          video_room_url: string | null
          whatsapp_greeting: string | null
        }
        ComputedFields: never
        Insert: {
          booking_url?: string | null
          contact_email?: string | null
          contact_visibility?: string
          contact_whatsapp?: string | null
          reply_hours?: string | null
          tenant_id: string
          updated_at?: string
          video_room_url?: string | null
          whatsapp_greeting?: string | null
        }
        Update: {
          booking_url?: string | null
          contact_email?: string | null
          contact_visibility?: string
          contact_whatsapp?: string | null
          reply_hours?: string | null
          tenant_id?: string
          updated_at?: string
          video_room_url?: string | null
          whatsapp_greeting?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_profiles: {
        Row: {
          bio: string | null
          brand_name: string | null
          city: string | null
          created_at: string
          education: string | null
          has_plan: boolean
          id: string
          languages: string[]
          listing_status: string
          methodology: string | null
          modality: string | null
          photo_updated_at: string | null
          plan_version: number
          slug: string | null
          social_links: NonNullable<Json>
          specialties: string[]
          sports_experience: string | null
          tenant_id: string
          updated_at: string
          user_id: string
          verified_at: string | null
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          brand_name?: string | null
          city?: string | null
          created_at?: string
          education?: string | null
          has_plan?: boolean
          id?: string
          languages?: string[]
          listing_status?: string
          methodology?: string | null
          modality?: string | null
          photo_updated_at?: string | null
          plan_version?: number
          slug?: string | null
          social_links?: NonNullable<Json>
          specialties?: string[]
          sports_experience?: string | null
          tenant_id: string
          updated_at?: string
          user_id: string
          verified_at?: string | null
          years_experience?: number | null
        }
        Update: {
          bio?: string | null
          brand_name?: string | null
          city?: string | null
          created_at?: string
          education?: string | null
          has_plan?: boolean
          id?: string
          languages?: string[]
          listing_status?: string
          methodology?: string | null
          modality?: string | null
          photo_updated_at?: string | null
          plan_version?: number
          slug?: string | null
          social_links?: NonNullable<Json>
          specialties?: string[]
          sports_experience?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
          verified_at?: string | null
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      content_removals: {
        Row: {
          content_id: string
          reason: string
          removed_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          reason: string
          removed_at?: string
          tenant_id: string
        }
        Update: {
          content_id?: string
          reason?: string
          removed_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_removals_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: true
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      contents: {
        Row: {
          audience: string
          body: string | null
          created_at: string
          deleted_at: string | null
          discipline_code: string | null
          id: string
          kind: string
          published_at: string | null
          tenant_id: string
          title: string
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string
          body?: string | null
          created_at?: string
          deleted_at?: string | null
          discipline_code?: string | null
          id: string
          kind: string
          published_at?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          audience?: string
          body?: string | null
          created_at?: string
          deleted_at?: string | null
          discipline_code?: string | null
          id?: string
          kind?: string
          published_at?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      inbox: {
        Row: {
          event_id: string
          event_type: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_type: string
          received_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          received_at?: string
        }
        Relationships: []
      }
      listing_requests: {
        Row: {
          created_at: string
          id: string
          reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_user_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          name?: string
          owner_user_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_user_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      outbox: {
        Row: {
          attempts: number
          created_at: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          id: string
          note: string | null
          reason: string
          reporter_user_id: string
          resolved_at: string | null
          resolved_by: string | null
          target_id: string
          target_type: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          reason: string
          reporter_user_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          target_id: string
          target_type: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          reason?: string
          reporter_user_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          target_id?: string
          target_type?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_certification: { Args: { p_id: string }; Returns: undefined }
      get_coach_contact: {
        Args: { p_tenant_id: string }
        Returns: {
          booking_url: string
          contact_email: string
          contact_whatsapp: string
          reply_hours: string
          video_room_url: string
          whatsapp_greeting: string
        }[]
      }
      list_coach: { Args: { p_tenant_id: string }; Returns: undefined }
      moderate_content: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      my_blocked_tenants: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_tenant_with_plan: { Args: Record<PropertyKey, never>; Returns: string }
      on_account_erased: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_coach_role_granted: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_entitlements_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_relationship_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_user_deactivated: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      owns_file: {
        Args: { p_bucket: string; p_name: string }
        Returns: boolean
      }
      purge_deleted: { Args: Record<PropertyKey, never>; Returns: undefined }
      reject_listing: {
        Args: { p_reason: string; p_tenant_id: string }
        Returns: undefined
      }
      removed_contents: { Args: Record<PropertyKey, never>; Returns: string[] }
      report: {
        Args: {
          p_note?: string
          p_reason: string
          p_target_id: string
          p_target_type: string
        }
        Returns: undefined
      }
      request_listing: { Args: Record<PropertyKey, never>; Returns: string }
      resolve_reports: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: undefined
      }
      save_certification: {
        Args: {
          p_id: string
          p_issuer?: string
          p_name: string
          p_year?: number
        }
        Returns: undefined
      }
      save_content: {
        Args: {
          p_audience?: string
          p_body?: string
          p_discipline_code?: string
          p_id: string
          p_kind: string
          p_published?: boolean
          p_title: string
          p_video_url?: string
        }
        Returns: undefined
      }
      set_coach_blocked: {
        Args: { p_blocked: boolean; p_tenant_id: string }
        Returns: undefined
      }
      set_content_deleted: {
        Args: { p_deleted: boolean; p_id: string }
        Returns: undefined
      }
      set_my_photo: { Args: { p_has_photo: boolean }; Returns: undefined }
      tenant_timezone: { Args: { p_tenant: string }; Returns: string }
      tenant_video_room: { Args: { p_tenant: string }; Returns: string }
      unlist_coach: { Args: { p_tenant_id: string }; Returns: undefined }
      update_my_coach_profile: {
        Args: {
          p_bio?: string
          p_brand_name?: string
          p_city?: string
          p_education?: string
          p_languages?: string[]
          p_methodology?: string
          p_modality?: string
          p_slug?: string
          p_social_links?: Json
          p_specialties?: string[]
          p_sports_experience?: string
          p_years_experience?: number
        }
        Returns: {
          bio: string | null
          brand_name: string | null
          city: string | null
          created_at: string
          education: string | null
          has_plan: boolean
          id: string
          languages: string[]
          listing_status: string
          methodology: string | null
          modality: string | null
          photo_updated_at: string | null
          plan_version: number
          slug: string | null
          social_links: NonNullable<Json>
          specialties: string[]
          sports_experience: string | null
          tenant_id: string
          updated_at: string
          user_id: string
          verified_at: string | null
          years_experience: number | null
        }
        SetofOptions: {
          from: "*"
          to: "coach_profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_my_contact: {
        Args: {
          p_booking_url?: string
          p_contact_email?: string
          p_contact_visibility?: string
          p_contact_whatsapp?: string
          p_reply_hours?: string
          p_video_room_url?: string
          p_whatsapp_greeting?: string
        }
        Returns: {
          booking_url: string | null
          contact_email: string | null
          contact_visibility: string
          contact_whatsapp: string | null
          reply_hours: string | null
          tenant_id: string
          updated_at: string
          video_room_url: string | null
          whatsapp_greeting: string | null
        }
        SetofOptions: {
          from: "*"
          to: "coach_contacts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_my_organization: {
        Args: { p_name?: string; p_timezone?: string }
        Returns: {
          created_at: string
          id: string
          name: string
          owner_user_id: string
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "organizations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      valid_social_links: { Args: { p_links: Json }; Returns: boolean }
      verify_coach: {
        Args: { p_tenant_id: string; p_verified?: boolean }
        Returns: undefined
      }
      visible_tenants: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  delivery: {
    Tables: {
      assignments: {
        Row: {
          athlete_user_id: string
          cancel_request_id: string | null
          completed_at: string | null
          created_at: string
          discipline_code: string
          enrollment_id: string | null
          est_duration_min: number | null
          id: string
          is_adjusted: boolean | null
          is_custom: boolean
          move_request_id: string | null
          planned_date: string | null
          previous_snapshot_ids: string[]
          program_day_id: string | null
          program_week: number | null
          scheduled_date: string
          snapshot_id: string
          started_at: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
          workout_id: string
          workout_version: number
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          cancel_request_id?: string | null
          completed_at?: string | null
          created_at?: string
          discipline_code: string
          enrollment_id?: string | null
          est_duration_min?: number | null
          id: string
          is_adjusted?: never
          is_custom?: boolean
          move_request_id?: string | null
          planned_date?: string | null
          previous_snapshot_ids?: string[]
          program_day_id?: string | null
          program_week?: number | null
          scheduled_date: string
          snapshot_id: string
          started_at?: string | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
          workout_id: string
          workout_version: number
        }
        Update: {
          athlete_user_id?: string
          cancel_request_id?: string | null
          completed_at?: string | null
          created_at?: string
          discipline_code?: string
          enrollment_id?: string | null
          est_duration_min?: number | null
          id?: string
          is_adjusted?: never
          is_custom?: boolean
          move_request_id?: string | null
          planned_date?: string | null
          previous_snapshot_ids?: string[]
          program_day_id?: string | null
          program_week?: number | null
          scheduled_date?: string
          snapshot_id?: string
          started_at?: string | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          workout_id?: string
          workout_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "assignments_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "program_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      athlete_access: {
        Row: {
          athlete_user_id: string
          status: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          status: string
          tenant_id: string
          updated_at?: string
          version: number
        }
        Update: {
          athlete_user_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      athlete_maxes: {
        Row: {
          athlete_user_id: string
          base_exercise_id: string
          exercise_id: string
          exercise_name: string
          id: string
          load_g: number
          recorded_at: string
          recorded_by: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          base_exercise_id: string
          exercise_id: string
          exercise_name: string
          id: string
          load_g: number
          recorded_at?: string
          recorded_by: string
          tenant_id?: string | null
        }
        Update: {
          athlete_user_id?: string
          base_exercise_id?: string
          exercise_id?: string
          exercise_name?: string
          id?: string
          load_g?: number
          recorded_at?: string
          recorded_by?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      attention_settings: {
        Row: {
          high_effort: number | null
          high_effort_times: number
          idle_days: number | null
          missed_in_row: number | null
          tenant_id: string
          updated_at: string
          warn_no_workouts: boolean
        }
        ComputedFields: never
        Insert: {
          high_effort?: number | null
          high_effort_times?: number
          idle_days?: number | null
          missed_in_row?: number | null
          tenant_id: string
          updated_at?: string
          warn_no_workouts?: boolean
        }
        Update: {
          high_effort?: number | null
          high_effort_times?: number
          idle_days?: number | null
          missed_in_row?: number | null
          tenant_id?: string
          updated_at?: string
          warn_no_workouts?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "attention_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      coaches: {
        Row: {
          coach_user_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          coach_user_id: string
          tenant_id: string
        }
        Update: {
          coach_user_id?: string
          tenant_id?: string
        }
        Relationships: []
      }
      inbox: {
        Row: {
          event_id: string
          event_type: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_type: string
          received_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          received_at?: string
        }
        Relationships: []
      }
      outbox: {
        Row: {
          attempts: number
          created_at: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      program_enrollments: {
        Row: {
          anchor_date: string
          athlete_user_id: string
          created_at: string
          created_request_id: string
          end_date: string
          ended_request_id: string | null
          gaps: NonNullable<Json>
          goal_date: string | null
          goal_name: string | null
          id: string
          is_end_fixed: boolean
          is_main: boolean
          last_move: Json | null
          pause_request_id: string | null
          paused_end_date: string | null
          paused_from: string | null
          paused_until: string | null
          phases: string[]
          previous_end_date: string | null
          program_id: string
          start_date: string
          status: string
          synced_at: string
          tenant_id: string
          title: string
          updated_at: string
          undo_move: undefined | null
        }
        ComputedFields: "undo_move"
        Insert: {
          anchor_date: string
          athlete_user_id: string
          created_at?: string
          created_request_id: string
          end_date: string
          ended_request_id?: string | null
          gaps?: NonNullable<Json>
          goal_date?: string | null
          goal_name?: string | null
          id: string
          is_end_fixed?: boolean
          is_main: boolean
          last_move?: Json | null
          pause_request_id?: string | null
          paused_end_date?: string | null
          paused_from?: string | null
          paused_until?: string | null
          phases: string[]
          previous_end_date?: string | null
          program_id: string
          start_date: string
          status?: string
          synced_at?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          anchor_date?: string
          athlete_user_id?: string
          created_at?: string
          created_request_id?: string
          end_date?: string
          ended_request_id?: string | null
          gaps?: NonNullable<Json>
          goal_date?: string | null
          goal_name?: string | null
          id?: string
          is_end_fixed?: boolean
          is_main?: boolean
          last_move?: Json | null
          pause_request_id?: string | null
          paused_end_date?: string | null
          paused_from?: string | null
          paused_until?: string | null
          phases?: string[]
          previous_end_date?: string | null
          program_id?: string
          start_date?: string
          status?: string
          synced_at?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      sensitive_consents: {
        Row: {
          athlete_user_id: string
          created_at: string
          granted: boolean
          id: string
          text_version: string
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          created_at?: string
          granted: boolean
          id: string
          text_version: string
        }
        Update: {
          athlete_user_id?: string
          created_at?: string
          granted?: boolean
          id?: string
          text_version?: string
        }
        Relationships: []
      }
      set_results: {
        Row: {
          athlete_user_id: string
          calories: number | null
          completed_at: string
          distance_m: number | null
          duration_ms: number | null
          exercise_id: string | null
          item_key: string
          load_g: number | null
          load_level: number | null
          log_id: string
          reps: number | null
          rir: number | null
          segment_no: number
          set_no: number
          weight_mode: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          calories?: number | null
          completed_at: string
          distance_m?: number | null
          duration_ms?: number | null
          exercise_id?: string | null
          item_key: string
          load_g?: number | null
          load_level?: number | null
          log_id: string
          reps?: number | null
          rir?: number | null
          segment_no?: number
          set_no: number
          weight_mode?: string | null
        }
        Update: {
          athlete_user_id?: string
          calories?: number | null
          completed_at?: string
          distance_m?: number | null
          duration_ms?: number | null
          exercise_id?: string | null
          item_key?: string
          load_g?: number | null
          load_level?: number | null
          log_id?: string
          reps?: number | null
          rir?: number | null
          segment_no?: number
          set_no?: number
          weight_mode?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "set_results_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "workout_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      snapshots: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          data_hash: string
          id: string
          last_used_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          data_hash: string
          id?: string
          last_used_at?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          data_hash?: string
          id?: string
          last_used_at?: string
          tenant_id?: string
        }
        Relationships: []
      }
      technique_notes: {
        Row: {
          athlete_user_id: string
          body: string
          created_at: string
          ended_at: string | null
          exercise_id: string
          exercise_name: string
          id: string
          shared: boolean
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          body: string
          created_at?: string
          ended_at?: string | null
          exercise_id: string
          exercise_name: string
          id: string
          shared?: boolean
          tenant_id: string
        }
        Update: {
          athlete_user_id?: string
          body?: string
          created_at?: string
          ended_at?: string | null
          exercise_id?: string
          exercise_name?: string
          id?: string
          shared?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "technique_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      workout_logs: {
        Row: {
          assignment_id: string | null
          athlete_user_id: string
          completed_at: string
          created_at: string
          discipline_code: string | null
          duration_s: number
          editable_until: string
          felt: NonNullable<Json>
          id: string
          items: NonNullable<Json>
          items_total: number
          notes: string | null
          payload_hash: string
          region_sets: NonNullable<Json>
          rpe: number | null
          scores: NonNullable<Json>
          shared: boolean
          started_at: string
          tenant_id: string | null
          title: string
          tracking: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          assignment_id?: string | null
          athlete_user_id: string
          completed_at: string
          created_at?: string
          discipline_code?: string | null
          duration_s: number
          editable_until: string
          felt?: NonNullable<Json>
          id: string
          items?: NonNullable<Json>
          items_total: number
          notes?: string | null
          payload_hash: string
          region_sets?: NonNullable<Json>
          rpe?: number | null
          scores?: NonNullable<Json>
          shared?: boolean
          started_at: string
          tenant_id?: string | null
          title: string
          tracking: string
          updated_at?: string
          version?: number
        }
        Update: {
          assignment_id?: string | null
          athlete_user_id?: string
          completed_at?: string
          created_at?: string
          discipline_code?: string | null
          duration_s?: number
          editable_until?: string
          felt?: NonNullable<Json>
          id?: string
          items?: NonNullable<Json>
          items_total?: number
          notes?: string | null
          payload_hash?: string
          region_sets?: NonNullable<Json>
          rpe?: number | null
          scores?: NonNullable<Json>
          shared?: boolean
          started_at?: string
          tenant_id?: string | null
          title?: string
          tracking?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_logs_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_assignment: {
        Args: {
          p_assignment_id: string
          p_changes: Json
          p_expected_snapshot_id: string
        }
        Returns: string
      }
      apply_calendar_changes: { Args: { p_changes: Json }; Returns: undefined }
      assign_program: {
        Args: {
          p_anchor: string
          p_athletes: Json
          p_program_id: string
          p_request_id: string
          p_start: string
        }
        Returns: undefined
      }
      check_date: { Args: { p_date: string }; Returns: undefined }
      check_day_limit: {
        Args: { p_athletes: string[]; p_dates: string[]; p_tenant: string }
        Returns: undefined
      }
      check_main: { Args: { p_enrollment_id: string }; Returns: undefined }
      close_enrollment: {
        Args: {
          p_enrollment: Omit<
            Database["delivery"]["Tables"]["program_enrollments"]["Row"],
            Database["delivery"]["Tables"]["program_enrollments"]["ComputedFields"]
          >
          p_from: string
          p_request_id: string
        }
        Returns: undefined
      }
      delete_workout_log: { Args: { p_log_id: string }; Returns: undefined }
      emit_program_event: {
        Args: {
          p_athlete: string
          p_ids: string[]
          p_tenant: string
          p_type: string
        }
        Returns: undefined
      }
      end_program: {
        Args: {
          p_enrollment_ids: string[]
          p_from: string
          p_request_id: string
        }
        Returns: undefined
      }
      get_analysis: { Args: { p_weeks?: number }; Returns: Json }
      get_last_results: {
        Args: { p_athlete_user_id: string; p_exercise_ids: string[] }
        Returns: Json
      }
      has_sensitive_consent: { Args: { p_user: string }; Returns: boolean }
      list_athlete_maxes: {
        Args: { p_athlete_user_id?: string }
        Returns: {
          base_exercise_id: string
          by_athlete: boolean
          exercise_id: string
          exercise_name: string
          id: string
          load_g: number
          recorded_at: string
          tenant_id: string
        }[]
      }
      list_paused_workouts: {
        Args: { p_from: string; p_to: string }
        Returns: {
          athlete_user_id: string
          enrollment_id: string
          est_duration_min: number
          id: string
          scheduled_date: string
          title: string
          workout_id: string
        }[]
      }
      lock_athletes: {
        Args: { p_athletes: string[]; p_statuses: string[]; p_tenant: string }
        Returns: undefined
      }
      lock_enrollments: {
        Args: { p_ids: string[]; p_tenant: string }
        Returns: undefined
      }
      lock_my_active_athlete: {
        Args: { p_athlete_user_id: string }
        Returns: string
      }
      log_title: { Args: { p_log_id: string }; Returns: string }
      move_enrollment: {
        Args: {
          p_days: number
          p_end: string
          p_from: string
          p_loose: boolean
          p_pause: string
          p_request_id: string
          p_row: Omit<
            Database["delivery"]["Tables"]["program_enrollments"]["Row"],
            Database["delivery"]["Tables"]["program_enrollments"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      move_note: {
        Args: {
          p_days: number
          p_from: string
          p_kind: string
          p_request_id: string
          p_row: Omit<
            Database["delivery"]["Tables"]["program_enrollments"]["Row"],
            Database["delivery"]["Tables"]["program_enrollments"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      move_program: {
        Args: {
          p_days: number
          p_end: string
          p_enrollment_ids: string[]
          p_from: string
          p_loose?: boolean
          p_request_id: string
        }
        Returns: undefined
      }
      on_account_erased: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_coach_role_granted: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_relationship_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      pause_program: {
        Args: {
          p_end?: string
          p_enrollment_ids: string[]
          p_from: string
          p_loose?: boolean
          p_request_id: string
          p_until?: string
        }
        Returns: undefined
      }
      plan_day: { Args: { p_day: string; p_gaps: Json }; Returns: string }
      preview_program: {
        Args: {
          p_athletes: string[]
          p_dates: string[]
          p_end: string
          p_replace?: boolean
          p_start: string
        }
        Returns: {
          addons: number
          athlete_user_id: string
          busy_days: number
          crowded: Json
          main_end: string
          main_id: string
          main_title: string
        }[]
      }
      program_want: {
        Args: {
          p_enrollment: Omit<
            Database["delivery"]["Tables"]["program_enrollments"]["Row"],
            Database["delivery"]["Tables"]["program_enrollments"]["ComputedFields"]
          >
          p_from: string
          p_plan: Json
        }
        Returns: {
          day: string
          day_id: string
          discipline: string
          minutes: number
          snapshot_id: string
          title: string
          version: number
          week: number
          workout_id: string
        }[]
      }
      purge_old: { Args: Record<PropertyKey, never>; Returns: undefined }
      record_max: {
        Args: {
          p_athlete_user_id?: string
          p_exercise_id: string
          p_id: string
          p_load_g: number
        }
        Returns: undefined
      }
      release_loose: {
        Args: {
          p_from: string
          p_row: Omit<
            Database["delivery"]["Tables"]["program_enrollments"]["Row"],
            Database["delivery"]["Tables"]["program_enrollments"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      remove_technique_note: { Args: { p_id: string }; Returns: undefined }
      resume_program: {
        Args: {
          p_end?: string
          p_enrollment_ids: string[]
          p_on: string
          p_request_id: string
        }
        Returns: undefined
      }
      save_technique_note: {
        Args: {
          p_athlete_user_id: string
          p_body: string
          p_exercise_id: string
          p_id: string
        }
        Returns: undefined
      }
      save_workout_log: {
        Args: { p_expected_version?: number; p_log: Json }
        Returns: number
      }
      set_program_goal: {
        Args: { p_date: string; p_enrollment_ids: string[]; p_name: string }
        Returns: undefined
      }
      set_sensitive_consent: {
        Args: { p_granted: boolean; p_id: string; p_text_version: string }
        Returns: undefined
      }
      start_assignment: {
        Args: { p_assignment_id: string; p_snapshot_id: string }
        Returns: undefined
      }
      store_program: {
        Args: { p_program_id: string; p_tenant: string }
        Returns: Json
      }
      store_snapshot: {
        Args: { p_data: Json; p_tenant: string }
        Returns: string
      }
      sync_enrollment: {
        Args: {
          p_enrollment: Omit<
            Database["delivery"]["Tables"]["program_enrollments"]["Row"],
            Database["delivery"]["Tables"]["program_enrollments"]["ComputedFields"]
          >
          p_from: string
          p_plan: Json
          p_replace: boolean
        }
        Returns: undefined
      }
      undo_move: {
        Args: {
          p_row: Omit<
            Database["delivery"]["Tables"]["program_enrollments"]["Row"],
            Database["delivery"]["Tables"]["program_enrollments"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      undo_program_change: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      update_attention_settings: {
        Args: {
          p_high_effort: number
          p_high_effort_times: number
          p_idle_days: number
          p_missed_in_row: number
          p_warn_no_workouts: boolean
        }
        Returns: undefined
      }
      update_followers: {
        Args: {
          p_enrollment_ids: string[]
          p_from: string
          p_program_id: string
          p_replace?: boolean
        }
        Returns: undefined
      }
      valid_log: { Args: { v: Json }; Returns: boolean }
      valid_score: { Args: { v: Json }; Returns: boolean }
      valid_set_result: { Args: { v: Json }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  identity: {
    Tables: {
      athlete_access: {
        Row: {
          athlete_user_id: string
          coach_user_id: string
          status: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          coach_user_id: string
          status: string
          tenant_id: string
          updated_at?: string
          version: number
        }
        Update: {
          athlete_user_id?: string
          coach_user_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      inbox: {
        Row: {
          event_id: string
          event_type: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_type: string
          received_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          received_at?: string
        }
        Relationships: []
      }
      outbox: {
        Row: {
          attempts: number
          created_at: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          archived_at: string | null
          avatar_path: string | null
          city: string | null
          closes_at: string | null
          contact_whatsapp: string | null
          country: string
          created_at: string
          distance_unit: string
          full_name: string
          last_seen_at: string | null
          locale: string
          status: string
          timezone: string
          updated_at: string
          user_id: string
          week_start: string
          weight_unit: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          avatar_path?: string | null
          city?: string | null
          closes_at?: string | null
          contact_whatsapp?: string | null
          country?: string
          created_at?: string
          distance_unit?: string
          full_name?: string
          last_seen_at?: string | null
          locale?: string
          status?: string
          timezone?: string
          updated_at?: string
          user_id: string
          week_start?: string
          weight_unit?: string
        }
        Update: {
          archived_at?: string | null
          avatar_path?: string | null
          city?: string | null
          closes_at?: string | null
          contact_whatsapp?: string | null
          country?: string
          created_at?: string
          distance_unit?: string
          full_name?: string
          last_seen_at?: string | null
          locale?: string
          status?: string
          timezone?: string
          updated_at?: string
          user_id?: string
          week_start?: string
          weight_unit?: string
        }
        Relationships: []
      }
      request_access: {
        Row: {
          athlete_user_id: string
          coach_user_id: string
          is_open: boolean
          request_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          coach_user_id: string
          is_open: boolean
          request_id: string
        }
        Update: {
          athlete_user_id?: string
          coach_user_id?: string
          is_open?: boolean
          request_id?: string
        }
        Relationships: []
      }
      terms_acceptances: {
        Row: {
          accepted_at: string
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          terms_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          terms_version?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          granted_at: string
          role: string
          tenant_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          role: string
          tenant_id?: string | null
          user_id: string
        }
        Update: {
          granted_at?: string
          role?: string
          tenant_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      become_coach: { Args: Record<PropertyKey, never>; Returns: string }
      close_my_account: { Args: Record<PropertyKey, never>; Returns: string }
      contact: { Args: { p_user: string }; Returns: Record<string, unknown> }
      contact_email: {
        Args: { p_only_confirmed: boolean; p_user: string }
        Returns: string
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      deactivate_user: { Args: { p_user_id: string }; Returns: undefined }
      erase_closed: { Args: Record<PropertyKey, never>; Returns: undefined }
      is_active_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_user_active: { Args: { p_user_id: string }; Returns: boolean }
      list_my_athletes: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_path: string
          contact_whatsapp: string
          full_name: string
          status: string
          tenant_id: string
          user_id: string
        }[]
      }
      list_my_coaches: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_path: string
          full_name: string
          status: string
          tenant_id: string
          user_id: string
        }[]
      }
      list_my_requesters: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_path: string
          full_name: string
          request_id: string
          user_id: string
        }[]
      }
      my_tenant_id: { Args: Record<PropertyKey, never>; Returns: string }
      on_guest_appointment: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_relationship_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_request_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      reopen_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      update_my_profile: {
        Args: {
          p_city?: string
          p_contact_whatsapp?: string
          p_country?: string
          p_distance_unit?: string
          p_full_name?: string
          p_locale?: string
          p_timezone?: string
          p_week_start?: string
          p_weight_unit?: string
        }
        Returns: {
          archived_at: string | null
          avatar_path: string | null
          city: string | null
          closes_at: string | null
          contact_whatsapp: string | null
          country: string
          created_at: string
          distance_unit: string
          full_name: string
          last_seen_at: string | null
          locale: string
          status: string
          timezone: string
          updated_at: string
          user_id: string
          week_start: string
          weight_unit: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  notifications: {
    Tables: {
      charge_notices: {
        Row: {
          amount_cents: number
          bill_interval: string
          body: string | null
          bounced_at: string | null
          charge_at: string
          created_at: string
          delivered_at: string | null
          email_to: string | null
          id: string
          kind: string
          plan_name: string
          provider_id: string | null
          sent_at: string | null
          stripe_subscription_id: string
          subject: string | null
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          bill_interval: string
          body?: string | null
          bounced_at?: string | null
          charge_at: string
          created_at?: string
          delivered_at?: string | null
          email_to?: string | null
          id: string
          kind: string
          plan_name: string
          provider_id?: string | null
          sent_at?: string | null
          stripe_subscription_id: string
          subject?: string | null
          tenant_id: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          bill_interval?: string
          body?: string | null
          bounced_at?: string | null
          charge_at?: string
          created_at?: string
          delivered_at?: string | null
          email_to?: string | null
          id?: string
          kind?: string
          plan_name?: string
          provider_id?: string | null
          sent_at?: string | null
          stripe_subscription_id?: string
          subject?: string | null
          tenant_id?: string
          user_id?: string
        }
        Relationships: []
      }
      coach_settings: {
        Row: {
          athlete_before: boolean
          athlete_before_hours: number
          athlete_day_before: boolean
          athlete_workouts: boolean
          coach_before: boolean
          coach_before_hours: number
          coach_bookings: boolean
          coach_cancellations: boolean
          coach_morning: boolean
          coach_requests: boolean
          coach_user_id: string
          coach_workout_done: boolean
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_before?: boolean
          athlete_before_hours?: number
          athlete_day_before?: boolean
          athlete_workouts?: boolean
          coach_before?: boolean
          coach_before_hours?: number
          coach_bookings?: boolean
          coach_cancellations?: boolean
          coach_morning?: boolean
          coach_requests?: boolean
          coach_user_id: string
          coach_workout_done?: boolean
          tenant_id: string
        }
        Update: {
          athlete_before?: boolean
          athlete_before_hours?: number
          athlete_day_before?: boolean
          athlete_workouts?: boolean
          coach_before?: boolean
          coach_before_hours?: number
          coach_bookings?: boolean
          coach_cancellations?: boolean
          coach_morning?: boolean
          coach_requests?: boolean
          coach_user_id?: string
          coach_workout_done?: boolean
          tenant_id?: string
        }
        Relationships: []
      }
      deliveries: {
        Row: {
          attempts: number
          channel: string
          created_at: string
          dedupe_key: string
          expires_at: string
          id: string
          last_error: string | null
          next_try_at: string
          payload: NonNullable<Json>
          sent_at: string | null
          status: string
          template: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: string
          created_at?: string
          dedupe_key: string
          expires_at: string
          id?: string
          last_error?: string | null
          next_try_at?: string
          payload: NonNullable<Json>
          sent_at?: string | null
          status?: string
          template: string
          user_id: string
        }
        Update: {
          attempts?: number
          channel?: string
          created_at?: string
          dedupe_key?: string
          expires_at?: string
          id?: string
          last_error?: string | null
          next_try_at?: string
          payload?: NonNullable<Json>
          sent_at?: string | null
          status?: string
          template?: string
          user_id?: string
        }
        Relationships: []
      }
      inbox: {
        Row: {
          event_id: string
          event_type: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_type: string
          received_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          received_at?: string
        }
        Relationships: []
      }
      notices: {
        Row: {
          body: string
          category: string
          created_at: string
          data: NonNullable<Json>
          dedupe_key: string
          id: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          category: string
          created_at?: string
          data?: NonNullable<Json>
          dedupe_key: string
          id?: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          data?: NonNullable<Json>
          dedupe_key?: string
          id?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      preferences: {
        Row: {
          email_reminders: boolean
          reminders: boolean
          user_id: string
          workouts: boolean
        }
        ComputedFields: never
        Insert: {
          email_reminders?: boolean
          reminders?: boolean
          user_id: string
          workouts?: boolean
        }
        Update: {
          email_reminders?: boolean
          reminders?: boolean
          user_id?: string
          workouts?: boolean
        }
        Relationships: []
      }
      push_tickets: {
        Row: {
          created_at: string
          ticket_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ticket_id: string
          token: string
        }
        Update: {
          created_at?: string
          ticket_id?: string
          token?: string
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen_at?: string
          platform: string
          token: string
          user_id: string
        }
        Update: {
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_deliveries: {
        Args: { p_limit?: number }
        Returns: {
          email: string
          expires_at: string
          id: string
          payload: Json
          template: string
          tokens: string[]
        }[]
      }
      finish_delivery: {
        Args: {
          p_error?: string
          p_id: string
          p_sent?: Json
          p_tickets?: Json
        }
        Returns: undefined
      }
      finish_tickets: {
        Args: {
          p_checked: string[]
          p_dead_tickets?: string[]
          p_dead_tokens?: string[]
        }
        Returns: undefined
      }
      mark_notices_read: { Args: { p_ids?: string[] }; Returns: undefined }
      notify: {
        Args: {
          p_body: string
          p_category: string
          p_data: Json
          p_expires_at?: string
          p_key: string
          p_push: boolean
          p_title: string
          p_user: string
        }
        Returns: undefined
      }
      on_account_erased: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_appointment_move: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_coach_role_granted: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_event: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_user_deactivated: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      purge_old: { Args: Record<PropertyKey, never>; Returns: undefined }
      queue_charge_notices: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      queue_reminder_email: {
        Args: {
          p_first: Omit<
            Database["scheduling"]["Tables"]["appointments"]["Row"],
            Database["scheduling"]["Tables"]["appointments"]["ComputedFields"]
          >
          p_tz: string
          p_user: string
        }
        Returns: undefined
      }
      queue_reminders: { Args: Record<PropertyKey, never>; Returns: undefined }
      record_email_result: {
        Args: { p_at: string; p_id: string; p_result: string }
        Returns: undefined
      }
      register_push_token: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      remove_push_token: { Args: { p_token: string }; Returns: undefined }
      save_coach_settings: {
        Args: { p_changes: Json }
        Returns: {
          athlete_before: boolean
          athlete_before_hours: number
          athlete_day_before: boolean
          athlete_workouts: boolean
          coach_before: boolean
          coach_before_hours: number
          coach_bookings: boolean
          coach_cancellations: boolean
          coach_morning: boolean
          coach_requests: boolean
          coach_user_id: string
          coach_workout_done: boolean
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "coach_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_preferences: {
        Args: {
          p_email_reminders: boolean
          p_reminders: boolean
          p_workouts: boolean
        }
        Returns: undefined
      }
      tickets_to_check: { Args: { p_limit?: number }; Returns: string[] }
      wake_worker: { Args: Record<PropertyKey, never>; Returns: undefined }
      when_text: { Args: { p_at: string; p_tz: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_app_version: {
        Args: { p_platform: string }
        Returns: {
          latest_version: string
          message: string
          min_version: string
          store_url: string
        }[]
      }
      get_public_prices: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          max_athletes: number
          name: string
          price_month_cents: number
          price_year_cents: number
        }[]
      }
      set_app_version: {
        Args: {
          p_latest_version: string
          p_message?: string
          p_min_version: string
          p_platform: string
          p_store_url?: string
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  roster: {
    Tables: {
      athlete_fees: {
        Row: {
          amount_cents: number
          athlete_user_id: string
          credit_cents: number
          due_day: number | null
          due_on: string | null
          every_count: number
          every_unit: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          athlete_user_id: string
          credit_cents?: number
          due_day?: number | null
          due_on?: string | null
          every_count?: number
          every_unit: string
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          amount_cents?: number
          athlete_user_id?: string
          credit_cents?: number
          due_day?: number | null
          due_on?: string | null
          every_count?: number
          every_unit?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "athlete_fees_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      athlete_payments: {
        Row: {
          amount_cents: number
          athlete_user_id: string
          created_at: string
          credit_after: number
          credit_before: number
          day_before: number | null
          due_after: string | null
          due_before: string | null
          id: string
          method: string
          paid_on: string
          tenant_id: string
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          athlete_user_id: string
          created_at?: string
          credit_after: number
          credit_before: number
          day_before?: number | null
          due_after?: string | null
          due_before?: string | null
          id: string
          method: string
          paid_on: string
          tenant_id: string
          voided_at?: string | null
        }
        Update: {
          amount_cents?: number
          athlete_user_id?: string
          created_at?: string
          credit_after?: number
          credit_before?: number
          day_before?: number | null
          due_after?: string | null
          due_before?: string | null
          id?: string
          method?: string
          paid_on?: string
          tenant_id?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "athlete_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      coaches: {
        Row: {
          coach_user_id: string
          is_listed: boolean
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_user_id: string
          is_listed?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          coach_user_id?: string
          is_listed?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      coaching_relationships: {
        Row: {
          athlete_user_id: string
          coach_user_id: string
          deleted_at: string | null
          ended_at: string | null
          ended_by: string | null
          id: string
          started_at: string
          status: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          coach_user_id: string
          deleted_at?: string | null
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          started_at?: string
          status: string
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          athlete_user_id?: string
          coach_user_id?: string
          deleted_at?: string | null
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          started_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "coaching_relationships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      coaching_requests: {
        Row: {
          athlete_user_id: string
          created_at: string
          decided_at: string | null
          id: string
          message: string | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          created_at?: string
          decided_at?: string | null
          id?: string
          message?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          athlete_user_id?: string
          created_at?: string
          decided_at?: string | null
          id?: string
          message?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaching_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      entitlements: {
        Row: {
          choice_until: string | null
          grace_until: string | null
          keep_athletes: string[]
          max_athletes: number
          plan_code: string
          source_event_id: string | null
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          choice_until?: string | null
          grace_until?: string | null
          keep_athletes?: string[]
          max_athletes?: number
          plan_code?: string
          source_event_id?: string | null
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          choice_until?: string | null
          grace_until?: string | null
          keep_athletes?: string[]
          max_athletes?: number
          plan_code?: string
          source_event_id?: string | null
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "entitlements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      inbox: {
        Row: {
          event_id: string
          event_type: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_type: string
          received_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          received_at?: string
        }
        Relationships: []
      }
      invite_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          label: string | null
          revoked_at: string | null
          tenant_id: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at: string
          id?: string
          label?: string | null
          revoked_at?: string | null
          tenant_id: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          label?: string | null
          revoked_at?: string | null
          tenant_id?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invite_codes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      outbox: {
        Row: {
          attempts: number
          created_at: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_coaching_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      activate_relationship: {
        Args: { p_athlete_user_id: string; p_tenant_id: string }
        Returns: string
      }
      choose_active_athletes: {
        Args: { p_athlete_user_ids: string[] }
        Returns: undefined
      }
      create_invite_code: {
        Args: { p_label?: string }
        Returns: {
          code: string
          created_at: string
          expires_at: string
          id: string
          label: string | null
          revoked_at: string | null
          tenant_id: string
          used_at: string | null
          used_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "invite_codes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_request: {
        Args: { p_request_id: string; p_status: string }
        Returns: undefined
      }
      decline_coaching_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      end_relationship: {
        Args: { p_relationship_id: string }
        Returns: undefined
      }
      finish_relationship: {
        Args: { p_ended_by: string; p_relationship_id: string }
        Returns: undefined
      }
      join_with_invite_code: { Args: { p_code: string }; Returns: string }
      lock_my_athlete: { Args: { p_athlete_user_id: string }; Returns: string }
      next_due: {
        Args: {
          p_count: number
          p_day: number
          p_due: string
          p_times: number
          p_unit: string
        }
        Returns: string
      }
      on_account_erased: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_coach_listing_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_coach_role_granted: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_entitlements_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_user_deactivated: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      record_athlete_payment: {
        Args: {
          p_amount_cents: number
          p_athlete_user_id: string
          p_expected_version: number
          p_id: string
          p_is_complete?: boolean
          p_method: string
          p_next_due?: string
          p_paid_on: string
        }
        Returns: undefined
      }
      remove_athlete_fee: {
        Args: { p_athlete_user_id: string }
        Returns: undefined
      }
      revoke_invite_code: {
        Args: { p_invite_code_id: string }
        Returns: undefined
      }
      send_coaching_request: {
        Args: { p_message?: string; p_tenant_id: string }
        Returns: string
      }
      set_athlete_fee: {
        Args: {
          p_amount_cents: number
          p_athlete_user_id: string
          p_due_on: string
          p_every_count: number
          p_every_unit: string
          p_expected_version: number
        }
        Returns: number
      }
      set_relationship_status: {
        Args: { p_relationship_id: string; p_status: string }
        Returns: undefined
      }
      unfreeze_athlete: {
        Args: { p_athlete_user_id: string }
        Returns: undefined
      }
      void_athlete_payment: { Args: { p_id: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  scheduling: {
    Tables: {
      appointment_types: {
        Row: {
          audience: string
          auto_confirm: boolean
          change_limit_hours: number
          created_at: string
          deleted_at: string | null
          duration_min: number
          id: string
          kind: string
          limit_period: string
          max_per_athlete: number | null
          name: string
          tenant_id: string
          booking_role: string | null
        }
        ComputedFields: "booking_role"
        Insert: {
          audience?: string
          auto_confirm?: boolean
          change_limit_hours?: number
          created_at?: string
          deleted_at?: string | null
          duration_min: number
          id: string
          kind: string
          limit_period?: string
          max_per_athlete?: number | null
          name: string
          tenant_id: string
        }
        Update: {
          audience?: string
          auto_confirm?: boolean
          change_limit_hours?: number
          created_at?: string
          deleted_at?: string | null
          duration_min?: number
          id?: string
          kind?: string
          limit_period?: string
          max_per_athlete?: number | null
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_types_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      appointments: {
        Row: {
          as_guest: boolean
          athlete_user_id: string
          booked_by: string
          cancelled_by: string | null
          created_at: string
          ends_at: string
          expires_at: string | null
          id: string
          kind: string
          late_cancel: boolean
          location_id: string | null
          location_name: string | null
          move_ends_at: string | null
          move_expires_at: string | null
          move_location_id: string | null
          move_location_name: string | null
          move_starts_at: string | null
          series_id: string | null
          starts_at: string
          status: string
          tenant_id: string
          title: string
          type_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          as_guest?: boolean
          athlete_user_id: string
          booked_by: string
          cancelled_by?: string | null
          created_at?: string
          ends_at: string
          expires_at?: string | null
          id: string
          kind: string
          late_cancel?: boolean
          location_id?: string | null
          location_name?: string | null
          move_ends_at?: string | null
          move_expires_at?: string | null
          move_location_id?: string | null
          move_location_name?: string | null
          move_starts_at?: string | null
          series_id?: string | null
          starts_at: string
          status: string
          tenant_id: string
          title: string
          type_id?: string | null
          updated_at?: string
        }
        Update: {
          as_guest?: boolean
          athlete_user_id?: string
          booked_by?: string
          cancelled_by?: string | null
          created_at?: string
          ends_at?: string
          expires_at?: string | null
          id?: string
          kind?: string
          late_cancel?: boolean
          location_id?: string | null
          location_name?: string | null
          move_ends_at?: string | null
          move_expires_at?: string | null
          move_location_id?: string | null
          move_location_name?: string | null
          move_starts_at?: string | null
          series_id?: string | null
          starts_at?: string
          status?: string
          tenant_id?: string
          title?: string
          type_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_move_location_id_fkey"
            columns: ["move_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "appointments_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "appointment_types"
            referencedColumns: ["id"]
          },
        ]
      }
      athlete_access: {
        Row: {
          athlete_user_id: string
          can_book: boolean
          can_move: boolean
          status: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          can_book?: boolean
          can_move?: boolean
          status: string
          tenant_id: string
          updated_at?: string
          version: number
        }
        Update: {
          athlete_user_id?: string
          can_book?: boolean
          can_move?: boolean
          status?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      athlete_limits: {
        Row: {
          athlete_user_id: string
          max_per_athlete: number
          tenant_id: string
          type_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          max_per_athlete: number
          tenant_id: string
          type_id: string
        }
        Update: {
          athlete_user_id?: string
          max_per_athlete?: number
          tenant_id?: string
          type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "athlete_limits_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "appointment_types"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_rules: {
        Row: {
          end_min: number
          id: string
          location_id: string | null
          start_min: number
          tenant_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          end_min: number
          id?: string
          location_id?: string | null
          start_min: number
          tenant_id: string
          weekday: number
        }
        Update: {
          end_min?: number
          id?: string
          location_id?: string | null
          start_min?: number
          tenant_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "availability_rules_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "availability_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      booking_settings: {
        Row: {
          buffer_min: number
          max_per_day: number | null
          min_notice_hours: number
          tenant_id: string
          window_weeks: number
        }
        ComputedFields: never
        Insert: {
          buffer_min?: number
          max_per_day?: number | null
          min_notice_hours?: number
          tenant_id: string
          window_weeks?: number
        }
        Update: {
          buffer_min?: number
          max_per_day?: number | null
          min_notice_hours?: number
          tenant_id?: string
          window_weeks?: number
        }
        Relationships: [
          {
            foreignKeyName: "booking_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      busy_blocks: {
        Row: {
          ends_at: string
          starts_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          ends_at: string
          starts_at: string
          tenant_id: string
        }
        Update: {
          ends_at?: string
          starts_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "busy_blocks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      coaches: {
        Row: {
          coach_user_id: string
          has_plan: boolean
          plan_version: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          coach_user_id: string
          has_plan?: boolean
          plan_version?: number
          tenant_id: string
        }
        Update: {
          coach_user_id?: string
          has_plan?: boolean
          plan_version?: number
          tenant_id?: string
        }
        Relationships: []
      }
      days_off: {
        Row: {
          day: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          tenant_id: string
        }
        Update: {
          day?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "days_off_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      inbox: {
        Row: {
          event_id: string
          event_type: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_type: string
          received_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          received_at?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          address: string | null
          created_at: string
          deleted_at: string | null
          directions: string | null
          id: string
          name: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          deleted_at?: string | null
          directions?: string | null
          id: string
          name: string
          tenant_id: string
        }
        Update: {
          address?: string | null
          created_at?: string
          deleted_at?: string | null
          directions?: string | null
          id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      outbox: {
        Row: {
          attempts: number
          created_at: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      appointment: {
        Args: { p_id: string }
        Returns: {
          as_guest: boolean
          athlete_user_id: string
          booked_by: string
          cancelled_by: string | null
          created_at: string
          ends_at: string
          expires_at: string | null
          id: string
          kind: string
          late_cancel: boolean
          location_id: string | null
          location_name: string | null
          move_ends_at: string | null
          move_expires_at: string | null
          move_location_id: string | null
          move_location_name: string | null
          move_starts_at: string | null
          series_id: string | null
          starts_at: string
          status: string
          tenant_id: string
          title: string
          type_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      book_appointment: {
        Args: { p_id: string; p_starts_at: string; p_type_id: string }
        Returns: string
      }
      booking_role: {
        Args: {
          p_type: Omit<
            Database["scheduling"]["Tables"]["appointment_types"]["Row"],
            Database["scheduling"]["Tables"]["appointment_types"]["ComputedFields"]
          >
        }
        Returns: string
      }
      bookings_left: {
        Args: { p_day: string; p_type_id: string }
        Returns: number
      }
      bookings_left_for: {
        Args: {
          p_athlete: string
          p_day: string
          p_ignore: string
          p_role: string
          p_type: Omit<
            Database["scheduling"]["Tables"]["appointment_types"]["Row"],
            Database["scheduling"]["Tables"]["appointment_types"]["ComputedFields"]
          >
          p_tz: string
        }
        Returns: number
      }
      cancel_appointment: {
        Args: { p_following?: boolean; p_id: string }
        Returns: undefined
      }
      cancel_future: {
        Args: { p_tenant: string; p_user: string }
        Returns: undefined
      }
      change_appointment: {
        Args: { p_id: string; p_starts_at: string }
        Returns: string
      }
      check_coach_time: {
        Args: {
          p_duration: number
          p_ignore: string
          p_kind: string
          p_location: string
          p_starts_at: string
          p_tenant: string
        }
        Returns: string
      }
      confirm_appointment: { Args: { p_id: string }; Returns: undefined }
      create_appointment: {
        Args: {
          p_athlete_user_id: string
          p_duration_min: number
          p_id: string
          p_kind: string
          p_location_id?: string
          p_starts_at: string
          p_type_id?: string
          p_weeks?: number
        }
        Returns: number
      }
      delete_appointment_type: { Args: { p_id: string }; Returns: undefined }
      delete_location: { Args: { p_id: string }; Returns: undefined }
      emit: {
        Args: {
          a: Omit<
            Database["scheduling"]["Tables"]["appointments"]["Row"],
            Database["scheduling"]["Tables"]["appointments"]["ComputedFields"]
          >
          p_by: string
          p_event: string
        }
        Returns: undefined
      }
      expire_requests: { Args: { p_tenant?: string }; Returns: undefined }
      free_slots: {
        Args: {
          p_from: string
          p_ignore?: string
          p_to: string
          p_type_id: string
        }
        Returns: {
          location_id: string
          location_name: string
          starts_at: string
        }[]
      }
      get_appointment_place: {
        Args: { p_id: string }
        Returns: {
          address: string
          directions: string
          video_url: string
        }[]
      }
      lock_my_agenda: { Args: { p_needs_plan?: boolean }; Returns: string }
      move_appointment: {
        Args: {
          p_duration_min: number
          p_id: string
          p_kind: string
          p_location_id?: string
          p_starts_at: string
        }
        Returns: undefined
      }
      on_account_erased: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_coach_role_granted: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_entitlements_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_relationship_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_user_deactivated: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      pick_slot: {
        Args: {
          p_ignore: string
          p_role: string
          p_starts_at: string
          p_type: Omit<
            Database["scheduling"]["Tables"]["appointment_types"]["Row"],
            Database["scheduling"]["Tables"]["appointment_types"]["ComputedFields"]
          >
        }
        Returns: Record<string, unknown>
      }
      respond_appointment: {
        Args: { p_accept: boolean; p_id: string }
        Returns: undefined
      }
      respond_move: {
        Args: { p_accept: boolean; p_id: string; p_starts_at: string }
        Returns: undefined
      }
      save_appointment_type: {
        Args: {
          p_audience?: string
          p_auto_confirm?: boolean
          p_change_limit_hours?: number
          p_duration_min: number
          p_id: string
          p_kind: string
          p_limit_period?: string
          p_max_per_athlete?: number
          p_name: string
        }
        Returns: undefined
      }
      save_availability: { Args: { p_rules: Json }; Returns: undefined }
      save_booking_settings: {
        Args: {
          p_buffer_min: number
          p_max_per_day: number
          p_min_notice_hours: number
          p_window_weeks: number
        }
        Returns: undefined
      }
      save_location: {
        Args: {
          p_address?: string
          p_directions?: string
          p_id: string
          p_name: string
        }
        Returns: undefined
      }
      set_athlete_booking: {
        Args: {
          p_athlete_ids: string[]
          p_can_book: boolean
          p_can_move?: boolean
        }
        Returns: undefined
      }
      set_athlete_limit: {
        Args: { p_athlete_user_id: string; p_max: number; p_type_id: string }
        Returns: undefined
      }
      set_day_off: {
        Args: { p_day: string; p_off: boolean }
        Returns: undefined
      }
      slots: {
        Args: {
          p_athlete: string
          p_from: string
          p_ignore: string
          p_role: string
          p_to: string
          p_type: Omit<
            Database["scheduling"]["Tables"]["appointment_types"]["Row"],
            Database["scheduling"]["Tables"]["appointment_types"]["ComputedFields"]
          >
        }
        Returns: {
          location_id: string
          location_name: string
          starts_at: string
        }[]
      }
      upcoming: {
        Args: { p_until: string }
        Returns: {
          as_guest: boolean
          athlete_user_id: string
          booked_by: string
          cancelled_by: string | null
          created_at: string
          ends_at: string
          expires_at: string | null
          id: string
          kind: string
          late_cancel: boolean
          location_id: string | null
          location_name: string | null
          move_ends_at: string | null
          move_expires_at: string | null
          move_location_id: string | null
          move_location_name: string | null
          move_starts_at: string | null
          series_id: string | null
          starts_at: string
          status: string
          tenant_id: string
          title: string
          type_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  training: {
    Tables: {
      ai_draft_requests: {
        Row: {
          coach_user_id: string
          cost_usd_micros: number
          created_at: string
          draft: Json | null
          expires_at: string
          finished_at: string | null
          id: string
          input_tokens: number | null
          model: string
          month: string
          output_tokens: number | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          coach_user_id: string
          cost_usd_micros: number
          created_at?: string
          draft?: Json | null
          expires_at?: string
          finished_at?: string | null
          id: string
          input_tokens?: number | null
          model: string
          month: string
          output_tokens?: number | null
          status?: string
          tenant_id: string
        }
        Update: {
          coach_user_id?: string
          cost_usd_micros?: number
          created_at?: string
          draft?: Json | null
          expires_at?: string
          finished_at?: string | null
          id?: string
          input_tokens?: number | null
          model?: string
          month?: string
          output_tokens?: number | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_draft_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      ai_settings: {
        Row: {
          enabled: boolean
          id: boolean
          input_usd_micros_mtok: number
          max_failed_day: number
          max_input_chars: number
          max_output_tokens: number
          model: string
          monthly_cap_usd_micros: number
          output_usd_micros_mtok: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: boolean
          input_usd_micros_mtok: number
          max_failed_day: number
          max_input_chars: number
          max_output_tokens: number
          model: string
          monthly_cap_usd_micros: number
          output_usd_micros_mtok: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: boolean
          input_usd_micros_mtok?: number
          max_failed_day?: number
          max_input_chars?: number
          max_output_tokens?: number
          model?: string
          monthly_cap_usd_micros?: number
          output_usd_micros_mtok?: number
          updated_at?: string
        }
        Relationships: []
      }
      athlete_access: {
        Row: {
          athlete_user_id: string
          status: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          athlete_user_id: string
          status: string
          tenant_id: string
          updated_at?: string
          version: number
        }
        Update: {
          athlete_user_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      body_regions: {
        Row: {
          code: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          name: string
          position: number
        }
        Update: {
          code?: string
          name?: string
          position?: number
        }
        Relationships: []
      }
      coaches: {
        Row: {
          coach_user_id: string
          is_listed: boolean
          tenant_id: string
          updated_at: string
          use_afondo_library: boolean
        }
        ComputedFields: never
        Insert: {
          coach_user_id: string
          is_listed?: boolean
          tenant_id: string
          updated_at?: string
          use_afondo_library?: boolean
        }
        Update: {
          coach_user_id?: string
          is_listed?: boolean
          tenant_id?: string
          updated_at?: string
          use_afondo_library?: boolean
        }
        Relationships: []
      }
      disciplines: {
        Row: {
          code: string
          name: string
          position: number
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          name: string
          position: number
          tenant_id?: string | null
        }
        Update: {
          code?: string
          name?: string
          position?: number
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "disciplines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      entitlements: {
        Row: {
          max_ai_drafts_month: number
          max_workouts: number | null
          plan_code: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          max_ai_drafts_month?: number
          max_workouts?: number | null
          plan_code?: string
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          max_ai_drafts_month?: number
          max_workouts?: number | null
          plan_code?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "entitlements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      exercise_groups: {
        Row: {
          code: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          name: string
          position: number
        }
        Update: {
          code?: string
          name?: string
          position?: number
        }
        Relationships: []
      }
      exercise_muscles: {
        Row: {
          exercise_id: string
          muscle_code: string
          role: string
        }
        ComputedFields: never
        Insert: {
          exercise_id: string
          muscle_code: string
          role: string
        }
        Update: {
          exercise_id?: string
          muscle_code?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_muscles_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_muscles_muscle_code_fkey"
            columns: ["muscle_code"]
            isOneToOne: false
            referencedRelation: "muscles"
            referencedColumns: ["code"]
          },
        ]
      }
      exercises: {
        Row: {
          archived_at: string | null
          created_at: string
          equipment: string[]
          group_code: string
          id: string
          name: string
          source_exercise_id: string | null
          technique_notes: string | null
          tenant_id: string | null
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          equipment?: string[]
          group_code: string
          id?: string
          name: string
          source_exercise_id?: string | null
          technique_notes?: string | null
          tenant_id?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          equipment?: string[]
          group_code?: string
          id?: string
          name?: string
          source_exercise_id?: string | null
          technique_notes?: string | null
          tenant_id?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_group_code_fkey"
            columns: ["group_code"]
            isOneToOne: false
            referencedRelation: "exercise_groups"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "exercises_source_exercise_id_fkey"
            columns: ["source_exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      hidden_disciplines: {
        Row: {
          discipline_code: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          discipline_code: string
          tenant_id: string
        }
        Update: {
          discipline_code?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_disciplines_discipline_code_fkey"
            columns: ["discipline_code"]
            isOneToOne: false
            referencedRelation: "disciplines"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "hidden_disciplines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      hidden_formats: {
        Row: {
          format_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          format_id: string
          tenant_id: string
        }
        Update: {
          format_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_formats_format_id_fkey"
            columns: ["format_id"]
            isOneToOne: false
            referencedRelation: "workout_formats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_formats_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      inbox: {
        Row: {
          event_id: string
          event_type: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          event_type: string
          received_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          received_at?: string
        }
        Relationships: []
      }
      muscles: {
        Row: {
          code: string
          name: string
          position: number
          region_code: string
          view: string
        }
        ComputedFields: never
        Insert: {
          code: string
          name: string
          position: number
          region_code: string
          view: string
        }
        Update: {
          code?: string
          name?: string
          position?: number
          region_code?: string
          view?: string
        }
        Relationships: [
          {
            foreignKeyName: "muscles_region_code_fkey"
            columns: ["region_code"]
            isOneToOne: false
            referencedRelation: "body_regions"
            referencedColumns: ["code"]
          },
        ]
      }
      outbox: {
        Row: {
          attempts: number
          created_at: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      program_days: {
        Row: {
          data: NonNullable<Json>
          id: string
          is_custom: boolean
          position: number
          program_id: string
          removed_at: string | null
          source_workout_id: string | null
          tenant_id: string
          version: number
          week_no: number
          weekday: number
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          id: string
          is_custom?: boolean
          position?: number
          program_id: string
          removed_at?: string | null
          source_workout_id?: string | null
          tenant_id: string
          version?: number
          week_no: number
          weekday: number
        }
        Update: {
          data?: NonNullable<Json>
          id?: string
          is_custom?: boolean
          position?: number
          program_id?: string
          removed_at?: string | null
          source_workout_id?: string | null
          tenant_id?: string
          version?: number
          week_no?: number
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "program_days_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_days_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      programs: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          last_request_id: string | null
          objective: string | null
          phases: string[]
          tenant_id: string
          title: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id: string
          last_request_id?: string | null
          objective?: string | null
          phases: string[]
          tenant_id: string
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          last_request_id?: string | null
          objective?: string | null
          phases?: string[]
          tenant_id?: string
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "programs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      workout_drafts: {
        Row: {
          data: NonNullable<Json>
          tenant_id: string
          token: string
          updated_at: string
          workout_id: string
          workout_version: number
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          tenant_id: string
          token?: string
          updated_at?: string
          workout_id: string
          workout_version: number
        }
        Update: {
          data?: NonNullable<Json>
          tenant_id?: string
          token?: string
          updated_at?: string
          workout_id?: string
          workout_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_drafts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "workout_drafts_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: true
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_formats: {
        Row: {
          archived_at: string | null
          base_type: string
          category: string
          code: string | null
          created_at: string
          id: string
          name: string
          parameters: NonNullable<Json>
          position: number
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          base_type: string
          category: string
          code?: string | null
          created_at?: string
          id?: string
          name: string
          parameters?: NonNullable<Json>
          position?: number
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          base_type?: string
          category?: string
          code?: string | null
          created_at?: string
          id?: string
          name?: string
          parameters?: NonNullable<Json>
          position?: number
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_formats_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      workout_removals: {
        Row: {
          reason: string
          removed_at: string
          tenant_id: string
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          reason: string
          removed_at?: string
          tenant_id: string
          workout_id: string
        }
        Update: {
          reason?: string
          removed_at?: string
          tenant_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_removals_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: true
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_versions: {
        Row: {
          data: NonNullable<Json>
          exercise_ids: string[]
          format_ids: string[]
          replaced_at: string
          version: number
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          exercise_ids: string[]
          format_ids: string[]
          replaced_at?: string
          version: number
          workout_id: string
        }
        Update: {
          data?: NonNullable<Json>
          exercise_ids?: string[]
          format_ids?: string[]
          replaced_at?: string
          version?: number
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_versions_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workouts: {
        Row: {
          coach_notes: string | null
          content: NonNullable<Json>
          created_at: string
          deleted_at: string | null
          difficulty: string
          discipline_code: string
          equipment: string[]
          est_duration_min: number | null
          exercise_ids: string[]
          format_ids: string[]
          id: string
          objective: string | null
          tenant_id: string
          title: string
          updated_at: string
          version: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          coach_notes?: string | null
          content?: NonNullable<Json>
          created_at?: string
          deleted_at?: string | null
          difficulty?: string
          discipline_code: string
          equipment?: string[]
          est_duration_min?: number | null
          exercise_ids?: string[]
          format_ids?: string[]
          id: string
          objective?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          version?: number
          visibility?: string
        }
        Update: {
          coach_notes?: string | null
          content?: NonNullable<Json>
          created_at?: string
          deleted_at?: string | null
          difficulty?: string
          discipline_code?: string
          equipment?: string[]
          est_duration_min?: number | null
          exercise_ids?: string[]
          format_ids?: string[]
          id?: string
          objective?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
          version?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_discipline_code_fkey"
            columns: ["discipline_code"]
            isOneToOne: false
            referencedRelation: "disciplines"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "workouts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_program_day: {
        Args: { p_changes: Json; p_day_id: string; p_expected_version: number }
        Returns: number
      }
      ai_spent: { Args: Record<PropertyKey, never>; Returns: number }
      ai_uses: { Args: { p_month: string; p_tenant: string }; Returns: number }
      apply_program_changes: {
        Args: {
          p_changes: Json
          p_expected_version: number
          p_program_id: string
          p_request_id: string
        }
        Returns: number
      }
      can_edit: { Args: { p_owner_tenant: string }; Returns: boolean }
      can_log_workout: { Args: { p_workout_id: string }; Returns: boolean }
      check_exercise_limit: { Args: { p_tenant: string }; Returns: undefined }
      check_plan: { Args: { p_tenant: string }; Returns: undefined }
      check_program_limit: { Args: { p_tenant: string }; Returns: undefined }
      check_workout_limit: { Args: { p_tenant: string }; Returns: undefined }
      clean_discipline_name: { Args: { p_name: string }; Returns: string }
      copy_exercise: {
        Args: { p_exercise_id: string; p_name?: string }
        Returns: string
      }
      copy_program: {
        Args: { p_new_id: string; p_program_id: string }
        Returns: string
      }
      copy_workout: {
        Args: { p_new_id: string; p_workout_id: string }
        Returns: string
      }
      create_discipline: { Args: { p_name: string }; Returns: string }
      create_exercise: {
        Args: {
          p_equipment?: string[]
          p_for_afondo?: boolean
          p_group_code: string
          p_muscles?: Json
          p_name: string
          p_technique_notes?: string
          p_video_url?: string
        }
        Returns: string
      }
      create_format: {
        Args: {
          p_base_type: string
          p_category: string
          p_for_afondo?: boolean
          p_name: string
          p_parameters?: Json
        }
        Returns: string
      }
      create_program: {
        Args: { p_program_id: string; p_title: string; p_weeks?: number }
        Returns: string
      }
      create_workout: {
        Args: {
          p_discipline_code?: string
          p_title?: string
          p_workout_id: string
        }
        Returns: string
      }
      creation_scope: { Args: { p_for_afondo: boolean }; Returns: string }
      custom_snapshot: {
        Args: { p_base: Json; p_changes: Json; p_tenant: string }
        Returns: Json
      }
      deliver_ai_draft: {
        Args: {
          p_draft: Json
          p_input_tokens: number
          p_output_tokens: number
          p_request_id: string
        }
        Returns: boolean
      }
      discard_workout_draft: {
        Args: { p_token: string; p_workout_id: string }
        Returns: undefined
      }
      discipline_name: { Args: { p_code: string }; Returns: string }
      exercise_ref: {
        Args: { p_exercise_id: string }
        Returns: Record<string, unknown>
      }
      exercises_json: { Args: { p_ids: string[] }; Returns: Json }
      finish_workout_draft: {
        Args: { p_token: string; p_workout_id: string }
        Returns: number
      }
      formats_json: { Args: { p_ids: string[] }; Returns: Json }
      get_ai_report: { Args: Record<PropertyKey, never>; Returns: Json }
      get_ai_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      get_workout: { Args: { p_workout_id: string }; Returns: Json }
      listed_tenants: { Args: Record<PropertyKey, never>; Returns: string[] }
      lock_my_program: {
        Args: { p_program_id: string }
        Returns: {
          created_at: string
          deleted_at: string | null
          id: string
          last_request_id: string | null
          objective: string | null
          phases: string[]
          tenant_id: string
          title: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "programs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lock_my_workout: {
        Args: { p_workout_id: string }
        Returns: {
          coach_notes: string | null
          content: NonNullable<Json>
          created_at: string
          deleted_at: string | null
          difficulty: string
          discipline_code: string
          equipment: string[]
          est_duration_min: number | null
          exercise_ids: string[]
          format_ids: string[]
          id: string
          objective: string | null
          tenant_id: string
          title: string
          updated_at: string
          version: number
          visibility: string
        }
        SetofOptions: {
          from: "*"
          to: "workouts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      moderate_workout: {
        Args: { p_reason: string; p_workout_id: string }
        Returns: undefined
      }
      on_account_erased: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_coach_listing_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_coach_role_granted: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_entitlements_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      on_relationship_changed: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      program_plan: {
        Args: { p_program_id: string; p_tenant: string }
        Returns: {
          data: Json
          day_id: string
          version: number
          week_no: number
          weekday: number
          workout_id: string
        }[]
      }
      purge_ai_drafts: { Args: Record<PropertyKey, never>; Returns: undefined }
      purge_archived: { Args: Record<PropertyKey, never>; Returns: undefined }
      removed_workouts: { Args: Record<PropertyKey, never>; Returns: string[] }
      rename_discipline: {
        Args: { p_code: string; p_name: string }
        Returns: undefined
      }
      reserve_ai_draft: {
        Args: { p_chars: number; p_request_id: string }
        Returns: Json
      }
      resolve_content: {
        Args: {
          p_content: Json
          p_old_exercises: string[]
          p_old_formats: string[]
          p_tenant: string
        }
        Returns: Record<string, unknown>
      }
      save_workout: {
        Args: {
          p_coach_notes?: string
          p_content?: Json
          p_difficulty?: string
          p_discipline_code?: string
          p_equipment?: string[]
          p_est_duration_min?: number
          p_expected_version: number
          p_objective?: string
          p_title?: string
          p_workout_id: string
        }
        Returns: number
      }
      save_workout_draft: {
        Args: {
          p_data: Json
          p_token: string
          p_workout_id: string
          p_workout_version: number
        }
        Returns: string
      }
      set_ai_settings: {
        Args: {
          p_enabled?: boolean
          p_input_usd_micros_mtok?: number
          p_max_failed_day?: number
          p_max_input_chars?: number
          p_max_output_tokens?: number
          p_model?: string
          p_monthly_cap_usd_micros?: number
          p_output_usd_micros_mtok?: number
        }
        Returns: undefined
      }
      set_discipline_in_use: {
        Args: { p_code: string; p_in_use: boolean }
        Returns: undefined
      }
      set_exercise_archived: {
        Args: { p_archived: boolean; p_exercise_id: string }
        Returns: undefined
      }
      set_exercise_muscles: {
        Args: { p_exercise_id: string; p_muscles: Json }
        Returns: undefined
      }
      set_format_archived: {
        Args: { p_archived: boolean; p_format_id: string }
        Returns: undefined
      }
      set_format_in_use: {
        Args: { p_format_id: string; p_in_use: boolean }
        Returns: undefined
      }
      set_program_deleted: {
        Args: { p_deleted: boolean; p_program_id: string }
        Returns: undefined
      }
      set_use_afondo_library: { Args: { p_use: boolean }; Returns: undefined }
      set_workout_deleted: {
        Args: { p_deleted: boolean; p_workout_id: string }
        Returns: undefined
      }
      set_workout_visibility: {
        Args: { p_visibility: string; p_workout_id: string }
        Returns: undefined
      }
      update_exercise: {
        Args: {
          p_equipment?: string[]
          p_exercise_id: string
          p_group_code?: string
          p_muscles?: Json
          p_name?: string
          p_technique_notes?: string
          p_video_url?: string
        }
        Returns: undefined
      }
      update_format: {
        Args: {
          p_category?: string
          p_format_id: string
          p_name?: string
          p_parameters?: Json
        }
        Returns: undefined
      }
      valid_block: { Args: { v: Json }; Returns: boolean }
      valid_felt: { Args: { v: Json }; Returns: boolean }
      valid_format_parameters: {
        Args: { p_base_type: string; p_params: Json }
        Returns: boolean
      }
      valid_item: { Args: { v: Json }; Returns: boolean }
      valid_key: { Args: { v: Json }; Returns: boolean }
      valid_load: { Args: { v: Json }; Returns: boolean }
      valid_num: {
        Args: { halves?: boolean; hi: number; lo: number; v: Json }
        Returns: boolean
      }
      valid_range: {
        Args: { halves?: boolean; hi: number; lo: number; v: Json }
        Returns: boolean
      }
      valid_reps: { Args: { v: Json }; Returns: boolean }
      valid_set: { Args: { v: Json }; Returns: boolean }
      valid_technique: { Args: { v: Json }; Returns: boolean }
      valid_text: { Args: { p_max: number; v: Json }; Returns: boolean }
      valid_uuid: { Args: { v: Json }; Returns: boolean }
      valid_video_url: { Args: { p_url: string }; Returns: boolean }
      valid_workout_content: { Args: { v: Json }; Returns: boolean }
      workout_snapshot: {
        Args: { p_tenant: string; p_workout_id: string }
        Returns: Record<string, unknown>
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
  billing: {
    Enums: {},
  },
  coaching: {
    Enums: {},
  },
  delivery: {
    Enums: {},
  },
  identity: {
    Enums: {},
  },
  notifications: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
  roster: {
    Enums: {},
  },
  scheduling: {
    Enums: {},
  },
  training: {
    Enums: {},
  },
} as const
