/**
 * Approximate average colours for blocks, for the 3D viewer. Exact ids first,
 * then name-based rules (wood types, dye colours, materials), then grey.
 */

const DYES: Record<string, number> = {
  white: 0xe9ecec, orange: 0xf07613, magenta: 0xbd44b3, light_blue: 0x3aafd9, yellow: 0xf8c627, lime: 0x70b919,
  pink: 0xed8dac, gray: 0x3e4447, light_gray: 0x8e8e86, cyan: 0x158991, purple: 0x792aac, blue: 0x35399d,
  brown: 0x724728, green: 0x546d1b, red: 0xa12722, black: 0x141519,
};

const WOODS: Record<string, [planks: number, log: number]> = {
  oak: [0xa2834f, 0x6d5532], spruce: [0x735531, 0x3a2716], birch: [0xc0af79, 0xd8d6cf], jungle: [0xa07351, 0x564419],
  acacia: [0xa85a32, 0x67615a], dark_oak: [0x42301a, 0x3c2e1a], mangrove: [0x773632, 0x544433], cherry: [0xe2b2ab, 0x37211f],
  bamboo: [0xc1ad50, 0x8a8c3a], crimson: [0x653046, 0x5c1a1e], warped: [0x2b6963, 0x3a3a4d], pale_oak: [0xe3d9d6, 0x6e6560],
};

const EXACT: Record<string, number> = {
  stone: 0x7d7d7d, cobblestone: 0x7a7a7a, mossy_cobblestone: 0x6e7a5c, stone_bricks: 0x7a7a7a, mossy_stone_bricks: 0x737a64,
  cracked_stone_bricks: 0x767676, chiseled_stone_bricks: 0x777777, smooth_stone: 0x9f9f9f, andesite: 0x888889,
  polished_andesite: 0x848786, diorite: 0xbdbcbd, polished_diorite: 0xc1c1c3, granite: 0x956756, polished_granite: 0x9a6a59,
  deepslate: 0x505053, cobbled_deepslate: 0x4d4d51, deepslate_bricks: 0x464647, deepslate_tiles: 0x37373a,
  polished_deepslate: 0x484849, tuff: 0x6c6d66, calcite: 0xdfe0dc, blackstone: 0x2a2328, polished_blackstone: 0x35303b,
  polished_blackstone_bricks: 0x302a31, basalt: 0x505156, smooth_basalt: 0x48484e, obsidian: 0x0f0b19, crying_obsidian: 0x200a3c,
  bedrock: 0x555555, dirt: 0x866043, coarse_dirt: 0x77553b, rooted_dirt: 0x90684d, grass_block: 0x5d9b3a, podzol: 0x5b3f18,
  mycelium: 0x6f6265, mud: 0x3c393d, packed_mud: 0x8e6b50, mud_bricks: 0x89684f, dirt_path: 0x947a41, farmland: 0x8f6643,
  sand: 0xdbcfa3, red_sand: 0xbe6621, gravel: 0x837f7e, clay: 0xa0a6b3, sandstone: 0xd8cb94, smooth_sandstone: 0xe0d6aa,
  cut_sandstone: 0xd9ce9f, chiseled_sandstone: 0xd8ca9b, red_sandstone: 0xb5621f, smooth_red_sandstone: 0xb5621f,
  snow_block: 0xf9fefe, snow: 0xf9fefe, ice: 0x91b7fd, packed_ice: 0x8db4fa, blue_ice: 0x74a8fd, water: 0x3f76e4, lava: 0xd45a12,
  glass: 0xc5e3ea, glass_pane: 0xc5e3ea, tinted_glass: 0x2c2630, bricks: 0x966153, terracotta: 0x985e43, nether_bricks: 0x2c1519,
  red_nether_bricks: 0x450709, netherrack: 0x612626, soul_sand: 0x513e32, soul_soil: 0x4b3a2f, glowstone: 0xaa8b58,
  shroomlight: 0xf09a4b, end_stone: 0xdbde9e, end_stone_bricks: 0xdae0a2, purpur_block: 0xa97ea9, purpur_pillar: 0xab81ab,
  prismarine: 0x639c97, prismarine_bricks: 0x63aba0, dark_prismarine: 0x335b4b, sea_lantern: 0xacc8be,
  quartz_block: 0xece6df, smooth_quartz: 0xece6df, quartz_bricks: 0xeae5de, quartz_pillar: 0xebe6e0, chiseled_quartz_block: 0xe7e2da,
  iron_block: 0xdcdcdc, gold_block: 0xf6d03d, diamond_block: 0x62ede4, emerald_block: 0x2acb57, lapis_block: 0x1f438c,
  redstone_block: 0xaf1805, coal_block: 0x101010, netherite_block: 0x423d3f, copper_block: 0xc06c50, exposed_copper: 0xa17e68,
  weathered_copper: 0x6c9a6e, oxidized_copper: 0x52a385, amethyst_block: 0x8662bf, bookshelf: 0x75603a, hay_block: 0xa68b0c,
  pumpkin: 0xc6761c, carved_pumpkin: 0xc6761c, jack_o_lantern: 0xd6922b, melon: 0x6f911f, cactus: 0x587d27, sponge: 0xc4c04b,
  slime_block: 0x6fc05b, honey_block: 0xfbbc39, bone_block: 0xe4dfcf, moss_block: 0x596e2d, dried_kelp_block: 0x323b27,
  lantern: 0xf2c14e, soul_lantern: 0x5ec7c9, torch: 0xffd65a, sea_pickle: 0x6b7134, redstone_lamp: 0x5f361f,
  redstone_wire: 0xb3170d, observer: 0x5c5c5c, piston: 0x9a8a69, sticky_piston: 0x7d9a4a, hopper: 0x4a4a4c,
  dispenser: 0x6f6f6f, dropper: 0x6f6f6f, crafting_table: 0x83603a, furnace: 0x6e6e6e, chest: 0xa2782d, barrel: 0x8a6438,
  beacon: 0x75dcd7, target: 0xe2aa9e, tnt: 0xd8453c, note_block: 0x58392a, scaffolding: 0xaa8449, iron_bars: 0x8a8b8a,
  chain: 0x3d424b, anvil: 0x444444, cauldron: 0x4a494a, lectern: 0xab8a55, ladder: 0x7d6037, rail: 0x7d725e,
  white_concrete: 0xcfd5d6, magma_block: 0x8e3f1f, sculk: 0x0d1e24, reinforced_deepslate: 0x51544f,
};

function rule(name: string): number | undefined {
  if (EXACT[name] !== undefined) return EXACT[name];

  for (const [dye, c] of Object.entries(DYES)) {
    if (name.startsWith(`${dye}_`)) {
      const rest = name.slice(dye.length + 1);
      if (/^(wool|carpet|concrete|bed|banner)/.test(rest)) return rest.startsWith("concrete_powder") ? lighten(c, 1.15) : c;
      if (rest.startsWith("terracotta") || rest.startsWith("glazed_terracotta")) return mix(c, 0x985e43, 0.45);
      if (rest.startsWith("stained_glass")) return lighten(c, 1.2);
      if (rest.startsWith("shulker_box") || rest.startsWith("candle")) return c;
    }
  }

  for (const [wood, [planks, log]] of Object.entries(WOODS)) {
    if (!name.startsWith(`${wood}_`) && !name.startsWith(`stripped_${wood}_`)) continue;
    if (/_(log|wood|stem|hyphae)$/.test(name)) return name.startsWith("stripped_") ? planks : log;
    if (name.endsWith("_leaves")) return wood === "cherry" ? 0xe8a1bf : wood === "birch" ? 0x80a755 : 0x3e8e2f;
    return planks; // planks, stairs, slabs, fences, doors, trapdoors, signs…
  }

  const base = name.replace(/_(stairs|slab|wall|fence|fence_gate|pressure_plate|button|pane)$/, "");
  if (base !== name) {
    if (EXACT[base] !== undefined) return EXACT[base];
    if (EXACT[`${base}s`] !== undefined) return EXACT[`${base}s`]; // brick_stairs → bricks
    if (EXACT[`${base}_block`] !== undefined) return EXACT[`${base}_block`];
    return rule(base);
  }
  if (name.endsWith("_ore")) return name.includes("deepslate") ? 0x5d5d60 : 0x878787;
  if (name.includes("leaves")) return 0x3e8e2f;
  if (name.includes("glass")) return 0xc5e3ea;
  if (name.includes("copper")) return 0xc06c50;
  if (name.includes("brick")) return 0x966153;
  if (name.includes("quartz")) return 0xece6df;
  if (name.includes("sandstone")) return 0xd8cb94;
  if (/(grass|fern|vine|kelp|seagrass|sapling|bush|lily)/.test(name)) return 0x5a8f2c;
  if (/(flower|tulip|poppy|dandelion|orchid|allium|rose|peony|lilac)/.test(name)) return 0xd9534f;
  return undefined;
}

function lighten(c: number, f: number) {
  return mix(c, 0xffffff, Math.max(0, Math.min(1, f - 1)));
}

function mix(a: number, b: number, t: number) {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

const cache = new Map<string, number>();

/** 0xRRGGBB for a block id like "minecraft:spruce_stairs". */
export function blockColor(id: string): number {
  let c = cache.get(id);
  if (c === undefined) {
    const name = id.includes(":") ? id.slice(id.indexOf(":") + 1) : id;
    c = rule(name) ?? 0x8f8f8f;
    cache.set(id, c);
  }
  return c;
}

/** Blocks rendered see-through in the viewer. */
export function isTranslucent(id: string) {
  return /glass|ice$|water|slime|honey/.test(id) && !id.endsWith("tinted_glass");
}
