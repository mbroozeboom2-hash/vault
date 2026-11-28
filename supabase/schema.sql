-- Asset Vault – databaseschema (fase 2)
-- Uitvoeren in Supabase: SQL Editor > New query > plakken > Run.

create type vault_role as enum ('viewer', 'contributor', 'admin', 'owner');

-- Leden: wie mag wat. game_scope leeg = alle games.
create table members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role vault_role not null default 'viewer',
  game_scope text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table games (
  id text primary key,            -- bijv. 'escape-avalanche'
  name text not null
);

create table assets (
  code text primary key,          -- bijv. 'BLD-0027'
  name text not null,
  type text not null check (type in ('bld','pad','prp','map','ui','scr','vfx','npc','snd')),
  game_id text references games (id),
  tags text[] not null default '{}',
  status text not null default 'klaar' check (status in ('concept','klaar','verouderd')),
  version int not null default 1,
  build_script text,              -- Luau-bouwscript
  rbxmx_path text,                -- pad in Storage
  roblox_asset_id bigint,
  size_studs text,
  part_count int,
  created_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

create table asset_versions (
  code text references assets (code) on delete cascade,
  version int not null,
  note text,
  build_script text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  primary key (code, version)
);

create table asset_photos (
  id bigint generated always as identity primary key,
  code text references assets (code) on delete cascade,
  view text not null,             -- schuin, voor, zij, boven, detail, in-game
  path text not null              -- pad in Storage-bucket 'photos'
);

create table asset_meshes (
  id bigint generated always as identity primary key,
  code text references assets (code) on delete cascade,
  name text not null,
  mesh_id bigint,
  triangles int,
  file_path text                  -- pad in Storage-bucket 'meshes'
);

create table concepts (
  code text primary key,          -- bijv. 'CPT-0003'
  name text not null,
  game_id text references games (id),
  pitch text,
  blueprint text,                 -- core loop, systemen, monetisatie, bouwvolgorde
  updated_at timestamptz not null default now()
);

create table concept_assets (
  concept_code text references concepts (code) on delete cascade,
  asset_code text references assets (code) on delete cascade,
  step int not null,
  primary key (concept_code, asset_code)
);

create table activity_log (
  id bigint generated always as identity primary key,
  actor uuid references auth.users (id),
  action text not null,
  target text,
  at timestamptz not null default now()
);

-- Hulpfuncties voor de rechten
create or replace function my_role() returns vault_role
language sql stable security definer set search_path = public as $$
  select role from members where user_id = auth.uid()
$$;

create or replace function can_see_game(g text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members
    where user_id = auth.uid()
      and (cardinality(game_scope) = 0 or g = any (game_scope))
  )
$$;

-- Row Level Security: rechten worden in de database afgedwongen
alter table members enable row level security;
alter table games enable row level security;
alter table assets enable row level security;
alter table asset_versions enable row level security;
alter table asset_photos enable row level security;
alter table asset_meshes enable row level security;
alter table concepts enable row level security;
alter table concept_assets enable row level security;
alter table activity_log enable row level security;

create policy "leden zien zichzelf, beheer ziet iedereen" on members for select
  using (user_id = auth.uid() or my_role() in ('admin','owner'));
create policy "beheer wijzigt leden" on members for all
  using (my_role() in ('admin','owner')) with check (my_role() in ('admin','owner'));

create policy "games lezen" on games for select using (my_role() is not null);
create policy "games beheren" on games for all using (my_role() in ('admin','owner'));

create policy "assets lezen" on assets for select
  using (game_id is null or can_see_game(game_id));
create policy "assets toevoegen" on assets for insert
  with check (my_role() in ('contributor','admin','owner') and (game_id is null or can_see_game(game_id)));
create policy "assets wijzigen" on assets for update
  using (my_role() in ('contributor','admin','owner') and (game_id is null or can_see_game(game_id)));
create policy "assets verwijderen" on assets for delete
  using (my_role() in ('admin','owner'));

create policy "versies lezen" on asset_versions for select
  using (exists (select 1 from assets a where a.code = asset_versions.code));
create policy "versies toevoegen" on asset_versions for insert
  with check (my_role() in ('contributor','admin','owner'));

create policy "foto's lezen" on asset_photos for select
  using (exists (select 1 from assets a where a.code = asset_photos.code));
create policy "foto's beheren" on asset_photos for all
  using (my_role() in ('contributor','admin','owner'));

create policy "meshes lezen" on asset_meshes for select
  using (exists (select 1 from assets a where a.code = asset_meshes.code));
create policy "meshes beheren" on asset_meshes for all
  using (my_role() in ('contributor','admin','owner'));

create policy "concepten lezen" on concepts for select
  using (game_id is null or can_see_game(game_id));
create policy "concepten beheren" on concepts for all
  using (my_role() in ('contributor','admin','owner'));

create policy "concept-assets lezen" on concept_assets for select
  using (exists (select 1 from concepts c where c.code = concept_assets.concept_code));
create policy "concept-assets beheren" on concept_assets for all
  using (my_role() in ('contributor','admin','owner'));

create policy "log lezen" on activity_log for select using (my_role() in ('admin','owner'));
create policy "log schrijven" on activity_log for insert with check (actor = auth.uid());
