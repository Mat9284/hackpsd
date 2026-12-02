import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Database } from "@/lib/database.types";
import { isSupabaseConfigured } from "@/lib/env";
import type { Material } from "@/lib/schematic/parse";
import { mediaUrl } from "@/lib/storage";
import { getPublicSupabase } from "@/lib/supabase/public";
import {
  PAGE_SIZE,
  SORTS,
  type BrowseParams,
  type OwnerSummary,
  type SchematicCardData,
  type SchematicDetail,
} from "./types";

export const TAGS = {
  all: "schematics",
  one: (slug: string) => `schematic:${slug}`,
  user: (username: string) => `user:${username.toLowerCase()}`,
  categories: "categories",
  comments: (schematicId: string) => `comments:${schematicId}`,
};

type Row = Database["public"]["Tables"]["schematics"]["Row"];
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

const CARD_COLUMNS =
  "id, slug, title, format, mc_version, size_x, size_y, size_z, block_count, download_count, like_count, tags, created_at, status, storage_provider, preview_key, image_keys, category:categories(slug, name), owner:profiles!schematics_owner_id_fkey(id, username, display_name, avatar_url)";

type CardRow = Pick<
  Row,
  | "id" | "slug" | "title" | "format" | "mc_version" | "size_x" | "size_y" | "size_z"
  | "block_count" | "download_count" | "like_count" | "tags" | "created_at" | "status"
  | "storage_provider" | "preview_key" | "image_keys"
> & {
  category: { slug: string; name: string } | null;
  owner: Pick<ProfileRow, "id" | "username" | "display_name" | "avatar_url"> | null;
};

function toOwner(o: CardRow["owner"]): OwnerSummary | null {
  return o ? { id: o.id, username: o.username, displayName: o.display_name, avatarUrl: o.avatar_url } : null;
}

function toCard(r: CardRow): SchematicCardData {
  const cover = r.image_keys?.[0] ?? r.preview_key;
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    format: r.format,
    mcVersion: r.mc_version,
    size: { x: r.size_x, y: r.size_y, z: r.size_z },
    blockCount: r.block_count,
    downloads: r.download_count,
    likes: r.like_count,
    tags: r.tags ?? [],
    category: r.category,
    owner: toOwner(r.owner),
    coverUrl: mediaUrl(cover, r.storage_provider),
    createdAt: r.created_at,
    status: r.status,
  };
}

/** Escape characters with meaning in PostgREST filter strings. */
function clean(s: string | undefined, max = 100) {
  return s?.trim().slice(0, max) || undefined;
}

export async function browseSchematics(params: BrowseParams) {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.all);
  if (!isSupabaseConfigured()) return { items: [], total: 0, page: 1, pageCount: 1 };

  const page = Math.max(1, Math.min(500, Math.floor(params.page ?? 1)));
  const sort = params.sort && params.sort in SORTS ? params.sort : "new";

  let query = getPublicSupabase()
    .from("schematics")
    .select(CARD_COLUMNS, { count: "estimated" })
    .eq("status", "published");

  const q = clean(params.q);
  if (q) query = query.textSearch("search", q, { type: "websearch", config: "simple" });
  const category = clean(params.category, 32);
  if (category) query = query.eq("category_slug", category);
  if (params.format) query = query.eq("format", params.format);
  const version = clean(params.version, 16);
  if (version) query = query.eq("mc_major", version);
  const tag = clean(params.tag, 32)?.toLowerCase();
  if (tag) query = query.contains("tags", [tag]);
  const block = clean(params.block, 64)?.toLowerCase();
  if (block) query = query.contains("block_ids", [block.includes(":") ? block : `minecraft:${block}`]);

  switch (sort) {
    case "popular":
      query = query.order("download_count", { ascending: false });
      break;
    case "liked":
      query = query.order("like_count", { ascending: false });
      break;
    case "big":
      query = query.order("block_count", { ascending: false, nullsFirst: false });
      break;
  }
  query = query.order("created_at", { ascending: false }).order("id");

  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(`Failed to load schematics: ${error.message}`);

  const total = count ?? data.length;
  return {
    items: (data as unknown as CardRow[]).map(toCard),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getSchematic(slug: string): Promise<SchematicDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.all, TAGS.one(slug));
  if (!isSupabaseConfigured()) return null;

  const { data, error } = await getPublicSupabase()
    .from("schematics")
    .select(
      `${CARD_COLUMNS}, description, volume, region_count, data_version, materials, original_author, file_name, file_size, file_sha256, model_key, comment_count, updated_at`,
    )
    .eq("slug", slug)
    .neq("status", "removed")
    .maybeSingle();
  if (error) throw new Error(`Failed to load schematic: ${error.message}`);
  if (!data) return null;

  const r = data as unknown as CardRow & Row;
  return {
    ...toCard(r),
    description: r.description,
    volume: r.volume,
    regionCount: r.region_count,
    dataVersion: r.data_version,
    materials: Array.isArray(r.materials) ? (r.materials as unknown as Material[]) : [],
    originalAuthor: r.original_author,
    fileName: r.file_name,
    fileSize: r.file_size,
    sha256: r.file_sha256,
    imageUrls: (r.image_keys ?? []).map((k) => mediaUrl(k, r.storage_provider)!),
    commentCount: r.comment_count ?? 0,
    previewUrl: mediaUrl(r.preview_key, r.storage_provider),
    modelUrl: mediaUrl(r.model_key, r.storage_provider),
    updatedAt: r.updated_at,
  };
}

export async function getSiteStats() {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.all);
  const empty = { schematics: 0, downloads: 0, creators: 0, blocks: 0 };
  if (!isSupabaseConfigured()) return empty;
  const { data, error } = await getPublicSupabase().rpc("site_stats");
  if (error) throw new Error(`Failed to load stats: ${error.message}`);
  const row = data?.[0];
  return row
    ? {
        schematics: Number(row.schematics),
        downloads: Number(row.downloads),
        creators: Number(row.creators),
        blocks: Number(row.blocks),
      }
    : empty;
}

export interface CategoryWithCount {
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
  total: number;
}

export async function getCategories(): Promise<CategoryWithCount[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.categories, TAGS.all);
  if (!isSupabaseConfigured()) return [];
  const supabase = getPublicSupabase();
  const [cats, counts] = await Promise.all([
    supabase.from("categories").select("*").order("sort_order"),
    supabase.rpc("category_counts"),
  ]);
  if (cats.error) throw new Error(`Failed to load categories: ${cats.error.message}`);
  const totals = new Map((counts.data ?? []).map((c) => [c.slug, Number(c.total)]));
  return cats.data.map((c) => ({
    slug: c.slug,
    name: c.name,
    description: c.description,
    icon: c.icon,
    total: totals.get(c.slug) ?? 0,
  }));
}

export async function getProfileByUsername(username: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.user(username));
  if (!isSupabaseConfigured()) return null;
  const supabase = getPublicSupabase();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio, created_at")
    .eq("username", username)
    .maybeSingle();
  if (error) throw new Error(`Failed to load profile: ${error.message}`);
  if (!profile) return null;

  const { data: rows, error: listError } = await supabase
    .from("schematics")
    .select(CARD_COLUMNS)
    .eq("owner_id", profile.id)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(96);
  if (listError) throw new Error(`Failed to load uploads: ${listError.message}`);

  const items = (rows as unknown as CardRow[]).map(toCard);
  return {
    profile,
    items,
    totals: {
      uploads: items.length,
      downloads: items.reduce((s, i) => s + i.downloads, 0),
      likes: items.reduce((s, i) => s + i.likes, 0),
    },
  };
}

export async function getMoreFromOwner(ownerId: string, excludeId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.all);
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await getPublicSupabase()
    .from("schematics")
    .select(CARD_COLUMNS)
    .eq("owner_id", ownerId)
    .eq("status", "published")
    .neq("id", excludeId)
    .order("download_count", { ascending: false })
    .limit(4);
  if (error) return [];
  return (data as unknown as CardRow[]).map(toCard);
}

export interface CommentData {
  id: string;
  body: string;
  createdAt: string;
  author: OwnerSummary | null;
}

export async function getComments(schematicId: string): Promise<CommentData[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.comments(schematicId));
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await getPublicSupabase()
    .from("comments")
    .select("id, body, created_at, author:profiles!comments_user_id_fkey(id, username, display_name, avatar_url)")
    .eq("schematic_id", schematicId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Failed to load comments: ${error.message}`);
  type Row = { id: string; body: string; created_at: string; author: CardRow["owner"] };
  return (data as unknown as Row[]).map((c) => ({
    id: c.id,
    body: c.body,
    createdAt: c.created_at,
    author: toOwner(c.author),
  }));
}

/** Schematic URLs per sitemap file (Google allows 50,000). */
export const SITEMAP_PAGE_SIZE = 10_000;

export async function getSitemapPageCount() {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.all);
  if (!isSupabaseConfigured()) return 0;
  const { count, error } = await getPublicSupabase()
    .from("schematics")
    .select("id", { count: "exact", head: true })
    .eq("status", "published");
  if (error) throw new Error(`Failed to count schematics: ${error.message}`);
  return Math.ceil((count ?? 0) / SITEMAP_PAGE_SIZE);
}

export async function getSitemapPage(page: number) {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.all);
  if (!isSupabaseConfigured()) return [];
  const supabase = getPublicSupabase();
  const out: { slug: string; updated_at: string }[] = [];
  const start = page * SITEMAP_PAGE_SIZE;
  // PostgREST returns at most 1,000 rows per request.
  for (let from = start; from < start + SITEMAP_PAGE_SIZE; from += 1000) {
    const { data, error } = await supabase
      .from("schematics")
      .select("slug, updated_at")
      .eq("status", "published")
      .order("created_at", { ascending: true })
      .order("id")
      .range(from, Math.min(from + 999, start + SITEMAP_PAGE_SIZE - 1));
    if (error) throw new Error(`Failed to load sitemap: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
