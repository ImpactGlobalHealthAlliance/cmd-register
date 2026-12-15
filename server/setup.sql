-- CBIO Cardiometabolic Disease Register (CMD Register): server setup for Supabase (PostgreSQL).
-- Paste the whole file into the Supabase SQL Editor and run it. It is safe to run again:
-- it only creates what is missing and replaces the functions.
--
-- Design (the same as the CBIO+ Home Visit Register): the app never reads or writes tables
-- directly. Every table has Row Level Security switched on with no policies, so the public
-- key cannot touch them. The app calls the functions below, which check the worker's
-- session and limit each role to its own records:
--   Leader Neighbor (ln)          her own households
--   Leader Neighbor Trainer (lnt) her Care Group
--   Promoter (prom)               the Care Groups of her Trainers
--   Clinic (clinic), Administrator (admin)   everything

-- Guard: stop at once if this is the CBIO+ MCH Register's database (project cbio-home-visit-register) and not the CMD Register's (project cmd-register).
do $guard$
declare n bigint := 0;
begin
  if to_regclass('public.cbio_workers') is not null then
    execute 'select count(*) from public.cbio_workers' into n;
    if n > 0 then
      raise exception 'WRONG PROJECT: this database holds the CBIO+ MCH Register (cbio_workers has % rows). This script is for the CMD Register. Nothing was changed. Open the Supabase project "cmd-register" and run it there.', n;
    end if;
  end if;
end $guard$;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.cmd_workers (
  id           text primary key,
  role         text not null check (role in ('admin','clinic','prom','lnt','ln','enum','sup','tr')),
  name         text not null,
  lnt_id       text,            -- for a Leader Neighbor: her Trainer
  prom_id      text,            -- for a Trainer: her Promoter
  cg           int,             -- Care Group number (Trainers and Leader Neighbors)
  code         text not null unique,   -- sign-in name
  pin_hash     text not null,
  fails        int  not null default 0,
  locked_until timestamptz,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
alter table public.cmd_workers add column if not exists last_sync timestamptz;   -- build 0.38: when this worker's tablet last sent its records
alter table public.cmd_workers add column if not exists sync_wait int;            -- and how many changes were still waiting on it then

create table if not exists public.cmd_sessions (
  token      uuid primary key default gen_random_uuid(),
  worker_id  text not null references public.cmd_workers(id),
  expires_at timestamptz not null default now() + interval '90 days'
);

create sequence if not exists public.cmd_seq;

create table if not exists public.cmd_records (
  id         text not null,
  ty         text not null,           -- hh household, p person, v visit, ref referral, ev event, gm group meeting, q QIVC
  ln         text,                    -- worker who owns the record: the household's Leader Neighbor (for a QIVC, the worker observed)
  lnt        text,                    -- that Care Group's Trainer
  prom       text,                    -- that Trainer's Promoter
  body       jsonb not null,
  u          bigint not null default 0,   -- time of the last edit on the tablet (ms)
  seq        bigint not null default nextval('public.cmd_seq'),
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (ty, id)
);
create index if not exists cmd_records_seq  on public.cmd_records(seq);
create index if not exists cmd_records_ln   on public.cmd_records(ln);
create index if not exists cmd_records_lnt  on public.cmd_records(lnt);
create index if not exists cmd_records_prom on public.cmd_records(prom);

create table if not exists public.cmd_settings (
  key        text primary key,
  body       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.cmd_workers  enable row level security;
alter table public.cmd_sessions enable row level security;
alter table public.cmd_records  enable row level security;
alter table public.cmd_settings enable row level security;
revoke all on public.cmd_workers, public.cmd_sessions, public.cmd_records, public.cmd_settings from anon, authenticated;

-- Internal: who is signed in with this token.
create or replace function public.cmd_me(p_token text)
returns public.cmd_workers language plpgsql security definer set search_path = public, extensions as $$
declare w public.cmd_workers;
begin
  select wk.* into w from public.cmd_sessions s join public.cmd_workers wk on wk.id = s.worker_id
   where s.token::text = p_token and s.expires_at > now() and wk.active;
  if not found then raise exception 'not_signed_in'; end if;
  return w;
end $$;

create or replace function public.cmd_worker_json(w public.cmd_workers, with_code boolean)
returns jsonb language sql immutable as $$
  select jsonb_build_object('id', w.id, 'role', w.role, 'name', w.name, 'lnt', w.lnt_id, 'prom', w.prom_id, 'cg', w.cg, 'active', w.active,
                            'sync', w.last_sync, 'wait', w.sync_wait)
         || case when with_code then jsonb_build_object('code', w.code) else '{}'::jsonb end
$$;

-- A tablet reports that it has sent its records (build 0.38).
create or replace function public.cmd_synced(p_token text, p_waiting int)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  update public.cmd_workers set last_sync = now(), sync_wait = greatest(coalesce(p_waiting, 0), 0) where id = me.id;
  return jsonb_build_object('ok', true);
end $$;

-- Sign in. Five wrong PINs lock the account for 15 minutes.
create or replace function public.cmd_login(p_code text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare w public.cmd_workers; t uuid;
begin
  select * into w from public.cmd_workers where code = lower(trim(p_code)) and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'wrong_code_or_pin'); end if;
  if w.locked_until is not null and w.locked_until > now() then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  if w.pin_hash <> crypt(p_pin, w.pin_hash) then
    update public.cmd_workers
       set fails = case when locked_until is not null then 1 else fails + 1 end,
           locked_until = case when locked_until is null and fails + 1 >= 5 then now() + interval '15 minutes' else null end
     where id = w.id;
    return jsonb_build_object('ok', false, 'error', 'wrong_code_or_pin');
  end if;
  update public.cmd_workers set fails = 0, locked_until = null where id = w.id;
  delete from public.cmd_sessions where expires_at < now();
  insert into public.cmd_sessions(worker_id) values (w.id) returning token into t;
  return jsonb_build_object('ok', true, 'token', t::text, 'worker', public.cmd_worker_json(w, false));
end $$;

-- First use only: creates the administrator. Refuses once an administrator exists.
create or replace function public.cmd_bootstrap(p_name text, p_code text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if exists (select 1 from public.cmd_workers where role = 'admin') then return jsonb_build_object('ok', false, 'error', 'already_set_up'); end if;
  if coalesce(length(p_pin), 0) < 6 or coalesce(length(trim(p_code)), 0) < 3 or coalesce(trim(p_name), '') = '' then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  insert into public.cmd_workers(id, role, name, code, pin_hash)
  values ('w_adm_' || substr(md5(random()::text || clock_timestamp()::text), 1, 8), 'admin', trim(p_name), lower(trim(p_code)), crypt(p_pin, gen_salt('bf')));
  return public.cmd_login(p_code, p_pin);
end $$;

create or replace function public.cmd_logout(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from public.cmd_sessions where token::text = p_token;
  return jsonb_build_object('ok', true);
end $$;

-- Workers the caller needs to see. Everyone sees every worker's name and role (removed workers
-- included, marked inactive), because the app shows who owns each household and who visited,
-- referred and observed; only the administrator sees sign-in names.
create or replace function public.cmd_workers_list(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return coalesce((select jsonb_agg(public.cmd_worker_json(w, me.role = 'admin') order by w.cg nulls first, w.role, w.name)
    from public.cmd_workers w), '[]'::jsonb);
end $$;

-- Administrator: add or change a worker. p_pin sets a new PIN; leave it empty to keep the old one.
create or replace function public.cmd_save_worker(p_token text, p_worker jsonb, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; w public.cmd_workers; v_id text; v_role text; v_lnt text; v_prom text; v_cg int;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  v_id := nullif(p_worker->>'id', ''); v_role := p_worker->>'role';
  if v_id is not null then
    select * into w from public.cmd_workers where id = v_id;
    if not found then return jsonb_build_object('ok', false, 'error', 'no_such_worker'); end if;
    -- a Leader Neighbor moved to another Trainer's Care Group (build 0.31): her households and records follow her
    if w.role = 'ln' and coalesce(p_worker->>'lnt', '') <> '' and (p_worker->>'lnt') is distinct from w.lnt_id then
      select cg, prom_id into v_cg, v_prom from public.cmd_workers where id = p_worker->>'lnt' and role = 'lnt' and active;
      if not found then return jsonb_build_object('ok', false, 'error', 'no_such_trainer'); end if;
      v_lnt := p_worker->>'lnt';
      update public.cmd_workers set lnt_id = v_lnt, cg = v_cg where id = v_id;
      update public.cmd_records set lnt = v_lnt, prom = v_prom, seq = nextval('public.cmd_seq'), updated_at = now() where ln = v_id;
    end if;
    update public.cmd_workers set
      name = coalesce(nullif(trim(p_worker->>'name'), ''), name),
      active = coalesce((p_worker->>'active')::boolean, active),
      pin_hash = case when coalesce(p_pin, '') <> '' then crypt(p_pin, gen_salt('bf')) else pin_hash end,
      fails = case when coalesce(p_pin, '') <> '' then 0 else fails end,
      locked_until = case when coalesce(p_pin, '') <> '' then null else locked_until end
    where id = v_id returning * into w;
    if coalesce(p_pin, '') <> '' or not w.active then delete from public.cmd_sessions where worker_id = v_id; end if;
    return jsonb_build_object('ok', true, 'worker', public.cmd_worker_json(w, true));
  end if;
  if v_role not in ('clinic', 'prom', 'lnt', 'ln', 'enum', 'sup', 'tr') or coalesce(trim(p_worker->>'name'), '') = '' or coalesce(length(p_pin), 0) < 6
     or coalesce(length(trim(p_worker->>'code')), 0) < 3 then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  if v_role = 'lnt' then   -- a Trainer: belongs to a Promoter and leads a new Care Group
    v_prom := p_worker->>'prom';
    if not exists (select 1 from public.cmd_workers where id = v_prom and role = 'prom' and active) then return jsonb_build_object('ok', false, 'error', 'no_such_promoter'); end if;
    select coalesce(max(cg), 0) + 1 into v_cg from public.cmd_workers where role = 'lnt';
  elsif v_role = 'ln' then   -- a Leader Neighbor: belongs to a Trainer's Care Group
    v_lnt := p_worker->>'lnt';
    select cg into v_cg from public.cmd_workers where id = v_lnt and role = 'lnt' and active;
    if not found then return jsonb_build_object('ok', false, 'error', 'no_such_trainer'); end if;
  end if;
  begin
    insert into public.cmd_workers(id, role, name, lnt_id, prom_id, cg, code, pin_hash)
    values ('w_' || substr(md5(random()::text || clock_timestamp()::text), 1, 10), v_role, trim(p_worker->>'name'), v_lnt, v_prom, v_cg,
            lower(trim(p_worker->>'code')), crypt(p_pin, gen_salt('bf'))) returning * into w;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'code_taken');
  end;
  return jsonb_build_object('ok', true, 'worker', public.cmd_worker_json(w, true));
end $$;

-- Internal: a person record edited on two devices keeps every reading from both
-- (blood pressure, blood sugar and habits); other fields come from the newer copy.
create or replace function public.cmd_merge_person(old_ jsonb, new_ jsonb, new_is_newer boolean)
returns jsonb language plpgsql immutable as $$
declare base jsonb; k text;
begin
  base := case when new_is_newer then new_ else old_ end;
  foreach k in array array['bp', 'glu', 'hab'] loop
    if jsonb_typeof(old_->k) = 'array' or jsonb_typeof(new_->k) = 'array' then
      base := base || jsonb_build_object(k, (select coalesce(jsonb_agg(e order by e->>'d', e::text), '[]'::jsonb)
        from (select distinct e from jsonb_array_elements(coalesce(old_->k, '[]'::jsonb) || coalesce(new_->k, '[]'::jsonb)) e) x));
    end if;
  end loop;
  return base;
end $$;

-- Internal: a referral record edited on two devices keeps every follow-up entry from both.
-- "Seen at the facility" can be set only by the clinic or the administrator, and a referral can be closed
-- (declined, or seen elsewhere) only by a Trainer, a Promoter or the administrator. Once set, neither is removed.
create or replace function public.cmd_merge_ref(old_ jsonb, new_ jsonb, new_is_newer boolean, role_ text)
returns jsonb language plpgsql immutable as $$
declare base jsonb; v_seen text; v_closed jsonb;
begin
  base := case when new_is_newer then new_ else old_ end;
  if jsonb_typeof(old_->'fu') = 'array' or jsonb_typeof(new_->'fu') = 'array' then
    base := base || jsonb_build_object('fu', (select coalesce(jsonb_agg(e order by e->>'d', coalesce((e->>'t')::numeric, 0), e::text), '[]'::jsonb)
      from (select distinct e from jsonb_array_elements(
        (case when jsonb_typeof(old_->'fu') = 'array' then old_->'fu' else '[]'::jsonb end) ||
        (case when jsonb_typeof(new_->'fu') = 'array' then new_->'fu' else '[]'::jsonb end)) e) x));
  end if;
  v_seen := coalesce(nullif(old_->>'seen', ''), case when role_ in ('clinic', 'admin') then nullif(new_->>'seen', '') end);
  v_closed := case when jsonb_typeof(old_->'closed') = 'object' then old_->'closed'
                   when role_ in ('lnt', 'prom', 'admin') and jsonb_typeof(new_->'closed') = 'object' then new_->'closed' end;
  base := base - 'seen' - 'closed';
  if v_seen is not null then base := base || jsonb_build_object('seen', v_seen); end if;
  if v_closed is not null then base := base || jsonb_build_object('closed', v_closed); end if;
  return base;
end $$;

-- Send records from a tablet. A record is accepted only inside the caller's own scope,
-- and (except for person and referral records, which are merged) only if it is newer than the server's copy.
create or replace function public.cmd_push(p_token text, p_records jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; o public.cmd_workers; r jsonb; v_ty text; v_lnt text; v_prom text; v_u bigint; ok boolean;
        old_ public.cmd_records; n int := 0; k int := 0;
begin
  me := public.cmd_me(p_token);
  for r in select * from jsonb_array_elements(p_records) loop
    v_ty := r->>'ty'; v_u := coalesce((r->>'u')::bigint, 0);
    if coalesce(r->'body'->>'hidden', '') = 'true' then k := k + 1; continue; end if;   -- a placeholder for a record the sender may not see
    if coalesce(r->>'id', '') = '' or v_ty not in ('hh','p','v','ref','ev','gm','q','hv','k','ks','lm') or jsonb_typeof(r->'body') <> 'object' then k := k + 1; continue; end if;
    select * into o from public.cmd_workers where id = r->>'ln';
    if v_ty = 'lm' then
      -- a landmark added by a worker (build 0.43). It belongs to the worker who added it (ln = that worker). She sends her own;
      -- a Trainer or a Promoter may also change those of the workers under her (to remove one), and the administrator any.
      if not found or o.role not in ('admin', 'sup', 'enum', 'prom', 'lnt', 'ln') then k := k + 1; continue; end if;
      v_lnt := case when o.role = 'ln' then o.lnt_id when o.role = 'lnt' then o.id end;
      v_prom := case when o.role = 'prom' then o.id else (select prom_id from public.cmd_workers where id = v_lnt) end;
      ok := me.role = 'admin' or (o.id = me.id and me.role in ('sup', 'enum', 'prom', 'lnt', 'ln'))
            or (me.role = 'lnt' and o.role = 'ln' and v_lnt = me.id) or (me.role = 'prom' and o.role in ('ln', 'lnt') and v_prom = me.id);
      if ok is not true then k := k + 1; continue; end if;
      select * into old_ from public.cmd_records where ty = 'lm' and id = r->>'id';
      if found then
        if old_.ln is distinct from o.id or v_u <= old_.u then k := k + 1; continue; end if;   -- a landmark never changes owner
        update public.cmd_records set body = r->'body', u = v_u, seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now() where ty = 'lm' and id = r->>'id';
      else
        insert into public.cmd_records(id, ty, ln, lnt, prom, body, u, updated_by) values (r->>'id', 'lm', o.id, v_lnt, v_prom, r->'body', v_u, me.id);
      end if;
      n := n + 1; continue;
    end if;
    if not found or o.role not in ('ln', 'lnt', 'enum') then k := k + 1; continue; end if;
    -- a census household belongs to the Enumerator who entered it, and to no Care Group, until the administrator gives it to a Leader Neighbor
    v_lnt := case when o.role = 'ln' then o.lnt_id when o.role = 'lnt' then o.id end;
    select prom_id into v_prom from public.cmd_workers where id = v_lnt;
    -- what each role may write
    ok := case me.role
      when 'admin'  then true
      when 'clinic' then v_ty in ('p', 'ref', 'ev', 'hv')   -- never KPC records
      when 'prom'   then (v_prom = me.id and v_ty in ('p', 'v', 'ref', 'ev', 'q', 'hv')) or (o.role = 'enum' and v_ty in ('p', 'v', 'ref'))   -- a Promoter re-checks people recorded at the census
      when 'lnt'    then v_lnt = me.id and (v_ty <> 'q' or (o.role = 'ln' and o.id <> me.id))
      when 'ln'     then o.id = me.id and v_ty <> 'q'
      -- an Enumerator also keeps her KPC interviews (k) and sampled households (ks), and may send a referral made at a KPC interview
      when 'enum'   then (o.id = me.id and v_ty in ('hh', 'p', 'ref', 'k', 'ks')) or (v_ty = 'ref' and coalesce(r->'body'->>'src', '') = 'kpc')
      else false end;
    if ok and v_ty = 'q' and o.id = me.id then ok := false; end if;   -- nobody scores herself
    if ok is not true then k := k + 1; continue; end if;   -- "is not true" also rejects a comparison with an empty Trainer or Promoter
    select * into old_ from public.cmd_records where ty = v_ty and id = r->>'id';
    if found then
      -- the existing copy must also be inside the caller's scope (a record cannot be moved out of someone else's area)
      if (me.role in ('admin', 'clinic') or (me.role = 'prom' and (old_.prom = me.id or exists (select 1 from public.cmd_workers w where w.id = old_.ln and w.role = 'enum'))) or (me.role = 'lnt' and old_.lnt = me.id) or (me.role in ('ln', 'enum') and old_.ln = me.id)) is not true then k := k + 1; continue; end if;
      if v_ty = 'p' then
        update public.cmd_records set body = public.cmd_merge_person(old_.body, r->'body', v_u >= old_.u), u = greatest(old_.u, v_u),
               ln = o.id, lnt = v_lnt, prom = v_prom, seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now()
         where ty = v_ty and id = r->>'id';
      elsif v_ty = 'ref' then
        update public.cmd_records set body = public.cmd_merge_ref(old_.body, r->'body', v_u >= old_.u, me.role), u = greatest(old_.u, v_u),
               ln = o.id, lnt = v_lnt, prom = v_prom, seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now()
         where ty = v_ty and id = r->>'id';
      elsif v_ty = 'hv' then   -- confidential ART support record: the two copies are joined, the newer on top, so that neither side's fields are lost
        update public.cmd_records set body = case when v_u >= old_.u then old_.body || (r->'body') else (r->'body') || old_.body end, u = greatest(old_.u, v_u),
               ln = o.id, lnt = v_lnt, prom = v_prom, seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now()
         where ty = v_ty and id = r->>'id';
      elsif v_u > old_.u then
        update public.cmd_records set body = r->'body', u = v_u, ln = o.id, lnt = v_lnt, prom = v_prom,
               seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now()
         where ty = v_ty and id = r->>'id';
      else k := k + 1; continue;
      end if;
    else
      insert into public.cmd_records(id, ty, ln, lnt, prom, body, u, updated_by)
      values (r->>'id', v_ty, o.id, v_lnt, v_prom, case when v_ty = 'ref' then public.cmd_merge_ref('{}'::jsonb, r->'body', true, me.role) else r->'body' end, v_u, me.id);
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'saved', n, 'skipped', k);
end $$;

-- Fetch records changed since the caller's last sync, inside her scope, 1,000 at a time.
create or replace function public.cmd_pull(p_token text, p_since bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; out_ jsonb;
begin
  me := public.cmd_me(p_token);
  select jsonb_build_object('ok', true, 'seq', coalesce(max(q.seq), p_since), 'count', count(*),
           'records', coalesce(jsonb_agg(jsonb_build_object('ty', q.ty, 'u', q.u, 'body',
             -- a Leader Neighbor receives an ART support record only when the person has agreed that she may know; otherwise an empty placeholder
             case when q.ty = 'hv' and me.role = 'ln' and coalesce(q.body->>'lnOk', '') <> 'true'
                  then jsonb_build_object('id', q.body->>'id', 'p', q.body->>'p', 'hidden', true)
                  -- a Survey supervisor receives a household already given to a Leader Neighbor as its place on the map and its census status only
                  when q.ty = 'hh' and me.role = 'sup' and not exists (select 1 from public.cmd_workers w where w.id = q.ln and w.role = 'enum')
                  then jsonb_strip_nulls(jsonb_build_object('id', q.body->>'id', 'ln', q.body->'ln', 'no', q.body->'no', 'head', q.body->'head', 'ng', q.body->'ng', 'pend', q.body->'pend', 'slim', true,
                         'cen', jsonb_build_object('st', q.body->'cen'->'st', 'd', q.body->'cen'->'d', 'by', q.body->'cen'->'by', 'gps', q.body->'cen'->'gps', 'lm', q.body->'cen'->'lm')))
                  else q.body end) order by q.seq), '[]'::jsonb))
    into out_
    from (select * from public.cmd_records t
           where t.seq > p_since
             and (me.role = 'admin' or (me.role = 'clinic' and t.ty not in ('k', 'ks')) or (me.role = 'prom' and (t.prom = me.id or (t.ty in ('hh', 'p', 'v', 'ref', 'k', 'ks') and exists (select 1 from public.cmd_workers w where w.id = t.ln and w.role = 'enum')))) or (me.role = 'lnt' and t.lnt = me.id) or (me.role in ('ln', 'enum') and t.ln = me.id)
                  -- a Survey supervisor reads the KPC records, the census households and their adults not yet given to a Leader Neighbor,
                  -- and every other household in the reduced form above (place and census status), so that her map stays complete
                  -- landmarks (build 0.43): a worker's own; the Survey supervisor reads all; and they go down: the Administrator's and the
                  -- Survey supervisor's reach every worker, a Promoter's reach her Trainers and their Leader Neighbors, a Trainer's reach her Leader Neighbors
                  or (t.ty = 'lm' and me.role <> 'tr' and (t.ln = me.id or me.role = 'sup'
                       or exists (select 1 from public.cmd_workers a where a.id = t.ln and a.role in ('admin', 'sup'))
                       or (me.role = 'ln' and (t.ln = me.lnt_id or t.ln = (select w.prom_id from public.cmd_workers w where w.id = me.lnt_id)))
                       or (me.role = 'lnt' and t.ln = me.prom_id)))
                  or (me.role = 'sup' and (t.ty in ('k', 'ks', 'hh') or (t.ty = 'p' and exists (select 1 from public.cmd_workers w where w.id = t.ln and w.role = 'enum')))))
           order by t.seq limit 1000) q;
  return out_;
end $$;

create or replace function public.cmd_settings_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return (select body from public.cmd_settings where key = 'cfg');
end $$;

create or replace function public.cmd_settings_set(p_token text, p_body jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  insert into public.cmd_settings(key, body) values ('cfg', p_body)
  on conflict (key) do update set body = excluded.body, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- Keep-alive: a small read that a scheduled job calls every few days, so that a Free Plan
-- project is not paused for inactivity. Returns no data.
-- The ping both reads a table and writes one row, since Supabase flagged the project as inactive
-- while the job only read every 3 days (Dec 2026). The job now runs daily.
create table if not exists public.cmd_keepalive (id int primary key default 1 check (id = 1), pinged_at timestamptz not null default now());
alter table public.cmd_keepalive enable row level security;
create or replace function public.cmd_ping()
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  perform count(*) from public.cmd_workers;
  insert into public.cmd_keepalive (id, pinged_at) values (1, now())
    on conflict (id) do update set pinged_at = excluded.pinged_at;
  return jsonb_build_object('ok', true, 'at', now());
end $$;

-- Only these functions can be called with the public key.
revoke execute on function public.cmd_me(text) from public, anon, authenticated;
revoke execute on function public.cmd_worker_json(public.cmd_workers, boolean) from public, anon, authenticated;
revoke execute on function public.cmd_merge_person(jsonb, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.cmd_merge_ref(jsonb, jsonb, boolean, text) from public, anon, authenticated;
revoke execute on function public.cmd_login(text, text), public.cmd_bootstrap(text, text, text), public.cmd_logout(text),
  public.cmd_workers_list(text), public.cmd_save_worker(text, jsonb, text), public.cmd_push(text, jsonb),
  public.cmd_pull(text, bigint), public.cmd_settings_get(text), public.cmd_settings_set(text, jsonb), public.cmd_ping() from public;
revoke execute on function public.cmd_synced(text, int) from public;
grant execute on function public.cmd_synced(text, int) to anon, authenticated;
grant usage on schema public to anon, authenticated;
grant execute on function public.cmd_login(text, text), public.cmd_bootstrap(text, text, text), public.cmd_logout(text),
  public.cmd_workers_list(text), public.cmd_save_worker(text, jsonb, text), public.cmd_push(text, jsonb),
  public.cmd_pull(text, bigint), public.cmd_settings_get(text), public.cmd_settings_set(text, jsonb), public.cmd_ping() to anon, authenticated;

-- The census map chosen by the administrator in place of the built-in one (build 0.27).
-- The trimmed map is kept as text in pieces; the settings row 'map' says which version is in use, and who chose it and when.
create table if not exists public.cmd_map (
  v     text not null,
  part  int  not null,
  body  text not null,
  primary key (v, part)
);
create table if not exists public.cmd_map_log (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  by_id   text,
  by_name text,
  action  text not null,          -- 'set' or 'default'
  meta    jsonb
);
alter table public.cmd_map     enable row level security;
alter table public.cmd_map_log enable row level security;
revoke all on public.cmd_map, public.cmd_map_log from anon, authenticated;

-- Save one piece of a new map. Administrator only. When the last piece arrives, the new map comes into use.
create or replace function public.cmd_map_put(p_token text, p_v text, p_part int, p_total int, p_body text, p_meta jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; v_meta jsonb;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  if coalesce(p_v, '') = '' or p_v = 'default' or p_part < 0 or p_total < 1 or p_total > 200 or p_part >= p_total or coalesce(length(p_body), 0) = 0 or length(p_body) > 1000000
    then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  insert into public.cmd_map(v, part, body) values (p_v, p_part, p_body)
    on conflict (v, part) do update set body = excluded.body;
  if p_part = p_total - 1 then
    if (select count(*) from public.cmd_map where v = p_v) <> p_total then return jsonb_build_object('ok', false, 'error', 'pieces_missing'); end if;
    v_meta := coalesce(p_meta, '{}'::jsonb) || jsonb_build_object('v', p_v, 'parts', p_total, 'by', me.name, 'byId', me.id, 'at', now());
    insert into public.cmd_settings(key, body) values ('map', v_meta)
      on conflict (key) do update set body = excluded.body, updated_at = now();
    delete from public.cmd_map where v <> p_v;
    insert into public.cmd_map_log(by_id, by_name, action, meta) values (me.id, me.name, 'set', v_meta);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Go back to the built-in map. Administrator only.
create or replace function public.cmd_map_reset(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; v_meta jsonb;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  v_meta := jsonb_build_object('v', 'default', 'by', me.name, 'byId', me.id, 'at', now());
  insert into public.cmd_settings(key, body) values ('map', v_meta)
    on conflict (key) do update set body = excluded.body, updated_at = now();
  delete from public.cmd_map;
  insert into public.cmd_map_log(by_id, by_name, action, meta) values (me.id, me.name, 'default', v_meta);
  return jsonb_build_object('ok', true);
end $$;

-- Which map is in use: any signed-in worker.
create or replace function public.cmd_map_info(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return coalesce((select body from public.cmd_settings where key = 'map'), jsonb_build_object('v', 'default'));
end $$;

-- One piece of the map in use: any signed-in worker.
create or replace function public.cmd_map_get(p_token text, p_v text, p_part int)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return (select body from public.cmd_map where v = p_v and part = p_part);
end $$;

revoke execute on function public.cmd_map_put(text, text, int, int, text, jsonb), public.cmd_map_reset(text), public.cmd_map_info(text), public.cmd_map_get(text, text, int) from public;
grant execute on function public.cmd_map_put(text, text, int, int, text, jsonb), public.cmd_map_reset(text), public.cmd_map_info(text), public.cmd_map_get(text, text, int) to anon, authenticated;

-- Neighbor Groups and Care Group areas (build 0.31): the plan fixed by the administrator, and a log of who changed it and when.
-- The plan is kept whole in the settings row 'plan'. It holds outlines, group numbers, Leader Neighbor names and Trainers; no health information.
create table if not exists public.cmd_plan_log (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  by_id   text,
  by_name text,
  v       text,
  note    text
);
alter table public.cmd_plan_log enable row level security;
revoke all on public.cmd_plan_log from anon, authenticated;

-- Store the plan. Administrator only.
create or replace function public.cmd_plan_set(p_token text, p_body jsonb, p_note text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  if jsonb_typeof(p_body) is distinct from 'object' or jsonb_typeof(p_body->'g') is distinct from 'array' or coalesce(p_body->>'v', '') = '' or length(p_body::text) > 2000000
    then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  insert into public.cmd_settings(key, body) values ('plan', p_body)
    on conflict (key) do update set body = excluded.body, updated_at = now();
  insert into public.cmd_plan_log(by_id, by_name, v, note) values (me.id, me.name, p_body->>'v', left(coalesce(p_note, ''), 500));
  return jsonb_build_object('ok', true);
end $$;

-- Which plan is in use: any signed-in worker. A tablet fetches the plan itself only when this version differs from its own.
create or replace function public.cmd_plan_info(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return coalesce((select jsonb_build_object('v', body->'v', 'at', updated_at) from public.cmd_settings where key = 'plan'), jsonb_build_object('v', null));
end $$;

-- The plan: any signed-in worker.
create or replace function public.cmd_plan_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return (select body from public.cmd_settings where key = 'plan');
end $$;

revoke execute on function public.cmd_plan_set(text, jsonb, text), public.cmd_plan_info(text), public.cmd_plan_get(text) from public;
grant execute on function public.cmd_plan_set(text, jsonb, text), public.cmd_plan_info(text), public.cmd_plan_get(text) to anon, authenticated;

-- The boundary of the project area: points along its edge, joined in order, in one or more areas, and the households
-- that the supervisor has judged to lie outside the project. It holds no health information. Kept whole in the settings row 'bound'.
-- Only the Administrator and the Survey supervisor may change it. p_base is the version the tablet last saw: if another person
-- has saved a different version since, nothing is stored and the current boundary is sent back.
create or replace function public.cmd_bound_set(p_token text, p_body jsonb, p_base text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; cur jsonb;
begin
  me := public.cmd_me(p_token);
  if me.role not in ('admin', 'sup') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if jsonb_typeof(p_body) is distinct from 'object' or jsonb_typeof(p_body->'areas') is distinct from 'array' or coalesce(p_body->>'v', '') = '' or length(p_body::text) > 400000
    then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  select body into cur from public.cmd_settings where key = 'bound' for update;
  if cur is not null and coalesce(cur->>'v', '') <> coalesce(p_base, '') then return jsonb_build_object('ok', false, 'error', 'changed', 'body', cur); end if;
  insert into public.cmd_settings(key, body) values ('bound', p_body || jsonb_build_object('by', me.name))
    on conflict (key) do update set body = excluded.body, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- The boundary: any signed-in worker.
create or replace function public.cmd_bound_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return (select body from public.cmd_settings where key = 'bound');
end $$;

revoke execute on function public.cmd_bound_set(text, jsonb, text), public.cmd_bound_get(text) from public;
grant execute on function public.cmd_bound_set(text, jsonb, text), public.cmd_bound_get(text) to anon, authenticated;

-- The translations of the counselling pages. Kept in the settings row 'tr':
--    {"v": version, "langs": {"ha": {"on": true, "rev": false, "revby": name, "revat": date, "d": {"English line": ["text", "who", "date"]}}}}
--    A tablet sends only the lines that changed, and the server puts them into the row, so two Translators working on
--    different languages, or on different lines, do not overwrite each other. An empty line removes the entry, which
--    brings back the draft built into the Register. It holds no information about any person or household.
create or replace function public.cmd_tr_set(p_token text, p_lang text, p_lines jsonb, p_flags jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; cur jsonb; lg jsonb; d jsonb; k text; val jsonb; today text := to_char(now(), 'YYYY-MM-DD');
begin
  me := public.cmd_me(p_token);
  if me.role not in ('admin', 'tr') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  p_lines := coalesce(p_lines, '{}'::jsonb); p_flags := coalesce(p_flags, '{}'::jsonb);
  if coalesce(p_lang, '') !~ '^[a-z]{2,3}$' or p_lang = 'en' or jsonb_typeof(p_lines) <> 'object' or jsonb_typeof(p_flags) <> 'object' or length(p_lines::text) > 300000
    then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  select body into cur from public.cmd_settings where key = 'tr' for update;
  cur := coalesce(cur, '{"langs":{}}'::jsonb);
  if jsonb_typeof(cur->'langs') is distinct from 'object' then cur := cur || '{"langs":{}}'::jsonb; end if;
  lg := coalesce(cur->'langs'->p_lang, '{}'::jsonb);
  d := case when jsonb_typeof(lg->'d') = 'object' then lg->'d' else '{}'::jsonb end;
  for k, val in select * from jsonb_each(p_lines) loop
    if length(k) > 2000 then continue; end if;
    if jsonb_typeof(val) <> 'string' or btrim(val #>> '{}') = '' then d := d - k;
    else d := d || jsonb_build_object(k, jsonb_build_array(left(btrim(val #>> '{}'), 2000), me.name, today)); end if;
  end loop;
  lg := lg || jsonb_build_object('d', d);
  if jsonb_typeof(p_flags->'on') = 'boolean' then lg := lg || jsonb_build_object('on', p_flags->'on'); end if;
  if jsonb_typeof(p_flags->'rev') = 'boolean' then lg := lg || jsonb_build_object('rev', p_flags->'rev', 'revby', me.name, 'revat', today); end if;
  cur := jsonb_set(cur, array['langs', p_lang], lg, true) || jsonb_build_object('v', (extract(epoch from clock_timestamp()) * 1000)::bigint::text, 'by', me.name);
  if length(cur::text) > 1500000 then return jsonb_build_object('ok', false, 'error', 'too_large'); end if;
  insert into public.cmd_settings(key, body) values ('tr', cur) on conflict (key) do update set body = excluded.body, updated_at = now();
  return jsonb_build_object('ok', true, 'body', cur);
end $$;

-- The translations: any signed-in worker.
create or replace function public.cmd_tr_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return (select body from public.cmd_settings where key = 'tr');
end $$;

revoke execute on function public.cmd_tr_set(text, text, jsonb, jsonb), public.cmd_tr_get(text) from public;
grant execute on function public.cmd_tr_set(text, text, jsonb, jsonb), public.cmd_tr_get(text) to anon, authenticated;


notify pgrst, 'reload schema';
