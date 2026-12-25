begin;

-- GAME_RULES.md. Imported casters spend an independent pool on each copy.
alter table game_sessions.enemies add column slots jsonb not null default '{}';
create function game_sessions.copy_slots() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.source_npc_id is not null then
    select coalesce(spell_slots,'{}') into new.slots from public.npcs where id = new.source_npc_id;
  end if;
  return new;
end;
$$;
create trigger copy_slots before insert on game_sessions.enemies
  for each row execute function game_sessions.copy_slots();

alter function public.read_game_session(uuid,uuid,uuid) rename to read_before_slots;
alter function public.read_before_slots(uuid,uuid,uuid) set schema game_sessions;
create function public.read_game_session(p_session uuid,p_user uuid,p_cached_revision uuid)
returns jsonb language plpgsql stable set search_path = '' as $$
declare snapshot jsonb := game_sessions.read_before_slots(p_session,p_user,p_cached_revision);
begin
  if exists (select from game_sessions.sessions where id=p_session and dm_id=p_user) then
    snapshot := jsonb_set(snapshot,'{encounter,enemies}',coalesce((
      select jsonb_agg(item || jsonb_build_object('slots',e.slots) order by i)
      from jsonb_array_elements(snapshot#>'{encounter,enemies}') with ordinality a(item,i)
      join game_sessions.enemies e on e.id=(item->>'id')::uuid and e.session_id=p_session
    ),'[]'));
  end if;
  return snapshot;
end;
$$;
revoke all on function public.read_game_session(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.read_game_session(uuid,uuid,uuid) to service_role;

create function game_sessions.feet(a integer,b integer) returns integer
language sql immutable strict set search_path = '' as $$
  select 5 * greatest(abs(a%16-b%16),abs(a/16-b/16))
$$;

create function game_sessions.spend(pool jsonb, lvl text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare remaining integer := (pool->>lvl)::integer;
begin
  if lvl is null or lvl !~ '^[1-9]$' or coalesce(remaining,0)<1 then
    raise sqlstate 'PT409' using message='No spell slot available.';
  end if;
  return jsonb_set(pool,array[lvl],to_jsonb(remaining-1));
end;
$$;

-- Restoration via the editor and standalone sheet must also respect combat.
create function game_sessions.guard_restore() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from jsonb_each_text(new.spell_slots) x
      where x.value::integer > coalesce((old.spell_slots->>x.key)::integer,0)) then
    perform 1 from game_sessions.sessions s join game_sessions.members m on s.id=m.session_id
      where m.character_id=new.id and s.round_number>0 for update of s;
    if found then raise sqlstate 'PT409' using message='Restore slots outside combat.'; end if;
  end if;
  return new;
end;
$$;
create trigger guard_restore before update of spell_slots on public.players
  for each row execute function game_sessions.guard_restore();

alter function public.session_encounter(uuid,uuid,jsonb) rename to before_combat_rules;
alter function public.before_combat_rules(uuid,uuid,jsonb) set schema game_sessions;
create function public.session_encounter(p_session uuid,p_user uuid,p_command jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  s game_sessions.sessions;
  cmd text := p_command->>'type';
  actor uuid;
  target uuid := (p_command->>'targetId')::uuid;
  origin integer;
  destination integer;
  hp integer;
  profile text := coalesce(p_command->>'attack','bow');
  lvl text := p_command->>'slot';
  reach integer;
  die integer;
begin
  if cmd not in ('move','damage') then
    perform game_sessions.before_combat_rules(p_session,p_user,p_command);
    return;
  end if;
  select * into s from game_sessions.sessions where id=p_session for update;
  if not found then raise sqlstate 'PT404' using message='Session not found.'; end if;
  if cmd='move' then
    select cell,current_hp into origin,hp from (
      select m.cell,p.current_hp from game_sessions.members m join public.players p on p.id=m.character_id
        where m.session_id=p_session and m.character_id=target
      union all select e.cell,e.current_hp from game_sessions.enemies e where e.session_id=p_session and e.id=target
    ) t;
    perform game_sessions.before_combat_rules(p_session,p_user,p_command);
    if s.round_number>0 and (hp<=0 or (origin is not null and game_sessions.feet(origin,(p_command->>'cell')::integer)>30)) then
      raise sqlstate 'PT409' using message='Movement requires positive HP and a destination within 30 ft.';
    end if;
    return;
  end if;

  if s.dm_id=p_user then
    actor := (p_command->>'actorId')::uuid;
    select e.cell,e.current_hp into origin,hp from game_sessions.enemies e where e.id=actor and e.session_id=p_session;
  else
    select m.character_id,m.cell,p.current_hp into actor,origin,hp
      from game_sessions.members m join public.players p on p.id=m.character_id
      where m.session_id=p_session and m.user_id=p_user;
  end if;
  if not found or (p_command ? 'actorId' and actor is distinct from (p_command->>'actorId')::uuid) then
    raise sqlstate 'PT403' using message='Choose an attacker you control.';
  end if;
  if p_command->>'targetKind'='players' then
    select cell into destination from game_sessions.members where session_id=p_session and character_id=target;
  else
    select cell into destination from game_sessions.enemies where session_id=p_session and id=target;
  end if;
  if not found then raise sqlstate 'PT404' using message='Target no longer in this session.'; end if;
  select r,d into reach,die from (values
    ('blade',5,10),('bow',80,8),('ember',30,12),('frost',60,10),('storm',90,8)
  ) a(k,r,d) where k=profile;
  if not found or actor=target or hp<=0 or origin is null or destination is null
     or game_sessions.feet(origin,destination)>reach
     or coalesce((p_command->>'amount')::integer,0) not between 1 and die
     or (profile in ('ember','frost','storm')) <> (lvl is not null) then
    raise sqlstate 'PT409' using message='Check attacker HP, target, reach, damage and slot.';
  end if;
  if lvl is not null and s.dm_id<>p_user then
    -- charge_sheet_action spends the active action. Use the underlying damage
    -- resolver so the same action is not charged twice.
    update public.players set spell_slots=game_sessions.spend(spell_slots,lvl) where id=actor;
    perform game_sessions.session_encounter(p_session,p_user,p_command);
  else
    if lvl is not null then
      update game_sessions.enemies set slots=game_sessions.spend(slots,lvl) where id=actor and session_id=p_session;
    end if;
    perform game_sessions.before_combat_rules(p_session,p_user,p_command);
  end if;
end;
$$;
revoke all on function public.session_encounter(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.session_encounter(uuid,uuid,jsonb) to service_role;

-- The API checks the attack profile before calling this service-only RPC.
create function public.attack_owned_target(p_user uuid,p_actor uuid,p_kind text,p_target uuid,
  p_target_kind text,p_amount integer,p_slot text) returns jsonb
language plpgsql set search_path = '' as $$
declare actor jsonb; victim jsonb;
begin
  if p_kind='players' then
    select to_jsonb(p) into actor from public.players p where id=p_actor and user_id=p_user for update;
  else
    select to_jsonb(n) into actor from public.npcs n where id=p_actor and user_id=p_user for update;
  end if;
  if actor is null or (actor->>'current_hp')::int<=0 or p_actor=p_target or p_amount not between 1 and 12 then
    raise sqlstate 'PT409' using message='Invalid attacker, target or damage.';
  end if;
  if p_target_kind='players' and exists (
    select from game_sessions.members m join game_sessions.sessions s on s.id=m.session_id
    where m.character_id=p_target and s.round_number>0 for update of s
  ) then raise sqlstate 'PT409' using message='Use the encounter map to attack this player.'; end if;
  victim := public.damage_owned_target(p_user,p_actor,p_kind,p_target,p_target_kind,p_amount);
  if p_slot is not null then
    if p_kind='players' then
      update public.players p set spell_slots=game_sessions.spend(spell_slots,p_slot)
        where id=p_actor returning to_jsonb(p) into actor;
    else
      update public.npcs n set spell_slots=game_sessions.spend(spell_slots,p_slot)
        where id=p_actor returning to_jsonb(n) into actor;
    end if;
  end if;
  return jsonb_build_object('actor',actor,'target',victim);
end;
$$;
revoke all on function public.attack_owned_target(uuid,uuid,text,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.attack_owned_target(uuid,uuid,text,uuid,text,integer,text) to service_role;
commit;
