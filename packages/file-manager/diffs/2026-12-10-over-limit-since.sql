-- Notes since when an account is over its storage limit (Terms, "Cancellation
-- and refunds": still over 90 days after moving to a smaller plan, cloud
-- folders may be deleted, with mail 30 and 7 days before). This only records
-- the date; nothing reads it yet and nothing is deleted.
-- Apply once, in one transaction. No app code reads the new column, so the
-- order of deploy and diff does not matter.
-- Rewrites no rows by itself. The first run at the end marks the accounts
-- that are over their limit at that moment: none on 2026-12-10.
-- After it: `bun --filter @pile-commander/file-manager test:rls:remote`,
-- then Advisors.
begin;

alter table public.billing_accounts add column over_limit_since timestamptz;

-- schema.sql: new
create or replace function private.mark_over_limit()
returns void
language sql
security definer
set search_path = public, extensions
as $$
    update public.billing_accounts b
       set over_limit_since = case when o.over then now() end
      from (select a.owner_id, u.used_bytes > a.quota_bytes as over
              from public.billing_accounts a
             cross join lateral private.owner_usage(a.owner_id) u) o
     where o.owner_id = b.owner_id
       and (b.over_limit_since is null) = o.over;
$$;

revoke execute on function private.mark_over_limit() from public, anon, authenticated;

select cron.schedule(
    'over-limit-mark',
    '50 3 * * *',
    $$select private.mark_over_limit()$$
);

select private.mark_over_limit();

commit;
