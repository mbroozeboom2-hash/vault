import Link from "next/link";
import { CONCEPTS } from "@/lib/data";

export default function ConceptsPage() {
  return (
    <div className="wrap narrow" style={{ flexDirection: "column" }}>
      <h1 style={{ margin: 0, fontSize: 24 }}>Game-concepten</h1>
      <div className="grid">
        {CONCEPTS.map((c) => (
          <Link key={c.code} href={`/concepten/${c.code}`} className="panel" style={{ color: "var(--ink)" }}>
            <code className="muted">{c.code}</code>
            <h2>{c.name}</h2>
            <span className="muted">{c.assets.length} assets</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
