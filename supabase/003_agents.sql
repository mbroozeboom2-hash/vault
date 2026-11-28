-- Asset Vault – stap 3: sleutels voor Claude-agents
-- Uitvoeren in Supabase: SQL Editor > New query > plakken > Run.

create table if not exists agent_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,                       -- bijv. 'Claude – Roblox Studio'
  key_hash text not null unique,            -- SHA-256 van de sleutel; de sleutel zelf wordt nergens bewaard
  key_hint text not null,                   -- laatste 4 tekens, om hem te herkennen
  role vault_role not null default 'contributor',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
alter table agent_keys enable row level security;

drop policy if exists "beheer ziet sleutels" on agent_keys;
create policy "beheer ziet sleutels" on agent_keys for all
  using (my_role() in ('admin','owner'))
  with check (my_role() in ('admin','owner') and role <> 'owner');

grant select, insert, update, delete on agent_keys to authenticated;

-- Bijhouden welke agent iets deed
alter table activity_log add column if not exists agent_key uuid references agent_keys (id) on delete set null;
alter table asset_versions add column if not exists agent_key uuid references agent_keys (id) on delete set null;
