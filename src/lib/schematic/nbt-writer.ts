/**
 * NBT writer plus builders for each schematic format. Used by tests and the
 * sample-data seed script; the app itself only reads NBT.
 */
import { TAG } from "./nbt";

export type Tag =
  | { type: typeof TAG.Byte; value: number }
  | { type: typeof TAG.Short; value: number }
  | { type: typeof TAG.Int; value: number }
  | { type: typeof TAG.Long; value: bigint }
  | { type: typeof TAG.Float; value: number }
  | { type: typeof TAG.Double; value: number }
  | { type: typeof TAG.ByteArray; value: Uint8Array }
  | { type: typeof TAG.String; value: string }
  | { type: typeof TAG.List; itemType: number; value: Tag[] }
  | { type: typeof TAG.Compound; value: Record<string, Tag> }
  | { type: typeof TAG.IntArray; value: ArrayLike<number> }
  | { type: typeof TAG.LongArray; value: ArrayLike<bigint> };

export const t = {
  byte: (value: number): Tag => ({ type: TAG.Byte, value }),
  short: (value: number): Tag => ({ type: TAG.Short, value }),
  int: (value: number): Tag => ({ type: TAG.Int, value }),
  long: (value: bigint | number): Tag => ({ type: TAG.Long, value: BigInt(value) }),
  float: (value: number): Tag => ({ type: TAG.Float, value }),
  double: (value: number): Tag => ({ type: TAG.Double, value }),
  string: (value: string): Tag => ({ type: TAG.String, value }),
  byteArray: (value: Uint8Array): Tag => ({ type: TAG.ByteArray, value }),
  intArray: (value: ArrayLike<number>): Tag => ({ type: TAG.IntArray, value }),
  longArray: (value: ArrayLike<bigint>): Tag => ({ type: TAG.LongArray, value }),
  list: (itemType: number, value: Tag[]): Tag => ({ type: TAG.List, itemType, value }),
  compound: (value: Record<string, Tag>): Tag => ({ type: TAG.Compound, value }),
};

class Writer {
  private buf = new Uint8Array(1024);
  private view = new DataView(this.buf.buffer);
  private pos = 0;
  private encoder = new TextEncoder();

  private ensure(n: number) {
    if (this.pos + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.pos + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf);
    this.buf = next;
    this.view = new DataView(next.buffer);
  }
  u8(v: number) { this.ensure(1); this.view.setUint8(this.pos, v); this.pos += 1; }
  i8(v: number) { this.ensure(1); this.view.setInt8(this.pos, v); this.pos += 1; }
  i16(v: number) { this.ensure(2); this.view.setInt16(this.pos, v); this.pos += 2; }
  i32(v: number) { this.ensure(4); this.view.setInt32(this.pos, v); this.pos += 4; }
  i64(v: bigint) { this.ensure(8); this.view.setBigInt64(this.pos, BigInt.asIntN(64, v)); this.pos += 8; }
  f32(v: number) { this.ensure(4); this.view.setFloat32(this.pos, v); this.pos += 4; }
  f64(v: number) { this.ensure(8); this.view.setFloat64(this.pos, v); this.pos += 8; }
  bytes(b: Uint8Array) { this.ensure(b.length); this.buf.set(b, this.pos); this.pos += b.length; }
  str(s: string) {
    const b = this.encoder.encode(s);
    this.ensure(2);
    this.view.setUint16(this.pos, b.length);
    this.pos += 2;
    this.bytes(b);
  }
  result() { return this.buf.slice(0, this.pos); }

  payload(tag: Tag) {
    switch (tag.type) {
      case TAG.Byte: return this.i8(tag.value);
      case TAG.Short: return this.i16(tag.value);
      case TAG.Int: return this.i32(tag.value);
      case TAG.Long: return this.i64(tag.value);
      case TAG.Float: return this.f32(tag.value);
      case TAG.Double: return this.f64(tag.value);
      case TAG.ByteArray: this.i32(tag.value.length); return this.bytes(tag.value);
      case TAG.String: return this.str(tag.value);
      case TAG.List:
        this.u8(tag.value.length ? tag.itemType : TAG.End);
        this.i32(tag.value.length);
        for (const item of tag.value) this.payload(item);
        return;
      case TAG.Compound:
        for (const [k, v] of Object.entries(tag.value)) {
          this.u8(v.type);
          this.str(k);
          this.payload(v);
        }
        return this.u8(TAG.End);
      case TAG.IntArray:
        this.i32(tag.value.length);
        for (let i = 0; i < tag.value.length; i++) this.i32(tag.value[i]);
        return;
      case TAG.LongArray:
        this.i32(tag.value.length);
        for (let i = 0; i < tag.value.length; i++) this.i64(tag.value[i]);
        return;
    }
  }
}

export function writeNbt(root: Tag, name = ""): Uint8Array {
  if (root.type !== TAG.Compound) throw new Error("Root must be a compound");
  const w = new Writer();
  w.u8(TAG.Compound);
  w.str(name);
  w.payload(root);
  return w.result();
}

/* ------------------------------ builders ------------------------------ */

const blockState = (name: string) => t.compound({ Name: t.string(name) });

/** Pack palette indices LSB-first across 64-bit longs (Litematica layout). */
export function packLitematica(indices: ArrayLike<number>, paletteSize: number) {
  const bits = Math.max(2, 32 - Math.clz32(paletteSize - 1));
  const longs = new BigUint64Array(Math.ceil((indices.length * bits) / 64));
  for (let i = 0; i < indices.length; i++) {
    const bit = i * bits;
    const li = Math.floor(bit / 64);
    const off = BigInt(bit % 64);
    const v = BigInt(indices[i]);
    longs[li] |= BigInt.asUintN(64, v << off);
    if (bit % 64 + bits > 64) longs[li + 1] |= v >> (BigInt(64) - off);
  }
  return Array.from(longs, (l) => BigInt.asIntN(64, l));
}

export interface RegionSpec {
  name?: string;
  size: { x: number; y: number; z: number };
  palette: string[]; // index 0 should be minecraft:air
  blocks: ArrayLike<number>; // palette index per cell, x fastest then z then y
}

export function buildLitematic(opts: {
  name: string;
  author?: string;
  description?: string;
  dataVersion?: number;
  regions: RegionSpec[];
  preview?: Int32Array;
}) {
  const regions: Record<string, Tag> = {};
  let totalBlocks = 0;
  let totalVolume = 0;
  const enclosing = { x: 0, y: 0, z: 0 };
  opts.regions.forEach((r, i) => {
    const volume = Math.abs(r.size.x * r.size.y * r.size.z);
    totalVolume += volume;
    for (let j = 0; j < r.blocks.length; j++) if (r.blocks[j] !== 0) totalBlocks++;
    enclosing.x = Math.max(enclosing.x, Math.abs(r.size.x));
    enclosing.y = Math.max(enclosing.y, Math.abs(r.size.y));
    enclosing.z = Math.max(enclosing.z, Math.abs(r.size.z));
    regions[r.name ?? `Region ${i + 1}`] = t.compound({
      Position: t.compound({ x: t.int(0), y: t.int(0), z: t.int(0) }),
      Size: t.compound({ x: t.int(r.size.x), y: t.int(r.size.y), z: t.int(r.size.z) }),
      BlockStatePalette: t.list(TAG.Compound, r.palette.map(blockState)),
      BlockStates: t.longArray(packLitematica(r.blocks, r.palette.length)),
      TileEntities: t.list(TAG.Compound, []),
      Entities: t.list(TAG.Compound, []),
    });
  });
  const meta: Record<string, Tag> = {
    Name: t.string(opts.name),
    Author: t.string(opts.author ?? ""),
    Description: t.string(opts.description ?? ""),
    RegionCount: t.int(opts.regions.length),
    TotalVolume: t.int(totalVolume),
    TotalBlocks: t.int(totalBlocks),
    TimeCreated: t.long(Date.UTC(2025, 0, 1)),
    TimeModified: t.long(Date.UTC(2025, 0, 1)),
    EnclosingSize: t.compound({ x: t.int(enclosing.x), y: t.int(enclosing.y), z: t.int(enclosing.z) }),
  };
  if (opts.preview) meta.PreviewImageData = t.intArray(opts.preview);
  return writeNbt(
    t.compound({
      Version: t.int(6),
      SubVersion: t.int(1),
      MinecraftDataVersion: t.int(opts.dataVersion ?? 3953),
      Metadata: t.compound(meta),
      Regions: t.compound(regions),
    }),
  );
}

function varints(values: ArrayLike<number>) {
  const out: number[] = [];
  for (let i = 0; i < values.length; i++) {
    let v = values[i];
    while (v >= 0x80) {
      out.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    out.push(v);
  }
  return new Uint8Array(out);
}

export function buildSponge(opts: {
  version: 2 | 3;
  size: { x: number; y: number; z: number };
  palette: string[];
  blocks: ArrayLike<number>;
  name?: string;
  author?: string;
  dataVersion?: number;
}) {
  const palette = t.compound(Object.fromEntries(opts.palette.map((p, i) => [p, t.int(i)])));
  const meta = t.compound({
    ...(opts.name ? { Name: t.string(opts.name) } : {}),
    ...(opts.author ? { Author: t.string(opts.author) } : {}),
    Date: t.long(Date.UTC(2025, 0, 1)),
  });
  const common = {
    Version: t.int(opts.version),
    DataVersion: t.int(opts.dataVersion ?? 3700),
    Width: t.short(opts.size.x),
    Height: t.short(opts.size.y),
    Length: t.short(opts.size.z),
    Metadata: meta,
  };
  if (opts.version === 2) {
    return writeNbt(
      t.compound({ ...common, PaletteMax: t.int(opts.palette.length), Palette: palette, BlockData: t.byteArray(varints(opts.blocks)) }),
      "Schematic",
    );
  }
  return writeNbt(
    t.compound({
      Schematic: t.compound({ ...common, Blocks: t.compound({ Palette: palette, Data: t.byteArray(varints(opts.blocks)) }) }),
    }),
  );
}

export function buildStructure(opts: {
  size: { x: number; y: number; z: number };
  palette: string[];
  blocks: { pos: [number, number, number]; state: number }[];
  dataVersion?: number;
}) {
  return writeNbt(
    t.compound({
      DataVersion: t.int(opts.dataVersion ?? 3465),
      size: t.list(TAG.Int, [t.int(opts.size.x), t.int(opts.size.y), t.int(opts.size.z)]),
      palette: t.list(TAG.Compound, opts.palette.map(blockState)),
      blocks: t.list(
        TAG.Compound,
        opts.blocks.map((b) =>
          t.compound({ pos: t.list(TAG.Int, b.pos.map((n) => t.int(n))), state: t.int(b.state) }),
        ),
      ),
      entities: t.list(TAG.Compound, []),
    }),
  );
}

export function buildMcedit(opts: { size: { x: number; y: number; z: number }; blocks: Uint8Array }) {
  return writeNbt(
    t.compound({
      Width: t.short(opts.size.x),
      Height: t.short(opts.size.y),
      Length: t.short(opts.size.z),
      Materials: t.string("Alpha"),
      Blocks: t.byteArray(opts.blocks),
      Data: t.byteArray(new Uint8Array(opts.blocks.length)),
    }),
    "Schematic",
  );
}
