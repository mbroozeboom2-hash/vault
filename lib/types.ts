export type AssetType = "bld" | "pad" | "prp" | "map" | "ui" | "scr" | "vfx" | "npc" | "snd";
export type Role = "viewer" | "contributor" | "admin" | "owner";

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

export const ROLE_LABELS: Record<Role, string> = {
  viewer: "Kijker",
  contributor: "Bijdrager",
  admin: "Beheerder",
  owner: "Eigenaar",
};

export const canEdit = (r: Role | null) => r === "contributor" || r === "admin" || r === "owner";
export const canManage = (r: Role | null) => r === "admin" || r === "owner";

export type AssetRow = {
  code: string;
  name: string;
  type: AssetType;
  game_id: string | null;
  tags: string[];
  status: string;
  version: number;
  build_script: string | null;
  rbxmx_path: string | null;
  roblox_asset_id: number | null;
  size_studs: string | null;
  part_count: number | null;
  updated_at: string;
  games: { name: string } | null;
};
