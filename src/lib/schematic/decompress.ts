/**
 * Browser-side decompression (Node uses zlib in `server.ts`).
 * Schematic files are gzip-compressed NBT; a few tools write raw NBT.
 */

export function isGzip(bytes: Uint8Array) {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export class DecompressedTooLargeError extends Error {
  constructor(limit: number) {
    super(`Decompressed schematic is larger than ${Math.round(limit / 1024 / 1024)} MB`);
    this.name = "DecompressedTooLargeError";
  }
}

export async function gunzipInBrowser(bytes: Uint8Array, maxBytes: number) {
  if (!isGzip(bytes)) {
    if (bytes.length > maxBytes) throw new DecompressedTooLargeError(maxBytes);
    return bytes;
  }
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new DecompressedTooLargeError(maxBytes);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}
