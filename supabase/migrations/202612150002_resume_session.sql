begin;

create function public.resume_game_session(p_session uuid, p_user uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform 1 from game_sessions.sessions where id = p_session and dm_id = p_user;
  if not found then
    raise sqlstate 'PT404' using message = 'No active session with that ID belongs to you.';
  end if;
  return jsonb_build_object('sessionId', p_session);
end;
$$;

revoke all on function public.resume_game_session(uuid,uuid) from public, anon, authenticated;
grant execute on function public.resume_game_session(uuid,uuid) to service_role;
commit;
