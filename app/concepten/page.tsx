"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

type Row = { code: string; name: string; pitch: string | null; concept_assets: { count: number }[] };

export default function ConceptsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    getSupabase()
      ?.from("concepts")
      .select("code,name,pitch,concept_assets(count)")
      .order("code")
      .then(({ data }) => setRows((data ?? []) as Row[]));
  }, []);

  return (
    <div className="wrap narrow" style={{ flexDirection: "column" }}>
      <h1 style={{ margin: 0, fontSize: 24 }}>Game-concepten</h1>
      {!rows && <div className="empty">Laden…</div>}
      {rows && rows.length === 0 && <div className="empty">Nog geen game-concepten. Claude vult ze per game in.</div>}
      <div className="grid">
        {rows?.map((c) => (
          <Link key={c.code} href={`/concepten/${c.code}`} className="panel" style={{ color: "var(--ink)" }}>
            <code className="muted">{c.code}</code>
            <h2>{c.name}</h2>
            {c.pitch && <p className="muted" style={{ margin: 0 }}>{c.pitch}</p>}
            <span className="muted">{c.concept_assets[0]?.count ?? 0} assets</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
