-- A correction to 2026-12-15-ai-credits.sql: private.ai_default_free_cap
-- had no fixed search_path (Advisors: function_search_path_mutable). It only
-- returns a constant; the rule is still that every function pins it.
-- Apply once. Rewrites no rows; the order of deploy and diff does not matter.
begin;

create or replace function private.ai_default_free_cap()
returns bigint
language sql
immutable
set search_path = public, extensions
as $$ select 100000::bigint $$;

commit;
