import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { StorageObjectTooLargeError, type BucketKind, type StorageBucket } from "./types";

const BUCKETS: Record<BucketKind, string> = { files: "schematics", media: "media" };

export function supabaseBucket(kind: BucketKind): StorageBucket {
  const bucket = BUCKETS[kind];
  const api = () => getAdminSupabase().storage.from(bucket);

  return {
    provider: "supabase",
    kind,
    async createUploadUrl(key, { contentType }) {
      const { data, error } = await api().createSignedUploadUrl(key);
      if (error) throw new Error(`Supabase storage: ${error.message}`);
      return { url: data.signedUrl, method: "PUT", headers: { "content-type": contentType } };
    },
    async createDownloadUrl(key, { fileName, expiresIn }) {
      const { data, error } = await api().createSignedUrl(key, expiresIn, { download: fileName });
      if (error) throw new Error(`Supabase storage: ${error.message}`);
      return data.signedUrl;
    },
    publicUrl(key) {
      return `${publicEnv.supabaseUrl}/storage/v1/object/public/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
    },
    async size(key) {
      const { data, error } = await api().info(key);
      if (error || !data) return null;
      return typeof data.size === "number" ? data.size : null;
    },
    async read(key, maxBytes) {
      const { data, error } = await api().download(key);
      if (error || !data) throw new Error(`Supabase storage: ${error?.message ?? "not found"}`);
      if (data.size > maxBytes) throw new StorageObjectTooLargeError();
      return new Uint8Array(await data.arrayBuffer());
    },
    async write(key, body, contentType) {
      const { error } = await api().upload(key, body, { contentType, upsert: true, cacheControl: "31536000" });
      if (error) throw new Error(`Supabase storage: ${error.message}`);
    },
    async remove(keys) {
      if (keys.length === 0) return;
      const { error } = await api().remove(keys);
      if (error) throw new Error(`Supabase storage: ${error.message}`);
    },
  };
}
