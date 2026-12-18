begin;

-- A viewer can recover or release their seats without knowing the old join code.
create function public.list_game_sessions(p_user uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(entry order by entry->>'sessionId'), '[]'::jsonb)
  from (
    select jsonb_build_object('sessionId', s.id, 'role', 'dm', 'joinCode', s.join_code) entry
      from game_sessions.sessions s where s.dm_id = p_user
    union all
    select jsonb_build_object('sessionId', m.session_id, 'role', 'player',
                              'characterId', m.character_id, 'name', p.name)
      from game_sessions.members m join public.players p on p.id = m.character_id
      where m.user_id = p_user
  ) seats
$$;
revoke all on function public.list_game_sessions(uuid) from public, anon, authenticated;
grant execute on function public.list_game_sessions(uuid) to service_role;

commit;
