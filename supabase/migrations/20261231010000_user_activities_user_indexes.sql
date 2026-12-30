-- Admin user details reads one person's activity. Without these indexes the query
-- scans the whole table and times out.
create index if not exists user_activities_user_id_idx on public.user_activities (user_id, created_at desc);
create index if not exists user_activities_user_email_idx on public.user_activities (user_email, created_at desc);
