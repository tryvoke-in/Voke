-- The admin dashboard pages through the activity log newest first. Without this index every page
-- sorts the whole table, which starves the database and times out other requests.
create index if not exists user_activities_created_at_idx on public.user_activities (created_at desc);
