import "server-only";
import { createHash } from "crypto";
import { getAdmin } from "./admin";

export type Agent = { id: string; name: string; role: "viewer" | "contributor" | "admin" | "owner" };

const TYPES = ["bld", "pad", "prp", "map", "ui", "scr", "vfx", "npc", "snd"] as const;
type AssetType = (typeof TYPES)[number];
const VIEWS = ["schuin", "voor", "zij", "boven", "detail", "in-game"] as const;
const MAX_UPLOAD = 4 * 1024 * 1024;

export class ToolError extends Error {}

export async function authenticate(key: string | null): Promise<Agent | null> {
  if (!key || !key.startsWith("vlt_")) return null;
  const hash = createHash("sha256").update(key).digest("hex");
  const db = getAdmin();
  const { data } = await db.from("agent_keys").select("id,name,role,revoked_at").eq("key_hash", hash).maybeSingle();
  if (!data || data.revoked_at) return null;
  await db.from("agent_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return { id: data.id, name: data.name, role: data.role };
}

const canWrite = (a: Agent) => a.role !== "viewer";
const canDelete = (a: Agent) => a.role === "admin" || a.role === "owner";
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");

function str(v: unknown, field: string, required = false): string | undefined {
  if (v === undefined || v === null || v === "") {
    if (required) throw new ToolError(`'${field}' is verplicht.`);
    return undefined;
  }
  if (typeof v !== "string") throw new ToolError(`'${field}' moet tekst zijn.`);
  return v;
}

function normCode(v: unknown) {
  return (str(v, "code", true) as string).trim().toUpperCase();
}

async function log(agent: Agent, action: string, target: string) {
  await getAdmin().from("activity_log").insert({ action: `${agent.name}: ${action}`, target, agent_key: agent.id });
}

async function resolveGame(name: string | undefined): Promise<string | null> {
  if (!name) return null;
  const id = slug(name);
  if (!id) return null;
  await getAdmin().from("games").upsert({ id, name: name.trim() }, { onConflict: "id", ignoreDuplicates: true });
  return id;
}

async function nextCode(prefix: string, table: "assets" | "concepts") {
  const { data } = await getAdmin().from(table).select("code").like("code", `${prefix}-%`).order("code", { ascending: false }).limit(1);
  const last = data?.[0]?.code as string | undefined;
  const n = last ? parseInt(last.split("-")[1], 10) + 1 : 1;
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

async function readBinary(args: Record<string, unknown>, urlField: string, b64Field: string): Promise<{ bytes: Buffer; type: string } | null> {
  const url = str(args[urlField], urlField);
  const b64 = str(args[b64Field], b64Field);
  if (url) {
    if (!url.startsWith("https://")) throw new ToolError(`'${urlField}' moet met https:// beginnen.`);
    const res = await fetch(url);
    if (!res.ok) throw new ToolError(`Kon ${url} niet ophalen (HTTP ${res.status}).`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_UPLOAD) throw new ToolError("Bestand is groter dan 4 MB.");
    return { bytes, type: res.headers.get("content-type") ?? "application/octet-stream" };
  }
  if (b64) {
    const clean = b64.replace(/^data:([^;]+);base64,/, "");
    const type = b64.match(/^data:([^;]+);base64,/)?.[1] ?? "application/octet-stream";
    const bytes = Buffer.from(clean, "base64");
    if (bytes.length > MAX_UPLOAD) throw new ToolError("Bestand is groter dan 4 MB.");
    return { bytes, type };
  }
  return null;
}

async function signed(bucket: string, paths: string[]) {
  if (!paths.length) return {} as Record<string, string>;
  const { data } = await getAdmin().storage.from(bucket).createSignedUrls(paths, 3600);
  const out: Record<string, string> = {};
  data?.forEach((d) => { if (d.path && d.signedUrl) out[d.path] = d.signedUrl; });
  return out;
}

async function robloxThumbnail(assetId: number): Promise<{ bytes: Buffer; type: string } | null> {
  const url = `https://thumbnails.roblox.com/v1/assets?assetIds=${assetId}&returnPolicy=PlaceHolder&size=420x420&format=Png&isCircular=false`;
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url);
    if (res.ok) {
      const json = (await res.json()) as { data?: { state?: string; imageUrl?: string }[] };
      const t = json.data?.[0];
      if (t?.state === "Completed" && t.imageUrl) {
        const img = await fetch(t.imageUrl);
        if (img.ok) return { bytes: Buffer.from(await img.arrayBuffer()), type: img.headers.get("content-type") ?? "image/png" };
      }
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  return null;
}

async function savePhoto(code: string, view: string, file: { bytes: Buffer; type: string }) {
  const db = getAdmin();
  const ext = file.type.includes("jpeg") || file.type.includes("jpg") ? "jpg" : file.type.includes("webp") ? "webp" : "png";
  const path = `${code}/${view}-${Date.now()}.${ext}`;
  const { error } = await db.storage.from("photos").upload(path, file.bytes, { contentType: file.type.startsWith("image/") ? file.type : `image/${ext}` });
  if (error) throw new ToolError(error.message);
  const { data: old } = await db.from("asset_photos").select("id,path").eq("code", code).eq("view", view);
  if (old?.length) {
    await db.storage.from("photos").remove(old.map((o) => o.path));
    await db.from("asset_photos").delete().in("id", old.map((o) => o.id));
  }
  await db.from("asset_photos").insert({ code, view, path });
}

// ---------- Tools ----------

export const TOOLS = [
  {
    name: "vault_search",
    description: "Zoek assets in de Asset Vault op naam, code, tag, type of game. Gebruik dit eerst om te kijken of iets al bestaat voordat je iets nieuws bouwt.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Zoekterm (naam, code of tag)" },
        type: { type: "string", enum: [...TYPES], description: "bld=gebouw, pad=pad, prp=prop, map=map/zone, ui, scr=script, vfx, npc, snd=geluid" },
        game: { type: "string", description: "Naam van de game" },
        limit: { type: "number", description: "Max aantal resultaten (standaard 25)" },
      },
    },
  },
  {
    name: "vault_get",
    description: "Haal één asset op met code (bijv. BLD-0027): bouwscript (Luau), gegevens, foto- en meshlinks, versies en concepten waarin het zit. Gebruik het bouwscript om het asset in Roblox Studio te plaatsen of te reworken.",
    inputSchema: { type: "object", properties: { code: { type: "string" } }, required: ["code"] },
  },
  {
    name: "vault_put",
    description: "Sla een nieuw asset op in de vault en krijg een code terug. Geef altijd een bouwscript (Luau dat het model opnieuw opbouwt) of een roblox_asset_id mee. Naam in gewone woorden: 'Skihut met liftstation'.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        type: { type: "string", enum: [...TYPES] },
        game: { type: "string", description: "Naam van de game, of leeg voor algemeen" },
        tags: { type: "array", items: { type: "string" } },
        build_script: { type: "string", description: "Luau-script dat het asset opbouwt" },
        roblox_asset_id: { type: "number" },
        size_studs: { type: "string", description: "Bijv. '120 x 48 x 120'" },
        part_count: { type: "number" },
        status: { type: "string", enum: ["concept", "klaar", "verouderd"] },
        note: { type: "string", description: "Korte notitie voor versie 1" },
        meshes: { type: "array", items: { type: "object", properties: { name: { type: "string" }, mesh_id: { type: "number" } } }, description: "MeshParts in het model" },
      },
      required: ["name", "type"],
    },
  },
  {
    name: "vault_update",
    description: "Sla een nieuwe versie op van een bestaand asset (bijv. na een rework). De code blijft gelijk, het versienummer gaat omhoog.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        note: { type: "string", description: "Wat er veranderd is" },
        name: { type: "string" },
        game: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        build_script: { type: "string" },
        roblox_asset_id: { type: "number" },
        size_studs: { type: "string" },
        part_count: { type: "number" },
        status: { type: "string", enum: ["concept", "klaar", "verouderd"] },
      },
      required: ["code", "note"],
    },
  },
  {
    name: "vault_add_photo",
    description: `Voeg een foto toe aan een asset. Vaste hoeken: ${VIEWS.join(", ")}. Geef image_url (https), image_base64 (png/jpg, max 4 MB) of roblox_asset_id (dan wordt de Roblox-thumbnail gebruikt). Een bestaande foto met dezelfde hoek wordt vervangen.`,
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        view: { type: "string", enum: [...VIEWS] },
        image_url: { type: "string" },
        image_base64: { type: "string" },
        roblox_asset_id: { type: "number", description: "Gebruik de thumbnail van dit Roblox-asset" },
      },
      required: ["code", "view"],
    },
  },
  {
    name: "vault_add_mesh",
    description: "Registreer een mesh bij een asset: naam, MeshId, aantal driehoeken en eventueel het bestand (.obj/.fbx via file_url of file_base64, max 4 MB).",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        name: { type: "string" },
        mesh_id: { type: "number" },
        triangles: { type: "number" },
        file_url: { type: "string" },
        file_base64: { type: "string" },
        file_name: { type: "string", description: "Bijv. 'Boog_Buitenring.obj'" },
      },
      required: ["code", "name"],
    },
  },
  {
    name: "vault_concept_get",
    description: "Haal een game-concept op (bijv. CPT-0003) met blueprint en de assets in bouwvolgorde.",
    inputSchema: { type: "object", properties: { code: { type: "string" } }, required: ["code"] },
  },
  {
    name: "vault_concept_put",
    description: "Maak of werk een game-concept bij. Blueprint = pitch, core loop, systemen, monetisatie (game passes en developer products) en bouwvolgorde, zodat de hele game in één keer gebouwd kan worden. Zonder code wordt een nieuwe CPT-code gemaakt.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        name: { type: "string" },
        game: { type: "string" },
        pitch: { type: "string" },
        blueprint: { type: "string" },
        asset_codes: { type: "array", items: { type: "string" }, description: "Asset-codes in bouwvolgorde" },
      },
      required: ["name"],
    },
  },
  {
    name: "vault_put_many",
    description: "Sla tot 100 assets in één keer op (zonder foto's; daarna vault_fill_photos). Per item: name, type, game, tags, roblox_asset_id, size_studs, part_count, note, meshes [{name, mesh_id}].",
    inputSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" }, type: { type: "string", enum: [...TYPES] }, game: { type: "string" },
              tags: { type: "array", items: { type: "string" } }, roblox_asset_id: { type: "number" },
              size_studs: { type: "string" }, part_count: { type: "number" }, note: { type: "string" },
              meshes: { type: "array", items: { type: "object", properties: { name: { type: "string" }, mesh_id: { type: "number" } } } },
            },
            required: ["name", "type"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "vault_fill_photos",
    description: "Haal Roblox-thumbnails op voor assets met een roblox_asset_id maar nog zonder foto. Werkt ongeveer 45 seconden per aanroep; roep opnieuw aan zolang 'remaining' > 0.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "vault_list",
    description: "Overzicht van de vault: games, aantallen per type en alle game-concepten.",
    inputSchema: { type: "object", properties: {} },
  },
];

export const INSTRUCTIONS = `Dit is de Asset Vault: de gedeelde bibliotheek met Roblox-assets en game-concepten.
Werkwijze:
- Zoek eerst met vault_search of iets al bestaat; hergebruik liever dan opnieuw bouwen.
- Na elk bouwwerk in Roblox Studio: sla het op met vault_put (met Luau-bouwscript), voeg foto's toe met vault_add_photo (hoeken: schuin, voor, zij, boven, detail, in-game) en meshes met vault_add_mesh. Meld de code aan de gebruiker.
- Codes: BLD gebouw, PAD pad, PRP prop, MAP map/zone, UI, SCR script, VFX effect, NPC personage, SND geluid, CPT concept. Een code verandert nooit.
- "vault:rework CODE" = haal op met vault_get, bouw het om, sla op met vault_update.
- "vault:place CODE" = haal op met vault_get en bouw het in de open place.
- "vault:build CPT-XXXX" = haal het concept op met vault_concept_get en bouw de hele game volgens de blueprint.
- Namen in het Nederlands, beschrijvend: 'Skihut met liftstation'. In Studio heet het model CODE_Naam.`;

export async function callTool(agent: Agent, name: string, args: Record<string, unknown>): Promise<unknown> {
  const db = getAdmin();
  const needWrite = () => { if (!canWrite(agent)) throw new ToolError("Deze sleutel mag alleen lezen."); };

  switch (name) {
    case "vault_search": {
      const q = str(args.query, "query")?.toLowerCase();
      const type = str(args.type, "type");
      const game = str(args.game, "game");
      const limit = Math.min(Number(args.limit) || 25, 100);
      let query = db.from("assets").select("code,name,type,tags,version,status,game_id,games(name),asset_photos(count),asset_meshes(count)").order("updated_at", { ascending: false });
      if (type) query = query.eq("type", type);
      if (game) query = query.eq("game_id", slug(game));
      const { data, error } = await query.limit(500);
      if (error) throw new ToolError(error.message);
      type Row = { code: string; name: string; type: string; tags: string[]; version: number; status: string; games: { name: string } | null; asset_photos: { count: number }[]; asset_meshes: { count: number }[] };
      const rows = ((data ?? []) as unknown as Row[]).filter((r) => !q || `${r.code} ${r.name} ${r.tags.join(" ")} ${r.games?.name ?? ""}`.toLowerCase().includes(q));
      return {
        total: rows.length,
        assets: rows.slice(0, limit).map((r) => ({
          code: r.code, name: r.name, type: r.type, game: r.games?.name ?? "Algemeen", tags: r.tags,
          version: r.version, status: r.status, photos: r.asset_photos[0]?.count ?? 0, meshes: r.asset_meshes[0]?.count ?? 0,
        })),
      };
    }

    case "vault_get": {
      const code = normCode(args.code);
      const { data: a } = await db.from("assets").select("*, games(name)").eq("code", code).maybeSingle();
      if (!a) throw new ToolError(`Geen asset met code ${code}.`);
      const [{ data: ph }, { data: me }, { data: ve }, { data: co }] = await Promise.all([
        db.from("asset_photos").select("view,path").eq("code", code).order("id"),
        db.from("asset_meshes").select("name,mesh_id,triangles,file_path").eq("code", code).order("id"),
        db.from("asset_versions").select("version,note,created_at").eq("code", code).order("version", { ascending: false }),
        db.from("concept_assets").select("step,concepts(code,name)").eq("asset_code", code),
      ]);
      const photos = (ph ?? []) as { view: string; path: string }[];
      const meshes = (me ?? []) as { name: string; mesh_id: number | null; triangles: number | null; file_path: string | null }[];
      const pUrls = await signed("photos", photos.map((p) => p.path));
      const mUrls = await signed("meshes", meshes.filter((m) => m.file_path).map((m) => m.file_path as string));
      return {
        code: a.code, name: a.name, type: a.type, game: a.games?.name ?? "Algemeen", tags: a.tags, status: a.status,
        version: a.version, size_studs: a.size_studs, part_count: a.part_count, roblox_asset_id: a.roblox_asset_id,
        build_script: a.build_script,
        photos: photos.map((p) => ({ view: p.view, url: pUrls[p.path] ?? null })),
        meshes: meshes.map((m) => ({ name: m.name, mesh_id: m.mesh_id, triangles: m.triangles, file_url: m.file_path ? mUrls[m.file_path] ?? null : null })),
        versions: ve ?? [],
        used_in: ((co ?? []) as unknown as { concepts: { code: string; name: string } | null }[]).map((c) => c.concepts).filter(Boolean),
      };
    }

    case "vault_put": {
      needWrite();
      const name = str(args.name, "name", true) as string;
      const type = str(args.type, "type", true) as AssetType;
      if (!TYPES.includes(type)) throw new ToolError(`Onbekend type '${type}'.`);
      const game_id = await resolveGame(str(args.game, "game"));
      const row = {
        name: name.trim(), type, game_id,
        tags: Array.isArray(args.tags) ? (args.tags as unknown[]).map(String) : [],
        build_script: str(args.build_script, "build_script") ?? null,
        roblox_asset_id: typeof args.roblox_asset_id === "number" ? args.roblox_asset_id : null,
        size_studs: str(args.size_studs, "size_studs") ?? null,
        part_count: typeof args.part_count === "number" ? args.part_count : null,
        status: str(args.status, "status") ?? "klaar",
        version: 1,
      };
      let code = "";
      for (let attempt = 0; attempt < 3; attempt++) {
        code = await nextCode(type.toUpperCase(), "assets");
        const { error } = await db.from("assets").insert({ code, ...row });
        if (!error) break;
        if (error.code !== "23505" || attempt === 2) throw new ToolError(error.message);
      }
      await db.from("asset_versions").insert({ code, version: 1, note: str(args.note, "note") ?? "Eerste versie", build_script: row.build_script, agent_key: agent.id });
      if (Array.isArray(args.meshes) && args.meshes.length) {
        await db.from("asset_meshes").insert((args.meshes as Record<string, unknown>[]).slice(0, 200).map((m) => ({
          code, name: String(m.name ?? "Mesh"), mesh_id: typeof m.mesh_id === "number" ? m.mesh_id : null, triangles: null, file_path: null,
        })));
      }
      await log(agent, "asset opgeslagen", code);
      let photo = "geen";
      if (row.roblox_asset_id) {
        const thumb = await robloxThumbnail(row.roblox_asset_id).catch(() => null);
        if (thumb) { await savePhoto(code, "schuin", thumb); photo = "Roblox-thumbnail opgeslagen als 'schuin'"; }
        else photo = "thumbnail nog niet klaar; probeer later vault_add_photo met roblox_asset_id";
      }
      return { code, version: 1, photo, message: `Opgeslagen als ${code}.` };
    }

    case "vault_update": {
      needWrite();
      const code = normCode(args.code);
      const note = str(args.note, "note", true);
      const { data: a } = await db.from("assets").select("version,build_script").eq("code", code).maybeSingle();
      if (!a) throw new ToolError(`Geen asset met code ${code}.`);
      const version = a.version + 1;
      const changes: Record<string, unknown> = { version, updated_at: new Date().toISOString() };
      if (args.name !== undefined) changes.name = str(args.name, "name");
      if (args.game !== undefined) changes.game_id = await resolveGame(str(args.game, "game"));
      if (Array.isArray(args.tags)) changes.tags = (args.tags as unknown[]).map(String);
      if (args.build_script !== undefined) changes.build_script = str(args.build_script, "build_script");
      if (typeof args.roblox_asset_id === "number") changes.roblox_asset_id = args.roblox_asset_id;
      if (args.size_studs !== undefined) changes.size_studs = str(args.size_studs, "size_studs");
      if (typeof args.part_count === "number") changes.part_count = args.part_count;
      if (args.status !== undefined) changes.status = str(args.status, "status");
      const { data: upd, error } = await db.from("assets").update(changes).eq("code", code).eq("version", a.version).select("code");
      if (error) throw new ToolError(error.message);
      if (!upd?.length) throw new ToolError(`${code} is net door iemand anders bijgewerkt. Haal hem opnieuw op met vault_get en probeer het nog eens.`);
      await db.from("asset_versions").insert({ code, version, note, build_script: (changes.build_script as string | undefined) ?? a.build_script, agent_key: agent.id });
      await log(agent, `nieuwe versie v${version}`, code);
      let photo = "ongewijzigd";
      if (typeof args.roblox_asset_id === "number") {
        const thumb = await robloxThumbnail(args.roblox_asset_id).catch(() => null);
        if (thumb) { await savePhoto(code, "schuin", thumb); photo = "nieuwe Roblox-thumbnail opgeslagen"; }
        else photo = "thumbnail nog niet klaar";
      }
      return { code, version, photo, message: `${code} bijgewerkt naar v${version}.` };
    }

    case "vault_add_photo": {
      needWrite();
      const code = normCode(args.code);
      const view = str(args.view, "view", true) as string;
      if (!(VIEWS as readonly string[]).includes(view)) throw new ToolError(`Hoek moet een van ${VIEWS.join(", ")} zijn.`);
      const { data: a } = await db.from("assets").select("code").eq("code", code).maybeSingle();
      if (!a) throw new ToolError(`Geen asset met code ${code}.`);
      let file = await readBinary(args, "image_url", "image_base64");
      if (!file && typeof args.roblox_asset_id === "number") {
        file = await robloxThumbnail(args.roblox_asset_id);
        if (!file) throw new ToolError("Roblox heeft de thumbnail nog niet klaar. Probeer het over een minuut opnieuw.");
      }
      if (!file) throw new ToolError("Geef image_url, image_base64 of roblox_asset_id.");
      if (!file.type.startsWith("image/") && file.type !== "application/octet-stream") throw new ToolError("Dit is geen afbeelding.");
      await savePhoto(code, view, file);
      await log(agent, `foto (${view}) toegevoegd`, code);
      return { code, view, message: "Foto opgeslagen." };
    }

    case "vault_add_mesh": {
      needWrite();
      const code = normCode(args.code);
      const name = str(args.name, "name", true) as string;
      const { data: a } = await db.from("assets").select("code").eq("code", code).maybeSingle();
      if (!a) throw new ToolError(`Geen asset met code ${code}.`);
      let file_path: string | null = null;
      const file = await readBinary(args, "file_url", "file_base64");
      if (file) {
        const fname = (str(args.file_name, "file_name") ?? `${name}.obj`).replace(/[^\w.-]/g, "_");
        file_path = `${code}/${Date.now()}-${fname}`;
        const { error } = await db.storage.from("meshes").upload(file_path, file.bytes, { contentType: "application/octet-stream" });
        if (error) throw new ToolError(error.message);
      }
      await db.from("asset_meshes").insert({
        code, name,
        mesh_id: typeof args.mesh_id === "number" ? args.mesh_id : null,
        triangles: typeof args.triangles === "number" ? args.triangles : null,
        file_path,
      });
      await log(agent, `mesh ${name} toegevoegd`, code);
      return { code, name, message: file_path ? "Mesh met bestand opgeslagen." : "Mesh geregistreerd (zonder bestand)." };
    }

    case "vault_concept_get": {
      const code = normCode(args.code);
      const { data: c } = await db.from("concepts").select("code,name,pitch,blueprint,games(name)").eq("code", code).maybeSingle();
      if (!c) throw new ToolError(`Geen concept met code ${code}.`);
      const { data: steps } = await db.from("concept_assets").select("step,assets(code,name,type)").eq("concept_code", code).order("step");
      return { ...c, assets: ((steps ?? []) as unknown as { step: number; assets: unknown }[]).map((s) => ({ step: s.step, ...(s.assets as object) })) };
    }

    case "vault_concept_put": {
      needWrite();
      const name = str(args.name, "name", true) as string;
      const code = args.code ? normCode(args.code) : await nextCode("CPT", "concepts");
      const row: Record<string, unknown> = { code, name: name.trim(), updated_at: new Date().toISOString() };
      if (args.game !== undefined) row.game_id = await resolveGame(str(args.game, "game"));
      if (args.pitch !== undefined) row.pitch = str(args.pitch, "pitch");
      if (args.blueprint !== undefined) row.blueprint = str(args.blueprint, "blueprint");
      const { error } = await db.from("concepts").upsert(row, { onConflict: "code" });
      if (error) throw new ToolError(error.message);
      if (Array.isArray(args.asset_codes)) {
        const codes = (args.asset_codes as unknown[]).map((c) => String(c).trim().toUpperCase());
        const { data: existing } = await db.from("assets").select("code").in("code", codes);
        const found = new Set((existing ?? []).map((e) => e.code as string));
        const missing = codes.filter((c) => !found.has(c));
        await db.from("concept_assets").delete().eq("concept_code", code);
        const rows = codes.filter((c) => found.has(c)).map((c, i) => ({ concept_code: code, asset_code: c, step: i + 1 }));
        if (rows.length) await db.from("concept_assets").insert(rows);
        await log(agent, "concept bijgewerkt", code);
        return { code, message: `Concept ${code} opgeslagen.`, missing_assets: missing };
      }
      await log(agent, "concept bijgewerkt", code);
      return { code, message: `Concept ${code} opgeslagen.` };
    }

    case "vault_list": {
      const [{ data: games }, { data: assets }, { data: concepts }] = await Promise.all([
        db.from("games").select("id,name").order("name"),
        db.from("assets").select("type,game_id"),
        db.from("concepts").select("code,name").order("code"),
      ]);
      const perType: Record<string, number> = {};
      (assets ?? []).forEach((a) => { perType[a.type] = (perType[a.type] ?? 0) + 1; });
      return { games: games ?? [], assets_per_type: perType, total_assets: assets?.length ?? 0, concepts: concepts ?? [] };
    }

    case "vault_put_many": {
      needWrite();
      const items = Array.isArray(args.items) ? (args.items as Record<string, unknown>[]) : [];
      if (!items.length) throw new ToolError("'items' is leeg.");
      if (items.length > 100) throw new ToolError("Maximaal 100 items per keer.");
      const counters: Record<string, number> = {};
      const out: { name: string; code?: string; error?: string }[] = [];
      for (const it of items) {
        try {
          const name = (str(it.name, "name", true) as string).trim();
          const type = str(it.type, "type", true) as AssetType;
          if (!TYPES.includes(type)) throw new ToolError(`Onbekend type '${type}'.`);
          const prefix = type.toUpperCase();
          if (counters[prefix] === undefined) {
            const last = (await nextCode(prefix, "assets")).split("-")[1];
            counters[prefix] = parseInt(last, 10);
          }
          const code = `${prefix}-${String(counters[prefix]++).padStart(4, "0")}`;
          const row = {
            code, name, type, version: 1, status: "klaar",
            game_id: await resolveGame(str(it.game, "game")),
            tags: Array.isArray(it.tags) ? (it.tags as unknown[]).map(String) : [],
            roblox_asset_id: typeof it.roblox_asset_id === "number" ? it.roblox_asset_id : null,
            size_studs: str(it.size_studs, "size_studs") ?? null,
            part_count: typeof it.part_count === "number" ? it.part_count : null,
          };
          const { error } = await db.from("assets").insert(row);
          if (error) throw new ToolError(error.message);
          await db.from("asset_versions").insert({ code, version: 1, note: str(it.note, "note") ?? "Eerste versie", agent_key: agent.id });
          const meshes = Array.isArray(it.meshes) ? (it.meshes as Record<string, unknown>[]) : [];
          if (meshes.length) {
            await db.from("asset_meshes").insert(meshes.slice(0, 200).map((m) => ({
              code, name: String(m.name ?? "Mesh"), mesh_id: typeof m.mesh_id === "number" ? m.mesh_id : null, triangles: null, file_path: null,
            })));
          }
          out.push({ name, code });
        } catch (e) {
          out.push({ name: String(it.name ?? "?"), error: (e as Error).message });
        }
      }
      await log(agent, `${out.filter((o) => o.code).length} assets in bulk opgeslagen`, "bulk");
      return { saved: out.filter((o) => o.code).length, failed: out.filter((o) => o.error).length, results: out };
    }

    case "vault_fill_photos": {
      const started = Date.now();
      const { data: rows } = await db.from("assets").select("code,roblox_asset_id,asset_photos(count)").not("roblox_asset_id", "is", null).neq("status", "verouderd").limit(1000);
      const todo = ((rows ?? []) as unknown as { code: string; roblox_asset_id: number; asset_photos: { count: number }[] }[])
        .filter((r) => (r.asset_photos[0]?.count ?? 0) === 0);
      let done = 0;
      const pending: string[] = [];
      const problems: string[] = [];
      for (let k = 0; k < todo.length; k += 50) {
        if (Date.now() - started > 40000) break;
        const chunk = todo.slice(k, k + 50);
        const ids = chunk.map((r) => r.roblox_asset_id).join(",");
        const url = `https://thumbnails.roblox.com/v1/assets?assetIds=${ids}&returnPolicy=PlaceHolder&size=420x420&format=Png&isCircular=false`;
        let res: Response | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          res = await fetch(url, { headers: { accept: "application/json", "user-agent": "AssetVault/1.0" } }).catch(() => null);
          if (res?.ok) break;
          problems.push(`thumbnails ${res ? res.status : "netwerkfout"}`);
          await new Promise((r) => setTimeout(r, 3000));
        }
        if (!res?.ok) { pending.push(...chunk.map((r) => r.code)); continue; }
        const json = (await res.json()) as { data?: { targetId: number; state?: string; imageUrl?: string }[] };
        const byId = new Map((json.data ?? []).map((t) => [String(t.targetId), t]));
        const jobs = chunk.map(async (r) => {
          const t = byId.get(String(r.roblox_asset_id));
          if (!(t?.state === "Completed" && t.imageUrl)) { pending.push(r.code); if (t?.state && t.state !== "Pending") problems.push(`${r.code}: ${t.state}`); return; }
          const img = await fetch(t.imageUrl).catch(() => null);
          if (!img?.ok) { pending.push(r.code); problems.push(`${r.code}: afbeelding ${img ? img.status : "netwerkfout"}`); return; }
          try {
            await savePhoto(r.code, "schuin", { bytes: Buffer.from(await img.arrayBuffer()), type: img.headers.get("content-type") ?? "image/png" });
            done++;
          } catch (e) { pending.push(r.code); problems.push(`${r.code}: ${(e as Error).message}`); }
        });
        for (let j = 0; j < jobs.length; j += 10) await Promise.all(jobs.slice(j, j + 10));
      }
      const remaining = todo.length - done;
      return { filled: done, remaining, not_ready_yet: pending.slice(0, 20), problems: [...new Set(problems)].slice(0, 10) };
    }

    default:
      throw new ToolError(`Onbekende tool '${name}'.`);
  }
}

export { canDelete };
