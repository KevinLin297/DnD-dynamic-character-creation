begin;

-- Row-major coordinates on a 16 by 12 grid. Positions follow membership lifetime.
alter table game_sessions.members add column cell integer check (cell between 0 and 191);
alter table game_sessions.enemies add column cell integer check (cell between 0 and 191);

-- Join and spawn already hold the session row lock. Start on opposite sides.
create function game_sessions.place_token() returns trigger
language plpgsql set search_path = '' as $$
begin
  select n into new.cell from generate_series(0,191) n
  where not exists (select from game_sessions.members where session_id = new.session_id and cell = n)
    and not exists (select from game_sessions.enemies where session_id = new.session_id and cell = n)
  order by abs(n % 16 - case when tg_table_name = 'members' then 3 else 12 end)
         + abs(n / 16 - 5), n limit 1;
  if new.cell is null then raise sqlstate 'PT409' using message = 'The map is full.'; end if;
  return new;
end;
$$;
create trigger place_player before insert on game_sessions.members
  for each row execute function game_sessions.place_token();
create trigger place_enemy before insert on game_sessions.enemies
  for each row execute function game_sessions.place_token();

alter function public.session_encounter(uuid,uuid,jsonb) set schema game_sessions;
create function public.session_encounter(p_session uuid, p_user uuid, p_command jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  s game_sessions.sessions;
  actor uuid;
  target uuid;
  destination integer;
begin
  if p_command->>'type' is distinct from 'move' then
    perform game_sessions.session_encounter(p_session,p_user,p_command);
    return;
  end if;
  select * into s from game_sessions.sessions where id = p_session for update;
  if not found then raise sqlstate 'PT404' using message = 'Session not found'; end if;
  target := (p_command->>'targetId')::uuid;
  if s.dm_id is distinct from p_user then
    select character_id into actor from game_sessions.members where session_id = s.id and user_id = p_user;
    if actor is null or actor is distinct from target then
      raise sqlstate 'PT403' using message = 'You can only move your character.';
    end if;
    if s.round_number > 0 and actor is distinct from game_sessions.active_character(s) then
      raise sqlstate 'PT409' using message = 'Wait for your turn.';
    end if;
  end if;
  if s.turn_token is distinct from (p_command->>'token')::uuid then
    raise sqlstate 'PT409' using message = 'The turn has changed.';
  end if;
  destination := (p_command->>'cell')::integer;
  if destination is null or destination not between 0 and 191 then
    raise sqlstate 'PT409' using message = 'Choose a square on the map.';
  end if;
  if exists (select from game_sessions.members where session_id = s.id and cell = destination)
    or exists (select from game_sessions.enemies where session_id = s.id and cell = destination) then
    raise sqlstate 'PT409' using message = 'That square is occupied.';
  end if;
  update game_sessions.members set cell = destination where session_id = s.id and character_id = target;
  if not found and s.dm_id = p_user then
    update game_sessions.enemies set cell = destination where session_id = s.id and id = target;
  end if;
  if not found then raise sqlstate 'PT404' using message = 'Token no longer in this session.'; end if;
  update game_sessions.sessions set revision = gen_random_uuid() where id = s.id;
end;
$$;

create or replace function public.read_game_session(p_session uuid, p_user uuid, p_cached_revision uuid) returns jsonb
language sql stable set search_path = '' as $$
  select game_sessions.read_game_session(p_session,p_user,p_cached_revision) ||
    jsonb_build_object('encounter', jsonb_build_object(
      'round', s.round_number, 'turn', game_sessions.active_character(s), 'token', s.turn_token,
      'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name,
        'hp', p.current_hp, 'cell', m.cell) order by m.join_order), '[]') from game_sessions.members m
        join public.players p on p.id = m.character_id where m.session_id = s.id),
      'enemies', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name,
        'hp', e.current_hp, 'maxHp', e.max_hp, 'cell', e.cell) order by e.name, e.id), '[]')
        from game_sessions.enemies e where e.session_id = s.id)
    )) from (values (p_session)) request(id)
    left join game_sessions.sessions s on s.id = request.id
$$;
revoke all on function public.session_encounter(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.session_encounter(uuid,uuid,jsonb) to service_role;
commit;
