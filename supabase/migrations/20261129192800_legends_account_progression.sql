-- The local Legends campaign remains playable independently. Only a trusted
-- result verifier may settle an account clear; no client score or amount is accepted.
create schema bk_legends_private;
revoke all on schema bk_legends_private from public, anon, authenticated, service_role;
grant usage on schema bk_legends_private to authenticated, service_role;

create table bk_legends_private.campaign_first_clears (
  account_id uuid not null references auth.users(id) on delete cascade,
  challenge_number smallint not null check (challenge_number between 1 and 80),
  attempt_id uuid not null unique,
  awarded_coins integer not null default 1000 check (awarded_coins = 1000),
  settled_at timestamptz not null default now(),
  primary key (account_id, challenge_number)
);
alter table bk_legends_private.campaign_first_clears enable row level security;
revoke all on bk_legends_private.campaign_first_clears from public, anon, authenticated, service_role;

-- Read only the caller's verified progress. Lifetime awards are not a spendable wallet.
create function bk_legends_private.my_campaign()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
begin
  if account is null or (auth.jwt()->>'is_anonymous') is distinct from 'false'
     or not exists (select 1 from auth.users u where u.id = account and u.is_anonymous is false) then
    raise exception 'A permanent account is required' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object('version', 1, 'campaignClears', count(*),
                              'firstClearCoinsEarned', coalesce(sum(c.awarded_coins), 0))
      from bk_legends_private.campaign_first_clears c where c.account_id = account
  );
end;
$$;

-- Use a server-issued attempt ID from a verified result. The account lock
-- serializes progression checks, including two simultaneous first-ever clears.
create function bk_legends_private.record_first_clear(
  p_account uuid, p_challenge integer, p_attempt uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  prior bk_legends_private.campaign_first_clears%rowtype;
  completed integer;
begin
  if p_attempt is null or p_challenge is null or p_challenge not between 1 and 80 then
    raise exception 'Invalid Legends first clear' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_account and u.is_anonymous is false) then
    raise exception 'A permanent account is required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_account::text, 47711));
  select * into prior from bk_legends_private.campaign_first_clears where attempt_id = p_attempt;
  if found then
    if prior.account_id <> p_account or prior.challenge_number <> p_challenge then
      raise exception 'Attempt already bound to another clear' using errcode = '23505';
    end if;
    return false;
  end if;
  select count(*) into completed from bk_legends_private.campaign_first_clears where account_id = p_account;
  if p_challenge <= completed then return false; end if;
  if p_challenge <> completed + 1 then
    raise exception 'Previous campaign challenge required' using errcode = '22023';
  end if;
  insert into bk_legends_private.campaign_first_clears (account_id, challenge_number, attempt_id)
  values (p_account, p_challenge, p_attempt);
  return true;
end;
$$;

create function public.bk_legends_account_progress()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select bk_legends_private.my_campaign();
$$;
create function public.bk_legends_record_verified_clear(p_account uuid, p_challenge integer, p_attempt uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select bk_legends_private.record_first_clear(p_account, p_challenge, p_attempt);
$$;

revoke all on function bk_legends_private.my_campaign(), public.bk_legends_account_progress(),
  bk_legends_private.record_first_clear(uuid, integer, uuid), public.bk_legends_record_verified_clear(uuid, integer, uuid)
  from public, anon, authenticated, service_role;
grant execute on function bk_legends_private.my_campaign(), public.bk_legends_account_progress() to authenticated;
grant execute on function bk_legends_private.record_first_clear(uuid, integer, uuid),
  public.bk_legends_record_verified_clear(uuid, integer, uuid) to service_role;
