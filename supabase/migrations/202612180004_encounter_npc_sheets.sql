begin;

alter table game_sessions.enemies
  add column source_npc_id uuid references public.npcs(id) on delete set null,
  add column disposition text not null default 'enemy'
    check (disposition in ('friendly','neutral','enemy'));
create index on game_sessions.enemies(source_npc_id) where source_npc_id is not null;

-- Keep the established movement, combat and turn checks behind the same RPC.
alter function public.session_encounter(uuid,uuid,jsonb) rename to resolve_turn_command;
alter function public.resolve_turn_command(uuid,uuid,jsonb) set schema game_sessions;

create function public.session_encounter(p_session uuid, p_user uuid, p_command jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  s game_sessions.sessions;
  command text := p_command->>'type';
  amount integer;
begin
  if command not in ('import','spawn','disposition','heal_npc') then
    perform game_sessions.resolve_turn_command(p_session,p_user,p_command);
    return;
  end if;
  select * into s from game_sessions.sessions where id = p_session for update;
  if not found then raise sqlstate 'PT404' using message = 'Session not found'; end if;
  if s.dm_id is distinct from p_user then
    raise sqlstate 'PT403' using message = 'Only the DM can manage encounter NPCs.';
  end if;
  if s.turn_token is distinct from (p_command->>'token')::uuid then
    raise sqlstate 'PT409' using message = 'The turn has changed.';
  end if;

  case command
    when 'import' then
      insert into game_sessions.enemies(session_id,name,current_hp,max_hp,source_npc_id,disposition)
        select s.id,n.name,n.current_hp,n.max_hp,n.id,
          case n.type when 'Non-Player Ally' then 'friendly'
                      when 'Non-Player Neutral' then 'neutral' else 'enemy' end
        from public.npcs n where n.id = (p_command->>'npcId')::uuid and n.user_id = p_user;
      if not found then raise sqlstate 'PT404' using message = 'Saved NPC not found'; end if;
    when 'spawn' then
      insert into game_sessions.enemies(session_id,name,current_hp,max_hp,disposition)
        values(s.id,p_command->>'name',(p_command->>'hp')::integer,(p_command->>'hp')::integer,
          coalesce(p_command->>'disposition','enemy'));
    when 'disposition' then
      update game_sessions.enemies set disposition = p_command->>'disposition'
        where session_id = s.id and id = (p_command->>'targetId')::uuid;
      if not found then raise sqlstate 'PT404' using message = 'NPC no longer in session.'; end if;
    when 'heal_npc' then
      amount := (p_command->>'amount')::integer;
      if amount is null or amount not between 1 and 500 then
        raise sqlstate 'PT409' using message = 'Invalid healing amount.';
      end if;
      if s.round_number > 0 then
        if game_sessions.active_character(s) is not null then
          raise sqlstate 'PT409' using message = 'Wait for the DM turn.';
        end if;
        if s.acted_on = s.turn_token then
          raise sqlstate 'PT409' using message = 'Action already used this turn.';
        end if;
        update game_sessions.sessions set acted_on = turn_token where id = s.id;
      end if;
      update game_sessions.enemies set current_hp = least(max_hp,current_hp + amount)
        where session_id = s.id and id = (p_command->>'targetId')::uuid and current_hp < max_hp;
      if not found then raise sqlstate 'PT409' using message = 'NPC unavailable or already at full HP.'; end if;
  end case;
  update game_sessions.sessions set revision = gen_random_uuid() where id = s.id;
end;
$$;
revoke all on function public.session_encounter(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.session_encounter(uuid,uuid,jsonb) to service_role;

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
        'hp', e.current_hp, 'maxHp', e.max_hp, 'cell', e.cell, 'icon', e.icon,
        'disposition', e.disposition) ||
        case when s.dm_id = p_user then jsonb_build_object('sourceNpcId',e.source_npc_id)
             else '{}'::jsonb end order by e.name, e.id), '[]')
        from game_sessions.enemies e where e.session_id = s.id)
    )) from (values (p_session)) request(id)
    left join game_sessions.sessions s on s.id = request.id
$$;

commit;
