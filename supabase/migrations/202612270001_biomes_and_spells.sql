begin;

-- Rows 0, 3, 6, 9 and 11 stay open, linked by open columns. Every other
-- square has an open vertical neighbor, even at maximum obstacle density.
create or replace function game_sessions.generate_map(area integer, occupied integer[], previous text)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  biome text;
  walls integer[];
  loot jsonb;
begin
  select b into biome from unnest(array['Woodland','Highlands','Ruins','Desert','Glacier','Marsh','Volcanic']) b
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

-- Encounter copies retain the casting classes they had on import.
alter table game_sessions.enemies add column classes jsonb not null default '[]';
update game_sessions.enemies e set classes=coalesce(to_jsonb(n.classes),'[]')
  from public.npcs n where n.id=e.source_npc_id;
update game_sessions.sessions s set revision=gen_random_uuid()
  where exists (select from game_sessions.enemies e where e.session_id=s.id);

create or replace function game_sessions.copy_slots() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.source_npc_id is not null then
    select coalesce(spell_slots,'{}') , coalesce(to_jsonb(classes),'[]') into new.slots,new.classes from public.npcs where id = new.source_npc_id;
  end if;
  return new;
end;
$$;

create or replace function game_sessions.read_before_initiative(p_session uuid,p_user uuid,p_cached_revision uuid)
returns jsonb language plpgsql stable set search_path = '' as $$
declare snapshot jsonb := game_sessions.read_before_slots(p_session,p_user,p_cached_revision);
begin
  if exists (select from game_sessions.sessions where id=p_session and dm_id=p_user) then
    snapshot := jsonb_set(snapshot,'{encounter,enemies}',coalesce((
      select jsonb_agg(item || jsonb_build_object('slots',e.slots,'classes',e.classes) order by i)
      from jsonb_array_elements(snapshot#>'{encounter,enemies}') with ordinality a(item,i)
      join game_sessions.enemies e on e.id=(item->>'id')::uuid and e.session_id=p_session
    ),'[]'));
  end if;
  return snapshot;
end;
$$;

-- Both damage paths check the locked actor row against the same profiles.
create function game_sessions.attack_profile(profile text, lvl text, caster_classes jsonb)
returns table(r integer,d integer) language sql immutable set search_path = '' as $$
  select reach,die from (values
    ('blade',5,10),('bow',80,8),('ember',30,12),('frost',60,10),('storm',90,8),
    ('dawn',20,12),('briar',70,10),('echo',90,8),('rift',45,12)
  ) a(k,reach,die)
  where k=profile and (k in ('blade','bow')) = (lvl is null)
    and (k in ('blade','bow','ember','frost','storm') or exists (
      select from jsonb_array_elements_text(caster_classes) as c(name)
      join (values
        ('dawn','cleric','paladin'),('briar','druid','ranger'),
        ('echo','bard','warlock'),('rift','sorcerer','wizard')
      ) allowed(spell,first_class,second_class)
        on lower(btrim(c.name)) in (first_class,second_class)
      where spell=k
    ))
$$;
revoke all on function game_sessions.attack_profile(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_sessions.attack_profile(text,text,jsonb) to service_role;

create or replace function game_sessions.before_initiative(p_session uuid,p_user uuid,p_command jsonb)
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
    perform game_sessions.before_combat_rules(p_session,p_user,p_command);
  end if;
end;
$$;

-- Older service builds supplied only damage and slot, with a maximum die of 12.
drop function public.attack_owned_target(uuid,uuid,text,uuid,text,integer,text);
create function public.attack_owned_target(p_user uuid,p_actor uuid,p_kind text,p_target uuid,
  p_target_kind text,p_amount integer,p_slot text,p_attack text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare actor jsonb; victim jsonb;
begin
  if p_kind='players' then
    select to_jsonb(p) into actor from public.players p where id=p_actor and user_id=p_user for update;
  else
    select to_jsonb(n) into actor from public.npcs n where id=p_actor and user_id=p_user for update;
  end if;
  if actor is null or (actor->>'current_hp')::int<=0 or p_actor=p_target or not exists (
    select from game_sessions.attack_profile(
      coalesce(p_attack,case when p_slot is null then 'blade' else 'ember' end),p_slot,actor->'classes'
    ) where p_amount between 1 and d
  ) then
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
revoke all on function public.attack_owned_target(uuid,uuid,text,uuid,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.attack_owned_target(uuid,uuid,text,uuid,text,integer,text,text) to service_role;
commit;
