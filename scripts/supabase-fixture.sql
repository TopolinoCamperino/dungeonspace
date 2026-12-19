-- Local PostgreSQL only. CI also runs the migration against the real Supabase schemas.
create role anon;
create role authenticated;
create schema auth;
create schema storage;
create schema realtime;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function realtime.topic() returns text language sql as $$select current_setting('realtime.topic',true)$$;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text,name text);
create table realtime.messages(extension text);
alter table storage.objects enable row level security;
alter table realtime.messages enable row level security;
grant usage on schema auth,storage,realtime to authenticated;
grant select on storage.objects,realtime.messages to authenticated;
create function realtime.send(jsonb,text,text,boolean) returns void language plpgsql as $$begin return; end$$;
