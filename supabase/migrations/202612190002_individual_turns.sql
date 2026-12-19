begin;

alter table game_sessions.enemies add column initiative bigint generated always as identity;
alter table game_sessions.sessions add column npc_after bigint not null default 0;
alter table public.players add column death_saves integer[] not null default '{}'
  check (cardinality(death_saves) <= 6);

create or replace function game_sessions.active_character(s game_sessions.sessions) returns uuid
language sql stable set search_path = '' as $$
  select m.character_id from game_sessions.members m join public.players p on p.id=m.character_id
  where m.session_id=s.id and m.join_order>=s.turn_order
    and (p.current_hp>0 or cardinality(p.death_saves)<6)
  order by m.join_order limit 1
$$;

create function game_sessions.active_npc(s game_sessions.sessions) returns uuid
language sql stable set search_path = '' as $$
  select e.id from game_sessions.enemies e
  where e.session_id=s.id and s.round_number>0 and game_sessions.active_character(s) is null
    and e.current_hp>0 and e.initiative>s.npc_after order by e.initiative limit 1
$$;

-- Advance directly to the next round if there are no remaining NPCs.
create function game_sessions.skip_empty_phase(s game_sessions.sessions) returns void
language plpgsql set search_path = '' as $$
begin
  if s.round_number>0 and game_sessions.active_character(s) is null and game_sessions.active_npc(s) is null then
    update game_sessions.sessions set round_number=round_number+1, npc_after=0,
      turn_order=(select min(join_order) from game_sessions.members where session_id=s.id),
      turn_token=gen_random_uuid(), revision=gen_random_uuid() where id=s.id;
  end if;
end;
$$;

alter function public.read_game_session(uuid,uuid,uuid) rename to read_before_initiative;
alter function public.read_before_initiative(uuid,uuid,uuid) set schema game_sessions;
create function public.read_game_session(p_session uuid,p_user uuid,p_cached_revision uuid)
returns jsonb language plpgsql stable set search_path = '' as $$
declare snapshot jsonb := game_sessions.read_before_initiative(p_session,p_user,p_cached_revision);
begin
  return jsonb_set(snapshot,'{encounter,npcTurn}',coalesce(
    (select to_jsonb(game_sessions.active_npc(s)) from game_sessions.sessions s where s.id=p_session),'null'));
end;
$$;
revoke all on function public.read_game_session(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.read_game_session(uuid,uuid,uuid) to service_role;

alter function public.session_encounter(uuid,uuid,jsonb) rename to before_initiative;
alter function public.before_initiative(uuid,uuid,jsonb) set schema game_sessions;
create function public.session_encounter(p_session uuid,p_user uuid,p_command jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  s game_sessions.sessions;
  cmd text := p_command->>'type';
  target uuid := (p_command->>'targetId')::uuid;
  npc uuid;
  seat uuid;
begin
  select * into s from game_sessions.sessions where id=p_session for update;
  if not found then raise sqlstate 'PT404' using message='Session not found.'; end if;
  if s.dm_id<>p_user then
    select character_id into seat from game_sessions.members where session_id=s.id and user_id=p_user;
    if not found then raise sqlstate 'PT403' using message='User not in session.'; end if;
  end if;
  if s.turn_token is distinct from (p_command->>'token')::uuid then
    raise sqlstate 'PT409' using message='The turn has changed.';
  end if;

  if cmd in ('damage','move','icon','heal_npc','disposition') and exists (
    select from game_sessions.enemies where session_id=s.id and id=target and current_hp=0
  ) then raise sqlstate 'PT409' using message='A corpse cannot be moved, targeted or changed.'; end if;
  if cmd in ('damage','move') and exists (
    select from game_sessions.members m join public.players p on p.id=m.character_id
      where m.session_id=s.id and p.id=target and p.current_hp=0
  ) then raise sqlstate 'PT409' using message='This player is down.'; end if;

  if s.round_number>0 then
    npc := game_sessions.active_npc(s);
    if s.dm_id=p_user and game_sessions.active_character(s) is null then
      if cmd in ('move','heal_npc') and target is distinct from npc then
        if cmd='move' and exists(select from game_sessions.members where session_id=s.id and character_id=target) then
          raise sqlstate 'PT403' using message='Move only the active NPC.';
        end if;
        raise sqlstate 'PT409' using message='Wait for this NPC’s turn.';
      end if;
      if cmd='damage' and (p_command->>'actorId')::uuid is distinct from npc then
        raise sqlstate 'PT409' using message='Attack with the active NPC.';
      end if;
      if cmd='action' and npc is null then raise sqlstate 'PT409' using message='No active NPC.'; end if;
      if cmd='next' and npc is not null then
        update game_sessions.sessions set npc_after=(select initiative from game_sessions.enemies where id=npc),
          turn_token=gen_random_uuid(), revision=gen_random_uuid() where id=s.id returning * into s;
        perform game_sessions.skip_empty_phase(s);
        return;
      end if;
    elsif seat is not null and cmd in ('next','action') and s.acted_on is distinct from s.turn_token
      and exists(select from public.players where id=seat and current_hp=0) then
      raise sqlstate 'PT409' using message='Roll your saving throw first.';
    end if;
  end if;
  perform game_sessions.before_initiative(p_session,p_user,p_command);
  if cmd in ('finish','start') then
    update game_sessions.sessions set npc_after=0 where id=p_session;
    if cmd='finish' then
      update public.players set death_saves='{}' where id in
        (select character_id from game_sessions.members where session_id=p_session) and cardinality(death_saves)>0;
    end if;
  end if;
  if cmd in ('next','start') then
    select * into s from game_sessions.sessions where id=p_session;
    perform game_sessions.skip_empty_phase(s);
  end if;
end;
$$;
revoke all on function public.session_encounter(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.session_encounter(uuid,uuid,jsonb) to service_role;

create function game_sessions.guard_down() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.current_hp=0 and new.current_hp>0 and old.max_hp>0
    and current_setting('game_sessions.reviving',true) is distinct from new.id::text
    and exists(select from game_sessions.members m join game_sessions.sessions s on s.id=m.session_id
      where m.character_id=new.id and s.round_number>0) then
    raise sqlstate 'PT409' using message='Three successful saves are required.';
  end if;
  if new.current_hp>0 or old.current_hp>0 then new.death_saves:='{}'; end if;
  return new;
end;
$$;
create trigger guard_down before update of current_hp on public.players
  for each row execute function game_sessions.guard_down();

create function public.player_death_save(p_user uuid,p_player uuid,p_token uuid,p_roll integer)
returns jsonb language plpgsql set search_path = '' as $$
declare
  s game_sessions.sessions;
  p public.players;
  rolls integer[];
  revived boolean;
begin
  select g.* into s from game_sessions.sessions g join game_sessions.members m on g.id=m.session_id
    where m.character_id=p_player and m.user_id=p_user for update of g;
  select * into p from public.players where id=p_player and user_id=p_user for update;
  if not found then raise sqlstate 'PT404' using message='Player not found.'; end if;
  if p.current_hp<>0 or p.max_hp<1 or p_roll is null or p_roll not between 1 and 20 then
    raise sqlstate 'PT409' using message='Only downed players can make a saving throw.';
  end if;
  if s.round_number>0 and (s.turn_token is distinct from p_token or s.acted_on=s.turn_token
      or game_sessions.active_character(s) is distinct from p.id or cardinality(p.death_saves)>=6) then
    raise sqlstate 'PT409' using message='Roll once on your turn in the session.';
  end if;
  rolls := case when cardinality(p.death_saves)=6 then '{}'::integer[] else p.death_saves end || p_roll;
  select count(*)>=3 into revived from unnest(rolls) r where r>=10;
  if revived then
    -- The existing healing trigger spends this turn's action.
    perform set_config('game_sessions.reviving',p.id::text,true);
    update public.players set current_hp=1 where id=p.id returning * into p;
  else
    update public.players set death_saves=rolls where id=p.id returning * into p;
    if s.round_number>0 then
      update game_sessions.sessions set acted_on=turn_token,revision=gen_random_uuid(),
        turn_token=case when cardinality(rolls)=6 then gen_random_uuid() else turn_token end
        where id=s.id returning * into s;
      if cardinality(rolls)=6 then perform game_sessions.skip_empty_phase(s); end if;
    end if;
  end if;
  return to_jsonb(p);
end;
$$;
revoke all on function public.player_death_save(uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.player_death_save(uuid,uuid,uuid,integer) to service_role;
commit;
