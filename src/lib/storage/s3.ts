import "server-only";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { serverEnv } from "@/lib/env";
import { attachment, StorageObjectTooLargeError, type BucketKind, type StorageBucket } from "./types";

/**
 * Any S3-compatible store: AWS S3, Cloudflare R2, Backblaze B2, MinIO, etc.
 * Set S3_ENDPOINT for non-AWS providers.
 */
let client: S3Client | null = null;

function s3() {
  if (client) return client;
  const env = serverEnv();
  if (!env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
    throw new Error("S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set for STORAGE_PROVIDER=s3");
  }
  client = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    // Presigned PUTs from browsers can't send SDK checksum headers.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

export function s3Bucket(kind: BucketKind): StorageBucket {
  const env = serverEnv();
  const Bucket = kind === "files" ? env.S3_FILES_BUCKET : env.S3_MEDIA_BUCKET;
  if (!Bucket) throw new Error(`S3_${kind === "files" ? "FILES" : "MEDIA"}_BUCKET is not set`);

  return {
    provider: "s3",
    kind,
    async createUploadUrl(key, { contentType, size }) {
      const url = await getSignedUrl(
        s3(),
        new PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: size }),
        { expiresIn: 15 * 60 },
      );
      return { url, method: "PUT", headers: { "content-type": contentType } };
    },
    async createDownloadUrl(key, { fileName, expiresIn }) {
      return getSignedUrl(
        s3(),
        new GetObjectCommand({ Bucket, Key: key, ResponseContentDisposition: attachment(fileName) }),
        { expiresIn },
      );
    },
    publicUrl(key) {
      const base =
        env.S3_MEDIA_PUBLIC_URL ??
        (env.S3_ENDPOINT
          ? `${env.S3_ENDPOINT.replace(/\/$/, "")}/${Bucket}`
          : `https://${Bucket}.s3.${env.S3_REGION}.amazonaws.com`);
      return `${base.replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
    },
    async size(key) {
      try {
        const head = await s3().send(new HeadObjectCommand({ Bucket, Key: key }));
        return head.ContentLength ?? null;
      } catch (err) {
        const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
        if (status === 404 || status === 403) return null;
        throw err;
      }
    },
    async read(key, maxBytes) {
      const res = await s3().send(new GetObjectCommand({ Bucket, Key: key }));
      if ((res.ContentLength ?? 0) > maxBytes) throw new StorageObjectTooLargeError();
      if (!res.Body) throw new Error("S3: empty body");
      return res.Body.transformToByteArray();
    },
    async write(key, body, contentType) {
      await s3().send(
        new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" }),
      );
    },
    async remove(keys) {
      for (let i = 0; i < keys.length; i += 1000) {
        await s3().send(
          new DeleteObjectsCommand({
            Bucket,
            Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
          }),
        );
      }
    },
  };
}
