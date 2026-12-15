-- AI credits, steps 1, 3 and 7: the database (pile-commander-product «Разработка/ИИ
-- — кредиты»). How an account pays for "Pile Commander AI" (ai_access, set
-- by hand), a wallet with the plan's monthly allowance and bought packs, the
-- journal, the requests a proxy has open, the funnel to buying credits, the functions the backend calls as
-- the service role, and the month's allowance for paid plans: at once when
-- apply_billing_state makes a plan paid, and for everyone on the 1st.
-- Clients only read their own wallet and journal.
-- Apply once, in one transaction. Nothing in the app reads any of it yet, and
-- apply_billing_state keeps its signature: the order of deploy and diff does
-- not matter.
-- Rewrites no rows: the two new columns of billing_accounts are added with a
-- constant default (retail) and null. Paid accounts get this month's credits
-- on their next billing event or on the 1st — run
-- `select private.ai_grant_months();` after the diff to give them now.
-- After it: `bun --filter @pile-commander/file-manager test:rls:remote`,
-- then Advisors.
begin;

alter table public.billing_accounts
    add column ai_access text not null default 'retail'
        check (ai_access in ('retail', 'cost', 'free')),
    add column ai_month_cap_credits bigint
        check (ai_month_cap_credits is null or ai_month_cap_credits > 0);

-- schema.sql: new
-- ----------------------------------------------------------------------------
-- AI credits. 1 credit = $0.001 at the retail price. ai_wallets holds two
-- balances: the plan's monthly allowance (replaced, not added, at each
-- period, and worth nothing after plan_credits_until) and bought packs
-- (never expire). A request takes from the plan first. ai_ledger is the
-- journal the settings page shows and the proxy's trail: every grant,
-- refund and spend, with the model, tokens and the provider cost. Clients
-- read their own rows; every write goes through the ai_* functions (service
-- role only). private.ai_requests holds what an open request has taken until
-- it settles (private.ai_release_stale gives back what a lost one held)
-- ----------------------------------------------------------------------------
create table public.ai_wallets (
    owner_id uuid primary key references auth.users (id) on delete cascade,
    plan_credits bigint not null default 0 check (plan_credits >= 0),
    plan_credits_until timestamptz,
    pack_credits bigint not null default 0 check (pack_credits >= 0),
    updated_at timestamptz not null default now()
);

create table public.ai_ledger (
    id bigint generated always as identity primary key,
    owner_id uuid not null references auth.users (id) on delete cascade,
    kind text not null check (kind in (
        'plan_grant', 'pack_grant', 'pack_refund', 'spend', 'free_use', 'adjust'
    )),
    -- what moved in each balance (a spend is negative; free_use moves none)
    plan_delta bigint not null default 0,
    pack_delta bigint not null default 0,
    -- what the request was worth in credits: a spend's charge, and the
    -- measure a free account's monthly cap counts
    credits bigint not null default 0 check (credits >= 0),
    -- idempotency for grants and refunds: the MoR's order id, or the
    -- subscription and its period
    ref text check (ref is null or char_length(ref) <= 200),
    request_id uuid,
    model text check (model is null or char_length(model) <= 200),
    tokens_in int check (tokens_in is null or tokens_in >= 0),
    tokens_out int check (tokens_out is null or tokens_out >= 0),
    -- what the provider charged, in millionths of a dollar
    cost_micros bigint check (cost_micros is null or cost_micros >= 0),
    created_at timestamptz not null default now()
);

create index ai_ledger_owner_created_idx on public.ai_ledger (owner_id, created_at desc);
create unique index ai_ledger_kind_ref_idx on public.ai_ledger (kind, ref) where ref is not null;

create table private.ai_requests (
    request_id uuid primary key,
    owner_id uuid not null references auth.users (id) on delete cascade,
    access text not null check (access in ('retail', 'cost', 'free')),
    plan_held bigint not null default 0 check (plan_held >= 0),
    pack_held bigint not null default 0 check (pack_held >= 0),
    status text not null default 'open' check (status in ('open', 'settled', 'released')),
    created_at timestamptz not null default now()
);

create index ai_requests_owner_idx on private.ai_requests (owner_id);

-- ai_funnel_events: the way to buying credits — the Pile Commander AI screen
-- opened, the ✨ menu showing "out of credits", "Top up" pressed. A purchase
-- needs no event: it is the pack_grant in ai_ledger. Insert-only for the
-- owner, like bridge_events
create table public.ai_funnel_events (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users (id) on delete cascade,
    step text not null check (step in ('screen_opened', 'empty_menu_shown', 'top_up_clicked')),
    created_at timestamptz not null default now()
);

create index ai_funnel_events_owner_created_idx on public.ai_funnel_events (owner_id, created_at desc);
create index ai_requests_open_idx on private.ai_requests (created_at) where status = 'open';

alter table public.ai_wallets enable row level security;
alter table public.ai_ledger enable row level security;
alter table private.ai_requests enable row level security;
alter table public.ai_funnel_events enable row level security;

create policy ai_wallets_select on public.ai_wallets
    for select using (owner_id = (select auth.uid()));

create policy ai_ledger_select on public.ai_ledger
    for select using (owner_id = (select auth.uid()));

create policy ai_funnel_events_select on public.ai_funnel_events
    for select using (owner_id = (select auth.uid()));

create policy ai_funnel_events_insert on public.ai_funnel_events
    for insert with check (owner_id = (select auth.uid()));

revoke all on public.ai_wallets from public, anon, authenticated;
grant select on public.ai_wallets to authenticated;
grant select on public.ai_wallets to service_role;
revoke all on public.ai_ledger from public, anon, authenticated;
grant select on public.ai_ledger to authenticated;
grant select on public.ai_ledger to service_role;
revoke all on private.ai_requests from public, anon, authenticated;
revoke all on public.ai_funnel_events from public, anon, authenticated;
grant select on public.ai_funnel_events to authenticated;
grant insert (owner_id, step) on public.ai_funnel_events to authenticated;

create trigger ai_funnel_events_cap
    before insert on public.ai_funnel_events
    for each row execute function private.owner_rows_cap('5000', '200');

-- rpc.sql: new
-- ============================================================================
-- AI credits (pile-commander-product «Разработка/ИИ — кредиты»). The backend
-- proxy (/ai/v1) and the billing adapter call these as the service role;
-- clients only read ai_wallets / ai_ledger. 1 credit = $0.001 retail.
-- A request reserves its most expensive outcome first (ai_reserve), then
-- settles what it really cost (ai_settle) and gets the rest back; a request
-- the proxy lost is released by private.ai_release_stale. A `free` account
-- (billing_accounts.ai_access) takes nothing and is held to a monthly cap
-- ============================================================================

-- the plan's monthly allowance, in credits
create or replace function private.ai_plan_credits(p_plan text)
returns bigint
language sql
immutable
set search_path = public, extensions
as $$
    select case p_plan
        when 'pro' then 4500
        when 'studio' then 7000
        when 'max' then 11500
        when 'ultra' then 18000
        else 0
    end::bigint;
$$;

-- credits a `free` account may use per UTC month when its row names no cap
create or replace function private.ai_default_free_cap()
returns bigint
language sql
immutable
as $$ select 100000::bigint $$;

create or replace function private.ai_reserve(p_owner uuid, p_request uuid, p_credits bigint)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_access text;
    v_cap bigint;
    v_used bigint;
    w public.ai_wallets%rowtype;
    v_plan bigint;
    v_take_plan bigint;
    v_take_pack bigint;
begin
    if p_request is null or p_credits is null or p_credits <= 0 then
        raise exception 'ai_reserve: a request id and a positive amount are required';
    end if;
    select b.ai_access, b.ai_month_cap_credits into v_access, v_cap
      from public.billing_accounts b where b.owner_id = p_owner;
    if not found then
        return json_build_object('ok', false, 'reason', 'no_account');
    end if;
    if exists (select 1 from private.ai_requests r where r.request_id = p_request) then
        return json_build_object('ok', false, 'reason', 'duplicate');
    end if;

    if v_access = 'free' then
        v_cap := coalesce(v_cap, private.ai_default_free_cap());
        select coalesce(sum(l.credits), 0) into v_used
          from public.ai_ledger l
         where l.owner_id = p_owner and l.kind = 'free_use'
           and l.created_at >= date_trunc('month', now(), 'UTC');
        if v_used + p_credits > v_cap then
            return json_build_object('ok', false, 'reason', 'free_cap', 'used', v_used, 'cap', v_cap);
        end if;
        insert into private.ai_requests (request_id, owner_id, access) values (p_request, p_owner, 'free');
        return json_build_object('ok', true, 'access', 'free', 'used', v_used, 'cap', v_cap);
    end if;

    insert into public.ai_wallets (owner_id) values (p_owner) on conflict (owner_id) do nothing;
    select * into w from public.ai_wallets where owner_id = p_owner for update;
    v_plan := case when w.plan_credits_until > now() then w.plan_credits else 0 end;
    if v_plan + w.pack_credits < p_credits then
        return json_build_object('ok', false, 'reason', 'insufficient', 'available', v_plan + w.pack_credits);
    end if;
    v_take_plan := least(v_plan, p_credits);
    v_take_pack := p_credits - v_take_plan;
    update public.ai_wallets
       set plan_credits = plan_credits - v_take_plan,
           pack_credits = pack_credits - v_take_pack,
           updated_at = now()
     where owner_id = p_owner;
    insert into private.ai_requests (request_id, owner_id, access, plan_held, pack_held)
    values (p_request, p_owner, v_access, v_take_plan, v_take_pack);
    return json_build_object('ok', true, 'access', v_access,
        'available', v_plan + w.pack_credits - p_credits);
end
$$;

-- gives back what a request held beyond its charge: to the plan only while
-- the plan's allowance it came from still runs
create or replace function private.ai_give_back(p_owner uuid, p_plan bigint, p_pack bigint)
returns void
language sql
security definer
set search_path = public, extensions
as $$
    update public.ai_wallets
       set plan_credits = plan_credits
               + case when plan_credits_until > now() then greatest(p_plan, 0) else 0 end,
           pack_credits = pack_credits + greatest(p_pack, 0),
           updated_at = now()
     where owner_id = p_owner;
$$;

create or replace function private.ai_settle(
    p_request uuid,
    p_credits bigint,
    p_model text,
    p_tokens_in int,
    p_tokens_out int,
    p_cost_micros bigint
)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    r private.ai_requests%rowtype;
    v_charge bigint;
    v_charge_plan bigint;
    v_charge_pack bigint;
begin
    select * into r from private.ai_requests where request_id = p_request for update;
    if not found then
        return json_build_object('ok', false, 'reason', 'unknown');
    end if;
    if r.status <> 'open' then
        return json_build_object('ok', true, 'status', r.status);
    end if;
    v_charge := greatest(coalesce(p_credits, 0), 0);

    if r.access = 'free' then
        if v_charge > 0 then
            insert into public.ai_ledger (owner_id, kind, credits, request_id, model, tokens_in, tokens_out, cost_micros)
            values (r.owner_id, 'free_use', v_charge, r.request_id, p_model, p_tokens_in, p_tokens_out, p_cost_micros);
        end if;
        update private.ai_requests set status = 'settled' where request_id = p_request;
        return json_build_object('ok', true, 'status', 'settled', 'charged', 0);
    end if;

    -- never more than was held: an overrun is the product's
    v_charge := least(v_charge, r.plan_held + r.pack_held);
    v_charge_plan := least(v_charge, r.plan_held);
    v_charge_pack := v_charge - v_charge_plan;
    perform private.ai_give_back(r.owner_id, r.plan_held - v_charge_plan, r.pack_held - v_charge_pack);
    if v_charge > 0 then
        insert into public.ai_ledger (owner_id, kind, plan_delta, pack_delta, credits, request_id,
                                      model, tokens_in, tokens_out, cost_micros)
        values (r.owner_id, 'spend', -v_charge_plan, -v_charge_pack, v_charge, r.request_id,
                p_model, p_tokens_in, p_tokens_out, p_cost_micros);
    end if;
    update private.ai_requests set status = 'settled' where request_id = p_request;
    return json_build_object('ok', true, 'status', 'settled', 'charged', v_charge);
end
$$;

-- a request the proxy never settled (a crash, a lost connection) gives back
-- everything it held after half an hour
create or replace function private.ai_release_stale()
returns int
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    r record;
    v_n int := 0;
begin
    for r in
        select * from private.ai_requests
         where status = 'open' and created_at < now() - interval '30 minutes'
         for update skip locked
    loop
        perform private.ai_give_back(r.owner_id, r.plan_held, r.pack_held);
        update private.ai_requests set status = 'released' where request_id = r.request_id;
        v_n := v_n + 1;
    end loop;
    delete from private.ai_requests where status <> 'open' and created_at < now() - interval '7 days';
    return v_n;
end
$$;

-- a bought pack: idempotent by the MoR's order (p_ref)
create or replace function private.ai_grant_pack(p_owner uuid, p_credits bigint, p_ref text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_id bigint;
begin
    if p_credits is null or p_credits <= 0 or p_ref is null then
        raise exception 'ai_grant_pack: a positive amount and a reference are required';
    end if;
    if not exists (select 1 from auth.users u where u.id = p_owner) then
        return 'no_account';
    end if;
    insert into public.ai_ledger (owner_id, kind, pack_delta, credits, ref)
    values (p_owner, 'pack_grant', p_credits, p_credits, p_ref)
    on conflict (kind, ref) where ref is not null do nothing
    returning id into v_id;
    if v_id is null then
        return 'duplicate';
    end if;
    insert into public.ai_wallets (owner_id) values (p_owner) on conflict (owner_id) do nothing;
    update public.ai_wallets
       set pack_credits = pack_credits + p_credits, updated_at = now()
     where owner_id = p_owner;
    return 'granted';
end
$$;

-- a refunded pack takes back what is left of it, never below zero
create or replace function private.ai_refund_pack(p_owner uuid, p_credits bigint, p_ref text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_left bigint;
    v_take bigint;
begin
    if p_credits is null or p_credits <= 0 or p_ref is null then
        raise exception 'ai_refund_pack: a positive amount and a reference are required';
    end if;
    if exists (select 1 from public.ai_ledger l where l.kind = 'pack_refund' and l.ref = p_ref) then
        return 'duplicate';
    end if;
    select pack_credits into v_left from public.ai_wallets where owner_id = p_owner for update;
    if not found then
        return 'no_wallet';
    end if;
    v_take := least(p_credits, v_left);
    update public.ai_wallets
       set pack_credits = pack_credits - v_take, updated_at = now()
     where owner_id = p_owner;
    insert into public.ai_ledger (owner_id, kind, pack_delta, credits, ref)
    values (p_owner, 'pack_refund', -v_take, v_take, p_ref);
    return 'refunded';
end
$$;

-- the plan's allowance for a period: replaces what is left of the last one
-- (it does not add up). Idempotent by p_ref (the subscription and its period)
create or replace function private.ai_grant_plan(p_owner uuid, p_plan text, p_until timestamptz, p_ref text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_credits bigint := private.ai_plan_credits(p_plan);
    v_left bigint;
begin
    if p_ref is null or p_until is null then
        raise exception 'ai_grant_plan: a period end and a reference are required';
    end if;
    if not exists (select 1 from auth.users u where u.id = p_owner) then
        return 'no_account';
    end if;
    if exists (select 1 from public.ai_ledger l where l.kind = 'plan_grant' and l.ref = p_ref) then
        return 'duplicate';
    end if;
    insert into public.ai_wallets (owner_id) values (p_owner) on conflict (owner_id) do nothing;
    select case when plan_credits_until > now() then plan_credits else 0 end into v_left
      from public.ai_wallets where owner_id = p_owner for update;
    update public.ai_wallets
       set plan_credits = v_credits, plan_credits_until = p_until, updated_at = now()
     where owner_id = p_owner;
    insert into public.ai_ledger (owner_id, kind, plan_delta, credits, ref)
    values (p_owner, 'plan_grant', v_credits - v_left, v_credits, p_ref);
    return 'granted';
end
$$;

-- this calendar month's allowance (UTC) for a paid plan that Polar keeps
-- (active, past_due): the month runs out on the 1st, also for a yearly plan.
-- The reference names the account, the month and the plan, so a repeat does
-- nothing and an upgrade mid-month brings the bigger allowance at once.
-- Called by apply_billing_state and, for everyone, on the 1st (cron)
create or replace function private.ai_grant_month(p_owner uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_plan text;
    v_status text;
    v_month timestamptz := date_trunc('month', now(), 'UTC');
begin
    select b.plan, b.plan_status into v_plan, v_status
      from public.billing_accounts b where b.owner_id = p_owner;
    if not found or v_plan = 'free' or v_status not in ('active', 'past_due') then
        return 'skipped';
    end if;
    return private.ai_grant_plan(p_owner, v_plan, v_month + interval '1 month',
        format('%s:%s:%s', p_owner, to_char(v_month at time zone 'UTC', 'YYYY-MM'), v_plan));
end
$$;

create or replace function private.ai_grant_months()
returns int
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    r record;
    v_n int := 0;
begin
    for r in
        select b.owner_id from public.billing_accounts b
         where b.plan <> 'free' and b.plan_status in ('active', 'past_due')
    loop
        if private.ai_grant_month(r.owner_id) = 'granted' then
            v_n := v_n + 1;
        end if;
    end loop;
    return v_n;
end
$$;

-- how an account pays for AI: set by hand by the owner of the product
create or replace function private.ai_set_access(p_owner uuid, p_access text, p_cap bigint default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
    update public.billing_accounts
       set ai_access = p_access, ai_month_cap_credits = p_cap, updated_at = now()
     where owner_id = p_owner;
    if not found then
        return 'no_account';
    end if;
    return 'set';
end
$$;

create or replace function public.ai_reserve(p_owner uuid, p_request uuid, p_credits bigint)
returns json language sql security invoker set search_path = public, extensions
as $$ select private.ai_reserve(p_owner, p_request, p_credits); $$;

create or replace function public.ai_settle(p_request uuid, p_credits bigint, p_model text,
    p_tokens_in int, p_tokens_out int, p_cost_micros bigint)
returns json language sql security invoker set search_path = public, extensions
as $$ select private.ai_settle(p_request, p_credits, p_model, p_tokens_in, p_tokens_out, p_cost_micros); $$;

create or replace function public.ai_grant_pack(p_owner uuid, p_credits bigint, p_ref text)
returns text language sql security invoker set search_path = public, extensions
as $$ select private.ai_grant_pack(p_owner, p_credits, p_ref); $$;

create or replace function public.ai_refund_pack(p_owner uuid, p_credits bigint, p_ref text)
returns text language sql security invoker set search_path = public, extensions
as $$ select private.ai_refund_pack(p_owner, p_credits, p_ref); $$;

create or replace function public.ai_grant_plan(p_owner uuid, p_plan text, p_until timestamptz, p_ref text)
returns text language sql security invoker set search_path = public, extensions
as $$ select private.ai_grant_plan(p_owner, p_plan, p_until, p_ref); $$;

create or replace function public.ai_set_access(p_owner uuid, p_access text, p_cap bigint default null)
returns text language sql security invoker set search_path = public, extensions
as $$ select private.ai_set_access(p_owner, p_access, p_cap); $$;

-- service role only: creating a function grants EXECUTE to PUBLIC; take it back
revoke execute on function private.ai_plan_credits(text) from public, anon, authenticated;
revoke execute on function private.ai_default_free_cap() from public, anon, authenticated;
revoke execute on function private.ai_give_back(uuid, bigint, bigint) from public, anon, authenticated;
revoke execute on function private.ai_release_stale() from public, anon, authenticated;
revoke execute on function private.ai_reserve(uuid, uuid, bigint) from public, anon, authenticated;
revoke execute on function private.ai_settle(uuid, bigint, text, int, int, bigint) from public, anon, authenticated;
revoke execute on function private.ai_grant_pack(uuid, bigint, text) from public, anon, authenticated;
revoke execute on function private.ai_refund_pack(uuid, bigint, text) from public, anon, authenticated;
revoke execute on function private.ai_grant_plan(uuid, text, timestamptz, text) from public, anon, authenticated;
revoke execute on function private.ai_set_access(uuid, text, bigint) from public, anon, authenticated;
revoke execute on function private.ai_grant_month(uuid) from public, anon, authenticated;
revoke execute on function private.ai_grant_months() from public, anon, authenticated;
revoke execute on function public.ai_reserve(uuid, uuid, bigint) from public, anon, authenticated;
revoke execute on function public.ai_settle(uuid, bigint, text, int, int, bigint) from public, anon, authenticated;
revoke execute on function public.ai_grant_pack(uuid, bigint, text) from public, anon, authenticated;
revoke execute on function public.ai_refund_pack(uuid, bigint, text) from public, anon, authenticated;
revoke execute on function public.ai_grant_plan(uuid, text, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.ai_set_access(uuid, text, bigint) from public, anon, authenticated;
grant execute on function private.ai_plan_credits(text) to service_role;
grant execute on function private.ai_default_free_cap() to service_role;
grant execute on function private.ai_give_back(uuid, bigint, bigint) to service_role;
grant execute on function private.ai_reserve(uuid, uuid, bigint) to service_role;
grant execute on function private.ai_settle(uuid, bigint, text, int, int, bigint) to service_role;
grant execute on function private.ai_grant_pack(uuid, bigint, text) to service_role;
grant execute on function private.ai_refund_pack(uuid, bigint, text) to service_role;
grant execute on function private.ai_grant_plan(uuid, text, timestamptz, text) to service_role;
grant execute on function private.ai_set_access(uuid, text, bigint) to service_role;
grant execute on function public.ai_reserve(uuid, uuid, bigint) to service_role;
grant execute on function public.ai_settle(uuid, bigint, text, int, int, bigint) to service_role;
grant execute on function public.ai_grant_pack(uuid, bigint, text) to service_role;
grant execute on function public.ai_refund_pack(uuid, bigint, text) to service_role;
grant execute on function public.ai_grant_plan(uuid, text, timestamptz, text) to service_role;
grant execute on function public.ai_set_access(uuid, text, bigint) to service_role;

-- rpc.sql: changed (the month's AI credits after the plan is applied)
create or replace function private.apply_billing_state(
    p_owner uuid,
    p_plan text,
    p_status text,
    p_interval text,
    p_period_end timestamptz,
    p_cancel_at_period_end boolean,
    p_subscription_id text,
    p_synced_at timestamptz,
    p_event_id text,
    p_event jsonb,
    p_next_plan text default null,
    p_next_plan_at timestamptz default null
)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_synced timestamptz;
    d record;
begin
    if p_synced_at is null then
        raise exception 'apply_billing_state: p_synced_at is required';
    end if;
    -- a scheduled plan must be one plan_defaults knows (it raises otherwise)
    if p_next_plan is not null then
        perform 1 from private.plan_defaults(p_next_plan);
    end if;
    if p_event_id is not null then
        insert into public.billing_events (event_id, payload)
        values (p_event_id, coalesce(p_event, '{}'::jsonb))
        on conflict (event_id) do nothing;
    end if;

    select b.billing_synced_at into v_synced
      from public.billing_accounts b
     where b.owner_id = p_owner
     for update;
    if not found then
        return 'no_account';
    end if;
    if v_synced is not null and p_synced_at <= v_synced then
        return 'stale';
    end if;

    select * into d from private.plan_defaults(p_plan);

    update public.billing_accounts
       set plan = p_plan,
           plan_status = p_status,
           quota_bytes = d.quota_bytes,
           max_file_bytes = d.max_file_bytes,
           max_hub_listings = d.max_hub_listings,
           max_entries = d.max_entries,
           max_strokes = d.max_strokes,
           max_connections = d.max_connections,
           egress_bytes_month = d.egress_bytes_month,
           max_public_file_bytes = d.max_public_file_bytes,
           download_bytes_month = d.download_bytes_month,
           billing_interval = p_interval,
           period_end = p_period_end,
           cancel_at_period_end = coalesce(p_cancel_at_period_end, false),
           next_plan = case when p_next_plan_at is null then null else p_next_plan end,
           next_plan_at = case when p_next_plan is null then null else p_next_plan_at end,
           external_subscription_id = p_subscription_id,
           grace_until = null,
           billing_synced_at = p_synced_at,
           updated_at = now()
     where owner_id = p_owner;
    -- a plan that became paid, or changed, brings this month's AI credits now
    perform private.ai_grant_month(p_owner);
    return 'applied';
end
$$;

-- schema.sql: new
select cron.schedule(
    'ai-requests-release',
    '*/10 * * * *',
    $$select private.ai_release_stale()$$
);

select cron.schedule(
    'ai-plan-credits',
    '5 0 1 * *',
    $$select private.ai_grant_months()$$
);

commit;
