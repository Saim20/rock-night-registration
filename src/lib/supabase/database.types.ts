export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type BandMember = {
  name: string;
  role: string;
  note?: string;
};

export type BandSocialLinks = {
  instagram?: string;
  facebook?: string;
  youtube?: string;
  spotify?: string;
};

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      attendance_rollcall: {
        Row: {
          attendee_count: number;
          batch_number: string;
          updated_at: string;
        };
        Insert: {
          attendee_count?: number;
          batch_number: string;
          updated_at?: string;
        };
        Update: {
          attendee_count?: number;
          batch_number?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bands: {
        Row: {
          accent_color: string;
          bio: string;
          created_at: string;
          display_order: number;
          genre: string;
          id: number;
          image_url: string | null;
          is_visible: boolean;
          members: Json;
          name: string;
          origin: string;
          slug: string;
          social_links: Json;
          stage_slot: string;
          tagline: string;
          updated_at: string;
        };
        Insert: {
          accent_color?: string;
          bio: string;
          created_at?: string;
          display_order?: number;
          genre: string;
          id?: never;
          image_url?: string | null;
          is_visible?: boolean;
          members?: Json;
          name: string;
          origin?: string;
          slug: string;
          social_links?: Json;
          stage_slot?: string;
          tagline: string;
          updated_at?: string;
        };
        Update: {
          accent_color?: string;
          bio?: string;
          created_at?: string;
          display_order?: number;
          genre?: string;
          id?: never;
          image_url?: string | null;
          is_visible?: boolean;
          members?: Json;
          name?: string;
          origin?: string;
          slug?: string;
          social_links?: Json;
          stage_slot?: string;
          tagline?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      playlist_submissions: {
        Row: {
          artist_name: string;
          batch_number: string;
          created_at: string;
          id: number;
          is_approved: boolean;
          registration_id: number | null;
          shoutout: string | null;
          song_link: string | null;
          song_title: string;
          submitter_contact_lookup: string | null;
          submitter_key: string | null;
          submitter_name: string;
          submitter_roll_lookup: number | null;
          upvotes: number;
        };
        Insert: {
          artist_name: string;
          batch_number?: string;
          created_at?: string;
          id?: never;
          is_approved?: boolean;
          registration_id?: number | null;
          shoutout?: string | null;
          song_link?: string | null;
          song_title: string;
          submitter_contact_lookup?: string | null;
          submitter_key?: string | null;
          submitter_name?: string;
          submitter_roll_lookup?: number | null;
          upvotes?: number;
        };
        Update: {
          artist_name?: string;
          batch_number?: string;
          created_at?: string;
          id?: never;
          is_approved?: boolean;
          registration_id?: number | null;
          shoutout?: string | null;
          song_link?: string | null;
          song_title?: string;
          submitter_contact_lookup?: string | null;
          submitter_key?: string | null;
          submitter_name?: string;
          submitter_roll_lookup?: number | null;
          upvotes?: number;
        };
        Relationships: [];
      };
      playlist_upvotes: {
        Row: {
          created_at: string;
          id: number;
          registration_id: number | null;
          submission_id: number;
          voter_contact_lookup: string | null;
          voter_roll_lookup: number | null;
          voter_token: string;
        };
        Insert: {
          created_at?: string;
          id?: never;
          registration_id?: number | null;
          submission_id: number;
          voter_contact_lookup?: string | null;
          voter_roll_lookup?: number | null;
          voter_token?: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          registration_id?: number | null;
          submission_id?: number;
          voter_contact_lookup?: string | null;
          voter_roll_lookup?: number | null;
          voter_token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "playlist_upvotes_submission_id_fkey";
            columns: ["submission_id"];
            isOneToOne: false;
            referencedRelation: "playlist_submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      registration_identities: {
        Row: {
          batch_number: string;
          bringing_plus_one: boolean | null;
          display_name: string;
          identity_hash: string;
          registration_id: number;
          updated_at: string;
        };
        Insert: {
          batch_number: string;
          bringing_plus_one?: boolean | null;
          display_name: string;
          identity_hash: string;
          registration_id: number;
          updated_at?: string;
        };
        Update: {
          batch_number?: string;
          bringing_plus_one?: boolean | null;
          display_name?: string;
          identity_hash?: string;
          registration_id?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "registration_identities_registration_id_fkey";
            columns: ["registration_id"];
            isOneToOne: true;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
        ];
      };
      recent_checkins: {
        Row: {
          batch_number: string;
          created_at: string;
          first_name: string;
          id: number;
          registration_id: number;
        };
        Insert: {
          batch_number: string;
          created_at?: string;
          first_name: string;
          id?: never;
          registration_id: number;
        };
        Update: {
          batch_number?: string;
          created_at?: string;
          first_name?: string;
          id?: never;
          registration_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "recent_checkins_registration_id_fkey";
            columns: ["registration_id"];
            isOneToOne: true;
            referencedRelation: "registrations";
            referencedColumns: ["id"];
          },
        ];
      };
      registrations: {
        Row: {
          added_to_fb_group: boolean;
          batch_number: string;
          bringing_plus_one: boolean | null;
          contact: string;
          contact_normalized: string | null;
          created_at: string;
          facebook_url: string;
          full_name: string;
          id: number;
          previous_contact_lookup: string | null;
          previous_roll_lookup: number | null;
          roll_number: number | null;
        };
        Insert: {
          added_to_fb_group?: boolean;
          batch_number: string;
          bringing_plus_one?: boolean | null;
          contact: string;
          contact_normalized?: never;
          created_at?: string;
          facebook_url: string;
          full_name: string;
          id?: never;
          previous_contact_lookup?: string | null;
          previous_roll_lookup?: number | null;
          roll_number?: number | null;
        };
        Update: {
          added_to_fb_group?: boolean;
          batch_number?: string;
          bringing_plus_one?: boolean | null;
          contact?: string;
          contact_normalized?: never;
          created_at?: string;
          facebook_url?: string;
          full_name?: string;
          id?: never;
          previous_contact_lookup?: string | null;
          previous_roll_lookup?: number | null;
          roll_number?: number | null;
        };
        Relationships: [];
      };
      site_settings: {
        Row: {
          auto_play_default_song: boolean;
          default_song_id: number | null;
          event_date: string;
          event_name: string;
          event_subtitle: string;
          facebook_group_name: string;
          facebook_group_url: string;
          id: number;
          updated_at: string;
          venue: string;
          venue_map_url: string | null;
        };
        Insert: {
          auto_play_default_song?: boolean;
          default_song_id?: number | null;
          event_date?: string;
          event_name?: string;
          event_subtitle?: string;
          facebook_group_name?: string;
          facebook_group_url?: string;
          id?: number;
          updated_at?: string;
          venue?: string;
          venue_map_url?: string | null;
        };
        Update: {
          auto_play_default_song?: boolean;
          default_song_id?: number | null;
          event_date?: string;
          event_name?: string;
          event_subtitle?: string;
          facebook_group_name?: string;
          facebook_group_url?: string;
          id?: number;
          updated_at?: string;
          venue?: string;
          venue_map_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "site_settings_default_song_id_fkey";
            columns: ["default_song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      songs: {
        Row: {
          album: string;
          audio_url: string | null;
          band_id: number;
          bpm: number;
          created_at: string;
          duration_label: string;
          external_link: string | null;
          id: number;
          lyrics: string;
          musical_key: string;
          release_year: number;
          slug: string;
          story: string;
          synth_preset: string;
          title: string;
          track_order: number;
          updated_at: string;
        };
        Insert: {
          album?: string;
          audio_url?: string | null;
          band_id: number;
          bpm?: number;
          created_at?: string;
          duration_label?: string;
          external_link?: string | null;
          id?: never;
          lyrics?: string;
          musical_key?: string;
          release_year?: number;
          slug: string;
          story?: string;
          synth_preset?: string;
          title: string;
          track_order?: number;
          updated_at?: string;
        };
        Update: {
          album?: string;
          audio_url?: string | null;
          band_id?: number;
          bpm?: number;
          created_at?: string;
          duration_label?: string;
          external_link?: string | null;
          id?: never;
          lyrics?: string;
          musical_key?: string;
          release_year?: number;
          slug?: string;
          story?: string;
          synth_preset?: string;
          title?: string;
          track_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "songs_band_id_fkey";
            columns: ["band_id"];
            isOneToOne: false;
            referencedRelation: "bands";
            referencedColumns: ["id"];
          },
        ];
      };
      student_song_requests: {
        Row: {
          created_at: string;
          id: number;
          is_approved: boolean;
          original_artist: string;
          performer_suggestion: string | null;
          registration_id: number | null;
          requested_by_batch: string;
          requested_by_name: string;
          song_title: string;
          status: string;
          submitter_contact_lookup: string | null;
          submitter_roll_lookup: number | null;
          upvotes: number;
          vibe_note: string | null;
        };
        Insert: {
          created_at?: string;
          id?: never;
          is_approved?: boolean;
          original_artist: string;
          performer_suggestion?: string | null;
          registration_id?: number | null;
          requested_by_batch?: string;
          requested_by_name?: string;
          song_title: string;
          status?: string;
          submitter_contact_lookup?: string | null;
          submitter_roll_lookup?: number | null;
          upvotes?: number;
          vibe_note?: string | null;
        };
        Update: {
          created_at?: string;
          id?: never;
          is_approved?: boolean;
          original_artist?: string;
          performer_suggestion?: string | null;
          registration_id?: number | null;
          requested_by_batch?: string;
          requested_by_name?: string;
          song_title?: string;
          status?: string;
          submitter_contact_lookup?: string | null;
          submitter_roll_lookup?: number | null;
          upvotes?: number;
          vibe_note?: string | null;
        };
        Relationships: [];
      };
      student_song_request_upvotes: {
        Row: {
          created_at: string;
          id: number;
          registration_id: number | null;
          request_id: number;
          voter_contact_lookup: string | null;
          voter_roll_lookup: number | null;
          voter_token: string;
        };
        Insert: {
          created_at?: string;
          id?: never;
          registration_id?: number | null;
          request_id: number;
          voter_contact_lookup?: string | null;
          voter_roll_lookup?: number | null;
          voter_token?: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          registration_id?: number | null;
          request_id?: number;
          voter_contact_lookup?: string | null;
          voter_roll_lookup?: number | null;
          voter_token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "student_song_request_upvotes_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "student_song_requests";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type Band = Database["public"]["Tables"]["bands"]["Row"];
export type Song = Database["public"]["Tables"]["songs"]["Row"];
export type SiteSettings = Database["public"]["Tables"]["site_settings"]["Row"];
export type Registration = Database["public"]["Tables"]["registrations"]["Row"];
export type PlaylistSubmission = Database["public"]["Tables"]["playlist_submissions"]["Row"];
export type AttendanceRollcall = Database["public"]["Tables"]["attendance_rollcall"]["Row"];
export type RecentCheckin = Database["public"]["Tables"]["recent_checkins"]["Row"];
export type StudentSongRequest = Database["public"]["Tables"]["student_song_requests"]["Row"];
export type StudentSongRequestUpvote = Database["public"]["Tables"]["student_song_request_upvotes"]["Row"];
export type PlaylistUpvote = Database["public"]["Tables"]["playlist_upvotes"]["Row"];

export type SongWithBand = Song & {
  band: Pick<Band, "id" | "slug" | "name" | "genre" | "accent_color" | "stage_slot" | "image_url">;
};

export type BandWithSongs = Band & {
  songs: Song[];
};
