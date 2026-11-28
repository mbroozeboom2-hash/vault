-- Asset Vault – stap 2: inloggen, uitnodigingen en opslagrechten
-- Uitvoeren in Supabase: SQL Editor > New query > plakken > Run.
-- LET OP: vul onderaan JOUW e-mailadres in voordat je op Run klikt.

-- 1. E-mailadres bij leden, zodat de ledenpagina namen kan tonen
alter table members add column if not exists email text;

-- 2. Uitnodigingen: wie met dit e-mailadres inlogt, wordt lid met deze rol
create table if not exists invites (
  email text primary key,
  role vault_role not null default 'viewer',
  game_scope text[] not null default '{}',
  invited_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
alter table invites enable row level security;

drop policy if exists "beheer ziet uitnodigingen" on invites;
create policy "beheer ziet uitnodigingen" on invites for all
  using (my_role() in ('admin','owner'))
  with check (my_role() in ('admin','owner') and (role <> 'owner' or my_role() = 'owner'));

-- 3. Na het inloggen: lid worden als er een uitnodiging voor je e-mailadres is
create or replace function claim_membership() returns vault_role
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  mail text := lower(auth.jwt() ->> 'email');
  r vault_role;
  inv invites;
begin
  if uid is null then return null; end if;
  select role into r from members where user_id = uid;
  if found then return r; end if;
  select * into inv from invites where lower(email) = mail;
  if not found then return null; end if;
  insert into members (user_id, role, game_scope, email)
    values (uid, inv.role, inv.game_scope, mail);
  delete from invites where email = inv.email;
  return inv.role;
end $$;

-- 4. Strengere leesrechten: alleen leden zien iets
drop policy if exists "assets lezen" on assets;
create policy "assets lezen" on assets for select
  using (my_role() is not null and (game_id is null or can_see_game(game_id)));

drop policy if exists "concepten lezen" on concepts;
create policy "concepten lezen" on concepts for select
  using (my_role() is not null and (game_id is null or can_see_game(game_id)));

-- Alleen de eigenaar mag iemand eigenaar maken
drop policy if exists "beheer wijzigt leden" on members;
create policy "beheer wijzigt leden" on members for all
  using (my_role() in ('admin','owner'))
  with check (my_role() in ('admin','owner') and (role <> 'owner' or my_role() = 'owner'));

-- 5. Rechten op de buckets 'photos' en 'meshes'
drop policy if exists "vault bestanden lezen" on storage.objects;
create policy "vault bestanden lezen" on storage.objects for select to authenticated
  using (bucket_id in ('photos','meshes') and public.my_role() is not null);

drop policy if exists "vault bestanden uploaden" on storage.objects;
create policy "vault bestanden uploaden" on storage.objects for insert to authenticated
  with check (bucket_id in ('photos','meshes') and public.my_role() in ('contributor','admin','owner'));

drop policy if exists "vault bestanden wijzigen" on storage.objects;
create policy "vault bestanden wijzigen" on storage.objects for update to authenticated
  using (bucket_id in ('photos','meshes') and public.my_role() in ('contributor','admin','owner'));

drop policy if exists "vault bestanden verwijderen" on storage.objects;
create policy "vault bestanden verwijderen" on storage.objects for delete to authenticated
  using (bucket_id in ('photos','meshes') and public.my_role() in ('admin','owner'));

-- 6. Toegang voor ingelogde gebruikers via de API (rechten hierboven bepalen wat mag)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function claim_membership() to authenticated;
grant execute on function my_role() to authenticated;
grant execute on function can_see_game(text) to authenticated;

-- 7. JOUW e-mailadres als eigenaar. Vervang het adres hieronder door het jouwe!
insert into invites (email, role) values (lower('JOUW-EMAIL@voorbeeld.nl'), 'owner')
  on conflict (email) do update set role = 'owner';
