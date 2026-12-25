-- Browsers authenticate via Supabase Auth. Only the API accesses app tables.
revoke all privileges on table public.players, public.npcs, public.profiles,
  public.player_locations, public.npc_locations, public.items, public.skills
  from public, anon, authenticated;
grant select, insert, update, delete on table public.players, public.npcs,
  public.player_locations, public.npc_locations, public.items, public.skills to service_role;
grant select on public.profiles to service_role;
revoke all privileges on sequence public.items_id_seq, public.skills_id_seq
  from public, anon, authenticated;
grant usage, select on sequence public.items_id_seq, public.skills_id_seq to service_role;

-- The existing auth.users trigger runs as its owner and uses qualified references.
revoke execute on function public.add_user_to_profiles() from public, anon, authenticated;
alter function public.add_user_to_profiles() set search_path = '';
