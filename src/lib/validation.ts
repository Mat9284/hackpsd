import { z } from "zod";
import { MC_VERSION_OPTIONS } from "@/lib/schematic/versions";

export const tagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{0,23}$/, "Tags use letters, numbers and dashes (max 24)");

export const schematicFieldsSchema = z.object({
  title: z.string().trim().min(3, "Title needs at least 3 characters").max(100),
  description: z.string().trim().max(10000).default(""),
  categorySlug: z.string().trim().max(32).nullable().optional(),
  tags: z.array(tagSchema).max(10, "Up to 10 tags").default([]),
  mcVersion: z
    .string()
    .trim()
    .max(16)
    .regex(/^\d+\.\d+(\.\d+)?\+?$/, "Version looks like 1.21 or 1.21.4")
    .nullable()
    .optional(),
  status: z.enum(["published", "unlisted"]).default("published"),
});

export function mcMajor(version: string | null | undefined) {
  if (!version) return null;
  const m = version.match(/^(\d+\.\d+)/);
  return m && MC_VERSION_OPTIONS.includes(m[1]) ? m[1] : (m?.[1] ?? null);
}

export const IMAGE_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
} as const;

export function sniffImage(bytes: Uint8Array): keyof typeof IMAGE_TYPES | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}

export function safeFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "schematic";
  const cleaned = base.replace(/[^a-zA-Z0-9._ -]/g, "_").replace(/\s+/g, "_").slice(-100);
  return cleaned.replace(/^\.+/, "") || "schematic";
}
