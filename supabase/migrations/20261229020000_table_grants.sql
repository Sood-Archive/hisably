-- New Supabase projects do not auto-grant Data API access to tables
-- created via SQL. RLS policies still apply on top of these grants.
grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant select, insert, update, delete
  on public.profiles,
     public.expenses,
     public.historical_monthly_summaries,
     public.push_subscriptions
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;
