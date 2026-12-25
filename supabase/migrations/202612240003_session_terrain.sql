begin;

-- Rows 0, 3, 6, 9 and 11 stay open, linked by open columns. Every other
-- square has an open vertical neighbor, even at maximum obstacle density.
create function game_sessions.generate_map(area integer, occupied integer[], previous text)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  biome text;
  walls integer[];
  loot jsonb;
begin
  select b into biome from unnest(array['Woodland','Highlands','Ruins']) b
    where b is distinct from previous order by random() limit 1;
  walls := array(
    select n from generate_series(0,191) n
    where n/16 not in (0,3,6,9,11) and n%16 not in (0,4,8,12,15)
      and n <> all(occupied)
    order by random() limit 30
  );
  select coalesce(jsonb_agg(jsonb_build_object('cell',spot,'name',label,'type',kind)),'[]')
    into loot
    from (select n as spot, row_number() over(order by random()) as pos
          from generate_series(0,191) n where n <> all(walls) and n <> all(occupied)) cells
    join (values (1,'Trail rations','Consumable'),(2,'Silver compass','Tool'),
                 (3,'Climbing rope','Tool'),(4,'Amber pendant','Accessory'),
                 (5,'Iron dagger','Weapon')) catalog(idx,label,kind) on idx=pos;
  return jsonb_build_object('area',area,'biome',biome,'blocked',walls,'items',loot);
end;
$$;

alter table game_sessions.sessions add column terrain jsonb;
update game_sessions.sessions s set terrain=game_sessions.generate_map(1,array(
  select cell from game_sessions.members where session_id=s.id and cell is not null
  union all select cell from game_sessions.enemies where session_id=s.id and cell is not null
),null), revision=gen_random_uuid();
alter table game_sessions.sessions alter column terrain set not null,
  alter column terrain set default game_sessions.generate_map(1,'{}',null);

create or replace function game_sessions.place_token() returns trigger
language plpgsql set search_path = '' as $$
declare board jsonb;
begin
  select terrain into board from game_sessions.sessions where id=new.session_id;
  select n into new.cell from generate_series(0,191) n
  where not (board->'blocked' @> to_jsonb(n))
    and not exists (select from game_sessions.members where session_id=new.session_id and cell=n)
    and not exists (select from game_sessions.enemies where session_id=new.session_id and cell=n)
  order by exists(select from jsonb_array_elements(board->'items') i where (i->>'cell')::int=n),
    abs(n%16 - case when tg_table_name='members' then 3 else 12 end)+abs(n/16-5), n limit 1;
  if new.cell is null then raise sqlstate 'PT409' using message='The map is full.'; end if;
  return new;
end;
$$;

-- Breadth-first search, matching the client preview. An occupied square is
-- passable but the existing encounter resolver still rejects occupied endpoints.
create function game_sessions.can_reach(board jsonb, origin integer, dest integer, budget integer)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  wall boolean[] := array_fill(false,array[192],array[0]);
  steps integer[] := array_fill(-1,array[192],array[0]);
  queue integer[] := array[origin];
  head integer := 1;
  here integer;
  neighbor integer;
  dx integer;
  dy integer;
begin
  if dest is null or dest not between 0 and 191 then return false; end if;
  for here in select value::integer from jsonb_array_elements_text(board->'blocked') loop
    wall[here] := true;
  end loop;
  if wall[dest] then return false; end if;
  if origin is null then return true; end if;
  steps[origin] := 0;
  while head<=cardinality(queue) loop
    here := queue[head];
    head := head+1;
    if here=dest then return true; end if;
    if steps[here]>=budget then continue; end if;
    for dy in -1..1 loop
      for dx in -1..1 loop
        neighbor := here+dy*16+dx;
        if here%16+dx not between 0 and 15 or neighbor not between 0 and 191
          or steps[neighbor]>=0 or wall[neighbor] or wall[here+dx] or wall[here+dy*16] then
          continue;
        end if;
        steps[neighbor] := steps[here]+1;
        queue := array_append(queue,neighbor);
      end loop;
    end loop;
  end loop;
  return false;
end;
$$;

alter function public.read_game_session(uuid,uuid,uuid) rename to read_before_terrain;
alter function public.read_before_terrain(uuid,uuid,uuid) set schema game_sessions;
create function public.read_game_session(p_session uuid,p_user uuid,p_cached_revision uuid)
returns jsonb language plpgsql stable set search_path = '' as $$
declare snapshot jsonb := game_sessions.read_before_terrain(p_session,p_user,p_cached_revision);
begin
  return jsonb_set(snapshot,'{encounter,terrain}',
    (select terrain from game_sessions.sessions where id=p_session));
end;
$$;

alter function public.session_encounter(uuid,uuid,jsonb) rename to before_terrain;
alter function public.before_terrain(uuid,uuid,jsonb) set schema game_sessions;
create function public.session_encounter(p_session uuid,p_user uuid,p_command jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  cmd text := p_command->>'type';
  s game_sessions.sessions;
  fresh uuid;
  actor uuid;
  origin integer;
  target uuid;
  dest integer;
  item jsonb;
begin
  if cmd not in ('move','pickup','traverse') then
    perform game_sessions.before_terrain(p_session,p_user,p_command);
    return;
  end if;
  select * into s from game_sessions.sessions where id=p_session for update;
  if not found then raise sqlstate 'PT404' using message='Session not found.'; end if;
  select character_id,cell into actor,origin from game_sessions.members
    where session_id=s.id and user_id=p_user;
  if actor is null and p_user is distinct from s.dm_id then
    raise sqlstate 'PT403' using message='User not in session.';
  end if;
  if s.turn_token is distinct from (p_command->>'token')::uuid then
    raise sqlstate 'PT409' using message='The map or turn has changed.';
  end if;
  if cmd='traverse' then
    if p_user is distinct from s.dm_id then raise sqlstate 'PT403' using message='Only the DM can traverse.'; end if;
    fresh := gen_random_uuid();
    update game_sessions.sessions set terrain=game_sessions.generate_map(
      (s.terrain->>'area')::int+1,array(
        select cell from game_sessions.members where session_id=s.id and cell is not null
        union all select cell from game_sessions.enemies where session_id=s.id and cell is not null
      ),s.terrain->>'biome'),
      moved_on=case when moved_on=turn_token then fresh end,
      acted_on=case when acted_on=turn_token then fresh end,
      turn_token=fresh, revision=gen_random_uuid() where id=s.id;
    return;
  end if;
  dest := (p_command->>'cell')::integer;
  if cmd='pickup' then
    if actor is null then raise sqlstate 'PT403' using message='Only a player can collect an item.'; end if;
    if origin is null or origin is distinct from dest or
      (s.round_number>0 and game_sessions.active_character(s) is distinct from actor) then
      raise sqlstate 'PT409' using message='Stand on the item and collect it on your turn.';
    end if;
    perform 1 from public.players where id=actor and user_id=p_user and current_hp>0 for update;
    if not found then raise sqlstate 'PT409' using message='Downed players cannot collect items.'; end if;
    select i into item from jsonb_array_elements(s.terrain->'items') i where (i->>'cell')::int=dest;
    if not found then raise sqlstate 'PT409' using message='This item is no longer here.'; end if;
    if (select count(*) from public.items where player_id=actor)>=100 then
      raise sqlstate 'PT409' using message='Inventory full. Make room before collecting this item.';
    end if;
    insert into public.items(player_id,name,item_type,description)
      values(actor,item->>'name',item->>'type','Found in ' || (s.terrain->>'biome') || ', area ' || (s.terrain->>'area') || '.');
    update game_sessions.sessions set terrain=jsonb_set(s.terrain,'{items}',coalesce((
      select jsonb_agg(i) from jsonb_array_elements(s.terrain->'items') i where (i->>'cell')::int<>dest
    ),'[]')), revision=gen_random_uuid() where id=s.id;
    return;
  end if;

  -- Check ownership, turn, move budget and occupancy first. A failed path
  -- check rolls back the move and any resource charges in this transaction.
  target := (p_command->>'targetId')::uuid;
  select cell into origin from (
    select cell from game_sessions.members where session_id=s.id and character_id=target
    union all select cell from game_sessions.enemies where session_id=s.id and id=target
  ) positions;
  perform game_sessions.before_terrain(p_session,p_user,p_command);
  if not game_sessions.can_reach(s.terrain,origin,dest,case when s.round_number>0 then 6 else 191 end) then
    raise sqlstate 'PT409' using message='No open route within movement range.';
  end if;
end;
$$;

revoke all on function public.read_game_session(uuid,uuid,uuid), public.session_encounter(uuid,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.read_game_session(uuid,uuid,uuid), public.session_encounter(uuid,uuid,jsonb)
  to service_role;
commit;
