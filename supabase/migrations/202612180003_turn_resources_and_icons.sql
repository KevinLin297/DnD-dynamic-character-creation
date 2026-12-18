begin;

-- Spending is tied to the active turn, not the connection or selected enemy.
alter table game_sessions.sessions
  add column moved_on uuid, add column acted_on uuid,
  add column dm_icon text not null default 'default';
alter table game_sessions.members add column icon text not null default 'default';
alter table game_sessions.enemies add column icon text not null default 'default';

-- An active seat leaving implicitly advances the turn without a "next" command.
create function game_sessions.advance_departed_turn() returns trigger
language plpgsql set search_path = '' as $$
begin
  update game_sessions.sessions s set turn_token = gen_random_uuid()
  where s.id = old.session_id and s.round_number > 0 and old.join_order >= s.turn_order
    and not exists (select from game_sessions.members m where m.session_id = s.id
      and m.join_order >= s.turn_order and m.join_order < old.join_order);
  return null;
end;
$$;
create trigger advance_departed_turn after delete on game_sessions.members
  for each row execute function game_sessions.advance_departed_turn();

-- Sheet mutations use a separate API. Charge actual healing and slot expenditure
-- under the same lock used by encounter commands, including across browser tabs.
create function game_sessions.charge_sheet_action() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s game_sessions.sessions;
begin
  if new.current_hp <= old.current_hp and not exists (
    select from jsonb_each_text(old.spell_slots) slot
    where (new.spell_slots->>slot.key)::integer < slot.value::integer
  ) then return new; end if;
  select g.* into s from game_sessions.sessions g join game_sessions.members m on m.session_id = g.id
    where m.character_id = new.id and g.round_number > 0 for update of g;
  if not found then return new; end if;
  if game_sessions.active_character(s) is distinct from new.id then
    raise sqlstate 'PT409' using message = 'Wait for your turn.';
  end if;
  if s.acted_on = s.turn_token then
    raise sqlstate 'PT409' using message = 'Action already used this turn.';
  end if;
  update game_sessions.sessions set acted_on = turn_token, revision = gen_random_uuid() where id = s.id;
  return new;
end;
$$;
create trigger charge_sheet_action before update of current_hp, spell_slots on public.players
  for each row execute function game_sessions.charge_sheet_action();

create or replace function public.session_encounter(p_session uuid, p_user uuid, p_command jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  s game_sessions.sessions;
  command text := p_command->>'type';
  actor uuid;
  target uuid;
  destination integer;
  symbol text := p_command->>'icon';
begin
  if command not in ('move','damage','icon','action') then
    perform game_sessions.session_encounter(p_session,p_user,p_command);
    return;
  end if;
  select * into s from game_sessions.sessions where id = p_session for update;
  if not found then raise sqlstate 'PT404' using message = 'Session not found'; end if;
  target := (p_command->>'targetId')::uuid;
  if s.dm_id is distinct from p_user then
    select character_id into actor from game_sessions.members where session_id = s.id and user_id = p_user;
    if actor is null then raise sqlstate 'PT403' using message = 'User not in session'; end if;
    if command in ('move','icon') and actor is distinct from target then
      raise sqlstate 'PT403' using message = 'You can only change your character.';
    end if;
  end if;
  if s.turn_token is distinct from (p_command->>'token')::uuid then
    raise sqlstate 'PT409' using message = 'The turn has changed.';
  end if;
  if command = 'icon' then
    if symbol is null or symbol not in ('default','shield','moon','star','zap','feather','eye','sun','heart') then
      raise sqlstate 'PT409' using message = 'Choose a valid icon.';
    end if;
    if target is null and s.dm_id = p_user then
      update game_sessions.sessions set dm_icon = symbol where id = s.id;
    else
      update game_sessions.members set icon = symbol where session_id = s.id and character_id = target;
      if not found and s.dm_id = p_user then
        update game_sessions.enemies set icon = symbol where session_id = s.id and id = target;
      end if;
      if not found then raise sqlstate 'PT404' using message = 'Token no longer in this session.'; end if;
    end if;
    update game_sessions.sessions set revision = gen_random_uuid() where id = s.id;
    return;
  end if;

  if s.round_number > 0 and game_sessions.active_character(s) is distinct from actor then
    raise sqlstate 'PT409' using message = 'Wait for your turn.';
  end if;
  if command in ('damage','action') then
    if s.round_number > 0 then
      if s.acted_on = s.turn_token then raise sqlstate 'PT409' using message = 'Action already used this turn.'; end if;
      update game_sessions.sessions set acted_on = turn_token where id = s.id;
    elsif command = 'action' then
      raise sqlstate 'PT409' using message = 'No active encounter.';
    end if;
    if command = 'damage' then
      -- The original command validates the target and broadcasts a revision.
      -- A rejected command rolls back the action charge as well.
      perform game_sessions.session_encounter(p_session,p_user,p_command);
      return;
    end if;
  else
    if s.round_number > 0 then
      if s.moved_on = s.turn_token then raise sqlstate 'PT409' using message = 'Movement already used this turn.'; end if;
      if actor is null and not exists (select from game_sessions.enemies where session_id = s.id and id = target) then
        raise sqlstate 'PT403' using message = 'Move an enemy on the enemy turn.';
      end if;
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
    if s.round_number > 0 then
      update game_sessions.sessions set moved_on = turn_token where id = s.id;
    end if;
  end if;
  update game_sessions.sessions set revision = gen_random_uuid() where id = s.id;
end;
$$;

create or replace function public.read_game_session(p_session uuid, p_user uuid, p_cached_revision uuid) returns jsonb
language sql stable set search_path = '' as $$
  select game_sessions.read_game_session(p_session,p_user,p_cached_revision) ||
    jsonb_build_object('encounter', jsonb_build_object(
      'dmIcon', s.dm_icon,
      'moveUsed', coalesce(s.moved_on = s.turn_token, false),
      'actionUsed', coalesce(s.acted_on = s.turn_token, false),
      'round', s.round_number, 'turn', game_sessions.active_character(s), 'token', s.turn_token,
      'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name,
        'hp', p.current_hp, 'cell', m.cell, 'icon', m.icon) order by m.join_order), '[]') from game_sessions.members m
        join public.players p on p.id = m.character_id where m.session_id = s.id),
      'enemies', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name,
        'hp', e.current_hp, 'maxHp', e.max_hp, 'cell', e.cell, 'icon', e.icon) order by e.name, e.id), '[]')
        from game_sessions.enemies e where e.session_id = s.id)
    )) from (values (p_session)) request(id)
    left join game_sessions.sessions s on s.id = request.id
$$;

commit;
