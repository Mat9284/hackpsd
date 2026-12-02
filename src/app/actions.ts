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

/* ------------------------------ comments ------------------------------ */

const commentSchema = z.string().trim().min(1, "Write something first").max(2000, "Comments are limited to 2,000 characters");

export async function addComment(schematicId: string, body: string): Promise<ActionResult> {
  if (!uuid.safeParse(schematicId).success) return { ok: false, error: "Invalid schematic" };
  const parsed = commentSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const userId = await requireUserId();
  if (!userId) return { ok: false, error: "Sign in to comment" };

  const supabase = await getServerSupabase();
  const { error } = await supabase.from("comments").insert({ schematic_id: schematicId, user_id: userId, body: parsed.data });
  if (error) {
    if (error.hint === "rate_limited") return { ok: false, error: error.message };
    return { ok: false, error: "Couldn't post your comment" };
  }
  updateTag(TAGS.comments(schematicId));
  return { ok: true, message: "Comment posted" };
}

export async function deleteComment(commentId: string, schematicId: string): Promise<ActionResult> {
  if (!uuid.safeParse(commentId).success || !uuid.safeParse(schematicId).success) {
    return { ok: false, error: "Invalid comment" };
  }
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in first" };

  // Authors delete through RLS; admins (and the schematic's owner) via the service role.
  const admin = getAdminSupabase();
  const { data: row } = await admin
    .from("comments")
    .select("id, user_id, schematic:schematics!comments_schematic_id_fkey(owner_id)")
    .eq("id", commentId)
    .eq("schematic_id", schematicId)
    .maybeSingle();
  if (!row) return { ok: false, error: "Comment not found" };
  const schematicOwner = (row.schematic as unknown as { owner_id: string } | null)?.owner_id;
  if (row.user_id !== viewer.id && schematicOwner !== viewer.id && !viewer.isAdmin) {
    return { ok: false, error: "You can't delete this comment" };
  }
  const { error } = await admin.from("comments").delete().eq("id", commentId);
  if (error) return { ok: false, error: "Couldn't delete the comment" };
  updateTag(TAGS.comments(schematicId));
  return { ok: true };
}

/* ------------------------------ reports ------------------------------- */

const reportSchema = z.object({
  schematicId: z.string().uuid(),
  commentId: z.string().uuid().nullable().optional(),
  reason: z.enum(["stolen", "broken", "inappropriate", "spam", "other"]),
  details: z.string().trim().max(1000).default(""),
});

export async function reportContent(input: z.input<typeof reportSchema>): Promise<ActionResult> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const userId = await requireUserId();
  if (!userId) return { ok: false, error: "Sign in to report" };
  const r = parsed.data;
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("reports").insert({
    schematic_id: r.schematicId,
    comment_id: r.commentId ?? null,
    reporter_id: userId,
    reason: r.reason,
    details: r.details,
  });
  if (error) {
    if (error.code === "23505") return { ok: true, message: "You've already reported this. We'll take a look." };
    return { ok: false, error: "Couldn't send your report" };
  }
  return { ok: true, message: "Thanks, a moderator will review it." };
}

/* ----------------------------- moderation ----------------------------- */

const MODERATION_ACTIONS = ["dismiss", "keep", "unlist", "remove", "delete_comment"] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

export async function moderateReport(reportId: string, action: ModerationAction): Promise<ActionResult> {
  if (!uuid.safeParse(reportId).success || !MODERATION_ACTIONS.includes(action)) {
    return { ok: false, error: "Invalid request" };
  }
  const viewer = await getViewer();
  if (!viewer?.isAdmin) return { ok: false, error: "Admins only" };

  const admin = getAdminSupabase();
  const { data: report } = await admin
    .from("reports")
    .select("id, schematic_id, comment_id, schematic:schematics!reports_schematic_id_fkey(slug, owner:profiles!schematics_owner_id_fkey(username))")
    .eq("id", reportId)
    .maybeSingle();
  if (!report) return { ok: false, error: "Report not found" };
  const target = report.schematic as unknown as { slug: string; owner: { username: string } | null } | null;

  if (action === "unlist" || action === "remove") {
    const { error } = await admin
      .from("schematics")
      .update({ status: action === "unlist" ? "unlisted" : "removed" })
      .eq("id", report.schematic_id);
    if (error) return { ok: false, error: "Couldn't update the schematic" };
  }
  if (action === "delete_comment") {
    if (!report.comment_id) return { ok: false, error: "This report isn't about a comment" };
    await admin.from("comments").delete().eq("id", report.comment_id);
    updateTag(TAGS.comments(report.schematic_id));
  }

  // Close this report, and every other open report on the same item.
  let close = admin
    .from("reports")
    .update({ status: action === "dismiss" ? "dismissed" : "resolved", resolved_by: viewer.id, resolved_at: new Date().toISOString() })
    .eq("schematic_id", report.schematic_id)
    .eq("status", "open");
  if (action !== "remove") {
    close = report.comment_id ? close.eq("comment_id", report.comment_id) : close.is("comment_id", null);
  }
  const { error } = await close;
  if (error) return { ok: false, error: "Couldn't close the report" };

  updateTag(TAGS.all);
  if (target) {
    updateTag(TAGS.one(target.slug));
    if (target.owner) updateTag(TAGS.user(target.owner.username));
  }
  return { ok: true, message: "Done" };
}
