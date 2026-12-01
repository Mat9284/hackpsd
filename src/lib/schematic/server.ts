import "server-only";
import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { isGzip } from "./decompress";
import { infoFromRoot, readSchematicRoot, SchematicError, type SchematicFormat } from "./parse";
import { buildVoxelModel, encodeVoxelModel } from "./voxels";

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

/** Parse a schematic and build its gzipped 3D model (null if too large or unsupported). */
export function inspectSchematicFile(bytes: Uint8Array, format: SchematicFormat) {
  const { root } = readSchematicRoot(gunzipOnServer(bytes), format);
  const info = infoFromRoot(root, format);
  let model: Uint8Array | null = null;
  try {
    const voxels = buildVoxelModel(root, format);
    if (voxels && voxels.data.length > 0) model = new Uint8Array(gzipSync(encodeVoxelModel(voxels), { level: 9 }));
  } catch (err) {
    // A model is a nice-to-have: never block publishing on it.
    console.error("3D model generation failed", err);
  }
  return { info, model };
}
