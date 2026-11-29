begin;
insert into auth.users values
  ('10000000-0000-0000-0000-000000000001', false),
  ('10000000-0000-0000-0000-000000000002', false),
  ('10000000-0000-0000-0000-000000000003', true);

set local role service_role;
do $$
declare
  member constant uuid := '10000000-0000-0000-0000-000000000001';
  attempt uuid;
begin
  begin
    perform public.bk_legends_record_verified_clear(member, 2, gen_random_uuid());
    raise exception 'skipped challenge accepted';
  exception when invalid_parameter_value then null; end;
  for i in 1..80 loop
    attempt := gen_random_uuid();
    assert public.bk_legends_record_verified_clear(member, i, attempt);
    assert not public.bk_legends_record_verified_clear(member, i, attempt);
    assert not public.bk_legends_record_verified_clear(member, i, gen_random_uuid());
  end loop;
  begin
    perform public.bk_legends_record_verified_clear('10000000-0000-0000-0000-000000000002',1,attempt);
    raise exception 'cross-account attempt reuse accepted';
  exception when unique_violation then null; end;
  begin
    perform public.bk_legends_record_verified_clear(member,81,gen_random_uuid());
    raise exception 'challenge 81 accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.bk_legends_record_verified_clear('10000000-0000-0000-0000-000000000003',1,gen_random_uuid());
    raise exception 'anonymous account rewarded';
  exception when insufficient_privilege then null; end;
  assert not has_table_privilege(current_user,'bk_legends_private.campaign_first_clears','INSERT');
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","is_anonymous":false}';
do $$begin
  assert public.bk_legends_account_progress() = '{"version":1,"campaignClears":80,"firstClearCoinsEarned":80000}'::jsonb;
  assert not has_function_privilege(current_user,'public.bk_legends_record_verified_clear(uuid,integer,uuid)','EXECUTE');
  assert not has_function_privilege(current_user,'bk_legends_private.record_first_clear(uuid,integer,uuid)','EXECUTE');
  assert not has_table_privilege(current_user,'bk_legends_private.campaign_first_clears','SELECT,INSERT,UPDATE,DELETE,TRUNCATE');
end $$;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002","is_anonymous":false}';
do $$begin
  assert public.bk_legends_account_progress() = '{"version":1,"campaignClears":0,"firstClearCoinsEarned":0}'::jsonb;
end $$;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","is_anonymous":true}';
do $$begin
  perform public.bk_legends_account_progress();
  raise exception 'anonymous session admitted';
exception when insufficient_privilege then null; end $$;
reset role;
set local role anon;
do $$begin
  assert not has_function_privilege(current_user,'public.bk_legends_account_progress()','EXECUTE');
  assert not has_schema_privilege(current_user,'bk_legends_private','USAGE');
end $$;
rollback;
