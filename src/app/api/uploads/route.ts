import { z } from "zod";
import { MAX_IMAGE_BYTES, maxUploadBytes, serverEnv } from "@/lib/env";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { requireUserId } from "@/lib/auth";
import { formatFromFileName } from "@/lib/schematic/parse";
import { activeProvider, getBucket } from "@/lib/storage";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { IMAGE_TYPES, safeFileName } from "@/lib/validation";

const bodySchema = z.object({
  kind: z.enum(["schematic", "image"]),
  fileName: z.string().min(1).max(255),
  size: z.number().int().positive(),
  contentType: z.string().max(100).optional(),
});

/**
 * Step 1 of an upload: hand the browser a short-lived signed URL so the file
 * goes straight to storage, and record the intent for the finalize step.
 */
export const POST = handle(async (request: Request) => {
  const userId = await requireUserId();
  if (!userId) throw new HttpError(401, "Sign in to upload");
  const body = await parseBody(request, bodySchema);

  let key: string;
  let contentType: string;
  let maxSize: number;
  const id = crypto.randomUUID();

  if (body.kind === "schematic") {
    if (!formatFromFileName(body.fileName)) {
      throw new HttpError(400, "Supported formats: .litematic, .schem, .schematic, .nbt");
    }
    maxSize = maxUploadBytes();
    contentType = "application/octet-stream";
    key = `${userId}/${id}/${safeFileName(body.fileName)}`;
  } else {
    const type = body.contentType as keyof typeof IMAGE_TYPES | undefined;
    if (!type || !(type in IMAGE_TYPES)) throw new HttpError(400, "Screenshots must be PNG, JPEG or WebP");
    maxSize = MAX_IMAGE_BYTES;
    contentType = type;
    key = `uploads/${userId}/${id}.${IMAGE_TYPES[type]}`;
  }
  if (body.size > maxSize) {
    throw new HttpError(413, `File is too large (max ${Math.round(maxSize / 1024 / 1024)} MB)`);
  }

  const admin = getAdminSupabase();
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("upload_intents")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  if ((count ?? 0) >= serverEnv().UPLOADS_PER_HOUR) {
    throw new HttpError(429, "Upload limit reached. Try again in a little while.");
  }

  const provider = activeProvider();
  const upload = await getBucket(body.kind === "schematic" ? "files" : "media", provider).createUploadUrl(key, {
    contentType,
    size: body.size,
  });

  const { data, error } = await admin
    .from("upload_intents")
    .insert({
      user_id: userId,
      kind: body.kind,
      storage_provider: provider,
      object_key: key,
      file_name: body.fileName.slice(0, 255),
      max_size: maxSize,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Failed to record upload intent: ${error.message}`);

  return json({ intentId: data.id, upload });
});
