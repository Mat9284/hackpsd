import "server-only";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { isGzip } from "./decompress";
import { parseSchematic, SchematicError, type SchematicFormat } from "./parse";

/** Hard cap on decompressed size: guards against gzip bombs. */
export const MAX_DECOMPRESSED_BYTES = 256 * 1024 * 1024;

export function sha256Hex(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function gunzipOnServer(bytes: Uint8Array) {
  if (!isGzip(bytes)) return bytes;
  try {
    return new Uint8Array(gunzipSync(bytes, { maxOutputLength: MAX_DECOMPRESSED_BYTES }));
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ERR_BUFFER_TOO_LARGE" || (err as Error).name === "RangeError") {
      throw new SchematicError("Schematic is too large once decompressed");
    }
    throw new SchematicError("File is not valid gzip data");
  }
}

export function inspectSchematicFile(bytes: Uint8Array, format: SchematicFormat) {
  return parseSchematic(gunzipOnServer(bytes), format);
}
