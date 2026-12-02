-- Newer Supabase projects don't automatically expose new tables to the Data API.
-- Grant table privileges to the API roles explicitly. Row Level Security still
-- decides which ROWS each user can see or change — these grants only open the door.

grant usage on schema public to anon, authenticated, service_role;

-- Public catalogue + settings (read-only for visitors)
grant select on public.hairstyle_categories, public.hairstyles, public.app_settings to anon;

-- Signed-in users (RLS policies restrict each table to the user's own rows / admins)
grant select, insert, update, delete on
  public.profiles, public.face_scans, public.favourites, public.generations,
  public.reports, public.hairstyle_categories, public.hairstyles, public.app_settings
  to authenticated;
grant select on public.user_roles to authenticated;

-- Edge function (service role) needs full access
grant all on all tables in schema public to service_role;

-- RPC functions
grant execute on function public.is_admin(uuid) to anon, authenticated;
grant execute on function public.admin_list_users(text, int, int) to authenticated;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_set_role(uuid, boolean) to authenticated;
grant execute on function public.my_usage() to authenticated;
grant execute on function public.delete_my_data() to authenticated;
