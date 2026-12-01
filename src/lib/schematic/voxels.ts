/**
 * Builds a compact, render-ready voxel model from a schematic: only blocks
 * with at least one exposed face are kept, and very large builds are
 * downsampled. Runs in the browser (upload preview) and on the server
 * (stored next to each schematic for the 3D viewer).
 */
import { getCompound, getList, getNumber, getString, isCompound, LongArrayView, type NbtCompound } from "./nbt";
import { AIR_IDS, blockId, type SchematicFormat } from "./parse";

export interface VoxelModel {
  /** Grid size after downsampling. */
  size: [number, number, number];
  /** Downsampling factor: one voxel = scale³ blocks. */
  scale: number;
  /** Block ids; voxel palette indices point into this. */
  palette: string[];
  /** Flat [x, y, z, paletteIndex] per visible voxel. */
  data: Uint16Array;
}

/** Iteration over a format's raw blocks would exceed this: skip the model. */
export const MAX_MODEL_SOURCE_VOLUME = 96 * 1024 * 1024;
const MAX_GRID_CELLS = 12 * 1024 * 1024;
const MAX_VISIBLE = 250_000;

type Emit = (x: number, y: number, z: number, block: string) => void;
interface Source {
  origin: [number, number, number];
  size: [number, number, number];
  volume: number;
  each(emit: Emit): void;
}

/* ------------------------------ sources ------------------------------ */

function linear(
  size: [number, number, number],
  origin: [number, number, number],
  palette: string[],
  indexAt: (i: number) => number,
): Source {
  const [sx, sy, sz] = size;
  const volume = sx * sy * sz;
  return {
    origin,
    size,
    volume,
    each(emit) {
      let x = 0;
      let y = 0;
      let z = 0;
      for (let i = 0; i < volume; i++) {
        const name = palette[indexAt(i)];
        if (name && !AIR_IDS.has(name)) emit(x, y, z, name);
        if (++x === sx) {
          x = 0;
          if (++z === sz) {
            z = 0;
            y++;
          }
        }
      }
    },
  };
}

function names(list: unknown[] | undefined) {
  return (list ?? []).map((p) => blockId(isCompound(p) ? (getString(p, "Name") ?? "minecraft:air") : "minecraft:air"));
}

function litematicSources(root: NbtCompound): Source[] {
  const out: Source[] = [];
  for (const region of Object.values(getCompound(root, "Regions") ?? {})) {
    if (!isCompound(region)) continue;
    const pos = getCompound(region, "Position");
    const sz = getCompound(region, "Size");
    const raw = [getNumber(sz, "x") ?? 0, getNumber(sz, "y") ?? 0, getNumber(sz, "z") ?? 0];
    const p = [getNumber(pos, "x") ?? 0, getNumber(pos, "y") ?? 0, getNumber(pos, "z") ?? 0];
    const size = raw.map(Math.abs) as [number, number, number];
    const origin = raw.map((s, i) => p[i] + (s < 0 ? s + 1 : 0)) as [number, number, number];
    const palette = names(getList(region, "BlockStatePalette"));
    const states = region.BlockStates;
    if (!(states instanceof LongArrayView) || palette.length === 0) continue;
    const bits = Math.max(2, 32 - Math.clz32(palette.length - 1));
    const volume = size[0] * size[1] * size[2];
    if (states.length * 64 < volume * bits) continue;
    const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1;
    out.push(
      linear(size, origin, palette, (i) => {
        const bit = i * bits;
        const w = Math.floor(bit / 32);
        const off = bit - w * 32;
        let v = states.word(w) >>> off;
        if (off + bits > 32) v |= states.word(w + 1) << (32 - off);
        return (v & mask) >>> 0;
      }),
    );
  }
  return out;
}

function spongeSources(root: NbtCompound): Source[] {
  const schem = getCompound(root, "Schematic") ?? root;
  const version = getNumber(schem, "Version") ?? 1;
  const u16 = (k: string) => (getNumber(schem, k) ?? 0) & 0xffff;
  const size: [number, number, number] = [u16("Width"), u16("Height"), u16("Length")];
  const blocks = version >= 3 ? getCompound(schem, "Blocks") : schem;
  const paletteTag = getCompound(blocks, "Palette");
  const data = version >= 3 ? blocks?.Data : schem.BlockData;
  if (!paletteTag || !(data instanceof Uint8Array)) return [];
  const palette: string[] = [];
  for (const [state, idx] of Object.entries(paletteTag)) {
    if (typeof idx === "number" && idx >= 0 && idx < 1 << 20) palette[idx] = blockId(state);
  }
  // Varints are sequential: decode lazily in step with the linear walk.
  let pos = 0;
  return [
    linear(size, [0, 0, 0], palette, () => {
      let value = 0;
      let shift = 0;
      let byte = 0;
      do {
        if (pos >= data.length) return 0;
        byte = data[pos++];
        value |= (byte & 0x7f) << shift;
        shift += 7;
      } while (byte & 0x80 && shift <= 28);
      return value;
    }),
  ];
}

function structureSources(root: NbtCompound): Source[] {
  const sizeList = getList(root, "size") ?? [];
  const n = (v: unknown) => (typeof v === "number" ? Math.abs(v) : 0);
  const size: [number, number, number] = [n(sizeList[0]), n(sizeList[1]), n(sizeList[2])];
  const palettes = getList(root, "palettes");
  const paletteList: unknown[] =
    getList(root, "palette") ?? (Array.isArray(palettes?.[0]) ? (palettes[0] as unknown[]) : []);
  const palette = names(paletteList);
  const blocks = getList(root, "blocks") ?? [];
  return [
    {
      origin: [0, 0, 0],
      size,
      volume: blocks.length,
      each(emit) {
        for (const b of blocks) {
          if (!isCompound(b)) continue;
          const p = getList(b, "pos");
          const state = getNumber(b, "state");
          const name = state === undefined ? undefined : palette[state];
          if (!p || !name || AIR_IDS.has(name)) continue;
          emit(n(p[0]), n(p[1]), n(p[2]), name);
        }
      },
    },
  ];
}

/** The most common pre-1.13 numeric ids, enough to colour legacy builds sensibly. */
const LEGACY: Record<number, string> = {
  1: "stone", 2: "grass_block", 3: "dirt", 4: "cobblestone", 5: "oak_planks", 7: "bedrock", 8: "water", 9: "water",
  10: "lava", 11: "lava", 12: "sand", 13: "gravel", 14: "gold_ore", 15: "iron_ore", 16: "coal_ore", 17: "oak_log",
  18: "oak_leaves", 20: "glass", 22: "lapis_block", 24: "sandstone", 35: "white_wool", 41: "gold_block",
  42: "iron_block", 43: "smooth_stone", 44: "smooth_stone_slab", 45: "bricks", 47: "bookshelf", 48: "mossy_cobblestone",
  49: "obsidian", 53: "oak_stairs", 57: "diamond_block", 67: "cobblestone_stairs", 80: "snow_block", 82: "clay",
  85: "oak_fence", 87: "netherrack", 89: "glowstone", 95: "white_stained_glass", 98: "stone_bricks", 102: "glass_pane",
  112: "nether_bricks", 121: "end_stone", 133: "emerald_block", 152: "redstone_block", 155: "quartz_block",
  159: "white_terracotta", 162: "acacia_log", 168: "prismarine", 172: "terracotta", 179: "red_sandstone",
};

function mceditSources(root: NbtCompound): Source[] {
  const u16 = (k: string) => (getNumber(root, k) ?? 0) & 0xffff;
  const size: [number, number, number] = [u16("Width"), u16("Height"), u16("Length")];
  const blocks = root.Blocks;
  if (!(blocks instanceof Uint8Array)) return [];
  const palette = Array.from({ length: 256 }, (_, i) =>
    i === 0 ? "minecraft:air" : `minecraft:${LEGACY[i] ?? "stone"}`,
  );
  return [linear(size, [0, 0, 0], palette, (i) => blocks[i] ?? 0)];
}

function sourcesFor(root: NbtCompound, format: SchematicFormat): Source[] {
  switch (format) {
    case "litematic":
      return litematicSources(root);
    case "schem":
      return spongeSources(root);
    case "nbt":
      return structureSources(root);
    case "schematic":
      return mceditSources(root);
  }
}

/* ------------------------------ building ----------------------------- */

export function buildVoxelModel(root: NbtCompound, format: SchematicFormat): VoxelModel | null {
  const sources = sourcesFor(root, format);
  if (sources.length === 0) return null;
  const total = sources.reduce((s, src) => s + src.volume, 0);
  if (total === 0 || total > MAX_MODEL_SOURCE_VOLUME) return null;

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const s of sources) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], s.origin[a]);
      max[a] = Math.max(max[a], s.origin[a] + s.size[a]);
    }
  }
  const full = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  if (full.some((v) => v <= 0)) return null;

  let scale = 1;
  while (Math.ceil(full[0] / scale) * Math.ceil(full[1] / scale) * Math.ceil(full[2] / scale) > MAX_GRID_CELLS) scale++;

  for (let attempt = 0; attempt < 6; attempt++) {
    const model = rasterise(sources, min, full, scale);
    if (model.data.length / 4 <= MAX_VISIBLE) return model;
    scale++;
  }
  return null;
}

function rasterise(sources: Source[], min: number[], full: number[], scale: number): VoxelModel {
  const gx = Math.ceil(full[0] / scale);
  const gy = Math.ceil(full[1] / scale);
  const gz = Math.ceil(full[2] / scale);
  const grid = new Uint16Array(gx * gy * gz);
  const palette: string[] = [];
  const ids = new Map<string, number>();

  for (const s of sources) {
    const ox = s.origin[0] - min[0];
    const oy = s.origin[1] - min[1];
    const oz = s.origin[2] - min[2];
    s.each((x, y, z, name) => {
      let id = ids.get(name);
      if (id === undefined) {
        if (palette.length >= 65534) return;
        id = palette.length;
        palette.push(name);
        ids.set(name, id);
      }
      const cx = scale === 1 ? ox + x : Math.floor((ox + x) / scale);
      const cy = scale === 1 ? oy + y : Math.floor((oy + y) / scale);
      const cz = scale === 1 ? oz + z : Math.floor((oz + z) / scale);
      if (cx >= gx || cy >= gy || cz >= gz) return;
      grid[cx + cz * gx + cy * gx * gz] = id + 1;
    });
  }

  // Keep voxels with at least one face open to air or the edge of the grid.
  const out: number[] = [];
  const layer = gx * gz;
  for (let y = 0; y < gy; y++) {
    for (let z = 0; z < gz; z++) {
      for (let x = 0; x < gx; x++) {
        const i = x + z * gx + y * layer;
        const v = grid[i];
        if (v === 0) continue;
        const hidden =
          x > 0 && grid[i - 1] !== 0 &&
          x < gx - 1 && grid[i + 1] !== 0 &&
          z > 0 && grid[i - gx] !== 0 &&
          z < gz - 1 && grid[i + gx] !== 0 &&
          y > 0 && grid[i - layer] !== 0 &&
          y < gy - 1 && grid[i + layer] !== 0;
        if (!hidden) out.push(x, y, z, v - 1);
      }
    }
  }
  return { size: [gx, gy, gz], scale, palette, data: Uint16Array.from(out) };
}

/* ------------------------------ encoding ----------------------------- */
// Layout (little endian): "BPV1" | u16 gx gy gz scale | u32 paletteJsonLength |
// palette JSON | pad to 2 bytes | u32 voxelCount | u16[voxelCount * 4]

const MAGIC = [0x42, 0x50, 0x56, 0x31];

export function encodeVoxelModel(model: VoxelModel): Uint8Array {
  const paletteBytes = new TextEncoder().encode(JSON.stringify(model.palette));
  const headerLen = 4 + 8 + 4 + paletteBytes.length;
  const pad = headerLen % 2;
  const out = new Uint8Array(headerLen + pad + 4 + model.data.byteLength);
  const view = new DataView(out.buffer);
  out.set(MAGIC, 0);
  view.setUint16(4, model.size[0], true);
  view.setUint16(6, model.size[1], true);
  view.setUint16(8, model.size[2], true);
  view.setUint16(10, model.scale, true);
  view.setUint32(12, paletteBytes.length, true);
  out.set(paletteBytes, 16);
  let p = headerLen + pad;
  view.setUint32(p, model.data.length / 4, true);
  p += 4;
  for (let i = 0; i < model.data.length; i++, p += 2) view.setUint16(p, model.data[i], true);
  return out;
}

export function decodeVoxelModel(bytes: Uint8Array): VoxelModel {
  if (bytes.length < 20 || MAGIC.some((m, i) => bytes[i] !== m)) throw new Error("Not a voxel model");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size: [number, number, number] = [view.getUint16(4, true), view.getUint16(6, true), view.getUint16(8, true)];
  const scale = view.getUint16(10, true);
  const paletteLen = view.getUint32(12, true);
  const palette = JSON.parse(new TextDecoder().decode(bytes.subarray(16, 16 + paletteLen))) as string[];
  let p = 16 + paletteLen;
  p += p % 2;
  const count = view.getUint32(p, true);
  p += 4;
  if (p + count * 8 > bytes.length) throw new Error("Voxel model is truncated");
  const data = new Uint16Array(count * 4);
  for (let i = 0; i < data.length; i++, p += 2) data[i] = view.getUint16(p, true);
  return { size, scale, palette, data };
}
