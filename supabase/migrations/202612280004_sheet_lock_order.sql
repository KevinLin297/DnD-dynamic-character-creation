begin;

-- Lock sessions before characters, and characters in a deterministic order.
-- Only service-side code supplies p_user and the prevalidated action patch.
create function game_sessions.lock_sheet_sessions(p_user uuid, ids uuid[]) returns void
language sql set search_path='' as $$
  select from game_sessions.sessions s join game_sessions.members m on m.session_id=s.id
    where m.character_id=any(ids) and m.user_id=p_user order by s.id for update of s;
$$;

create function public.update_play_state(p_user uuid,p_kind text,p_id uuid,p_revision uuid,p_patch jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  field text;
  saved jsonb;
begin
  if p_kind not in ('players','npcs') then raise invalid_parameter_value; end if;
  select key into strict field from jsonb_object_keys(p_patch) as keys(key);
  if field not in ('current_hp','spell_slots','statuses','equipped_items') then raise invalid_parameter_value; end if;
  if p_kind='players' then perform game_sessions.lock_sheet_sessions(p_user,array[p_id]); end if;
  execute format('update public.%1$I t set %2$I=e.%2$I
    from jsonb_populate_record(null::public.%1$I,$1) e
    where t.id=$2 and t.user_id=$3 and t.sheet_revision=$4 returning to_jsonb(t)',p_kind,field)
    into saved using p_patch,p_id,p_user,p_revision;
  if saved is null then raise sqlstate 'PT409' using message='Sheet changed. Refresh and try again.'; end if;
  return saved;
end;
$$;

alter function public.attack_owned_target(uuid,uuid,text,uuid,text,integer,text,text) set schema game_sessions;
create function public.attack_owned_target(p_user uuid,p_actor uuid,p_kind text,p_target uuid,
  p_target_kind text,p_amount integer,p_slot text,p_attack text default null) returns jsonb
language plpgsql set search_path='' as $$
declare ids uuid[] := array[p_actor,p_target];
begin
  perform game_sessions.lock_sheet_sessions(p_user,ids);
  perform 1 from public.players where id=any(ids) and user_id=p_user order by id for update;
  perform 1 from public.npcs where id=any(ids) and user_id=p_user order by id for update;
  if (p_target_kind='players' and exists(select from public.players where id=p_target and user_id=p_user and current_hp=0))
    or (p_target_kind='npcs' and exists(select from public.npcs where id=p_target and user_id=p_user and current_hp=0)) then
    raise sqlstate 'PT409' using message='Choose a living target.';
  end if;
  return game_sessions.attack_owned_target(p_user,p_actor,p_kind,p_target,p_target_kind,p_amount,p_slot,p_attack);
end;
$$;

revoke all on function game_sessions.lock_sheet_sessions(uuid,uuid[]),
  public.update_play_state(uuid,text,uuid,uuid,jsonb),
  public.attack_owned_target(uuid,uuid,text,uuid,text,integer,text,text) from public,anon,authenticated;
grant execute on function game_sessions.lock_sheet_sessions(uuid,uuid[]),
  public.update_play_state(uuid,text,uuid,uuid,jsonb),
  public.attack_owned_target(uuid,uuid,text,uuid,text,integer,text,text) to service_role;
commit;
