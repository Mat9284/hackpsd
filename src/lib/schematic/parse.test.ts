import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { gunzipInBrowser } from "./decompress";
import { readNbt } from "./nbt";
import { buildLitematic, buildMcedit, buildSponge, buildStructure, t, writeNbt } from "./nbt-writer";
import { formatFromFileName, parseSchematic, SchematicError } from "./parse";
import { mcVersionFromDataVersion } from "./versions";

/** Deterministic pseudo-random palette indices. */
function cells(volume: number, paletteSize: number, seed = 1) {
  const out = new Uint32Array(volume);
  let s = seed;
  for (let i = 0; i < volume; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    out[i] = s % paletteSize;
  }
  return out;
}

function expectedCounts(blocks: ArrayLike<number>, palette: string[]) {
  const counts = new Map<string, number>();
  for (let i = 0; i < blocks.length; i++) {
    const id = palette[blocks[i]].split("[")[0];
    if (id === "minecraft:air") continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

describe("NBT reader", () => {
  it("round-trips every tag type", () => {
    const bytes = writeNbt(
      t.compound({
        b: t.byte(-5),
        s: t.short(-300),
        i: t.int(123456789),
        l: t.long(BigInt("-9007199254740993")),
        f: t.float(1.5),
        d: t.double(Math.PI),
        ba: t.byteArray(new Uint8Array([1, 2, 3])),
        str: t.string("héllo ✓"),
        list: t.list(1, [t.byte(1), t.byte(2)]),
        empty: t.list(10, []),
        nested: t.compound({ x: t.int(1) }),
        ia: t.intArray([1, -2, 3]),
        la: t.longArray([BigInt("1"), BigInt("-1")]),
      }),
      "root",
    );
    const { name, value } = readNbt(bytes);
    expect(name).toBe("root");
    expect(value.b).toBe(-5);
    expect(value.s).toBe(-300);
    expect(value.i).toBe(123456789);
    expect(value.l).toBe(BigInt("-9007199254740993"));
    expect(value.f).toBe(1.5);
    expect(value.d).toBe(Math.PI);
    expect(Array.from(value.ba as Uint8Array)).toEqual([1, 2, 3]);
    expect(value.str).toBe("héllo ✓");
    expect(value.list).toEqual([1, 2]);
    expect(value.empty).toEqual([]);
    expect((value.nested as Record<string, unknown>).x).toBe(1);
    expect(Array.from(value.ia as Int32Array)).toEqual([1, -2, 3]);
  });

  it("rejects truncated data", () => {
    const bytes = writeNbt(t.compound({ s: t.string("hello world") }));
    expect(() => readNbt(bytes.subarray(0, bytes.length - 4))).toThrow(/Unexpected end/);
  });

  it("rejects absurd list lengths without allocating", () => {
    // compound "" { list "x": type int, length 2^31-1 }
    const bytes = new Uint8Array([10, 0, 0, 9, 0, 1, 120, 3, 0x7f, 0xff, 0xff, 0xff]);
    expect(() => readNbt(bytes)).toThrow();
  });
});

describe("Litematica", () => {
  const palette = [
    "minecraft:air",
    "minecraft:stone_bricks",
    "minecraft:oak_stairs[facing=north,half=bottom]",
    "minecraft:oak_stairs[facing=south,half=top]",
    "minecraft:glass",
    "minecraft:lantern[hanging=true]",
  ];

  it("extracts metadata, sizes and exact material counts", () => {
    const size = { x: 7, y: 5, z: -9 }; // negative axes are legal in Litematica
    const blocks = cells(7 * 5 * 9, palette.length);
    const file = buildLitematic({
      name: "Tiny Tower",
      author: "Alex",
      description: "A test build",
      dataVersion: 3955,
      regions: [{ size, palette, blocks }],
    });
    const info = parseSchematic(file, "litematic");
    expect(info.format).toBe("litematic");
    expect(info.name).toBe("Tiny Tower");
    expect(info.author).toBe("Alex");
    expect(info.description).toBe("A test build");
    expect(info.size).toEqual({ x: 7, y: 5, z: 9 });
    expect(info.mcVersion).toBe("1.21.1");
    expect(info.createdAt).toBe("2025-01-01T00:00:00.000Z");

    const expected = expectedCounts(blocks, palette);
    expect(new Map(info.materials.map((m) => [m.id, m.count]))).toEqual(expected);
    // Block states with different properties merge into one material.
    expect(info.materials.find((m) => m.id === "minecraft:oak_stairs")).toBeDefined();
    expect(info.blockCount).toBe([...expected.values()].reduce((a, b) => a + b, 0));
    // Sorted most-common first.
    const counts = info.materials.map((m) => m.count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });

  it("handles indices that straddle long boundaries (palette of 9 → 4 bits; 33 → 6 bits)", () => {
    for (const n of [9, 33, 300]) {
      const pal = ["minecraft:air", ...Array.from({ length: n - 1 }, (_, i) => `minecraft:block_${i}`)];
      const blocks = cells(11 * 3 * 13, pal.length, n);
      const info = parseSchematic(
        buildLitematic({ name: "x", regions: [{ size: { x: 11, y: 3, z: 13 }, palette: pal, blocks }] }),
      );
      expect(new Map(info.materials.map((m) => [m.id, m.count]))).toEqual(expectedCounts(blocks, pal));
    }
  });

  it("sums materials across regions", () => {
    const a = cells(4 * 4 * 4, palette.length, 3);
    const b = cells(2 * 3 * 2, palette.length, 4);
    const info = parseSchematic(
      buildLitematic({
        name: "multi",
        regions: [
          { size: { x: 4, y: 4, z: 4 }, palette, blocks: a },
          { size: { x: 2, y: 3, z: 2 }, palette, blocks: b },
        ],
      }),
    );
    expect(info.regionCount).toBe(2);
    const merged = expectedCounts(a, palette);
    for (const [k, v] of expectedCounts(b, palette)) merged.set(k, (merged.get(k) ?? 0) + v);
    expect(new Map(info.materials.map((m) => [m.id, m.count]))).toEqual(merged);
  });

  it("reads the embedded preview", () => {
    const preview = new Int32Array(140 * 140).fill(0xff336699 | 0);
    const info = parseSchematic(
      buildLitematic({ name: "p", preview, regions: [{ size: { x: 1, y: 1, z: 1 }, palette, blocks: [1] }] }),
    );
    expect(info.preview?.width).toBe(140);
    expect(info.preview?.argb[0]).toBe(0xff336699 | 0);
  });

  it("parses gzip-compressed files in the browser path", async () => {
    const raw = buildLitematic({ name: "gz", regions: [{ size: { x: 2, y: 2, z: 2 }, palette, blocks: cells(8, 6) }] });
    const unzipped = await gunzipInBrowser(new Uint8Array(gzipSync(raw)), 1024 * 1024);
    expect(parseSchematic(unzipped).name).toBe("gz");
  });

  it("refuses gzip output above the limit", async () => {
    const big = new Uint8Array(gzipSync(new Uint8Array(2 * 1024 * 1024)));
    await expect(gunzipInBrowser(big, 1024 * 1024)).rejects.toThrow(/larger than/);
  });

  it("rejects truncated block data", () => {
    const file = writeNbt(
      t.compound({
        MinecraftDataVersion: t.int(3953),
        Metadata: t.compound({ Name: t.string("bad"), EnclosingSize: t.compound({ x: t.int(20), y: t.int(20), z: t.int(20) }) }),
        Regions: t.compound({
          r: t.compound({
            Size: t.compound({ x: t.int(20), y: t.int(20), z: t.int(20) }),
            BlockStatePalette: t.list(10, palette.map((n) => t.compound({ Name: t.string(n) }))),
            BlockStates: t.longArray([BigInt("0"), BigInt("1")]), // far too short for 8000 cells
          }),
        }),
      }),
    );
    expect(() => parseSchematic(file)).toThrow(/truncated/);
  });
});

describe("Sponge .schem", () => {
  const palette = ["minecraft:air", "minecraft:oak_log[axis=y]", "minecraft:oak_leaves[persistent=true]", "minecraft:dirt"];
  for (const version of [2, 3] as const) {
    it(`v${version}: dimensions, metadata and counts (incl. multi-byte varints)`, () => {
      // Large palette forces two-byte varints for indices >= 128.
      const pal = [...palette, ...Array.from({ length: 200 }, (_, i) => `minecraft:wool_${i}`)];
      const blocks = cells(6 * 4 * 5, pal.length, version);
      const info = parseSchematic(
        buildSponge({ version, size: { x: 6, y: 4, z: 5 }, palette: pal, blocks, name: "Tree", author: "Steve" }),
        "schem",
      );
      expect(info.format).toBe("schem");
      expect(info.size).toEqual({ x: 6, y: 4, z: 5 });
      expect(info.name).toBe("Tree");
      expect(info.author).toBe("Steve");
      expect(info.mcVersion).toBe("1.20.4");
      expect(new Map(info.materials.map((m) => [m.id, m.count]))).toEqual(expectedCounts(blocks, pal));
    });
  }

  it("reads widths above 32767 as unsigned", () => {
    const info = parseSchematic(buildSponge({ version: 2, size: { x: 40000, y: 1, z: 1 }, palette: ["minecraft:air"], blocks: new Uint8Array(40000) }), null);
    expect(info.size.x).toBe(40000);
  });
});

describe("Structure .nbt and MCEdit .schematic", () => {
  it("counts structure blocks by palette state", () => {
    const info = parseSchematic(
      buildStructure({
        size: { x: 3, y: 2, z: 3 },
        palette: ["minecraft:air", "minecraft:cobblestone", "minecraft:torch"],
        blocks: [
          { pos: [0, 0, 0], state: 1 },
          { pos: [1, 0, 0], state: 1 },
          { pos: [2, 0, 0], state: 2 },
          { pos: [0, 1, 0], state: 0 },
        ],
      }),
      "nbt",
    );
    expect(info.format).toBe("nbt");
    expect(info.mcVersion).toBe("1.20.1");
    expect(info.materials).toEqual([
      { id: "minecraft:cobblestone", count: 2 },
      { id: "minecraft:torch", count: 1 },
    ]);
  });

  it("counts non-air blocks in legacy files", () => {
    const blocks = new Uint8Array(2 * 2 * 2);
    blocks[0] = 1;
    blocks[5] = 4;
    const info = parseSchematic(buildMcedit({ size: { x: 2, y: 2, z: 2 }, blocks }), "schematic");
    expect(info.format).toBe("schematic");
    expect(info.blockCount).toBe(2);
    expect(info.materials).toEqual([]);
  });
});

describe("format detection", () => {
  it("maps file extensions", () => {
    expect(formatFromFileName("My Castle.LITEMATIC")).toBe("litematic");
    expect(formatFromFileName("a.schem")).toBe("schem");
    expect(formatFromFileName("a.zip")).toBeNull();
  });

  it("rejects mismatched extensions and garbage", () => {
    const schem = buildSponge({ version: 2, size: { x: 1, y: 1, z: 1 }, palette: ["minecraft:stone"], blocks: [0] });
    expect(() => parseSchematic(schem, "litematic")).toThrow(/looks like \.schem/);
    expect(() => parseSchematic(new TextEncoder().encode("not nbt at all"))).toThrow(SchematicError);
    expect(() => parseSchematic(writeNbt(t.compound({ foo: t.int(1) })))).toThrow(/Unrecognised/);
  });

  it("labels data versions", () => {
    expect(mcVersionFromDataVersion(3953)).toBe("1.21");
    expect(mcVersionFromDataVersion(3954)).toBe("1.21");
    expect(mcVersionFromDataVersion(1000)).toBe("pre-1.12.2");
    expect(mcVersionFromDataVersion(99999)).toMatch(/\+$/);
    expect(mcVersionFromDataVersion(null)).toBeNull();
  });
});
