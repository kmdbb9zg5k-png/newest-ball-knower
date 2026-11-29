-- Keep one outstanding first-clear attempt per account, including on retries.
create table bk_legends_private.campaign_attempts (
  account_id uuid primary key references auth.users(id) on delete cascade,
  challenge_number smallint not null check (challenge_number between 1 and 80),
  attempt_id uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null
);
alter table bk_legends_private.campaign_attempts enable row level security;
revoke all on bk_legends_private.campaign_attempts from public, anon, authenticated, service_role;

create function bk_legends_private.begin_campaign_attempt()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  next_number integer;
  ticket bk_legends_private.campaign_attempts%rowtype;
begin
  if account is null then
    raise exception 'A permanent account is required' using errcode = '42501';
  end if;
  -- Share the settlement lock. Read progress only after acquiring it so a
  -- concurrent first clear can never issue another attempt for a cleared game.
  perform pg_advisory_xact_lock(hashtextextended(account::text, 47711));
  next_number := (bk_legends_private.my_campaign()->>'campaignClears')::integer + 1;
  if next_number > 80 then return null; end if;
  select * into ticket from bk_legends_private.campaign_attempts where account_id = account;
  if not found or ticket.challenge_number <> next_number or ticket.expires_at <= clock_timestamp() then
    insert into bk_legends_private.campaign_attempts (account_id, challenge_number, expires_at)
      values (account, next_number, clock_timestamp() + interval '2 hours')
      on conflict (account_id) do update set challenge_number = excluded.challenge_number,
        attempt_id = excluded.attempt_id, expires_at = excluded.expires_at
      returning * into ticket;
  end if;
  return jsonb_build_object('attemptId', ticket.attempt_id, 'challengeNumber', ticket.challenge_number,
                            'expiresAt', ticket.expires_at);
end;
$$;

create function public.bk_legends_begin_campaign_attempt()
returns jsonb language sql security invoker set search_path = '' as $$
  select bk_legends_private.begin_campaign_attempt();
$$;

-- The existing service-only recorder checks replay and progression first.
-- A new verified receipt must consume its issued attempt in the same transaction.
create function bk_legends_private.consume_campaign_attempt()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  delete from bk_legends_private.campaign_attempts
    where account_id = new.account_id and challenge_number = new.challenge_number
      and attempt_id = new.attempt_id and expires_at > clock_timestamp();
  if not found then
    raise exception 'A current issued attempt is required' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function bk_legends_private.consume_campaign_attempt(),
  bk_legends_private.begin_campaign_attempt(), public.bk_legends_begin_campaign_attempt()
  from public, anon, authenticated, service_role;
grant execute on function bk_legends_private.begin_campaign_attempt(), public.bk_legends_begin_campaign_attempt()
  to authenticated;
create trigger require_issued_campaign_attempt before insert on bk_legends_private.campaign_first_clears
  for each row execute function bk_legends_private.consume_campaign_attempt();
