import "server-only";
import type { StorageProviderName } from "@/lib/database.types";
import { serverEnv } from "@/lib/env";
import { azureBucket } from "./azure";
import { s3Bucket } from "./s3";
import { supabaseBucket } from "./supabase";
import type { BucketKind, StorageBucket } from "./types";

export type { BucketKind, StorageBucket, SignedUpload } from "./types";
export { StorageObjectTooLargeError } from "./types";

const cache = new Map<string, StorageBucket>();

/**
 * Get a storage bucket. New uploads use STORAGE_PROVIDER; existing rows pass
 * their recorded provider so files keep working after a migration.
 */
export function getBucket(kind: BucketKind, provider?: StorageProviderName): StorageBucket {
  const name = provider ?? activeProvider();
  const id = `${name}:${kind}`;
  let bucket = cache.get(id);
  if (!bucket) {
    bucket = name === "s3" ? s3Bucket(kind) : name === "azure" ? azureBucket(kind) : supabaseBucket(kind);
    cache.set(id, bucket);
  }
  return bucket;
}

export function activeProvider(): StorageProviderName {
  return serverEnv().STORAGE_PROVIDER;
}

/** Public URL for a media key (screenshots, thumbnails). */
export function mediaUrl(key: string | null | undefined, provider: StorageProviderName) {
  return key ? getBucket("media", provider).publicUrl(key) : null;
}
