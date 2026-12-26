-- Only the same-origin account function calls this RPC. No browser table grants.
begin;
create schema coach_private;
revoke all on schema coach_private from public, anon, authenticated;
create table coach_private.challenges (
  digest text primary key,
  address text not null,
  purpose text not null check (purpose in ('unlock','return','delete')),
  bound_session text,
  attempts int not null default 0,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create table coach_private.sessions (
  digest text primary key,
  owner_id uuid not null references auth.users on delete cascade,
  source_id uuid unique not null references auth.sessions on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);
create index on coach_private.sessions(owner_id);
create table coach_private.web_grants (
  owner_id uuid primary key references auth.users on delete cascade,
  verified_order text unique not null,
  revoked_at timestamptz
);
create table coach_private.deletion_requests (
  owner_id uuid primary key references auth.users on delete cascade,
  requested_at timestamptz not null default now()
);
alter table coach_private.challenges enable row level security;
alter table coach_private.sessions enable row level security;
alter table coach_private.web_grants enable row level security;
alter table coach_private.deletion_requests enable row level security;
revoke all on all tables in schema coach_private from public, anon, authenticated;
-- Deny by default, including direct calls with a genuine Supabase user JWT.
-- The service RPC never creates or moves a grant. source_id comes directly from
-- Auth's OTP verification response. Only hashed browser handles reach Postgres.
create function public.coach_account(
  op text, browser_hash text, challenge_hash text,
  intent text default null, mail text default null, new_hash text default null,
  verified_user uuid default null, verified_session uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid;
  address text;
  ticket coach_private.challenges%rowtype;
begin
  if op = 'logout' then
    delete from coach_private.challenges where digest = challenge_hash or bound_session = browser_hash;
    delete from coach_private.sessions where digest = browser_hash;
    return '{"state":"guest"}';
  end if;
  select s.owner_id, u.email into viewer, address from coach_private.sessions s
    join auth.users u on u.id = s.owner_id
    join auth.sessions a on a.id = s.source_id and a.user_id = s.owner_id
    where s.digest = browser_hash and s.expires_at > now()
    and (a.not_after is null or a.not_after > now())
    and u.email_confirmed_at is not null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until < now())
    and not exists (select from coach_private.deletion_requests d where d.owner_id = u.id);

  if op = 'send' then
    delete from coach_private.challenges where expires_at <= now() or digest = challenge_hash;
    delete from coach_private.sessions where expires_at <= now();
    if intent = 'delete' then
      if viewer is null then return '{"state":"guest"}'; end if;
      mail := address;
    elsif viewer is not null then
      return '{"state":"switch"}';
    end if;
    insert into coach_private.challenges(digest,address,purpose,bound_session)
      values(new_hash,mail,intent,case when viewer is not null then browser_hash end);
    return jsonb_build_object('state','code','address',mail);
  elsif op = 'attempt' or op = 'finish' then
    select * into ticket from coach_private.challenges
      where digest = challenge_hash and expires_at > now() for update;
    if not found or ticket.purpose is distinct from intent or (ticket.purpose = 'delete' and
        (viewer is null or ticket.bound_session is distinct from browser_hash))
        or (ticket.purpose <> 'delete' and viewer is not null) then
      return '{"state":"expired"}';
    end if;
    if op = 'attempt' then
      if ticket.attempts >= 5 then return '{"state":"expired"}'; end if;
      update coach_private.challenges set attempts = attempts + 1 where digest = challenge_hash;
      return jsonb_build_object('state','code','address',ticket.address);
    end if;
    delete from coach_private.challenges where digest = challenge_hash;
    select u.email into address from auth.users u
      join auth.sessions a on a.user_id = u.id and a.id = verified_session
      where u.id = verified_user and lower(u.email) = lower(ticket.address)
      and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until < now())
      for update of u;
    if not found or ticket.attempts = 0 or exists (
      select from coach_private.deletion_requests d where d.owner_id = verified_user
    ) then return '{"state":"expired"}'; end if;
    if ticket.purpose = 'delete' then
      if viewer is distinct from verified_user then return '{"state":"expired"}'; end if;
      insert into coach_private.deletion_requests(owner_id) values(viewer);
      delete from coach_private.sessions where owner_id = viewer;
      delete from coach_private.challenges where lower(coach_private.challenges.address) = lower(ticket.address);
      return '{"state":"requested"}';
    end if;
    viewer := verified_user;
    insert into coach_private.sessions(digest,owner_id,source_id) values(new_hash,viewer,verified_session);
  elsif op <> 'status' then
    raise exception 'Unknown account operation';
  end if;
  if viewer is null then return '{"state":"guest"}'; end if;
  return jsonb_build_object('state','signed','hint',left(address,1) || '•••@' || split_part(address,'@',2),
    'owned',exists (select from coach_private.web_grants where owner_id = viewer and revoked_at is null));
end;
$$;
revoke all on function public.coach_account from public, anon, authenticated;
grant execute on function public.coach_account to service_role;
notify pgrst, 'reload schema';
commit;
