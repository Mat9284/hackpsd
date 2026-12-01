import type { StorageProviderName } from "@/lib/database.types";

/** "files" = private schematic files, "media" = public screenshots/thumbnails. */
export type BucketKind = "files" | "media";

export interface SignedUpload {
  url: string;
  method: "PUT";
  /** Headers the browser must send with the PUT. */
  headers: Record<string, string>;
}

export interface StorageBucket {
  readonly provider: StorageProviderName;
  readonly kind: BucketKind;
  /** Pre-signed URL the browser uploads to directly (bypasses our server). */
  createUploadUrl(key: string, opts: { contentType: string; size: number }): Promise<SignedUpload>;
  /** Short-lived download URL; sets Content-Disposition to `fileName`. */
  createDownloadUrl(key: string, opts: { fileName: string; expiresIn: number }): Promise<string>;
  /** Stable public URL (media bucket only). */
  publicUrl(key: string): string;
  /** Object size in bytes, or null when it doesn't exist. */
  size(key: string): Promise<number | null>;
  /** Read a whole object (reject if larger than `maxBytes`). */
  read(key: string, maxBytes: number): Promise<Uint8Array>;
  write(key: string, body: Uint8Array, contentType: string): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

export class StorageObjectTooLargeError extends Error {
  constructor() {
    super("Stored object is larger than allowed");
    this.name = "StorageObjectTooLargeError";
  }
}

export function attachment(fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
