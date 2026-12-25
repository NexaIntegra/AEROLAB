create schema aerolab_private;
revoke all on schema aerolab_private from public,anon,authenticated;
create table aerolab_private.roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text unique not null check(role='admin')
);
create table aerolab_private.settings (
 singleton boolean primary key default true check(singleton),
 provider text not null default 'off' check(provider in ('off','meshy')),
 secret_id uuid references vault.secrets(id) on delete set null
);
insert into aerolab_private.settings default values;
alter table aerolab_private.roles enable row level security;
alter table aerolab_private.settings enable row level security;
revoke all on all tables in schema aerolab_private from public,anon,authenticated;

create table public.aero_profiles(
 id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 display_name text not null default 'Pilot' check(length(display_name)<=72),
 created_at timestamptz not null default now()
);
create table public.aero_projects(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references public.aero_profiles(id) on delete cascade,
 name text not null check(length(name)<=160),
 description text not null default '' check(length(description)<=2000),
 config jsonb not null check(jsonb_typeof(config)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(owner_id,id)
);
create index aero_modified on public.aero_projects(owner_id,updated_at desc);
create table public.aero_files(
 owner_id uuid not null default auth.uid(), project_id uuid not null,
 slot int not null check(slot between -1 and 499),
 filename text not null check(length(filename)<=300),
 primary key(owner_id,project_id,slot),
 foreign key(owner_id,project_id) references public.aero_projects(owner_id,id) on delete cascade
);
create table public.aero_settings(
 singleton boolean primary key default true check(singleton),
 announcement text not null default '' check(length(announcement)<=180)
);
insert into public.aero_settings default values;
alter table public.aero_profiles enable row level security;
alter table public.aero_projects enable row level security;
alter table public.aero_files enable row level security;
alter table public.aero_settings enable row level security;
revoke all on public.aero_profiles,public.aero_projects,public.aero_files,public.aero_settings from public,anon,authenticated;
grant select on public.aero_profiles,public.aero_projects,public.aero_files,public.aero_settings to authenticated;
grant insert(id,display_name),update(display_name) on public.aero_profiles to authenticated;
grant insert(id,owner_id,name,description,config),update(id,owner_id,name,description,config),delete on public.aero_projects to authenticated;
grant insert,update,delete on public.aero_files to authenticated;
create policy pilot on public.aero_profiles for all to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy hangar on public.aero_projects for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy files on public.aero_files for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy announcements on public.aero_settings for select to authenticated using(true);
create function aerolab_private.touch() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=clock_timestamp();return new;end $$;
create trigger aero_updated before update on public.aero_projects for each row execute function aerolab_private.touch();

insert into storage.buckets(id,name,public,file_size_limit) values('aerolab-files','aerolab-files',false,50000000);
create policy aero_storage on storage.objects for all to authenticated
 using(bucket_id='aerolab-files' and (storage.foldername(name))[1]=(select auth.uid()::text))
 with check(bucket_id='aerolab-files' and (storage.foldername(name))[1]=(select auth.uid()::text)
 and exists(select 1 from public.aero_projects p where p.owner_id=(select auth.uid()) and p.id::text=(storage.foldername(name))[2]));
create policy aero_guard on storage.objects as restrictive for all to public
 using(bucket_id<>'aerolab-files' or (storage.foldername(name))[1]=(select auth.uid()::text))
 with check(bucket_id<>'aerolab-files' or (storage.foldername(name))[1]=(select auth.uid()::text));

-- The Edge Function derives actor from the validated bearer token.
create function public.aero_control(actor uuid,operation text,payload text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid; selected text; secret_value text;
begin
 if not exists(select from aerolab_private.roles r join auth.users u on u.id=r.user_id
  where r.user_id=actor and r.role='admin' and u.email_confirmed_at is not null and u.deleted_at is null)
 then raise insufficient_privilege using message='Administrator required'; end if;
 select secret_id,provider into sid,selected from aerolab_private.settings where singleton for update;
 case operation
 when 'save' then
  if payload is null or length(payload) not between 8 and 500 or payload !~ '^[!-~]+$' then raise exception 'Invalid input'; end if;
  if sid is null then
   select vault.create_secret(payload) into sid;
   update aerolab_private.settings set secret_id=sid where singleton;
  else perform vault.update_secret(sid,payload);end if;
 when 'remove' then
  delete from vault.secrets where id=sid;
  update aerolab_private.settings set provider='off' where singleton;
  sid:=null;selected:='off';
 when 'provider' then
  update aerolab_private.settings set provider=payload where singleton;selected:=payload;
 when 'announcement' then update public.aero_settings set announcement=payload where singleton;
 when 'credential' then
  if sid is null or selected<>'meshy' then raise exception 'Provider unavailable';end if;
  select decrypted_secret into secret_value from vault.decrypted_secrets where id=sid;
  return jsonb_build_object('credential',secret_value);
 when 'status' then null;
 else raise exception 'Unsupported operation';
 end case;
 return jsonb_build_object('configured',sid is not null,'provider',selected,
  'users',(select count(*) from public.aero_profiles),'projects',(select count(*) from public.aero_projects),
  'announcement',(select announcement from public.aero_settings));
end $$;
revoke all on function public.aero_control(uuid,text,text) from public,authenticated,anon;
grant execute on function public.aero_control(uuid,text,text) to service_role;
