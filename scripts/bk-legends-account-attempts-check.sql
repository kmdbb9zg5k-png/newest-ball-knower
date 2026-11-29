begin;
insert into auth.users values
  ('10000000-0000-0000-0000-000000000001', false),
  ('10000000-0000-0000-0000-000000000002', false),
  ('10000000-0000-0000-0000-000000000003', true);
create temp table issued (name text primary key, ticket jsonb);
grant select,insert on issued to authenticated,service_role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","is_anonymous":false}';
insert into issued values ('a',public.bk_legends_begin_campaign_attempt());
do $$begin
  assert public.bk_legends_begin_campaign_attempt() = (select ticket from issued where name='a');
  assert (select ticket->>'challengeNumber' = '1' and (ticket->>'expiresAt')::timestamptz > now() from issued where name='a');
  assert not has_table_privilege(current_user,'bk_legends_private.campaign_attempts','SELECT,INSERT,UPDATE,DELETE');
  assert not has_function_privilege(current_user,'public.bk_legends_record_verified_clear(uuid,integer,uuid)','EXECUTE');
end $$;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002","is_anonymous":false}';
insert into issued values ('b',public.bk_legends_begin_campaign_attempt());
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","is_anonymous":true}';
do $$begin
  perform public.bk_legends_begin_campaign_attempt();
  raise exception 'guest obtained attempt';
exception when insufficient_privilege then null; end $$;
set local role anon;
do $$begin
  assert not has_function_privilege(current_user,'public.bk_legends_begin_campaign_attempt()','EXECUTE');
end $$;
reset role;

-- Expire the first member's ticket without sleeping. A second begin replaces it.
update bk_legends_private.campaign_attempts set expires_at = now() where account_id='10000000-0000-0000-0000-000000000001';
set local role service_role;
do $$declare
  member constant uuid := '10000000-0000-0000-0000-000000000001';
  token uuid;
begin
  for token in select (ticket->>'attemptId')::uuid from issued union all select gen_random_uuid() loop
    begin
      perform public.bk_legends_record_verified_clear(member,1,token);
      raise exception 'expired, foreign or unknown attempt accepted';
    exception when invalid_parameter_value then null; end;
  end loop;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","is_anonymous":false}';
insert into issued values ('replacement',public.bk_legends_begin_campaign_attempt());
reset role;
do $$begin
  assert (select count(distinct ticket->>'attemptId') = 3 from issued);
  assert (select count(*) = 2 from bk_legends_private.campaign_attempts);
end $$;

-- One account clears the full campaign. Each issue is a transaction retry-safe
-- account operation; a rolled-back settlement must leave the ticket spendable.
do $$declare
  member constant uuid := '10000000-0000-0000-0000-000000000001';
  ticket jsonb;
  token uuid;
begin
  for i in 1..80 loop
    set local role authenticated;
    ticket := public.bk_legends_begin_campaign_attempt();
    assert (ticket->>'challengeNumber')::integer = i;
    token := (ticket->>'attemptId')::uuid;
    set local role service_role;
    begin
      assert public.bk_legends_record_verified_clear(member,i,token);
      raise exception 'undo fixture clear' using errcode = 'P9901';
    exception when sqlstate 'P9901' then null; end;
    assert public.bk_legends_record_verified_clear(member,i,token);
    assert not public.bk_legends_record_verified_clear(member,i,token);
  end loop;
  reset role;
  assert (select count(*)=1 from bk_legends_private.campaign_attempts);
  set local role authenticated;
  assert public.bk_legends_begin_campaign_attempt() is null;
  assert public.bk_legends_account_progress()->>'firstClearCoinsEarned' = '80000';
  reset role;
end $$;
rollback;
