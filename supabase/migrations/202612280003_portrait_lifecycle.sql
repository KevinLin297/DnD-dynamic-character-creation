begin;

-- A claimed path is permanently retired. A delayed editor cannot reattach an
-- object while the storage service is deleting it. Profile portraits are separate.
create table game_sessions.portraits (
  path text primary key,
  owner_id uuid not null,
  eligible_at timestamptz,
  retired boolean not null default false,
  check (path like owner_id::text || '/%' and path ~ '^[a-f0-9-]+/[A-Za-z0-9_-]+\.(jpg|jpeg|png|gif|webp)$')
);
create index portrait_expiry on game_sessions.portraits(owner_id,eligible_at);
revoke all on game_sessions.portraits from public,anon,authenticated;
grant select,insert,update on game_sessions.portraits to service_role;

create function public.stage_portrait(p_user uuid,p_path text) returns void language sql set search_path='' as $$
  insert into game_sessions.portraits(path,owner_id,eligible_at)
  values(p_path,p_user,now()+interval '24 hours');
$$;

create function game_sessions.track_portrait() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' and new.image_path is not distinct from old.image_path then return new; end if;
  if tg_op<>'DELETE' and coalesce(new.image_path,'')<>'' then
    insert into game_sessions.portraits as p(path,owner_id) values(new.image_path,new.user_id)
      on conflict(path) do update set eligible_at=null where not p.retired and p.owner_id=new.user_id;
    if not found then raise sqlstate 'PT409' using message='Portrait expired. Please upload it again.'; end if;
  end if;
  if tg_op<>'INSERT' and old.image_path like old.user_id::text || '/%'
    and old.image_path ~ '^[a-f0-9-]+/[A-Za-z0-9_-]+\.(jpg|jpeg|png|gif|webp)$' then
    insert into game_sessions.portraits(path,owner_id,eligible_at)
      values(old.image_path,old.user_id,now()+interval '24 hours')
      on conflict(path) do update set eligible_at=excluded.eligible_at;
  end if;
  return null;
end $$;
create trigger track_portrait after insert or update of image_path or delete on public.players
  for each row execute function game_sessions.track_portrait();
create trigger track_portrait after insert or update of image_path or delete on public.npcs
  for each row execute function game_sessions.track_portrait();

create function public.claim_portraits(p_user uuid) returns setof text language plpgsql set search_path='' as $$
declare candidate text;
begin
  for candidate in select path from game_sessions.portraits where owner_id=p_user and eligible_at<=now()
    order by eligible_at limit 20 for update skip locked
  loop
    if exists(select from public.players where image_path=candidate)
      or exists(select from public.npcs where image_path=candidate) then
      update game_sessions.portraits set eligible_at=null where path=candidate;
    else
      update game_sessions.portraits set retired=true,eligible_at=now()+interval '1 hour' where path=candidate;
      return next candidate;
    end if;
  end loop;
end $$;

create function public.finish_portraits(p_user uuid,p_paths text[]) returns void language sql set search_path='' as $$
  update game_sessions.portraits set eligible_at=null where owner_id=p_user and retired and path=any(p_paths);
$$;

revoke all on function public.stage_portrait(uuid,text),public.claim_portraits(uuid),public.finish_portraits(uuid,text[])
  from public,anon,authenticated;
grant execute on function public.stage_portrait(uuid,text),public.claim_portraits(uuid),public.finish_portraits(uuid,text[])
  to service_role;
commit;
