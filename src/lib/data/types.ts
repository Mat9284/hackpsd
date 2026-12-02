import type { SchematicFormatEnum, SchematicStatusEnum } from "@/lib/database.types";
import type { Material } from "@/lib/schematic/parse";

export interface OwnerSummary {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface SchematicCardData {
  id: string;
  slug: string;
  title: string;
  format: SchematicFormatEnum;
  mcVersion: string | null;
  size: { x: number; y: number; z: number };
  blockCount: number | null;
  downloads: number;
  likes: number;
  tags: string[];
  category: { slug: string; name: string } | null;
  owner: OwnerSummary | null;
  coverUrl: string | null;
  createdAt: string;
  status: SchematicStatusEnum;
}

export interface SchematicDetail extends SchematicCardData {
  description: string;
  volume: number;
  regionCount: number;
  dataVersion: number | null;
  materials: Material[];
  originalAuthor: string | null;
  fileName: string;
  fileSize: number;
  sha256: string;
  imageUrls: string[];
  previewUrl: string | null;
  modelUrl: string | null;
  commentCount: number;
  updatedAt: string;
}

export const SORTS = {
  new: "Newest",
  popular: "Most downloaded",
  liked: "Most liked",
  big: "Largest",
} as const;
export type SortKey = keyof typeof SORTS;

export interface BrowseParams {
  q?: string;
  category?: string;
  format?: SchematicFormatEnum;
  version?: string;
  tag?: string;
  block?: string;
  sort?: SortKey;
  page?: number;
}

export const PAGE_SIZE = 24;
