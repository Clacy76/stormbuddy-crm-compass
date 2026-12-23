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
      access_audit: {
        Row: {
          action: string
          actor: string | null
          at: string
          company_id: string
          detail: string
          id: number
          lead_rec_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          at?: string
          company_id: string
          detail?: string
          id?: never
          lead_rec_id?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          at?: string
          company_id?: string
          detail?: string
          id?: never
          lead_rec_id?: string | null
        }
        Relationships: []
      }
      account_consolidation_grants: {
        Row: {
          company_id: string
          consolidation_id: string
          granted_at: string
          id: string
          revoked_at: string | null
          revoked_by: string | null
          role: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          consolidation_id: string
          granted_at?: string
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role: string
        }
        Update: {
          company_id?: string
          consolidation_id?: string
          granted_at?: string
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_consolidation_grants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_consolidation_grants_consolidation_id_fkey"
            columns: ["consolidation_id"]
            isOneToOne: false
            referencedRelation: "account_consolidations"
            referencedColumns: ["id"]
          },
        ]
      }
      account_consolidations: {
        Row: {
          alternate_email: string
          alternate_user_id: string
          alternate_verified_at: string | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          expires_at: string
          id: string
          primary_email: string
          primary_user_id: string
          primary_verified_at: string
          revoke_reason: string | null
          revoked_at: string | null
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          alternate_email: string
          alternate_user_id: string
          alternate_verified_at?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          primary_email: string
          primary_user_id: string
          primary_verified_at?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          status?: string
          token_hash: string
        }
        Update: {
          alternate_email?: string
          alternate_user_id?: string
          alternate_verified_at?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          primary_email?: string
          primary_user_id?: string
          primary_verified_at?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          status?: string
          token_hash?: string
        }
        Relationships: []
      }
      account_deletion_requests: {
        Row: {
          id: string
          requested_at: string
          retention_note: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          requested_at?: string
          retention_note?: string | null
          status?: string
          user_id: string
        }
        Update: {
          id?: string
          requested_at?: string
          retention_note?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      app_notifications: {
        Row: {
          body: string
          company_id: string
          created_at: string
          href: string
          id: string
          kind: string
          metadata: NonNullable<Json>
          read_at: string | null
          recipient_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          company_id: string
          created_at?: string
          href: string
          id?: string
          kind: string
          metadata?: NonNullable<Json>
          read_at?: string | null
          recipient_id: string
          title: string
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          href?: string
          id?: string
          kind?: string
          metadata?: NonNullable<Json>
          read_at?: string | null
          recipient_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_notifications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      app_user_connections: {
        Row: {
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          gmail_send_only_at: string | null
          id: string
          mailbox_email: string | null
          reconnect_required: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          gmail_send_only_at?: string | null
          id?: string
          mailbox_email?: string | null
          reconnect_required?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          gmail_send_only_at?: string | null
          id?: string
          mailbox_email?: string | null
          reconnect_required?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      billing_entitlements: {
        Row: {
          agents: string[]
          billing_cycle: string
          company_id: string | null
          created_at: string
          current_period_end: string | null
          environment: string
          external_company_id: string
          external_customer_id: string | null
          external_source: string
          external_subscription_id: string
          external_user_id: string | null
          id: string
          jackie: boolean
          owner_email: string
          product_area: string
          product_key: string
          seat_limit: number
          source_event_id: string | null
          source_occurred_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agents?: string[]
          billing_cycle?: string
          company_id?: string | null
          created_at?: string
          current_period_end?: string | null
          environment?: string
          external_company_id: string
          external_customer_id?: string | null
          external_source?: string
          external_subscription_id: string
          external_user_id?: string | null
          id?: string
          jackie?: boolean
          owner_email: string
          product_area?: string
          product_key: string
          seat_limit?: number
          source_event_id?: string | null
          source_occurred_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          agents?: string[]
          billing_cycle?: string
          company_id?: string | null
          created_at?: string
          current_period_end?: string | null
          environment?: string
          external_company_id?: string
          external_customer_id?: string | null
          external_source?: string
          external_subscription_id?: string
          external_user_id?: string | null
          id?: string
          jackie?: boolean
          owner_email?: string
          product_area?: string
          product_key?: string
          seat_limit?: number
          source_event_id?: string | null
          source_occurred_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_entitlements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_events: {
        Row: {
          attempts: number
          company_id: string | null
          environment: string
          event_id: string
          id: string
          kind: string
          last_error: string | null
          occurred_at: string | null
          payload: NonNullable<Json>
          processed_at: string
          processing_status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          company_id?: string | null
          environment: string
          event_id: string
          id?: string
          kind: string
          last_error?: string | null
          occurred_at?: string | null
          payload: NonNullable<Json>
          processed_at?: string
          processing_status?: string
        }
        Update: {
          attempts?: number
          company_id?: string | null
          environment?: string
          event_id?: string
          id?: string
          kind?: string
          last_error?: string | null
          occurred_at?: string | null
          payload?: NonNullable<Json>
          processed_at?: string
          processing_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      buddy_conversation: {
        Row: {
          company_id: string | null
          data: NonNullable<Json>
          id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          data: NonNullable<Json>
          id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          data?: NonNullable<Json>
          id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buddy_conversation_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      buddy_messages: {
        Row: {
          company_id: string | null
          created_at: string
          data: NonNullable<Json>
          id: number
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          data: NonNullable<Json>
          id?: never
        }
        Update: {
          company_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "buddy_messages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_credits: {
        Row: {
          company_id: string
          created_at: string
          environment: string
          id: string
          price_cents: number
          recipients_total: number
          recipients_used: number
          status: string
          stripe_session_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          environment?: string
          id?: string
          price_cents: number
          recipients_total: number
          recipients_used?: number
          status?: string
          stripe_session_id?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          environment?: string
          id?: string
          price_cents?: number
          recipients_total?: number
          recipients_used?: number
          status?: string
          stripe_session_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_credits_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_recipients: {
        Row: {
          campaign_id: string
          company_id: string
          created_at: string
          email: string
          id: string
          idempotency_key: string
          lead_id: string | null
          name: string | null
          reason: string | null
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          company_id: string
          created_at?: string
          email: string
          id?: string
          idempotency_key: string
          lead_id?: string | null
          name?: string | null
          reason?: string | null
          sent_at?: string | null
          status?: string
        }
        Update: {
          campaign_id?: string
          company_id?: string
          created_at?: string
          email?: string
          id?: string
          idempotency_key?: string
          lead_id?: string | null
          name?: string | null
          reason?: string | null
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_recipients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_buildings: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          notes: string
          property_id: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
          notes?: string
          property_id: string
          sort?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string
          property_id?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "commercial_buildings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_buildings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "commercial_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_properties: {
        Row: {
          address: string
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          lead_rec_id: string | null
          name: string
          notes: string
          owner_contact: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          lead_rec_id?: string | null
          name: string
          notes?: string
          owner_contact?: string
          updated_at?: string
        }
        Update: {
          address?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          lead_rec_id?: string | null
          name?: string
          notes?: string
          owner_contact?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_properties_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_proposals: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          exclusions: string
          id: string
          lines: NonNullable<Json>
          property_id: string
          scope_notes: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          exclusions?: string
          id?: string
          lines?: NonNullable<Json>
          property_id: string
          scope_notes?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          exclusions?: string
          id?: string
          lines?: NonNullable<Json>
          property_id?: string
          scope_notes?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_proposals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_proposals_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "commercial_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_sections: {
        Row: {
          area_sqft: number
          building_id: string
          company_id: string
          condition: string
          cover_board: string
          created_at: string
          deck: string
          drains: number
          id: string
          insulation: string
          name: string
          notes: string
          penetrations: number
          perimeter_lf: number
          photos: string[]
          property_id: string
          roof_system: string
          slope: string
          takeoff: NonNullable<Json>
          updated_at: string
          warranty: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          area_sqft?: number
          building_id: string
          company_id: string
          condition?: string
          cover_board?: string
          created_at?: string
          deck?: string
          drains?: number
          id?: string
          insulation?: string
          name: string
          notes?: string
          penetrations?: number
          perimeter_lf?: number
          photos?: string[]
          property_id: string
          roof_system?: string
          slope?: string
          takeoff?: NonNullable<Json>
          updated_at?: string
          warranty?: NonNullable<Json>
        }
        Update: {
          area_sqft?: number
          building_id?: string
          company_id?: string
          condition?: string
          cover_board?: string
          created_at?: string
          deck?: string
          drains?: number
          id?: string
          insulation?: string
          name?: string
          notes?: string
          penetrations?: number
          perimeter_lf?: number
          photos?: string[]
          property_id?: string
          roof_system?: string
          slope?: string
          takeoff?: NonNullable<Json>
          updated_at?: string
          warranty?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "commercial_sections_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "commercial_buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_sections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_sections_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "commercial_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_audit: {
        Row: {
          action: string
          actor: string | null
          after: Json | null
          at: string
          before: Json | null
          commission_id: string
          company_id: string
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          commission_id: string
          company_id: string
          id?: never
        }
        Update: {
          action?: string
          actor?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          commission_id?: string
          company_id?: string
          id?: never
        }
        Relationships: []
      }
      commissions: {
        Row: {
          company_id: string
          data: NonNullable<Json>
          id: string
          rep_name: string
          rep_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          data: NonNullable<Json>
          id?: string
          rep_name?: string
          rep_user_id?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          data?: NonNullable<Json>
          id?: string
          rep_name?: string
          rep_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commissions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address_unit: string
          city: string
          created_at: string
          created_by: string
          email: string
          id: string
          is_sandbox: boolean
          kind: string
          name: string
          phone: string
          postal_code: string
          state: string
          street_address: string
        }
        ComputedFields: never
        Insert: {
          address_unit?: string
          city?: string
          created_at?: string
          created_by: string
          email?: string
          id?: string
          is_sandbox?: boolean
          kind?: string
          name: string
          phone?: string
          postal_code?: string
          state?: string
          street_address?: string
        }
        Update: {
          address_unit?: string
          city?: string
          created_at?: string
          created_by?: string
          email?: string
          id?: string
          is_sandbox?: boolean
          kind?: string
          name?: string
          phone?: string
          postal_code?: string
          state?: string
          street_address?: string
        }
        Relationships: []
      }
      company_branding: {
        Row: {
          company_id: string
          created_at: string
          logo_name: string | null
          logo_path: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          logo_name?: string | null
          logo_path?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          logo_name?: string | null
          logo_path?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_branding_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_invites: {
        Row: {
          code: string
          company_id: string
          created_at: string
          created_by: string
          delivery_note: string
          delivery_status: string
          email: string | null
          expires_at: string
          last_sent_at: string | null
          revoked_at: string | null
          role: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string
          company_id: string
          created_at?: string
          created_by: string
          delivery_note?: string
          delivery_status?: string
          email?: string | null
          expires_at?: string
          last_sent_at?: string | null
          revoked_at?: string | null
          role: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          created_by?: string
          delivery_note?: string
          delivery_status?: string
          email?: string | null
          expires_at?: string
          last_sent_at?: string | null
          revoked_at?: string | null
          role?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_invites_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_mail_accounts: {
        Row: {
          company_id: string
          connection_key_ciphertext: string | null
          created_at: string
          from_email: string
          last_error: string | null
          mailbox_user_id: string | null
          provider: string
          reconnect_required: boolean
          smtp_host: string | null
          smtp_password_ciphertext: string | null
          smtp_port: number | null
          smtp_security: string | null
          smtp_username: string | null
          updated_at: string
          updated_by: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          connection_key_ciphertext?: string | null
          created_at?: string
          from_email: string
          last_error?: string | null
          mailbox_user_id?: string | null
          provider: string
          reconnect_required?: boolean
          smtp_host?: string | null
          smtp_password_ciphertext?: string | null
          smtp_port?: number | null
          smtp_security?: string | null
          smtp_username?: string | null
          updated_at?: string
          updated_by: string
          verified_at?: string | null
        }
        Update: {
          company_id?: string
          connection_key_ciphertext?: string | null
          created_at?: string
          from_email?: string
          last_error?: string | null
          mailbox_user_id?: string | null
          provider?: string
          reconnect_required?: boolean
          smtp_host?: string | null
          smtp_password_ciphertext?: string | null
          smtp_port?: number | null
          smtp_security?: string | null
          smtp_username?: string | null
          updated_at?: string
          updated_by?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_mail_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_meeting_connections: {
        Row: {
          account_label: string | null
          company_id: string
          connection_key_ciphertext: string
          created_at: string
          gateway_subject: string
          host_user_id: string
          id: string
          provider: string
          reconnect_required: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_label?: string | null
          company_id: string
          connection_key_ciphertext: string
          created_at?: string
          gateway_subject: string
          host_user_id: string
          id?: string
          provider: string
          reconnect_required?: boolean
          updated_at?: string
        }
        Update: {
          account_label?: string | null
          company_id?: string
          connection_key_ciphertext?: string
          created_at?: string
          gateway_subject?: string
          host_user_id?: string
          id?: string
          provider?: string
          reconnect_required?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_meeting_connections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_meeting_oauth_states: {
        Row: {
          company_id: string
          created_at: string
          expires_at: string
          gateway_subject: string
          host_user_id: string
          provider: string
          state: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          expires_at: string
          gateway_subject: string
          host_user_id: string
          provider: string
          state: string
          used_at?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          expires_at?: string
          gateway_subject?: string
          host_user_id?: string
          provider?: string
          state?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_meeting_oauth_states_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_members: {
        Row: {
          company_id: string
          created_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_proposal_settings: {
        Row: {
          company_id: string
          reply_to: string | null
          reply_to_verified_at: string | null
          reply_to_verified_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          reply_to?: string | null
          reply_to_verified_at?: string | null
          reply_to_verified_by?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          reply_to?: string | null
          reply_to_verified_at?: string | null
          reply_to_verified_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_proposal_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_records: {
        Row: {
          company_id: string
          data: NonNullable<Json>
          kind: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          data: NonNullable<Json>
          kind: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          data?: NonNullable<Json>
          kind?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_records_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_templates: {
        Row: {
          body: string
          company_id: string
          created_at: string
          created_by: string | null
          doc_type: string
          file_name: string | null
          file_path: string | null
          id: string
          name: string
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          doc_type?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          name: string
          source?: string
          updated_at?: string
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          doc_type?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          name?: string
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_templates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_plan_files: {
        Row: {
          byte_size: number
          company_id: string
          created_at: string
          created_by: string
          id: string
          mime_type: string
          original_name: string
          page_number: number
          plan_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          company_id: string
          created_at?: string
          created_by: string
          id?: string
          mime_type: string
          original_name: string
          page_number?: number
          plan_id: string
          storage_path: string
        }
        Update: {
          byte_size?: number
          company_id?: string
          created_at?: string
          created_by?: string
          id?: string
          mime_type?: string
          original_name?: string
          page_number?: number
          plan_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "concept_plan_files_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concept_plan_files_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "concept_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_plan_revisions: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          data: NonNullable<Json>
          id: string
          plan_id: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by: string
          data: NonNullable<Json>
          id?: string
          plan_id: string
          revision: number
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          data?: NonNullable<Json>
          id?: string
          plan_id?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "concept_plan_revisions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concept_plan_revisions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "concept_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      concept_plans: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          id: string
          latest_revision: number
          latest_summary: NonNullable<Json>
          lead_rec_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by: string
          id?: string
          latest_revision?: number
          latest_summary?: NonNullable<Json>
          lead_rec_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          id?: string
          latest_revision?: number
          latest_summary?: NonNullable<Json>
          lead_rec_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "concept_plans_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_tax: {
        Row: {
          address: string
          audit: NonNullable<Json>
          business_name: string
          company_id: string
          contractor_key: string
          contractor_name: string
          created_at: string
          created_by: string | null
          deliveries: NonNullable<Json>
          electronic_consent: boolean
          fed_classification: string
          id: string
          legal_name: string
          tin_enc: string | null
          tin_last4: string
          tin_type: string
          updated_at: string
          w9_status: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          audit?: NonNullable<Json>
          business_name?: string
          company_id: string
          contractor_key: string
          contractor_name: string
          created_at?: string
          created_by?: string | null
          deliveries?: NonNullable<Json>
          electronic_consent?: boolean
          fed_classification?: string
          id?: string
          legal_name?: string
          tin_enc?: string | null
          tin_last4?: string
          tin_type?: string
          updated_at?: string
          w9_status?: string
        }
        Update: {
          address?: string
          audit?: NonNullable<Json>
          business_name?: string
          company_id?: string
          contractor_key?: string
          contractor_name?: string
          created_at?: string
          created_by?: string | null
          deliveries?: NonNullable<Json>
          electronic_consent?: boolean
          fed_classification?: string
          id?: string
          legal_name?: string
          tin_enc?: string | null
          tin_last4?: string
          tin_type?: string
          updated_at?: string
          w9_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_tax_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_access: {
        Row: {
          accepted_at: string | null
          company_id: string
          created_at: string
          created_by: string | null
          crew_id: string
          email: string
          expires_at: string
          id: string
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          crew_id: string
          email: string
          expires_at: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          crew_id?: string
          email?: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_access_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_access_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_assignments: {
        Row: {
          address: string
          company_id: string
          contact: string
          created_at: string
          created_by: string | null
          crew_id: string
          end_date: string | null
          id: string
          instructions: string
          job_label: string
          job_rec_id: string
          progress: number
          scope: string
          share: NonNullable<Json>
          start_date: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          company_id: string
          contact?: string
          created_at?: string
          created_by?: string | null
          crew_id: string
          end_date?: string | null
          id?: string
          instructions?: string
          job_label?: string
          job_rec_id: string
          progress?: number
          scope?: string
          share?: NonNullable<Json>
          start_date?: string | null
          status?: string
        }
        Update: {
          address?: string
          company_id?: string
          contact?: string
          created_at?: string
          created_by?: string | null
          crew_id?: string
          end_date?: string | null
          id?: string
          instructions?: string
          job_label?: string
          job_rec_id?: string
          progress?: number
          scope?: string
          share?: NonNullable<Json>
          start_date?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_assignments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_assignments_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_material_requests: {
        Row: {
          assignment_id: string
          company_id: string
          created_at: string
          id: string
          item: string
          order_id: string | null
          photo_path: string | null
          qty: number
          reason: string
          review_note: string
          reviewed_by: string | null
          status: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          company_id: string
          created_at?: string
          id?: string
          item: string
          order_id?: string | null
          photo_path?: string | null
          qty: number
          reason?: string
          review_note?: string
          reviewed_by?: string | null
          status?: string
          unit?: string
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          company_id?: string
          created_at?: string
          id?: string
          item?: string
          order_id?: string | null
          photo_path?: string | null
          qty?: number
          reason?: string
          review_note?: string
          reviewed_by?: string | null
          status?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_material_requests_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "crew_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_material_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_material_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "material_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_messages: {
        Row: {
          assignment_id: string
          author: string
          body: string
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          photo_path: string | null
          sender: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          author?: string
          body?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          photo_path?: string | null
          sender: string
        }
        Update: {
          assignment_id?: string
          author?: string
          body?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          photo_path?: string | null
          sender?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_messages_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "crew_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_messages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      crews: {
        Row: {
          active: boolean
          categories: string[]
          company_id: string
          created_at: string
          created_by: string | null
          credentials_verified: boolean
          crew_size: number
          email: string
          id: string
          insurance_info: string
          leader: string
          license_info: string
          marketplace: NonNullable<Json>
          name: string
          notes: string
          phone: string
          preferred: boolean
          service_area: string
          source: string
          source_id: string | null
          trade: string
          website: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          categories?: string[]
          company_id: string
          created_at?: string
          created_by?: string | null
          credentials_verified?: boolean
          crew_size?: number
          email?: string
          id?: string
          insurance_info?: string
          leader?: string
          license_info?: string
          marketplace?: NonNullable<Json>
          name: string
          notes?: string
          phone?: string
          preferred?: boolean
          service_area?: string
          source?: string
          source_id?: string | null
          trade?: string
          website?: string
        }
        Update: {
          active?: boolean
          categories?: string[]
          company_id?: string
          created_at?: string
          created_by?: string | null
          credentials_verified?: boolean
          crew_size?: number
          email?: string
          id?: string
          insurance_info?: string
          leader?: string
          license_info?: string
          marketplace?: NonNullable<Json>
          name?: string
          notes?: string
          phone?: string
          preferred?: boolean
          service_area?: string
          source?: string
          source_id?: string | null
          trade?: string
          website?: string
        }
        Relationships: [
          {
            foreignKeyName: "crews_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_access_requests: {
        Row: {
          company_id: string | null
          company_name: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string
          email: string
          id: string
          note: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          company_name: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string
          email?: string
          id?: string
          note?: string
          status?: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          company_name?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string
          email?: string
          id?: string
          note?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_access_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_records: {
        Row: {
          assignees: string[]
          company_id: string
          created_at: string
          data: NonNullable<Json>
          kind: string
          owner_id: string | null
          rec_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignees?: string[]
          company_id: string
          created_at?: string
          data: NonNullable<Json>
          kind: string
          owner_id?: string | null
          rec_id: string
          updated_at?: string
        }
        Update: {
          assignees?: string[]
          company_id?: string
          created_at?: string
          data?: NonNullable<Json>
          kind?: string
          owner_id?: string | null
          rec_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_records_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_state: {
        Row: {
          company_id: string | null
          data: NonNullable<Json>
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          data: NonNullable<Json>
          id: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          data?: NonNullable<Json>
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_state_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_activity_logs: {
        Row: {
          activity_date: string
          company_id: string
          created_at: string
          doors_knocked: number
          neighborhoods: NonNullable<Json>
          phone_calls_made: number | null
          source: string
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_date: string
          company_id: string
          created_at?: string
          doors_knocked?: number
          neighborhoods?: NonNullable<Json>
          phone_calls_made?: number | null
          source?: string
          timezone: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_date?: string
          company_id?: string
          created_at?: string
          doors_knocked?: number
          neighborhoods?: NonNullable<Json>
          phone_calls_made?: number | null
          source?: string
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_activity_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_plan_acknowledgements: {
        Row: {
          acknowledged_at: string
          company_id: string
          plan_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          company_id: string
          plan_id: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string
          company_id?: string
          plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_plan_acknowledgements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_plan_acknowledgements_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "daily_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_plan_reads: {
        Row: {
          company_id: string
          plan_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          plan_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          plan_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_plan_reads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_plan_reads_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "daily_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_plan_recipients: {
        Row: {
          company_id: string
          created_at: string
          plan_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          plan_id: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_plan_recipients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_plan_recipients_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "daily_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_plans: {
        Row: {
          audience_type: string
          checklist: NonNullable<Json>
          company_id: string
          created_at: string
          created_by: string
          end_time: string
          goals: NonNullable<Json>
          id: string
          instructions: string
          materials: NonNullable<Json>
          meeting_location: string
          plan_date: string
          series_id: string | null
          start_time: string
          status: string
          target_area: string
          target_lat: number | null
          target_lng: number | null
          team_id: string | null
          territory: NonNullable<Json>
          timezone: string
          title: string
          updated_at: string
          updated_by: string
          week_start: string | null
        }
        ComputedFields: never
        Insert: {
          audience_type: string
          checklist?: NonNullable<Json>
          company_id: string
          created_at?: string
          created_by: string
          end_time: string
          goals?: NonNullable<Json>
          id?: string
          instructions: string
          materials?: NonNullable<Json>
          meeting_location: string
          plan_date: string
          series_id?: string | null
          start_time: string
          status?: string
          target_area: string
          target_lat?: number | null
          target_lng?: number | null
          team_id?: string | null
          territory?: NonNullable<Json>
          timezone: string
          title: string
          updated_at?: string
          updated_by: string
          week_start?: string | null
        }
        Update: {
          audience_type?: string
          checklist?: NonNullable<Json>
          company_id?: string
          created_at?: string
          created_by?: string
          end_time?: string
          goals?: NonNullable<Json>
          id?: string
          instructions?: string
          materials?: NonNullable<Json>
          meeting_location?: string
          plan_date?: string
          series_id?: string | null
          start_time?: string
          status?: string
          target_area?: string
          target_lat?: number | null
          target_lng?: number | null
          team_id?: string | null
          territory?: NonNullable<Json>
          timezone?: string
          title?: string
          updated_at?: string
          updated_by?: string
          week_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_plans_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_route_stops: {
        Row: {
          address: string
          company_id: string
          created_at: string
          customer_name: string
          fixed_time: string | null
          id: string
          is_next: boolean
          lat: number
          lead_rec_id: string
          lng: number
          position: number
          route_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address: string
          company_id: string
          created_at?: string
          customer_name: string
          fixed_time?: string | null
          id?: string
          is_next?: boolean
          lat: number
          lead_rec_id: string
          lng: number
          position: number
          route_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string
          company_id?: string
          created_at?: string
          customer_name?: string
          fixed_time?: string | null
          id?: string
          is_next?: boolean
          lat?: number
          lead_rec_id?: string
          lng?: number
          position?: number
          route_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_route_stops_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      document_events: {
        Row: {
          actor: string
          company_id: string
          created_at: string
          detail: string
          document_id: string
          event: string
          id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string
          company_id: string
          created_at?: string
          detail?: string
          document_id: string
          event: string
          id?: string
        }
        Update: {
          actor?: string
          company_id?: string
          created_at?: string
          detail?: string
          document_id?: string
          event?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_events_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          body: string
          company_id: string
          created_at: string
          created_by: string
          doc_type: string
          expires_at: string | null
          id: string
          sent_at: string | null
          sign_token: string | null
          signature_data: string | null
          signature_kind: string | null
          signed_at: string | null
          signer_email: string
          signer_ip: string | null
          signer_name: string
          status: string
          title: string
          updated_at: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          company_id: string
          created_at?: string
          created_by?: string
          doc_type?: string
          expires_at?: string | null
          id?: string
          sent_at?: string | null
          sign_token?: string | null
          signature_data?: string | null
          signature_kind?: string | null
          signed_at?: string | null
          signer_email?: string
          signer_ip?: string | null
          signer_name?: string
          status?: string
          title: string
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          created_by?: string
          doc_type?: string
          expires_at?: string | null
          id?: string
          sent_at?: string | null
          sign_token?: string | null
          signature_data?: string | null
          signature_kind?: string | null
          signed_at?: string | null
          signer_email?: string
          signer_ip?: string | null
          signer_name?: string
          status?: string
          title?: string
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      estimates: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          details: NonNullable<Json>
          id: string
          job_rec_id: string | null
          lead_rec_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string
          details: NonNullable<Json>
          id?: string
          job_rec_id?: string | null
          lead_rec_id: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          details?: NonNullable<Json>
          id?: string
          job_rec_id?: string | null
          lead_rec_id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      exterior_measurements: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          id: string
          inputs: NonNullable<Json>
          kind: string
          lead_rec_id: string
          results: NonNullable<Json>
          roof_measurement_id: string | null
          source: string
          structure: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by: string
          id?: string
          inputs?: NonNullable<Json>
          kind: string
          lead_rec_id: string
          results?: NonNullable<Json>
          roof_measurement_id?: string | null
          source: string
          structure?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          id?: string
          inputs?: NonNullable<Json>
          kind?: string
          lead_rec_id?: string
          results?: NonNullable<Json>
          roof_measurement_id?: string | null
          source?: string
          structure?: string
        }
        Relationships: [
          {
            foreignKeyName: "exterior_measurements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exterior_measurements_roof_measurement_id_fkey"
            columns: ["roof_measurement_id"]
            isOneToOne: false
            referencedRelation: "roof_measurements"
            referencedColumns: ["id"]
          },
        ]
      }
      field_uploads: {
        Row: {
          address: string
          company_id: string
          created_at: string
          estimate_total: number | null
          external_id: string | null
          id: string
          lead_rec_id: string | null
          measurements: NonNullable<Json>
          notes: string
          photos: string[]
          report_url: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          address: string
          company_id: string
          created_at?: string
          estimate_total?: number | null
          external_id?: string | null
          id?: string
          lead_rec_id?: string | null
          measurements?: NonNullable<Json>
          notes?: string
          photos?: string[]
          report_url?: string | null
          source?: string
        }
        Update: {
          address?: string
          company_id?: string
          created_at?: string
          estimate_total?: number | null
          external_id?: string | null
          id?: string
          lead_rec_id?: string | null
          measurements?: NonNullable<Json>
          notes?: string
          photos?: string[]
          report_url?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_uploads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      first_on_door_entitlements: {
        Row: {
          active: boolean
          company_id: string
          environment: string
          payment_verified: boolean
          stripe_invoice_id: string | null
          stripe_price_id: string | null
          subscription_reference: string
          tier: string
          valid_until: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          environment?: string
          payment_verified?: boolean
          stripe_invoice_id?: string | null
          stripe_price_id?: string | null
          subscription_reference: string
          tier?: string
          valid_until: string
          verified_at: string
        }
        Update: {
          active?: boolean
          company_id?: string
          environment?: string
          payment_verified?: boolean
          stripe_invoice_id?: string | null
          stripe_price_id?: string | null
          subscription_reference?: string
          tier?: string
          valid_until?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "first_on_door_entitlements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_send_attempts: {
        Row: {
          actual_sender: string
          company_id: string
          completed_at: string | null
          content_hash: string
          created_at: string
          error_message: string | null
          id: string
          idempotency_key: string
          outcome: string
          provider_message_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actual_sender: string
          company_id: string
          completed_at?: string | null
          content_hash: string
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key: string
          outcome?: string
          provider_message_id?: string | null
          user_id: string
        }
        Update: {
          actual_sender?: string
          company_id?: string
          completed_at?: string | null
          content_hash?: string
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key?: string
          outcome?: string
          provider_message_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_send_attempts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      hail_ingest: {
        Row: {
          cells: number
          day: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cells?: number
          day: string
          status?: string
          updated_at?: string
        }
        Update: {
          cells?: number
          day?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      hail_live: {
        Row: {
          cells: string
          tile_lat: number
          tile_lon: number
          valid_at: string
        }
        ComputedFields: never
        Insert: {
          cells: string
          tile_lat: number
          tile_lon: number
          valid_at: string
        }
        Update: {
          cells?: string
          tile_lat?: number
          tile_lon?: number
          valid_at?: string
        }
        Relationships: []
      }
      hail_tiles: {
        Row: {
          cells: string
          day: string
          tile_lat: number
          tile_lon: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cells: string
          day: string
          tile_lat: number
          tile_lon: number
          updated_at?: string
        }
        Update: {
          cells?: string
          day?: string
          tile_lat?: number
          tile_lon?: number
          updated_at?: string
        }
        Relationships: []
      }
      harborshield_bindings: {
        Row: {
          accepted_at: string | null
          call: boolean
          company_id: string
          consent_version: string | null
          email: boolean
          external_customer_id: string
          homeowner_link_id: string
          id: string
          monitoring: boolean
          property_id: string
          remote_enrollment_id: string | null
          remote_homeowner_id: string | null
          remote_property_id: string | null
          remote_version: number
          sms: boolean
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          call?: boolean
          company_id: string
          consent_version?: string | null
          email?: boolean
          external_customer_id: string
          homeowner_link_id: string
          id?: string
          monitoring?: boolean
          property_id: string
          remote_enrollment_id?: string | null
          remote_homeowner_id?: string | null
          remote_property_id?: string | null
          remote_version?: number
          sms?: boolean
          state?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          call?: boolean
          company_id?: string
          consent_version?: string | null
          email?: boolean
          external_customer_id?: string
          homeowner_link_id?: string
          id?: string
          monitoring?: boolean
          property_id?: string
          remote_enrollment_id?: string | null
          remote_homeowner_id?: string | null
          remote_property_id?: string | null
          remote_version?: number
          sms?: boolean
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "harborshield_bindings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "harborshield_bindings_homeowner_link_id_fkey"
            columns: ["homeowner_link_id"]
            isOneToOne: false
            referencedRelation: "homeowner_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "harborshield_bindings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "monitored_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      harborshield_chat_deliveries: {
        Row: {
          attempts: number
          binding_id: string
          company_id: string
          message_id: string
          remote_message_id: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          binding_id: string
          company_id: string
          message_id: string
          remote_message_id?: string | null
          state: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          binding_id?: string
          company_id?: string
          message_id?: string
          remote_message_id?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "harborshield_chat_deliveries_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: false
            referencedRelation: "harborshield_bindings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "harborshield_chat_deliveries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "harborshield_chat_deliveries_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "room_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      harborshield_chat_links: {
        Row: {
          binding_id: string
          company_id: string
          cursor_at: string | null
          cursor_id: string | null
          started_at: string
          state: string
          synced_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          binding_id: string
          company_id: string
          cursor_at?: string | null
          cursor_id?: string | null
          started_at?: string
          state?: string
          synced_at?: string | null
          updated_at?: string
        }
        Update: {
          binding_id?: string
          company_id?: string
          cursor_at?: string | null
          cursor_id?: string | null
          started_at?: string
          state?: string
          synced_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "harborshield_chat_links_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: true
            referencedRelation: "harborshield_bindings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "harborshield_chat_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      harborshield_inbox: {
        Row: {
          binding_id: string
          company_id: string
          event_id: string
          event_type: string
          received_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          binding_id: string
          company_id: string
          event_id: string
          event_type: string
          received_at?: string
          version: number
        }
        Update: {
          binding_id?: string
          company_id?: string
          event_id?: string
          event_type?: string
          received_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "harborshield_inbox_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: false
            referencedRelation: "harborshield_bindings"
            referencedColumns: ["id"]
          },
        ]
      }
      harborshield_outbox: {
        Row: {
          binding_id: string
          company_id: string
          created_at: string
          event_key: string
          event_type: string
          id: string
          payload: NonNullable<Json>
          receipt_id: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          binding_id: string
          company_id: string
          created_at?: string
          event_key: string
          event_type: string
          id?: string
          payload: NonNullable<Json>
          receipt_id?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          binding_id?: string
          company_id?: string
          created_at?: string
          event_key?: string
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          receipt_id?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "harborshield_outbox_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: false
            referencedRelation: "harborshield_bindings"
            referencedColumns: ["id"]
          },
        ]
      }
      homeowner_links: {
        Row: {
          accepted_at: string | null
          address: string
          company_id: string
          company_name: string
          created_at: string
          created_by: string | null
          email: string
          expires_at: string
          homeowner_id: string | null
          id: string
          label: string
          lead_rec_id: string
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          address?: string
          company_id: string
          company_name?: string
          created_at?: string
          created_by?: string | null
          email: string
          expires_at: string
          homeowner_id?: string | null
          id?: string
          label?: string
          lead_rec_id: string
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          address?: string
          company_id?: string
          company_name?: string
          created_at?: string
          created_by?: string | null
          email?: string
          expires_at?: string
          homeowner_id?: string | null
          id?: string
          label?: string
          lead_rec_id?: string
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "homeowner_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_keys: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          id: string
          key_hash: string
          key_hint: string
          kind: string
          last_used_at: string | null
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string
          id?: string
          key_hash: string
          key_hint: string
          kind: string
          last_used_at?: string | null
          revoked_at?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          id?: string
          key_hash?: string
          key_hint?: string
          kind?: string
          last_used_at?: string | null
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integration_keys_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_tool_grants: {
        Row: {
          company_id: string
          granted_at: string
          granted_by: string
          id: string
          kind: string
          reason: string
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          scope: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          granted_at?: string
          granted_by: string
          id?: string
          kind?: string
          reason: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          scope?: string[]
          user_id: string
        }
        Update: {
          company_id?: string
          granted_at?: string
          granted_by?: string
          id?: string
          kind?: string
          reason?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          scope?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "internal_tool_grants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      jackie_calls: {
        Row: {
          agent_id: string | null
          appointment_request: string | null
          call_sid: string
          collected: NonNullable<Json>
          company_id: string
          created_at: string
          direction: string
          disclosure_given: boolean
          duration_seconds: number | null
          from_number: string | null
          id: string
          lead_rec_id: string | null
          lead_was_duplicate: boolean
          status: string
          summary: string | null
          transcript: NonNullable<Json>
          transfer_requested: boolean
          transfer_result: string | null
          turns: number
          updated_at: string
          usage_recorded: boolean
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          appointment_request?: string | null
          call_sid: string
          collected?: NonNullable<Json>
          company_id: string
          created_at?: string
          direction?: string
          disclosure_given?: boolean
          duration_seconds?: number | null
          from_number?: string | null
          id?: string
          lead_rec_id?: string | null
          lead_was_duplicate?: boolean
          status?: string
          summary?: string | null
          transcript?: NonNullable<Json>
          transfer_requested?: boolean
          transfer_result?: string | null
          turns?: number
          updated_at?: string
          usage_recorded?: boolean
        }
        Update: {
          agent_id?: string | null
          appointment_request?: string | null
          call_sid?: string
          collected?: NonNullable<Json>
          company_id?: string
          created_at?: string
          direction?: string
          disclosure_given?: boolean
          duration_seconds?: number | null
          from_number?: string | null
          id?: string
          lead_rec_id?: string | null
          lead_was_duplicate?: boolean
          status?: string
          summary?: string | null
          transcript?: NonNullable<Json>
          transfer_requested?: boolean
          transfer_result?: string | null
          turns?: number
          updated_at?: string
          usage_recorded?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "jackie_calls_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "phone_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jackie_calls_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      jackie_lines: {
        Row: {
          business_name: string
          company_id: string
          enabled: boolean
          phone_number: string
          transfer_number: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          business_name?: string
          company_id: string
          enabled?: boolean
          phone_number: string
          transfer_number?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          business_name?: string
          company_id?: string
          enabled?: boolean
          phone_number?: string
          transfer_number?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "jackie_lines_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_photos: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          folder: string
          id: string
          lead_rec_id: string
          name: string
          path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          folder?: string
          id?: string
          lead_rec_id: string
          name?: string
          path: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          folder?: string
          id?: string
          lead_rec_id?: string
          name?: string
          path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_photos_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      leadgen_favorites: {
        Row: {
          company_id: string
          created_at: string
          provider_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          provider_id: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          provider_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leadgen_favorites_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      leadgen_platform_roles: {
        Row: {
          granted_at: string
          granted_by: string | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          role: string
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      leadgen_request_events: {
        Row: {
          body: string
          company_id: string
          created_at: string
          created_by: string
          delivered_at: string | null
          id: string
          kind: string
          receipt_id: string | null
          request_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          body: string
          company_id: string
          created_at?: string
          created_by: string
          delivered_at?: string | null
          id?: string
          kind: string
          receipt_id?: string | null
          request_id: string
          status?: string
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          created_by?: string
          delivered_at?: string | null
          id?: string
          kind?: string
          receipt_id?: string | null
          request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "leadgen_request_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leadgen_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "leadgen_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      leadgen_requests: {
        Row: {
          business_name: string
          company_id: string
          contact_name: string
          created_at: string
          created_by: string
          delivered_at: string | null
          email: string
          id: string
          lead_type: string
          message: string
          monthly_budget: string
          phone: string
          provider_id: string
          provider_name: string
          receipt_id: string | null
          remote_id: string | null
          service_area: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_name: string
          company_id: string
          contact_name: string
          created_at?: string
          created_by: string
          delivered_at?: string | null
          email: string
          id?: string
          lead_type: string
          message: string
          monthly_budget?: string
          phone: string
          provider_id: string
          provider_name: string
          receipt_id?: string | null
          remote_id?: string | null
          service_area: string
          status?: string
          updated_at?: string
        }
        Update: {
          business_name?: string
          company_id?: string
          contact_name?: string
          created_at?: string
          created_by?: string
          delivered_at?: string | null
          email?: string
          id?: string
          lead_type?: string
          message?: string
          monthly_budget?: string
          phone?: string
          provider_id?: string
          provider_name?: string
          receipt_id?: string | null
          remote_id?: string | null
          service_area?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leadgen_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      leadgen_reviews: {
        Row: {
          author_name: string
          body: string
          company_id: string
          created_at: string
          id: string
          provider_id: string
          rating: number
          remote_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name: string
          body: string
          company_id: string
          created_at?: string
          id?: string
          provider_id: string
          rating: number
          remote_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          author_name?: string
          body?: string
          company_id?: string
          created_at?: string
          id?: string
          provider_id?: string
          rating?: number
          remote_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leadgen_reviews_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_messages: {
        Row: {
          company_id: string
          connector_id: string
          created_at: string
          direction: string
          from_addr: string | null
          id: string
          lead_id: string | null
          provider_message_id: string
          provider_thread_id: string | null
          sent_at: string | null
          shared: boolean
          snippet: string | null
          subject: string | null
          to_addrs: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          connector_id: string
          created_at?: string
          direction: string
          from_addr?: string | null
          id?: string
          lead_id?: string | null
          provider_message_id: string
          provider_thread_id?: string | null
          sent_at?: string | null
          shared?: boolean
          snippet?: string | null
          subject?: string | null
          to_addrs?: string | null
          user_id: string
        }
        Update: {
          company_id?: string
          connector_id?: string
          created_at?: string
          direction?: string
          from_addr?: string | null
          id?: string
          lead_id?: string | null
          provider_message_id?: string
          provider_thread_id?: string | null
          sent_at?: string | null
          shared?: boolean
          snippet?: string | null
          subject?: string | null
          to_addrs?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mail_settings: {
        Row: {
          connector_id: string
          signature: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connector_id: string
          signature?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connector_id?: string
          signature?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      marketing_addon_entitlements: {
        Row: {
          company_id: string
          environment: string
          package: string
          paid_through: string | null
          status: string
          updated_at: string
          verified_event_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          environment?: string
          package: string
          paid_through?: string | null
          status?: string
          updated_at?: string
          verified_event_id?: string | null
        }
        Update: {
          company_id?: string
          environment?: string
          package?: string
          paid_through?: string | null
          status?: string
          updated_at?: string
          verified_event_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_addon_entitlements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_ai_runs: {
        Row: {
          actor: string
          company_id: string
          content_id: string | null
          created_at: string
          id: string
          kind: string
          request_key: string
          state: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          company_id: string
          content_id?: string | null
          created_at?: string
          id?: string
          kind: string
          request_key: string
          state?: string
        }
        Update: {
          actor?: string
          company_id?: string
          content_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          request_key?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_ai_runs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_ai_runs_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "marketing_content"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_brand: {
        Row: {
          approved_logos: string[]
          brand_color: string | null
          company_id: string
          from_name: string | null
          logo_url: string | null
          postal_address: string | null
          proposed_package: string | null
          reply_to: string | null
          service_areas: string
          services: string
          timezone: string
          tone: string | null
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          approved_logos?: string[]
          brand_color?: string | null
          company_id: string
          from_name?: string | null
          logo_url?: string | null
          postal_address?: string | null
          proposed_package?: string | null
          reply_to?: string | null
          service_areas?: string
          services?: string
          timezone?: string
          tone?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          approved_logos?: string[]
          brand_color?: string | null
          company_id?: string
          from_name?: string | null
          logo_url?: string | null
          postal_address?: string | null
          proposed_package?: string | null
          reply_to?: string | null
          service_areas?: string
          services?: string
          timezone?: string
          tone?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_brand_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_campaigns: {
        Row: {
          actual_sent: number
          body: string
          company_id: string
          created_at: string
          created_by: string | null
          credit_id: string | null
          id: string
          name: string
          price_cents: number | null
          rate_snapshot: Json | null
          recipient_count: number
          reconciled_at: string | null
          scheduled_at: string | null
          segment: string
          sent_at: string | null
          status: string
          subject: string
          template: string
          test_sent_to: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_sent?: number
          body?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          credit_id?: string | null
          id?: string
          name: string
          price_cents?: number | null
          rate_snapshot?: Json | null
          recipient_count?: number
          reconciled_at?: string | null
          scheduled_at?: string | null
          segment?: string
          sent_at?: string | null
          status?: string
          subject?: string
          template?: string
          test_sent_to?: string | null
          updated_at?: string
        }
        Update: {
          actual_sent?: number
          body?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          credit_id?: string | null
          id?: string
          name?: string
          price_cents?: number | null
          rate_snapshot?: Json | null
          recipient_count?: number
          reconciled_at?: string | null
          scheduled_at?: string | null
          segment?: string
          sent_at?: string | null
          status?: string
          subject?: string
          template?: string
          test_sent_to?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_campaigns_credit_id_fkey"
            columns: ["credit_id"]
            isOneToOne: false
            referencedRelation: "campaign_credits"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_contacts: {
        Row: {
          attested_at: string
          attested_by: string
          company_id: string
          created_at: string
          email: string
          id: string
          name: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          attested_at?: string
          attested_by: string
          company_id: string
          created_at?: string
          email: string
          id?: string
          name?: string | null
          source?: string
        }
        Update: {
          attested_at?: string
          attested_by?: string
          company_id?: string
          created_at?: string
          email?: string
          id?: string
          name?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_content: {
        Row: {
          ai_disclosure: boolean
          approved_at: string | null
          approved_by: string | null
          approved_revision: number | null
          body: string
          channel: string
          company_id: string
          created_at: string
          created_by: string | null
          facts: string
          id: string
          kind: string
          planned_at: string | null
          review_checks: NonNullable<Json>
          revision: number
          scheduled_for: string | null
          source: string
          source_ref: string | null
          status: string
          timezone: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_disclosure?: boolean
          approved_at?: string | null
          approved_by?: string | null
          approved_revision?: number | null
          body?: string
          channel?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          facts?: string
          id?: string
          kind: string
          planned_at?: string | null
          review_checks?: NonNullable<Json>
          revision?: number
          scheduled_for?: string | null
          source?: string
          source_ref?: string | null
          status?: string
          timezone?: string
          title: string
          updated_at?: string
        }
        Update: {
          ai_disclosure?: boolean
          approved_at?: string | null
          approved_by?: string | null
          approved_revision?: number | null
          body?: string
          channel?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          facts?: string
          id?: string
          kind?: string
          planned_at?: string | null
          review_checks?: NonNullable<Json>
          revision?: number
          scheduled_for?: string | null
          source?: string
          source_ref?: string | null
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_content_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_content_versions: {
        Row: {
          actor: string | null
          company_id: string
          content_id: string
          created_at: string
          id: string
          revision: number
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          company_id: string
          content_id: string
          created_at?: string
          id?: string
          revision: number
          snapshot: NonNullable<Json>
        }
        Update: {
          actor?: string | null
          company_id?: string
          content_id?: string
          created_at?: string
          id?: string
          revision?: number
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "marketing_content_versions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_content_versions_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "marketing_content"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_events: {
        Row: {
          action: string
          actor: string | null
          company_id: string
          created_at: string
          detail: NonNullable<Json>
          entity: string | null
          entity_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          company_id: string
          created_at?: string
          detail?: NonNullable<Json>
          entity?: string | null
          entity_id?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor?: string | null
          company_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          entity?: string | null
          entity_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_settings: {
        Row: {
          id: number
          minimum_cents: number | null
          monthly_cap_cents: number | null
          rate_cents_per_recipient: number | null
          terms: NonNullable<Json>
          terms_version: string
          tiers: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          minimum_cents?: number | null
          monthly_cap_cents?: number | null
          rate_cents_per_recipient?: number | null
          terms?: NonNullable<Json>
          terms_version?: string
          tiers?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: number
          minimum_cents?: number | null
          monthly_cap_cents?: number | null
          rate_cents_per_recipient?: number | null
          terms?: NonNullable<Json>
          terms_version?: string
          tiers?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      marketing_suppressions: {
        Row: {
          company_id: string
          email: string
          since: string
          source: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          email: string
          since?: string
          source: string
        }
        Update: {
          company_id?: string
          email?: string
          since?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_suppressions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      material_orders: {
        Row: {
          address: string
          company_id: string
          created_at: string
          created_by: string | null
          crew_received_at: string | null
          delivery_date: string | null
          delivery_time: string
          id: string
          items: NonNullable<Json>
          job_rec_id: string
          method: string
          notes: string
          po: string
          qxo_account_id: string | null
          qxo_environment: string | null
          qxo_message: string | null
          qxo_order_id: string | null
          qxo_state: string | null
          qxo_submitted_at: string | null
          qxo_uuid: string | null
          reference: string
          status: string
          supplier: string
          supplier_account_id: string | null
          supplier_branch_id: string | null
          supplier_contact_email: string
          supplier_contact_name: string
          supplier_contact_phone: string
          supplier_delivery_service: string | null
          supplier_environment: string | null
          supplier_message: string | null
          supplier_order_id: string | null
          supplier_receipt: Json | null
          supplier_request_id: string | null
          supplier_state: string | null
          supplier_status_checked_at: string | null
          supplier_submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          crew_received_at?: string | null
          delivery_date?: string | null
          delivery_time?: string
          id?: string
          items?: NonNullable<Json>
          job_rec_id: string
          method?: string
          notes?: string
          po?: string
          qxo_account_id?: string | null
          qxo_environment?: string | null
          qxo_message?: string | null
          qxo_order_id?: string | null
          qxo_state?: string | null
          qxo_submitted_at?: string | null
          qxo_uuid?: string | null
          reference?: string
          status?: string
          supplier?: string
          supplier_account_id?: string | null
          supplier_branch_id?: string | null
          supplier_contact_email?: string
          supplier_contact_name?: string
          supplier_contact_phone?: string
          supplier_delivery_service?: string | null
          supplier_environment?: string | null
          supplier_message?: string | null
          supplier_order_id?: string | null
          supplier_receipt?: Json | null
          supplier_request_id?: string | null
          supplier_state?: string | null
          supplier_status_checked_at?: string | null
          supplier_submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          address?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          crew_received_at?: string | null
          delivery_date?: string | null
          delivery_time?: string
          id?: string
          items?: NonNullable<Json>
          job_rec_id?: string
          method?: string
          notes?: string
          po?: string
          qxo_account_id?: string | null
          qxo_environment?: string | null
          qxo_message?: string | null
          qxo_order_id?: string | null
          qxo_state?: string | null
          qxo_submitted_at?: string | null
          qxo_uuid?: string | null
          reference?: string
          status?: string
          supplier?: string
          supplier_account_id?: string | null
          supplier_branch_id?: string | null
          supplier_contact_email?: string
          supplier_contact_name?: string
          supplier_contact_phone?: string
          supplier_delivery_service?: string | null
          supplier_environment?: string | null
          supplier_message?: string | null
          supplier_order_id?: string | null
          supplier_receipt?: Json | null
          supplier_request_id?: string | null
          supplier_state?: string | null
          supplier_status_checked_at?: string | null
          supplier_submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      measurement_access_grants: {
        Row: {
          company_id: string
          granted_at: string
          granted_by: string
          id: string
          kind: string
          reason: string
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          scope: string[]
        }
        ComputedFields: never
        Insert: {
          company_id: string
          granted_at?: string
          granted_by: string
          id?: string
          kind?: string
          reason: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          scope?: string[]
        }
        Update: {
          company_id?: string
          granted_at?: string
          granted_by?: string
          id?: string
          kind?: string
          reason?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          scope?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "measurement_access_grants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      monitored_properties: {
        Row: {
          address: string
          company_id: string
          created_at: string
          id: string
          latitude: number | null
          lead_rec_id: string
          location_confirmed_at: string | null
          longitude: number | null
        }
        ComputedFields: never
        Insert: {
          address: string
          company_id: string
          created_at?: string
          id?: string
          latitude?: number | null
          lead_rec_id: string
          location_confirmed_at?: string | null
          longitude?: number | null
        }
        Update: {
          address?: string
          company_id?: string
          created_at?: string
          id?: string
          latitude?: number | null
          lead_rec_id?: string
          location_confirmed_at?: string | null
          longitude?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "monitored_properties_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      native_devices: {
        Row: {
          company_id: string
          consent_at: string
          id: string
          installation_id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          consent_at?: string
          id?: string
          installation_id: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          consent_at?: string
          id?: string
          installation_id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "native_devices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      outbound_audit: {
        Row: {
          action: string
          actor: string | null
          at: string
          campaign_id: string | null
          company_id: string | null
          detail: NonNullable<Json>
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          at?: string
          campaign_id?: string | null
          company_id?: string | null
          detail?: NonNullable<Json>
          id?: string
        }
        Update: {
          action?: string
          actor?: string | null
          at?: string
          campaign_id?: string | null
          company_id?: string | null
          detail?: NonNullable<Json>
          id?: string
        }
        Relationships: []
      }
      outbound_calls: {
        Row: {
          call_sid: string | null
          campaign_id: string | null
          company_id: string
          connected_seconds: number
          consent_id: string | null
          cost_cents: number
          created_at: string
          eligible: boolean
          id: string
          lead_rec_id: string | null
          mode: string
          outcome: string
          phone: string
          property_id: string | null
          reasons: string[]
        }
        ComputedFields: never
        Insert: {
          call_sid?: string | null
          campaign_id?: string | null
          company_id: string
          connected_seconds?: number
          consent_id?: string | null
          cost_cents?: number
          created_at?: string
          eligible: boolean
          id?: string
          lead_rec_id?: string | null
          mode: string
          outcome?: string
          phone: string
          property_id?: string | null
          reasons?: string[]
        }
        Update: {
          call_sid?: string | null
          campaign_id?: string | null
          company_id?: string
          connected_seconds?: number
          consent_id?: string | null
          cost_cents?: number
          created_at?: string
          eligible?: boolean
          id?: string
          lead_rec_id?: string | null
          mode?: string
          outcome?: string
          phone?: string
          property_id?: string | null
          reasons?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "outbound_calls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "outbound_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outbound_calls_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outbound_calls_consent_id_fkey"
            columns: ["consent_id"]
            isOneToOne: false
            referencedRelation: "outbound_voice_consents"
            referencedColumns: ["id"]
          },
        ]
      }
      outbound_campaigns: {
        Row: {
          agent_id: string | null
          approved_at: string | null
          approved_by: string | null
          call_end_hour: number
          call_start_hour: number
          caller_id: string | null
          company_id: string
          created_at: string
          created_by: string
          dry_run: boolean
          id: string
          max_attempts_per_30d: number
          max_calls: number
          max_spend_cents: number
          min_hail_inches: number
          name: string
          script: string
          status: string
          storm_event_key: string | null
          storm_since: string | null
          submitted_at: string | null
          submitted_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          call_end_hour?: number
          call_start_hour?: number
          caller_id?: string | null
          company_id: string
          created_at?: string
          created_by: string
          dry_run?: boolean
          id?: string
          max_attempts_per_30d?: number
          max_calls?: number
          max_spend_cents?: number
          min_hail_inches?: number
          name: string
          script?: string
          status?: string
          storm_event_key?: string | null
          storm_since?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          call_end_hour?: number
          call_start_hour?: number
          caller_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string
          dry_run?: boolean
          id?: string
          max_attempts_per_30d?: number
          max_calls?: number
          max_spend_cents?: number
          min_hail_inches?: number
          name?: string
          script?: string
          status?: string
          storm_event_key?: string | null
          storm_since?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outbound_campaigns_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "phone_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outbound_campaigns_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      outbound_dnc: {
        Row: {
          added_at: string
          added_by: string | null
          company_id: string | null
          id: string
          note: string | null
          phone: string
          source: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          company_id?: string | null
          id?: string
          note?: string | null
          phone: string
          source: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          company_id?: string | null
          id?: string
          note?: string | null
          phone?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "outbound_dnc_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      outbound_voice_consents: {
        Row: {
          captured_at: string
          channel: string
          company_id: string
          consent_text: string
          created_at: string
          evidence_ref: string
          id: string
          method: string
          phone: string
          property_id: string | null
          recorded_by: string
          revoked_at: string | null
          signer_name: string
          state: string | null
        }
        ComputedFields: never
        Insert: {
          captured_at: string
          channel?: string
          company_id: string
          consent_text: string
          created_at?: string
          evidence_ref: string
          id?: string
          method: string
          phone: string
          property_id?: string | null
          recorded_by: string
          revoked_at?: string | null
          signer_name: string
          state?: string | null
        }
        Update: {
          captured_at?: string
          channel?: string
          company_id?: string
          consent_text?: string
          created_at?: string
          evidence_ref?: string
          id?: string
          method?: string
          phone?: string
          property_id?: string | null
          recorded_by?: string
          revoked_at?: string | null
          signer_name?: string
          state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "outbound_voice_consents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outbound_voice_consents_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "monitored_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_access_audit: {
        Row: {
          action: string
          actor: string | null
          at: string
          detail: NonNullable<Json>
          id: string
          partner: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          at?: string
          detail?: NonNullable<Json>
          id?: string
          partner?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          at?: string
          detail?: NonNullable<Json>
          id?: string
          partner?: string | null
        }
        Relationships: []
      }
      partner_access_codes: {
        Row: {
          code_hash: string | null
          code_hint: string | null
          expires_at: string | null
          last_used_at: string | null
          max_workspaces: number | null
          partner: string
          redemptions: number
          rotated_at: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code_hash?: string | null
          code_hint?: string | null
          expires_at?: string | null
          last_used_at?: string | null
          max_workspaces?: number | null
          partner: string
          redemptions?: number
          rotated_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code_hash?: string | null
          code_hint?: string | null
          expires_at?: string | null
          last_used_at?: string | null
          max_workspaces?: number | null
          partner?: string
          redemptions?: number
          rotated_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      personal_lead_reminders: {
        Row: {
          company_id: string
          created_at: string
          due_date: string
          id: string
          lead_rec_id: string
          note: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          due_date: string
          id?: string
          lead_rec_id: string
          note: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          due_date?: string
          id?: string
          lead_rec_id?: string
          note?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "personal_lead_reminders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_admin_audit: {
        Row: {
          action: string
          actor: string
          agent_id: string | null
          at: string
          company_id: string | null
          detail: NonNullable<Json>
          id: string
          phone_number: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          agent_id?: string | null
          at?: string
          company_id?: string | null
          detail?: NonNullable<Json>
          id?: string
          phone_number?: string | null
        }
        Update: {
          action?: string
          actor?: string
          agent_id?: string | null
          at?: string
          company_id?: string | null
          detail?: NonNullable<Json>
          id?: string
          phone_number?: string | null
        }
        Relationships: []
      }
      phone_agents: {
        Row: {
          allow_overage: boolean
          business_name: string
          company_id: string
          created_at: string
          created_by: string | null
          forwarding_number: string | null
          greeting: string | null
          hours: NonNullable<Json>
          id: string
          kind: string
          monthly_minute_cap: number
          name: string
          status: string
          timezone: string
          updated_at: string
          voice: string
        }
        ComputedFields: never
        Insert: {
          allow_overage?: boolean
          business_name?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          forwarding_number?: string | null
          greeting?: string | null
          hours?: NonNullable<Json>
          id?: string
          kind?: string
          monthly_minute_cap?: number
          name: string
          status?: string
          timezone?: string
          updated_at?: string
          voice?: string
        }
        Update: {
          allow_overage?: boolean
          business_name?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          forwarding_number?: string | null
          greeting?: string | null
          hours?: NonNullable<Json>
          id?: string
          kind?: string
          monthly_minute_cap?: number
          name?: string
          status?: string
          timezone?: string
          updated_at?: string
          voice?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_agents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_numbers: {
        Row: {
          agent_id: string | null
          capabilities: NonNullable<Json>
          company_id: string | null
          id: string
          is_primary: boolean
          monthly_cost_cents: number | null
          number_type: string
          phone_number: string
          purchased_at: string
          purchased_by: string | null
          purpose: string | null
          released_at: string | null
          status: string
          twilio_sid: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          capabilities?: NonNullable<Json>
          company_id?: string | null
          id?: string
          is_primary?: boolean
          monthly_cost_cents?: number | null
          number_type?: string
          phone_number: string
          purchased_at?: string
          purchased_by?: string | null
          purpose?: string | null
          released_at?: string | null
          status?: string
          twilio_sid?: string | null
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          capabilities?: NonNullable<Json>
          company_id?: string | null
          id?: string
          is_primary?: boolean
          monthly_cost_cents?: number | null
          number_type?: string
          phone_number?: string
          purchased_at?: string
          purchased_by?: string | null
          purpose?: string | null
          released_at?: string | null
          status?: string
          twilio_sid?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_numbers_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "phone_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_numbers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admin_audit: {
        Row: {
          action: string
          actor: string | null
          actor_source: string
          at: string
          details: NonNullable<Json>
          id: string
          remote_actor_aal: string | null
          remote_actor_email: string | null
          remote_actor_id: string | null
          target_email: string | null
          target_user: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          actor_source?: string
          at?: string
          details?: NonNullable<Json>
          id?: string
          remote_actor_aal?: string | null
          remote_actor_email?: string | null
          remote_actor_id?: string | null
          target_email?: string | null
          target_user?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          actor_source?: string
          at?: string
          details?: NonNullable<Json>
          id?: string
          remote_actor_aal?: string | null
          remote_actor_email?: string | null
          remote_actor_id?: string | null
          target_email?: string | null
          target_user?: string | null
        }
        Relationships: []
      }
      platform_admin_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          created_by: string
          email: string
          expires_at: string
          id: string
          revoked_at: string | null
          role: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by: string
          email: string
          expires_at: string
          id?: string
          revoked_at?: string | null
          role: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string
          email?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          role?: string
          token_hash?: string
        }
        Relationships: []
      }
      platform_controls: {
        Row: {
          account_enabled: boolean
          ai_enabled: boolean
          company_id: string | null
          reason: string
          scope: string
          stormy_enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_enabled?: boolean
          ai_enabled?: boolean
          company_id?: string | null
          reason?: string
          scope: string
          stormy_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_enabled?: boolean
          ai_enabled?: boolean
          company_id?: string | null
          reason?: string
          scope?: string
          stormy_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_controls_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_roles: {
        Row: {
          granted_at: string
          granted_by: string | null
          is_owner: boolean
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          is_owner?: boolean
          role: string
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          is_owner?: boolean
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      production_handoffs: {
        Row: {
          address: string
          company_id: string
          created_at: string
          customer: string
          customer_agreed: boolean
          customer_reconfirmed: boolean
          id: string
          install_date: string
          job_context: NonNullable<Json>
          job_rec_id: string
          lead_rec_id: string | null
          notes: string
          request_id: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          salesperson_id: string
          salesperson_name: string
          start_window: string
          status: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          company_id: string
          created_at?: string
          customer: string
          customer_agreed?: boolean
          customer_reconfirmed?: boolean
          id?: string
          install_date: string
          job_context?: NonNullable<Json>
          job_rec_id: string
          lead_rec_id?: string | null
          notes?: string
          request_id: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          salesperson_id: string
          salesperson_name: string
          start_window: string
          status?: string
          timezone: string
          updated_at?: string
        }
        Update: {
          address?: string
          company_id?: string
          created_at?: string
          customer?: string
          customer_agreed?: boolean
          customer_reconfirmed?: boolean
          id?: string
          install_date?: string
          job_context?: NonNullable<Json>
          job_rec_id?: string
          lead_rec_id?: string | null
          notes?: string
          request_id?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          salesperson_id?: string
          salesperson_name?: string
          start_window?: string
          status?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_handoffs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          email?: string
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      project_roadmaps: {
        Row: {
          company_id: string
          lead_rec_id: string
          stages: NonNullable<Json>
          updated_at: string
          updated_by: string | null
          updates: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          company_id: string
          lead_rec_id: string
          stages?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          updates?: NonNullable<Json>
        }
        Update: {
          company_id?: string
          lead_rec_id?: string
          stages?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          updates?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "project_roadmaps_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      project_rooms: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          lead_rec_id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          lead_rec_id: string
          name: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          lead_rec_id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_rooms_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      property_monitoring_consents: {
        Row: {
          call: boolean
          changed_at: string
          company_id: string
          disclosure_version: string
          email: boolean
          homeowner_id: string
          homeowner_link_id: string
          monitoring: boolean
          property_id: string
          sms: boolean
        }
        ComputedFields: never
        Insert: {
          call?: boolean
          changed_at?: string
          company_id: string
          disclosure_version?: string
          email?: boolean
          homeowner_id: string
          homeowner_link_id: string
          monitoring?: boolean
          property_id: string
          sms?: boolean
        }
        Update: {
          call?: boolean
          changed_at?: string
          company_id?: string
          disclosure_version?: string
          email?: boolean
          homeowner_id?: string
          homeowner_link_id?: string
          monitoring?: boolean
          property_id?: string
          sms?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "property_monitoring_consents_homeowner_link_id_fkey"
            columns: ["homeowner_link_id"]
            isOneToOne: false
            referencedRelation: "homeowner_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_monitoring_consents_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "monitored_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_storm_events: {
        Row: {
          company_id: string
          created_at: string
          event_key: string
          hail_inches: number
          id: string
          observed_at: string
          property_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          event_key: string
          hail_inches: number
          id?: string
          observed_at: string
          property_id: string
          source?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          event_key?: string
          hail_inches?: number
          id?: string
          observed_at?: string
          property_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_storm_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "monitored_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_email_deliveries: {
        Row: {
          actual_sender: string
          company_id: string
          completed_at: string | null
          connector_id: string | null
          content_hash: string | null
          created_at: string
          delivery_mode: string
          error_message: string | null
          id: string
          idempotency_key: string
          lead_rec_id: string
          outcome: string
          proposal_id: number
          provider_message_id: string | null
          provider_outcome: string
          recipient: string
          reply_to: string | null
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actual_sender: string
          company_id: string
          completed_at?: string | null
          connector_id?: string | null
          content_hash?: string | null
          created_at?: string
          delivery_mode: string
          error_message?: string | null
          id?: string
          idempotency_key: string
          lead_rec_id: string
          outcome?: string
          proposal_id: number
          provider_message_id?: string | null
          provider_outcome?: string
          recipient: string
          reply_to?: string | null
          subject: string
          user_id: string
        }
        Update: {
          actual_sender?: string
          company_id?: string
          completed_at?: string | null
          connector_id?: string | null
          content_hash?: string | null
          created_at?: string
          delivery_mode?: string
          error_message?: string | null
          id?: string
          idempotency_key?: string
          lead_rec_id?: string
          outcome?: string
          proposal_id?: number
          provider_message_id?: string | null
          provider_outcome?: string
          recipient?: string
          reply_to?: string | null
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_email_deliveries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_email_deliveries_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          address: string
          body: string
          company_id: string | null
          created_at: string
          created_by: string | null
          customer: string
          details: Json | null
          id: number
          lead_rec_id: string | null
          photos: NonNullable<Json>
          source_estimate_id: string | null
          summary: string
        }
        ComputedFields: never
        Insert: {
          address: string
          body?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          customer?: string
          details?: Json | null
          id?: never
          lead_rec_id?: string | null
          photos?: NonNullable<Json>
          source_estimate_id?: string | null
          summary?: string
        }
        Update: {
          address?: string
          body?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          customer?: string
          details?: Json | null
          id?: never
          lead_rec_id?: string | null
          photos?: NonNullable<Json>
          source_estimate_id?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_source_estimate_id_fkey"
            columns: ["source_estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      qbo_conflicts: {
        Row: {
          company_id: string
          created_at: string
          entity: string
          id: string
          local_id: string
          local_snapshot: NonNullable<Json>
          qbo_id: string | null
          qbo_snapshot: NonNullable<Json>
          reason: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          entity: string
          id?: string
          local_id: string
          local_snapshot?: NonNullable<Json>
          qbo_id?: string | null
          qbo_snapshot?: NonNullable<Json>
          reason: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          entity?: string
          id?: string
          local_id?: string
          local_snapshot?: NonNullable<Json>
          qbo_id?: string | null
          qbo_snapshot?: NonNullable<Json>
          reason?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "qbo_conflicts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      qbo_connections: {
        Row: {
          access_expires_at: string | null
          access_token_enc: string | null
          company_id: string
          connected_by: string | null
          created_at: string
          environment: string
          id: string
          last_error: string | null
          last_success_at: string | null
          realm_id: string
          refresh_expires_at: string | null
          refresh_token_enc: string | null
          status: string
          sync_enabled: boolean
          sync_mode: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_expires_at?: string | null
          access_token_enc?: string | null
          company_id: string
          connected_by?: string | null
          created_at?: string
          environment?: string
          id?: string
          last_error?: string | null
          last_success_at?: string | null
          realm_id: string
          refresh_expires_at?: string | null
          refresh_token_enc?: string | null
          status?: string
          sync_enabled?: boolean
          sync_mode?: string
          updated_at?: string
        }
        Update: {
          access_expires_at?: string | null
          access_token_enc?: string | null
          company_id?: string
          connected_by?: string | null
          created_at?: string
          environment?: string
          id?: string
          last_error?: string | null
          last_success_at?: string | null
          realm_id?: string
          refresh_expires_at?: string | null
          refresh_token_enc?: string | null
          status?: string
          sync_enabled?: boolean
          sync_mode?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qbo_connections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      qbo_mappings: {
        Row: {
          company_id: string
          created_at: string
          id: string
          kind: string
          local_key: string
          qbo_id: string
          qbo_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          kind: string
          local_key: string
          qbo_id: string
          qbo_name?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          kind?: string
          local_key?: string
          qbo_id?: string
          qbo_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qbo_mappings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      qbo_oauth_states: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          expires_at: string
          id: string
          state_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          state_hash: string
          used_at?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          state_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qbo_oauth_states_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      qbo_sync_events: {
        Row: {
          action: string
          actor: string | null
          company_id: string
          created_at: string
          detail: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          company_id: string
          created_at?: string
          detail?: string
          id?: string
        }
        Update: {
          action?: string
          actor?: string | null
          company_id?: string
          created_at?: string
          detail?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qbo_sync_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      qbo_sync_queue: {
        Row: {
          attempts: number
          company_id: string
          created_at: string
          dedupe_key: string
          direction: string
          entity: string
          id: string
          last_error: string | null
          local_id: string
          next_retry_at: string
          payload: NonNullable<Json>
          qbo_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          company_id: string
          created_at?: string
          dedupe_key: string
          direction: string
          entity: string
          id?: string
          last_error?: string | null
          local_id: string
          next_retry_at?: string
          payload?: NonNullable<Json>
          qbo_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          company_id?: string
          created_at?: string
          dedupe_key?: string
          direction?: string
          entity?: string
          id?: string
          last_error?: string | null
          local_id?: string
          next_retry_at?: string
          payload?: NonNullable<Json>
          qbo_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qbo_sync_queue_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      qxo_connections: {
        Row: {
          account_id: string | null
          account_name: string | null
          branch_id: string | null
          branch_name: string | null
          company_id: string
          environment: string
          job_number: string | null
          submit_enabled: boolean
          updated_at: string
          updated_by: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          account_name?: string | null
          branch_id?: string | null
          branch_name?: string | null
          company_id: string
          environment?: string
          job_number?: string | null
          submit_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
          verified_at?: string | null
        }
        Update: {
          account_id?: string | null
          account_name?: string | null
          branch_id?: string | null
          branch_name?: string | null
          company_id?: string
          environment?: string
          job_number?: string | null
          submit_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
          verified_at?: string | null
        }
        Relationships: []
      }
      qxo_enrollment_domains: {
        Row: {
          active: boolean
          approved_at: string | null
          approved_by: string | null
          created_at: string
          domain: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          domain: string
          revoked_at?: string | null
        }
        Update: {
          active?: boolean
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          domain?: string
          revoked_at?: string | null
        }
        Relationships: []
      }
      qxo_enrollment_events: {
        Row: {
          action: string
          actor: string | null
          company_id: string | null
          created_at: string
          detail: NonNullable<Json>
          domain: string | null
          email: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          company_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          domain?: string | null
          email?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor?: string | null
          company_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          domain?: string | null
          email?: string | null
          id?: string
        }
        Relationships: []
      }
      qxo_enrollment_settings: {
        Row: {
          enabled: boolean
          max_workspaces: number | null
          partner: string
          per_domain_day: number
          per_email_hour: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          max_workspaces?: number | null
          partner: string
          per_domain_day?: number
          per_email_hour?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          max_workspaces?: number | null
          partner?: string
          per_domain_day?: number
          per_email_hour?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      renquest_access_requests: {
        Row: {
          action: string
          actor: NonNullable<Json>
          created_at: string
          email: string
          idempotency_key: string
          key_id: string
          request_id: string
          result: NonNullable<Json>
          role: string
          tenant: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: NonNullable<Json>
          created_at?: string
          email: string
          idempotency_key: string
          key_id: string
          request_id: string
          result: NonNullable<Json>
          role: string
          tenant: string
        }
        Update: {
          action?: string
          actor?: NonNullable<Json>
          created_at?: string
          email?: string
          idempotency_key?: string
          key_id?: string
          request_id?: string
          result?: NonNullable<Json>
          role?: string
          tenant?: string
        }
        Relationships: []
      }
      renquest_connection: {
        Row: {
          capabilities: NonNullable<Json>
          handshake_ok_at: string | null
          key_id: string
          last_challenge: string | null
          last_error: string | null
          last_grant_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capabilities?: NonNullable<Json>
          handshake_ok_at?: string | null
          key_id: string
          last_challenge?: string | null
          last_error?: string | null
          last_grant_at?: string | null
          updated_at?: string
        }
        Update: {
          capabilities?: NonNullable<Json>
          handshake_ok_at?: string | null
          key_id?: string
          last_challenge?: string | null
          last_error?: string | null
          last_grant_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      renquest_nonces: {
        Row: {
          created_at: string
          direction: string
          nonce: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          direction: string
          nonce: string
        }
        Update: {
          created_at?: string
          direction?: string
          nonce?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          action: string
          area: string
          company_id: string
          role: string
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          area: string
          company_id: string
          role: string
          scope: string
          updated_at?: string
        }
        Update: {
          action?: string
          area?: string
          company_id?: string
          role?: string
          scope?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      roof_imagery_references: {
        Row: {
          attribution: string
          byte_size: number
          capture_date: string | null
          company_id: string
          created_at: string
          id: string
          mime_type: string
          original_name: string
          permission_confirmed: boolean
          pixel_height: number
          pixel_width: number
          projection: string | null
          scale_description: string | null
          source_measurement_id: string
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          attribution: string
          byte_size: number
          capture_date?: string | null
          company_id: string
          created_at?: string
          id?: string
          mime_type: string
          original_name: string
          permission_confirmed?: boolean
          pixel_height: number
          pixel_width: number
          projection?: string | null
          scale_description?: string | null
          source_measurement_id: string
          storage_path: string
          uploaded_by: string
        }
        Update: {
          attribution?: string
          byte_size?: number
          capture_date?: string | null
          company_id?: string
          created_at?: string
          id?: string
          mime_type?: string
          original_name?: string
          permission_confirmed?: boolean
          pixel_height?: number
          pixel_width?: number
          projection?: string | null
          scale_description?: string | null
          source_measurement_id?: string
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "roof_imagery_references_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roof_imagery_references_source_measurement_id_fkey"
            columns: ["source_measurement_id"]
            isOneToOne: false
            referencedRelation: "roof_measurements"
            referencedColumns: ["id"]
          },
        ]
      }
      roof_imagery_workspaces: {
        Row: {
          calibration: Json | null
          company_id: string
          coverage_review: string
          id: string
          selected_provider: string
          selected_reference_id: string | null
          source_measurement_id: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          calibration?: Json | null
          company_id: string
          coverage_review?: string
          id?: string
          selected_provider?: string
          selected_reference_id?: string | null
          source_measurement_id: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          calibration?: Json | null
          company_id?: string
          coverage_review?: string
          id?: string
          selected_provider?: string
          selected_reference_id?: string | null
          source_measurement_id?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "roof_imagery_workspaces_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roof_imagery_workspaces_selected_reference_id_fkey"
            columns: ["selected_reference_id"]
            isOneToOne: false
            referencedRelation: "roof_imagery_references"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roof_imagery_workspaces_source_measurement_id_fkey"
            columns: ["source_measurement_id"]
            isOneToOne: true
            referencedRelation: "roof_measurements"
            referencedColumns: ["id"]
          },
        ]
      }
      roof_measurements: {
        Row: {
          address: string
          building_match_confirmed_at: string | null
          building_match_confirmed_by: string | null
          building_match_status: string
          company_id: string
          created_at: string
          created_by: string
          facets: number | null
          flat_pct: number | null
          formatted_address: string | null
          ground_sqft: number | null
          id: string
          imagery_date: string | null
          imagery_quality: string | null
          lat: number | null
          lead_rec_id: string | null
          lng: number | null
          message: string | null
          pitch_degrees: number | null
          provider: string
          segments: Json | null
          solar: Json | null
          source_building_center: Json | null
          source_building_id: string | null
          source_building_name: string | null
          source_raw: Json | null
          source_report_id: string | null
          sqft: number | null
          squares: number | null
          squares_waste: number | null
          status: string
          trace_edge_totals: Json | null
          trace_edges: Json | null
          trace_metadata: Json | null
          visual_source: Json | null
          waste_pct: number
        }
        ComputedFields: never
        Insert: {
          address: string
          building_match_confirmed_at?: string | null
          building_match_confirmed_by?: string | null
          building_match_status?: string
          company_id: string
          created_at?: string
          created_by?: string
          facets?: number | null
          flat_pct?: number | null
          formatted_address?: string | null
          ground_sqft?: number | null
          id?: string
          imagery_date?: string | null
          imagery_quality?: string | null
          lat?: number | null
          lead_rec_id?: string | null
          lng?: number | null
          message?: string | null
          pitch_degrees?: number | null
          provider?: string
          segments?: Json | null
          solar?: Json | null
          source_building_center?: Json | null
          source_building_id?: string | null
          source_building_name?: string | null
          source_raw?: Json | null
          source_report_id?: string | null
          sqft?: number | null
          squares?: number | null
          squares_waste?: number | null
          status?: string
          trace_edge_totals?: Json | null
          trace_edges?: Json | null
          trace_metadata?: Json | null
          visual_source?: Json | null
          waste_pct?: number
        }
        Update: {
          address?: string
          building_match_confirmed_at?: string | null
          building_match_confirmed_by?: string | null
          building_match_status?: string
          company_id?: string
          created_at?: string
          created_by?: string
          facets?: number | null
          flat_pct?: number | null
          formatted_address?: string | null
          ground_sqft?: number | null
          id?: string
          imagery_date?: string | null
          imagery_quality?: string | null
          lat?: number | null
          lead_rec_id?: string | null
          lng?: number | null
          message?: string | null
          pitch_degrees?: number | null
          provider?: string
          segments?: Json | null
          solar?: Json | null
          source_building_center?: Json | null
          source_building_id?: string | null
          source_building_name?: string | null
          source_raw?: Json | null
          source_report_id?: string | null
          sqft?: number | null
          squares?: number | null
          squares_waste?: number | null
          status?: string
          trace_edge_totals?: Json | null
          trace_edges?: Json | null
          trace_metadata?: Json | null
          visual_source?: Json | null
          waste_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "roof_measurements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roof_measurements_source_report_id_fkey"
            columns: ["source_report_id"]
            isOneToOne: false
            referencedRelation: "roof_measurements"
            referencedColumns: ["id"]
          },
        ]
      }
      room_members: {
        Row: {
          company_id: string
          created_at: string
          display_name: string
          email: string
          expires_at: string | null
          id: string
          invited_by: string | null
          joined_at: string | null
          last_read_at: string
          revoked_at: string | null
          role: string
          room_id: string
          token_hash: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          display_name?: string
          email?: string
          expires_at?: string | null
          id?: string
          invited_by?: string | null
          joined_at?: string | null
          last_read_at?: string
          revoked_at?: string | null
          role?: string
          room_id: string
          token_hash?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          display_name?: string
          email?: string
          expires_at?: string | null
          id?: string
          invited_by?: string | null
          joined_at?: string | null
          last_read_at?: string
          revoked_at?: string | null
          role?: string
          room_id?: string
          token_hash?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_messages: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          author_id: string
          author_name: string
          author_side: string
          body: string
          company_id: string
          created_at: string
          external_message_id: string | null
          external_origin: string | null
          id: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          author_id: string
          author_name?: string
          author_side?: string
          body?: string
          company_id: string
          created_at?: string
          external_message_id?: string | null
          external_origin?: string | null
          id?: string
          room_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          author_id?: string
          author_name?: string
          author_side?: string
          body?: string
          company_id?: string
          created_at?: string
          external_message_id?: string | null
          external_origin?: string | null
          id?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_reads: {
        Row: {
          last_read_at: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          room_id: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_reads_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_meeting_recipients: {
        Row: {
          company_id: string
          created_at: string
          meeting_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          meeting_id: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          meeting_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_meeting_recipients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meeting_recipients_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "sales_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_meetings: {
        Row: {
          agenda: string
          audience_type: string
          company_id: string
          created_at: string
          ends_at: string
          host_user_id: string
          id: string
          join_url: string
          member_ids: string[]
          provider: string
          provider_meeting_id: string | null
          starts_at: string
          status: string
          team_id: string | null
          timezone: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agenda?: string
          audience_type: string
          company_id: string
          created_at?: string
          ends_at: string
          host_user_id: string
          id?: string
          join_url: string
          member_ids?: string[]
          provider: string
          provider_meeting_id?: string | null
          starts_at: string
          status?: string
          team_id?: string | null
          timezone: string
          title: string
          updated_at?: string
        }
        Update: {
          agenda?: string
          audience_type?: string
          company_id?: string
          created_at?: string
          ends_at?: string
          host_user_id?: string
          id?: string
          join_url?: string
          member_ids?: string[]
          provider?: string
          provider_meeting_id?: string | null
          starts_at?: string
          status?: string
          team_id?: string | null
          timezone?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_meetings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      sandbox_events: {
        Row: {
          company_id: string
          created_at: string
          detail: NonNullable<Json>
          event: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          detail?: NonNullable<Json>
          event: string
          id?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          event?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      sandbox_feedback: {
        Row: {
          company_id: string
          created_at: string
          id: string
          kind: string
          message: string
          rating: number | null
          referral_company: string
          referral_contact: string
          referral_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          kind: string
          message?: string
          rating?: number | null
          referral_company?: string
          referral_contact?: string
          referral_name?: string
          user_id?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          kind?: string
          message?: string
          rating?: number | null
          referral_company?: string
          referral_contact?: string
          referral_name?: string
          user_id?: string
        }
        Relationships: []
      }
      sandbox_handoff_redemptions: {
        Row: {
          code_id: string | null
          company_id: string | null
          created_at: string
          jti: string
          outcome: string
          partner: string
          token_exp: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          code_id?: string | null
          company_id?: string | null
          created_at?: string
          jti: string
          outcome: string
          partner: string
          token_exp?: string | null
          user_id?: string | null
        }
        Update: {
          code_id?: string | null
          company_id?: string | null
          created_at?: string
          jti?: string
          outcome?: string
          partner?: string
          token_exp?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      sandbox_handoff_settings: {
        Row: {
          enabled: boolean
          partner: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          partner: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          partner?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sandbox_invites: {
        Row: {
          allow_forwarding: boolean
          code: string
          company_id: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          partner: string
          rep_email: string
          rep_name: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          allow_forwarding?: boolean
          code?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          partner?: string
          rep_email?: string
          rep_name: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          allow_forwarding?: boolean
          code?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          partner?: string
          rep_email?: string
          rep_name?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: []
      }
      sandbox_users: {
        Row: {
          company_id: string
          created_at: string
          enrollment_domain: string | null
          enrollment_method: string
          last_seen_at: string | null
          partner: string
          rep_name: string
          tour_done_at: string | null
          user_id: string
          via_partner_code: boolean
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          enrollment_domain?: string | null
          enrollment_method?: string
          last_seen_at?: string | null
          partner?: string
          rep_name?: string
          tour_done_at?: string | null
          user_id: string
          via_partner_code?: boolean
        }
        Update: {
          company_id?: string
          created_at?: string
          enrollment_domain?: string | null
          enrollment_method?: string
          last_seen_at?: string | null
          partner?: string
          rep_name?: string
          tour_done_at?: string | null
          user_id?: string
          via_partner_code?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "sandbox_users_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      screenshot_lead_imports: {
        Row: {
          company_id: string
          created_at: string
          import_key: string
          lead_rec_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          import_key: string
          lead_rec_id: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          import_key?: string
          lead_rec_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "screenshot_lead_imports_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_items: {
        Row: {
          category: string
          company_id: string
          created_at: string
          from_homeowner: boolean
          id: string
          kind: string
          lead_rec_id: string
          name: string
          path: string
          ref_id: string | null
          shared_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          company_id: string
          created_at?: string
          from_homeowner?: boolean
          id?: string
          kind?: string
          lead_rec_id: string
          name?: string
          path: string
          ref_id?: string | null
          shared_by?: string | null
        }
        Update: {
          category?: string
          company_id?: string
          created_at?: string
          from_homeowner?: boolean
          id?: string
          kind?: string
          lead_rec_id?: string
          name?: string
          path?: string
          ref_id?: string | null
          shared_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shared_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      storm_automation_decisions: {
        Row: {
          action: string
          binding_id: string
          channel: string
          company_id: string
          created_at: string
          decision: NonNullable<Json>
          id: string
          storm_event_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          binding_id: string
          channel: string
          company_id: string
          created_at?: string
          decision: NonNullable<Json>
          id?: string
          storm_event_id: string
        }
        Update: {
          action?: string
          binding_id?: string
          channel?: string
          company_id?: string
          created_at?: string
          decision?: NonNullable<Json>
          id?: string
          storm_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "storm_automation_decisions_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: false
            referencedRelation: "harborshield_bindings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storm_automation_decisions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storm_automation_decisions_storm_event_id_fkey"
            columns: ["storm_event_id"]
            isOneToOne: false
            referencedRelation: "property_storm_events"
            referencedColumns: ["id"]
          },
        ]
      }
      storm_automation_policies: {
        Row: {
          budget_period_end: string | null
          company_id: string
          delivery_enabled: boolean
          monthly_budget_units: number
          updated_at: string
          used_units: number
        }
        ComputedFields: never
        Insert: {
          budget_period_end?: string | null
          company_id: string
          delivery_enabled?: boolean
          monthly_budget_units?: number
          updated_at?: string
          used_units?: number
        }
        Update: {
          budget_period_end?: string | null
          company_id?: string
          delivery_enabled?: boolean
          monthly_budget_units?: number
          updated_at?: string
          used_units?: number
        }
        Relationships: [
          {
            foreignKeyName: "storm_automation_policies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      storm_channel_evidence: {
        Row: {
          approved_contact_reference: string | null
          binding_id: string
          channel: string
          company_id: string
          consent_receipt_id: string
          consented_at: string | null
          contact_verified_at: string | null
          disclosure_hash: string
          legal_reviewed_at: string | null
          opted_out: boolean
          purposes: string[]
          quiet_end: number
          quiet_start: number
          remote_version: number
          timezone: string | null
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_contact_reference?: string | null
          binding_id: string
          channel: string
          company_id: string
          consent_receipt_id: string
          consented_at?: string | null
          contact_verified_at?: string | null
          disclosure_hash: string
          legal_reviewed_at?: string | null
          opted_out?: boolean
          purposes?: string[]
          quiet_end?: number
          quiet_start?: number
          remote_version: number
          timezone?: string | null
          withdrawn_at?: string | null
        }
        Update: {
          approved_contact_reference?: string | null
          binding_id?: string
          channel?: string
          company_id?: string
          consent_receipt_id?: string
          consented_at?: string | null
          contact_verified_at?: string | null
          disclosure_hash?: string
          legal_reviewed_at?: string | null
          opted_out?: boolean
          purposes?: string[]
          quiet_end?: number
          quiet_start?: number
          remote_version?: number
          timezone?: string | null
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "storm_channel_evidence_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: false
            referencedRelation: "harborshield_bindings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storm_channel_evidence_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      storm_response_queue: {
        Row: {
          binding_id: string
          channel: string
          company_id: string
          created_at: string
          created_by: string
          draft: string
          gate_snapshot: NonNullable<Json>
          id: string
          property_id: string
          purpose: string
          state: string
          storm_event_id: string
        }
        ComputedFields: never
        Insert: {
          binding_id: string
          channel: string
          company_id: string
          created_at?: string
          created_by: string
          draft: string
          gate_snapshot: NonNullable<Json>
          id?: string
          property_id: string
          purpose: string
          state?: string
          storm_event_id: string
        }
        Update: {
          binding_id?: string
          channel?: string
          company_id?: string
          created_at?: string
          created_by?: string
          draft?: string
          gate_snapshot?: NonNullable<Json>
          id?: string
          property_id?: string
          purpose?: string
          state?: string
          storm_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "storm_response_queue_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: false
            referencedRelation: "harborshield_bindings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storm_response_queue_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storm_response_queue_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "monitored_properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storm_response_queue_storm_event_id_fkey"
            columns: ["storm_event_id"]
            isOneToOne: false
            referencedRelation: "property_storm_events"
            referencedColumns: ["id"]
          },
        ]
      }
      storm_response_receipts: {
        Row: {
          calendar_rec_id: string | null
          company_id: string
          ends_at: string | null
          event_id: string
          event_type: string
          received_at: string
          remote_record_id: string
          response_id: string
          starts_at: string | null
          status: string
          timezone: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          calendar_rec_id?: string | null
          company_id: string
          ends_at?: string | null
          event_id: string
          event_type: string
          received_at?: string
          remote_record_id: string
          response_id: string
          starts_at?: string | null
          status: string
          timezone?: string | null
          version: number
        }
        Update: {
          calendar_rec_id?: string | null
          company_id?: string
          ends_at?: string | null
          event_id?: string
          event_type?: string
          received_at?: string
          remote_record_id?: string
          response_id?: string
          starts_at?: string | null
          status?: string
          timezone?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "storm_response_receipts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storm_response_receipts_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "storm_response_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      storm_response_workflows: {
        Row: {
          brand: string
          channels: string[]
          company_id: string
          purpose: string
          template: string
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand: string
          channels?: string[]
          company_id: string
          purpose?: string
          template: string
          tier?: string
          updated_at?: string
        }
        Update: {
          brand?: string
          channels?: string[]
          company_id?: string
          purpose?: string
          template?: string
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "storm_response_workflows_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      stormy_avatar_defaults: {
        Row: {
          avatar: string
          company_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          avatar: string
          company_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          avatar?: string
          company_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stormy_avatar_defaults_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      stormy_avatar_prefs: {
        Row: {
          avatar: string
          company_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar: string
          company_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar?: string
          company_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stormy_avatar_prefs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      supplements: {
        Row: {
          address: string
          adjuster_email: string
          approval_note: string
          approved_amount: number | null
          assigned_to: string | null
          attested: boolean
          carrier: string
          carrier_amount: number | null
          carrier_estimate_text: string
          claim_number: string
          company_id: string
          created_at: string
          created_by: string
          customer: string
          history: NonNullable<Json>
          id: string
          item_decisions: NonNullable<Json>
          job_rec_id: string | null
          loss_date: string | null
          notes: string
          order_no: string
          paid: boolean
          paid_at: string | null
          payment_env: string | null
          payment_session_id: string | null
          price_cents: number
          report: Json | null
          requested_amount: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          adjuster_email?: string
          approval_note?: string
          approved_amount?: number | null
          assigned_to?: string | null
          attested?: boolean
          carrier?: string
          carrier_amount?: number | null
          carrier_estimate_text?: string
          claim_number?: string
          company_id: string
          created_at?: string
          created_by?: string
          customer?: string
          history?: NonNullable<Json>
          id?: string
          item_decisions?: NonNullable<Json>
          job_rec_id?: string | null
          loss_date?: string | null
          notes?: string
          order_no?: string
          paid?: boolean
          paid_at?: string | null
          payment_env?: string | null
          payment_session_id?: string | null
          price_cents?: number
          report?: Json | null
          requested_amount?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string
          adjuster_email?: string
          approval_note?: string
          approved_amount?: number | null
          assigned_to?: string | null
          attested?: boolean
          carrier?: string
          carrier_amount?: number | null
          carrier_estimate_text?: string
          claim_number?: string
          company_id?: string
          created_at?: string
          created_by?: string
          customer?: string
          history?: NonNullable<Json>
          id?: string
          item_decisions?: NonNullable<Json>
          job_rec_id?: string | null
          loss_date?: string | null
          notes?: string
          order_no?: string
          paid?: boolean
          paid_at?: string | null
          payment_env?: string | null
          payment_session_id?: string | null
          price_cents?: number
          report?: Json | null
          requested_amount?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_connections: {
        Row: {
          account_id: string | null
          account_name: string | null
          branch_id: string | null
          branch_name: string | null
          company_id: string
          connected_by: string | null
          created_at: string
          environment: string
          id: string
          last_error: string | null
          last_verified_at: string | null
          status: string
          submit_enabled: boolean
          supplier: string
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          account_name?: string | null
          branch_id?: string | null
          branch_name?: string | null
          company_id: string
          connected_by?: string | null
          created_at?: string
          environment?: string
          id?: string
          last_error?: string | null
          last_verified_at?: string | null
          status?: string
          submit_enabled?: boolean
          supplier: string
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          account_id?: string | null
          account_name?: string | null
          branch_id?: string | null
          branch_name?: string | null
          company_id?: string
          connected_by?: string | null
          created_at?: string
          environment?: string
          id?: string
          last_error?: string | null
          last_verified_at?: string | null
          status?: string
          submit_enabled?: boolean
          supplier?: string
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_connections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_credentials: {
        Row: {
          access_expires_at: string | null
          access_token_enc: string | null
          connection_id: string
          refresh_expires_at: string | null
          refresh_token_enc: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_expires_at?: string | null
          access_token_enc?: string | null
          connection_id: string
          refresh_expires_at?: string | null
          refresh_token_enc?: string | null
          updated_at?: string
        }
        Update: {
          access_expires_at?: string | null
          access_token_enc?: string | null
          connection_id?: string
          refresh_expires_at?: string | null
          refresh_token_enc?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_credentials_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "supplier_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_oauth_states: {
        Row: {
          code_verifier_enc: string | null
          company_id: string
          created_at: string
          created_by: string
          environment: string
          expires_at: string
          id: string
          redirect_uri: string | null
          state_hash: string
          supplier: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          code_verifier_enc?: string | null
          company_id: string
          created_at?: string
          created_by: string
          environment: string
          expires_at: string
          id?: string
          redirect_uri?: string | null
          state_hash: string
          supplier: string
          used_at?: string | null
        }
        Update: {
          code_verifier_enc?: string | null
          company_id?: string
          created_at?: string
          created_by?: string
          environment?: string
          expires_at?: string
          id?: string
          redirect_uri?: string | null
          state_hash?: string
          supplier?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_oauth_states_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_order_events: {
        Row: {
          actor: string | null
          company_id: string
          created_at: string
          detail: NonNullable<Json>
          event: string
          id: string
          order_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          company_id: string
          created_at?: string
          detail?: NonNullable<Json>
          event: string
          id?: string
          order_id?: string | null
        }
        Update: {
          actor?: string | null
          company_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          event?: string
          id?: string
          order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_order_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "material_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          internal: boolean
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          internal?: boolean
          ticket_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          internal?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          category: string
          company_id: string
          created_at: string
          id: string
          priority: string
          requester_id: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          category?: string
          company_id: string
          created_at?: string
          id?: string
          priority?: string
          requester_id: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          category?: string
          company_id?: string
          created_at?: string
          id?: string
          priority?: string
          requester_id?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          company_id: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          team_id: string
          user_id: string
        }
        Update: {
          company_id?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          company_id: string
          created_at: string
          id: string
          manager_id: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          manager_id?: string | null
          name: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          manager_id?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      ui_translations: {
        Row: {
          company_id: string
          created_at: string
          lang: string
          out: string
          src: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          lang: string
          out: string
          src: string
        }
        Update: {
          company_id?: string
          created_at?: string
          lang?: string
          out?: string
          src?: string
        }
        Relationships: [
          {
            foreignKeyName: "ui_translations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_contact_details: {
        Row: {
          address_unit: string
          city: string
          contact_email: string
          created_at: string
          phone: string
          postal_code: string
          state: string
          street_address: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_unit?: string
          city?: string
          contact_email?: string
          created_at?: string
          phone?: string
          postal_code?: string
          state?: string
          street_address?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address_unit?: string
          city?: string
          contact_email?: string
          created_at?: string
          phone?: string
          postal_code?: string
          state?: string
          street_address?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_contact_details_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_company_settings: {
        Row: {
          company_id: string
          overage_cap_cents: number | null
          overage_enabled: boolean
          rate_approved_at: string | null
          terms_version: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          overage_cap_cents?: number | null
          overage_enabled?: boolean
          rate_approved_at?: string | null
          terms_version?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          overage_cap_cents?: number | null
          overage_enabled?: boolean
          rate_approved_at?: string | null
          terms_version?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_company_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_usage: {
        Row: {
          call_id: string
          company_id: string
          connected: boolean
          connected_seconds: number
          created_at: string
          cycle_start: string
          destination_country: string
          id: string
          is_retry: boolean
          product: string
          source: string
        }
        ComputedFields: never
        Insert: {
          call_id: string
          company_id: string
          connected?: boolean
          connected_seconds?: number
          created_at?: string
          cycle_start: string
          destination_country?: string
          id?: string
          is_retry?: boolean
          product?: string
          source?: string
        }
        Update: {
          call_id?: string
          company_id?: string
          connected?: boolean
          connected_seconds?: number
          created_at?: string
          cycle_start?: string
          destination_country?: string
          id?: string
          is_retry?: boolean
          product?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_usage_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      warranty_assessments: {
        Row: {
          cart_snapshot: NonNullable<Json>
          classifications: NonNullable<Json>
          company_id: string
          conditions: NonNullable<Json>
          created_at: string
          created_by: string
          findings: NonNullable<Json>
          id: string
          job_rec_id: string
          manufacturer: string
          order_id: string | null
          outcome: string
          registration_confirmed_at: string | null
          registration_confirmed_by: string | null
          registration_reference: string | null
          registration_status: string
          request_id: string
          shingle_product: string
          source_url: string
          source_verified_at: string
          source_version: string
          warranty_tier: string
        }
        ComputedFields: never
        Insert: {
          cart_snapshot: NonNullable<Json>
          classifications: NonNullable<Json>
          company_id: string
          conditions: NonNullable<Json>
          created_at?: string
          created_by: string
          findings: NonNullable<Json>
          id?: string
          job_rec_id: string
          manufacturer: string
          order_id?: string | null
          outcome: string
          registration_confirmed_at?: string | null
          registration_confirmed_by?: string | null
          registration_reference?: string | null
          registration_status?: string
          request_id: string
          shingle_product: string
          source_url: string
          source_verified_at: string
          source_version: string
          warranty_tier: string
        }
        Update: {
          cart_snapshot?: NonNullable<Json>
          classifications?: NonNullable<Json>
          company_id?: string
          conditions?: NonNullable<Json>
          created_at?: string
          created_by?: string
          findings?: NonNullable<Json>
          id?: string
          job_rec_id?: string
          manufacturer?: string
          order_id?: string | null
          outcome?: string
          registration_confirmed_at?: string | null
          registration_confirmed_by?: string | null
          registration_reference?: string | null
          registration_status?: string
          request_id?: string
          shingle_product?: string
          source_url?: string
          source_verified_at?: string
          source_version?: string
          warranty_tier?: string
        }
        Relationships: [
          {
            foreignKeyName: "warranty_assessments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warranty_assessments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "material_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      website_requests: {
        Row: {
          admin_notes: string | null
          branding: NonNullable<Json>
          company_id: string
          created_at: string
          created_by: string | null
          domain: string | null
          gallery_urls: string[]
          id: string
          kind: string
          lead_routing: string | null
          live_url: string | null
          migration_notes: string | null
          package: string | null
          preview_url: string | null
          quoted_price_cents: number | null
          service_areas: string | null
          services: string | null
          status: string
          update_details: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          branding?: NonNullable<Json>
          company_id: string
          created_at?: string
          created_by?: string | null
          domain?: string | null
          gallery_urls?: string[]
          id?: string
          kind: string
          lead_routing?: string | null
          live_url?: string | null
          migration_notes?: string | null
          package?: string | null
          preview_url?: string | null
          quoted_price_cents?: number | null
          service_areas?: string | null
          services?: string | null
          status?: string
          update_details?: string | null
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          branding?: NonNullable<Json>
          company_id?: string
          created_at?: string
          created_by?: string | null
          domain?: string | null
          gallery_urls?: string[]
          id?: string
          kind?: string
          lead_routing?: string | null
          live_url?: string | null
          migration_notes?: string | null
          package?: string | null
          preview_url?: string | null
          quoted_price_cents?: number | null
          service_areas?: string | null
          services?: string | null
          status?: string
          update_details?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "website_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      wish_reviews: {
        Row: {
          board_visible: boolean
          duplicate_of: string | null
          internal_notes: string
          priority: number
          public_summary: string | null
          public_title: string | null
          updated_at: string
          updated_by: string | null
          wish_id: string
        }
        ComputedFields: never
        Insert: {
          board_visible?: boolean
          duplicate_of?: string | null
          internal_notes?: string
          priority?: number
          public_summary?: string | null
          public_title?: string | null
          updated_at?: string
          updated_by?: string | null
          wish_id: string
        }
        Update: {
          board_visible?: boolean
          duplicate_of?: string | null
          internal_notes?: string
          priority?: number
          public_summary?: string | null
          public_title?: string | null
          updated_at?: string
          updated_by?: string | null
          wish_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wish_reviews_duplicate_of_fkey"
            columns: ["duplicate_of"]
            isOneToOne: false
            referencedRelation: "wishes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wish_reviews_wish_id_fkey"
            columns: ["wish_id"]
            isOneToOne: true
            referencedRelation: "wishes"
            referencedColumns: ["id"]
          },
        ]
      }
      wish_updates: {
        Row: {
          created_at: string
          id: string
          message: string
          read_at: string | null
          status: string
          user_id: string
          wish_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message?: string
          read_at?: string | null
          status: string
          user_id: string
          wish_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          read_at?: string | null
          status?: string
          user_id?: string
          wish_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wish_updates_wish_id_fkey"
            columns: ["wish_id"]
            isOneToOne: false
            referencedRelation: "wishes"
            referencedColumns: ["id"]
          },
        ]
      }
      wish_votes: {
        Row: {
          created_at: string
          user_id: string
          wish_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id?: string
          wish_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
          wish_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wish_votes_wish_id_fkey"
            columns: ["wish_id"]
            isOneToOne: false
            referencedRelation: "wishes"
            referencedColumns: ["id"]
          },
        ]
      }
      wishes: {
        Row: {
          benefit: string
          company_id: string
          created_at: string
          id: string
          problem: string
          screenshot_path: string | null
          share_opt_in: boolean
          status: string
          submitter_email: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          benefit?: string
          company_id: string
          created_at?: string
          id?: string
          problem: string
          screenshot_path?: string | null
          share_opt_in?: boolean
          status?: string
          submitter_email?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          benefit?: string
          company_id?: string
          created_at?: string
          id?: string
          problem?: string
          screenshot_path?: string | null
          share_opt_in?: boolean
          status?: string
          submitter_email?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishes_company_id_fkey"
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
      accept_homeowner_invite: { Args: { _token: string }; Returns: Json }
      accept_invite: { Args: { _code: string }; Returns: string }
      accept_platform_invite: { Args: { _token: string }; Returns: string }
      accept_room_invite: { Args: { _token: string }; Returns: Json }
      accept_sandbox_invite: { Args: { _code: string }; Returns: string }
      account_consolidation_fresh: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      account_operational: { Args: { _company: string }; Returns: boolean }
      add_personal_lead_reminder: {
        Args: { _company: string; _due: string; _lead: string; _note: string }
        Returns: {
          company_id: string
          created_at: string
          due_date: string
          id: string
          lead_rec_id: string
          note: string
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "personal_lead_reminders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_personal_route_stop: {
        Args: {
          _company: string
          _date: string
          _lead: string
          _make_next: boolean
        }
        Returns: Json
      }
      apply_harborshield_callback: {
        Args: {
          _binding: string
          _company: string
          _event: string
          _external_customer: string
          _payload: Json
          _property: string
          _type: string
          _version: number
        }
        Returns: Json
      }
      apply_storm_response_receipt: {
        Args: {
          _binding: string
          _company: string
          _customer: string
          _event: string
          _payload: Json
          _property: string
          _response: string
          _type: string
          _version: number
        }
        Returns: Json
      }
      authorize_qxo_enrollment: {
        Args: { _email: string }
        Returns: {
          allowed: boolean
          domain: string
          message: string
        }[]
      }
      can_host_sales_meeting: {
        Args: { _audience: string; _company: string; _team: string }
        Returns: boolean
      }
      can_inspection: {
        Args: { _action: string; _company: string; _inspection: string }
        Returns: boolean
      }
      can_manage_sales_meeting: { Args: { _meeting: string }; Returns: boolean }
      can_monitor_lead: {
        Args: { _action: string; _company: string; _lead: string }
        Returns: boolean
      }
      can_record: {
        Args: { _company: string; _kind: string; _write: boolean }
        Returns: boolean
      }
      can_review_production: {
        Args: { _company: string; _job: string }
        Returns: boolean
      }
      can_support_ticket: { Args: { _ticket: string }; Returns: boolean }
      can_view_crew_assignment: {
        Args: { _company: string; _crew: string; _job: string }
        Returns: boolean
      }
      cancel_account_consolidation: {
        Args: { _request: string }
        Returns: undefined
      }
      cancel_storm_response: { Args: { _response: string }; Returns: undefined }
      claim_billing_company: {
        Args: {
          p_event_id: string
          p_existing_company_id?: string
          p_external_company_id: string
          p_name: string
          p_owner_id: string
        }
        Returns: string
      }
      claim_billing_event: {
        Args: {
          p_environment: string
          p_event_id: string
          p_kind: string
          p_occurred_at: string
          p_payload: Json
        }
        Returns: {
          company_id: string
          outcome: string
        }[]
      }
      claim_unclaimed: { Args: { _company: string }; Returns: Json }
      commit_concept_plan: {
        Args: {
          _base_revision: number
          _company: string
          _data: Json
          _lead: string
          _plan: string
          _summary: Json
          _title: string
        }
        Returns: Json
      }
      company_seat_limit: { Args: { _company: string }; Returns: number }
      complete_billing_event: {
        Args: { p_company_id?: string; p_event_id: string }
        Returns: undefined
      }
      complete_estimate: {
        Args: { p_estimate: string; p_review_note: string }
        Returns: {
          company_id: string
          created_at: string
          created_by: string
          details: NonNullable<Json>
          id: string
          job_rec_id: string | null
          lead_rec_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "estimates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_qxo_enrollment: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      concept_plan_allowed: {
        Args: {
          _action: string
          _company: string
          _lead: string
          _owner: string
        }
        Returns: boolean
      }
      configure_partner_code: {
        Args: {
          _expires_at: string
          _max: number
          _partner: string
          _status: string
        }
        Returns: undefined
      }
      configure_qxo_enrollment: {
        Args: {
          _domain_day: number
          _email_hour: number
          _enabled: boolean
          _max: number
        }
        Returns: undefined
      }
      confirm_account_consolidation: {
        Args: { _request: string }
        Returns: Json
      }
      confirm_monitoring_location: {
        Args: { _lat: number; _lng: number; _property: string }
        Returns: undefined
      }
      confirm_storm_response_appointment: {
        Args: { _event: string }
        Returns: string
      }
      confirm_warranty_registration: {
        Args: { _assessment: string; _reference: string }
        Returns: {
          cart_snapshot: NonNullable<Json>
          classifications: NonNullable<Json>
          company_id: string
          conditions: NonNullable<Json>
          created_at: string
          created_by: string
          findings: NonNullable<Json>
          id: string
          job_rec_id: string
          manufacturer: string
          order_id: string | null
          outcome: string
          registration_confirmed_at: string | null
          registration_confirmed_by: string | null
          registration_reference: string | null
          registration_status: string
          request_id: string
          shingle_product: string
          source_url: string
          source_verified_at: string
          source_version: string
          warranty_tier: string
        }
        SetofOptions: {
          from: "*"
          to: "warranty_assessments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      correct_imported_lead_destination: {
        Args: { _company: string; _lead: string; _payload: Json }
        Returns: Json
      }
      create_company: { Args: { _name: string }; Returns: string }
      create_company_invite: {
        Args: { _code: string; _company: string; _email: string; _role: string }
        Returns: {
          code: string
          company_id: string
          created_at: string
          created_by: string
          delivery_note: string
          delivery_status: string
          email: string | null
          expires_at: string
          last_sent_at: string | null
          revoked_at: string | null
          role: string
          used_at: string | null
          used_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "company_invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_homeowner_invite: {
        Args: {
          _address: string
          _company: string
          _email: string
          _label: string
          _lead: string
        }
        Returns: string
      }
      create_manual_sales_meeting: {
        Args: { _company: string; _payload: Json }
        Returns: {
          agenda: string
          audience_type: string
          company_id: string
          created_at: string
          ends_at: string
          host_user_id: string
          id: string
          join_url: string
          member_ids: string[]
          provider: string
          provider_meeting_id: string | null
          starts_at: string
          status: string
          team_id: string | null
          timezone: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "sales_meetings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_platform_invite: {
        Args: { _days?: number; _email: string; _role: string }
        Returns: string
      }
      create_provider_sales_meeting: {
        Args: { _company: string; _host: string; _payload: Json }
        Returns: {
          agenda: string
          audience_type: string
          company_id: string
          created_at: string
          ends_at: string
          host_user_id: string
          id: string
          join_url: string
          member_ids: string[]
          provider: string
          provider_meeting_id: string | null
          starts_at: string
          status: string
          team_id: string | null
          timezone: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "sales_meetings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_support_ticket: {
        Args: {
          _category?: string
          _company: string
          _details: string
          _priority?: string
          _subject: string
        }
        Returns: string
      }
      daily_activity_manager: {
        Args: { _company: string; _user: string }
        Returns: boolean
      }
      daily_outbound_call_activity: {
        Args: { _company: string; _from: string; _to: string }
        Returns: {
          call_key: string
          created_at: string
          user_id: string
        }[]
      }
      daily_plan_manager: { Args: { _plan: string }; Returns: boolean }
      daily_plan_published: { Args: { _plan: string }; Returns: boolean }
      daily_team_manager: {
        Args: { _company: string; _team: string }
        Returns: boolean
      }
      decide_crm_access: {
        Args: { _approve: boolean; _id: string; _note?: string }
        Returns: string
      }
      default_scope: {
        Args: { _action: string; _area: string; _role: string }
        Returns: string
      }
      ensure_direct_room: {
        Args: { _company: string; _lead: string }
        Returns: string
      }
      estimate_completeness: { Args: { d: Json }; Returns: string[] }
      fail_billing_event: {
        Args: { p_error: string; p_event_id: string }
        Returns: undefined
      }
      find_billing_user_id: { Args: { p_email: string }; Returns: string }
      flag_commission: {
        Args: { _id: string; _notes: string; _reason: string }
        Returns: undefined
      }
      grant_internal_demo_partner: {
        Args: { _company: string; _reason: string; _user: string }
        Returns: string
      }
      grant_owner_internal_measurement: {
        Args: { _company: string; _reason: string }
        Returns: string
      }
      harborshield_chat_ingest: {
        Args: {
          _binding: string
          _cursor_at: string
          _cursor_id: string
          _messages: Json
        }
        Returns: number
      }
      harborshield_outreach_eligibility: {
        Args: { _binding: string; _channel: string }
        Returns: Json
      }
      has_app_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      has_company_role: {
        Args: { _company: string; _roles: string[] }
        Returns: boolean
      }
      has_company_role_for: {
        Args: { _company: string; _roles: string[]; _user: string }
        Returns: boolean
      }
      has_internal_tool_access: {
        Args: { _company: string; _tool: string }
        Returns: boolean
      }
      has_perm: {
        Args: { _action: string; _area: string; _company: string }
        Returns: boolean
      }
      import_crm_bundle: { Args: { _company: string }; Returns: undefined }
      import_screenshot_lead: {
        Args: {
          _company: string
          _payload: Json
          _request: string
          _resolution: Json
        }
        Returns: Json
      }
      in_room: { Args: { _room: string }; Returns: boolean }
      invite_to_room: {
        Args: { _email: string; _name: string; _role: string; _room: string }
        Returns: string
      }
      is_homeowner: {
        Args: { _company: string; _lead: string }
        Returns: boolean
      }
      is_internal_sales_company: {
        Args: { _company: string }
        Returns: boolean
      }
      is_member: { Args: { _company: string }; Returns: boolean }
      is_sales_meeting_recipient: {
        Args: { _meeting: string }
        Returns: boolean
      }
      is_sandbox_company: { Args: { _company: string }; Returns: boolean }
      is_sandbox_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_company_vendors: {
        Args: { _company: string }
        Returns: {
          active: boolean
          categories: string[]
          company_id: string
          created_at: string
          created_by: string
          credentials_verified: boolean
          crew_size: number
          email: string
          id: string
          insurance_info: string
          leader: string
          license_info: string
          marketplace: Json
          name: string
          notes: string
          phone: string
          preferred: boolean
          service_area: string
          source: string
          source_id: string
          trade: string
          website: string
        }[]
      }
      list_platform_access_invites: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepted_at: string
          created_at: string
          display_name: string
          email: string
          expires_at: string
          id: string
          revoked_at: string
          role: string
          user_id: string
          verified: boolean
        }[]
      }
      list_platform_admins: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          granted_at: string
          granted_by_email: string
          is_owner: boolean
          role: string
          user_id: string
        }[]
      }
      manage_platform_access: {
        Args: { _email: string; _role: string }
        Returns: undefined
      }
      my_permissions: { Args: { _company: string }; Returns: Json }
      my_role: { Args: { _company: string }; Returns: string }
      my_scope: {
        Args: { _action: string; _area: string; _company: string }
        Returns: string
      }
      my_team_users: { Args: { _company: string }; Returns: string[] }
      open_internal_sales_crm: { Args: { _create?: boolean }; Returns: string }
      open_platform_crm: { Args: Record<PropertyKey, never>; Returns: string }
      prepare_harborshield_binding: {
        Args: { _link: string; _property: string }
        Returns: string
      }
      prepare_storm_response: { Args: { _storm: string }; Returns: Json }
      preview_account_consolidation: {
        Args: { _request: string }
        Returns: Json
      }
      publish_sales_meeting: {
        Args: { _meeting: string }
        Returns: {
          agenda: string
          audience_type: string
          company_id: string
          created_at: string
          ends_at: string
          host_user_id: string
          id: string
          join_url: string
          member_ids: string[]
          provider: string
          provider_meeting_id: string | null
          starts_at: string
          status: string
          team_id: string | null
          timezone: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "sales_meetings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      qbo_create_oauth_state: { Args: { _company: string }; Returns: string }
      qbo_decrypt_token: {
        Args: { _enc: string; _key: string }
        Returns: string
      }
      qbo_encrypt_token: {
        Args: { _key: string; _token: string }
        Returns: string
      }
      queue_harborshield_event: {
        Args: { _binding: string; _key: string; _payload: Json; _type: string }
        Returns: string
      }
      qxo_demo_sales_permissions: {
        Args: { _company: string }
        Returns: undefined
      }
      qxo_email_domain: { Args: { _email: string }; Returns: string }
      reconcile_platform_access: { Args: { _target: string }; Returns: number }
      record_qxo_enrollment_event: {
        Args: { _action: string; _detail?: Json; _email: string }
        Returns: undefined
      }
      record_storm_automation_decision: {
        Args: {
          _action: string
          _binding: string
          _channel: string
          _storm: string
        }
        Returns: Json
      }
      redeem_partner_code: { Args: { _code: string }; Returns: string }
      redeem_sandbox_handoff: {
        Args: {
          _code_id: string
          _email: string
          _exp: string
          _jti: string
          _partner: string
          _user: string
        }
        Returns: string
      }
      register_billing_sandbox_owner: {
        Args: { p_event_id: string; p_rep_name: string; p_user_id: string }
        Returns: undefined
      }
      register_monitored_property: {
        Args: { _company: string; _lead: string }
        Returns: string
      }
      renquest_apply_access: {
        Args: {
          _action: string
          _actor: Json
          _email: string
          _idem: string
          _key_id: string
          _request_id: string
          _role: string
          _tenant: string
        }
        Returns: Json
      }
      replace_sales_meeting_recipients: {
        Args: { _meeting: string }
        Returns: undefined
      }
      reply_support_ticket: {
        Args: {
          _body: string
          _internal?: boolean
          _status?: string
          _ticket: string
        }
        Returns: string
      }
      request_crm_access: {
        Args: { _company_name: string; _note?: string }
        Returns: string
      }
      resend_company_invite: {
        Args: { _code: string; _new_code: string }
        Returns: {
          code: string
          company_id: string
          created_at: string
          created_by: string
          delivery_note: string
          delivery_status: string
          email: string | null
          expires_at: string
          last_sent_at: string | null
          revoked_at: string | null
          role: string
          used_at: string | null
          used_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "company_invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reserve_marketing_ai: {
        Args: { _company: string; _kind: string; _request: string }
        Returns: string
      }
      reset_sandbox_company: { Args: { _company: string }; Returns: undefined }
      review_production_handoff: {
        Args: {
          _date: string
          _handoff: string
          _note: string
          _reconfirmed: boolean
          _timezone: string
          _window: string
        }
        Returns: {
          address: string
          company_id: string
          created_at: string
          customer: string
          customer_agreed: boolean
          customer_reconfirmed: boolean
          id: string
          install_date: string
          job_context: NonNullable<Json>
          job_rec_id: string
          lead_rec_id: string | null
          notes: string
          request_id: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          salesperson_id: string
          salesperson_name: string
          start_window: string
          status: string
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "production_handoffs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revoke_account_consolidation: {
        Args: { _reason: string; _request: string }
        Returns: undefined
      }
      revoke_company_invite: { Args: { _code: string }; Returns: undefined }
      revoke_internal_tool_grant: {
        Args: { _grant: string; _reason: string }
        Returns: undefined
      }
      revoke_owner_internal_measurement: {
        Args: { _grant: string; _reason: string }
        Returns: undefined
      }
      revoke_platform_invite: { Args: { _id: string }; Returns: undefined }
      room_admin: { Args: { _room: string }; Returns: boolean }
      room_inbox: {
        Args: { _company: string }
        Returns: {
          last_at: string
          last_attachment: string
          last_body: string
          room_id: string
          unread_count: number
        }[]
      }
      room_lead_allowed: {
        Args: { _action: string; _company: string; _lead: string }
        Returns: boolean
      }
      room_staff: { Args: { _room: string }; Returns: boolean }
      rotate_partner_code: { Args: { _partner: string }; Returns: string }
      row_allowed: {
        Args: {
          _action: string
          _area: string
          _assignees: string[]
          _company: string
          _owner: string
        }
        Returns: boolean
      }
      sales_meeting_host_scope: { Args: { _company: string }; Returns: string }
      sales_meeting_host_scope_for: {
        Args: { _company: string; _user: string }
        Returns: string
      }
      save_concept_plan_revision: {
        Args: {
          _base_revision: number
          _data: Json
          _plan: string
          _summary: Json
        }
        Returns: {
          company_id: string
          created_at: string
          created_by: string
          data: NonNullable<Json>
          id: string
          plan_id: string
          revision: number
        }
        SetofOptions: {
          from: "*"
          to: "concept_plan_revisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_daily_plan: {
        Args: { _company: string; _payload: Json; _plan_id: string }
        Returns: {
          audience_type: string
          checklist: NonNullable<Json>
          company_id: string
          created_at: string
          created_by: string
          end_time: string
          goals: NonNullable<Json>
          id: string
          instructions: string
          materials: NonNullable<Json>
          meeting_location: string
          plan_date: string
          series_id: string | null
          start_time: string
          status: string
          target_area: string
          target_lat: number | null
          target_lng: number | null
          team_id: string | null
          territory: NonNullable<Json>
          timezone: string
          title: string
          updated_at: string
          updated_by: string
          week_start: string | null
        }
        SetofOptions: {
          from: "*"
          to: "daily_plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_daily_plan_series: {
        Args: {
          _company: string
          _dates: string[]
          _payload: Json
          _series: string
        }
        Returns: {
          audience_type: string
          checklist: NonNullable<Json>
          company_id: string
          created_at: string
          created_by: string
          end_time: string
          goals: NonNullable<Json>
          id: string
          instructions: string
          materials: NonNullable<Json>
          meeting_location: string
          plan_date: string
          series_id: string | null
          start_time: string
          status: string
          target_area: string
          target_lat: number | null
          target_lng: number | null
          team_id: string | null
          territory: NonNullable<Json>
          timezone: string
          title: string
          updated_at: string
          updated_by: string
          week_start: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "daily_plans"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      save_my_profile_settings: {
        Args: {
          _address_unit: string
          _city: string
          _contact_email: string
          _display_name: string
          _phone: string
          _postal_code: string
          _state: string
          _street_address: string
        }
        Returns: undefined
      }
      save_storm_response_workflow: {
        Args: {
          _brand: string
          _channels: string[]
          _company: string
          _purpose: string
          _template: string
          _tier: string
        }
        Returns: undefined
      }
      save_warranty_assessment: {
        Args: {
          _cart: Json
          _classifications: Json
          _company: string
          _conditions: Json
          _findings: Json
          _job: string
          _manufacturer: string
          _order: string
          _outcome: string
          _product: string
          _request: string
          _source_url: string
          _source_verified: string
          _source_version: string
          _tier: string
        }
        Returns: {
          cart_snapshot: NonNullable<Json>
          classifications: NonNullable<Json>
          company_id: string
          conditions: NonNullable<Json>
          created_at: string
          created_by: string
          findings: NonNullable<Json>
          id: string
          job_rec_id: string
          manufacturer: string
          order_id: string | null
          outcome: string
          registration_confirmed_at: string | null
          registration_confirmed_by: string | null
          registration_reference: string | null
          registration_status: string
          request_id: string
          shingle_product: string
          source_url: string
          source_verified_at: string
          source_version: string
          warranty_tier: string
        }
        SetofOptions: {
          from: "*"
          to: "warranty_assessments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_company_proposal_reply_to: {
        Args: { _company: string; _email: string }
        Returns: Json
      }
      set_global_platform_control: {
        Args: { _control: string; _enabled: boolean; _reason: string }
        Returns: undefined
      }
      set_partner_code_status: {
        Args: { _max: number; _partner: string; _status: string }
        Returns: undefined
      }
      set_personal_route_next: {
        Args: { _company: string; _stop: string }
        Returns: {
          address: string
          company_id: string
          created_at: string
          customer_name: string
          fixed_time: string | null
          id: string
          is_next: boolean
          lat: number
          lead_rec_id: string
          lng: number
          position: number
          route_date: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "daily_route_stops"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_platform_control: {
        Args: {
          _company: string
          _control: string
          _enabled: boolean
          _reason: string
        }
        Returns: undefined
      }
      set_property_monitoring_consent: {
        Args: {
          _call: boolean
          _email: boolean
          _monitoring: boolean
          _property: string
          _sms: boolean
        }
        Returns: undefined
      }
      set_qxo_enrollment_domain: {
        Args: { _active: boolean; _domain: string }
        Returns: undefined
      }
      shares_company: { Args: { _other: string }; Returns: boolean }
      start_account_consolidation: {
        Args: { _alternate_email: string; _token: string }
        Returns: string
      }
      submit_production_handoff: {
        Args: {
          _company: string
          _context: Json
          _date: string
          _job: string
          _lead: string
          _notes: string
          _request: string
          _timezone: string
          _window: string
        }
        Returns: {
          address: string
          company_id: string
          created_at: string
          customer: string
          customer_agreed: boolean
          customer_reconfirmed: boolean
          id: string
          install_date: string
          job_context: NonNullable<Json>
          job_rec_id: string
          lead_rec_id: string | null
          notes: string
          request_id: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          salesperson_id: string
          salesperson_name: string
          start_window: string
          status: string
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "production_handoffs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      supplier_decrypt_token: {
        Args: { _enc: string; _key: string }
        Returns: string
      }
      supplier_encrypt_token: {
        Args: { _key: string; _token: string }
        Returns: string
      }
      sync_property_storm_events: {
        Args: { _property: string }
        Returns: number
      }
      tax_decrypt_tin: { Args: { _enc: string; _key: string }; Returns: string }
      tax_encrypt_tin: { Args: { _key: string; _tin: string }; Returns: string }
      unclaimed_count: { Args: Record<PropertyKey, never>; Returns: Json }
      verify_account_consolidation: {
        Args: { _request: string; _token: string }
        Returns: Json
      }
      wishbox_board: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          status: string
          summary: string
          title: string
          voted: boolean
          votes: number
        }[]
      }
      wishbox_companies: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      wishbox_review: {
        Args: {
          _board: boolean
          _duplicate_of: string
          _message: string
          _notes: string
          _priority: number
          _public_summary: string
          _public_title: string
          _status: string
          _wish: string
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
    Enums: {},
  },
} as const
