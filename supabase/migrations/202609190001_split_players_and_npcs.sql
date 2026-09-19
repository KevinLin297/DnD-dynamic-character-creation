begin;

-- This migration partitions the existing character data without changing record IDs.
-- Legacy rows marked Player (or with no type) become players; all existing NPC rows
-- are copied to the NPC tables before they are removed from the legacy tables.

create table public.npcs (like public.characters including all);
insert into public.npcs
select * from public.characters
where coalesce(type, 'Player') <> 'Player';

create table public.npc_locations (like public.locations including all);
alter table public.npc_locations rename column char_id to npc_id;
insert into public.npc_locations
select locations.*
from public.locations
join public.npcs on npcs.id = locations.char_id;

delete from public.locations
using public.npcs
where public.locations.char_id = public.npcs.id;

delete from public.characters
using public.npcs
where public.characters.id = public.npcs.id;

alter table public.characters rename to players;
alter table public.locations rename to player_locations;
alter table public.player_locations rename column char_id to player_id;
alter table public.players drop column type;

alter table public.npcs alter column type drop default;
alter table public.npcs alter column type set not null;
alter table public.npcs
  add constraint npcs_type_allowed
  check (type in ('Non-Player Enemy', 'Non-Player Neutral', 'Non-Player Ally'));

alter table public.npc_locations
  add constraint npc_locations_npc_id_fkey
  foreign key (npc_id) references public.npcs(id) on delete cascade;

-- The renamed player relationship retains the original foreign key. Make both new
-- location relationships cascade if the original relationship did not already do so.
alter table public.player_locations
  drop constraint if exists locations_char_id_fkey;
alter table public.player_locations
  add constraint player_locations_player_id_fkey
  foreign key (player_id) references public.players(id) on delete cascade;

alter table public.npcs enable row level security;
alter table public.npc_locations enable row level security;

create policy "Owners can read NPCs"
  on public.npcs for select
  to authenticated
  using (auth.uid() = user_id);
create policy "Owners can insert NPCs"
  on public.npcs for insert
  to authenticated
  with check (auth.uid() = user_id);
create policy "Owners can update NPCs"
  on public.npcs for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Owners can delete NPCs"
  on public.npcs for delete
  to authenticated
  using (auth.uid() = user_id);

create policy "Owners can read NPC locations"
  on public.npc_locations for select
  to authenticated
  using (exists (
    select 1 from public.npcs
    where npcs.id = npc_locations.npc_id
      and npcs.user_id = auth.uid()
  ));
create policy "Owners can insert NPC locations"
  on public.npc_locations for insert
  to authenticated
  with check (exists (
    select 1 from public.npcs
    where npcs.id = npc_locations.npc_id
      and npcs.user_id = auth.uid()
  ));
create policy "Owners can update NPC locations"
  on public.npc_locations for update
  to authenticated
  using (exists (
    select 1 from public.npcs
    where npcs.id = npc_locations.npc_id
      and npcs.user_id = auth.uid()
  ));
create policy "Owners can delete NPC locations"
  on public.npc_locations for delete
  to authenticated
  using (exists (
    select 1 from public.npcs
    where npcs.id = npc_locations.npc_id
      and npcs.user_id = auth.uid()
  ));

grant select, insert, update, delete on public.npcs to authenticated, service_role;
grant select, insert, update, delete on public.npc_locations to authenticated, service_role;

commit;
