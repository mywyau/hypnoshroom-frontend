begin;

-- A user can claim one workspace. Client-editable Auth metadata is consulted only
-- at signup. All subsequent permission checks use this protected table.
create table public.account_types (
  user_id uuid primary key references auth.users(id) on delete cascade,
  kind text not null check (kind in ('engineer','recruiter','needs_review'))
);
alter table public.account_types enable row level security;
revoke all on public.account_types from public, anon, authenticated;
grant select on public.account_types to authenticated, service_role;
create policy read_own_account_type on public.account_types for select to authenticated
  using (user_id = (select auth.uid()));

create function public.record_signup_account_type() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data->>'signup_type' in ('engineer','recruiter') then
    insert into public.account_types values (new.id, new.raw_user_meta_data->>'signup_type');
  end if;
  return new;
end $$;
revoke all on function public.record_signup_account_type() from public, anon, authenticated;
create trigger record_signup_account_type after insert on auth.users
  for each row execute function public.record_signup_account_type();

-- Keep activity used for backfill stable until the new policies and triggers are installed.
lock table public.employer_profiles, public.role_applications, public.account_cvs in share row exclusive mode;
with activity as (
  select u.id, exists(select from public.employer_profiles p where p.owner_id=u.id) as hiring,
    exists(select from public.role_applications a where a.applicant_id=u.id)
      or exists(select from public.account_cvs c where c.owner_id=u.id) as applying
  from auth.users u
)
insert into public.account_types
  select id, case when hiring and applying then 'needs_review' when hiring then 'recruiter' else 'engineer' end
  from activity where hiring or applying;

create function public.choose_account_type(chosen text) returns text
language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); assigned text;
begin
  if owner is null or chosen is null or chosen not in ('engineer','recruiter') then
    raise exception 'Choose an engineer or recruiter account' using errcode='22023';
  end if;
  insert into public.account_types values (owner,chosen) on conflict (user_id) do nothing;
  select kind into assigned from public.account_types where user_id=owner;
  return assigned;
end $$;
revoke all on function public.choose_account_type(text) from public, anon, authenticated;
grant execute on function public.choose_account_type(text) to authenticated;

create policy recruiter_profiles_only on public.employer_profiles as restrictive to authenticated
  using (exists(select from public.account_types where user_id=(select auth.uid()) and kind='recruiter'));
create policy recruiter_listings_only on public.employer_contracts as restrictive to authenticated
  using (exists(select from public.account_types where user_id=(select auth.uid()) and kind='recruiter'));

create function public.require_engineer_owner() returns trigger
language plpgsql set search_path = '' as $$
declare owner uuid;
begin
  if tg_table_name = 'account_cvs' then owner := new.owner_id;
  else owner := new.applicant_id;
  end if;
  if owner is not null and not exists(select from public.account_types where user_id=owner and kind='engineer') then
    raise exception 'Engineer account required' using errcode='42501';
  end if;
  return new;
end $$;
create trigger engineer_application before insert or update of applicant_id on public.role_applications
  for each row execute function public.require_engineer_owner();
create trigger engineer_saved_cv before insert or update of owner_id on public.account_cvs
  for each row execute function public.require_engineer_owner();

commit;
