update storage.buckets set allowed_mime_types = array[
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
] where id = 'application-cvs';

alter table public.role_applications add column cv_extension text not null default 'pdf'
  check (cv_extension in ('pdf', 'doc', 'docx'));
alter table public.application_cv_removals add column cv_extension text not null default 'pdf'
  check (cv_extension in ('pdf', 'doc', 'docx'));

create table public.account_cvs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  filename text not null check (length(filename) between 1 and 200),
  cv_extension text not null check (cv_extension in ('pdf', 'doc', 'docx')),
  created_at timestamptz not null default now(),
  active boolean not null default false
);
create unique index account_cvs_current on public.account_cvs(owner_id) where active;
alter table public.account_cvs enable row level security;
revoke all on public.account_cvs from public, anon, authenticated;
grant select, insert, update, delete on public.account_cvs to service_role;

-- Serialize replacements per owner. A failed upload never replaces the existing CV.
create function public.activate_account_cv(account_id uuid, version_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(account_id::text, 0));
  if not exists (select 1 from public.account_cvs where owner_id=account_id and id=version_id for update) then
    raise exception 'CV is no longer available';
  end if;
  delete from public.account_cvs where owner_id=account_id and active and id<>version_id;
  update public.account_cvs set active=true where id=version_id and owner_id=account_id;
end $$;
revoke all on function public.activate_account_cv(uuid,uuid) from public, anon, authenticated;
grant execute on function public.activate_account_cv(uuid,uuid) to service_role;

create or replace function public.enqueue_cv_removal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  due timestamptz := now() + interval '15 minutes';
begin
  if tg_table_name = 'role_applications' then
    if old.submitted_at is not null then due := now(); end if;
  elsif old.active then
    due := now();
  end if;
  insert into public.application_cv_removals(application_id,cv_extension,remove_after)
    values (old.id,old.cv_extension,due) on conflict do nothing;
  return old;
end $$;
create trigger enqueue_account_cv_removal after delete on public.account_cvs
  for each row execute function public.enqueue_cv_removal();
