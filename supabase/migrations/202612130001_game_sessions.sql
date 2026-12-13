begin;

create schema game_sessions;
revoke all on schema game_sessions from public, anon, authenticated;
grant usage on schema game_sessions to service_role;

create table game_sessions.sessions (
  id uuid primary key default gen_random_uuid(),
  dm_id uuid not null references auth.users(id) on delete cascade,
  join_code text not null unique,
  revision uuid not null default gen_random_uuid()
);

-- The DM belongs to the session through dm_id and never occupies a player slot.
create table game_sessions.members (
  session_id uuid not null references game_sessions.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  character_id uuid not null unique references public.players(id) on delete cascade,
  join_order bigint generated always as identity,
  primary key (session_id, user_id)
);

grant select, insert, update, delete on all tables in schema game_sessions to service_role;

create function game_sessions.bump_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  update game_sessions.sessions set revision = gen_random_uuid()
    where id = coalesce(new.session_id, old.session_id);
  return null;
end;
$$;

create trigger roster_changed after insert or delete on game_sessions.members
  for each row execute function game_sessions.bump_revision();

create function public.create_game_session(p_user uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare s game_sessions.sessions;
begin
  loop
    insert into game_sessions.sessions(dm_id, join_code)
      values (p_user, upper(left(gen_random_uuid()::text, 6)))
      on conflict (join_code) do nothing returning * into s;
    exit when found;
  end loop;
  return jsonb_build_object('sessionId', s.id, 'joinCode', s.join_code);
end;
$$;

create function public.join_game_session(p_user uuid, p_code text, p_character uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare s game_sessions.sessions;
declare current_character uuid;
begin
  select * into s from game_sessions.sessions where join_code = p_code for update;
  if not found then raise sqlstate 'PT404' using message = 'Invalid join code'; end if;
  perform 1 from public.players where id = p_character and user_id = p_user for share;
  if not found then
    raise sqlstate 'PT404' using message = 'Character not found or does not belong to user';
  end if;
  select character_id into current_character from game_sessions.members
    where session_id = s.id and user_id = p_user;
  if current_character = p_character then return jsonb_build_object('sessionId', s.id); end if;
  if current_character is not null or s.dm_id = p_user then
    raise sqlstate 'PT409' using message = 'User already in session with a different character';
  end if;
  insert into game_sessions.members(session_id, user_id, character_id) values (s.id, p_user, p_character)
    on conflict (character_id) do nothing;
  if not found then raise sqlstate 'PT409' using message = 'Character already in a session'; end if;
  return jsonb_build_object('sessionId', s.id);
end;
$$;

create function public.leave_game_session(p_session uuid, p_user uuid) returns void
language plpgsql set search_path = '' as $$
declare dm uuid;
begin
  select dm_id into dm from game_sessions.sessions where id = p_session for update;
  if not found then raise sqlstate 'PT404' using message = 'Session not found'; end if;
  if dm = p_user then raise sqlstate 'PT403' using message = 'DM cannot leave the session, they must end it'; end if;
  delete from game_sessions.members where session_id = p_session and user_id = p_user;
  if not found then raise sqlstate 'PT403' using message = 'User not in session'; end if;
end;
$$;

create function public.end_game_session(p_session uuid, p_user uuid) returns void
language plpgsql set search_path = '' as $$
declare dm uuid;
begin
  select dm_id into dm from game_sessions.sessions where id = p_session for update;
  if not found then raise sqlstate 'PT404' using message = 'Session not found'; end if;
  if dm is distinct from p_user then raise sqlstate 'PT403' using message = 'Only the DM can end the session'; end if;
  delete from game_sessions.sessions where id = p_session;
end;
$$;

-- STABLE keeps authorization, revision, and roster on one database snapshot.
create function public.read_game_session(p_session uuid, p_user uuid, p_cached_revision uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare s game_sessions.sessions;
declare character uuid;
declare result jsonb;
begin
  select * into s from game_sessions.sessions where id = p_session;
  if not found then raise sqlstate 'PT404' using message = 'Session not found'; end if;
  if s.dm_id = p_user then
    result := jsonb_build_object('viewer', jsonb_build_object('role', 'dm', 'characterId', null), 'joinCode', s.join_code);
  else
    select character_id into character from game_sessions.members where session_id = s.id and user_id = p_user;
    if not found then raise sqlstate 'PT403' using message = 'User not in session'; end if;
    result := jsonb_build_object('viewer', jsonb_build_object('role', 'player', 'characterId', character));
  end if;
  if s.revision is distinct from p_cached_revision then
    result := result || jsonb_build_object('characterIds', array(
      select character_id from game_sessions.members where session_id = s.id order by join_order
    ));
  end if;
  return result || jsonb_build_object('sessionId', s.id, 'revision', s.revision);
end;
$$;

revoke all on function public.create_game_session(uuid), public.join_game_session(uuid,text,uuid),
  public.leave_game_session(uuid,uuid), public.end_game_session(uuid,uuid), public.read_game_session(uuid,uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.create_game_session(uuid), public.join_game_session(uuid,text,uuid),
  public.leave_game_session(uuid,uuid), public.end_game_session(uuid,uuid), public.read_game_session(uuid,uuid,uuid)
  to service_role;

commit;
