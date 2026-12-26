-- Confirmed Voke accounts on a college's email domain, so its roster can show students
-- who signed up before the college did. Only the college-portal function may call it.
create or replace function public.college_domain_accounts(p_domains text[])
returns table (email text, full_name text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select lower(u.email)::text,
         coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''),
         u.created_at
  from auth.users u
  where u.email_confirmed_at is not null
    and coalesce(u.raw_user_meta_data ->> 'account_type', '') <> 'company'
    and exists (
      select 1 from unnest(p_domains) as d
      where lower(u.email) like '%@' || lower(d) or lower(u.email) like '%.' || lower(d)
    )
  order by u.created_at, u.id;
$$;

revoke all on function public.college_domain_accounts(text[]) from public, anon, authenticated;
grant execute on function public.college_domain_accounts(text[]) to service_role;
