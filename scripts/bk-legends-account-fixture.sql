-- Bootstrap only a disposable database.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key, is_anonymous boolean not null);
create function auth.jwt() returns jsonb language sql stable as
  $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
create function auth.uid() returns uuid language sql stable as
  $$select (auth.jwt()->>'sub')::uuid$$;
