/**
 * Database types matching supabase/migrations. Regenerate with
 * `npm run db:types` (needs the local Supabase stack running).
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type SchematicFormatEnum = "litematic" | "schem" | "schematic" | "nbt";
export type SchematicStatusEnum = "published" | "unlisted" | "removed";
export type StorageProviderName = "supabase" | "s3" | "azure";
export type ReportReasonEnum = "stolen" | "broken" | "inappropriate" | "spam" | "other";
export type ReportStatusEnum = "open" | "resolved" | "dismissed";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string | null;
          avatar_url: string | null;
          bio: string | null;
          is_admin: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
        };
        Update: {
          username?: string;
          display_name?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          slug: string;
          name: string;
          description: string | null;
          icon: string | null;
          sort_order: number;
        };
        Insert: {
          slug: string;
          name: string;
          description?: string | null;
          icon?: string | null;
          sort_order?: number;
        };
        Update: Partial<Database["public"]["Tables"]["categories"]["Insert"]>;
        Relationships: [];
      };
      schematics: {
        Row: {
          id: string;
          slug: string;
          owner_id: string;
          title: string;
          description: string;
          category_slug: string | null;
          tags: string[];
          format: SchematicFormatEnum;
          mc_version: string | null;
          mc_major: string | null;
          data_version: number | null;
          size_x: number;
          size_y: number;
          size_z: number;
          volume: number;
          block_count: number | null;
          region_count: number;
          materials: Json;
          block_ids: string[];
          original_author: string | null;
          storage_provider: StorageProviderName;
          file_key: string;
          file_name: string;
          file_size: number;
          file_sha256: string;
          preview_key: string | null;
          model_key: string | null;
          image_keys: string[];
          download_count: number;
          like_count: number;
          comment_count: number;
          status: SchematicStatusEnum;
          search: unknown;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          owner_id: string;
          title: string;
          description?: string;
          category_slug?: string | null;
          tags?: string[];
          format: SchematicFormatEnum;
          mc_version?: string | null;
          mc_major?: string | null;
          data_version?: number | null;
          size_x: number;
          size_y: number;
          size_z: number;
          volume?: number;
          block_count?: number | null;
          region_count?: number;
          materials?: Json;
          block_ids?: string[];
          original_author?: string | null;
          storage_provider?: StorageProviderName;
          file_key: string;
          file_name: string;
          file_size: number;
          file_sha256: string;
          preview_key?: string | null;
          model_key?: string | null;
          image_keys?: string[];
          status?: SchematicStatusEnum;
        };
        Update: {
          title?: string;
          description?: string;
          category_slug?: string | null;
          tags?: string[];
          mc_version?: string | null;
          mc_major?: string | null;
          status?: SchematicStatusEnum;
          image_keys?: string[];
          preview_key?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "schematics_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "schematics_category_slug_fkey";
            columns: ["category_slug"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["slug"];
          },
        ];
      };
      comments: {
        Row: { id: string; schematic_id: string; user_id: string; body: string; created_at: string };
        Insert: { schematic_id: string; user_id: string; body: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "comments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comments_schematic_id_fkey";
            columns: ["schematic_id"];
            isOneToOne: false;
            referencedRelation: "schematics";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          id: string;
          schematic_id: string;
          comment_id: string | null;
          reporter_id: string;
          reason: ReportReasonEnum;
          details: string;
          status: ReportStatusEnum;
          resolved_by: string | null;
          resolved_at: string | null;
          created_at: string;
        };
        Insert: {
          schematic_id: string;
          comment_id?: string | null;
          reporter_id: string;
          reason: ReportReasonEnum;
          details?: string;
        };
        Update: { status?: ReportStatusEnum; resolved_by?: string | null; resolved_at?: string | null };
        Relationships: [
          {
            foreignKeyName: "reports_schematic_id_fkey";
            columns: ["schematic_id"];
            isOneToOne: false;
            referencedRelation: "schematics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_comment_id_fkey";
            columns: ["comment_id"];
            isOneToOne: false;
            referencedRelation: "comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      likes: {
        Row: { user_id: string; schematic_id: string; created_at: string };
        Insert: { user_id: string; schematic_id: string };
        Update: never;
        Relationships: [];
      };
      upload_intents: {
        Row: {
          id: string;
          user_id: string;
          kind: "schematic" | "image";
          storage_provider: StorageProviderName;
          object_key: string;
          file_name: string;
          max_size: number;
          created_at: string;
          consumed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: "schematic" | "image";
          storage_provider: StorageProviderName;
          object_key: string;
          file_name: string;
          max_size: number;
        };
        Update: { consumed_at?: string | null };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      increment_downloads: { Args: { schematic: string }; Returns: undefined };
      site_stats: {
        Args: Record<string, never>;
        Returns: { schematics: number; downloads: number; creators: number; blocks: number }[];
      };
      category_counts: {
        Args: Record<string, never>;
        Returns: { slug: string; total: number }[];
      };
    };
    Enums: {
      schematic_format: SchematicFormatEnum;
      schematic_status: SchematicStatusEnum;
      report_reason: ReportReasonEnum;
      report_status: ReportStatusEnum;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
