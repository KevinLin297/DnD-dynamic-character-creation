begin;

grant insert(id, username), update(username) on public.profiles to service_role;

alter table public.players add column sheet_revision uuid not null default gen_random_uuid();
alter table public.npcs add column sheet_revision uuid not null default gen_random_uuid();

-- Scope retries to the owner and resource. A retry never replays stale child writes.
create table game_sessions.sheet_requests(
  owner_id uuid references auth.users(id) on delete cascade,
  kind text not null, request_id uuid not null, sheet_id uuid not null, body_hash bytea not null,
  primary key(owner_id,kind,request_id)
);
revoke all on game_sessions.sheet_requests from public,anon,authenticated;
grant select,insert on game_sessions.sheet_requests to service_role;

create function game_sessions.revise_sheet() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_table_name='players' and new.max_hp=0 and exists(
    select from game_sessions.members where character_id=new.id
  ) then raise sqlstate 'PT409' using message='Set positive maximum HP before playing.'; end if;
  new.sheet_revision := gen_random_uuid();
  return new;
end $$;
create trigger revise_sheet before update on public.players for each row execute function game_sessions.revise_sheet();
create trigger revise_sheet before update on public.npcs for each row execute function game_sessions.revise_sheet();

create function game_sessions.require_playable_seat() returns trigger language plpgsql set search_path='' as $$
begin
  perform 1 from public.players where id=new.character_id and user_id=new.user_id and max_hp>0 for share;
  if not found then raise sqlstate 'PT409' using message='Set positive maximum HP before joining.'; end if;
  return new;
end $$;
create trigger require_playable_seat before insert or update of character_id on game_sessions.members
  for each row execute function game_sessions.require_playable_seat();

-- Keep legacy seats visible and repairable, but never assign them a saving throw.
create or replace function game_sessions.active_character(s game_sessions.sessions) returns uuid
language sql stable set search_path='' as $$
  select m.character_id from game_sessions.members m join public.players p on p.id=m.character_id
  where m.session_id=s.id and m.join_order>=s.turn_order and p.max_hp>0
    and (p.current_hp>0 or cardinality(p.death_saves)<6)
  order by m.join_order limit 1
$$;

-- A pickup changes inventory without going through save_sheet.
create function game_sessions.touch_inventory() returns trigger language plpgsql set search_path='' as $$
begin
  if new.player_id is not null and current_setting('game_sessions.saving',true) is distinct from new.player_id::text then
    update public.players set sheet_revision=gen_random_uuid() where id=new.player_id;
  end if;
  return new;
end $$;
create trigger touch_inventory after insert on public.items for each row execute function game_sessions.touch_inventory();

create function public.read_sheet(p_user uuid,p_kind text,p_id uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  result jsonb;
  fk text;
  loc text;
begin
  if p_kind='players' then
    select to_jsonb(p) into result from public.players p where id=p_id and user_id=p_user;
    fk:='player_id'; loc:='player_locations';
  elsif p_kind='npcs' then
    select to_jsonb(n) into result from public.npcs n where id=p_id and user_id=p_user;
    fk:='npc_id'; loc:='npc_locations';
  end if;
  if result is null then raise sqlstate 'PT404' using message='Sheet not found.'; end if;
  execute format('select $1 || jsonb_build_object(
    ''locations'',coalesce((select jsonb_agg((to_jsonb(l) - %L) || jsonb_build_object(''id'',l.id::text) order by id) from public.%I l where %I=$2),''[]''),
    ''inventory'',coalesce((select jsonb_agg((to_jsonb(i) - ''player_id'' - ''npc_id'') || jsonb_build_object(''id'',i.id::text) order by id) from public.items i where %I=$2),''[]''),
    ''skills'',coalesce((select jsonb_agg((to_jsonb(k) - ''player_id'' - ''npc_id'') || jsonb_build_object(''id'',k.id::text) order by id) from public.skills k where %I=$2),''[]'')
  )',fk,loc,fk,fk,fk) into result using result - 'user_id',p_id;
  return result;
end $$;

-- Identifiers come only from the fixed lists below. Values are bound separately.
create function game_sessions.replace_children(kind text, collection text, owner_id uuid, entries jsonb)
returns void language plpgsql set search_path='' as $$
declare
  fk text;
  tbl text;
  cols text;
  invalid boolean;
begin
  if kind not in ('players','npcs') then raise invalid_parameter_value; end if;
  fk:=case kind when 'players' then 'player_id' else 'npc_id' end;
  case collection
    when 'locations' then
      tbl:=case kind when 'players' then 'player_locations' else 'npc_locations' end;
      cols:='name,relation,background';
    when 'inventory','skills' then
      tbl:=case collection when 'inventory' then 'items' else 'skills' end;
      cols:='name,description,str_modifier,dex_modifier,con_modifier,int_modifier,wis_modifier,cha_modifier';
      if tbl='items' then cols:=cols||',item_type,quantity,effectiveness'; end if;
    else raise invalid_parameter_value;
  end case;
  if jsonb_typeof(entries) is distinct from 'array' then raise invalid_parameter_value; end if;
  execute format('select count(e.id)<>count(distinct t.id)
    from jsonb_populate_recordset(null::public.%1$I,$1) e
    left join public.%1$I t on t.id=e.id and t.%2$I=$2',tbl,fk)
    into invalid using entries,owner_id;
  if invalid then raise sqlstate 'PT409' using message='A child record changed. Reload the sheet.'; end if;
  execute format('delete from public.%1$I t where %2$I=$2 and not exists (
    select from jsonb_populate_recordset(null::public.%1$I,$1) e where e.id=t.id)',tbl,fk)
    using entries,owner_id;
  execute format('update public.%1$I t set (%3$s)=(%4$s)
    from jsonb_populate_recordset(null::public.%1$I,$1) e
    where t.%2$I=$2 and t.id=e.id and (t.%5$s) is distinct from (%4$s)',
    tbl,fk,cols,'e.'||replace(cols,',',',e.'),replace(cols,',',',t.')) using entries,owner_id;
  execute format('insert into public.%1$I (%2$I,%3$s) select $2,%3$s
    from jsonb_populate_recordset(null::public.%1$I,$1) e where e.id is null',tbl,fk,cols)
    using entries,owner_id;
end $$;

create function public.save_sheet(p_user uuid,p_kind text,p_id uuid,p_revision uuid,p_request uuid,p_body jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  cols text:='name,gender,physical_description,background,image_url,image_path,str,dex,con,int,wis,cha,current_hp,max_hp,level,alignment,classes,titles,races,statuses,spell_slots,equipped_items';
  actual uuid;
  saved_id uuid;
  fingerprint bytea;
  section text := p_body->>'section';
begin
  if p_kind='npcs' then cols:=cols||',type';
  elsif p_kind is distinct from 'players' then raise invalid_parameter_value; end if;
  if p_id is null then
    saved_id:=gen_random_uuid();
    fingerprint:=sha256(convert_to(p_body::text,'UTF8'));
    insert into game_sessions.sheet_requests values(p_user,p_kind,p_request,saved_id,fingerprint)
      on conflict do nothing;
    if not found then
      select sheet_id into saved_id from game_sessions.sheet_requests
        where owner_id=p_user and kind=p_kind and request_id=p_request and body_hash=fingerprint;
      if not found then
        raise sqlstate 'PT409' using message='This draft was already saved with different details. Check the roster before creating another copy.';
      end if;
      return public.read_sheet(p_user,p_kind,saved_id);
    end if;
    execute format('insert into public.%1$I(id,user_id,%2$s) select $1,$2,%2$s
      from jsonb_populate_record(null::public.%1$I,$3)',p_kind,cols) using saved_id,p_user,p_body;
  else
    if p_kind='players' then
      perform 1 from game_sessions.sessions s join game_sessions.members m on m.session_id=s.id
        where m.character_id=p_id and m.user_id=p_user for update of s;
    end if;
    execute format('select sheet_revision from public.%I where id=$1 and user_id=$2 for update',p_kind)
      into actual using p_id,p_user;
    if actual is null then raise sqlstate 'PT404' using message='Sheet not found.'; end if;
    if actual is distinct from p_revision then
      raise sqlstate 'PT409' using message='Sheet changed. Keep your draft and reload before saving.';
    end if;
    if section is null then
      execute format('update public.%1$I t set (%2$s)=(%3$s)
        from jsonb_populate_record(null::public.%1$I,$1) e where t.id=$2 and t.user_id=$3',
        p_kind,cols,'e.'||replace(cols,',',',e.')) using p_body,p_id,p_user;
    else
      case section
        when 'background' then cols:='background';
        when 'statuses' then cols:='statuses';
        when 'inventory' then cols:='equipped_items';
        when 'locations','skills' then cols:=null;
        else raise invalid_parameter_value;
      end case;
      if cols is null then
        execute format('update public.%I set sheet_revision=gen_random_uuid() where id=$1',p_kind) using p_id;
      else
        execute format('update public.%1$I t set %2$I=e.%2$I
          from jsonb_populate_record(null::public.%1$I,$1) e where t.id=$2',p_kind,cols) using p_body,p_id;
      end if;
    end if;
    saved_id:=p_id;
  end if;
  perform set_config('game_sessions.saving',saved_id::text,true);
  if section is null or section='locations' then
    perform game_sessions.replace_children(p_kind,'locations',saved_id,p_body->'locations');
  end if;
  if section is null or section='inventory' then
    perform game_sessions.replace_children(p_kind,'inventory',saved_id,p_body->'inventory');
  end if;
  if section is null or section='skills' then
    perform game_sessions.replace_children(p_kind,'skills',saved_id,p_body->'skills');
  end if;
  return public.read_sheet(p_user,p_kind,saved_id);
end $$;

revoke all on function public.read_sheet(uuid,text,uuid), public.save_sheet(uuid,text,uuid,uuid,uuid,jsonb),
  game_sessions.replace_children(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.read_sheet(uuid,text,uuid), public.save_sheet(uuid,text,uuid,uuid,uuid,jsonb),
  game_sessions.replace_children(text,text,uuid,jsonb) to service_role;
commit;
