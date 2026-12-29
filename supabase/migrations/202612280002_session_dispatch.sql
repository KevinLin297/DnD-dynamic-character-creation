begin;

-- Keep the public contract, and resolve authorization once per snapshot.
create or replace function public.read_game_session(p_session uuid,p_user uuid,p_cached_revision uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  viewer jsonb := game_sessions.read_game_session(p_session,p_user,p_cached_revision);
  dm boolean := viewer#>>'{viewer,role}'='dm';
  encounter jsonb;
begin
  if not dm then
    viewer := viewer || jsonb_build_object('sheetRevision',(
      select sheet_revision from public.players where id=(viewer#>>'{viewer,characterId}')::uuid and user_id=p_user
    ));
  end if;
  select jsonb_build_object(
    'terrain',s.terrain,'dmIcon',s.dm_icon,'round',s.round_number,'token',s.turn_token,
    'turn',game_sessions.active_character(s),'npcTurn',game_sessions.active_npc(s),
    'moveUsed',coalesce(s.moved_on=s.turn_token,false),'actionUsed',coalesce(s.acted_on=s.turn_token,false),
    'players',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'name',p.name,'hp',p.current_hp,'cell',m.cell,'icon',m.icon) ||
      case when p.current_hp=0 and (dm or p.user_id=p_user)
        then jsonb_build_object('saveAttempts',cardinality(p.death_saves)) else '{}'::jsonb end
      order by m.join_order) from game_sessions.members m join public.players p on p.id=m.character_id
      where m.session_id=s.id),'[]'),
    'enemies',coalesce((select jsonb_agg(jsonb_build_object(
      'id',e.id,'name',e.name,'hp',e.current_hp,'maxHp',e.max_hp,'cell',e.cell,
      'icon',e.icon,'disposition',e.disposition) ||
      case when dm then jsonb_build_object('sourceNpcId',e.source_npc_id,'slots',e.slots,'classes',e.classes)
        else '{}'::jsonb end order by e.name,e.id)
      from game_sessions.enemies e where e.session_id=s.id),'[]')
  ) into encounter from game_sessions.sessions s where s.id=p_session;
  return viewer || jsonb_build_object('encounter',encounter);
end;
$$;

-- Only the public dispatcher calls the private rules. Keep base turn and
-- damage resolution separate from action charging (player spells charge via trigger).
alter function game_sessions.before_combat_rules(uuid,uuid,jsonb) rename to manage_npcs;
alter function game_sessions.before_initiative(uuid,uuid,jsonb) rename to resolve_attack;
alter function game_sessions.before_terrain(uuid,uuid,jsonb) rename to resolve_round;

create or replace function game_sessions.resolve_attack(p_session uuid,p_user uuid,p_command jsonb)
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
  caster_classes jsonb;
begin
  select * into s from game_sessions.sessions where id=p_session for update;
  if cmd is distinct from 'damage' then raise invalid_parameter_value; end if;
  if s.dm_id=p_user then
    actor := (p_command->>'actorId')::uuid;
    select e.cell,e.current_hp,e.classes into origin,hp,caster_classes from game_sessions.enemies e
      where e.id=actor and e.session_id=p_session for update;
  else
    select m.character_id,m.cell,p.current_hp,to_jsonb(p.classes) into actor,origin,hp,caster_classes
      from game_sessions.members m join public.players p on p.id=m.character_id
      where m.session_id=p_session and m.user_id=p_user for update of p;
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
  select r,d into reach,die from game_sessions.attack_profile(profile,lvl,caster_classes);
  if not found or actor=target or hp<=0 or origin is null or destination is null
     or game_sessions.feet(origin,destination)>reach
     or coalesce((p_command->>'amount')::integer,0) not between 1 and die then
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
    perform game_sessions.resolve_turn_command(p_session,p_user,p_command);
  end if;
end;
$$;

create or replace function game_sessions.resolve_round(p_session uuid,p_user uuid,p_command jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  s game_sessions.sessions;
  cmd text := p_command->>'type';
  target uuid := (p_command->>'targetId')::uuid;
  npc uuid;
  seat uuid;
  downed_hit boolean := false;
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
  ) then
    downed_hit := cmd='damage' and p_command->>'targetKind'='players'
      and s.dm_id=p_user and s.round_number>0 and game_sessions.active_npc(s) is not null;
    if downed_hit is not true then
      raise sqlstate 'PT409' using message='This player is down.';
    end if;
  end if;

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
  case cmd
    when 'damage' then perform game_sessions.resolve_attack(p_session,p_user,p_command);
    when 'import','spawn','disposition','heal_npc' then perform game_sessions.manage_npcs(p_session,p_user,p_command);
    when 'move','icon','action' then perform game_sessions.resolve_turn_command(p_session,p_user,p_command);
    when 'start','finish','next' then perform game_sessions.session_encounter(p_session,p_user,p_command);
    else raise sqlstate 'PT409' using message='Unknown encounter command.';
  end case;
  -- The normal resolver has checked the actor, reach, die and slot and charged
  -- the action. A hit at zero HP spends exactly one attempt, recorded as 0.
  if downed_hit then
    update public.players set death_saves=array_append(death_saves,0)
      where id=target and current_hp=0 and max_hp>0 and cardinality(death_saves)<6;
    if not found then raise sqlstate 'PT409' using message='No saving throws remain for this target.'; end if;
  end if;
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

create or replace function public.session_encounter(p_session uuid,p_user uuid,p_command jsonb)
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
    perform game_sessions.resolve_round(p_session,p_user,p_command);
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
  perform game_sessions.resolve_round(p_session,p_user,p_command);
  if not game_sessions.can_reach(s.terrain,origin,dest,case when s.round_number>0 then 6 else 191 end) then
    raise sqlstate 'PT409' using message='No open route within movement range.';
  end if;
end;
$$;

-- Retire replaced snapshot layers after redirecting the public entry point.
drop function game_sessions.read_before_terrain(uuid,uuid,uuid);
drop function game_sessions.read_before_initiative(uuid,uuid,uuid);
drop function game_sessions.read_before_slots(uuid,uuid,uuid);
commit;
