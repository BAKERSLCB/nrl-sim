-- Disposable PostgreSQL fixture only. Keep out of Supabase migrations.
-- Requires the account relations from #1971 or the reduced test fixture.
begin;
create role career_writer nologin nobypassrls;
create schema career_private;
revoke all on schema career_private from public, anon, authenticated;
grant usage on schema career_private to career_writer;

-- Mirror #1971's server-side session checks, including the source Auth
-- session. Merge this predicate with the account RPC before any deployment.
-- This narrow lookup is the only function needing access to account tables.
create function career_private.viewer(browser_hash text) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.owner_id from coach_private.sessions s
    join auth.users u on u.id = s.owner_id
    join auth.sessions a on a.id = s.source_id and a.user_id = s.owner_id
    join coach_private.web_grants g on g.owner_id = s.owner_id and g.revoked_at is null
    where s.digest = browser_hash and s.expires_at > now()
      and (a.not_after is null or a.not_after > now())
      and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until < now())
      and not exists (select from coach_private.deletion_requests d where d.owner_id = u.id)
$$;
revoke all on function career_private.viewer from public, anon, authenticated;
grant execute on function career_private.viewer to career_writer;

-- An opaque, stable storage partition. Never return auth.users.id to the game.
create table career_private.partitions (
  owner_id uuid primary key references auth.users on delete cascade,
  scope text unique not null default replace(gen_random_uuid()::text, '-', '')
);
create table career_private.slots (
  owner_id uuid references auth.users on delete cascade,
  slot integer check (slot between 1 and 3),
  payload text not null check (octet_length(payload) between 1 and 2097152),
  meta jsonb not null check (
    jsonb_typeof(meta) = 'object' and octet_length(meta::text) <= 4096
    and meta ? 'checksum' and coalesce(meta->>'checksum', '') ~ '^[0-9a-f]{14}$'
  ),
  previous_payload text,
  previous_meta jsonb,
  primary key (owner_id, slot)
);
revoke all on career_private.partitions, career_private.slots from public, anon, authenticated;
grant select, insert on career_private.partitions to career_writer;
grant select, insert, update on career_private.slots to career_writer;
alter table career_private.partitions enable row level security;
alter table career_private.slots enable row level security;
create policy own_partition on career_private.partitions to career_writer
  using (owner_id::text = current_setting('career.owner', true));
create policy own_career on career_private.slots to career_writer
  using (owner_id::text = current_setting('career.owner', true));

-- Only the same-origin server supplies browser_hash from the HttpOnly cookie.
-- The definer is neither a table owner nor a role with BYPASSRLS.
grant create on schema public to career_writer;
create function public.web_careers(browser_hash text, p_op text, p_scope text default null, p_slot integer default null,
  p_expected text default null, p_payload text default null, p_meta jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account uuid := career_private.viewer(browser_hash);
  result jsonb;
begin
  if account is null then raise insufficient_privilege; end if;
  perform set_config('career.owner', account::text, true);
  if p_op = 'scope' then
    insert into career_private.partitions(owner_id) values (account) on conflict do nothing;
    return (select to_jsonb(scope) from career_private.partitions where owner_id = account);
  end if;
  if not exists (select from career_private.partitions where owner_id = account and scope = p_scope) then
    raise insufficient_privilege;
  end if;
  if p_op = 'list' then
    select coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'meta', meta)), '[]'::jsonb)
      into result from career_private.slots where owner_id = account;
    return result;
  end if;
  if p_slot is null or p_slot not between 1 and 3 then raise invalid_parameter_value; end if;
  if p_op in ('read', 'backup') then
    select case when p_op = 'read' then jsonb_build_object('payload', payload, 'meta', meta)
      when previous_payload is not null then jsonb_build_object('payload', previous_payload, 'meta', previous_meta)
      end into result from career_private.slots where owner_id = account and slot = p_slot;
    return result;
  end if;
  if p_op is distinct from 'write' then raise invalid_parameter_value; end if;
  if p_expected is null then
    insert into career_private.slots (owner_id, slot, payload, meta)
      values (account, p_slot, p_payload, p_meta) on conflict do nothing;
  else
    update career_private.slots set previous_payload = payload, previous_meta = meta,
      payload = p_payload, meta = p_meta
      where owner_id = account and slot = p_slot and meta->>'checksum' = p_expected
        and p_meta->>'checksum' <> p_expected;
  end if;
  return to_jsonb(found);
end $$;
alter function public.web_careers owner to career_writer;
revoke create on schema public from career_writer;
revoke all on function public.web_careers from public, anon, authenticated;
grant execute on function public.web_careers to service_role;
notify pgrst, 'reload schema';
commit;
