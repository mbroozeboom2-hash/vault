// Voorbeelddata voor fase 1. In fase 2 komt dit uit Supabase (zie supabase/schema.sql).

export type AssetType = "bld" | "pad" | "prp" | "map" | "ui" | "scr" | "vfx" | "npc" | "snd";

export type Mesh = { name: string; meshId: string | null; triangles: number | null };

export type Asset = {
  code: string;
  name: string;
  type: AssetType;
  game: string;
  tags: string[];
  version: number;
  storage: string[];
  photos: number;
  meshes: Mesh[];
};

export type Concept = {
  code: string;
  name: string;
  pitch: string | null;
  assets: string[];
};

export const TYPE_LABELS: Record<AssetType, { plural: string; single: string }> = {
  bld: { plural: "Gebouwen", single: "Gebouw" },
  pad: { plural: "Paden", single: "Pad" },
  prp: { plural: "Props", single: "Prop" },
  map: { plural: "Maps & zones", single: "Map" },
  ui: { plural: "UI", single: "UI" },
  scr: { plural: "Scripts", single: "Script" },
  vfx: { plural: "VFX", single: "VFX" },
  npc: { plural: "Personages", single: "NPC" },
  snd: { plural: "Geluiden", single: "Geluid" },
};

const m = (name: string): Mesh => ({ name, meshId: null, triangles: null });

export const ASSETS: Asset[] = [
  { code: "BLD-0012", name: "Skihut met liftstation", type: "bld", game: "Escape Avalanche", tags: ["winter", "lobby"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "BLD-0018", name: "Trails & Auras shop", type: "bld", game: "Escape Avalanche", tags: ["shop", "winter"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "BLD-0019", name: "Premium shop", type: "bld", game: "Escape Avalanche", tags: ["shop", "robux"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "PRP-0031", name: "Kerstboom groot", type: "prp", game: "Escape Avalanche", tags: ["decor", "kerst"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "VFX-0003", name: "Sneeuwstuif bij landing", type: "vfx", game: "Escape Avalanche", tags: ["particles"], version: 1, storage: ["Bouwscript"], photos: 2, meshes: [] },
  { code: "BLD-0027", name: "Colosseum 1:1", type: "bld", game: "Leaning Tower of Giza", tags: ["italië", "wonder"], version: 3, storage: ["Bouwscript", ".rbxmx"], photos: 6, meshes: [m("Boog_Buitenring"), m("Zuil_Dorisch"), m("Tribune_Segment")] },
  { code: "BLD-0028", name: "Scheve toren – bouwfases", type: "bld", game: "Leaning Tower of Giza", tags: ["italië", "fases"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "PRP-0044", name: "Pizza met ananas", type: "prp", game: "Clean All The Pineapple", tags: ["eten"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "PRP-0052", name: "Winkelwagen", type: "prp", game: "Clean All The Carts", tags: ["interactief"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "MAP-0002", name: "Copperstone Mine – ingang", type: "map", game: "Mine Deeper", tags: ["mijn", "spawn"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "PAD-0006", name: "Kiezelpad modulair", type: "pad", game: "Garden Guardians", tags: ["tuin", "modulair"], version: 1, storage: ["Bouwscript"], photos: 6, meshes: [] },
  { code: "UI-0009", name: "Shopvenster (template)", type: "ui", game: "Algemeen", tags: ["shop", "herbruikbaar"], version: 1, storage: ["Bouwscript"], photos: 2, meshes: [] },
  { code: "SCR-0015", name: "Leaderboardsysteem", type: "scr", game: "Algemeen", tags: ["datastore"], version: 1, storage: ["Bouwscript"], photos: 1, meshes: [] },
];

export const CONCEPTS: Concept[] = [
  { code: "CPT-0003", name: "Clean All The Carts!", pitch: null, assets: ["PRP-0052", "UI-0009", "SCR-0015"] },
  { code: "CPT-0005", name: "Build the Leaning Tower of Giza", pitch: null, assets: ["BLD-0027", "BLD-0028"] },
];

export const getAsset = (code: string) => ASSETS.find((a) => a.code.toLowerCase() === code.toLowerCase());
export const getConcept = (code: string) => CONCEPTS.find((c) => c.code.toLowerCase() === code.toLowerCase());
