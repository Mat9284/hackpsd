import { revalidateTag } from "next/cache";
import { z } from "zod";
import { MAX_IMAGES } from "@/lib/env";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { requireUserId } from "@/lib/auth";
import { TAGS } from "@/lib/data/schematics";
import type { Database } from "@/lib/database.types";
import { formatFromFileName, SchematicError } from "@/lib/schematic/parse";
import { argbToPng } from "@/lib/schematic/png";
import { inspectSchematicFile, sha256Hex } from "@/lib/schematic/server";
import { getBucket, StorageObjectTooLargeError } from "@/lib/storage";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils";
import { mcMajor, schematicFieldsSchema, sniffImage } from "@/lib/validation";

const bodySchema = schematicFieldsSchema.extend({
  intentId: z.string().uuid(),
  imageIntentIds: z.array(z.string().uuid()).max(MAX_IMAGES).default([]),
});

type Intent = Database["public"]["Tables"]["upload_intents"]["Row"];

// Large schematics take a few seconds to verify, count and turn into a 3D model.
export const maxDuration = 60;
const INTENT_TTL_MS = 2 * 60 * 60 * 1000;

/**
 * Step 2 of an upload: the file is in storage. Re-read it, validate and parse
 * it on the server, then publish. Nothing the browser says about the file's
 * contents is trusted.
 */
export const POST = handle(async (request: Request) => {
  const userId = await requireUserId();
  if (!userId) throw new HttpError(401, "Sign in to upload");
  const body = await parseBody(request, bodySchema);
  const admin = getAdminSupabase();

  const ids = [body.intentId, ...body.imageIntentIds];
  if (new Set(ids).size !== ids.length) throw new HttpError(400, "Duplicate upload ids");
  const { data: intents, error: intentError } = await admin
    .from("upload_intents")
    .select("*")
    .in("id", ids)
    .eq("user_id", userId)
    .is("consumed_at", null);
  if (intentError) throw new Error(intentError.message);

  const byId = new Map((intents ?? []).map((i) => [i.id, i as Intent]));
  const fresh = (i: Intent | undefined) => i && Date.now() - new Date(i.created_at).getTime() < INTENT_TTL_MS;
  const fileIntent = byId.get(body.intentId);
  if (!fresh(fileIntent) || fileIntent!.kind !== "schematic") {
    throw new HttpError(400, "Upload expired or not found. Please upload the file again.");
  }
  const imageIntents = body.imageIntentIds.map((id) => byId.get(id));
  if (imageIntents.some((i) => !fresh(i) || i!.kind !== "image")) {
    throw new HttpError(400, "A screenshot upload expired. Please add it again.");
  }

  // ---- Validate the schematic file -------------------------------------
  const intent = fileIntent!;
  const files = getBucket("files", intent.storage_provider);
  const format = formatFromFileName(intent.file_name);
  if (!format) throw new HttpError(400, "Unsupported file type");

  const size = await files.size(intent.object_key);
  if (size === null) throw new HttpError(400, "The file never finished uploading. Please try again.");

  let bytes: Uint8Array;
  try {
    bytes = await files.read(intent.object_key, intent.max_size);
  } catch (err) {
    if (err instanceof StorageObjectTooLargeError) {
      await files.remove([intent.object_key]).catch(() => {});
      throw new HttpError(413, "File is too large");
    }
    throw err;
  }

  const sha256 = sha256Hex(bytes);
  const { data: duplicate } = await admin
    .from("schematics")
    .select("slug, status")
    .eq("file_sha256", sha256)
    .maybeSingle();
  if (duplicate) {
    await files.remove([intent.object_key]).catch(() => {});
    throw new HttpError(409, "This exact file has already been uploaded.", {
      slug: duplicate.status === "removed" ? null : duplicate.slug,
    });
  }

  let inspected;
  try {
    inspected = inspectSchematicFile(bytes, format);
  } catch (err) {
    if (err instanceof SchematicError) {
      await files.remove([intent.object_key]).catch(() => {});
      throw new HttpError(422, err.message);
    }
    throw err;
  }
  const { info, model } = inspected;
  if (info.volume === 0) {
    await files.remove([intent.object_key]).catch(() => {});
    throw new HttpError(422, "This schematic is empty");
  }

  // ---- Validate screenshots ---------------------------------------------
  const media = getBucket("media", intent.storage_provider);
  const imageKeys: string[] = [];
  for (const img of imageIntents as Intent[]) {
    const imgBucket = getBucket("media", img.storage_provider);
    const head = await imgBucket.read(img.object_key, img.max_size).catch(() => null);
    if (!head || !sniffImage(head.subarray(0, 16))) {
      await imgBucket.remove([img.object_key]).catch(() => {});
      throw new HttpError(422, "One of the screenshots isn't a valid PNG, JPEG or WebP image");
    }
    imageKeys.push(img.object_key);
  }

  // ---- Publish ------------------------------------------------------------
  const id = crypto.randomUUID();
  const slug = `${slugify(body.title) || "schematic"}-${id.slice(0, 6)}`;

  let previewKey: string | null = null;
  if (info.preview) {
    previewKey = `previews/${id}.png`;
    try {
      await media.write(previewKey, argbToPng(info.preview.width, info.preview.height, info.preview.argb), "image/png");
    } catch (err) {
      console.error("Preview upload failed", err);
      previewKey = null;
    }
  }

  let modelKey: string | null = null;
  if (model) {
    modelKey = `models/${id}.bpv`;
    try {
      await media.write(modelKey, model, "application/octet-stream");
    } catch (err) {
      console.error("3D model upload failed", err);
      modelKey = null;
    }
  }

  const mcVersion = body.mcVersion || info.mcVersion;
  const { error: insertError } = await admin.from("schematics").insert({
    id,
    slug,
    owner_id: userId,
    title: body.title,
    description: body.description,
    category_slug: body.categorySlug || null,
    tags: [...new Set(body.tags)],
    status: body.status,
    format: info.format,
    mc_version: mcVersion,
    mc_major: mcMajor(mcVersion),
    data_version: info.dataVersion,
    size_x: info.size.x,
    size_y: info.size.y,
    size_z: info.size.z,
    volume: info.volume,
    block_count: info.blockCount,
    region_count: info.regionCount,
    materials: info.materials.slice(0, 2000) as unknown as Database["public"]["Tables"]["schematics"]["Insert"]["materials"],
    block_ids: info.materials.map((m) => m.id).slice(0, 2000),
    original_author: info.author,
    storage_provider: intent.storage_provider,
    file_key: intent.object_key,
    file_name: intent.file_name,
    file_size: bytes.byteLength,
    file_sha256: sha256,
    preview_key: previewKey,
    model_key: modelKey,
    image_keys: imageKeys,
  });
  if (insertError) {
    const generated = [previewKey, modelKey].filter((k): k is string => Boolean(k));
    if (generated.length) await media.remove(generated).catch(() => {});
    if (insertError.code === "23503") throw new HttpError(400, "Unknown category");
    if (insertError.code === "23505") throw new HttpError(409, "This file has already been uploaded.");
    throw new Error(`Insert failed: ${insertError.message}`);
  }

  await admin
    .from("upload_intents")
    .update({ consumed_at: new Date().toISOString() })
    .in("id", ids);

  const { data: owner } = await admin.from("profiles").select("username").eq("id", userId).single();
  revalidateTag(TAGS.all, "max");
  if (owner) revalidateTag(TAGS.user(owner.username), { expire: 0 });

  return json({ id, slug }, 201);
});
