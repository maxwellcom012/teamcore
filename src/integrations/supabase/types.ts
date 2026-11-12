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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_events: {
        Row: {
          browser: string | null
          created_at: string
          device_type: string | null
          duration_ms: number | null
          entity_id: string | null
          entity_type: string | null
          event_type: string
          feature: string | null
          id: string
          match_id: string | null
          metadata: Json
          occurred_at: string
          operating_system: string | null
          page_name: string | null
          player_id: string | null
          route: string | null
          session_id: string | null
          user_id: string
          user_role: string | null
        }
        Insert: {
          browser?: string | null
          created_at?: string
          device_type?: string | null
          duration_ms?: number | null
          entity_id?: string | null
          entity_type?: string | null
          event_type: string
          feature?: string | null
          id?: string
          match_id?: string | null
          metadata?: Json
          occurred_at?: string
          operating_system?: string | null
          page_name?: string | null
          player_id?: string | null
          route?: string | null
          session_id?: string | null
          user_id: string
          user_role?: string | null
        }
        Update: {
          browser?: string | null
          created_at?: string
          device_type?: string | null
          duration_ms?: number | null
          entity_id?: string | null
          entity_type?: string | null
          event_type?: string
          feature?: string | null
          id?: string
          match_id?: string | null
          metadata?: Json
          occurred_at?: string
          operating_system?: string | null
          page_name?: string | null
          player_id?: string | null
          route?: string | null
          session_id?: string | null
          user_id?: string
          user_role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "activity_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_sessions: {
        Row: {
          active_seconds: number
          browser: string | null
          created_at: string
          device_type: string | null
          end_reason: string | null
          ended_at: string | null
          id: string
          last_activity_at: string
          operating_system: string | null
          started_at: string
          user_id: string
          user_role: string | null
        }
        Insert: {
          active_seconds?: number
          browser?: string | null
          created_at?: string
          device_type?: string | null
          end_reason?: string | null
          ended_at?: string | null
          id: string
          last_activity_at?: string
          operating_system?: string | null
          started_at?: string
          user_id: string
          user_role?: string | null
        }
        Update: {
          active_seconds?: number
          browser?: string | null
          created_at?: string
          device_type?: string | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          last_activity_at?: string
          operating_system?: string | null
          started_at?: string
          user_id?: string
          user_role?: string | null
        }
        Relationships: []
      }
      ai_alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          category: Database["public"]["Enums"]["ai_alert_category"]
          created_at: string
          evidence: Json
          id: string
          player_id: string | null
          push_sent_at: string | null
          recommendation: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: Database["public"]["Enums"]["ai_alert_severity"]
          snoozed_until: string | null
          status: Database["public"]["Enums"]["ai_alert_status"]
          summary: string
          title: string
          updated_at: string
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          category: Database["public"]["Enums"]["ai_alert_category"]
          created_at?: string
          evidence?: Json
          id?: string
          player_id?: string | null
          push_sent_at?: string | null
          recommendation?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity: Database["public"]["Enums"]["ai_alert_severity"]
          snoozed_until?: string | null
          status?: Database["public"]["Enums"]["ai_alert_status"]
          summary: string
          title: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          category?: Database["public"]["Enums"]["ai_alert_category"]
          created_at?: string
          evidence?: Json
          id?: string
          player_id?: string | null
          push_sent_at?: string | null
          recommendation?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: Database["public"]["Enums"]["ai_alert_severity"]
          snoozed_until?: string | null
          status?: Database["public"]["Enums"]["ai_alert_status"]
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_alerts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_assistant_settings: {
        Row: {
          absence_count_14d: number
          categories_enabled: Json
          corrective_lag_day: number
          corrective_lag_pct: number
          created_at: string
          dedupe_window_days: number
          id: boolean
          late_count_14d: number
          push_min_severity: Database["public"]["Enums"]["ai_alert_severity"]
          srpe_monotony_threshold: number
          srpe_spike_ratio: number
          stale_alert_days: number
          updated_at: string
          wellness_absolute_floor: number
          wellness_drop_points: number
        }
        Insert: {
          absence_count_14d?: number
          categories_enabled?: Json
          corrective_lag_day?: number
          corrective_lag_pct?: number
          created_at?: string
          dedupe_window_days?: number
          id?: boolean
          late_count_14d?: number
          push_min_severity?: Database["public"]["Enums"]["ai_alert_severity"]
          srpe_monotony_threshold?: number
          srpe_spike_ratio?: number
          stale_alert_days?: number
          updated_at?: string
          wellness_absolute_floor?: number
          wellness_drop_points?: number
        }
        Update: {
          absence_count_14d?: number
          categories_enabled?: Json
          corrective_lag_day?: number
          corrective_lag_pct?: number
          created_at?: string
          dedupe_window_days?: number
          id?: boolean
          late_count_14d?: number
          push_min_severity?: Database["public"]["Enums"]["ai_alert_severity"]
          srpe_monotony_threshold?: number
          srpe_spike_ratio?: number
          stale_alert_days?: number
          updated_at?: string
          wellness_absolute_floor?: number
          wellness_drop_points?: number
        }
        Relationships: []
      }
      announcements: {
        Row: {
          audience: Database["public"]["Enums"]["announcement_audience"]
          audience_roles: string[]
          body: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          expires_at: string | null
          id: string
          is_pinned: boolean
          notification_sent_at: string | null
          published_at: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          audience?: Database["public"]["Enums"]["announcement_audience"]
          audience_roles?: string[]
          body: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          expires_at?: string | null
          id?: string
          is_pinned?: boolean
          notification_sent_at?: string | null
          published_at?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audience?: Database["public"]["Enums"]["announcement_audience"]
          audience_roles?: string[]
          body?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          expires_at?: string | null
          id?: string
          is_pinned?: boolean
          notification_sent_at?: string | null
          published_at?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      attendance_records: {
        Row: {
          created_at: string
          id: string
          injury_id: string | null
          injury_notes: string | null
          marked_at: string
          marked_by: string | null
          notes: string | null
          player_id: string
          session_id: string
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          injury_id?: string | null
          injury_notes?: string | null
          marked_at?: string
          marked_by?: string | null
          notes?: string | null
          player_id: string
          session_id: string
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          injury_id?: string | null
          injury_notes?: string | null
          marked_at?: string
          marked_by?: string | null
          notes?: string | null
          player_id?: string
          session_id?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_injury_id_fkey"
            columns: ["injury_id"]
            isOneToOne: false
            referencedRelation: "injuries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "attendance_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_sessions: {
        Row: {
          accumulated_seconds: number
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          duration_minutes: number | null
          ended_at: string | null
          id: string
          last_resumed_at: string | null
          live_state: string
          notes: string | null
          season_id: string
          session_date: string
          session_type: Database["public"]["Enums"]["attendance_session_type"]
          srpe_reopened_until: string | null
          started_at: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          accumulated_seconds?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          id?: string
          last_resumed_at?: string | null
          live_state?: string
          notes?: string | null
          season_id: string
          session_date: string
          session_type: Database["public"]["Enums"]["attendance_session_type"]
          srpe_reopened_until?: string | null
          started_at?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          accumulated_seconds?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          id?: string
          last_resumed_at?: string | null
          live_state?: string
          notes?: string | null
          season_id?: string
          session_date?: string
          session_type?: Database["public"]["Enums"]["attendance_session_type"]
          srpe_reopened_until?: string | null
          started_at?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_sessions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_email: string | null
          actor_id: string | null
          after_data: Json | null
          before_data: Json | null
          client_id: string | null
          created_at: string
          device_id: string | null
          diff: Json | null
          entity_id: string | null
          entity_type: string
          id: string
          ip_address: unknown
          metadata: Json
          request_id: string | null
          user_agent: string | null
        }
        Insert: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_email?: string | null
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          client_id?: string | null
          created_at?: string
          device_id?: string | null
          diff?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
          ip_address?: unknown
          metadata?: Json
          request_id?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["audit_action"]
          actor_email?: string | null
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          client_id?: string | null
          created_at?: string
          device_id?: string | null
          diff?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          ip_address?: unknown
          metadata?: Json
          request_id?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      auth_settings: {
        Row: {
          allow_password_reset: boolean
          allow_signup: boolean
          id: boolean
          maintenance_mode: boolean
          min_password_length: number
          require_admin_approval: boolean
          sign_in_message: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allow_password_reset?: boolean
          allow_signup?: boolean
          id?: boolean
          maintenance_mode?: boolean
          min_password_length?: number
          require_admin_approval?: boolean
          sign_in_message?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allow_password_reset?: boolean
          allow_signup?: boolean
          id?: boolean
          maintenance_mode?: boolean
          min_password_length?: number
          require_admin_approval?: boolean
          sign_in_message?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      clip_exports: {
        Row: {
          clip_count: number
          created_at: string
          created_by: string
          device_id: string | null
          failed_count: number
          id: string
          items: Json | null
          name: string
          ok_count: number
          playlist_id: string | null
          ready_count: number
          size_bytes: number | null
          status: string
          updated_at: string
        }
        Insert: {
          clip_count?: number
          created_at?: string
          created_by: string
          device_id?: string | null
          failed_count?: number
          id?: string
          items?: Json | null
          name: string
          ok_count?: number
          playlist_id?: string | null
          ready_count?: number
          size_bytes?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          clip_count?: number
          created_at?: string
          created_by?: string
          device_id?: string | null
          failed_count?: number
          id?: string
          items?: Json | null
          name?: string
          ok_count?: number
          playlist_id?: string | null
          ready_count?: number
          size_bytes?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_exports_playlist_id_fkey"
            columns: ["playlist_id"]
            isOneToOne: false
            referencedRelation: "clip_playlists"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_playlist_items: {
        Row: {
          created_at: string
          event_id: string | null
          id: string
          in_offset_ms: number | null
          kind: string
          label: string | null
          match_id: string | null
          order_index: number
          out_offset_ms: number | null
          playlist_id: string
          sequence_id: string | null
        }
        Insert: {
          created_at?: string
          event_id?: string | null
          id?: string
          in_offset_ms?: number | null
          kind?: string
          label?: string | null
          match_id?: string | null
          order_index?: number
          out_offset_ms?: number | null
          playlist_id: string
          sequence_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string | null
          id?: string
          in_offset_ms?: number | null
          kind?: string
          label?: string | null
          match_id?: string | null
          order_index?: number
          out_offset_ms?: number | null
          playlist_id?: string
          sequence_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clip_playlist_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "match_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_playlist_items_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_playlist_items_playlist_id_fkey"
            columns: ["playlist_id"]
            isOneToOne: false
            referencedRelation: "clip_playlists"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_playlist_recipients: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          note: string | null
          player_id: string
          playlist_id: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          note?: string | null
          player_id: string
          playlist_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          note?: string | null
          player_id?: string
          playlist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_playlist_recipients_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_playlist_recipients_playlist_id_fkey"
            columns: ["playlist_id"]
            isOneToOne: false
            referencedRelation: "clip_playlists"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_playlists: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          id: string
          is_shared: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          is_shared?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_shared?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      communication_dispatches: {
        Row: {
          audience: Json
          created_at: string
          id: string
          payload_fingerprint: string | null
          priority: string
          push_devices: number
          push_failed: number
          push_requested: boolean
          push_sent: number
          push_state: string
          request_key: string
          sender_name: string
          sender_user_id: string
          title: string
        }
        Insert: {
          audience?: Json
          created_at?: string
          id?: string
          payload_fingerprint?: string | null
          priority?: string
          push_devices?: number
          push_failed?: number
          push_requested?: boolean
          push_sent?: number
          push_state?: string
          request_key: string
          sender_name: string
          sender_user_id: string
          title: string
        }
        Update: {
          audience?: Json
          created_at?: string
          id?: string
          payload_fingerprint?: string | null
          priority?: string
          push_devices?: number
          push_failed?: number
          push_requested?: boolean
          push_sent?: number
          push_state?: string
          request_key?: string
          sender_name?: string
          sender_user_id?: string
          title?: string
        }
        Relationships: []
      }
      competitions: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          default_duration_minutes: number
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          id: string
          name: string
          season_id: string
          slug: string
          type: Database["public"]["Enums"]["match_competition_type"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          default_duration_minutes?: number
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          id?: string
          name: string
          season_id: string
          slug: string
          type?: Database["public"]["Enums"]["match_competition_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          default_duration_minutes?: number
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          id?: string
          name?: string
          season_id?: string
          slug?: string
          type?: Database["public"]["Enums"]["match_competition_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "competitions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      corrective_assignment_progress: {
        Row: {
          assignment_id: string
          completed_at: string | null
          created_at: string
          id: string
          notes: string | null
          program_exercise_id: string
          status: Database["public"]["Enums"]["corrective_progress_status"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          assignment_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          program_exercise_id: string
          status?: Database["public"]["Enums"]["corrective_progress_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assignment_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          program_exercise_id?: string
          status?: Database["public"]["Enums"]["corrective_progress_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "corrective_assignment_progress_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "corrective_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corrective_assignment_progress_program_exercise_id_fkey"
            columns: ["program_exercise_id"]
            isOneToOne: false
            referencedRelation: "corrective_program_exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      corrective_assignments: {
        Row: {
          assigned_by: string | null
          completion_pct: number
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          end_date: string | null
          id: string
          injury_id: string | null
          notes: string | null
          player_id: string
          program_id: string
          season_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["corrective_assignment_status"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          assigned_by?: string | null
          completion_pct?: number
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          end_date?: string | null
          id?: string
          injury_id?: string | null
          notes?: string | null
          player_id: string
          program_id: string
          season_id?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["corrective_assignment_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assigned_by?: string | null
          completion_pct?: number
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          end_date?: string | null
          id?: string
          injury_id?: string | null
          notes?: string | null
          player_id?: string
          program_id?: string
          season_id?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["corrective_assignment_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "corrective_assignments_injury_id_fkey"
            columns: ["injury_id"]
            isOneToOne: false
            referencedRelation: "injuries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corrective_assignments_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corrective_assignments_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "corrective_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corrective_assignments_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      corrective_exercises: {
        Row: {
          body_area: string | null
          category: string | null
          created_at: string
          created_by: string | null
          default_duration_seconds: number | null
          default_reps: number | null
          default_sets: number | null
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          id: string
          is_active: boolean
          media: Json
          name: string
          tags: string[]
          updated_at: string
          updated_by: string | null
          video_url: string | null
        }
        Insert: {
          body_area?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          default_duration_seconds?: number | null
          default_reps?: number | null
          default_sets?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          media?: Json
          name: string
          tags?: string[]
          updated_at?: string
          updated_by?: string | null
          video_url?: string | null
        }
        Update: {
          body_area?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          default_duration_seconds?: number | null
          default_reps?: number | null
          default_sets?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          media?: Json
          name?: string
          tags?: string[]
          updated_at?: string
          updated_by?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      corrective_program_exercises: {
        Row: {
          created_at: string
          day: number
          duration_seconds: number | null
          exercise_id: string
          id: string
          notes: string | null
          program_id: string
          reps: number | null
          sets: number | null
          sort_order: number
          updated_at: string
          week: number
        }
        Insert: {
          created_at?: string
          day?: number
          duration_seconds?: number | null
          exercise_id: string
          id?: string
          notes?: string | null
          program_id: string
          reps?: number | null
          sets?: number | null
          sort_order?: number
          updated_at?: string
          week?: number
        }
        Update: {
          created_at?: string
          day?: number
          duration_seconds?: number | null
          exercise_id?: string
          id?: string
          notes?: string | null
          program_id?: string
          reps?: number | null
          sets?: number | null
          sort_order?: number
          updated_at?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "corrective_program_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "corrective_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corrective_program_exercises_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "corrective_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      corrective_programs: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          id: string
          is_active: boolean
          is_template: boolean
          level: Database["public"]["Enums"]["corrective_program_level"]
          name: string
          tags: string[]
          total_weeks: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_template?: boolean
          level?: Database["public"]["Enums"]["corrective_program_level"]
          name: string
          tags?: string[]
          total_weeks?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_template?: boolean
          level?: Database["public"]["Enums"]["corrective_program_level"]
          name?: string
          tags?: string[]
          total_weeks?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      injuries: {
        Row: {
          actual_return_date: string | null
          body_area: string | null
          body_side: Database["public"]["Enums"]["body_side"]
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          expected_return_date: string | null
          id: string
          injured_on: string
          injury_type: string
          mechanism: string | null
          notes: string | null
          player_id: string
          reported_by: string | null
          season_id: string | null
          severity: Database["public"]["Enums"]["injury_severity"]
          status: Database["public"]["Enums"]["injury_status"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          actual_return_date?: string | null
          body_area?: string | null
          body_side?: Database["public"]["Enums"]["body_side"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          expected_return_date?: string | null
          id?: string
          injured_on?: string
          injury_type: string
          mechanism?: string | null
          notes?: string | null
          player_id: string
          reported_by?: string | null
          season_id?: string | null
          severity?: Database["public"]["Enums"]["injury_severity"]
          status?: Database["public"]["Enums"]["injury_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          actual_return_date?: string | null
          body_area?: string | null
          body_side?: Database["public"]["Enums"]["body_side"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          expected_return_date?: string | null
          id?: string
          injured_on?: string
          injury_type?: string
          mechanism?: string | null
          notes?: string | null
          player_id?: string
          reported_by?: string | null
          season_id?: string | null
          severity?: Database["public"]["Enums"]["injury_severity"]
          status?: Database["public"]["Enums"]["injury_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "injuries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "injuries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      live_analysis_events: {
        Row: {
          channel: Database["public"]["Enums"]["live_channel"] | null
          client_event_id: string
          clock_ms: number
          created_at: string
          deleted_at: string | null
          event_type: Database["public"]["Enums"]["live_event_type"]
          id: string
          linked_event_id: string | null
          minute: number
          note: string | null
          occurred_at: string
          opponent_player_name: string | null
          outcome: Database["public"]["Enums"]["live_outcome"] | null
          period: Database["public"]["Enums"]["live_period"]
          phase: Database["public"]["Enums"]["live_phase"]
          player_id: string | null
          second: number
          session_id: string
          tagged_by: string | null
          updated_at: string
          x: number
          y: number
        }
        Insert: {
          channel?: Database["public"]["Enums"]["live_channel"] | null
          client_event_id: string
          clock_ms?: number
          created_at?: string
          deleted_at?: string | null
          event_type: Database["public"]["Enums"]["live_event_type"]
          id?: string
          linked_event_id?: string | null
          minute?: number
          note?: string | null
          occurred_at?: string
          opponent_player_name?: string | null
          outcome?: Database["public"]["Enums"]["live_outcome"] | null
          period: Database["public"]["Enums"]["live_period"]
          phase: Database["public"]["Enums"]["live_phase"]
          player_id?: string | null
          second?: number
          session_id: string
          tagged_by?: string | null
          updated_at?: string
          x: number
          y: number
        }
        Update: {
          channel?: Database["public"]["Enums"]["live_channel"] | null
          client_event_id?: string
          clock_ms?: number
          created_at?: string
          deleted_at?: string | null
          event_type?: Database["public"]["Enums"]["live_event_type"]
          id?: string
          linked_event_id?: string | null
          minute?: number
          note?: string | null
          occurred_at?: string
          opponent_player_name?: string | null
          outcome?: Database["public"]["Enums"]["live_outcome"] | null
          period?: Database["public"]["Enums"]["live_period"]
          phase?: Database["public"]["Enums"]["live_phase"]
          player_id?: string | null
          second?: number
          session_id?: string
          tagged_by?: string | null
          updated_at?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "live_analysis_events_linked_event_id_fkey"
            columns: ["linked_event_id"]
            isOneToOne: false
            referencedRelation: "live_analysis_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_analysis_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_analysis_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_analysis_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_analysis_half_timings: {
        Row: {
          action: Database["public"]["Enums"]["live_timing_action"]
          clock_ms: number
          created_at: string
          created_by: string | null
          id: string
          occurred_at: string
          period: Database["public"]["Enums"]["live_period"]
          session_id: string
          updated_at: string
        }
        Insert: {
          action: Database["public"]["Enums"]["live_timing_action"]
          clock_ms?: number
          created_at?: string
          created_by?: string | null
          id?: string
          occurred_at?: string
          period: Database["public"]["Enums"]["live_period"]
          session_id: string
          updated_at?: string
        }
        Update: {
          action?: Database["public"]["Enums"]["live_timing_action"]
          clock_ms?: number
          created_at?: string
          created_by?: string | null
          id?: string
          occurred_at?: string
          period?: Database["public"]["Enums"]["live_period"]
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_analysis_half_timings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_analysis_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_analysis_sequence_steps: {
        Row: {
          channel: Database["public"]["Enums"]["live_channel"] | null
          clock_ms: number
          created_at: string
          id: string
          player_id: string | null
          position_code: string | null
          receiver_player_id: string | null
          receiver_position_code: string | null
          sequence_id: string
          sequence_index: number
          updated_at: string
          x: number
          x_end: number | null
          y: number
          y_end: number | null
        }
        Insert: {
          channel?: Database["public"]["Enums"]["live_channel"] | null
          clock_ms?: number
          created_at?: string
          id?: string
          player_id?: string | null
          position_code?: string | null
          receiver_player_id?: string | null
          receiver_position_code?: string | null
          sequence_id: string
          sequence_index: number
          updated_at?: string
          x: number
          x_end?: number | null
          y: number
          y_end?: number | null
        }
        Update: {
          channel?: Database["public"]["Enums"]["live_channel"] | null
          clock_ms?: number
          created_at?: string
          id?: string
          player_id?: string | null
          position_code?: string | null
          receiver_player_id?: string | null
          receiver_position_code?: string | null
          sequence_id?: string
          sequence_index?: number
          updated_at?: string
          x?: number
          x_end?: number | null
          y?: number
          y_end?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "live_analysis_sequence_steps_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_analysis_sequence_steps_receiver_player_id_fkey"
            columns: ["receiver_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_analysis_sequence_steps_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "live_analysis_sequences"
            referencedColumns: ["id"]
          },
        ]
      }
      live_analysis_sequences: {
        Row: {
          channel: Database["public"]["Enums"]["live_channel"] | null
          client_event_id: string
          clock_ms: number
          created_at: string
          created_by: string | null
          deleted_at: string | null
          event_type: Database["public"]["Enums"]["live_event_type"]
          id: string
          minute: number
          note: string | null
          outcome: Database["public"]["Enums"]["live_outcome"] | null
          period: Database["public"]["Enums"]["live_period"]
          phase: Database["public"]["Enums"]["live_phase"]
          second: number
          session_id: string
          updated_at: string
        }
        Insert: {
          channel?: Database["public"]["Enums"]["live_channel"] | null
          client_event_id: string
          clock_ms?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          event_type?: Database["public"]["Enums"]["live_event_type"]
          id?: string
          minute?: number
          note?: string | null
          outcome?: Database["public"]["Enums"]["live_outcome"] | null
          period?: Database["public"]["Enums"]["live_period"]
          phase?: Database["public"]["Enums"]["live_phase"]
          second?: number
          session_id: string
          updated_at?: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["live_channel"] | null
          client_event_id?: string
          clock_ms?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          event_type?: Database["public"]["Enums"]["live_event_type"]
          id?: string
          minute?: number
          note?: string | null
          outcome?: Database["public"]["Enums"]["live_outcome"] | null
          period?: Database["public"]["Enums"]["live_period"]
          phase?: Database["public"]["Enums"]["live_phase"]
          second?: number
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_analysis_sequences_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_analysis_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_analysis_sessions: {
        Row: {
          competition: string | null
          context: string | null
          created_at: string
          created_by: string | null
          current_period: Database["public"]["Enums"]["live_period"]
          deleted_at: string | null
          duration_minutes: number | null
          id: string
          notes: string | null
          opponent: string
          playing_style: string | null
          session_date: string
          status: Database["public"]["Enums"]["live_session_status"]
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          competition?: string | null
          context?: string | null
          created_at?: string
          created_by?: string | null
          current_period?: Database["public"]["Enums"]["live_period"]
          deleted_at?: string | null
          duration_minutes?: number | null
          id?: string
          notes?: string | null
          opponent: string
          playing_style?: string | null
          session_date?: string
          status?: Database["public"]["Enums"]["live_session_status"]
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          competition?: string | null
          context?: string | null
          created_at?: string
          created_by?: string | null
          current_period?: Database["public"]["Enums"]["live_period"]
          deleted_at?: string | null
          duration_minutes?: number | null
          id?: string
          notes?: string | null
          opponent?: string
          playing_style?: string | null
          session_date?: string
          status?: Database["public"]["Enums"]["live_session_status"]
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      live_analysis_setup: {
        Row: {
          changes: Json
          created_at: string
          created_by: string | null
          formation: string | null
          id: string
          positions: Json
          session_id: string
          tactical_approach: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          changes?: Json
          created_at?: string
          created_by?: string | null
          formation?: string | null
          id?: string
          positions?: Json
          session_id: string
          tactical_approach?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          changes?: Json
          created_at?: string
          created_by?: string | null
          formation?: string | null
          id?: string
          positions?: Json
          session_id?: string
          tactical_approach?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "live_analysis_setup_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "live_analysis_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      match_analysis_settings: {
        Row: {
          created_at: string
          id: boolean
          preferences: Json
          updated_at: string
          updated_by: string | null
          visualization: Json
          workspace: Json
        }
        Insert: {
          created_at?: string
          id?: boolean
          preferences?: Json
          updated_at?: string
          updated_by?: string | null
          visualization?: Json
          workspace?: Json
        }
        Update: {
          created_at?: string
          id?: boolean
          preferences?: Json
          updated_at?: string
          updated_by?: string | null
          visualization?: Json
          workspace?: Json
        }
        Relationships: []
      }
      match_annotations: {
        Row: {
          created_at: string
          created_by: string
          deleted_at: string | null
          event_id: string | null
          freeze_ms: number
          id: string
          match_id: string
          note: string | null
          period: Database["public"]["Enums"]["match_period"]
          shapes: Json
          updated_at: string
          video_time_ms: number
        }
        Insert: {
          created_at?: string
          created_by: string
          deleted_at?: string | null
          event_id?: string | null
          freeze_ms?: number
          id?: string
          match_id: string
          note?: string | null
          period?: Database["public"]["Enums"]["match_period"]
          shapes?: Json
          updated_at?: string
          video_time_ms?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          event_id?: string | null
          freeze_ms?: number
          id?: string
          match_id?: string
          note?: string | null
          period?: Database["public"]["Enums"]["match_period"]
          shapes?: Json
          updated_at?: string
          video_time_ms?: number
        }
        Relationships: [
          {
            foreignKeyName: "match_annotations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "match_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_annotations_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_event_categories: {
        Row: {
          created_at: string
          id: string
          is_system: boolean
          key: string
          label: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_system?: boolean
          key: string
          label: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_system?: boolean
          key?: string
          label?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      match_event_outcome_options: {
        Row: {
          counts_as_attempt: boolean
          counts_as_blocked: boolean
          counts_as_failure: boolean
          counts_as_goal: boolean
          counts_as_on_target: boolean
          counts_as_success: boolean
          created_at: string
          description: string | null
          event_type_key: string
          id: string
          is_enabled: boolean
          is_legacy: boolean
          is_negative: boolean
          is_positive: boolean
          label: string
          sort_order: number
          updated_at: string
          updated_by: string | null
          value: string
        }
        Insert: {
          counts_as_attempt?: boolean
          counts_as_blocked?: boolean
          counts_as_failure?: boolean
          counts_as_goal?: boolean
          counts_as_on_target?: boolean
          counts_as_success?: boolean
          created_at?: string
          description?: string | null
          event_type_key: string
          id?: string
          is_enabled?: boolean
          is_legacy?: boolean
          is_negative?: boolean
          is_positive?: boolean
          label: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          counts_as_attempt?: boolean
          counts_as_blocked?: boolean
          counts_as_failure?: boolean
          counts_as_goal?: boolean
          counts_as_on_target?: boolean
          counts_as_success?: boolean
          created_at?: string
          description?: string | null
          event_type_key?: string
          id?: string
          is_enabled?: boolean
          is_legacy?: boolean
          is_negative?: boolean
          is_positive?: boolean
          label?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_event_outcome_options_event_type_key_fkey"
            columns: ["event_type_key"]
            isOneToOne: false
            referencedRelation: "match_event_types"
            referencedColumns: ["key"]
          },
        ]
      }
      match_event_revisions: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_fields: string[]
          event_id: string
          id: string
          match_id: string
          operation: string
          previous: Json | null
          revision: number
          snapshot: Json
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_fields?: string[]
          event_id: string
          id?: string
          match_id: string
          operation: string
          previous?: Json | null
          revision: number
          snapshot: Json
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_fields?: string[]
          event_id?: string
          id?: string
          match_id?: string
          operation?: string
          previous?: Json | null
          revision?: number
          snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "match_event_revisions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_event_snapshots: {
        Row: {
          built_at: string
          event_count: number
          events: Json
          match_id: string
          schema_version: number
        }
        Insert: {
          built_at?: string
          event_count: number
          events: Json
          match_id: string
          schema_version: number
        }
        Update: {
          built_at?: string
          event_count?: number
          events?: Json
          match_id?: string
          schema_version?: number
        }
        Relationships: []
      }
      match_event_types: {
        Row: {
          category_key: string
          color_class: string
          created_at: string
          hotkey: string | null
          icon_key: string | null
          id: string
          is_enabled: boolean
          is_system: boolean
          is_visible: boolean
          key: string
          label: string
          metadata_fields: Json
          needs_end: boolean
          needs_notes: boolean
          needs_player: boolean
          needs_receiver: boolean
          needs_start: boolean
          outcome_required: boolean
          sort_order: number
          supports_sequence: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category_key: string
          color_class?: string
          created_at?: string
          hotkey?: string | null
          icon_key?: string | null
          id?: string
          is_enabled?: boolean
          is_system?: boolean
          is_visible?: boolean
          key: string
          label: string
          metadata_fields?: Json
          needs_end?: boolean
          needs_notes?: boolean
          needs_player?: boolean
          needs_receiver?: boolean
          needs_start?: boolean
          outcome_required?: boolean
          sort_order?: number
          supports_sequence?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_key?: string
          color_class?: string
          created_at?: string
          hotkey?: string | null
          icon_key?: string | null
          id?: string
          is_enabled?: boolean
          is_system?: boolean
          is_visible?: boolean
          key?: string
          label?: string
          metadata_fields?: Json
          needs_end?: boolean
          needs_notes?: boolean
          needs_player?: boolean
          needs_receiver?: boolean
          needs_start?: boolean
          outcome_required?: boolean
          sort_order?: number
          supports_sequence?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_event_types_category_key_fkey"
            columns: ["category_key"]
            isOneToOne: false
            referencedRelation: "match_event_categories"
            referencedColumns: ["key"]
          },
        ]
      }
      match_events: {
        Row: {
          body_part: string | null
          client_event_id: string | null
          clock_ms: number | null
          created_at: string
          deleted_at: string | null
          event_type: string
          id: string
          match_id: string
          metadata: Json
          minute: number
          opponent_player_name: string | null
          outcome: string
          period: Database["public"]["Enums"]["match_period"]
          player_id: string | null
          possession_id: string | null
          pressure: boolean
          related_player_id: string | null
          second: number
          sequence_index: number | null
          set_piece: string | null
          side: Database["public"]["Enums"]["match_side"]
          tagged_at: string
          tagged_by: string | null
          tags: string[]
          updated_at: string
          video_duration_ms: number | null
          video_end_ms: number | null
          video_offset_ms: number | null
          video_source_id: string | null
          video_start_ms: number | null
          x_end: number | null
          x_start: number | null
          xa: number | null
          xg: number | null
          y_end: number | null
          y_start: number | null
        }
        Insert: {
          body_part?: string | null
          client_event_id?: string | null
          clock_ms?: number | null
          created_at?: string
          deleted_at?: string | null
          event_type: string
          id?: string
          match_id: string
          metadata?: Json
          minute: number
          opponent_player_name?: string | null
          outcome?: string
          period?: Database["public"]["Enums"]["match_period"]
          player_id?: string | null
          possession_id?: string | null
          pressure?: boolean
          related_player_id?: string | null
          second?: number
          sequence_index?: number | null
          set_piece?: string | null
          side?: Database["public"]["Enums"]["match_side"]
          tagged_at?: string
          tagged_by?: string | null
          tags?: string[]
          updated_at?: string
          video_duration_ms?: number | null
          video_end_ms?: number | null
          video_offset_ms?: number | null
          video_source_id?: string | null
          video_start_ms?: number | null
          x_end?: number | null
          x_start?: number | null
          xa?: number | null
          xg?: number | null
          y_end?: number | null
          y_start?: number | null
        }
        Update: {
          body_part?: string | null
          client_event_id?: string | null
          clock_ms?: number | null
          created_at?: string
          deleted_at?: string | null
          event_type?: string
          id?: string
          match_id?: string
          metadata?: Json
          minute?: number
          opponent_player_name?: string | null
          outcome?: string
          period?: Database["public"]["Enums"]["match_period"]
          player_id?: string | null
          possession_id?: string | null
          pressure?: boolean
          related_player_id?: string | null
          second?: number
          sequence_index?: number | null
          set_piece?: string | null
          side?: Database["public"]["Enums"]["match_side"]
          tagged_at?: string
          tagged_by?: string | null
          tags?: string[]
          updated_at?: string
          video_duration_ms?: number | null
          video_end_ms?: number | null
          video_offset_ms?: number | null
          video_source_id?: string | null
          video_start_ms?: number | null
          x_end?: number | null
          x_start?: number | null
          xa?: number | null
          xg?: number | null
          y_end?: number | null
          y_start?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "match_events_event_type_fkey"
            columns: ["event_type"]
            isOneToOne: false
            referencedRelation: "match_event_types"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "match_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_possession_id_fkey"
            columns: ["possession_id"]
            isOneToOne: false
            referencedRelation: "match_possessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_related_player_id_fkey"
            columns: ["related_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_video_source_id_fkey"
            columns: ["video_source_id"]
            isOneToOne: false
            referencedRelation: "match_video_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      match_participations: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          is_captain: boolean
          is_starter: boolean
          match_id: string
          minute_in: number
          minute_out: number | null
          minutes_played: number
          notes: string | null
          player_id: string
          position: string | null
          squad_player_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          is_captain?: boolean
          is_starter?: boolean
          match_id: string
          minute_in?: number
          minute_out?: number | null
          minutes_played?: number
          notes?: string | null
          player_id: string
          position?: string | null
          squad_player_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          is_captain?: boolean
          is_starter?: boolean
          match_id?: string
          minute_in?: number
          minute_out?: number | null
          minutes_played?: number
          notes?: string | null
          player_id?: string
          position?: string | null
          squad_player_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_participations_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participations_squad_player_id_fkey"
            columns: ["squad_player_id"]
            isOneToOne: false
            referencedRelation: "match_squads"
            referencedColumns: ["id"]
          },
        ]
      }
      match_player_stats: {
        Row: {
          aerials_lost: number
          aerials_won: number
          assists: number
          blocks: number
          clearances: number
          computed_at: string
          created_at: string
          crosses: number
          dribbles: number
          duels_lost: number
          duels_won: number
          fouls_committed: number
          fouls_won: number
          goals: number
          id: string
          interceptions: number
          key_passes: number
          match_id: string
          metadata: Json
          minutes_played: number
          passes: number
          passes_successful: number
          player_id: string
          rating: number | null
          red_cards: number
          shots: number
          shots_on_target: number
          tackles: number
          turnovers_lost: number
          turnovers_won: number
          updated_at: string
          xa: number
          xg: number
          yellow_cards: number
        }
        Insert: {
          aerials_lost?: number
          aerials_won?: number
          assists?: number
          blocks?: number
          clearances?: number
          computed_at?: string
          created_at?: string
          crosses?: number
          dribbles?: number
          duels_lost?: number
          duels_won?: number
          fouls_committed?: number
          fouls_won?: number
          goals?: number
          id?: string
          interceptions?: number
          key_passes?: number
          match_id: string
          metadata?: Json
          minutes_played?: number
          passes?: number
          passes_successful?: number
          player_id: string
          rating?: number | null
          red_cards?: number
          shots?: number
          shots_on_target?: number
          tackles?: number
          turnovers_lost?: number
          turnovers_won?: number
          updated_at?: string
          xa?: number
          xg?: number
          yellow_cards?: number
        }
        Update: {
          aerials_lost?: number
          aerials_won?: number
          assists?: number
          blocks?: number
          clearances?: number
          computed_at?: string
          created_at?: string
          crosses?: number
          dribbles?: number
          duels_lost?: number
          duels_won?: number
          fouls_committed?: number
          fouls_won?: number
          goals?: number
          id?: string
          interceptions?: number
          key_passes?: number
          match_id?: string
          metadata?: Json
          minutes_played?: number
          passes?: number
          passes_successful?: number
          player_id?: string
          rating?: number | null
          red_cards?: number
          shots?: number
          shots_on_target?: number
          tackles?: number
          turnovers_lost?: number
          turnovers_won?: number
          updated_at?: string
          xa?: number
          xg?: number
          yellow_cards?: number
        }
        Relationships: [
          {
            foreignKeyName: "match_player_stats_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_player_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      match_possessions: {
        Row: {
          created_at: string
          deleted_at: string | null
          duration_seconds: number | null
          end_minute: number | null
          end_second: number | null
          end_zone: string | null
          ended_with: string | null
          id: string
          match_id: string
          metadata: Json
          outcome: Database["public"]["Enums"]["match_event_outcome"]
          pass_count: number
          period: Database["public"]["Enums"]["match_period"]
          start_minute: number
          start_second: number
          start_zone: string | null
          team: Database["public"]["Enums"]["match_possession_team"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          duration_seconds?: number | null
          end_minute?: number | null
          end_second?: number | null
          end_zone?: string | null
          ended_with?: string | null
          id?: string
          match_id: string
          metadata?: Json
          outcome?: Database["public"]["Enums"]["match_event_outcome"]
          pass_count?: number
          period?: Database["public"]["Enums"]["match_period"]
          start_minute: number
          start_second?: number
          start_zone?: string | null
          team: Database["public"]["Enums"]["match_possession_team"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          duration_seconds?: number | null
          end_minute?: number | null
          end_second?: number | null
          end_zone?: string | null
          ended_with?: string | null
          id?: string
          match_id?: string
          metadata?: Json
          outcome?: Database["public"]["Enums"]["match_event_outcome"]
          pass_count?: number
          period?: Database["public"]["Enums"]["match_period"]
          start_minute?: number
          start_second?: number
          start_zone?: string | null
          team?: Database["public"]["Enums"]["match_possession_team"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_possessions_ended_with_fkey"
            columns: ["ended_with"]
            isOneToOne: false
            referencedRelation: "match_event_types"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "match_possessions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_squads: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          is_captain: boolean
          match_id: string
          minute_off: number | null
          minute_on: number | null
          minutes_played: number
          notes: string | null
          player_id: string
          position_code: string | null
          role: Database["public"]["Enums"]["match_lineup_role"]
          shirt_number: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_captain?: boolean
          match_id: string
          minute_off?: number | null
          minute_on?: number | null
          minutes_played?: number
          notes?: string | null
          player_id: string
          position_code?: string | null
          role?: Database["public"]["Enums"]["match_lineup_role"]
          shirt_number?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_captain?: boolean
          match_id?: string
          minute_off?: number | null
          minute_on?: number | null
          minutes_played?: number
          notes?: string | null
          player_id?: string
          position_code?: string | null
          role?: Database["public"]["Enums"]["match_lineup_role"]
          shirt_number?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_squads_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_squads_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      match_time_breakdown_actions: {
        Row: {
          action_key: string
          action_label: string
          bad_count: number
          category: string
          created_at: string
          good_count: number
          half: number
          id: string
          match_id: string
          source_filename: string | null
          timestamps_seconds: number[]
          total_count: number
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
        }
        Insert: {
          action_key: string
          action_label: string
          bad_count?: number
          category: string
          created_at?: string
          good_count?: number
          half: number
          id?: string
          match_id: string
          source_filename?: string | null
          timestamps_seconds?: number[]
          total_count?: number
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          action_key?: string
          action_label?: string
          bad_count?: number
          category?: string
          created_at?: string
          good_count?: number
          half?: number
          id?: string
          match_id?: string
          source_filename?: string | null
          timestamps_seconds?: number[]
          total_count?: number
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_time_breakdown_actions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_video_sources: {
        Row: {
          clock_offset_ms: number
          created_at: string
          created_by: string | null
          duration_ms: number | null
          file_name: string | null
          file_size: number | null
          id: string
          kind: string
          label: string | null
          match_id: string
          mime_type: string | null
          period: Database["public"]["Enums"]["match_period"]
          source_url: string | null
          updated_at: string
        }
        Insert: {
          clock_offset_ms?: number
          created_at?: string
          created_by?: string | null
          duration_ms?: number | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          kind: string
          label?: string | null
          match_id: string
          mime_type?: string | null
          period: Database["public"]["Enums"]["match_period"]
          source_url?: string | null
          updated_at?: string
        }
        Update: {
          clock_offset_ms?: number
          created_at?: string
          created_by?: string | null
          duration_ms?: number | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          kind?: string
          label?: string | null
          match_id?: string
          mime_type?: string | null
          period?: Database["public"]["Enums"]["match_period"]
          source_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_video_sources_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_workspace_layouts: {
        Row: {
          created_at: string
          id: string
          layout: Json
          match_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          layout?: Json
          match_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          layout?: Json
          match_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_workspace_layouts_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          abandoned: boolean
          attack_direction: Json | null
          competition_id: string | null
          competition_name: string | null
          competition_type: Database["public"]["Enums"]["match_competition_type"]
          created_at: string
          created_by: string | null
          deleted_at: string | null
          duration_minutes: number
          formation_opponent: string | null
          formation_own: string | null
          id: string
          kickoff_at: string
          matchday: string | null
          notes: string | null
          opponent_logo_url: string | null
          opponent_name: string
          pitch_condition: string | null
          referee_name: string | null
          round_label: string | null
          score_opponent: number | null
          score_own: number | null
          season_id: string
          status: Database["public"]["Enums"]["match_status"]
          updated_at: string
          venue_name: string | null
          venue_type: Database["public"]["Enums"]["match_venue_type"]
          weather: string | null
        }
        Insert: {
          abandoned?: boolean
          attack_direction?: Json | null
          competition_id?: string | null
          competition_name?: string | null
          competition_type?: Database["public"]["Enums"]["match_competition_type"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          duration_minutes?: number
          formation_opponent?: string | null
          formation_own?: string | null
          id?: string
          kickoff_at: string
          matchday?: string | null
          notes?: string | null
          opponent_logo_url?: string | null
          opponent_name: string
          pitch_condition?: string | null
          referee_name?: string | null
          round_label?: string | null
          score_opponent?: number | null
          score_own?: number | null
          season_id: string
          status?: Database["public"]["Enums"]["match_status"]
          updated_at?: string
          venue_name?: string | null
          venue_type?: Database["public"]["Enums"]["match_venue_type"]
          weather?: string | null
        }
        Update: {
          abandoned?: boolean
          attack_direction?: Json | null
          competition_id?: string | null
          competition_name?: string | null
          competition_type?: Database["public"]["Enums"]["match_competition_type"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          duration_minutes?: number
          formation_opponent?: string | null
          formation_own?: string | null
          id?: string
          kickoff_at?: string
          matchday?: string | null
          notes?: string | null
          opponent_logo_url?: string | null
          opponent_name?: string
          pitch_condition?: string | null
          referee_name?: string | null
          round_label?: string | null
          score_opponent?: number | null
          score_own?: number | null
          season_id?: string
          status?: Database["public"]["Enums"]["match_status"]
          updated_at?: string
          venue_name?: string | null
          venue_type?: Database["public"]["Enums"]["match_venue_type"]
          weather?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      module_settings: {
        Row: {
          config: Json
          created_at: string
          created_by: string | null
          description: string | null
          display_name: string
          icon: string | null
          is_active: boolean
          module_key: Database["public"]["Enums"]["module_key"]
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          config?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_name: string
          icon?: string | null
          is_active?: boolean
          module_key: Database["public"]["Enums"]["module_key"]
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          config?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_name?: string
          icon?: string | null
          is_active?: boolean
          module_key?: Database["public"]["Enums"]["module_key"]
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notification_schedules: {
        Row: {
          audience: Json
          created_at: string
          created_by: string | null
          days_of_week: number[]
          escalation: Json
          id: string
          is_active: boolean
          module_key: Database["public"]["Enums"]["module_key"] | null
          name: string
          reminder_times: string[]
          template_id: string | null
          timezone: string | null
          type: Database["public"]["Enums"]["notification_type"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          audience?: Json
          created_at?: string
          created_by?: string | null
          days_of_week?: number[]
          escalation?: Json
          id?: string
          is_active?: boolean
          module_key?: Database["public"]["Enums"]["module_key"] | null
          name: string
          reminder_times?: string[]
          template_id?: string | null
          timezone?: string | null
          type: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audience?: Json
          created_at?: string
          created_by?: string | null
          days_of_week?: number[]
          escalation?: Json
          id?: string
          is_active?: boolean
          module_key?: Database["public"]["Enums"]["module_key"] | null
          name?: string
          reminder_times?: string[]
          template_id?: string | null
          timezone?: string | null
          type?: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_schedules_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "notification_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_templates: {
        Row: {
          created_at: string
          created_by: string | null
          default_channels: Database["public"]["Enums"]["notification_channel"][]
          description: string | null
          id: string
          is_active: boolean
          key: string
          message_template: string
          metadata: Json
          module_key: Database["public"]["Enums"]["module_key"] | null
          name: string
          supported_variables: string[]
          title_template: string
          type: Database["public"]["Enums"]["notification_type"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          default_channels?: Database["public"]["Enums"]["notification_channel"][]
          description?: string | null
          id?: string
          is_active?: boolean
          key: string
          message_template: string
          metadata?: Json
          module_key?: Database["public"]["Enums"]["module_key"] | null
          name: string
          supported_variables?: string[]
          title_template: string
          type: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          default_channels?: Database["public"]["Enums"]["notification_channel"][]
          description?: string | null
          id?: string
          is_active?: boolean
          key?: string
          message_template?: string
          metadata?: Json
          module_key?: Database["public"]["Enums"]["module_key"] | null
          name?: string
          supported_variables?: string[]
          title_template?: string
          type?: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          acknowledged_at: string | null
          action_url: string | null
          archived_at: string | null
          channel: Database["public"]["Enums"]["notification_channel"]
          completion_key: string | null
          created_at: string
          delivered_at: string | null
          dispatch_id: string | null
          failed_reason: string | null
          id: string
          is_starred: boolean
          message: string
          metadata: Json
          module_key: Database["public"]["Enums"]["module_key"] | null
          opened_at: string | null
          priority: string
          recipient_user_id: string
          related_id: string | null
          related_type: string | null
          schedule_id: string | null
          scheduled_for: string | null
          sender_name: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["notification_status"]
          template_id: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          updated_at: string
          variables: Json
        }
        Insert: {
          acknowledged_at?: string | null
          action_url?: string | null
          archived_at?: string | null
          channel?: Database["public"]["Enums"]["notification_channel"]
          completion_key?: string | null
          created_at?: string
          delivered_at?: string | null
          dispatch_id?: string | null
          failed_reason?: string | null
          id?: string
          is_starred?: boolean
          message: string
          metadata?: Json
          module_key?: Database["public"]["Enums"]["module_key"] | null
          opened_at?: string | null
          priority?: string
          recipient_user_id: string
          related_id?: string | null
          related_type?: string | null
          schedule_id?: string | null
          scheduled_for?: string | null
          sender_name?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          template_id?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          variables?: Json
        }
        Update: {
          acknowledged_at?: string | null
          action_url?: string | null
          archived_at?: string | null
          channel?: Database["public"]["Enums"]["notification_channel"]
          completion_key?: string | null
          created_at?: string
          delivered_at?: string | null
          dispatch_id?: string | null
          failed_reason?: string | null
          id?: string
          is_starred?: boolean
          message?: string
          metadata?: Json
          module_key?: Database["public"]["Enums"]["module_key"] | null
          opened_at?: string | null
          priority?: string
          recipient_user_id?: string
          related_id?: string | null
          related_type?: string | null
          schedule_id?: string | null
          scheduled_for?: string | null
          sender_name?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          template_id?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          variables?: Json
        }
        Relationships: [
          {
            foreignKeyName: "notifications_dispatch_id_fkey"
            columns: ["dispatch_id"]
            isOneToOne: false
            referencedRelation: "communication_dispatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "notification_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "notification_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          module: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          module: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          module?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      player_availability: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          effective_from: string
          effective_to: string | null
          id: string
          metadata: Json
          notes: string | null
          player_id: string
          related_injury_id: string | null
          related_wellness_submission_id: string | null
          source: Database["public"]["Enums"]["availability_source"]
          state: Database["public"]["Enums"]["availability_state"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          metadata?: Json
          notes?: string | null
          player_id: string
          related_injury_id?: string | null
          related_wellness_submission_id?: string | null
          source: Database["public"]["Enums"]["availability_source"]
          state: Database["public"]["Enums"]["availability_state"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          metadata?: Json
          notes?: string | null
          player_id?: string
          related_injury_id?: string | null
          related_wellness_submission_id?: string | null
          source?: Database["public"]["Enums"]["availability_source"]
          state?: Database["public"]["Enums"]["availability_state"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_availability_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_availability_related_injury_id_fkey"
            columns: ["related_injury_id"]
            isOneToOne: false
            referencedRelation: "injuries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_availability_related_wellness_submission_id_fkey"
            columns: ["related_wellness_submission_id"]
            isOneToOne: false
            referencedRelation: "wellness_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          created_at: string
          created_by: string | null
          date_of_birth: string | null
          deleted_at: string | null
          deleted_by: string | null
          display_name: string | null
          first_name: string
          full_name: string | null
          height_cm: number | null
          id: string
          jersey_number: number | null
          joined_at: string | null
          last_name: string
          nationality: string | null
          notes: string | null
          photo_path: string | null
          preferred_foot: Database["public"]["Enums"]["preferred_foot"] | null
          primary_position:
            | Database["public"]["Enums"]["player_position"]
            | null
          profile_id: string
          season_id: string | null
          secondary_nationality: string | null
          secondary_position:
            | Database["public"]["Enums"]["player_position"]
            | null
          status: Database["public"]["Enums"]["player_status"]
          updated_at: string
          updated_by: string | null
          weight_kg: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          display_name?: string | null
          first_name: string
          full_name?: string | null
          height_cm?: number | null
          id?: string
          jersey_number?: number | null
          joined_at?: string | null
          last_name: string
          nationality?: string | null
          notes?: string | null
          photo_path?: string | null
          preferred_foot?: Database["public"]["Enums"]["preferred_foot"] | null
          primary_position?:
            | Database["public"]["Enums"]["player_position"]
            | null
          profile_id: string
          season_id?: string | null
          secondary_nationality?: string | null
          secondary_position?:
            | Database["public"]["Enums"]["player_position"]
            | null
          status?: Database["public"]["Enums"]["player_status"]
          updated_at?: string
          updated_by?: string | null
          weight_kg?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          display_name?: string | null
          first_name?: string
          full_name?: string | null
          height_cm?: number | null
          id?: string
          jersey_number?: number | null
          joined_at?: string | null
          last_name?: string
          nationality?: string | null
          notes?: string | null
          photo_path?: string | null
          preferred_foot?: Database["public"]["Enums"]["preferred_foot"] | null
          primary_position?:
            | Database["public"]["Enums"]["player_position"]
            | null
          profile_id?: string
          season_id?: string | null
          secondary_nationality?: string | null
          secondary_position?:
            | Database["public"]["Enums"]["player_position"]
            | null
          status?: Database["public"]["Enums"]["player_status"]
          updated_at?: string
          updated_by?: string | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "players_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "players_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      presence_signals: {
        Row: {
          created_at: string
          id: string
          occurred_at: string
          platform: string | null
          player_id: string | null
          profile_id: string
          push_id: string | null
          signal_type: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          occurred_at?: string
          platform?: string | null
          player_id?: string | null
          profile_id: string
          push_id?: string | null
          signal_type: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          occurred_at?: string
          platform?: string | null
          player_id?: string | null
          profile_id?: string
          push_id?: string | null
          signal_type?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "presence_signals_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          full_name: string | null
          id: string
          last_activity_at: string | null
          last_login_at: string | null
          locale: string | null
          login_count: number
          phone: string | null
          status: Database["public"]["Enums"]["profile_status"]
          timezone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          last_activity_at?: string | null
          last_login_at?: string | null
          locale?: string | null
          login_count?: number
          phone?: string | null
          status?: Database["public"]["Enums"]["profile_status"]
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          last_activity_at?: string | null
          last_login_at?: string | null
          locale?: string | null
          login_count?: number
          phone?: string | null
          status?: Database["public"]["Enums"]["profile_status"]
          timezone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          deleted_at: string | null
          device_name: string | null
          device_type: string | null
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          deleted_at?: string | null
          device_name?: string | null
          device_type?: string | null
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          deleted_at?: string | null
          device_name?: string | null
          device_type?: string | null
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_id: string
          role_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          permission_id: string
          role_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          permission_id?: string
          role_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_system: boolean
          key: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          key: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          key?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      seasons: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          end_date: string
          id: string
          is_current: boolean
          name: string
          notes: string | null
          slug: string
          start_date: string
          status: Database["public"]["Enums"]["season_status"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          end_date: string
          id?: string
          is_current?: boolean
          name: string
          notes?: string | null
          slug: string
          start_date: string
          status?: Database["public"]["Enums"]["season_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          end_date?: string
          id?: string
          is_current?: boolean
          name?: string
          notes?: string | null
          slug?: string
          start_date?: string
          status?: Database["public"]["Enums"]["season_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          category: Database["public"]["Enums"]["settings_category"]
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_secret: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          category: Database["public"]["Enums"]["settings_category"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_secret?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Update: {
          category?: Database["public"]["Enums"]["settings_category"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_secret?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      srpe_submissions: {
        Row: {
          attendance_session_id: string | null
          created_at: string
          device_info: Json
          duration_minutes: number
          id: string
          notes: string | null
          player_id: string
          rpe: number
          season_id: string | null
          session_date: string
          session_load: number | null
          session_type: Database["public"]["Enums"]["srpe_session_type"]
          submitted_at: string
          submitted_by: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          attendance_session_id?: string | null
          created_at?: string
          device_info?: Json
          duration_minutes: number
          id?: string
          notes?: string | null
          player_id: string
          rpe: number
          season_id?: string | null
          session_date: string
          session_load?: number | null
          session_type: Database["public"]["Enums"]["srpe_session_type"]
          submitted_at?: string
          submitted_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          attendance_session_id?: string | null
          created_at?: string
          device_info?: Json
          duration_minutes?: number
          id?: string
          notes?: string | null
          player_id?: string
          rpe?: number
          season_id?: string | null
          session_date?: string
          session_load?: number | null
          session_type?: Database["public"]["Enums"]["srpe_session_type"]
          submitted_at?: string
          submitted_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "srpe_submissions_attendance_session_id_fkey"
            columns: ["attendance_session_id"]
            isOneToOne: false
            referencedRelation: "attendance_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "srpe_submissions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "srpe_submissions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_conflicts: {
        Row: {
          created_at: string
          current: Json
          entity_id: string | null
          entity_type: string
          id: string
          incoming: Json
          metadata: Json
          queue_id: string | null
          reason: string | null
          resolution: Database["public"]["Enums"]["sync_conflict_resolution"]
          resolved_at: string | null
          resolved_by: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          current?: Json
          entity_id?: string | null
          entity_type: string
          id?: string
          incoming?: Json
          metadata?: Json
          queue_id?: string | null
          reason?: string | null
          resolution?: Database["public"]["Enums"]["sync_conflict_resolution"]
          resolved_at?: string | null
          resolved_by?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          current?: Json
          entity_id?: string | null
          entity_type?: string
          id?: string
          incoming?: Json
          metadata?: Json
          queue_id?: string | null
          reason?: string | null
          resolution?: Database["public"]["Enums"]["sync_conflict_resolution"]
          resolved_at?: string | null
          resolved_by?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sync_conflicts_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "sync_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_queue: {
        Row: {
          action: Database["public"]["Enums"]["sync_action"]
          app_version: string | null
          client_created_at: string
          client_id: string | null
          client_op_id: string
          created_at: string
          device_id: string | null
          entity_id: string | null
          entity_type: string
          id: string
          last_attempt_at: string | null
          last_error: string | null
          metadata: Json
          payload: Json
          queued_at: string
          retry_count: number
          server_entity_id: string | null
          status: Database["public"]["Enums"]["sync_status"]
          synced_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          action: Database["public"]["Enums"]["sync_action"]
          app_version?: string | null
          client_created_at?: string
          client_id?: string | null
          client_op_id: string
          created_at?: string
          device_id?: string | null
          entity_id?: string | null
          entity_type: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          metadata?: Json
          payload?: Json
          queued_at?: string
          retry_count?: number
          server_entity_id?: string | null
          status?: Database["public"]["Enums"]["sync_status"]
          synced_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          action?: Database["public"]["Enums"]["sync_action"]
          app_version?: string | null
          client_created_at?: string
          client_id?: string | null
          client_op_id?: string
          created_at?: string
          device_id?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          metadata?: Json
          payload?: Json
          queued_at?: string
          retry_count?: number
          server_entity_id?: string | null
          status?: Database["public"]["Enums"]["sync_status"]
          synced_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tactical_deck_slides: {
        Row: {
          annotation_id: string | null
          created_at: string
          deck_id: string
          event_id: string | null
          freeze_ms: number
          id: string
          match_id: string | null
          note: string | null
          order_index: number
          title: string | null
          updated_at: string
        }
        Insert: {
          annotation_id?: string | null
          created_at?: string
          deck_id: string
          event_id?: string | null
          freeze_ms?: number
          id?: string
          match_id?: string | null
          note?: string | null
          order_index?: number
          title?: string | null
          updated_at?: string
        }
        Update: {
          annotation_id?: string | null
          created_at?: string
          deck_id?: string
          event_id?: string | null
          freeze_ms?: number
          id?: string
          match_id?: string | null
          note?: string | null
          order_index?: number
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tactical_deck_slides_annotation_id_fkey"
            columns: ["annotation_id"]
            isOneToOne: false
            referencedRelation: "match_annotations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tactical_deck_slides_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "tactical_decks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tactical_deck_slides_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "match_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tactical_deck_slides_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      tactical_decks: {
        Row: {
          created_at: string
          created_by: string
          deleted_at: string | null
          description: string | null
          id: string
          is_shared: boolean
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_shared?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_shared?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_analysis_cache: {
        Row: {
          built_at: string
          cache_key: string
          claim_token: string | null
          lease_until: string | null
          match_ids: string[]
          payload: Json | null
          source_revision: string
        }
        Insert: {
          built_at?: string
          cache_key: string
          claim_token?: string | null
          lease_until?: string | null
          match_ids: string[]
          payload?: Json | null
          source_revision: string
        }
        Update: {
          built_at?: string
          cache_key?: string
          claim_token?: string | null
          lease_until?: string | null
          match_ids?: string[]
          payload?: Json | null
          source_revision?: string
        }
        Relationships: []
      }
      team_analysis_revisions: {
        Row: {
          revision: number
          scope_id: string
        }
        Insert: {
          revision?: number
          scope_id: string
        }
        Update: {
          revision?: number
          scope_id?: string
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          created_at: string
          date_format: string | null
          email_enabled: boolean
          inapp_enabled: boolean
          language: string | null
          preferences: Json
          push_enabled: boolean
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          sound_enabled: boolean | null
          theme: Database["public"]["Enums"]["theme_preference"]
          timezone: string | null
          updated_at: string
          user_id: string
          vibration_enabled: boolean | null
        }
        Insert: {
          created_at?: string
          date_format?: string | null
          email_enabled?: boolean
          inapp_enabled?: boolean
          language?: string | null
          preferences?: Json
          push_enabled?: boolean
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          sound_enabled?: boolean | null
          theme?: Database["public"]["Enums"]["theme_preference"]
          timezone?: string | null
          updated_at?: string
          user_id: string
          vibration_enabled?: boolean | null
        }
        Update: {
          created_at?: string
          date_format?: string | null
          email_enabled?: boolean
          inapp_enabled?: boolean
          language?: string | null
          preferences?: Json
          push_enabled?: boolean
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          sound_enabled?: boolean | null
          theme?: Database["public"]["Enums"]["theme_preference"]
          timezone?: string | null
          updated_at?: string
          user_id?: string
          vibration_enabled?: boolean | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          role_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_library_settings: {
        Row: {
          created_at: string
          default_post_roll_ms: number
          default_pre_roll_ms: number
          id: string
          max_clips_per_download: number
          max_download_mb: number
          notify_on_assign: boolean
          players_can_download: boolean
          players_enabled: boolean
          retention_days: number
          singleton: boolean
          staff_can_share: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          default_post_roll_ms?: number
          default_pre_roll_ms?: number
          id?: string
          max_clips_per_download?: number
          max_download_mb?: number
          notify_on_assign?: boolean
          players_can_download?: boolean
          players_enabled?: boolean
          retention_days?: number
          singleton?: boolean
          staff_can_share?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          default_post_roll_ms?: number
          default_pre_roll_ms?: number
          id?: string
          max_clips_per_download?: number
          max_download_mb?: number
          notify_on_assign?: boolean
          players_can_download?: boolean
          players_enabled?: boolean
          retention_days?: number
          singleton?: boolean
          staff_can_share?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      wellness_answers: {
        Row: {
          created_at: string
          id: string
          note: string | null
          question_id: string
          question_key: string
          submission_id: string
          updated_at: string
          value: number
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          question_id: string
          question_key: string
          submission_id: string
          updated_at?: string
          value: number
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          question_id?: string
          question_key?: string
          submission_id?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "wellness_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "wellness_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wellness_answers_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "wellness_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      wellness_push_dispatches: {
        Row: {
          created_at: string
          delivered_at: string | null
          id: string
          player_id: string
          profile_id: string
          sent_at: string
          window_date: string
        }
        Insert: {
          created_at?: string
          delivered_at?: string | null
          id?: string
          player_id: string
          profile_id: string
          sent_at?: string
          window_date: string
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          id?: string
          player_id?: string
          profile_id?: string
          sent_at?: string
          window_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "wellness_push_dispatches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      wellness_questions: {
        Row: {
          config: Json
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          invert: boolean
          is_active: boolean
          key: string
          label: string
          scale_max: number
          scale_min: number
          sort_order: number
          updated_at: string
          updated_by: string | null
          weight: number
        }
        Insert: {
          config?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          invert?: boolean
          is_active?: boolean
          key: string
          label: string
          scale_max?: number
          scale_min?: number
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          weight?: number
        }
        Update: {
          config?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          invert?: boolean
          is_active?: boolean
          key?: string
          label?: string
          scale_max?: number
          scale_min?: number
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          weight?: number
        }
        Relationships: []
      }
      wellness_submissions: {
        Row: {
          created_at: string
          device_info: Json
          id: string
          notes: string | null
          player_id: string
          score: number | null
          score_version: string | null
          season_id: string | null
          submission_date: string
          submitted_at: string
          submitted_by: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          device_info?: Json
          id?: string
          notes?: string | null
          player_id: string
          score?: number | null
          score_version?: string | null
          season_id?: string | null
          submission_date: string
          submitted_at?: string
          submitted_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          device_info?: Json
          id?: string
          notes?: string | null
          player_id?: string
          score?: number | null
          score_version?: string | null
          season_id?: string | null
          submission_date?: string
          submitted_at?: string
          submitted_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wellness_submissions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wellness_submissions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activity_purge: { Args: { _older_than_days: number }; Returns: number }
      activity_touch_session: {
        Args: {
          _active_delta: number
          _browser?: string
          _device?: string
          _end?: boolean
          _end_reason?: string
          _os?: string
          _role?: string
          _session_id: string
        }
        Returns: undefined
      }
      claim_team_analysis: {
        Args: { _ids: string[]; _key: string }
        Returns: Json
      }
      commit_team_analysis: {
        Args: {
          _key: string
          _payload: Json
          _revision: string
          _token: string
        }
        Returns: boolean
      }
      create_communication_dispatch: {
        Args: {
          _action_url: string
          _audience: Json
          _message: string
          _priority: string
          _push: boolean
          _recipients: string[]
          _request_key: string
          _title: string
        }
        Returns: string
      }
      get_current_availability: {
        Args: { _player_id: string }
        Returns: Database["public"]["Enums"]["availability_state"]
      }
      get_current_season: { Args: never; Returns: string }
      get_profile_status: { Args: { _user_id: string }; Returns: string }
      get_public_branding: { Args: never; Returns: Json }
      get_wellness_compliance: {
        Args: { _from: string; _player_id: string; _to: string }
        Returns: {
          classification: string
          day: string
          heartbeat_count: number
          push_delivered: number
          push_dispatched: number
          submitted: boolean
        }[]
      }
      has_permission: {
        Args: { _permission_key: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: { _role_key: string; _user_id: string }
        Returns: boolean
      }
      is_current_club_asset: { Args: { _name: string }; Returns: boolean }
      is_module_active: {
        Args: { _module: Database["public"]["Enums"]["module_key"] }
        Returns: boolean
      }
      is_player: { Args: { _user_id: string }; Returns: boolean }
      is_playlist_recipient: {
        Args: { _playlist_id: string; _user_id: string }
        Returns: boolean
      }
      my_private_match_events: { Args: { _match_id?: string }; Returns: Json }
      player_has_open_injury: { Args: { _player_id: string }; Returns: boolean }
      player_match_access: {
        Args: { _match_id: string; _user_id: string }
        Returns: boolean
      }
      presence_signals_cleanup: { Args: never; Returns: undefined }
      recompute_match_score: { Args: { _match_id: string }; Returns: undefined }
      record_login: { Args: { _user_id: string }; Returns: undefined }
      reset_club_data: { Args: never; Returns: undefined }
      team_analysis_source_revision: {
        Args: { _ids: string[] }
        Returns: string
      }
      touch_activity: { Args: { _user_id: string }; Returns: undefined }
      update_my_notification: {
        Args: { _action: string; _id: string }
        Returns: undefined
      }
      user_account_dependencies: { Args: { _id: string }; Returns: Json }
      users_directory: { Args: { _filters?: Json }; Returns: Json }
      wellness_push_dispatches_cleanup: { Args: never; Returns: undefined }
    }
    Enums: {
      ai_alert_category:
        | "load_spike"
        | "monotony"
        | "absence_pattern"
        | "wellness_drop"
        | "corrective_lag"
      ai_alert_severity: "info" | "warning" | "critical"
      ai_alert_status: "open" | "acknowledged" | "snoozed" | "resolved"
      announcement_audience: "all" | "players" | "staff" | "role"
      attendance_session_type: "training" | "match"
      attendance_status: "present" | "absent" | "late" | "excused" | "injured"
      audit_action: "create" | "update" | "delete" | "restore"
      availability_source: "injury" | "wellness" | "coach" | "manual" | "system"
      availability_state:
        | "available"
        | "modified_training"
        | "unavailable"
        | "injured"
        | "suspended"
      body_side: "left" | "right" | "both" | "central" | "unspecified"
      corrective_assignment_status:
        | "pending"
        | "in_progress"
        | "completed"
        | "cancelled"
      corrective_program_level: "beginner" | "intermediate" | "advanced"
      corrective_progress_status: "pending" | "in_progress" | "completed"
      injury_severity: "minor" | "moderate" | "severe" | "season_ending"
      injury_status: "active" | "recovering" | "resolved" | "chronic"
      live_channel:
        | "left_wide"
        | "left_half_space"
        | "central"
        | "right_half_space"
        | "right_wide"
      live_event_type:
        | "build_up"
        | "high_build_up"
        | "attacking_transition"
        | "box_entry"
        | "high_press"
        | "mid_block"
        | "low_block"
        | "direct_ball"
        | "second_ball"
      live_outcome:
        | "progressed_zone_2"
        | "progression"
        | "final_third_entry"
        | "box_entry"
        | "chance"
        | "shot"
        | "goal"
        | "lost_possession"
        | "opponent_interception"
        | "press_broke_build_up"
        | "regain"
        | "forced_turnover"
        | "forced_long_ball"
        | "forced_backward_pass"
        | "blocked_progression"
        | "prevented_progression"
        | "opponent_escaped"
        | "opponent_progression"
        | "opponent_broke_line"
        | "opponent_entry"
        | "opponent_final_third_entry"
        | "opponent_box_entry"
        | "second_ball_won"
        | "second_ball_lost"
        | "neutral"
      live_period:
        | "pre_match"
        | "first_half"
        | "half_time"
        | "second_half"
        | "full_time"
      live_phase: "offensive" | "defensive"
      live_session_status: "setup" | "live" | "half_time" | "completed"
      live_timing_action: "start" | "end" | "pause" | "resume"
      match_competition_type:
        | "league"
        | "cup"
        | "friendly"
        | "tournament"
        | "training_match"
      match_event_outcome: "successful" | "unsuccessful" | "neutral"
      match_event_type:
        | "pass"
        | "pass_key"
        | "cross"
        | "through_ball"
        | "long_ball"
        | "dribble"
        | "chance_created"
        | "shot"
        | "goal"
        | "assist"
        | "own_goal"
        | "penalty"
        | "tackle"
        | "interception"
        | "clearance"
        | "block"
        | "save"
        | "duel"
        | "aerial_duel"
        | "turnover_won"
        | "turnover_lost"
        | "foul_committed"
        | "foul_won"
        | "offside"
        | "yellow_card"
        | "red_card"
        | "second_yellow"
        | "goal_kick"
        | "throw_in"
        | "corner_won"
        | "corner_conceded"
        | "substitution_in"
        | "substitution_out"
        | "possession_start"
        | "possession_end"
        | "note"
        | "conceded_goal"
      match_lineup_role:
        | "starter"
        | "substitute"
        | "unused_sub"
        | "not_in_squad"
      match_period:
        | "pre_match"
        | "first_half"
        | "half_time"
        | "second_half"
        | "extra_time_first"
        | "extra_time_second"
        | "penalties"
        | "full_time"
      match_possession_team: "own" | "opponent" | "contested"
      match_side: "own" | "opponent"
      match_status:
        | "scheduled"
        | "live"
        | "completed"
        | "postponed"
        | "cancelled"
        | "abandoned"
      match_venue_type: "home" | "away" | "neutral"
      module_key:
        | "attendance"
        | "wellness"
        | "corrective"
        | "srpe"
        | "training_load"
        | "gps"
        | "injuries"
        | "ai_assistant"
        | "player_state"
        | "match_analysis"
        | "time_breakdown"
        | "telestration"
      notification_channel: "push" | "inapp" | "email" | "sms"
      notification_status:
        | "pending"
        | "sent"
        | "delivered"
        | "opened"
        | "failed"
        | "cancelled"
      notification_type:
        | "wellness_reminder"
        | "wellness_escalation"
        | "srpe_reminder"
        | "srpe_escalation"
        | "corrective_assigned"
        | "corrective_reminder"
        | "corrective_escalation"
        | "club_announcement"
        | "custom"
      player_position:
        | "GK"
        | "CB"
        | "LB"
        | "RB"
        | "LWB"
        | "RWB"
        | "CDM"
        | "CM"
        | "CAM"
        | "LM"
        | "RM"
        | "LW"
        | "RW"
        | "CF"
        | "ST"
        | "SS"
      player_status: "active" | "injured" | "suspended" | "unavailable"
      preferred_foot: "left" | "right" | "both"
      profile_status: "active" | "invited" | "suspended" | "archived"
      season_status: "upcoming" | "active" | "completed" | "archived"
      settings_category:
        | "club"
        | "system"
        | "notifications_behavior"
        | "security"
        | "branding"
      srpe_session_type: "training" | "match"
      sync_action: "create" | "update" | "delete"
      sync_conflict_resolution:
        | "server_wins"
        | "client_wins"
        | "manual"
        | "unresolved"
      sync_status: "pending" | "syncing" | "synced" | "failed" | "conflict"
      theme_preference: "system" | "light" | "dark"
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
      ai_alert_category: [
        "load_spike",
        "monotony",
        "absence_pattern",
        "wellness_drop",
        "corrective_lag",
      ],
      ai_alert_severity: ["info", "warning", "critical"],
      ai_alert_status: ["open", "acknowledged", "snoozed", "resolved"],
      announcement_audience: ["all", "players", "staff", "role"],
      attendance_session_type: ["training", "match"],
      attendance_status: ["present", "absent", "late", "excused", "injured"],
      audit_action: ["create", "update", "delete", "restore"],
      availability_source: ["injury", "wellness", "coach", "manual", "system"],
      availability_state: [
        "available",
        "modified_training",
        "unavailable",
        "injured",
        "suspended",
      ],
      body_side: ["left", "right", "both", "central", "unspecified"],
      corrective_assignment_status: [
        "pending",
        "in_progress",
        "completed",
        "cancelled",
      ],
      corrective_program_level: ["beginner", "intermediate", "advanced"],
      corrective_progress_status: ["pending", "in_progress", "completed"],
      injury_severity: ["minor", "moderate", "severe", "season_ending"],
      injury_status: ["active", "recovering", "resolved", "chronic"],
      live_channel: [
        "left_wide",
        "left_half_space",
        "central",
        "right_half_space",
        "right_wide",
      ],
      live_event_type: [
        "build_up",
        "high_build_up",
        "attacking_transition",
        "box_entry",
        "high_press",
        "mid_block",
        "low_block",
        "direct_ball",
        "second_ball",
      ],
      live_outcome: [
        "progressed_zone_2",
        "progression",
        "final_third_entry",
        "box_entry",
        "chance",
        "shot",
        "goal",
        "lost_possession",
        "opponent_interception",
        "press_broke_build_up",
        "regain",
        "forced_turnover",
        "forced_long_ball",
        "forced_backward_pass",
        "blocked_progression",
        "prevented_progression",
        "opponent_escaped",
        "opponent_progression",
        "opponent_broke_line",
        "opponent_entry",
        "opponent_final_third_entry",
        "opponent_box_entry",
        "second_ball_won",
        "second_ball_lost",
        "neutral",
      ],
      live_period: [
        "pre_match",
        "first_half",
        "half_time",
        "second_half",
        "full_time",
      ],
      live_phase: ["offensive", "defensive"],
      live_session_status: ["setup", "live", "half_time", "completed"],
      live_timing_action: ["start", "end", "pause", "resume"],
      match_competition_type: [
        "league",
        "cup",
        "friendly",
        "tournament",
        "training_match",
      ],
      match_event_outcome: ["successful", "unsuccessful", "neutral"],
      match_event_type: [
        "pass",
        "pass_key",
        "cross",
        "through_ball",
        "long_ball",
        "dribble",
        "chance_created",
        "shot",
        "goal",
        "assist",
        "own_goal",
        "penalty",
        "tackle",
        "interception",
        "clearance",
        "block",
        "save",
        "duel",
        "aerial_duel",
        "turnover_won",
        "turnover_lost",
        "foul_committed",
        "foul_won",
        "offside",
        "yellow_card",
        "red_card",
        "second_yellow",
        "goal_kick",
        "throw_in",
        "corner_won",
        "corner_conceded",
        "substitution_in",
        "substitution_out",
        "possession_start",
        "possession_end",
        "note",
        "conceded_goal",
      ],
      match_lineup_role: [
        "starter",
        "substitute",
        "unused_sub",
        "not_in_squad",
      ],
      match_period: [
        "pre_match",
        "first_half",
        "half_time",
        "second_half",
        "extra_time_first",
        "extra_time_second",
        "penalties",
        "full_time",
      ],
      match_possession_team: ["own", "opponent", "contested"],
      match_side: ["own", "opponent"],
      match_status: [
        "scheduled",
        "live",
        "completed",
        "postponed",
        "cancelled",
        "abandoned",
      ],
      match_venue_type: ["home", "away", "neutral"],
      module_key: [
        "attendance",
        "wellness",
        "corrective",
        "srpe",
        "training_load",
        "gps",
        "injuries",
        "ai_assistant",
        "player_state",
        "match_analysis",
        "time_breakdown",
        "telestration",
      ],
      notification_channel: ["push", "inapp", "email", "sms"],
      notification_status: [
        "pending",
        "sent",
        "delivered",
        "opened",
        "failed",
        "cancelled",
      ],
      notification_type: [
        "wellness_reminder",
        "wellness_escalation",
        "srpe_reminder",
        "srpe_escalation",
        "corrective_assigned",
        "corrective_reminder",
        "corrective_escalation",
        "club_announcement",
        "custom",
      ],
      player_position: [
        "GK",
        "CB",
        "LB",
        "RB",
        "LWB",
        "RWB",
        "CDM",
        "CM",
        "CAM",
        "LM",
        "RM",
        "LW",
        "RW",
        "CF",
        "ST",
        "SS",
      ],
      player_status: ["active", "injured", "suspended", "unavailable"],
      preferred_foot: ["left", "right", "both"],
      profile_status: ["active", "invited", "suspended", "archived"],
      season_status: ["upcoming", "active", "completed", "archived"],
      settings_category: [
        "club",
        "system",
        "notifications_behavior",
        "security",
        "branding",
      ],
      srpe_session_type: ["training", "match"],
      sync_action: ["create", "update", "delete"],
      sync_conflict_resolution: [
        "server_wins",
        "client_wins",
        "manual",
        "unresolved",
      ],
      sync_status: ["pending", "syncing", "synced", "failed", "conflict"],
      theme_preference: ["system", "light", "dark"],
    },
  },
} as const
