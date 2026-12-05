begin;
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  analysis text not null check (length(trim(analysis)) > 0 and cardinality(regexp_split_to_array(trim(analysis), '\s+')) <= 100)
);
create index submissions_user_date on public.submissions(user_id, created_at desc);
create table public.passages (
  submission_id uuid not null references public.submissions(id) on delete cascade,
  position smallint not null check (position between 1 and 10),
  body text not null check (length(body) <= 20000 and cardinality(regexp_split_to_array(trim(body), '\s+')) between 150 and 250),
  primary key (submission_id, position)
);
alter table public.submissions enable row level security;
alter table public.passages enable row level security;
revoke all on public.submissions, public.passages from public, anon, authenticated;
grant select on public.submissions, public.passages to authenticated;
create policy own_submissions on public.submissions for select to authenticated using (user_id = (select auth.uid()));
create policy own_passages on public.passages for select to authenticated using (
  exists (select 1 from public.submissions s where s.id = submission_id and s.user_id = (select auth.uid()))
);
create function public.save_analysis(owner_id uuid, analysis_text text, bodies text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved_id uuid;
begin
  if cardinality(bodies) is distinct from 10 then raise exception 'Expected ten passages'; end if;
  insert into public.submissions (user_id, analysis) values (owner_id, analysis_text) returning id into saved_id;
  insert into public.passages (submission_id, position, body)
    select saved_id, n, passage from unnest(bodies) with ordinality as p(passage, n);
  return saved_id;
end;
$$;
revoke all on function public.save_analysis(uuid, text, text[]) from public, anon, authenticated;
grant execute on function public.save_analysis(uuid, text, text[]) to service_role;
commit;
