const ROLES = [
  { name: "Kijker", text: "Zoeken, foto's en meshes bekijken, codes kopiëren." },
  { name: "Bijdrager", text: "Plus: assets toevoegen, nieuwe versies opslaan, opdrachten maken." },
  { name: "Beheerder", text: "Plus: verwijderen, leden uitnodigen en rechten wijzigen." },
  { name: "Eigenaar", text: "Alles, inclusief API-sleutels voor Claude en de vault verwijderen." },
];

export default function MembersPage() {
  return (
    <div className="wrap narrow" style={{ flexDirection: "column" }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 24 }}>Leden &amp; rechten</h1>
        <p className="muted" style={{ margin: "4px 0 0" }}>Bepaal wie wat mag zien en aanpassen. Rechten kun je per game beperken.</p>
      </div>
      <div className="notice">Inloggen en uitnodigen werken zodra Supabase gekoppeld is (fase 5 in het plan).</div>
      <div className="grid">
        {ROLES.map((r) => (
          <div key={r.name} className="panel">
            <h2>{r.name}</h2>
            <p className="muted" style={{ margin: 0 }}>{r.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
