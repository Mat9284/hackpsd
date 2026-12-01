import "server-only";
import {
  BlobSASPermissions,
  BlobServiceClient,
  generateBlobSASQueryParameters,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { serverEnv } from "@/lib/env";
import { attachment, StorageObjectTooLargeError, type BucketKind, type StorageBucket } from "./types";

let service: { client: BlobServiceClient; credential: StorageSharedKeyCredential } | null = null;

function azure() {
  if (service) return service;
  const env = serverEnv();
  if (!env.AZURE_STORAGE_ACCOUNT || !env.AZURE_STORAGE_KEY) {
    throw new Error("AZURE_STORAGE_ACCOUNT and AZURE_STORAGE_KEY must be set for STORAGE_PROVIDER=azure");
  }
  const credential = new StorageSharedKeyCredential(env.AZURE_STORAGE_ACCOUNT, env.AZURE_STORAGE_KEY);
  const endpoint = env.AZURE_STORAGE_ENDPOINT ?? `https://${env.AZURE_STORAGE_ACCOUNT}.blob.core.windows.net`;
  service = { client: new BlobServiceClient(endpoint, credential), credential };
  return service;
}

export function azureBucket(kind: BucketKind): StorageBucket {
  const env = serverEnv();
  const containerName = kind === "files" ? env.AZURE_FILES_CONTAINER : env.AZURE_MEDIA_CONTAINER;
  const container = () => azure().client.getContainerClient(containerName);

  function sas(key: string, permissions: string, seconds: number, extra: { contentDisposition?: string } = {}) {
    const startsOn = new Date(Date.now() - 60_000);
    const expiresOn = new Date(Date.now() + seconds * 1000);
    return generateBlobSASQueryParameters(
      {
        containerName,
        blobName: key,
        permissions: BlobSASPermissions.parse(permissions),
        startsOn,
        expiresOn,
        ...extra,
      },
      azure().credential,
    ).toString();
  }

  return {
    provider: "azure",
    kind,
    async createUploadUrl(key, { contentType }) {
      const blob = container().getBlockBlobClient(key);
      return {
        url: `${blob.url}?${sas(key, "cw", 15 * 60)}`,
        method: "PUT",
        headers: { "content-type": contentType, "x-ms-blob-type": "BlockBlob" },
      };
    },
    async createDownloadUrl(key, { fileName, expiresIn }) {
      const blob = container().getBlockBlobClient(key);
      return `${blob.url}?${sas(key, "r", expiresIn, { contentDisposition: attachment(fileName) })}`;
    },
    publicUrl(key) {
      const base = env.AZURE_MEDIA_PUBLIC_URL ?? container().url;
      return `${base.replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
    },
    async size(key) {
      try {
        const props = await container().getBlockBlobClient(key).getProperties();
        return props.contentLength ?? null;
      } catch (err) {
        if ((err as { statusCode?: number }).statusCode === 404) return null;
        throw err;
      }
    },
    async read(key, maxBytes) {
      const blob = container().getBlockBlobClient(key);
      const props = await blob.getProperties();
      if ((props.contentLength ?? 0) > maxBytes) throw new StorageObjectTooLargeError();
      return new Uint8Array(await blob.downloadToBuffer());
    },
    async write(key, body, contentType) {
      await container()
        .getBlockBlobClient(key)
        .uploadData(body, { blobHTTPHeaders: { blobContentType: contentType, blobCacheControl: "public, max-age=31536000, immutable" } });
    },
    async remove(keys) {
      await Promise.all(keys.map((k) => container().getBlockBlobClient(k).deleteIfExists()));
    },
  };
}
