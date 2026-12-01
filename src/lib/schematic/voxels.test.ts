import { describe, expect, it } from "vitest";
import { blockColor, isTranslucent } from "./block-colors";
import { buildLitematic, buildMcedit, buildSponge, buildStructure } from "./nbt-writer";
import { readSchematicRoot } from "./parse";
import { buildVoxelModel, decodeVoxelModel, encodeVoxelModel, type VoxelModel } from "./voxels";

function model(bytes: Uint8Array): VoxelModel {
  const { root, format } = readSchematicRoot(bytes);
  const m = buildVoxelModel(root, format);
  if (!m) throw new Error("no model");
  return m;
}

function voxels(m: VoxelModel) {
  const out: { x: number; y: number; z: number; id: string }[] = [];
  for (let i = 0; i < m.data.length; i += 4) {
    out.push({ x: m.data[i], y: m.data[i + 1], z: m.data[i + 2], id: m.palette[m.data[i + 3]] });
  }
  return out;
}

const solidCube = (n: number) => new Uint32Array(n * n * n).fill(1);

describe("voxel model", () => {
  it("keeps only the visible shell of a solid block", () => {
    const m = model(
      buildLitematic({ name: "cube", regions: [{ size: { x: 5, y: 5, z: 5 }, palette: ["minecraft:air", "minecraft:stone"], blocks: solidCube(5) }] }),
    );
    expect(m.size).toEqual([5, 5, 5]);
    expect(m.scale).toBe(1);
    expect(m.data.length / 4).toBe(125 - 27);
    expect(m.palette).toEqual(["minecraft:stone"]);
  });

  it("places blocks at the right coordinates and skips air", () => {
    // 3x2x2, x fastest, then z, then y. Only two non-air blocks.
    const blocks = new Uint32Array(12);
    blocks[1] = 1; // x=1, y=0, z=0
    blocks[2 + 1 * 3 + 1 * 6] = 2; // x=2, z=1, y=1
    const m = model(
      buildLitematic({
        name: "pts",
        regions: [{ size: { x: 3, y: 2, z: 2 }, palette: ["minecraft:air", "minecraft:oak_planks", "minecraft:glass"], blocks }],
      }),
    );
    expect(voxels(m)).toEqual([
      { x: 1, y: 0, z: 0, id: "minecraft:oak_planks" },
      { x: 2, y: 1, z: 1, id: "minecraft:glass" },
    ]);
  });

  it("emits voxels sorted by layer (needed for the layer slider)", () => {
    const blocks = new Uint32Array(4 * 4 * 4).map((_, i) => (i % 3 === 0 ? 1 : 0));
    const ys = voxels(
      model(buildLitematic({ name: "s", regions: [{ size: { x: 4, y: 4, z: 4 }, palette: ["minecraft:air", "minecraft:dirt"], blocks }] })),
    ).map((v) => v.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
  });

  it("merges Litematica regions using their positions (incl. negative sizes)", () => {
    const { root, format } = readSchematicRoot(
      buildLitematic({
        name: "two",
        regions: [
          { size: { x: 2, y: 1, z: 1 }, palette: ["minecraft:air", "minecraft:stone"], blocks: [1, 1] },
          { size: { x: -2, y: 1, z: 1 }, palette: ["minecraft:air", "minecraft:dirt"], blocks: [1, 1] },
        ],
      }),
    );
    // Both regions sit at Position 0,0,0; the second extends towards -x.
    const m = buildVoxelModel(root, format)!;
    expect(m.size).toEqual([3, 1, 1]);
    const ids = voxels(m).sort((a, b) => a.x - b.x).map((v) => v.id);
    expect(ids[0]).toBe("minecraft:dirt");
    expect(ids[2]).toBe("minecraft:stone");
  });

  it("downsamples very large builds", () => {
    // 400×200×400 = 32M cells exceeds the grid budget → scale ≥ 2.
    const m = model(
      buildSponge({ version: 2, size: { x: 400, y: 200, z: 400 }, palette: ["minecraft:air", "minecraft:stone"], blocks: new Uint8Array(400 * 200 * 400).fill(1) }),
    );
    expect(m.scale).toBeGreaterThan(1);
    expect(m.size[0]).toBe(Math.ceil(400 / m.scale));
    expect(m.data.length / 4).toBeLessThanOrEqual(250_000);
  });

  it("supports Sponge, structure and legacy files", () => {
    const sponge = model(buildSponge({ version: 3, size: { x: 2, y: 1, z: 1 }, palette: ["minecraft:air", "minecraft:sand"], blocks: [1, 0] }));
    expect(voxels(sponge)).toEqual([{ x: 0, y: 0, z: 0, id: "minecraft:sand" }]);

    const structure = model(
      buildStructure({ size: { x: 3, y: 3, z: 3 }, palette: ["minecraft:air", "minecraft:torch"], blocks: [{ pos: [2, 1, 0], state: 1 }, { pos: [0, 0, 0], state: 0 }] }),
    );
    expect(voxels(structure)).toEqual([{ x: 2, y: 1, z: 0, id: "minecraft:torch" }]);

    const legacy = model(buildMcedit({ size: { x: 2, y: 1, z: 1 }, blocks: new Uint8Array([0, 35]) }));
    expect(voxels(legacy)).toEqual([{ x: 1, y: 0, z: 0, id: "minecraft:white_wool" }]);
  });

  it("round-trips through the binary encoding", () => {
    const m = model(
      buildLitematic({ name: "rt", regions: [{ size: { x: 3, y: 3, z: 3 }, palette: ["minecraft:air", "minecraft:stone", "minecraft:glass"], blocks: new Uint32Array(27).map((_, i) => i % 3) }] }),
    );
    const decoded = decodeVoxelModel(encodeVoxelModel(m));
    expect(decoded.size).toEqual(m.size);
    expect(decoded.scale).toBe(m.scale);
    expect(decoded.palette).toEqual(m.palette);
    expect(Array.from(decoded.data)).toEqual(Array.from(m.data));
    expect(() => decodeVoxelModel(new Uint8Array(30))).toThrow();
  });
});

describe("block colours", () => {
  it("resolves exact ids, wood families, dyes and fallbacks", () => {
    expect(blockColor("minecraft:stone")).toBe(0x7d7d7d);
    expect(blockColor("minecraft:spruce_stairs")).toBe(blockColor("minecraft:spruce_planks"));
    expect(blockColor("minecraft:stone_brick_stairs")).toBe(blockColor("minecraft:stone_bricks"));
    expect(blockColor("minecraft:red_wool")).toBe(0xa12722);
    expect(blockColor("minecraft:light_blue_concrete")).toBe(0x3aafd9);
    expect(blockColor("minecraft:cherry_leaves")).not.toBe(blockColor("minecraft:oak_leaves"));
    expect(blockColor("somemod:weird_block")).toBe(0x8f8f8f);
    expect(isTranslucent("minecraft:glass")).toBe(true);
    expect(isTranslucent("minecraft:tinted_glass")).toBe(false);
    expect(isTranslucent("minecraft:stone")).toBe(false);
  });
});
