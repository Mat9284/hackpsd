/**
 * Minimal, dependency-free reader for Java Edition NBT (big-endian).
 *
 * Runs in both the browser and Node. It works on already-decompressed bytes;
 * see `decompress.ts` for gzip handling.
 *
 * Large long arrays (Litematica block states can be tens of MB) are not
 * materialised: they are returned as a `LongArrayView` that reads lazily from
 * the original buffer.
 */

export const TAG = {
  End: 0,
  Byte: 1,
  Short: 2,
  Int: 3,
  Long: 4,
  Float: 5,
  Double: 6,
  ByteArray: 7,
  String: 8,
  List: 9,
  Compound: 10,
  IntArray: 11,
  LongArray: 12,
} as const;

export type NbtValue =
  | number
  | bigint
  | string
  | Uint8Array
  | Int32Array
  | LongArrayView
  | NbtValue[]
  | NbtCompound;

export interface NbtCompound {
  [key: string]: NbtValue;
}

export class NbtError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NbtError";
  }
}

/** Lazy view over an NBT long array. Values are stored big-endian. */
export class LongArrayView {
  constructor(
    private readonly view: DataView,
    private readonly offset: number,
    readonly length: number,
  ) {}

  get(i: number): bigint {
    return this.view.getBigInt64(this.offset + i * 8, false);
  }

  /**
   * Read the 32-bit half of a long. Word `2k` is the low half of long `k`,
   * word `2k + 1` the high half, so the long array can be treated as a
   * little-endian bit stream of 32-bit words (how Minecraft packs indices).
   */
  word(w: number): number {
    const longIndex = w >>> 1;
    const base = this.offset + longIndex * 8;
    return (w & 1) === 0
      ? this.view.getUint32(base + 4, false)
      : this.view.getUint32(base, false);
  }
}

const MAX_DEPTH = 512;

export interface ParsedNbt {
  name: string;
  value: NbtCompound;
}

export function readNbt(bytes: Uint8Array): ParsedNbt {
  const reader = new NbtReader(bytes);
  const type = reader.u8();
  if (type !== TAG.Compound) {
    throw new NbtError(`Root tag must be a compound (got type ${type})`);
  }
  const name = reader.string();
  const value = reader.compound(0);
  return { name, value };
}

class NbtReader {
  private pos = 0;
  private readonly view: DataView;
  private readonly decoder = new TextDecoder("utf-8");

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  private need(n: number) {
    if (n < 0 || this.pos + n > this.bytes.byteLength) {
      throw new NbtError("Unexpected end of NBT data");
    }
  }

  u8(): number {
    this.need(1);
    return this.view.getUint8(this.pos++);
  }

  private i8(): number {
    this.need(1);
    return this.view.getInt8(this.pos++);
  }

  private i16(): number {
    this.need(2);
    const v = this.view.getInt16(this.pos, false);
    this.pos += 2;
    return v;
  }

  private u16(): number {
    this.need(2);
    const v = this.view.getUint16(this.pos, false);
    this.pos += 2;
    return v;
  }

  private i32(): number {
    this.need(4);
    const v = this.view.getInt32(this.pos, false);
    this.pos += 4;
    return v;
  }

  private i64(): bigint {
    this.need(8);
    const v = this.view.getBigInt64(this.pos, false);
    this.pos += 8;
    return v;
  }

  private f32(): number {
    this.need(4);
    const v = this.view.getFloat32(this.pos, false);
    this.pos += 4;
    return v;
  }

  private f64(): number {
    this.need(8);
    const v = this.view.getFloat64(this.pos, false);
    this.pos += 8;
    return v;
  }

  private length(): number {
    const n = this.i32();
    if (n < 0) throw new NbtError(`Negative array length ${n}`);
    return n;
  }

  string(): string {
    const len = this.u16();
    this.need(len);
    // NBT uses "modified UTF-8"; for the strings schematics contain (block
    // ids, names, descriptions) standard UTF-8 decoding is equivalent.
    const s = this.decoder.decode(this.bytes.subarray(this.pos, this.pos + len));
    this.pos += len;
    return s;
  }

  compound(depth: number): NbtCompound {
    if (depth > MAX_DEPTH) throw new NbtError("NBT nesting too deep");
    const out: NbtCompound = Object.create(null);
    for (;;) {
      const type = this.u8();
      if (type === TAG.End) return out;
      const key = this.string();
      out[key] = this.payload(type, depth + 1);
    }
  }

  private payload(type: number, depth: number): NbtValue {
    switch (type) {
      case TAG.Byte:
        return this.i8();
      case TAG.Short:
        return this.i16();
      case TAG.Int:
        return this.i32();
      case TAG.Long:
        return this.i64();
      case TAG.Float:
        return this.f32();
      case TAG.Double:
        return this.f64();
      case TAG.ByteArray: {
        const n = this.length();
        this.need(n);
        const arr = this.bytes.subarray(this.pos, this.pos + n);
        this.pos += n;
        return arr;
      }
      case TAG.String:
        return this.string();
      case TAG.List: {
        const itemType = this.u8();
        const n = this.length();
        if (itemType === TAG.End && n > 0) {
          throw new NbtError("List of TAG_End with non-zero length");
        }
        if (depth > MAX_DEPTH) throw new NbtError("NBT nesting too deep");
        // Every item is at least one byte (except End), which bounds `n`.
        if (itemType !== TAG.End) this.need(Math.min(n, this.bytes.byteLength));
        const list: NbtValue[] = new Array(n);
        for (let i = 0; i < n; i++) list[i] = this.payload(itemType, depth + 1);
        return list;
      }
      case TAG.Compound:
        return this.compound(depth);
      case TAG.IntArray: {
        const n = this.length();
        this.need(n * 4);
        const arr = new Int32Array(n);
        for (let i = 0; i < n; i++) {
          arr[i] = this.view.getInt32(this.pos + i * 4, false);
        }
        this.pos += n * 4;
        return arr;
      }
      case TAG.LongArray: {
        const n = this.length();
        this.need(n * 8);
        const arr = new LongArrayView(this.view, this.pos, n);
        this.pos += n * 8;
        return arr;
      }
      default:
        throw new NbtError(`Unknown NBT tag type ${type}`);
    }
  }
}

/* ---------- small typed accessors used by the format parsers ---------- */

export function isCompound(v: unknown): v is NbtCompound {
  return (
    typeof v === "object" &&
    v !== null &&
    !Array.isArray(v) &&
    !(v instanceof Uint8Array) &&
    !(v instanceof Int32Array) &&
    !(v instanceof LongArrayView)
  );
}

export function getCompound(c: NbtCompound | undefined, key: string) {
  const v = c?.[key];
  return isCompound(v) ? v : undefined;
}

export function getNumber(c: NbtCompound | undefined, key: string) {
  const v = c?.[key];
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  return undefined;
}

export function getString(c: NbtCompound | undefined, key: string) {
  const v = c?.[key];
  return typeof v === "string" ? v : undefined;
}

export function getList(c: NbtCompound | undefined, key: string) {
  const v = c?.[key];
  return Array.isArray(v) ? v : undefined;
}
