"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import { getViewer, requireUserId } from "@/lib/auth";
import { TAGS } from "@/lib/data/schematics";
import { getBucket } from "@/lib/storage";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import { mcMajor, schematicFieldsSchema } from "@/lib/validation";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const uuid = z.string().uuid();

export async function toggleLike(schematicId: string, slug: string, like: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(schematicId).success) return { ok: false, error: "Invalid schematic" };
  const userId = await requireUserId();
  if (!userId) return { ok: false, error: "Sign in to like schematics" };
  const supabase = await getServerSupabase();
  const { error } = like
    ? await supabase.from("likes").upsert({ user_id: userId, schematic_id: schematicId }, { ignoreDuplicates: true })
    : await supabase.from("likes").delete().eq("user_id", userId).eq("schematic_id", schematicId);
  if (error) return { ok: false, error: "Couldn't save your like" };
  updateTag(TAGS.one(slug));
  return { ok: true };
}

/** Whether the signed-in user liked a schematic (used behind Suspense). */
export async function hasLiked(schematicId: string) {
  const userId = await requireUserId();
  if (!userId) return false;
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("likes")
    .select("schematic_id")
    .eq("user_id", userId)
    .eq("schematic_id", schematicId)
    .maybeSingle();
  return Boolean(data);
}

export async function updateSchematic(
  schematicId: string,
  input: z.input<typeof schematicFieldsSchema>,
): Promise<ActionResult> {
  if (!uuid.safeParse(schematicId).success) return { ok: false, error: "Invalid schematic" };
  const parsed = schematicFieldsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in first" };

  const v = parsed.data;
  // RLS + column grants ensure only the owner can change these fields.
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("schematics")
    .update({
      title: v.title,
      description: v.description,
      category_slug: v.categorySlug || null,
      tags: [...new Set(v.tags)],
      mc_version: v.mcVersion || null,
      mc_major: mcMajor(v.mcVersion),
      status: v.status,
    })
    .eq("id", schematicId)
    .eq("owner_id", viewer.id)
    .select("slug")
    .maybeSingle();
  if (error) return { ok: false, error: error.code === "23503" ? "Unknown category" : "Couldn't save changes" };
  if (!data) return { ok: false, error: "Schematic not found" };

  updateTag(TAGS.all);
  updateTag(TAGS.one(data.slug));
  updateTag(TAGS.user(viewer.username));
  return { ok: true, message: "Saved" };
}

export async function deleteSchematic(schematicId: string): Promise<ActionResult> {
  if (!uuid.safeParse(schematicId).success) return { ok: false, error: "Invalid schematic" };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in first" };

  const admin = getAdminSupabase();
  const { data: row } = await admin
    .from("schematics")
    .select("id, slug, owner_id, storage_provider, file_key, preview_key, model_key, image_keys")
    .eq("id", schematicId)
    .maybeSingle();
  if (!row || (row.owner_id !== viewer.id && !viewer.isAdmin)) {
    return { ok: false, error: "Schematic not found" };
  }

  const { error } = await admin.from("schematics").delete().eq("id", row.id);
  if (error) return { ok: false, error: "Couldn't delete the schematic" };

  // Storage cleanup is best-effort; the row is already gone.
  await Promise.allSettled([
    getBucket("files", row.storage_provider).remove([row.file_key]),
    getBucket("media", row.storage_provider).remove(
      [row.preview_key, row.model_key, ...row.image_keys].filter((k): k is string => Boolean(k)),
    ),
  ]);

  updateTag(TAGS.all);
  updateTag(TAGS.one(row.slug));
  updateTag(TAGS.user(viewer.username));
  return { ok: true };
}

const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,24}$/, "Usernames are 3–24 letters, numbers or underscores"),
  displayName: z.string().trim().max(48).optional().default(""),
  bio: z.string().trim().max(500).optional().default(""),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .refine((s) => s === "" || /^https:\/\//.test(s), "Avatar must be an https:// URL")
    .optional()
    .default(""),
});

export async function updateProfile(input: z.input<typeof profileSchema>): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in first" };

  const p = parsed.data;
  const supabase = await getServerSupabase();
  const { error } = await supabase
    .from("profiles")
    .update({
      username: p.username,
      display_name: p.displayName || null,
      bio: p.bio || null,
      avatar_url: p.avatarUrl || null,
    })
    .eq("id", viewer.id);
  if (error) {
    return { ok: false, error: error.code === "23505" ? "That username is taken" : "Couldn't save your profile" };
  }
  updateTag(TAGS.user(viewer.username));
  updateTag(TAGS.user(p.username));
  updateTag(TAGS.all);
  return { ok: true, message: "Profile saved" };
}

export async function signOut() {
  const supabase = await getServerSupabase();
  await supabase.auth.signOut();
  redirect("/");
}
