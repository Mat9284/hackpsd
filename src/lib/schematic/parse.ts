import {
  getCompound,
  getList,
  getNumber,
  getString,
  isCompound,
  LongArrayView,
  NbtError,
  readNbt,
  type NbtCompound,
  type NbtValue,
} from "./nbt";
import { mcVersionFromDataVersion } from "./versions";

export const SCHEMATIC_FORMATS = ["litematic", "schem", "schematic", "nbt"] as const;
export type SchematicFormat = (typeof SCHEMATIC_FORMATS)[number];

export const FORMAT_LABELS: Record<SchematicFormat, string> = {
  litematic: "Litematica",
  schem: "Sponge / WorldEdit",
  schematic: "MCEdit (legacy)",
  nbt: "Structure Block",
};

export interface Material {
  id: string;
  count: number;
}

export interface SchematicInfo {
  format: SchematicFormat;
  name: string | null;
  author: string | null;
  description: string | null;
  size: { x: number; y: number; z: number };
  volume: number;
  /** Non-air blocks. Null when the file does not let us count them. */
  blockCount: number | null;
  regionCount: number;
  dataVersion: number | null;
  mcVersion: string | null;
  createdAt: string | null;
  /** Non-air blocks by id, most common first. Empty if not countable. */
  materials: Material[];
  /** Embedded thumbnail (Litematica only), ARGB pixels. */
  preview: { width: number; height: number; argb: Int32Array } | null;
}

export class SchematicError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchematicError";
  }
}

/** Above this many cells we skip per-block counting to bound CPU time. */
export const AIR_IDS = new Set(["minecraft:air", "minecraft:cave_air", "minecraft:void_air"]);

export const MAX_COUNTED_VOLUME = 256 * 1024 * 1024;

const AIR = AIR_IDS;

export function formatFromFileName(fileName: string): SchematicFormat | null {
  const ext = fileName.toLowerCase().split(".").pop();
  return (SCHEMATIC_FORMATS as readonly string[]).includes(ext ?? "")
    ? (ext as SchematicFormat)
    : null;
}

/**
 * Parse decompressed NBT bytes of a schematic file.
 * `hint` (usually from the file extension) is checked against the content.
 */
export function parseSchematic(
  bytes: Uint8Array,
  hint?: SchematicFormat | null,
): SchematicInfo {
  const { root, format } = readSchematicRoot(bytes, hint);
  return infoFromRoot(root, format);
}

/** Decode the NBT and work out which format it is (checked against `hint`). */
export function readSchematicRoot(
  bytes: Uint8Array,
  hint?: SchematicFormat | null,
): { root: NbtCompound; format: SchematicFormat } {
  let root: NbtCompound;
  try {
    root = readNbt(bytes).value;
  } catch (err) {
    if (err instanceof NbtError) {
      throw new SchematicError(`Not a valid schematic file: ${err.message}`);
    }
    throw err;
  }

  const format = detectFormat(root);
  if (!format) {
    throw new SchematicError("Unrecognised schematic layout");
  }
  if (hint && hint !== format) {
    throw new SchematicError(
      `File extension says .${hint} but the content looks like .${format}`,
    );
  }
  return { root, format };
}

export function infoFromRoot(root: NbtCompound, format: SchematicFormat): SchematicInfo {
  switch (format) {
    case "litematic":
      return parseLitematic(root);
    case "schem":
      return parseSponge(root);
    case "schematic":
      return parseMcedit(root);
    case "nbt":
      return parseStructure(root);
  }
}

export function detectFormat(root: NbtCompound): SchematicFormat | null {
  if (getCompound(root, "Regions") && getCompound(root, "Metadata")) return "litematic";
  if (getCompound(root, "Schematic")) return "schem"; // Sponge v3
  if (root.Width !== undefined && (root.BlockData instanceof Uint8Array || getCompound(root, "Palette")))
    return "schem"; // Sponge v1/v2
  if (root.Blocks instanceof Uint8Array && root.Width !== undefined) return "schematic";
  if (getList(root, "size") && getList(root, "blocks")) return "nbt";
  return null;
}

/* ------------------------------ helpers ------------------------------ */

export function blockId(state: string) {
  const i = state.indexOf("[");
  const id = (i === -1 ? state : state.slice(0, i)).trim();
  return id.includes(":") ? id : `minecraft:${id}`;
}

class MaterialCounter {
  private counts = new Map<string, number>();

  add(id: string, n: number) {
    if (n <= 0 || AIR.has(id)) return;
    this.counts.set(id, (this.counts.get(id) ?? 0) + n);
  }

  get total() {
    let t = 0;
    for (const n of this.counts.values()) t += n;
    return t;
  }

  list(): Material[] {
    return [...this.counts.entries()]
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  }
}

function abs3(v: NbtCompound | undefined) {
  return {
    x: Math.abs(getNumber(v, "x") ?? 0),
    y: Math.abs(getNumber(v, "y") ?? 0),
    z: Math.abs(getNumber(v, "z") ?? 0),
  };
}

function timestamp(ms: number | undefined) {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return null;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function nonEmpty(s: string | undefined) {
  const t = s?.trim();
  return t ? t : null;
}

/* ----------------------------- Litematica ---------------------------- */

function parseLitematic(root: NbtCompound): SchematicInfo {
  const meta = getCompound(root, "Metadata");
  const regions = getCompound(root, "Regions") ?? {};
  const dataVersion = getNumber(root, "MinecraftDataVersion") ?? null;
  const size = abs3(getCompound(meta, "EnclosingSize"));
  const counter = new MaterialCounter();
  let countable = true;
  let countedVolume = 0;

  for (const region of Object.values(regions)) {
    if (!isCompound(region)) continue;
    const rs = abs3(getCompound(region, "Size"));
    const volume = rs.x * rs.y * rs.z;
    const palette = (getList(region, "BlockStatePalette") ?? []).map((p) =>
      blockId(isCompound(p) ? (getString(p, "Name") ?? "minecraft:air") : "minecraft:air"),
    );
    const states = region.BlockStates;
    countedVolume += volume;

    if (
      !countable ||
      countedVolume > MAX_COUNTED_VOLUME ||
      !(states instanceof LongArrayView) ||
      palette.length === 0
    ) {
      countable = false;
      continue;
    }

    const bits = Math.max(2, 32 - Math.clz32(palette.length - 1));
    if (states.length * 64 < volume * bits) {
      throw new SchematicError("Litematica region block data is truncated");
    }
    const counts = countPacked(states, bits, volume, palette.length);
    counts.forEach((n, i) => counter.add(palette[i], n));
  }

  const preview = meta?.PreviewImageData;
  let previewOut: SchematicInfo["preview"] = null;
  if (preview instanceof Int32Array && preview.length > 0) {
    const side = Math.round(Math.sqrt(preview.length));
    if (side * side === preview.length && side <= 1024) {
      previewOut = { width: side, height: side, argb: preview };
    }
  }

  const regionCount = getNumber(meta, "RegionCount") ?? Object.keys(regions).length;
  const volume = getNumber(meta, "TotalVolume") ?? size.x * size.y * size.z;

  return {
    format: "litematic",
    name: nonEmpty(getString(meta, "Name")),
    author: nonEmpty(getString(meta, "Author")),
    description: nonEmpty(getString(meta, "Description")),
    size,
    volume,
    blockCount: countable ? counter.total : (getNumber(meta, "TotalBlocks") ?? null),
    regionCount,
    dataVersion,
    mcVersion: mcVersionFromDataVersion(dataVersion),
    createdAt: timestamp(getNumber(meta, "TimeCreated")),
    materials: countable ? counter.list() : [],
    preview: previewOut,
  };
}

/**
 * Count palette indices packed `bits` wide into a long array, LSB first,
 * spanning long boundaries (Litematica's layout).
 */
function countPacked(states: LongArrayView, bits: number, volume: number, paletteSize: number) {
  const counts = new Float64Array(paletteSize);
  const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1;
  for (let i = 0; i < volume; i++) {
    const bit = i * bits;
    const w = Math.floor(bit / 32);
    const off = bit - w * 32;
    let v = states.word(w) >>> off;
    if (off + bits > 32) v |= states.word(w + 1) << (32 - off);
    const idx = (v & mask) >>> 0;
    if (idx < paletteSize) counts[idx]++;
  }
  return counts;
}

/* ------------------------- Sponge (.schem) --------------------------- */

function parseSponge(root: NbtCompound): SchematicInfo {
  const schem = getCompound(root, "Schematic") ?? root;
  const version = getNumber(schem, "Version") ?? 1;
  const u16 = (k: string) => (getNumber(schem, k) ?? 0) & 0xffff;
  const size = { x: u16("Width"), y: u16("Height"), z: u16("Length") };
  const volume = size.x * size.y * size.z;
  const meta = getCompound(schem, "Metadata");
  const dataVersion = getNumber(schem, "DataVersion") ?? null;

  const blocks = version >= 3 ? getCompound(schem, "Blocks") : schem;
  const paletteTag = getCompound(blocks, "Palette");
  const data = version >= 3 ? blocks?.Data : schem.BlockData;

  const counter = new MaterialCounter();
  let countable = false;

  if (paletteTag && data instanceof Uint8Array && volume <= MAX_COUNTED_VOLUME) {
    const byIndex: string[] = [];
    for (const [state, idx] of Object.entries(paletteTag)) {
      if (typeof idx === "number" && idx >= 0 && idx < 1 << 24) byIndex[idx] = blockId(state);
    }
    const counts = new Float64Array(byIndex.length);
    let pos = 0;
    let read = 0;
    while (pos < data.length && read < volume) {
      let value = 0;
      let shift = 0;
      let byte: number;
      do {
        if (pos >= data.length) throw new SchematicError("Sponge block data is truncated");
        byte = data[pos++];
        value |= (byte & 0x7f) << shift;
        shift += 7;
        if (shift > 28) throw new SchematicError("Sponge varint too long");
      } while (byte & 0x80);
      if (value < counts.length) counts[value]++;
      read++;
    }
    if (read < volume) throw new SchematicError("Sponge block data is truncated");
    counts.forEach((n, i) => byIndex[i] && counter.add(byIndex[i], n));
    countable = true;
  }

  const date = meta?.Date;
  return {
    format: "schem",
    name: nonEmpty(getString(meta, "Name")),
    author: nonEmpty(getString(meta, "Author")),
    description: null,
    size,
    volume,
    blockCount: countable ? counter.total : null,
    regionCount: 1,
    dataVersion,
    mcVersion: mcVersionFromDataVersion(dataVersion),
    createdAt: timestamp(typeof date === "bigint" ? Number(date) : (date as number | undefined)),
    materials: countable ? counter.list() : [],
    preview: null,
  };
}

/* ------------------------ MCEdit (.schematic) ------------------------ */

function parseMcedit(root: NbtCompound): SchematicInfo {
  const u16 = (k: string) => (getNumber(root, k) ?? 0) & 0xffff;
  const size = { x: u16("Width"), y: u16("Height"), z: u16("Length") };
  const volume = size.x * size.y * size.z;
  const blocks = root.Blocks as Uint8Array;
  const add = root.AddBlocks instanceof Uint8Array ? root.AddBlocks : null;
  let nonAir = 0;
  const n = Math.min(volume, blocks.length);
  for (let i = 0; i < n; i++) {
    const high = add ? (add[i >> 1] >> ((i & 1) === 0 ? 4 : 0)) & 0x0f : 0;
    if (blocks[i] !== 0 || high !== 0) nonAir++;
  }
  return {
    format: "schematic",
    name: null,
    author: null,
    description: null,
    size,
    volume,
    blockCount: nonAir,
    regionCount: 1,
    dataVersion: null,
    mcVersion: "pre-1.13",
    createdAt: null,
    // Legacy numeric ids don't map cleanly to modern names.
    materials: [],
    preview: null,
  };
}

/* ---------------------- Structure block (.nbt) ----------------------- */

function parseStructure(root: NbtCompound): SchematicInfo {
  const sizeList = getList(root, "size") ?? [];
  const num = (v: NbtValue | undefined) => (typeof v === "number" ? Math.abs(v) : 0);
  const size = { x: num(sizeList[0]), y: num(sizeList[1]), z: num(sizeList[2]) };
  const dataVersion = getNumber(root, "DataVersion") ?? null;

  let palette = getList(root, "palette");
  if (!palette) {
    const palettes = getList(root, "palettes");
    palette = Array.isArray(palettes?.[0]) ? (palettes[0] as NbtValue[]) : [];
  }
  const names = palette.map((p) =>
    blockId(isCompound(p) ? (getString(p, "Name") ?? "minecraft:air") : "minecraft:air"),
  );

  const counter = new MaterialCounter();
  const counts = new Float64Array(names.length);
  for (const b of getList(root, "blocks") ?? []) {
    if (!isCompound(b)) continue;
    const state = getNumber(b, "state");
    if (state !== undefined && state >= 0 && state < counts.length) counts[state]++;
  }
  counts.forEach((n, i) => counter.add(names[i], n));

  return {
    format: "nbt",
    name: null,
    author: nonEmpty(getString(root, "author")),
    description: null,
    size,
    volume: size.x * size.y * size.z,
    blockCount: counter.total,
    regionCount: 1,
    dataVersion,
    mcVersion: mcVersionFromDataVersion(dataVersion),
    createdAt: null,
    materials: counter.list(),
    preview: null,
  };
}
