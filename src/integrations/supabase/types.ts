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
      buddy_conversation: {
        Row: {
          company_id: string | null
          data: Json
          id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          data: Json
          id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          data?: Json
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
          data: Json
          id: number
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          data: Json
          id?: never
        }
        Update: {
          company_id?: string | null
          created_at?: string
          data?: Json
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
          data: Json
          id: string
          rep_name: string
          rep_user_id: string | null
          updated_at: string
        }
        Insert: {
          company_id: string
          data: Json
          id?: string
          rep_name?: string
          rep_user_id?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          data?: Json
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
          created_at: string
          created_by: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      company_invites: {
        Row: {
          code: string
          company_id: string
          created_at: string
          created_by: string
          expires_at: string
          role: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          code?: string
          company_id: string
          created_at?: string
          created_by: string
          expires_at?: string
          role: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          created_by?: string
          expires_at?: string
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
      company_members: {
        Row: {
          company_id: string
          created_at: string
          role: string
          user_id: string
        }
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
      company_records: {
        Row: {
          company_id: string
          data: Json
          kind: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          company_id: string
          data: Json
          kind: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          data?: Json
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
      crm_records: {
        Row: {
          assignees: string[]
          company_id: string
          created_at: string
          data: Json
          kind: string
          owner_id: string | null
          rec_id: string
          updated_at: string
        }
        Insert: {
          assignees?: string[]
          company_id: string
          created_at?: string
          data: Json
          kind: string
          owner_id?: string | null
          rec_id: string
          updated_at?: string
        }
        Update: {
          assignees?: string[]
          company_id?: string
          created_at?: string
          data?: Json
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
          data: Json
          id: string
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          data: Json
          id: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          data?: Json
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
      field_uploads: {
        Row: {
          address: string
          company_id: string
          created_at: string
          estimate_total: number | null
          external_id: string | null
          id: string
          lead_rec_id: string | null
          measurements: Json
          notes: string
          photos: string[]
          report_url: string | null
          source: string
        }
        Insert: {
          address: string
          company_id: string
          created_at?: string
          estimate_total?: number | null
          external_id?: string | null
          id?: string
          lead_rec_id?: string | null
          measurements?: Json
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
          measurements?: Json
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
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string
          id: string
        }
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
      proposals: {
        Row: {
          address: string
          body: string
          company_id: string | null
          created_at: string
          created_by: string | null
          customer: string
          id: number
          photos: Json
          summary: string
        }
        Insert: {
          address: string
          body?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          customer?: string
          id?: never
          photos?: Json
          summary?: string
        }
        Update: {
          address?: string
          body?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          customer?: string
          id?: never
          photos?: Json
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
        ]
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
      team_members: {
        Row: {
          company_id: string
          team_id: string
          user_id: string
        }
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invite: { Args: { _code: string }; Returns: string }
      can_record: {
        Args: { _company: string; _kind: string; _write: boolean }
        Returns: boolean
      }
      claim_unclaimed: { Args: { _company: string }; Returns: Json }
      create_company: { Args: { _name: string }; Returns: string }
      default_scope: {
        Args: { _action: string; _area: string; _role: string }
        Returns: string
      }
      flag_commission: {
        Args: { _id: string; _notes: string; _reason: string }
        Returns: undefined
      }
      has_company_role: {
        Args: { _company: string; _roles: string[] }
        Returns: boolean
      }
      has_perm: {
        Args: { _action: string; _area: string; _company: string }
        Returns: boolean
      }
      import_crm_bundle: { Args: { _company: string }; Returns: undefined }
      is_member: { Args: { _company: string }; Returns: boolean }
      my_permissions: { Args: { _company: string }; Returns: Json }
      my_role: { Args: { _company: string }; Returns: string }
      my_scope: {
        Args: { _action: string; _area: string; _company: string }
        Returns: string
      }
      my_team_users: { Args: { _company: string }; Returns: string[] }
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
      shares_company: { Args: { _other: string }; Returns: boolean }
      unclaimed_count: { Args: never; Returns: Json }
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
