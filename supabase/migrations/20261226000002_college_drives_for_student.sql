-- Interview drives for one student. Each drive row holds every candidate's answers (megabytes),
-- which timed out the calendar. This returns the drives with only that student's own entry.
create or replace function public.college_drives_for_student(p_email text)
returns table (id uuid, email text, college_name text, phone_number text)
language sql stable security definer set search_path = ''
as $$
  -- "materialized" so each megabyte-sized row is parsed once, not once per use (seconds vs. milliseconds).
  with d as materialized (
    select w.id, w.email::text as email, w.college_name::text as college_name, w.phone_number::jsonb as j
    from public.waitlist w
    where w.status = 'college_drive_record' and w.phone_number like '{%'
  )
  select d.id, d.email, d.college_name,
    (d.j || jsonb_build_object('candidates', coalesce((
      select jsonb_agg(c)
      from jsonb_array_elements(
        case when jsonb_typeof(d.j -> 'candidates') = 'array' then d.j -> 'candidates' else '[]'::jsonb end) as c
      where lower(c ->> 'studentEmail') = lower(p_email)
    ), '[]'::jsonb)))::text
  from d
  order by d.id;
$$;

revoke all on function public.college_drives_for_student(text) from public, anon, authenticated;
grant execute on function public.college_drives_for_student(text) to service_role;
