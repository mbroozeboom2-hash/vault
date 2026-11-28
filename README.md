# Asset Vault

Bibliotheek voor Roblox-assets en game-concepten. Jij zoekt en filtert, Claude-agents slaan assets op en halen ze op, en je bepaalt per lid wat die mag.

## Stand van zaken

- **Fase 1 (nu):** website met bibliotheek, zoeken, filteren, assetpagina's, game-concepten en kopieerbare opdrachten voor Claude. Draait nog op voorbeelddata (`lib/data.ts`).
- **Fase 2:** Supabase koppelen. Het databaseschema met rechten staat klaar in `supabase/schema.sql`.

## Online zetten met Vercel

1. Ga naar [vercel.com/new](https://vercel.com/new) en log in met GitHub.
2. Kies **Import** bij de repository `vault`.
3. Laat alle instellingen staan (Vercel herkent Next.js) en klik **Deploy**.
4. Na een minuut krijg je een adres zoals `vault-xxxx.vercel.app`. Elke nieuwe versie op GitHub wordt daarna automatisch online gezet.

## Lokaal draaien

```sh
npm install
npm run dev
```

Open daarna http://localhost:3000.

## Codes

| Prefix | Soort |
| --- | --- |
| BLD | Gebouw |
| PAD | Pad of weg |
| PRP | Prop |
| MAP | Map of zone |
| UI | Scherm of venster |
| SCR | Script of systeem |
| VFX | Effect |
| NPC | Personage |
| SND | Geluid |
| CPT | Game-concept |
