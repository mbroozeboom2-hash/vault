"use client";

import { useState } from "react";
import CopyButton from "./CopyButton";

const ACTIONS = [
  { id: "rework", label: "Rework" },
  { id: "place", label: "Plaats in game" },
  { id: "variant", label: "Variant maken" },
  { id: "optimize", label: "Optimaliseren (minder parts)" },
] as const;

type ActionId = (typeof ACTIONS)[number]["id"];

export default function ClaudeTask({ code, version }: { code: string; version: number }) {
  const [action, setAction] = useState<ActionId>("rework");
  const [note, setNote] = useState("");

  const lines: string[] = [`vault:${action} ${code} v${version}`];
  if (note.trim()) lines.push(note.trim());
  if (action === "rework" || action === "optimize") lines.push(`Sla het resultaat op als nieuwe versie (v${version + 1}).`);
  if (action === "variant") lines.push("Sla de variant op als nieuw asset met een eigen code.");
  const prompt = lines.join("\n");

  return (
    <div className="panel">
      <h2>Opdracht voor Claude</h2>
      <p className="muted" style={{ margin: 0 }}>
        Kies wat Claude moet doen. De opdracht bevat de code, zodat elke Claude-sessie het juiste asset uit de vault haalt.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {ACTIONS.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`btn small${action === a.id ? " primary" : ""}`}
            style={{ borderRadius: 999 }}
            onClick={() => setAction(a.id)}
          >
            {a.label}
          </button>
        ))}
      </div>
      <label htmlFor="note" style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>
        Wat moet er anders?
      </label>
      <textarea
        id="note"
        rows={3}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Bijv. meer detail aan de bogen"
        style={{ border: "1px solid #d1d5db", borderRadius: 8, padding: "10px 12px", resize: "vertical" }}
      />
      <pre className="prompt">{prompt}</pre>
      <div>
        <CopyButton text={prompt} label="Kopieer opdracht" className="btn primary" />
      </div>
    </div>
  );
}
