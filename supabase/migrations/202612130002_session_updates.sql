begin;

-- Membership changes (including cascading deletes) already update sessions.revision.
create function game_sessions.broadcast_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('sessionId', old.id), 'changed', 'game-session-updates', true);
  return null;
end;
$$;

create trigger broadcast_session_change after update of revision or delete on game_sessions.sessions
  for each row execute function game_sessions.broadcast_change();

commit;
