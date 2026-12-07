begin;

create table public.guest_trials (
  browser_id uuid primary key,
  claim_id uuid not null,
  network_hash text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);
create index guest_trials_network_started on public.guest_trials (network_hash, started_at);
alter table public.guest_trials enable row level security;
revoke all on public.guest_trials from public, anon, authenticated;
grant select, delete, update on public.guest_trials to service_role;

create function public.claim_guest_trial(browser uuid, claim uuid, network text)
returns text language plpgsql security definer set search_path = '' as $$
declare existing public.guest_trials%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(browser::text, 0));
  select * into existing from public.guest_trials where browser_id = browser;
  if existing.completed_at is not null then return 'used'; end if;
  if existing.started_at > now() - interval '5 minutes' then return 'pending'; end if;
  if network is not null then
    perform pg_advisory_xact_lock(hashtextextended(network, 1));
    if (select count(*) from public.guest_trials
        where network_hash = network and started_at > now() - interval '1 day') >= 5 then
      return 'limited';
    end if;
  end if;
  insert into public.guest_trials (browser_id, claim_id, network_hash)
    values (browser, claim, network)
    on conflict (browser_id) do update set claim_id = claim, network_hash = network,
      started_at = now(), completed_at = null;
  return 'claimed';
end;
$$;
revoke all on function public.claim_guest_trial(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_guest_trial(uuid, uuid, text) to service_role;

commit;
