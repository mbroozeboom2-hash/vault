"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import CopyButton from "./CopyButton";
import { ASSETS, TYPE_LABELS, type AssetType } from "@/lib/data";

type Filter = "all" | AssetType;

export default function Library() {
  const [type, setType] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [onlyMeshes, setOnlyMeshes] = useState(false);
  const games = useMemo(() => Array.from(new Set(ASSETS.map((a) => a.game))), []);
  const [hiddenGames, setHiddenGames] = useState<string[]>([]);

  const usedTypes = (Object.keys(TYPE_LABELS) as AssetType[]).filter((t) => ASSETS.some((a) => a.type === t));

  const items = ASSETS.filter((a) => {
    const q = query.trim().toLowerCase();
    const text = `${a.name} ${a.code} ${a.game} ${a.tags.join(" ")}`.toLowerCase();
    return (
      (type === "all" || a.type === type) &&
      (!q || text.includes(q)) &&
      !hiddenGames.includes(a.game) &&
      (!onlyMeshes || a.meshes.length > 0)
    );
  });

  const toggleGame = (g: string) =>
    setHiddenGames((h) => (h.includes(g) ? h.filter((x) => x !== g) : [...h, g]));

  return (
    <div className="wrap">
      <aside className="side">
        <section>
          <h2 className="h-label">Type</h2>
          <button type="button" className={`typebtn${type === "all" ? " on" : ""}`} onClick={() => setType("all")}>
            <span>Alle assets</span>
            <span>{ASSETS.length}</span>
          </button>
          {usedTypes.map((t) => (
            <button key={t} type="button" className={`typebtn${type === t ? " on" : ""}`} onClick={() => setType(t)}>
              <span>{TYPE_LABELS[t].plural}</span>
              <span>{ASSETS.filter((a) => a.type === t).length}</span>
            </button>
          ))}
        </section>
        <section>
          <h2 className="h-label">Game</h2>
          {games.map((g) => (
            <label key={g} className="check">
              <input type="checkbox" checked={!hiddenGames.includes(g)} onChange={() => toggleGame(g)} /> {g}
            </label>
          ))}
        </section>
        <section>
          <h2 className="h-label">Opslag</h2>
          <label className="check">
            <input type="checkbox" checked={onlyMeshes} onChange={(e) => setOnlyMeshes(e.target.checked)} /> Alleen met meshes
          </label>
        </section>
      </aside>

      <main className="main">
        <div className="notice">Voorbeelddata. Zodra Supabase gekoppeld is, staan hier je echte assets.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: 22 }}>{type === "all" ? "Alle assets" : TYPE_LABELS[type].plural}</h1>
            <span className="muted">{items.length} resultaten</span>
          </div>
          <label htmlFor="search" className="sr">Zoeken</label>
          <input
            id="search"
            type="search"
            className="search"
            placeholder="Zoek op naam, code of tag… (bijv. BLD-0027)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {items.length === 0 && <div className="empty">Niets gevonden. Probeer een andere zoekterm of filter.</div>}

        <div className="grid">
          {items.map((a) => (
            <article key={a.code} className="card">
              <Link href={`/asset/${a.code}`} className="thumb" aria-label={a.name}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M12 2l9 5v10l-9 5-9-5V7z" />
                  <path d="M12 22V12M21 7l-9 5-9-5" />
                </svg>
                <span className="badge">{TYPE_LABELS[a.type].single}</span>
                <span className="counts">
                  <span>{a.photos} foto&apos;s</span>
                  <span>{a.meshes.length} meshes</span>
                </span>
              </Link>
              <div className="card-body">
                <Link href={`/asset/${a.code}`} className="name">{a.name}</Link>
                <span className="muted">{a.game}</span>
                <div className="tags">
                  {a.tags.map((t) => <span key={t} className="tag">{t}</span>)}
                </div>
              </div>
              <div className="card-foot">
                <code>{a.code}</code>
                <CopyButton text={a.code} />
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
