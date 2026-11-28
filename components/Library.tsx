"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import CopyButton from "./CopyButton";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import { canManage } from "@/lib/types";
import { TYPE_LABELS, type AssetType } from "@/lib/types";

type Item = {
  set: string | null;
  status: string;
  code: string;
  name: string;
  type: AssetType;
  tags: string[];
  game: string;
  photos: number;
  meshes: number;
  thumb: string | null;
};

type Filter = "all" | AssetType;

export default function Library() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [type, setType] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [onlyMeshes, setOnlyMeshes] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const [reload, setReload] = useState(0);
  const { role } = useAuth();
  const [hiddenGames, setHiddenGames] = useState<string[]>([]);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    (async () => {
      const { data, error } = await supabase
        .from("assets")
        .select("code,name,type,tags,status,games(name),asset_photos(path,view),asset_meshes(count)")
        .order("updated_at", { ascending: false });
      if (error) {
        setError(error.message);
        return;
      }
      type Row = {
        code: string; name: string; type: AssetType; tags: string[]; status: string;
        games: { name: string } | null;
        asset_photos: { path: string; view: string }[];
        asset_meshes: { count: number }[];
      };
      const rows = (data ?? []) as unknown as Row[];
      const firstPhotos = rows.map((r) => (r.asset_photos.find((p) => p.view === "schuin") ?? r.asset_photos[0])?.path ?? null);
      const paths = firstPhotos.filter((p): p is string => !!p);
      const urls: Record<string, string> = {};
      if (paths.length) {
        const { data: signed } = await supabase.storage.from("photos").createSignedUrls(paths, 3600);
        signed?.forEach((s) => { if (s.path && s.signedUrl) urls[s.path] = s.signedUrl; });
      }
      setItems(rows.map((r, i) => ({
        set: (r.tags ?? []).find((t) => t.startsWith("set:"))?.slice(4) ?? null,
        status: r.status,
        code: r.code,
        name: r.name,
        type: r.type,
        tags: (r.tags ?? []).filter((t) => !t.startsWith("set:")),
        game: r.games?.name ?? "Algemeen",
        photos: r.asset_photos.length,
        meshes: r.asset_meshes[0]?.count ?? 0,
        thumb: firstPhotos[i] ? urls[firstPhotos[i] as string] ?? null : null,
      })));
    })();
  }, [reload]);

  const oldCodes = (items ?? []).filter((a) => a.status === "verouderd").map((a) => a.code);
  const deleteOld = async () => {
    if (!oldCodes.length || !window.confirm(`${oldCodes.length} verouderde assets definitief verwijderen? De Roblox-modellen zelf blijven bestaan.`)) return;
    const supabase = getSupabase()!;
    const { data: ph } = await supabase.from("asset_photos").select("path").in("code", oldCodes);
    if (ph?.length) await supabase.storage.from("photos").remove(ph.map((p) => p.path));
    const { error } = await supabase.from("assets").delete().in("code", oldCodes);
    if (error) window.alert(`Verwijderen mislukt: ${error.message}`);
    setReload((r) => r + 1);
  };

  const all = (items ?? []).filter((a) => showOld || a.status !== "verouderd");
  const games = useMemo(() => Array.from(new Set(all.map((a) => a.game))), [all]);
  const usedTypes = (Object.keys(TYPE_LABELS) as AssetType[]).filter((t) => all.some((a) => a.type === t));
  const q = query.trim().toLowerCase();
  const shown = all.filter((a) =>
    (type === "all" || a.type === type) &&
    (!q || `${a.name} ${a.code} ${a.game} ${a.set ?? ""} ${a.tags.join(" ")}`.toLowerCase().includes(q)) &&
    !hiddenGames.includes(a.game) &&
    (!onlyMeshes || a.meshes > 0));

  const setMap = new Map<string, Item[]>();
  const loose: Item[] = [];
  shown.forEach((a) => {
    if (a.set) setMap.set(a.set, [...(setMap.get(a.set) ?? []), a]);
    else loose.push(a);
  });
  const sets = Array.from(setMap.entries()).sort((x, y) => x[0].localeCompare(y[0], "nl"));

  const toggleGame = (g: string) => setHiddenGames((h) => (h.includes(g) ? h.filter((x) => x !== g) : [...h, g]));

  return (
    <div className="wrap">
      <aside className="side">
        <section>
          <h2 className="h-label">Type</h2>
          <button type="button" className={`typebtn${type === "all" ? " on" : ""}`} onClick={() => setType("all")}>
            <span>Alle assets</span><span>{all.length}</span>
          </button>
          {usedTypes.map((t) => (
            <button key={t} type="button" className={`typebtn${type === t ? " on" : ""}`} onClick={() => setType(t)}>
              <span>{TYPE_LABELS[t].plural}</span><span>{all.filter((a) => a.type === t).length}</span>
            </button>
          ))}
        </section>
        {games.length > 0 && (
          <section>
            <h2 className="h-label">Game</h2>
            {games.map((g) => (
              <label key={g} className="check">
                <input type="checkbox" checked={!hiddenGames.includes(g)} onChange={() => toggleGame(g)} /> {g}
              </label>
            ))}
          </section>
        )}
        <section>
          <h2 className="h-label">Opslag</h2>
          <label className="check">
            <input type="checkbox" checked={onlyMeshes} onChange={(e) => setOnlyMeshes(e.target.checked)} /> Alleen met meshes
          </label>
          <label className="check">
            <input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /> Toon verouderde assets ({oldCodes.length})
          </label>
          {canManage(role) && oldCodes.length > 0 && (
            <button type="button" className="btn small danger" onClick={deleteOld}>Verwijder {oldCodes.length} verouderde</button>
          )}
        </section>
      </aside>

      <main className="main">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: 22 }}>{type === "all" ? "Alle assets" : TYPE_LABELS[type].plural}</h1>
            {items && <span className="muted">{shown.length} resultaten</span>}
          </div>
          <label htmlFor="search" className="sr">Zoeken</label>
          <input id="search" type="search" className="search" placeholder="Zoek op naam, code of tag… (bijv. BLD-0027)" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        {error && <div className="notice">Kon de assets niet laden: {error}</div>}
        {!items && !error && <div className="empty">Laden…</div>}
        {items && all.length === 0 && (
          <div className="empty">De vault is nog leeg. Zodra Claude assets opslaat, verschijnen ze hier.</div>
        )}
        {items && all.length > 0 && shown.length === 0 && (
          <div className="empty">Niets gevonden. Probeer een andere zoekterm of filter.</div>
        )}

        {sets.map(([setName, members]) => (
          <section key={setName} className="set-row">
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>{setName}</h2>
              <span className="muted">{members.length} {members.length === 1 ? "onderdeel" : "onderdelen"}</span>
            </div>
            <div className="row-scroll">
              {members.map((a) => <Card key={a.code} a={a} />)}
            </div>
          </section>
        ))}

        <div className="grid">
          {loose.map((a) => <Card key={a.code} a={a} />)}
        </div>
      </main>
    </div>
  );
}

function Card({ a }: { a: Item }) {
  return (
            <article className="card">
              <Link href={`/asset/${a.code}`} className="thumb" aria-label={a.name}>
                {a.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.thumb} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", padding: 6, boxSizing: "border-box" }} />
                ) : (
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M12 2l9 5v10l-9 5-9-5V7z" /><path d="M12 22V12M21 7l-9 5-9-5" />
                  </svg>
                )}
                <span className="badge">{TYPE_LABELS[a.type].single}</span>
                <span className="counts">
                  <span>{a.photos} foto&apos;s</span>
                  <span>{a.meshes} meshes</span>
                </span>
              </Link>
              <div className="card-body">
                <Link href={`/asset/${a.code}`} className="name">{a.name}</Link>
                <span className="muted">{a.game}{a.status === "verouderd" ? " · verouderd" : ""}</span>
                <div className="tags">{a.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
              </div>
              <div className="card-foot">
                <code>{a.code}</code>
                <CopyButton text={a.code} />
              </div>
            </article>
  );
}
