begin;

alter table game_sessions.sessions
  add column round_number integer not null default 0,
  add column turn_order bigint,
  add column turn_token uuid not null default gen_random_uuid();

create table game_sessions.enemies (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references game_sessions.sessions on delete cascade,
  name text not null,
  current_hp integer not null,
  max_hp integer not null,
  check (current_hp between 0 and max_hp)
);
create index on game_sessions.enemies(session_id);
grant select, insert, update, delete on game_sessions.enemies to service_role;

-- A departing player automatically yields to the next occupied seat.
create function game_sessions.active_character(s game_sessions.sessions) returns uuid
language sql stable set search_path = '' as $$
  select character_id from game_sessions.members
  where session_id = s.id and join_order >= s.turn_order order by join_order limit 1
$$;

alter function public.read_game_session(uuid,uuid,uuid) set schema game_sessions;
create function public.read_game_session(p_session uuid, p_user uuid, p_cached_revision uuid) returns jsonb
language sql stable set search_path = '' as $$
  select a.authorized ||
    jsonb_build_object('encounter', jsonb_build_object(
      'round', s.round_number, 'turn', game_sessions.active_character(s), 'token', s.turn_token,
      'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name,
        'hp', p.current_hp) order by m.join_order), '[]') from game_sessions.members m
        join public.players p on p.id = m.character_id where m.session_id = s.id),
      'enemies', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name,
        'hp', e.current_hp, 'maxHp', e.max_hp) order by e.name, e.id), '[]')
        from game_sessions.enemies e where e.session_id = s.id)
    )) from (select game_sessions.read_game_session(p_session,p_user,p_cached_revision) as authorized) a
    left join game_sessions.sessions s on s.id = p_session
$$;

-- Character actions and sheet edits from any view respect the active seat.
create function game_sessions.guard_player_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s game_sessions.sessions;
begin
  select g.* into s from game_sessions.sessions g join game_sessions.members m on m.session_id = g.id
    where m.character_id = new.id for update of g;
  if not found then return new; end if;
  if s.round_number > 0 and game_sessions.active_character(s) is distinct from new.id
      and current_setting('game_sessions.damage_target', true) is distinct from new.id::text then
    raise sqlstate 'PT409' using message = 'Wait for your turn.';
  end if;
  if (old.current_hp, old.name) is distinct from (new.current_hp, new.name) then
    update game_sessions.sessions set revision = gen_random_uuid() where id = s.id;
  end if;
  return new;
end;
$$;
create trigger guard_session_character before update on public.players
  for each row execute function game_sessions.guard_player_update();

create function public.session_encounter(p_session uuid, p_user uuid, p_command jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  s game_sessions.sessions;
  actor uuid;
  active_id uuid;
  command text := p_command->>'type';
  target uuid;
  amount integer;
begin
  select * into s from game_sessions.sessions where id = p_session for update;
  if not found then raise sqlstate 'PT404' using message = 'Session not found'; end if;
  select character_id into actor from game_sessions.members where session_id = s.id and user_id = p_user;
  if actor is null and s.dm_id <> p_user then raise sqlstate 'PT403' using message = 'User not in session'; end if;
  if command not in ('next','damage') and s.dm_id <> p_user then
    raise sqlstate 'PT403' using message = 'Only the DM can manage the encounter';
  end if;
  if s.turn_token is distinct from (p_command->>'token')::uuid then
    raise sqlstate 'PT409' using message = 'The turn has changed. Check the current round.';
  end if;
  active_id := game_sessions.active_character(s);
  if command in ('next','damage') and s.round_number > 0 and active_id is distinct from actor then
    raise sqlstate 'PT409' using message = 'Wait for your turn.';
  end if;
  case command
    when 'spawn' then
      insert into game_sessions.enemies(session_id,name,current_hp,max_hp)
        values(s.id,p_command->>'name',(p_command->>'hp')::integer,(p_command->>'hp')::integer);
    when 'import' then
      insert into game_sessions.enemies(session_id,name,current_hp,max_hp)
        select s.id,name,current_hp,max_hp from public.npcs where id = (p_command->>'npcId')::uuid and user_id = p_user;
      if not found then raise sqlstate 'PT404' using message = 'Saved NPC not found'; end if;
    when 'start' then
      if s.round_number > 0 then raise sqlstate 'PT409' using message = 'Encounter already started'; end if;
      s.round_number := 1;
      select min(join_order) into s.turn_order from game_sessions.members where session_id = s.id;
    when 'next' then
      if s.round_number = 0 then raise sqlstate 'PT409' using message = 'No active encounter'; end if;
      if active_id is null then
        s.round_number := s.round_number + 1;
        select min(join_order) into s.turn_order from game_sessions.members where session_id = s.id;
      else
        select join_order + 1 into s.turn_order from game_sessions.members where character_id = active_id;
        if game_sessions.active_character(s) is null then s.turn_order := null; end if;
      end if;
    when 'finish' then
      s.round_number := 0;
      s.turn_order := null;
      delete from game_sessions.enemies where session_id = s.id;
    when 'damage' then
      target := (p_command->>'targetId')::uuid;
      amount := (p_command->>'amount')::integer;
      if amount not between 1 and 500 or target = actor then
        raise sqlstate 'PT409' using message = 'Choose another participant and a valid damage amount';
      end if;
      if p_command->>'targetKind' = 'players' then
        perform set_config('game_sessions.damage_target',target::text,true);
        update public.players set current_hp = greatest(0,current_hp - amount)
          where id = target and exists (select 1 from game_sessions.members where session_id = s.id and character_id = target);
      else
        update game_sessions.enemies set current_hp = greatest(0,current_hp - amount) where session_id = s.id and id = target;
      end if;
      if not found then raise sqlstate 'PT404' using message = 'Target no longer in this session'; end if;
    else raise sqlstate 'PT409' using message = 'Unknown encounter command';
  end case;
  update game_sessions.sessions set revision = gen_random_uuid(), round_number = s.round_number,
    turn_order = s.turn_order, turn_token = case when command in ('start','next','finish') then gen_random_uuid() else turn_token end
    where id = s.id;
end;
$$;

-- The standalone sheet can damage owned targets outside combat only.
create function public.damage_owned_target(p_user uuid, p_actor uuid, p_kind text, p_target uuid, p_target_kind text, p_amount integer) returns jsonb
language plpgsql set search_path = '' as $$
declare active_round integer; result jsonb;
begin
  if p_kind = 'players' then
    perform 1 from public.players where id = p_actor and user_id = p_user for share;
    if not found then raise sqlstate 'PT404' using message = 'Actor not found'; end if;
    select s.round_number into active_round from game_sessions.sessions s join game_sessions.members m on m.session_id = s.id
      where m.character_id = p_actor for update of s;
    if active_round > 0 then raise sqlstate 'PT409' using message = 'Choose an encounter target in the session view.'; end if;
  else
    perform 1 from public.npcs where id = p_actor and user_id = p_user for share;
    if not found then raise sqlstate 'PT404' using message = 'Actor not found'; end if;
  end if;
  if p_target_kind = 'players' then
    update public.players p set current_hp = greatest(0,current_hp - p_amount)
      where id = p_target and user_id = p_user returning to_jsonb(p) into result;
  else
    update public.npcs n set current_hp = greatest(0,current_hp - p_amount)
      where id = p_target and user_id = p_user returning to_jsonb(n) into result;
  end if;
  if result is null then raise sqlstate 'PT404' using message = 'Damage target not found'; end if;
  return result;
end;
$$;
revoke all on function public.damage_owned_target(uuid,uuid,text,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.damage_owned_target(uuid,uuid,text,uuid,text,integer) to service_role;
revoke all on function public.session_encounter(uuid,uuid,jsonb), public.read_game_session(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.session_encounter(uuid,uuid,jsonb), public.read_game_session(uuid,uuid,uuid) to service_role;
commit;
