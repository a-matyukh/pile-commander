-- ============================================================================
-- Pile Commander — RLS / RPC regression suite (Supabase)
-- ============================================================================
-- Run the WHOLE file as one script against the project (Supabase SQL editor
-- or the MCP execute_sql tool). It opens a transaction, creates its own
-- fixtures (two users, a workspace, a member), exercises every role
-- (owner / editor / viewer / anon / service_role) through the real policies,
-- grants and RPCs, prints one row per check, and ROLLS BACK — the database is
-- left exactly as it was. Every row must have ok = true.
--
-- The role switch is what PostgREST does per request: `set local role` plus
-- `request.jwt.claims` (auth.uid() reads `sub` from it). Statements that are
-- expected to fail run in their own BEGIN ... EXCEPTION block so the outer
-- transaction survives; the failing sub-block's role/claims changes are
-- rolled back with it, hence the explicit re-`set local role` after each.
-- ============================================================================

begin;

create temp table __results (step text, ok boolean, detail text);
grant all on __results to public;

-- Invites are the backend's (service role, invite_workspace_member). The
-- suite plays the backend for whichever account the claims name, so the
-- invite checks keep their role switches; dropped with the session
create function pg_temp.invite(p_workspace uuid, p_email text, p_role text)
returns json
language sql
security definer
set search_path = public, extensions
as $fn$ select private.add_workspace_member(auth.uid(), p_workspace, p_email, p_role) $fn$;

do $$
declare
    -- fixtures (ids are fixed so the script is deterministic; the rollback
    -- removes them)
    c_owner   constant uuid := '11111111-1111-4111-8111-111111111111';
    c_editor  constant uuid := '22222222-2222-4222-8222-222222222222';
    c_viewer  constant uuid := '33333333-3333-4333-8333-333333333333';
    c_other   constant uuid := '44444444-4444-4444-8444-444444444444';
    c_pending constant uuid := '55555555-5555-4555-8555-555555555555';
    c_expired constant uuid := '66666666-6666-4666-8666-666666666666';
    c_admin   constant uuid := '77777777-7777-4777-8777-777777777777';
    c_young   constant uuid := '88888888-8888-4888-8888-888888888888';
    c_buyer   constant uuid := '12121212-1212-4212-8212-121212121212';
    v_state   text;
    v_ws      uuid;
    v_root    uuid;
    v_folder  uuid;
    v_file    uuid;
    v_old     uuid;
    v_new     uuid;
    v_moved   uuid;   -- a folder moved to another workspace
    v_stamp   text;
    v_moved_result text;
    v_fork    uuid;
    v_json    json;
    v_key     text;
    v_invite_token text;
    v_n       int;
    v_mtime   timestamptz;
    v_blob    uuid;
    v_hub_key text;
    v_used    bigint;
    v_quota   bigint;
    v_ws_used bigint;
    v_deriv   text;
    v_video   uuid;
    v_retry   uuid;
    v_ws2     uuid;
    v_young_ws uuid;
    v_ok      boolean;
    v_root2   uuid;
    v_file2   uuid;
    v_gone    uuid;   -- a trashed folder that carries ink and an edge
    v_gone_stroke uuid;
    v_gone_edge   text;
    v_grant   record;
    v_open    text[];
    v_gc_a    text;
    v_gc_b    text;
    v_upload  text;
    v_cron    text;
    v_request jsonb;
    v_receipt jsonb;
begin
    -- ------------------------------------------------------------------
    -- fixtures (as postgres): users → profiles/billing via handle_new_user
    -- ------------------------------------------------------------------
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.email, '', now(),
           '{"provider":"email","providers":["email"]}', '{}', u.created, now()
      from (values (c_owner,  'rls-owner@example.invalid', now() - interval '8 days'),
                   (c_editor, 'rls-editor@example.invalid', now() - interval '8 days'),
                   (c_viewer, 'rls-viewer@example.invalid', now() - interval '8 days'),
                   (c_other,  'rls-other@example.invalid', now() - interval '8 days'),
                   (c_admin,  'rls-admin@example.invalid', now() - interval '8 days'),
                   (c_young,  'rls-young@example.invalid', now()),
                   (c_buyer,  'rls-buyer@example.invalid', now() - interval '8 days')) as u(id, email, created);
    update public.profiles set username = 'rls-owner' where id = c_owner;
    insert into private.admins (user_id) values (c_admin);

    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    v_ws := private.create_workspace('rls-suite');
    select e.id into v_root from public.entries e where e.workspace_id = v_ws and e.parent_id is null;
    perform pg_temp.invite(v_ws, 'rls-editor@example.invalid', 'editor');
    v_json := pg_temp.invite(v_ws, 'rls-viewer@example.invalid', 'viewer');
    insert into __results values ('invites: a registered address gets a pending invite, not a membership',
        v_json->>'kind' = 'pending'
        and coalesce(v_json->>'token', '') <> ''
        and v_json->>'workspace_name' = 'rls-suite'
        and coalesce(v_json->>'inviter', '') <> ''
        and not exists (select 1 from public.workspace_members where workspace_id = v_ws),
        v_json::text);
    -- the editor and the viewer accept from their own (confirmed) sessions
    perform set_config('request.jwt.claims', json_build_object('sub', c_editor, 'role', 'authenticated')::text, true);
    insert into __results values ('invites: the invitee sees the invite in list_my_invites',
        (select count(*) from private.list_my_invites() i
          where i.workspace_id = v_ws and i.role = 'editor' and i.workspace_name = 'rls-suite') = 1, null);
    v_ok := private.accept_workspace_invite(v_ws);
    insert into __results values ('invites: accept makes the membership',
        v_ok
        and exists (select 1 from public.workspace_members
                     where workspace_id = v_ws and user_id = c_editor and role = 'editor')
        and not exists (select 1 from public.workspace_invites
                         where workspace_id = v_ws and email = 'rls-editor@example.invalid'), null);
    insert into __results values ('invites: a second accept is harmless',
        private.accept_workspace_invite(v_ws), null);
    perform set_config('request.jwt.claims', json_build_object('sub', c_viewer, 'role', 'authenticated')::text, true);
    perform private.accept_workspace_invite(v_ws);
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    insert into __results values ('fixtures', v_ws is not null and v_root is not null
        and (select count(*) from public.workspace_members where workspace_id = v_ws) = 2, format('ws=%s', v_ws));
    insert into __results values ('fixtures: free plan seeds the egress, download and row fences',
        (select egress_bytes_month = 20::bigint * 1024 * 1024 * 1024 and max_public_file_bytes = 10 * 1024 * 1024
                and download_bytes_month = 20::bigint * 1024 * 1024 * 1024
                and max_entries = 20000 and max_strokes = 20000
                and max_connections = 20000
           from public.billing_accounts where owner_id = c_owner), null);
    insert into __results values ('fixtures: plan_defaults knows every paid plan, 1 GB files on each',
        (select quota_bytes = 50::bigint * 1024 * 1024 * 1024 and max_file_bytes = 1024 * 1024 * 1024
                and max_hub_listings is null and egress_bytes_month = 100::bigint * 1024 * 1024 * 1024
           from private.plan_defaults('pro'))
        and (select quota_bytes = 200::bigint * 1024 * 1024 * 1024 and max_file_bytes = 1024 * 1024 * 1024
           from private.plan_defaults('studio'))
        and (select quota_bytes = 500::bigint * 1024 * 1024 * 1024 from private.plan_defaults('max'))
        and (select quota_bytes = 1024::bigint * 1024 * 1024 * 1024
                and egress_bytes_month = 2048::bigint * 1024 * 1024 * 1024
           from private.plan_defaults('ultra')), null);

    -- ------------------------------------------------------------------
    -- owner
    -- ------------------------------------------------------------------
    execute 'set local role authenticated';

    insert into public.entries (workspace_id, parent_id, name, kind) values (v_ws, v_root, 'docs', 'folder') returning id into v_folder;
    insert into __results values ('owner: folder insert', v_folder is not null, null);
    insert into __results values ('owner: list_workspace_members gives the members'' addresses',
        (select count(*) from public.list_workspace_members(v_ws) m
          where m.email in ('rls-editor@example.invalid', 'rls-viewer@example.invalid')) = 2, null);
    insert into __results values ('owner: may join the workspace''s channels',
        private.can_join_channel('file-manager-entries:' || v_ws || ':aaaa:1'), null);

    v_json := public.create_text_file(v_folder, 'note.md', 'text/markdown', 'hello', 'suite', null);
    v_file := (v_json->>'id')::uuid;
    insert into __results values ('owner: create_text_file writes both rows',
        (select count(*) from public.entry_contents where entry_id = v_file and content = 'hello') = 1
        and (v_json->>'size_bytes')::int = 5, v_json->>'path');

    v_json := public.create_text_file(v_folder, 'placed.md', 'text/markdown', '', 'suite', null,
        '{"is_preview": "true", "position": "{\"x\":10,\"y\":20}"}'::jsonb);
    insert into __results values ('owner: create_text_file writes initial xattrs',
        (select xattrs->>'position' = '{"x":10,"y":20}' and xattrs->>'is_preview' = 'true'
           from public.entries where id = (v_json->>'id')::uuid), v_json->>'xattrs');

    begin
        v_json := public.create_text_file(v_folder, 'bad-xattrs.md', 'text/markdown', '', null, null, '{"position": 1}'::jsonb);
        insert into __results values ('owner: create_text_file refuses non-string xattrs', false, 'accepted');
    exception when others then
        insert into __results values ('owner: create_text_file refuses non-string xattrs',
            sqlerrm like '%xattrs must be an object of strings%', sqlerrm);
        execute 'set local role authenticated';
    end;

    begin
        insert into public.entries (workspace_id, parent_id, name, kind, mime) values (v_ws, v_root, 'husk.txt', 'file', 'text/plain');
        insert into __results values ('owner: direct file insert refused (folders only)', false, 'accepted');
    exception when others then
        insert into __results values ('owner: direct file insert refused (folders only)', sqlstate = '42501', sqlerrm);
        execute 'set local role authenticated';
    end;

    begin
        insert into public.entries (workspace_id, parent_id, name, kind, mime, storage_key, size_bytes)
        values (v_ws, v_root, 'evil.png', 'file', 'image/png', v_ws::text || '/00000000-0000-0000-0000-000000000000.png', 0);
        insert into __results values ('owner: cannot mention storage_key/size_bytes on insert', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('owner: cannot mention storage_key/size_bytes on insert', true, sqlerrm);
        execute 'set local role authenticated';
    end;

    begin
        update public.entries set size_bytes = 0 where id = v_file;
        insert into __results values ('owner: cannot update size_bytes', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('owner: cannot update size_bytes', true, sqlerrm);
        execute 'set local role authenticated';
    end;

    begin
        delete from public.entries where id = v_file;
        insert into __results values ('owner: no hard delete', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('owner: no hard delete', true, sqlerrm);
        execute 'set local role authenticated';
    end;

    update public.entries set xattrs = xattrs || '{"x":"1"}' where id = v_file;
    insert into __results values ('owner: xattrs update', (select xattrs ? 'x' from public.entries where id = v_file), null);

    begin
        insert into public.entries (workspace_id, parent_id, name, kind) values (v_ws, v_root, '..', 'folder');
        insert into __results values ('names: .. refused', false, 'accepted');
    exception when check_violation then
        insert into __results values ('names: .. refused', true, null);
        execute 'set local role authenticated';
    end;

    begin
        insert into public.entries (workspace_id, parent_id, name, kind, xattrs)
        values (v_ws, v_root, 'fat', 'folder', jsonb_build_object('blob', repeat('x', 17000)));
        insert into __results values ('xattrs: 16 KB cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('xattrs: 16 KB cap', true, null);
        execute 'set local role authenticated';
    end;

    -- merge_entry_xattrs: server-side jsonb merge by path; refused rows are
    -- reported instead of aborting the batch
    select count(*) into v_n from public.merge_entry_xattrs(v_ws, jsonb_build_array(
        jsonb_build_object('path', '/docs/note.md', 'xattrs', jsonb_build_object('a', '1', 'b', '2'))), 'suite');
    insert into __results values ('owner: merge_entry_xattrs merges keys',
        v_n = 0 and (select xattrs ? 'x' and xattrs->>'a' = '1' and xattrs->>'b' = '2'
                       from public.entries where id = v_file), null);

    select count(*) into v_n
      from public.merge_entry_xattrs(v_ws, jsonb_build_array(
               jsonb_build_object('path', '/docs', 'xattrs', jsonb_build_object('fat', repeat('x', 17000))),
               jsonb_build_object('path', '/nope', 'xattrs', jsonb_build_object('a', '1')),
               jsonb_build_object('path', '/docs/note.md', 'xattrs', jsonb_build_object('c', '3'))), null) s
     where (s.path, s.status) in (('/docs', 'too_large'), ('/nope', 'missing'));
    insert into __results values ('owner: merge_entry_xattrs reports too_large and missing, applies the rest',
        v_n = 2
        and (select not (xattrs ? 'fat') from public.entries where id = v_folder)
        and (select xattrs->>'c' = '3' from public.entries where id = v_file),
        format('refused=%s', v_n));

    -- null removes a key in the same statement; the other keys stay
    select count(*) into v_n from public.merge_entry_xattrs(v_ws, jsonb_build_array(
        jsonb_build_object('path', '/docs/note.md',
            'xattrs', jsonb_build_object('a', null, 'd', '4', 'never_set', null))), 'suite');
    insert into __results values ('owner: merge_entry_xattrs null removes the key, keeps the rest',
        v_n = 0 and (select not (xattrs ? 'a') and not (xattrs ? 'never_set')
                            and xattrs ? 'x' and xattrs->>'b' = '2'
                            and xattrs->>'c' = '3' and xattrs->>'d' = '4'
                       from public.entries where id = v_file),
        (select xattrs::text from public.entries where id = v_file));

    -- the 16 KB cap applies to the result: removing the big key while adding
    -- another big one fits
    select count(*) into v_n from public.merge_entry_xattrs(v_ws, jsonb_build_array(
        jsonb_build_object('path', '/docs', 'xattrs', jsonb_build_object('big', repeat('x', 10000)))), null);
    select count(*) into v_n from public.merge_entry_xattrs(v_ws, jsonb_build_array(
        jsonb_build_object('path', '/docs',
            'xattrs', jsonb_build_object('big', null, 'big2', repeat('y', 10000))))) s
     where s.status = 'too_large';
    insert into __results values ('owner: merge_entry_xattrs counts the 16 KB cap after removals',
        v_n = 0 and (select not (xattrs ? 'big') and length(xattrs->>'big2') = 10000
                       from public.entries where id = v_folder),
        format('refused=%s', v_n));
    perform public.merge_entry_xattrs(v_ws, jsonb_build_array(
        jsonb_build_object('path', '/docs', 'xattrs', jsonb_build_object('big2', null))), null);

    begin
        perform public.merge_entry_xattrs(v_ws, jsonb_build_array(
            jsonb_build_object('path', '/docs/note.md', 'xattrs', jsonb_build_object('n', 1))), null);
        insert into __results values ('owner: merge_entry_xattrs refuses non-string values', false, 'accepted');
    exception when others then
        insert into __results values ('owner: merge_entry_xattrs refuses non-string values',
            sqlerrm like '%string xattr values%', sqlerrm);
        execute 'set local role authenticated';
    end;

    begin
        perform public.merge_entry_xattrs(v_ws, jsonb_build_array(
            jsonb_build_object('path', '/docs', 'xattrs', jsonb_build_object('a', '1')),
            jsonb_build_object('path', '/docs', 'xattrs', jsonb_build_object('b', '2'))), null);
        insert into __results values ('owner: merge_entry_xattrs refuses duplicate paths', false, 'accepted');
    exception when others then
        insert into __results values ('owner: merge_entry_xattrs refuses duplicate paths',
            sqlerrm like '%duplicate paths%', sqlerrm);
        execute 'set local role authenticated';
    end;

    -- a second workspace with the same layout: paths, and so deterministic
    -- edge ids, repeat across workspaces
    v_ws2 := public.create_workspace('rls-suite-2');
    select e.id into v_root2 from public.entries e where e.workspace_id = v_ws2 and e.parent_id is null;
    insert into public.entries (workspace_id, parent_id, name, kind) values (v_ws2, v_root2, 'docs', 'folder');
    v_json := public.create_text_file(
        (select e.id from public.entries e where e.workspace_id = v_ws2 and e.path = '/docs'),
        'note.md', 'text/markdown', 'twin', null, null);
    v_file2 := (v_json->>'id')::uuid;

    select count(*) into v_n from public.merge_entry_xattrs(v_ws, jsonb_build_array(
        jsonb_build_object('path', '/docs/note.md', 'xattrs', jsonb_build_object('only', 'ws1'))), null);
    insert into __results values ('owner: merge_entry_xattrs stays inside the given workspace',
        v_n = 0 and (select not (xattrs ? 'only') from public.entries where id = v_file2), null);

    insert into public.folder_connections (id, entry_id, workspace_id, from_entry, to_entry)
    values ('/docs:default-/docs/note.md:default', v_root, v_ws, v_folder, v_file);
    insert into public.folder_connections (id, entry_id, workspace_id, from_entry, to_entry)
    values ('/docs:default-/docs/note.md:default', v_root2, v_ws2,
            (select e.id from public.entries e where e.workspace_id = v_ws2 and e.path = '/docs'), v_file2);
    insert into __results values ('connections: the same edge id lives in two workspaces',
        (select count(*) from public.folder_connections where id = '/docs:default-/docs/note.md:default') = 2
        and (select entry_id from public.folder_connections
               where workspace_id = v_ws and id = '/docs:default-/docs/note.md:default') = v_root, null);
    insert into __results values ('connections: DELETE primary key contains no paths or workspace',
        (select array_agg(a.attname::text order by a.attnum) = array['record_id']
           from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
          where i.indrelid = 'public.folder_connections'::regclass and i.indisprimary)
        and not has_column_privilege('authenticated', 'public.folder_connections', 'record_id', 'INSERT')
        and not has_column_privilege('authenticated', 'public.folder_connections', 'record_id', 'UPDATE'), null);
    -- The replica identity is what a DELETE writes to the WAL, and
    -- realtime.apply_rls matches the subscriber's filter against THAT set
    -- only: without workspace_id the workspace filter matches nothing and
    -- the deletion is never delivered; with `id` the payload carries paths.
    insert into __results values ('realtime: published DELETE identity carries workspace_id and no path',
        (select count(*) = 2 from (values
            ('public.folder_connections'::regclass, 'record_id'),
            ('public.folder_strokes'::regclass, 'id')
         ) t(relation, key)
         where (select c.relreplident from pg_class c where c.oid = t.relation) = 'i'
           and (select array_agg(a.attname::text order by a.attname)
                  from pg_index i join pg_attribute a
                    on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
                 where i.indrelid = t.relation and i.indisreplident)
               = array(select unnest(array['workspace_id', t.key]) order by 1)), null);

    insert into __results values ('plan_limits: pro storage numbers',
        (select quota_bytes = 50::bigint * 1024 * 1024 * 1024 and max_file_bytes = 1024 * 1024 * 1024
           from public.plan_limits('pro')), null);
    insert into __results values ('plan_catalog: every plan in order, with the numbers of plan_defaults',
        array(select c.plan from public.plan_catalog() c) = array['free', 'pro', 'studio', 'max', 'ultra']
        and (select bool_and(c.quota_bytes = d.quota_bytes and c.max_file_bytes = d.max_file_bytes
                             and c.max_hub_listings is not distinct from d.max_hub_listings)
               from public.plan_catalog() c cross join lateral private.plan_defaults(c.plan) d)
        and (select max_hub_listings = 3 from public.plan_catalog() where plan = 'free')
        and (select max_hub_listings is null and quota_bytes = 1024::bigint * 1024 * 1024 * 1024
               from public.plan_catalog() where plan = 'ultra'),
        (select string_agg(plan || '=' || quota_bytes || '/' || max_file_bytes || '/' || coalesce(max_hub_listings::text, '∞'), ' ')
           from public.plan_catalog()));
    insert into __results values ('plan_defaults: pro row fences are finite',
        (select max_entries = 200000 and max_strokes = 100000
                and max_connections = 100000
           from private.plan_defaults('pro')), null);

    insert into public.bridge_events (owner_id, step, door, source_type, total_bytes)
    values (c_owner, 'preflight', 'share', 'local', 1000);
    insert into public.bridge_events (owner_id, step, door, source_type)
    values (c_owner, 'opened', 'sync', 'local');
    insert into __results values ('bridge_events: owner records own steps',
        (select count(*) from public.bridge_events where owner_id = c_owner and door = 'share') = 1, null);
    insert into __results values ('bridge_events: door sync is accepted',
        (select count(*) from public.bridge_events where owner_id = c_owner and door = 'sync') = 1, null);
    begin
        insert into public.bridge_events (owner_id, step, door, source_type)
        values (c_other, 'opened', 'list', 'browser');
        insert into __results values ('bridge_events: cannot record for another account', false, 'accepted');
    exception when others then
        insert into __results values ('bridge_events: cannot record for another account', sqlstate = '42501', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        update public.bridge_events set answer = 'edited' where owner_id = c_owner;
        insert into __results values ('bridge_events: insert-only', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('bridge_events: insert-only', true, null);
        execute 'set local role authenticated';
    end;

    -- the AI funnel: own steps, insert-only
    insert into public.ai_funnel_events (owner_id, step) values (c_owner, 'screen_opened');
    insert into __results values ('ai_funnel_events: owner records own steps',
        (select count(*) from public.ai_funnel_events where owner_id = c_owner and step = 'screen_opened') = 1, null);
    begin
        insert into public.ai_funnel_events (owner_id, step) values (c_other, 'top_up_clicked');
        insert into __results values ('ai_funnel_events: cannot record for another account', false, 'accepted');
    exception when others then
        insert into __results values ('ai_funnel_events: cannot record for another account', sqlstate = '42501', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        update public.ai_funnel_events set step = 'top_up_clicked' where owner_id = c_owner;
        insert into __results values ('ai_funnel_events: insert-only', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('ai_funnel_events: insert-only', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.ai_funnel_events (owner_id, step, created_at) values (c_owner, 'screen_opened', now() - interval '1 year');
        insert into __results values ('ai_funnel_events: the time is the server''s', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('ai_funnel_events: the time is the server''s', true, null);
        execute 'set local role authenticated';
    end;

    -- sync_devices: own rows, stamped in server time, one per copy of the app
    perform public.touch_sync_device(v_ws, 'rls-device-a');
    perform public.touch_sync_device(v_ws, 'rls-device-a');
    perform public.touch_sync_device(v_ws, 'rls-device-b');
    insert into __results values ('sync_devices: owner stamps own devices, one row each',
        (select count(*) from public.sync_devices where workspace_id = v_ws and owner_id = c_owner) = 2, null);
    begin
        insert into public.sync_devices (owner_id, workspace_id, device_id)
        values (c_other, v_ws, 'rls-device-x');
        insert into __results values ('sync_devices: cannot stamp for another account', false, 'accepted');
    exception when others then
        insert into __results values ('sync_devices: cannot stamp for another account', sqlstate = '42501', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.sync_devices (owner_id, workspace_id, device_id, last_pass_at)
        values (c_owner, v_ws, 'rls-device-c', now() + interval '1 year');
        insert into __results values ('sync_devices: the stamp is the server''s', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('sync_devices: the stamp is the server''s', true, null);
        execute 'set local role authenticated';
    end;
    begin
        update public.sync_devices set owner_id = c_other where owner_id = c_owner;
        insert into __results values ('sync_devices: rows cannot change hands', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('sync_devices: rows cannot change hands', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform public.touch_sync_device(v_ws, '');
        insert into __results values ('sync_devices: empty device id refused', false, 'accepted');
    exception when check_violation then
        insert into __results values ('sync_devices: empty device id refused', true, null);
        execute 'set local role authenticated';
    end;
    delete from public.sync_devices where workspace_id = v_ws and device_id = 'rls-device-b';
    insert into __results values ('sync_devices: owner removes own device',
        (select count(*) from public.sync_devices where workspace_id = v_ws and owner_id = c_owner) = 1, null);

    begin
        v_json := public.create_text_file(v_folder, 'big.txt', 'text/plain', repeat('x', 8388609), null, null);
        insert into __results values ('text: 8 MB gate', false, 'accepted');
    exception when others then
        insert into __results values ('text: 8 MB gate', sqlerrm like '%exceeds 8388608%', sqlerrm);
        execute 'set local role authenticated';
    end;

    begin
        insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, c_other, 'viewer');
        insert into __results values ('members: direct insert refused', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('members: direct insert refused', true, sqlerrm);
        execute 'set local role authenticated';
    end;

    update public.workspace_members set role = 'viewer' where workspace_id = v_ws and user_id = c_editor;
    insert into __results values ('members: owner changes role',
        (select role from public.workspace_members where workspace_id = v_ws and user_id = c_editor) = 'viewer', null);
    update public.workspace_members set role = 'editor' where workspace_id = v_ws and user_id = c_editor;

    begin
        insert into public.workspace_invites (
            workspace_id, email, role, invited_by, token, expires_at
        ) values (
            v_ws, 'rls-direct@example.invalid', 'viewer', c_owner, repeat('0', 64), now() + interval '14 days'
        );
        insert into __results values ('invites: direct insert refused', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('invites: direct insert refused', true, sqlerrm);
        execute 'set local role authenticated';
    end;

    v_json := pg_temp.invite(v_ws, '  RLS-Wait@example.invalid ', 'editor');
    insert into __results values ('invites: pending for unknown email',
        v_json->>'kind' = 'pending'
        and (select count(*) from public.workspace_invites
              where workspace_id = v_ws and email = 'rls-wait@example.invalid') = 1,
        v_json::text);
    v_key := v_json->>'token';

    v_json := pg_temp.invite(v_ws, 'rls-wait@example.invalid', 'viewer');
    insert into __results values ('invites: upsert updates role without a second row',
        v_json->>'kind' = 'pending'
        and (select count(*) from public.workspace_invites
              where workspace_id = v_ws and email = 'rls-wait@example.invalid') = 1
        and (select role from public.workspace_invites
              where workspace_id = v_ws and email = 'rls-wait@example.invalid') = 'viewer'
        and (v_json->>'token') is distinct from v_key,
        v_json::text);
    -- a +tag is the same mailbox: the third mail of the day still goes, the fourth does not
    perform pg_temp.invite(v_ws, 'rls-wait+again@example.invalid', 'viewer');
    begin
        perform pg_temp.invite(v_ws, 'rls-wait+more@example.invalid', 'viewer');
        insert into __results values ('invites: one mailbox on one board 3 times a day, +tags included', false, 'accepted');
    exception when others then
        insert into __results values ('invites: one mailbox on one board 3 times a day, +tags included',
            sqlerrm like '%already sent today%', sqlerrm);
        execute 'set local role authenticated';
    end;
    delete from public.workspace_invites where email = 'rls-wait+again@example.invalid';
    v_invite_token := v_json->>'token';

    begin
        perform (select token from public.workspace_invites where workspace_id = v_ws limit 1);
        insert into __results values ('invites: token column not granted', false, 'selected');
    exception when insufficient_privilege then
        insert into __results values ('invites: token column not granted', true, sqlerrm);
        execute 'set local role authenticated';
    end;

    insert into __results values ('invites: owner preview',
        (public.preview_workspace_invite(v_invite_token)->>'email') = 'rls-wait@example.invalid',
        public.preview_workspace_invite(v_invite_token)::text);

    v_json := pg_temp.invite(v_ws, 'rls-new@example.invalid', 'editor');
    execute 'reset role';
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values (c_pending, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
            'rls-new@example.invalid', '', now(),
            '{"provider":"email","providers":["email"]}', '{}', now(), now());
    insert into __results values ('invites: signup alone joins nothing',
        not exists (
            select 1 from public.workspace_members
             where workspace_id = v_ws and user_id = c_pending
        )
        and (select count(*) from public.workspace_invites where email = 'rls-new@example.invalid') = 1, null);
    perform set_config('request.jwt.claims', json_build_object('sub', c_pending, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_ok := public.accept_workspace_invite(v_ws);
    insert into __results values ('invites: the new account accepts its invite',
        v_ok
        and exists (
            select 1 from public.workspace_members
             where workspace_id = v_ws and user_id = c_pending and role = 'editor'
        ), null);
    execute 'reset role';
    insert into __results values ('invites: pending removed after accept',
        (select count(*) from public.workspace_invites where email = 'rls-new@example.invalid') = 0, null);

    -- an unconfirmed account (anyone may have typed this address) sees and
    -- accepts nothing
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    perform pg_temp.invite(v_ws, 'rls-unconfirmed@example.invalid', 'editor');
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('99999999-9999-4999-8999-999999999999', '00000000-0000-0000-0000-000000000000',
            'authenticated', 'authenticated', 'rls-unconfirmed@example.invalid', '', null,
            '{"provider":"email","providers":["email"]}', '{}', now() - interval '2 days', now());
    perform set_config('request.jwt.claims', json_build_object(
        'sub', '99999999-9999-4999-8999-999999999999', 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into __results values ('invites: an unconfirmed account lists no invites',
        (select count(*) from public.list_my_invites()) = 0, null);
    begin
        perform public.accept_workspace_invite(v_ws);
        insert into __results values ('invites: an unconfirmed account cannot accept', false, 'accepted');
    exception when others then
        insert into __results values ('invites: an unconfirmed account cannot accept',
            sqlerrm like '%confirm your email%'
            and not exists (select 1 from public.workspace_members
                             where user_id = '99999999-9999-4999-8999-999999999999'), sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';
    if to_regclass('cron.job') is not null then
        execute 'select command from cron.job where jobname = $1 limit 1'
            into v_cron using 'unconfirmed-users-prune';
    else
        execute 'select command from cron.jobs where name = $1 limit 1'
            into v_cron using 'unconfirmed-users-prune';
    end if;
    execute v_cron;
    insert into __results values ('invites: the nightly job frees an address nobody confirmed in a day',
        not exists (select 1 from auth.users where id = '99999999-9999-4999-8999-999999999999')
        and exists (select 1 from auth.users where id = c_young), v_cron);
    delete from public.workspace_invites where email = 'rls-unconfirmed@example.invalid';

    -- the password typed before the confirmation does not survive it
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('99999999-9999-4999-8999-999999999998', '00000000-0000-0000-0000-000000000000',
            'authenticated', 'authenticated', 'rls-squat@example.invalid', 'first-signup-hash', null,
            '{"provider":"email","providers":["email"]}', '{}', now(), now());
    update auth.users set email_confirmed_at = now() where id = '99999999-9999-4999-8999-999999999998';
    insert into __results values ('auth: confirming the address drops the signup password',
        (select encrypted_password from auth.users where id = '99999999-9999-4999-8999-999999999998') = '', null);
    update auth.users set encrypted_password = 'chosen-after-confirm', email = 'rls-squat2@example.invalid'
     where id = '99999999-9999-4999-8999-999999999998';
    insert into __results values ('auth: later updates keep the password',
        (select encrypted_password from auth.users where id = '99999999-9999-4999-8999-999999999998') = 'chosen-after-confirm', null);
    insert into __results values ('invites: a mailbox drops its +tag, and its dots at Gmail',
        private.mailbox_of(' Ann+Work@Example.Invalid ') = 'ann@example.invalid'
        and private.mailbox_of('a.n.n+x@googlemail.com') = 'ann@gmail.com'
        and private.mailbox_of('a.n.n@example.invalid') = 'a.n.n@example.invalid', null);

    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_json := pg_temp.invite(v_ws, 'rls-expired@example.invalid', 'viewer');
    execute 'reset role';
    update public.workspace_invites
       set expires_at = now() - interval '1 day'
     where email = 'rls-expired@example.invalid';
    insert into __results values ('invites: expired preview is null',
        public.preview_workspace_invite(v_json->>'token') is null, null);
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values (c_expired, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
            'rls-expired@example.invalid', '', now(),
            '{"provider":"email","providers":["email"]}', '{}', now(), now());
    perform set_config('request.jwt.claims', json_build_object('sub', c_expired, 'role', 'authenticated')::text, true);
    insert into __results values ('invites: an expired invite cannot be accepted',
        not private.accept_workspace_invite(v_ws)
        and not exists (
            select 1 from public.workspace_members
             where workspace_id = v_ws and user_id = c_expired
        ), null);
    delete from public.workspace_invites where email = 'rls-expired@example.invalid';

    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';

    begin
        perform pg_temp.invite(v_ws, 'rls-editor@example.invalid', 'editor');
        insert into __results values ('invites: already a member refused', false, 'accepted');
    exception when others then
        insert into __results values ('invites: already a member refused',
            sqlerrm like '%already a member%', sqlerrm);
        execute 'set local role authenticated';
    end;

    for v_n in 1..19 loop
        v_json := pg_temp.invite(v_ws, 'rls-cap-' || v_n || '@example.invalid', 'viewer');
    end loop;
    begin
        v_json := pg_temp.invite(v_ws, 'rls-cap-20@example.invalid', 'viewer');
        insert into __results values ('invites: 21st live pending refused', false, 'accepted');
    exception when others then
        insert into __results values ('invites: 21st live pending refused',
            sqlerrm like '%too many pending invites%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';
    update private.rate_events set created_at = created_at - interval '25 hours'
     where subject = 'rls-wait@example.invalid';
    execute 'set local role authenticated';
    v_json := pg_temp.invite(v_ws, 'rls-wait@example.invalid', 'viewer');
    insert into __results values ('invites: resend of a live row is not capped',
        v_json->>'kind' = 'pending', v_json::text);
    v_invite_token := v_json->>'token';
    delete from public.workspace_invites where email like 'rls-cap-%@example.invalid';

    execute 'reset role';
    insert into public.workspace_invites (
        workspace_id, email, role, invited_by, token, expires_at
    ) values (
        v_ws, 'rls-other@example.invalid', 'viewer', c_owner, repeat('c', 64), now() + interval '14 days'
    );
    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.claim_workspace_invites();
    insert into __results values ('invites: the old claim call joins nothing',
        not exists (
            select 1 from public.workspace_members
             where workspace_id = v_ws and user_id = c_other
        )
        and (select count(*) from public.list_my_invites() i where i.workspace_id = v_ws) = 1,
        null);
    v_ok := public.decline_workspace_invite(v_ws);
    insert into __results values ('invites: decline drops the invite',
        v_ok
        and (select count(*) from public.list_my_invites() i where i.workspace_id = v_ws) = 0
        and not exists (select 1 from public.workspace_members where workspace_id = v_ws and user_id = c_other),
        null);
    execute 'reset role';
    insert into public.workspace_invites (
        workspace_id, email, role, invited_by, token, expires_at
    ) values (
        v_ws, 'rls-other@example.invalid', 'viewer', c_owner, repeat('d', 64), now() + interval '14 days'
    );
    execute 'set local role authenticated';
    perform public.accept_workspace_invite(v_ws);
    v_ok := public.leave_workspace(v_ws);
    insert into __results values ('members: a member leaves a board by themselves',
        v_ok
        and not exists (select 1 from public.workspace_members where workspace_id = v_ws and user_id = c_other),
        null);
    insert into __results values ('members: leaving twice answers false',
        not public.leave_workspace(v_ws), null);
    execute 'reset role';

    -- a spam complaint on an invite mail stops its sender's invites
    perform private.note_invite_mail(c_owner, v_ws, 'rls-wait@example.invalid', 'plunk-mail-1');
    select * into v_grant from private.record_mail_event('plunk-mail-1', 'complaint', 'rls-wait@example.invalid');
    insert into __results values ('mail: a complaint is traced to the invite''s sender and stops their invites',
        v_grant.actor = c_owner and v_grant.suspended, row_to_json(v_grant)::text);
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    begin
        perform pg_temp.invite(v_ws, 'rls-after-complaint@example.invalid', 'viewer');
        insert into __results values ('mail: a suspended account sends no invites', false, 'accepted');
    exception when others then
        insert into __results values ('mail: a suspended account sends no invites',
            sqlerrm like '%suspended%', sqlerrm);
    end;
    select * into v_grant from private.record_mail_event('unknown-mail', 'bounce', 'x@example.invalid');
    insert into __results values ('mail: system mail has no sender and suspends nobody',
        v_grant.actor is null and not v_grant.suspended, row_to_json(v_grant)::text);
    delete from private.mail_events;
    insert into __results values ('mail: deleting the events lifts the stop',
        not private.invites_suspended(c_owner), null);
    insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
        ('99999999-9999-4999-8999-999999999996', 'rls-captcha@example.invalid', now(),
         '{"captcha_token": "tok", "lang": "ru"}');
    insert into __results values ('auth: the sign-up CAPTCHA token is not kept on the account',
        (select raw_user_meta_data from auth.users where id = '99999999-9999-4999-8999-999999999996')
            = '{"lang": "ru"}'::jsonb, null);

    -- the mail budget: an address takes 5 invites a day from everyone together,
    -- a week-old account 10 a day
    insert into private.rate_events (actor, action, subject, workspace_id)
    select c_admin, 'invite', 'rls-hot@example.invalid', gen_random_uuid() from generate_series(1, 5);
    -- the count outlives the account that made it
    insert into auth.users (id, email, email_confirmed_at) values
        ('99999999-9999-4999-8999-999999999997', 'rls-gone@example.invalid', now());
    insert into private.rate_events (actor, action, subject)
    values ('99999999-9999-4999-8999-999999999997', 'invite', 'rls-hot@example.invalid');
    delete from auth.users where id = '99999999-9999-4999-8999-999999999997';
    insert into __results values ('invites: a deleted account leaves its mail count behind',
        (select count(*) from private.rate_events where subject = 'rls-hot@example.invalid') = 6, null);
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        perform pg_temp.invite(v_ws, 'RLS-Hot+tag@example.invalid', 'viewer');
        insert into __results values ('invites: one address at most 5 a day', false, 'accepted');
    exception when others then
        insert into __results values ('invites: one address at most 5 a day',
            sqlerrm like '%too many invites to this address%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', c_young, 'role', 'authenticated')::text, true);
    v_young_ws := private.create_workspace('rls-young-board');
    for v_n in 1..10 loop
        perform pg_temp.invite(v_young_ws, 'rls-young-' || v_n || '@example.invalid', 'viewer');
    end loop;
    begin
        perform pg_temp.invite(v_young_ws, 'rls-young-11@example.invalid', 'viewer');
        insert into __results values ('invites: a new account mails 10 invites a day', false, 'accepted');
    exception when others then
        insert into __results values ('invites: a new account mails 10 invites a day',
            sqlerrm like '%too many invites today%', sqlerrm);
    end;
    delete from public.workspace_invites where workspace_id = v_young_ws;

    -- workspaces come only from the RPCs that count them
    execute 'set local role authenticated';
    begin
        insert into public.workspaces (owner_id, name) values (c_young, 'direct');
        insert into __results values ('workspaces: direct insert refused', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('workspaces: direct insert refused', true, sqlerrm);
        execute 'set local role authenticated';
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    begin
        delete from public.workspaces where id = v_ws;
        insert into __results values ('workspaces: no direct delete, only the trash', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('workspaces: no direct delete, only the trash',
            exists (select 1 from public.workspaces where id = v_ws), sqlerrm);
        execute 'set local role authenticated';
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', c_young, 'role', 'authenticated')::text, true);
    execute 'reset role';
    insert into public.workspaces (owner_id, name)
    select c_young, 'filler ' || g from generate_series(1, 1000) g;
    begin
        perform private.create_workspace('one too many');
        insert into __results values ('workspaces: 1000 per account', false, 'accepted');
    exception when others then
        insert into __results values ('workspaces: 1000 per account',
            sqlerrm like '%workspaces_limit_exceeded%', sqlerrm);
    end;
    delete from public.workspaces where owner_id = c_young;
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';

    begin
        update public.profiles set username = 'hub' where id = c_owner;
        insert into __results values ('profiles: reserved username refused', false, 'accepted');
    exception when check_violation then
        insert into __results values ('profiles: reserved username refused', true, null);
        execute 'set local role authenticated';
    end;

    begin
        update public.profiles set username = 'invite' where id = c_owner;
        insert into __results values ('profiles: reserved invite username refused', false, 'accepted');
    exception when check_violation then
        insert into __results values ('profiles: reserved invite username refused', true, null);
        execute 'set local role authenticated';
    end;

    -- a name that would pass for the product or its staff
    begin
        update public.profiles set username = 'pile-commander' where id = c_owner;
        insert into __results values ('profiles: a username that passes for the product is refused', false, 'accepted');
    exception when check_violation then
        insert into __results values ('profiles: a username that passes for the product is refused', true, null);
        execute 'set local role authenticated';
    end;
    begin
        update public.profiles set username = 'security' where id = c_owner;
        insert into __results values ('profiles: a username that passes for staff is refused', false, 'accepted');
    exception when check_violation then
        insert into __results values ('profiles: a username that passes for staff is refused', true, null);
        execute 'set local role authenticated';
    end;

    -- a username someone gave up is held for them for 90 days: links to
    -- /<username>/<slug> must not start opening another account's boards
    update public.profiles set username = 'rls-owner-renamed' where id = c_owner;
    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    begin
        update public.profiles set username = 'rls-owner' where id = c_other;
        insert into __results values ('profiles: a released username cannot be taken by another account', false, 'accepted');
    exception when unique_violation then
        insert into __results values ('profiles: a released username cannot be taken by another account',
            sqlerrm like '%duplicate key%', sqlerrm);
        execute 'set local role authenticated';
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    update public.profiles set username = 'rls-owner' where id = c_owner;
    insert into __results values ('profiles: the account that released a username takes it back',
        (select username from public.profiles where id = c_owner) = 'rls-owner', null);
    execute 'reset role';
    insert into __results values ('profiles: a username taken back is no longer listed as released',
        (select count(*) from private.released_usernames where username = 'rls-owner') = 0
        and (select released_by from private.released_usernames where username = 'rls-owner-renamed') = c_owner, null);
    -- the hold ends after 90 days
    update private.released_usernames set released_at = now() - interval '91 days'
     where username = 'rls-owner-renamed';
    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    update public.profiles set username = 'rls-owner-renamed' where id = c_other;
    insert into __results values ('profiles: after 90 days a released username is free',
        (select username from public.profiles where id = c_other) = 'rls-owner-renamed', null);
    execute 'reset role';
    -- a deleted account's username waits the 90 days out for everyone
    insert into auth.users (id, email, email_confirmed_at) values
        ('99999999-9999-4999-8999-999999999990', 'rls-left@example.invalid', now());
    update public.profiles set username = 'rls-left' where id = '99999999-9999-4999-8999-999999999990';
    delete from auth.users where id = '99999999-9999-4999-8999-999999999990';
    insert into __results values ('profiles: a deleted account''s username is held',
        (select count(*) from private.released_usernames where username = 'rls-left' and released_by is null) = 1, null);
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        update public.profiles set username = 'rls-left' where id = c_owner;
        insert into __results values ('profiles: nobody takes a deleted account''s username early', false, 'accepted');
    exception when unique_violation then
        insert into __results values ('profiles: nobody takes a deleted account''s username early', true, null);
        execute 'set local role authenticated';
    end;
    -- the stranger has no username in the checks below
    execute 'reset role';
    update public.profiles set username = null where id = c_other;
    delete from private.released_usernames;
    insert into __results values ('profiles: the window cannot read or write the released names',
        not has_table_privilege('authenticated', 'private.released_usernames', 'select')
        and not has_table_privilege('anon', 'private.released_usernames', 'select')
        and not has_table_privilege('authenticated', 'private.released_usernames', 'insert, delete'), null);
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';

    -- trash: restore brings back only the batch trashed with the root
    v_json := public.create_text_file(v_folder, 'a.txt', 'text/plain', 'old', null, null);
    v_old := (v_json->>'id')::uuid;
    perform public.delete_entry(v_old, null);
    execute 'reset role';
    update public.entries set deleted_at = deleted_at - interval '1 day' where id = v_old; -- an earlier batch
    execute 'set local role authenticated';
    v_json := public.create_text_file(v_folder, 'a.txt', 'text/plain', 'new', null, null);
    v_new := (v_json->>'id')::uuid;
    perform public.delete_entry(v_folder, null);
    perform public.restore_entry(v_folder, null);
    insert into __results values ('trash: restore keeps an earlier-trashed child in the trash',
        (select deleted_at is null from public.entries where id = v_new)
        and (select deleted_at is not null from public.entries where id = v_old), null);
    insert into __results values ('trash: list_trash shows it at top level again',
        (select count(*) from public.list_trash(v_ws) t where t.id = v_old) = 1, null);

    -- a folder moved to another workspace: the source goes without a trace,
    -- unless it changed during the copy (kept) or holds an earlier-trashed
    -- item that a hard delete would cascade to (trash only)
    select st.stamp into v_stamp
      from public.entry_subtree_stamp_at(v_ws, (select path from public.entries where id = v_folder)) st;
    v_moved_result := public.delete_moved_entry(v_folder, v_stamp, (select path from public.entries where id = v_folder), null);
    insert into __results values ('move: a folder holding an earlier-trashed item only goes to the trash',
        v_moved_result = 'trashed'
        and (select deleted_at is not null from public.entries where id = v_folder)
        and (select count(*) from public.entries where id in (v_folder, v_new, v_old)) = 3,
        v_moved_result);
    perform public.restore_entry(v_folder, null);

    insert into public.entries (workspace_id, parent_id, name, kind)
    values (v_ws, v_root, 'moved', 'folder')
    returning id into v_moved;
    perform public.create_text_file(v_moved, 'inside.txt', 'text/plain', 'x', null, null);
    select st.stamp into v_stamp from public.entry_subtree_stamp_at(v_ws, '/moved') st;
    -- someone adds a file while the copy runs
    perform public.create_text_file(v_moved, 'late.txt', 'text/plain', 'y', null, null);
    v_moved_result := public.delete_moved_entry(v_moved, v_stamp, '/moved', null);
    insert into __results values ('move: a folder changed during the copy is kept',
        v_moved_result = 'changed'
        and (select count(*) from public.entries e
              where e.workspace_id = v_ws and e.deleted_at is null
                and (e.id = v_moved or e.parent_id = v_moved)) = 3,
        v_moved_result);

    -- the folder was copied from another path: it is not the one being copied
    select st.stamp into v_stamp from public.entry_subtree_stamp_at(v_ws, '/moved') st;
    v_moved_result := public.delete_moved_entry(v_moved, v_stamp, '/elsewhere', null);
    insert into __results values ('move: a folder no longer at the copied path is kept',
        v_moved_result = 'changed'
        and (select deleted_at is null from public.entries where id = v_moved),
        v_moved_result);

    v_moved_result := public.delete_moved_entry(v_moved, v_stamp, '/moved', null);
    insert into __results values ('move: an unchanged folder leaves no trace, not even in the trash',
        v_moved_result = 'deleted'
        and (select count(*) from public.entries e
              where e.workspace_id = v_ws and (e.id = v_moved or e.parent_id = v_moved)) = 0,
        v_moved_result);
    v_moved_result := public.delete_moved_entry(v_moved, v_stamp, '/moved', null);
    insert into __results values ('move: a folder already gone reads as gone, not as an error',
        v_moved_result = 'gone', v_moved_result);

    -- a folder that carries ink and an edge, then goes to the trash: readers
    -- must lose both with it (checked in the anon section below)
    insert into public.entries (workspace_id, parent_id, name, kind)
    values (v_ws, v_root, 'gone', 'folder')
    returning id into v_gone;
    v_gone_stroke := gen_random_uuid();
    insert into public.folder_strokes (id, entry_id, workspace_id, z, position, points,
                                       color, stroke_width, width, height)
    values (v_gone_stroke, v_gone, v_ws, 1, '{"x":0,"y":0}', '[]', '#000', 1, 1, 1);
    v_gone_edge := 'gone:default-gone:default';
    insert into public.folder_connections (id, entry_id, workspace_id, from_entry, to_entry)
    values (v_gone_edge, v_gone, v_ws, v_folder, v_file);
    -- an UPDATE cannot carry ink or edges to another workspace (past the caps
    -- the INSERT counted)
    begin
        update public.folder_strokes set workspace_id = v_ws2, entry_id = v_root2 where id = v_gone_stroke;
        insert into __results values ('strokes: an update cannot move a stroke to another workspace', false, 'accepted');
    exception when others then
        insert into __results values ('strokes: an update cannot move a stroke to another workspace',
            sqlerrm like '%cannot move to another workspace%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        update public.folder_connections set workspace_id = v_ws2, entry_id = v_root2,
            from_entry = v_root2, to_entry = v_file2 where id = v_gone_edge;
        insert into __results values ('connections: an update cannot move an edge to another workspace', false, 'accepted');
    exception when others then
        insert into __results values ('connections: an update cannot move an edge to another workspace',
            sqlerrm like '%cannot move to another workspace%', sqlerrm);
        execute 'set local role authenticated';
    end;
    perform public.delete_entry(v_gone, null);
    insert into __results values ('trash: a trashed folder keeps its ink and edge rows',
        (select count(*) from public.folder_strokes where id = v_gone_stroke) = 1
        and (select count(*) from public.folder_connections
              where workspace_id = v_ws and id = v_gone_edge) = 1, null);

    execute 'reset role';

    -- ------------------------------------------------------------------
    -- service_role: blob rows, hub preview registry
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role service_role';

    v_key := v_ws::text || '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png';
    v_json := public.create_blob_entry(null, v_ws, v_root, 'photo.png', 'image/png', v_key, 1000, c_owner, 'suite');
    insert into __results values ('service: create_blob_entry',
        (v_json->>'size_bytes')::int = 1000 and (v_json->>'updated_by')::uuid = c_owner, v_json->>'path');

    begin
        v_json := public.create_blob_entry(null, v_ws, v_root, 'foreign.png', 'image/png',
            '99999999-9999-4999-8999-999999999999/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png', 1, c_owner, null);
        insert into __results values ('service: foreign key prefix refused', false, 'accepted');
    exception when others then
        insert into __results values ('service: foreign key prefix refused', sqlerrm like '%does not belong%', sqlerrm);
        execute 'set local role service_role';
    end;

    begin
        v_json := public.create_blob_entry(null, v_ws, v_root, 'viewer.png', 'image/png',
            v_ws::text || '/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png', 1, c_viewer, null);
        insert into __results values ('service: viewer cannot own a blob row', false, 'accepted');
    exception when others then
        insert into __results values ('service: viewer cannot own a blob row', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role service_role';
    end;

    begin
        v_json := public.create_blob_entry(null, v_ws, v_root, 'huge.bin', 'application/octet-stream',
            v_ws::text || '/cccccccc-cccc-4ccc-8ccc-cccccccccccc.bin', 30::bigint * 1024 * 1024, c_owner, null);
        insert into __results values ('service: file_too_large enforced', false, 'accepted');
    exception when others then
        insert into __results values ('service: file_too_large enforced', sqlerrm like '%file_too_large%', sqlerrm);
        execute 'set local role service_role';
    end;

    -- re-key does not bump the mtime
    select content_modified_at into v_mtime from public.entries where storage_key = v_key;
    perform pg_sleep(0.01);
    update public.entries set storage_key = v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png' where storage_key = v_key;
    insert into __results values ('service: re-key keeps content_modified_at',
        (select content_modified_at from public.entries where id = (select id from public.entries where storage_key = v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png')) = v_mtime, null);

    begin
        perform public.record_hub_preview_upload('hub/' || v_ws::text || '/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.png', 3 * 1024 * 1024, c_owner);
        insert into __results values ('service: oversize hub preview refused', false, 'accepted');
    exception when others then
        insert into __results values ('service: oversize hub preview refused', sqlerrm like '%exceeds%', sqlerrm);
        execute 'set local role service_role';
    end;

    -- the billing adapter: apply_billing_state writes the state read back
    -- from the MoR, with the event's row, in one transaction
    v_state := public.apply_billing_state(c_buyer, 'pro', 'active', 'month', now() + interval '30 days', false,
        'sub_rls_1', now() - interval '10 minutes', 'polar:rls-evt-1', '{"type": "subscription.active"}'::jsonb);
    insert into __results values ('service: apply_billing_state moves an account to Pro with all its limits',
        v_state = 'applied'
        and (select plan = 'pro' and plan_status = 'active' and billing_interval = 'month'
                and quota_bytes = 50::bigint * 1024 * 1024 * 1024 and max_file_bytes = 1024 * 1024 * 1024
                and max_hub_listings is null and egress_bytes_month = 100::bigint * 1024 * 1024 * 1024
                and external_subscription_id = 'sub_rls_1' and not cancel_at_period_end
                and period_end is not null and billing_synced_at is not null
           from public.billing_accounts where owner_id = c_buyer)
        and (select count(*) from public.billing_events where event_id = 'polar:rls-evt-1') = 1,
        v_state);

    v_state := public.apply_billing_state(c_buyer, 'free', 'canceled', null, null, false,
        'sub_rls_1', now() - interval '20 minutes', 'polar:rls-evt-0', '{"type": "subscription.revoked"}'::jsonb);
    insert into __results values ('service: an older billing read does not roll the plan back',
        v_state = 'stale'
        and (select plan = 'pro' from public.billing_accounts where owner_id = c_buyer)
        and (select count(*) from public.billing_events where event_id = 'polar:rls-evt-0') = 1,
        v_state);

    v_state := public.apply_billing_state(c_buyer, 'max', 'past_due', 'year', now() + interval '300 days', true,
        'sub_rls_1', now() - interval '5 minutes', 'polar:rls-evt-1', '{"type": "subscription.updated"}'::jsonb);
    insert into __results values ('service: a repeated event id is recorded once, the newer state applies',
        v_state = 'applied'
        and (select count(*) from public.billing_events where event_id = 'polar:rls-evt-1') = 1
        and (select plan = 'max' and plan_status = 'past_due' and billing_interval = 'year'
                and cancel_at_period_end and quota_bytes = 500::bigint * 1024 * 1024 * 1024
           from public.billing_accounts where owner_id = c_buyer),
        v_state);

    -- a downgrade the MoR scheduled for the period's end is kept beside the plan
    v_state := public.apply_billing_state(c_buyer, 'max', 'active', 'month', now() + interval '20 days', false,
        'sub_rls_1', now() - interval '4 minutes', 'polar:rls-evt-3', '{"type": "subscription.updated"}'::jsonb,
        'pro', now() + interval '20 days');
    insert into __results values ('service: a scheduled downgrade is kept beside the plan it follows',
        v_state = 'applied'
        and (select plan = 'max' and next_plan = 'pro' and next_plan_at is not null
                and quota_bytes = 500::bigint * 1024 * 1024 * 1024
           from public.billing_accounts where owner_id = c_buyer),
        v_state);

    begin
        perform public.apply_billing_state(c_buyer, 'max', 'active', 'month', null, false,
            'sub_rls_1', now() - interval '3 minutes', 'polar:rls-evt-next-gold', '{}'::jsonb, 'gold', now());
        insert into __results values ('service: apply_billing_state refuses a scheduled plan plan_defaults does not know', false, 'accepted');
    exception when others then
        insert into __results values ('service: apply_billing_state refuses a scheduled plan plan_defaults does not know',
            sqlerrm like '%unknown plan%'
            and (select next_plan = 'pro' from public.billing_accounts where owner_id = c_buyer),
            sqlerrm);
        execute 'set local role service_role';
    end;

    begin
        perform public.apply_billing_state(c_buyer, 'gold', 'active', 'month', null, false,
            'sub_rls_1', now(), 'polar:rls-evt-gold', '{}'::jsonb);
        insert into __results values ('service: apply_billing_state refuses a plan plan_defaults does not know', false, 'accepted');
    exception when others then
        insert into __results values ('service: apply_billing_state refuses a plan plan_defaults does not know',
            sqlerrm like '%unknown plan%'
            and not exists (select 1 from public.billing_events where event_id = 'polar:rls-evt-gold'),
            sqlerrm);
        execute 'set local role service_role';
    end;

    v_state := public.apply_billing_state(c_buyer, 'free', 'canceled', null, null, false,
        'sub_rls_1', now(), 'polar:rls-evt-2', '{"type": "subscription.revoked"}'::jsonb);
    insert into __results values ('service: a revoked subscription puts the account back on Free limits',
        v_state = 'applied'
        and (select plan = 'free' and plan_status = 'canceled' and quota_bytes = 100 * 1024 * 1024
                and max_file_bytes = 25 * 1024 * 1024 and max_hub_listings = 3
                and egress_bytes_month = 20::bigint * 1024 * 1024 * 1024
                and billing_interval is null and period_end is null and not cancel_at_period_end
                and next_plan is null and next_plan_at is null
           from public.billing_accounts where owner_id = c_buyer),
        v_state);

    v_state := public.apply_billing_state('12121212-1212-4212-8212-12121212ffff', 'pro', 'active', 'month', null, false,
        'sub_rls_gone', now(), 'polar:rls-evt-gone', '{}'::jsonb);
    insert into __results values ('service: apply_billing_state answers no_account for a deleted account and keeps the event',
        v_state = 'no_account'
        and (select count(*) from public.billing_events where event_id = 'polar:rls-evt-gone') = 1,
        v_state);

    -- AI credits: the plan's allowance and a bought pack, a request that
    -- reserves first and settles what it cost, the free access with its cap
    insert into __results values ('service: a plan that becomes paid brings the month''s AI credits, once per plan',
        (select count(*) = 1 from public.ai_ledger
          where owner_id = c_buyer and kind = 'plan_grant' and credits = 11500 and ref like '%:max')
        and (select count(*) = 1 from public.ai_ledger
          where owner_id = c_buyer and kind = 'plan_grant' and credits = 4500 and ref like '%:pro')
        and (select plan_credits_until = date_trunc('month', now(), 'UTC') + interval '1 month'
               from public.ai_wallets where owner_id = c_buyer),
        null);
    v_state := public.ai_grant_plan(c_buyer, 'pro', now() + interval '30 days', 'polar:sub_rls_ai:p1');
    insert into __results values ('service: ai_grant_plan gives Pro its monthly allowance',
        v_state = 'granted'
        and (select plan_credits = 4500 and pack_credits = 0 and plan_credits_until > now()
               from public.ai_wallets where owner_id = c_buyer),
        v_state);
    v_state := public.ai_grant_plan(c_buyer, 'pro', now() + interval '30 days', 'polar:sub_rls_ai:p1');
    insert into __results values ('service: the same plan period is granted once',
        v_state = 'duplicate'
        and (select plan_credits = 4500 from public.ai_wallets where owner_id = c_buyer), v_state);

    v_state := public.ai_grant_pack(c_buyer, 5000, 'polar:order_rls_ai_1');
    insert into __results values ('service: ai_grant_pack adds a pack, once per order',
        v_state = 'granted'
        and public.ai_grant_pack(c_buyer, 5000, 'polar:order_rls_ai_1') = 'duplicate'
        and (select pack_credits = 5000 from public.ai_wallets where owner_id = c_buyer), v_state);

    v_json := public.ai_reserve(c_buyer, 'a1a1a1a1-0000-4000-8000-000000000001', 1000);
    insert into __results values ('service: ai_reserve takes from the plan first',
        (v_json->>'ok')::boolean and v_json->>'access' = 'retail'
        and (select plan_credits = 3500 and pack_credits = 5000 from public.ai_wallets where owner_id = c_buyer),
        v_json::text);

    v_json := public.ai_settle('a1a1a1a1-0000-4000-8000-000000000001', 300, 'deepseek', 3000, 500, 1500);
    insert into __results values ('service: ai_settle charges what it cost and gives the rest back',
        (v_json->>'charged')::bigint = 300
        and (select plan_credits = 4200 and pack_credits = 5000 from public.ai_wallets where owner_id = c_buyer)
        and (select count(*) = 1 and sum(credits) = 300 and sum(plan_delta) = -300
               from public.ai_ledger where request_id = 'a1a1a1a1-0000-4000-8000-000000000001'),
        v_json::text);

    v_json := public.ai_settle('a1a1a1a1-0000-4000-8000-000000000001', 300, 'deepseek', 3000, 500, 1500);
    insert into __results values ('service: a request settles once',
        v_json->>'status' = 'settled'
        and (select count(*) = 1 from public.ai_ledger where request_id = 'a1a1a1a1-0000-4000-8000-000000000001')
        and (select plan_credits = 4200 from public.ai_wallets where owner_id = c_buyer),
        v_json::text);

    v_json := public.ai_reserve(c_buyer, 'a1a1a1a1-0000-4000-8000-000000000002', 100000);
    insert into __results values ('service: ai_reserve refuses more than the wallet holds',
        not (v_json->>'ok')::boolean and v_json->>'reason' = 'insufficient'
        and (v_json->>'available')::bigint = 9200
        and (select plan_credits = 4200 and pack_credits = 5000 from public.ai_wallets where owner_id = c_buyer),
        v_json::text);

    v_json := public.ai_reserve(c_buyer, 'a1a1a1a1-0000-4000-8000-000000000003', 6000);
    v_json := public.ai_settle('a1a1a1a1-0000-4000-8000-000000000003', 50000, 'deepseek', 1, 1, 1);
    insert into __results values ('service: a charge spills from the plan into the pack and never exceeds what was held',
        (v_json->>'charged')::bigint = 6000
        and (select plan_credits = 0 and pack_credits = 3200 from public.ai_wallets where owner_id = c_buyer)
        and (select plan_delta = -4200 and pack_delta = -1800 from public.ai_ledger
              where request_id = 'a1a1a1a1-0000-4000-8000-000000000003'),
        v_json::text);

    v_json := public.ai_reserve(c_buyer, 'a1a1a1a1-0000-4000-8000-000000000004', 200);
    execute 'reset role';
    update private.ai_requests set created_at = now() - interval '1 hour'
     where request_id = 'a1a1a1a1-0000-4000-8000-000000000004';
    v_n := private.ai_release_stale();
    insert into __results values ('cron: ai_release_stale gives back what a lost request held',
        v_n >= 1
        and (select status = 'released' from private.ai_requests where request_id = 'a1a1a1a1-0000-4000-8000-000000000004')
        and (select pack_credits = 3200 from public.ai_wallets where owner_id = c_buyer),
        v_n::text);
    -- an allowance that ran out is worth nothing
    update public.ai_wallets set plan_credits = 500, plan_credits_until = now() - interval '1 day'
     where owner_id = c_buyer;
    execute 'set local role service_role';
    v_json := public.ai_reserve(c_buyer, 'a1a1a1a1-0000-4000-8000-000000000005', 3300);
    insert into __results values ('service: an expired plan allowance is not spent',
        not (v_json->>'ok')::boolean and (v_json->>'available')::bigint = 3200, v_json::text);

    v_state := public.ai_refund_pack(c_buyer, 5000, 'polar:refund_rls_ai_1');
    insert into __results values ('service: a refunded pack takes back what is left of it, never below zero',
        v_state = 'refunded'
        and public.ai_refund_pack(c_buyer, 5000, 'polar:refund_rls_ai_1') = 'duplicate'
        and (select pack_credits = 0 from public.ai_wallets where owner_id = c_buyer)
        and (select pack_delta = -3200 from public.ai_ledger where kind = 'pack_refund' and ref = 'polar:refund_rls_ai_1'),
        v_state);

    v_state := public.ai_set_access(c_buyer, 'free', 1000);
    v_json := public.ai_reserve(c_buyer, 'a1a1a1a1-0000-4000-8000-000000000006', 800);
    perform public.ai_settle('a1a1a1a1-0000-4000-8000-000000000006', 800, 'deepseek', 10, 10, 10);
    insert into __results values ('service: a free account takes nothing and is only journaled',
        v_state = 'set' and (v_json->>'ok')::boolean and v_json->>'access' = 'free'
        and (select pack_credits = 0 from public.ai_wallets where owner_id = c_buyer)
        and (select kind = 'free_use' and credits = 800 and plan_delta = 0 and pack_delta = 0
               from public.ai_ledger where request_id = 'a1a1a1a1-0000-4000-8000-000000000006'),
        v_json::text);
    v_json := public.ai_reserve(c_buyer, 'a1a1a1a1-0000-4000-8000-000000000007', 300);
    insert into __results values ('service: a free account stops at its monthly cap',
        not (v_json->>'ok')::boolean and v_json->>'reason' = 'free_cap', v_json::text);

    begin
        perform public.ai_set_access(c_buyer, 'gift', null);
        insert into __results values ('service: ai_set_access refuses an unknown access', false, 'accepted');
    exception when check_violation then
        insert into __results values ('service: ai_set_access refuses an unknown access', true, null);
        execute 'set local role service_role';
    end;

    -- the buyer reads their own wallet and journal, and can change neither
    -- them nor how they pay
    perform set_config('request.jwt.claims', json_build_object('sub', c_buyer, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into __results values ('client: an account reads its own AI wallet and journal',
        (select count(*) = 1 from public.ai_wallets)
        and (select count(*) > 0 from public.ai_ledger)
        and not exists (select 1 from public.ai_ledger where owner_id <> c_buyer)
        and (select ai_access = 'free' from public.billing_accounts where owner_id = c_buyer), null);
    begin
        update public.billing_accounts set ai_access = 'free' where owner_id = c_buyer;
        insert into __results values ('client: an account cannot change how it pays for AI', false, 'updated');
    exception when insufficient_privilege then
        insert into __results values ('client: an account cannot change how it pays for AI', true, null);
        execute 'set local role authenticated';
    end;
    begin
        update public.ai_wallets set pack_credits = 1000000 where owner_id = c_buyer;
        insert into __results values ('client: an account cannot top up its own wallet', false, 'updated');
    exception when insufficient_privilege then
        insert into __results values ('client: an account cannot top up its own wallet', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.ai_ledger (owner_id, kind, pack_delta, credits) values (c_buyer, 'adjust', 1000000, 0);
        insert into __results values ('client: an account cannot write its AI journal', false, 'inserted');
    exception when insufficient_privilege then
        insert into __results values ('client: an account cannot write its AI journal', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform public.ai_grant_pack(c_buyer, 1000000, 'self-gift');
        insert into __results values ('client: an account cannot grant itself credits', false, 'granted');
    exception when insufficient_privilege then
        insert into __results values ('client: an account cannot grant itself credits', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform 1 from private.ai_requests;
        insert into __results values ('client: open AI requests stay private', false, 'read');
    exception when insufficient_privilege then
        insert into __results values ('client: open AI requests stay private', true, null);
        execute 'set local role authenticated';
    end;
    execute 'set local role service_role';

    insert into public.feedback (email, category, message, attachments)
    values (
        'fb@example.invalid',
        'idea',
        'hello from the rls suite',
        '[{"path":"11111111-1111-4111-8111-111111111111/a.png","mime":"image/png","size_bytes":12}]'::jsonb
    );
    insert into __results values ('service: feedback insert',
        (select count(*) from public.feedback where email = 'fb@example.invalid') = 1, null);
    begin
        insert into public.feedback (email, category, message, attachments)
        values (
            'fb-cap@example.invalid',
            'bug',
            'too many pictures',
            '[1,2,3,4,5,6]'::jsonb
        );
        insert into __results values ('service: feedback attachments cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('service: feedback attachments cap', true, null);
        execute 'set local role service_role';
    end;
    -- the backend forgets a note's screenshots after a while, then the note;
    -- what someone wrote and from which address it never rewrites
    update public.feedback set attachments = '[]'::jsonb where email = 'fb@example.invalid';
    insert into __results values ('service: feedback screenshots can be cleared',
        (select attachments = '[]'::jsonb from public.feedback where email = 'fb@example.invalid'), null);
    begin
        update public.feedback set email = 'other@example.invalid' where email = 'fb@example.invalid';
        insert into __results values ('service: a feedback note cannot be rewritten', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('service: a feedback note cannot be rewritten', true, null);
        execute 'set local role service_role';
    end;
    delete from public.feedback where email = 'fb@example.invalid';
    insert into __results values ('service: a feedback note can be deleted',
        (select count(*) from public.feedback where email = 'fb@example.invalid') = 0, null);

    -- egress: the blob row the readers below resolve, a finalized Hub
    -- preview to list later, and the meter's flush
    select id into v_blob from public.entries where storage_key = v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png';
    v_hub_key := 'hub/' || v_ws::text || '/abababab-abab-4bab-8bab-abababababab.png';
    perform public.record_hub_preview_upload(v_hub_key, 1234, c_owner);

    perform public.egress_sync(current_date, jsonb_build_array(
        jsonb_build_object('owner_id', c_owner, 'day', current_date, 'bytes', 150),
        jsonb_build_object('owner_id', c_owner, 'day', current_date, 'bytes', 50)));
    select count(*) into v_n
      from public.egress_sync(current_date, jsonb_build_array(
               jsonb_build_object('owner_id', c_owner, 'day', current_date, 'bytes', 0))) s
     where s.owner_id = c_owner and s.day_bytes = 200 and s.month_bytes = 200
       and s.egress_bytes_month = 20::bigint * 1024 * 1024 * 1024
       and s.max_public_file_bytes = 10 * 1024 * 1024;
    insert into __results values ('service: egress_sync adds per owner/day, zero bytes only read',
        v_n = 1 and (select count(*) from public.egress_daily where owner_id = c_owner) = 1, null);

    select count(*) into v_n
      from public.egress_sync(current_date, jsonb_build_array(
               jsonb_build_object('owner_id', '99999999-9999-4999-8999-999999999999', 'day', current_date, 'bytes', 10)));
    insert into __results values ('service: egress_sync skips unknown owners',
        v_n = 0 and (select count(*) from public.egress_daily
                      where owner_id = '99999999-9999-4999-8999-999999999999') = 0, null);

    -- the Download as .pile ledger: the same flush, charged to the downloader
    perform public.download_sync(current_date, jsonb_build_array(
        jsonb_build_object('user_id', c_other, 'day', current_date, 'bytes', 300),
        jsonb_build_object('user_id', c_other, 'day', current_date, 'bytes', 20)));
    select count(*) into v_n
      from public.download_sync(current_date, jsonb_build_array(
               jsonb_build_object('user_id', c_other, 'day', current_date, 'bytes', 0))) s
     where s.user_id = c_other and s.day_bytes = 320 and s.month_bytes = 320
       and s.download_bytes_month = 20::bigint * 1024 * 1024 * 1024;
    insert into __results values ('service: download_sync adds per user/day, zero bytes only read',
        v_n = 1 and (select count(*) from public.download_daily where user_id = c_other) = 1
        and (select count(*) from public.egress_daily where owner_id = c_other) = 0, null);

    select count(*) into v_n
      from public.download_sync(current_date, jsonb_build_array(
               jsonb_build_object('user_id', '99999999-9999-4999-8999-999999999999', 'day', current_date, 'bytes', 10)));
    insert into __results values ('service: download_sync skips unknown accounts',
        v_n = 0 and (select count(*) from public.download_daily
                      where user_id = '99999999-9999-4999-8999-999999999999') = 0, null);

    insert into public.egress_notices (owner_id, period, kind) values (c_owner, current_date, 'alert_day');
    begin
        insert into public.egress_notices (owner_id, period, kind) values (c_owner, current_date, 'alert_day');
        insert into __results values ('service: egress_notices is send-once', false, 'accepted');
    exception when unique_violation then
        insert into __results values ('service: egress_notices is send-once', true, null);
        execute 'set local role service_role';
    end;

    -- members get previews in tiles too: a private board's images are pending
    insert into __results values ('service: list_pending_derivatives includes private boards',
        (select count(*) from public.list_pending_derivatives(array['thumb', 'poster'], 5, 100) p
          where p.storage_key = v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png'
            and p.kind = 'thumb') = 1, null);

    execute 'reset role';

    -- ------------------------------------------------------------------
    -- egress readers: download_target resolves by entry, the owner is exempt
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into __results values ('owner: download_target exempts the owner',
        (select count(*) from public.download_target(v_blob) t
          where t.owner_id = c_owner and t.is_member and t.size_bytes = 1000
            and t.storage_key = v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png') = 1, null);
    insert into __results values ('owner: download_target is empty for text files',
        (select count(*) from public.download_target(v_file)) = 0, null);
    perform public.delete_entry(v_blob, null);
    insert into __results values ('owner: download_target hides trashed rows',
        (select count(*) from public.download_target(v_blob)) = 0, null);
    perform public.restore_entry(v_blob, null);
    insert into __results values ('owner: download_target is back after restore',
        (select count(*) from public.download_target(v_blob)) = 1, null);
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- authenticated may not touch the backend-only RPCs
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        v_json := public.create_blob_entry(null, v_ws, v_root, 'x.png', 'image/png', v_ws::text || '/ffffffff-ffff-4fff-8fff-ffffffffffff.png', 1, c_owner, null);
        insert into __results values ('authenticated: create_blob_entry revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: create_blob_entry revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform public.replace_blob_entry(v_file, v_ws, v_ws::text || '/ffffffff-ffff-4fff-8fff-ffffffffffff.png', 1, 'image/png', c_owner, null);
        insert into __results values ('authenticated: replace_blob_entry revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: replace_blob_entry revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        select count(*) into v_n from public.list_foreign_blob_entries(10);
        insert into __results values ('authenticated: list_foreign_blob_entries revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: list_foreign_blob_entries revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        select count(*) into v_n from public.list_subtree_files(v_root);
        insert into __results values ('authenticated: list_subtree_files revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: list_subtree_files revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform public.record_hub_preview_upload('hub/' || v_ws::text || '/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.png', 1, c_owner);
        insert into __results values ('authenticated: record_hub_preview_upload revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: record_hub_preview_upload revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform public.apply_billing_state(c_owner, 'ultra', 'active', 'year', null, false,
            'sub_self', now(), 'polar:self-upgrade', '{}'::jsonb);
        insert into __results values ('authenticated: apply_billing_state revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: apply_billing_state revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.feedback (email, category, message)
        values ('auth-fb@example.invalid', 'bug', 'nope');
        insert into __results values ('authenticated: cannot insert feedback', false, 'accepted');
    exception when others then
        insert into __results values ('authenticated: cannot insert feedback', true, sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        select count(*) into v_n from public.feedback;
        insert into __results values ('authenticated: cannot read feedback', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('authenticated: cannot read feedback', true, sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        select count(*) into v_n from public.egress_sync(current_date, '[]'::jsonb);
        insert into __results values ('authenticated: egress_sync revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: egress_sync revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        select count(*) into v_n from public.egress_daily;
        insert into __results values ('authenticated: cannot read egress_daily', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('authenticated: cannot read egress_daily', true, sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        select count(*) into v_n from public.download_sync(current_date, '[]'::jsonb);
        insert into __results values ('authenticated: download_sync revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: download_sync revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        select count(*) into v_n from public.download_daily;
        insert into __results values ('authenticated: cannot read download_daily', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('authenticated: cannot read download_daily', true, sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.egress_notices (owner_id, period, kind) values (c_owner, current_date, 'alert_month');
        insert into __results values ('authenticated: cannot insert egress_notices', false, 'accepted');
    exception when others then
        insert into __results values ('authenticated: cannot insert egress_notices', true, sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- editor
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', c_editor, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.entries (workspace_id, parent_id, name, kind) values (v_ws, v_root, 'by-editor', 'folder');
    v_json := public.create_text_file(v_root, 'editor.md', 'text/markdown', 'e', null, null);
    insert into __results values ('editor: writes folders and text files', v_json->>'id' is not null, null);
    insert into __results values ('editor: sees the trash', (select count(*) from public.entries where id = v_old) = 1, null);
    insert into __results values ('editor: still sees the ink and edges of a trashed folder',
        (select count(*) from public.folder_strokes where id = v_gone_stroke) = 1
        and (select count(*) from public.folder_connections
              where workspace_id = v_ws and id = v_gone_edge) = 1, null);
    insert into __results values ('editor: download_target exempts members',
        (select count(*) from public.download_target(v_blob) t where t.is_member and t.owner_id = c_owner) = 1, null);
    insert into __results values ('editor: cannot see pending invites',
        (select count(*) from public.workspace_invites) = 0, null);
    select count(*) into v_n from public.merge_entry_xattrs(v_ws, jsonb_build_array(
        jsonb_build_object('path', '/docs/note.md', 'xattrs', jsonb_build_object('by', 'editor'))), null);
    insert into __results values ('editor: merge_entry_xattrs',
        v_n = 0 and (select xattrs->>'by' = 'editor' from public.entries where id = v_file), null);
    -- the addresses of the people in a folder are the owner's to see
    begin
        perform public.list_workspace_members(v_ws);
        insert into __results values ('editor: list_workspace_members refused', false, 'accepted');
    exception when others then
        insert into __results values ('editor: list_workspace_members refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    insert into __results values ('editor: still sees who is in the folder, without addresses',
        (select count(*) from public.workspace_members where workspace_id = v_ws) >= 2, null);
    insert into __results values ('editor: may join the workspace''s channels',
        private.can_join_channel('file-manager-entries:' || v_ws || ':aaaa:1')
        and private.can_join_channel('file-manager-strokes:' || v_ws || ':aaaa:7'), null);
    -- deleting for good is the owner's: an editor fills the trash, never empties it
    begin
        perform public.purge_entry(v_old);
        insert into __results values ('editor: purge_entry refused', false, 'accepted');
    exception when others then
        insert into __results values ('editor: purge_entry refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        perform public.purge_trash(v_ws);
        insert into __results values ('editor: purge_trash refused', false, 'accepted');
    exception when others then
        insert into __results values ('editor: purge_trash refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    insert into __results values ('editor: what was in the trash is still there',
        (select deleted_at is not null from public.entries where id = v_old), null);
    insert into public.entries (workspace_id, parent_id, name, kind)
    values (v_ws, v_root, 'editor-moved', 'folder')
    returning id into v_moved;
    perform public.create_text_file(v_moved, 'inside.txt', 'text/plain', 'x', null, null);
    select st.stamp into v_stamp from public.entry_subtree_stamp_at(v_ws, '/editor-moved') st;
    v_moved_result := public.delete_moved_entry(v_moved, v_stamp, '/editor-moved', null);
    insert into __results values ('editor: a moved folder goes to the trash, not away for good',
        v_moved_result = 'trashed'
        and (select count(*) from public.entries e
              where e.deleted_at is not null and (e.id = v_moved or e.parent_id = v_moved)) = 2,
        v_moved_result);
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- viewer
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', c_viewer, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.touch_sync_device(v_ws, 'rls-viewer-device');
    insert into __results values ('viewer: stamps a shared workspace it syncs, sees only its own rows',
        (select count(*) from public.sync_devices where workspace_id = v_ws) = 1
        and (select count(*) from public.sync_devices where owner_id = c_viewer) = 1, null);
    begin
        perform public.merge_entry_xattrs(v_ws, jsonb_build_array(
            jsonb_build_object('path', '/docs/note.md', 'xattrs', jsonb_build_object('v', '1'))), null);
        insert into __results values ('viewer: merge_entry_xattrs refused', false, 'accepted');
    exception when others then
        insert into __results values ('viewer: merge_entry_xattrs refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    insert into __results values ('viewer: may join the workspace''s channels',
        private.can_join_channel('file-manager-entries:' || v_ws || ':aaaa:1'), null);
    insert into __results values ('viewer: reads live rows', (select count(*) from public.entries where id = v_file) = 1, null);
    insert into __results values ('viewer: reads content', (select count(*) from public.entry_contents where entry_id = v_file) = 1, null);
    insert into __results values ('viewer: does not see the trash', (select count(*) from public.entries where id = v_old) = 0, null);
    insert into __results values ('viewer: does not see the ink or edges of a trashed folder',
        (select count(*) from public.folder_strokes where id = v_gone_stroke) = 0
        and (select count(*) from public.folder_connections
              where workspace_id = v_ws and id = v_gone_edge) = 0, null);
    insert into __results values ('viewer: download_target exempts members',
        (select count(*) from public.download_target(v_blob) t where t.is_member and t.owner_id = c_owner) = 1, null);
    begin
        insert into public.entries (workspace_id, parent_id, name, kind) values (v_ws, v_root, 'by-viewer', 'folder');
        insert into __results values ('viewer: insert refused', false, 'accepted');
    exception when others then
        insert into __results values ('viewer: insert refused', sqlstate = '42501', sqlerrm);
        execute 'set local role authenticated';
    end;
    update public.entries set xattrs = '{"v":"1"}' where id = v_file;
    insert into __results values ('viewer: update is a no-op', (select xattrs ? 'v' from public.entries where id = v_file) is false, null);
    begin
        v_json := public.create_text_file(v_root, 'viewer.md', 'text/markdown', 'v', null, null);
        insert into __results values ('viewer: create_text_file refused', false, 'accepted');
    exception when others then
        insert into __results values ('viewer: create_text_file refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        perform public.delete_entry(v_file, null);
        insert into __results values ('viewer: delete_entry refused', false, 'accepted');
    exception when others then
        insert into __results values ('viewer: delete_entry refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- stranger (authenticated, not a member)
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into __results values ('stranger: sees nothing', (select count(*) from public.entries where workspace_id = v_ws) = 0, null);
    insert into __results values ('stranger: may not join the workspace''s channels, nor a topic that names none',
        not private.can_join_channel('file-manager-entries:' || v_ws || ':aaaa:1')
        and not private.can_join_channel('file-manager-entries:not-a-uuid:aaaa:1')
        and not private.can_join_channel('room:' || v_ws)
        and not private.can_join_channel(v_ws::text)
        and not private.can_join_channel(null), null);
    insert into __results values ('stranger: download_target on a private board is empty',
        (select count(*) from public.download_target(v_blob)) = 0, null);
    insert into __results values ('stranger: username-less profiles hidden',
        (select count(*) from public.profiles where id in (c_editor, c_viewer)) = 0, null);
    insert into __results values ('stranger: profiles with username visible',
        (select count(*) from public.profiles where id = c_owner) = 1, null);
    insert into __results values ('stranger: cannot see pending invites',
        (select count(*) from public.workspace_invites) = 0, null);
    insert into __results values ('stranger: cannot see bridge_events of others',
        (select count(*) from public.bridge_events where owner_id = c_owner) = 0, null);
    insert into __results values ('stranger: cannot see sync_devices of others',
        (select count(*) from public.sync_devices) = 0, null);
    delete from public.sync_devices where workspace_id = v_ws;
    get diagnostics v_n = row_count;
    insert into __results values ('stranger: cannot delete sync_devices of others', v_n = 0, format('deleted %s', v_n));
    begin
        perform public.touch_sync_device(v_ws, 'rls-stranger-device');
        insert into __results values ('stranger: cannot stamp a workspace it cannot open', false, 'accepted');
    exception when others then
        insert into __results values ('stranger: cannot stamp a workspace it cannot open', sqlstate = '42501', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        v_json := public.folder_read(v_ws, '/');
        insert into __results values ('stranger: folder_read refused', false, 'accepted');
    exception when others then
        insert into __results values ('stranger: folder_read refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- anon: private → nothing; public → live rows only, no writes
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    insert into __results values ('anon: private workspace invisible', (select count(*) from public.entries where workspace_id = v_ws) = 0, null);
    insert into __results values ('anon: download_target on a private board is empty',
        (select count(*) from public.download_target(v_blob)) = 0, null);
    insert into __results values ('anon: preview by token',
        (public.preview_workspace_invite(v_invite_token)->>'email') = 'rls-wait@example.invalid',
        public.preview_workspace_invite(v_invite_token)::text);
    insert into __results values ('anon: preview unknown token is null',
        public.preview_workspace_invite(repeat('f', 64)) is null, null);
    begin
        perform public.claim_workspace_invites();
        insert into __results values ('anon: claim_workspace_invites revoked', false, 'accepted');
    exception when others then
        insert into __results values ('anon: claim_workspace_invites revoked', true, sqlerrm);
        execute 'set local role anon';
    end;
    begin
        perform public.merge_entry_xattrs(v_ws, '[]'::jsonb, null);
        insert into __results values ('anon: merge_entry_xattrs revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: merge_entry_xattrs revoked', true, null);
        execute 'set local role anon';
    end;
    begin
        insert into public.bridge_events (owner_id, step, door, source_type)
        values (c_owner, 'opened', 'list', 'local');
        insert into __results values ('anon: cannot insert bridge_events', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: cannot insert bridge_events', true, null);
        execute 'set local role anon';
    end;
    begin
        perform count(*) from public.sync_devices;
        insert into __results values ('anon: cannot read sync_devices', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: cannot read sync_devices', true, null);
        execute 'set local role anon';
    end;
    begin
        perform public.replace_blob_entry(v_file, v_ws, v_ws::text || '/ffffffff-ffff-4fff-8fff-ffffffffffff.png', 1, 'image/png', c_owner, null);
        insert into __results values ('anon: replace_blob_entry revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: replace_blob_entry revoked', true, null);
        execute 'set local role anon';
    end;
    begin
        select count(*) into v_n from public.plan_limits('pro');
        insert into __results values ('anon: plan_limits revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: plan_limits revoked', true, null);
        execute 'set local role anon';
    end;
    begin
        select count(*) into v_n from public.plan_catalog();
        insert into __results values ('anon: plan_catalog revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: plan_catalog revoked', true, null);
        execute 'set local role anon';
    end;
    begin
        select count(*) into v_n from public.workspace_invites;
        insert into __results values ('anon: cannot select invites', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('anon: cannot select invites', true, sqlerrm);
        execute 'set local role anon';
    end;
    execute 'reset role';

    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    perform private.set_workspace_public(v_ws, 'rls-public', true);
    perform private.set_hub_listing(v_ws, 'suite', array['rls'], true, v_hub_key);
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    insert into __results values ('anon: public live rows visible',
        (select count(*) from public.entries where workspace_id = v_ws and deleted_at is null) > 0, null);
    insert into __results values ('anon: trash invisible', (select count(*) from public.entries where id = v_old) = 0, null);
    insert into __results values ('anon: trashed content invisible', (select count(*) from public.entry_contents where entry_id = v_old) = 0, null);
    insert into __results values ('anon: live content visible', (select count(*) from public.entry_contents where entry_id = v_file) = 1, null);
    insert into __results values ('anon: ink of a trashed folder invisible',
        (select count(*) from public.folder_strokes where id = v_gone_stroke) = 0, null);
    insert into __results values ('anon: edges of a trashed folder invisible',
        (select count(*) from public.folder_connections
          where workspace_id = v_ws and id = v_gone_edge) = 0, null);
    insert into __results values ('anon: ink of a live folder still visible',
        (select count(*) from public.folder_strokes where entry_id = v_root) >= 0
        and (select count(*) from public.folder_connections
              where workspace_id = v_ws and id = '/docs:default-/docs/note.md:default') = 1, null);
    insert into __results values ('anon: download_target charges the owner of a public board',
        (select count(*) from public.download_target(v_blob) t
          where t.owner_id = c_owner and not t.is_member and t.size_bytes = 1000) = 1, null);
    insert into __results values ('anon: download_target offers originals when forks and downloads are allowed',
        (select count(*) from public.download_target(v_blob) t where t.allow_download) = 1, null);
    insert into __results values ('anon: hub_preview_target resolves a listed preview',
        (select count(*) from public.hub_preview_target(v_hub_key) t
          where t.owner_id = c_owner and t.size_bytes = 1234) = 1, null);
    insert into __results values ('anon: hub_preview_target ignores unlisted keys',
        (select count(*) from public.hub_preview_target('hub/' || v_ws::text || '/cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd.png')) = 0, null);
    begin
        select count(*) into v_n from public.egress_sync(current_date, '[]'::jsonb);
        insert into __results values ('anon: egress_sync revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: egress_sync revoked', true, null);
        execute 'set local role anon';
    end;
    begin
        select count(*) into v_n from public.download_sync(current_date, '[]'::jsonb);
        insert into __results values ('anon: download_sync revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: download_sync revoked', true, null);
        execute 'set local role anon';
    end;
    begin
        select count(*) into v_n from public.download_daily;
        insert into __results values ('anon: cannot read download_daily', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('anon: cannot read download_daily', true, sqlerrm);
        execute 'set local role anon';
    end;
    begin
        select count(*) into v_n from public.egress_notices;
        insert into __results values ('anon: cannot read egress_notices', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('anon: cannot read egress_notices', true, sqlerrm);
        execute 'set local role anon';
    end;
    begin
        insert into public.folder_strokes (id, entry_id, workspace_id, z, position, points, color, stroke_width, width, height)
        values (gen_random_uuid(), v_root, v_ws, 1, '{"x":0,"y":0}', '[]', '#000', 1, 1, 1);
        insert into __results values ('anon: cannot write strokes', false, 'accepted');
    exception when others then
        insert into __results values ('anon: cannot write strokes', sqlstate = '42501', sqlerrm);
        execute 'set local role anon';
    end;
    begin
        perform public.apply_billing_state(c_owner, 'ultra', 'active', 'year', null, false,
            'sub_anon', now(), 'polar:anon-upgrade', '{}'::jsonb);
        insert into __results values ('anon: apply_billing_state revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: apply_billing_state revoked', true, null);
        execute 'set local role anon';
    end;
    begin
        insert into public.feedback (email, category, message)
        values ('anon-fb@example.invalid', 'other', 'nope');
        insert into __results values ('anon: cannot insert feedback', false, 'accepted');
    exception when others then
        insert into __results values ('anon: cannot insert feedback', true, sqlerrm);
        execute 'set local role anon';
    end;
    begin
        select count(*) into v_n from public.feedback;
        insert into __results values ('anon: cannot read feedback', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('anon: cannot read feedback', true, sqlerrm);
        execute 'set local role anon';
    end;
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- allow_fork off: no originals for visitors and no forks; back on after
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    perform private.set_workspace_public(v_ws, 'rls-public', false);
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    insert into __results values ('anon: download_target withholds originals when the author disallows downloads',
        (select count(*) from public.download_target(v_blob) t
          where not t.allow_download and not t.is_member) = 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        perform public.fork_workspace(v_ws);
        insert into __results values ('stranger: fork refused when the author disallows forks', false, 'accepted');
    exception when others then
        insert into __results values ('stranger: fork refused when the author disallows forks',
            sqlerrm like '%does not allow forks%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    perform private.set_workspace_public(v_ws, 'rls-public', true);
    perform set_config('request.jwt.claims', '', true);

    -- ------------------------------------------------------------------
    -- fork: rows carry the source prefix and are listed for re-key
    -- ------------------------------------------------------------------
    insert into private.rate_events (actor, action)
    select c_other, 'fork' from generate_series(1, 20);
    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        perform public.fork_workspace(v_ws);
        insert into __results values ('fork: 20 an hour per account', false, 'accepted');
    exception when others then
        insert into __results values ('fork: 20 an hour per account', sqlerrm like '%too many forks%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';
    delete from private.rate_events where actor = c_other and action = 'fork';
    -- two edges between the same pair with the same handles, under different
    -- ids: the copy mints one id for both
    insert into public.folder_connections (id, entry_id, workspace_id, from_entry, to_entry)
    values ('twin-1', v_root, v_ws, v_root, v_blob), ('twin-2', v_root, v_ws, v_root, v_blob);
    execute 'set local role authenticated';
    v_fork := public.fork_workspace(v_ws);
    execute 'reset role';
    insert into __results values ('fork: every live row is copied under the same path, texts with their content',
        not exists (
            (select e.path, c.content from public.entries e
               left join public.entry_contents c on c.entry_id = e.id
              where e.workspace_id = v_ws and e.deleted_at is null
             except
             select e.path, c.content from public.entries e
               left join public.entry_contents c on c.entry_id = e.id
              where e.workspace_id = v_fork)
            union all
            (select e.path, c.content from public.entries e
               left join public.entry_contents c on c.entry_id = e.id
              where e.workspace_id = v_fork
             except
             select e.path, c.content from public.entries e
               left join public.entry_contents c on c.entry_id = e.id
              where e.workspace_id = v_ws and e.deleted_at is null))
        and (select count(*) from public.entries where workspace_id = v_fork) > 2,
        (select count(*)::text from public.entries where workspace_id = v_fork));
    insert into __results values ('fork: two edges that would get one id are copied as one',
        (select count(*) from public.folder_connections c
           join public.entries f on f.id = c.from_entry and f.parent_id is null
           join public.entries t on t.id = c.to_entry and t.storage_key is not null
          where c.workspace_id = v_fork) = 1, null);
    delete from public.folder_connections where workspace_id in (v_ws, v_fork) and (id like 'twin-%'
        or id in (select c.id from public.folder_connections c
                    join public.entries f on f.id = c.from_entry and f.parent_id is null
                    join public.entries t on t.id = c.to_entry and t.storage_key is not null
                   where c.workspace_id = v_fork));
    execute 'set local role authenticated';
    insert into __results values ('fork: a stranger is metered on the public source',
        (select count(*) from public.download_target(v_blob) t where t.owner_id = c_owner and not t.is_member) = 1, null);
    -- the fork row still points at the source's key, yet the forker owns it
    insert into __results values ('fork: download_target attributes by entry, not by key prefix',
        (select count(*) from public.entries e
           cross join lateral public.download_target(e.id) t
          where e.workspace_id = v_fork and e.storage_key is not null
            and t.owner_id = c_other and t.is_member
            and t.storage_key like v_ws::text || '/%') = 1, null);
    execute 'reset role';
    execute 'set local role service_role';
    insert into __results values ('fork: foreign-prefixed rows queued for re-key',
        (select count(*) from public.list_foreign_blob_entries(100) f where f.workspace_id = v_fork) = 1, null);
    -- the sweep reads on from the last row it saw, so rows that never copy
    -- do not hold back the ones behind them
    insert into __results values ('fork: the re-key list goes on after a given row and ends',
        (select count(*) from public.list_foreign_blob_entries(100) f
          cross join lateral public.list_foreign_blob_entries(100, f.created_at, f.id) rest
          where f.workspace_id = v_fork and rest.id = f.id) = 0
        and (select count(*) from public.list_foreign_blob_entries(100, now() + interval '1 day', null)) = 0
        and (select count(*) from public.list_foreign_blob_entries(100, '-infinity', null) f where f.workspace_id = v_fork) = 1, null);
    insert into __results values ('fork: source rows are not re-keyed',
        (select count(*) from public.list_subtree_files(v_root)) = 0, null);
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- previews (entry_derivatives): pending on a public board → decided →
    -- handed to non-members by download_target; prune retires the rows of
    -- blobs nobody references; the owner quota never counts them. After
    -- the fork block: these extra blobs would change what the fork clones
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    select used_bytes into v_used from private.owner_usage(c_owner);
    select live_bytes + trash_bytes into v_ws_used from private.workspace_usage(v_ws);
    v_deriv := 'deriv/' || v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd/thumb.webp';

    perform set_config('request.jwt.claims', '', true);
    execute 'set local role service_role';
    v_json := public.create_blob_entry(null, v_ws, v_root, 'clip.mp4', 'video/mp4',
        v_ws::text || '/13131313-1313-4313-8313-131313131313.mp4', 2000, c_owner, null);
    v_video := (v_json->>'id')::uuid;
    v_json := public.create_blob_entry(null, v_ws, v_root, 'retry.jpg', 'image/jpeg',
        v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg', 3000, c_owner, null);
    v_retry := (v_json->>'id')::uuid;

    insert into __results values ('service: list_pending_derivatives maps image → thumb, video → poster',
        (select count(*) from public.list_pending_derivatives(array['thumb', 'poster'], 5, 100) p
          where (p.storage_key, p.kind) in (
              (v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png', 'thumb'),
              (v_ws::text || '/13131313-1313-4313-8313-131313131313.mp4', 'poster'),
              (v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg', 'thumb'))) = 3, null);
    insert into __results values ('service: list_pending_derivatives leaves video out when posters are off',
        (select count(*) from public.list_pending_derivatives(array['thumb'], 5, 100) p
          where p.storage_key like v_ws::text || '/%' and p.kind = 'poster') = 0, null);

    insert into __results values ('service: record_derivative ready',
        public.record_derivative(v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png', 'thumb', 'ready',
            v_deriv, 600, 1600, 1200, null), null);
    begin
        perform public.record_derivative(v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg', 'thumb', 'ready',
            v_deriv, 600, 1600, 1200, null);
        insert into __results values ('service: record_derivative refuses a key not derived from the blob', false, 'accepted');
    exception when others then
        insert into __results values ('service: record_derivative refuses a key not derived from the blob',
            sqlerrm like '%does not derive%', sqlerrm);
        execute 'set local role service_role';
    end;
    insert into __results values ('service: record_derivative ignores a blob no entry references',
        not public.record_derivative(v_ws::text || '/15151515-1515-4515-8515-151515151515.png', 'thumb', 'ready',
                'deriv/' || v_ws::text || '/15151515-1515-4515-8515-151515151515/thumb.webp', 10, 1, 1, null)
        and (select count(*) from public.entry_derivatives
              where storage_key = v_ws::text || '/15151515-1515-4515-8515-151515151515.png') = 0, null);

    perform public.record_derivative(v_ws::text || '/13131313-1313-4313-8313-131313131313.mp4', 'poster', 'skipped',
        null, null, null, null, 'small');
    insert into __results values ('service: decided blobs are no longer pending',
        (select count(*) from public.list_pending_derivatives(array['thumb', 'poster'], 5, 100) p
          where p.storage_key in (v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png',
                                  v_ws::text || '/13131313-1313-4313-8313-131313131313.mp4')) = 0, null);

    perform public.fail_derivative(v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg', 'thumb', 'first', 60);
    v_n := public.fail_derivative(v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg', 'thumb', 'second', 60);
    insert into __results values ('service: fail_derivative counts attempts and backs off',
        v_n = 2 and (select status = 'failed' and last_error = 'second' and next_attempt_at > now()
                       from public.entry_derivatives
                      where storage_key = v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg'),
        format('attempts=%s', v_n));
    insert into __results values ('service: a failed blob waits for its backoff',
        (select count(*) from public.list_pending_derivatives(array['thumb'], 5, 100) p
          where p.storage_key = v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg') = 0, null);
    insert into __results values ('service: fail_derivative never demotes a decided row',
        public.fail_derivative(v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png', 'thumb', 'late', 60) = 0
        and (select status from public.entry_derivatives
              where storage_key = v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png' and kind = 'thumb') = 'ready', null);
    begin
        insert into public.entry_derivatives (storage_key, kind, status)
        values (v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg', 'poster', 'skipped');
        insert into __results values ('service: no direct writes to entry_derivatives', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('service: no direct writes to entry_derivatives', true, null);
        execute 'set local role service_role';
    end;
    execute 'reset role';

    -- past its backoff: pending again; out of attempts: a dead letter; in
    -- the trash, the file's own or its workspace's: left alone until restored
    update public.entry_derivatives set next_attempt_at = now() - interval '1 minute'
     where storage_key = v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg';
    execute 'set local role service_role';
    insert into __results values ('service: a failed blob past its backoff is pending again',
        (select count(*) from public.list_pending_derivatives(array['thumb'], 5, 100) p
          where p.storage_key = v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg' and p.attempts = 2) = 1, null);
    insert into __results values ('service: no attempts left is a dead letter',
        (select count(*) from public.list_pending_derivatives(array['thumb'], 2, 100) p
          where p.storage_key = v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg') = 0, null);
    execute 'reset role';
    update public.workspaces set deleted_at = now() where id = v_ws;
    execute 'set local role service_role';
    insert into __results values ('service: a workspace in the trash gets no previews',
        (select count(*) from public.list_pending_derivatives(array['thumb', 'poster'], 5, 100) p
          where p.storage_key like v_ws::text || '/%') = 0, null);
    execute 'reset role';
    update public.workspaces set deleted_at = null where id = v_ws;
    update public.entries set deleted_at = now() where id = v_retry;
    execute 'set local role service_role';
    insert into __results values ('service: a trashed blob gets no preview',
        (select count(*) from public.list_pending_derivatives(array['thumb'], 5, 100) p
          where p.storage_key = v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg') = 0, null);
    execute 'reset role';
    update public.entries set deleted_at = null where id = v_retry;
    execute 'set local role service_role';
    insert into __results values ('service: a restored blob is pending again',
        (select count(*) from public.list_pending_derivatives(array['thumb'], 5, 100) p
          where p.storage_key = v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg') = 1, null);
    execute 'reset role';
    update public.entries set deleted_at = now() where id = v_retry;

    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    insert into __results values ('previews: owner and workspace usage do not count them',
        (select used_bytes from private.owner_usage(c_owner)) = v_used + 5000
        and (select live_bytes + trash_bytes from private.workspace_usage(v_ws)) = v_ws_used + 5000,
        format('owner +%s, workspace +%s (the two new blobs are 5000)',
               (select used_bytes from private.owner_usage(c_owner)) - v_used,
               (select live_bytes + trash_bytes from private.workspace_usage(v_ws)) - v_ws_used));

    execute 'set local role authenticated';
    insert into __results values ('owner: download_target stays exempt and reports the preview',
        (select count(*) from public.download_target(v_blob) t
          where t.is_member and t.deriv_key = v_deriv and t.deriv_kind = 'thumb') = 1, null);
    begin
        select count(*) into v_n from public.entry_derivatives;
        insert into __results values ('authenticated: cannot read entry_derivatives', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('authenticated: cannot read entry_derivatives', true, sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        select count(*) into v_n from public.list_pending_derivatives(array['thumb'], 5, 10);
        insert into __results values ('authenticated: list_pending_derivatives revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: list_pending_derivatives revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform public.record_derivative(v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png', 'thumb', 'skipped',
            null, null, null, null, 'x');
        insert into __results values ('authenticated: record_derivative revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: record_derivative revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform private.record_derivative(v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png', 'thumb', 'skipped',
            null, null, null, null, 'x');
        insert into __results values ('authenticated: private.record_derivative revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: private.record_derivative revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform public.fail_derivative(v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png', 'thumb', 'x', 1);
        insert into __results values ('authenticated: fail_derivative revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: fail_derivative revoked', true, null);
        execute 'set local role authenticated';
    end;
    begin
        perform public.prune_entry_derivatives(1);
        insert into __results values ('authenticated: prune_entry_derivatives revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('authenticated: prune_entry_derivatives revoked', true, null);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    insert into __results values ('anon: download_target hands a non-member the ready preview',
        (select count(*) from public.download_target(v_blob) t
          where t.owner_id = c_owner and not t.is_member and t.size_bytes = 1000
            and t.deriv_key = v_deriv and t.deriv_size_bytes = 600 and t.deriv_kind = 'thumb') = 1, null);
    insert into __results values ('anon: no preview while the blob is only skipped',
        (select count(*) from public.download_target(v_video) t
          where not t.is_member and t.deriv_key is null and t.deriv_kind is null) = 1, null);
    begin
        select count(*) into v_n from public.entry_derivatives;
        insert into __results values ('anon: cannot read entry_derivatives', v_n = 0, format('count=%s', v_n));
    exception when insufficient_privilege then
        insert into __results values ('anon: cannot read entry_derivatives', true, sqlerrm);
        execute 'set local role anon';
    end;
    begin
        select count(*) into v_n from public.list_pending_derivatives(array['thumb'], 5, 10);
        insert into __results values ('anon: list_pending_derivatives revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: list_pending_derivatives revoked', true, null);
        execute 'set local role anon';
    end;
    begin
        perform public.record_derivative(v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png', 'thumb', 'skipped',
            null, null, null, null, 'x');
        insert into __results values ('anon: record_derivative revoked', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('anon: record_derivative revoked', true, null);
        execute 'set local role anon';
    end;
    execute 'reset role';

    -- prune: the row of a blob nothing references goes and its object is
    -- queued; referenced rows stay (the trashed retry.jpg included). A
    -- re-decision that drops an object queues it as well
    insert into public.entry_derivatives (storage_key, kind, status, deriv_key, deriv_size_bytes)
    values (v_ws::text || '/16161616-1616-4616-8616-161616161616.png', 'thumb', 'ready',
            'deriv/' || v_ws::text || '/16161616-1616-4616-8616-161616161616/thumb.webp', 10);
    execute 'set local role service_role';
    v_n := public.prune_entry_derivatives(10000);
    insert into __results values ('service: prune drops previews of unreferenced blobs and queues their objects',
        v_n >= 1
        and (select count(*) from public.entry_derivatives
              where storage_key = v_ws::text || '/16161616-1616-4616-8616-161616161616.png') = 0
        and (select count(*) from public.blob_deletions
              where storage_key = 'deriv/' || v_ws::text || '/16161616-1616-4616-8616-161616161616/thumb.webp') = 1,
        format('pruned=%s', v_n));
    insert into __results values ('service: prune keeps previews of referenced blobs',
        (select count(*) from public.entry_derivatives
          where storage_key in (v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png',
                                v_ws::text || '/14141414-1414-4414-8414-141414141414.jpg')) = 2, null);
    perform public.record_derivative(v_ws::text || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png', 'thumb', 'skipped',
        null, null, 1600, 1200, 'not_smaller');
    insert into __results values ('service: a re-decision that drops the object queues it',
        (select count(*) from public.blob_deletions where storage_key = v_deriv) = 1, null);
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- Hub post-moderation
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    begin
        perform public.report_hub_listing(v_ws, 'spam');
        insert into __results values ('anon: report_hub_listing revoked', false, 'accepted');
    exception when others then
        insert into __results values ('anon: report_hub_listing revoked', true, sqlerrm);
        execute 'set local role anon';
    end;
    execute 'reset role';

    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        perform public.report_hub_listing(v_ws, 'spam');
        insert into __results values ('owner: cannot report own listing', false, 'accepted');
    exception when others then
        insert into __results values ('owner: cannot report own listing', sqlerrm like '%own workspace%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    -- the board is public here: a visitor reads it, and still holds no channel
    insert into __results values ('other: a public board opens no channel to a signed-in visitor',
        (select is_public from public.workspaces where id = v_ws)
        and not private.can_join_channel('file-manager-entries:' || v_ws || ':aaaa:1'), null);
    perform public.report_hub_listing(v_ws, 'spam from other');
    insert into __results values ('other: hub_listing_reported is true after report',
        public.hub_listing_reported(v_ws) is true, null);
    begin
        perform public.report_hub_listing(v_ws, 'again');
        insert into __results values ('other: duplicate report refused', false, 'accepted');
    exception when others then
        insert into __results values ('other: duplicate report refused', sqlerrm like '%already reported%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';
    insert into __results values ('other: first report accepted',
        (select count(*) from private.hub_reports r where r.workspace_id = v_ws) = 1, null);

    perform set_config('request.jwt.claims', json_build_object('sub', c_young, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.report_hub_listing(v_ws, 'too new');
    insert into __results values ('young: report accepted but listing still visible',
        (select hidden_at is null from public.hub_publications where source_workspace_id = v_ws), null);
    execute 'reset role';

    -- the editor already reported three other boards this week: a fourth
    -- report is kept for the moderator and does not weigh on the card
    insert into public.workspaces (id, owner_id, name)
    select ('5eed0000-0000-4000-8000-00000000000' || g)::uuid, c_buyer, 'reported ' || g
      from generate_series(1, 3) g;
    insert into private.hub_reports (workspace_id, reporter_id, reason, created_at)
    select ('5eed0000-0000-4000-8000-00000000000' || g)::uuid, c_editor, 'earlier', now() - interval '1 day'
      from generate_series(1, 3) g;
    perform set_config('request.jwt.claims', json_build_object('sub', c_editor, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.report_hub_listing(v_ws, 'spam from editor');
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', c_viewer, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.report_hub_listing(v_ws, 'spam from viewer');
    execute 'reset role';
    insert into __results values ('auto-hide: an account that reported three other boards this week does not count',
        (select count(*) from private.hub_reports r where r.workspace_id = v_ws) = 4
        and (select hidden_at is null from public.hub_publications where source_workspace_id = v_ws), null);

    -- a board someone forked takes one more report
    update public.hub_publications set fork_count = 1 where source_workspace_id = v_ws;
    perform set_config('request.jwt.claims', json_build_object('sub', c_buyer, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.report_hub_listing(v_ws, 'spam from buyer');
    execute 'reset role';
    insert into __results values ('auto-hide: three qualified reports do not hide a forked board',
        (select hidden_at is null from public.hub_publications where source_workspace_id = v_ws), null);
    update public.hub_publications set fork_count = 0 where source_workspace_id = v_ws;
    perform private.maybe_auto_hide_hub_listing(v_ws);

    insert into __results values ('auto-hide: three qualified reports hide the listing',
        (select hidden_at is not null and hidden_reason = 'reports'
           from public.hub_publications where source_workspace_id = v_ws), null);
    insert into __results values ('auto-hide: listing_hidden mail queued, the moderator not told yet',
        (select count(*) from public.moderation_mail m
          where m.workspace_id = v_ws and m.kind = 'listing_hidden'
            and m.reason = 'reports' and m.moderator_notified_at is null) = 1, null);

    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    insert into __results values ('anon: hidden hub row invisible',
        (select count(*) from public.hub_publications where source_workspace_id = v_ws) = 0, null);
    insert into __results values ('anon: list_hub_publications omits hidden',
        (select count(*) from public.list_hub_publications() p where p.workspace_id = v_ws) = 0, null);
    -- the cover is served by GET /hub-preview through this reader: a hidden
    -- card must stop resolving for whoever saved the key, not only disappear
    -- from the gallery
    insert into __results values ('anon: hub_preview_target refuses a hidden listing',
        (select count(*) from public.hub_preview_target(v_hub_key)) = 0, null);
    execute 'reset role';

    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into __results values ('owner: hidden hub row still readable',
        (select count(*) from public.hub_publications where source_workspace_id = v_ws and hidden_at is not null) = 1, null);
    insert into __results values ('owner: hub_preview_target still resolves their hidden cover',
        (select count(*) from public.hub_preview_target(v_hub_key) t where t.owner_id = c_owner) = 1, null);
    begin
        perform public.moderate_hub_listing(v_ws, 'unhide', null);
        insert into __results values ('owner: moderate_hub_listing refused', false, 'accepted');
    exception when others then
        insert into __results values ('owner: moderate_hub_listing refused', sqlerrm like '%not an admin%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    perform set_config('request.jwt.claims', json_build_object('sub', c_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.moderate_hub_listing(v_ws, 'unhide', null);
    insert into __results values ('admin: unhide clears hidden_at',
        (select hidden_at is null from public.hub_publications where source_workspace_id = v_ws), null);
    execute 'reset role';

    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    insert into __results values ('anon: listing visible after unhide',
        (select count(*) from public.list_hub_publications() p where p.workspace_id = v_ws) = 1, null);
    execute 'reset role';

    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.remove_from_hub(v_ws);
    perform public.set_hub_listing(v_ws, 'suite', array['rls', 'мудборд', 'café-2026'], true, v_hub_key);
    execute 'reset role';
    insert into __results values ('hub: tags in any script are kept',
        (select tags = array['rls', 'мудборд', 'café-2026'] from public.hub_publications where source_workspace_id = v_ws), null);
    execute 'set local role authenticated';
    begin
        perform public.set_hub_listing(v_ws, 'suite', array['Rls'], true, v_hub_key);
        insert into __results values ('hub: an uppercase tag is refused', false, 'accepted');
    exception when others then
        insert into __results values ('hub: an uppercase tag is refused', sqlerrm like '%invalid tag%', sqlerrm);
    end;
    begin
        perform public.set_hub_listing(v_ws, 'suite', array['two words'], true, v_hub_key);
        insert into __results values ('hub: a tag with a space is refused', false, 'accepted');
    exception when others then
        insert into __results values ('hub: a tag with a space is refused', sqlerrm like '%invalid tag%', sqlerrm);
    end;
    -- zero-width space, right-to-left override, a blank filler, a variation selector
    foreach v_state in array array['de' || chr(8203) || 'sign', chr(8238) || 'ngised', 'ab' || chr(12644), 'ab' || chr(65039)] loop
        begin
            perform public.set_hub_listing(v_ws, 'suite', array[v_state], true, v_hub_key);
            insert into __results values ('hub: a tag with a character nobody sees is refused', false, 'accepted');
        exception when others then
            insert into __results values ('hub: a tag with a character nobody sees is refused', sqlerrm like '%invalid tag%', sqlerrm);
        end;
    end loop;
    -- what a client does not expect in rows it reads: xattrs are a flat
    -- object of strings, a stroke's numbers are finite
    foreach v_state in array array['{"view": 5}', '{"view": {"a": "b"}}', '{"view": ["a"]}', '{"view": null}', '["view"]', '"view"'] loop
        begin
            update public.entries set xattrs = v_state::jsonb where id = v_root;
            insert into __results values ('entries: xattrs other than strings by name are refused', false, v_state);
        exception when check_violation then
            insert into __results values ('entries: xattrs other than strings by name are refused', true, null);
        end;
        begin
            update public.workspaces set xattrs = v_state::jsonb where id = v_ws;
            insert into __results values ('workspaces: xattrs other than strings by name are refused', false, v_state);
        exception when check_violation then
            insert into __results values ('workspaces: xattrs other than strings by name are refused', true, null);
        end;
    end loop;
    update public.entries set xattrs = xattrs || '{"suite_note": "a string"}' where id = v_root;
    update public.entries set xattrs = xattrs - 'suite_note' where id = v_root;
    foreach v_state in array array['z', 'stroke_width', 'width', 'height'] loop
        foreach v_stamp in array array['NaN', 'Infinity', '-Infinity'] loop
            begin
                execute format('insert into public.folder_strokes (id, entry_id, workspace_id, z, position, points, color, stroke_width, width, height)
                    select gen_random_uuid(), $1, $2, n.z, ''{"x":0,"y":0}'', ''[]'', ''#000'', n.stroke_width, n.width, n.height
                      from jsonb_populate_record(null::public.folder_strokes,
                               jsonb_build_object(''z'', 1, ''stroke_width'', 1, ''width'', 1, ''height'', 1) || jsonb_build_object(%L, %L)) n',
                    v_state, v_stamp) using v_root, v_ws;
                insert into __results values ('strokes: a number that is not finite is refused', false, v_state || ' ' || v_stamp);
            exception when check_violation then
                insert into __results values ('strokes: a number that is not finite is refused', true, null);
            end;
        end loop;
    end loop;
    perform public.set_hub_listing(v_ws, 'suite', array['rls'], true, v_hub_key);
    execute 'reset role';

    -- A cover and its object. The collector deletes what nothing references,
    -- and a cover is referenced by no listing before it is published and
    -- after it is taken off one
    update private.hub_preview_uploads set created_at = now() - interval '40 days' where storage_key = v_hub_key;
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.set_hub_listing(v_ws, 'suite again', array['rls'], true, v_hub_key);
    execute 'reset role';
    insert into __results values ('hub: the cover a listing already has is saved again however old its upload',
        (select description = 'suite again' and preview_key = v_hub_key
           from public.hub_publications where source_workspace_id = v_ws), null);
    insert into private.hub_preview_uploads (storage_key, workspace_id, size_bytes, uploaded_by, created_at)
    values ('hub/' || v_ws::text || '/cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd.png', v_ws, 10, c_owner, now() - interval '5 days'),
           ('hub/' || v_ws::text || '/efefefef-efef-4fef-8fef-efefefefefef.png', v_ws, 10, c_owner, now() - interval '8 days');
    insert into __results values ('hub: an unlisted cover keeps its object for a week, not longer',
        private.blob_references(array[
            'hub/' || v_ws::text || '/cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd.png',
            'hub/' || v_ws::text || '/efefefef-efef-4fef-8fef-efefefefefef.png'])
        = jsonb_build_object(
            'hub/' || v_ws::text || '/cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd.png', true,
            'hub/' || v_ws::text || '/efefefef-efef-4fef-8fef-efefefefefef.png', false), null);
    execute 'set local role authenticated';
    begin
        perform public.set_hub_listing(v_ws, 'suite', array['rls'], true,
            'hub/' || v_ws::text || '/efefefef-efef-4fef-8fef-efefefefefef.png');
        insert into __results values ('hub: a cover uploaded too long ago is not published', false, 'accepted');
    exception when others then
        insert into __results values ('hub: a cover uploaded too long ago is not published', sqlerrm like '%upload the picture again%', sqlerrm);
        execute 'set local role authenticated';
    end;
    perform public.set_hub_listing(v_ws, 'suite', array['rls'], true,
        'hub/' || v_ws::text || '/cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd.png');
    execute 'reset role';
    insert into __results values ('hub: a cover replaced on a listing is queued and gets its week again',
        (select count(*) from public.blob_deletions where storage_key = v_hub_key) >= 1
        and (select created_at > now() - interval '1 minute' from private.hub_preview_uploads where storage_key = v_hub_key)
        and (private.blob_references(array[v_hub_key]) ->> v_hub_key)::boolean, null);
    execute 'set local role authenticated';
    perform public.set_hub_listing(v_ws, 'suite', array['rls'], true, v_hub_key);
    execute 'reset role';
    insert into __results values ('re-list: old qualified reports auto-hide again',
        (select hidden_reason = 'reports' from public.hub_publications where source_workspace_id = v_ws), null);

    perform set_config('request.jwt.claims', json_build_object('sub', c_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.moderate_hub_listing(v_ws, 'make_private', 'illegal content in the suite');
    execute 'reset role';
    insert into __results values ('admin: make_private clears the public slug',
        (select is_public is not true and slug is null from public.workspaces where id = v_ws), null);
    insert into __results values ('admin: make_private drops the Hub row',
        (select count(*) from public.hub_publications where source_workspace_id = v_ws) = 0, null);
    insert into __results values ('admin: listing_made_private mail queued',
        (select count(*) from public.moderation_mail m
          where m.workspace_id = v_ws and m.kind = 'listing_made_private') = 1, null);

    -- Realtime's table carries our policy wherever Realtime exists, and
    -- nothing lets anon in (the policy is for authenticated alone)
    insert into __results values ('realtime: only members may join a channel, by one policy',
        to_regclass('realtime.messages') is null
        or ((select count(*) from pg_policies
              where schemaname = 'realtime' and tablename = 'messages'
                and policyname = 'pile_workspace_channels'
                and cmd = 'SELECT' and roles = '{authenticated}') = 1
            and not has_function_privilege('anon', 'private.can_join_channel(text)', 'execute')), null);

    execute 'set local role service_role';
    insert into __results values ('service: moderation_digest_payload is json',
        jsonb_typeof(public.moderation_digest_payload()) = 'object', null);
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- row fences (abuse caps, not the byte quota)
    -- ------------------------------------------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        insert into public.folder_strokes (id, entry_id, workspace_id, z, position, points,
                                           color, stroke_width, width, height)
        values (gen_random_uuid(), v_folder, v_ws, 1, '{"x":0,"y":0}',
                jsonb_build_array(repeat('x', 33000)), '#000', 1, 1, 1);
        insert into __results values ('limits: stroke points 32 KiB cap', false, 'accepted');
    exception when others then
        insert into __results values ('limits: stroke points 32 KiB cap',
            sqlerrm like '%32768 bytes points limit%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.folder_strokes (id, entry_id, workspace_id, z, position, points,
                                           color, stroke_width, width, height)
        values (gen_random_uuid(), v_folder, v_ws, 1,
                jsonb_build_object('x', 0, 'y', 0, 'blob', repeat('x', 600)),
                '[]', '#000', 1, 1, 1);
        insert into __results values ('limits: stroke position 512 B cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: stroke position 512 B cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.folder_strokes (id, entry_id, workspace_id, z, position, points,
                                           color, stroke_width, width, height)
        values (gen_random_uuid(), v_folder, v_ws, 1, '{"x":0,"y":0}', '[]',
                repeat('a', 65), 1, 1, 1);
        insert into __results values ('limits: stroke color 64 cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: stroke color 64 cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.folder_strokes (id, entry_id, workspace_id, z, position, points,
                                           color, stroke_width, width, height, updated_by_client)
        values (gen_random_uuid(), v_folder, v_ws, 1, '{"x":0,"y":0}', '[]', '#000', 1, 1, 1,
                repeat('x', 65));
        insert into __results values ('limits: stroke updated_by_client 64 cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: stroke updated_by_client 64 cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.folder_connections (id, entry_id, workspace_id, from_entry, to_entry, props)
        values (repeat('a', 2049), v_folder, v_ws, v_folder, v_file, '{}');
        insert into __results values ('limits: connection id 2048 cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: connection id 2048 cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.folder_connections (id, entry_id, workspace_id, from_entry, to_entry, props)
        values ('fat-props', v_folder, v_ws, v_folder, v_file,
                jsonb_build_object('blob', repeat('x', 9000)));
        insert into __results values ('limits: connection props 8 KiB cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: connection props 8 KiB cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.folder_connections (id, entry_id, workspace_id, from_entry, to_entry, props)
        values ('fat-label', v_folder, v_ws, v_folder, v_file,
                jsonb_build_object('label', repeat('x', 501)));
        insert into __results values ('limits: connection label 500 cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: connection label 500 cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.entries (workspace_id, parent_id, name, kind, updated_by_client)
        values (v_ws, v_root, 'fat-client', 'folder', repeat('x', 65));
        insert into __results values ('limits: entries updated_by_client 64 cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: entries updated_by_client 64 cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.quota_wall_events (owner_id, kind, answer)
        values (c_owner, 'quota', repeat('a', 2001));
        insert into __results values ('limits: quota_wall answer 2000 cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: quota_wall answer 2000 cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        update public.quota_wall_events set kind = 'hub_limit' where owner_id = c_owner;
        insert into __results values ('limits: quota_wall rows change only their answer', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('limits: quota_wall rows change only their answer', true, null);
        execute 'set local role authenticated';
    end;
    insert into public.quota_wall_events (owner_id, kind, created_at)
    values (c_owner, 'quota', now() - interval '3 days');
    insert into __results values ('limits: a row''s day is the server''s, not the client''s',
        (select count(*) from public.quota_wall_events
          where owner_id = c_owner and created_at < now() - interval '1 day') = 0, null);
    begin
        insert into public.quota_wall_events (owner_id, kind)
        select c_owner, 'quota' from generate_series(1, 201);
        insert into __results values ('limits: quota_wall 200 rows a day per account', false, 'accepted');
    exception when others then
        insert into __results values ('limits: quota_wall 200 rows a day per account',
            sqlerrm like '%rows_limit_exceeded%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.bridge_events (owner_id, step, door, source_type)
        select c_owner, 'opened', 'list', 'browser' from generate_series(1, 1001);
        insert into __results values ('limits: bridge_events 1000 rows a day per account', false, 'accepted');
    exception when others then
        insert into __results values ('limits: bridge_events 1000 rows a day per account',
            sqlerrm like '%rows_limit_exceeded%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.quota_wall_events (owner_id, kind, file_mime)
        values (c_owner, 'quota', repeat('m', 256));
        insert into __results values ('limits: quota_wall file_mime 255 cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: quota_wall file_mime 255 cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.bridge_events (owner_id, step, door, source_type, largest_file_mime)
        values (c_owner, 'opened', 'list', 'browser', repeat('m', 256));
        insert into __results values ('limits: bridge_events file_mime 255 cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: bridge_events file_mime 255 cap', true, null);
        execute 'set local role authenticated';
    end;
    begin
        insert into public.bridge_events (owner_id, step, door, source_type, bytes_by_kind)
        values (c_owner, 'opened', 'list', 'browser', jsonb_build_object('blob', repeat('x', 5000)));
        insert into __results values ('limits: bridge_events bytes_by_kind 4 KiB cap', false, 'accepted');
    exception when check_violation then
        insert into __results values ('limits: bridge_events bytes_by_kind 4 KiB cap', true, null);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    update public.billing_accounts
       set max_entries = (select count(*) from public.entries e join public.workspaces w on w.id = e.workspace_id where w.owner_id = c_owner)
     where owner_id = c_owner;
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        insert into public.entries (workspace_id, parent_id, name, kind) values (v_ws, v_root, 'over-limit', 'folder');
        insert into __results values ('limits: max_entries on direct insert', false, 'accepted');
    exception when others then
        insert into __results values ('limits: max_entries on direct insert', sqlerrm like '%entries_limit_exceeded%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        v_json := public.create_text_file(v_root, 'over.md', 'text/markdown', 'x', null, null);
        insert into __results values ('limits: max_entries in create_text_file', false, 'accepted');
    exception when others then
        insert into __results values ('limits: max_entries in create_text_file', sqlerrm like '%entries_limit_exceeded%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        perform public.create_workspace('over-limit-board');
        insert into __results values ('limits: max_entries in create_workspace', false, 'accepted');
    exception when others then
        insert into __results values ('limits: max_entries in create_workspace', sqlerrm like '%entries_limit_exceeded%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    update public.billing_accounts
       set max_strokes = (select count(*) from public.folder_strokes s
                            join public.workspaces w on w.id = s.workspace_id
                           where w.owner_id = c_owner)
     where owner_id = c_owner;
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        insert into public.folder_strokes (id, entry_id, workspace_id, z, position, points,
                                           color, stroke_width, width, height)
        values (gen_random_uuid(), v_folder, v_ws, 1, '{"x":0,"y":0}', '[]', '#000', 1, 1, 1);
        insert into __results values ('limits: max_strokes on insert', false, 'accepted');
    exception when others then
        insert into __results values ('limits: max_strokes on insert', sqlerrm like '%strokes_limit_exceeded%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    update public.billing_accounts
       set max_connections = (select count(*) from public.folder_connections c
                                join public.workspaces w on w.id = c.workspace_id
                               where w.owner_id = c_owner)
     where owner_id = c_owner;
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
        insert into public.folder_connections (id, entry_id, workspace_id, from_entry, to_entry)
        values ('over-limit-edge', v_folder, v_ws, v_folder, v_file);
        insert into __results values ('limits: max_connections on insert', false, 'accepted');
    exception when others then
        insert into __results values ('limits: max_connections on insert', sqlerrm like '%connections_limit_exceeded%', sqlerrm);
        execute 'set local role authenticated';
    end;
    execute 'reset role';

    update public.billing_accounts b
       set max_entries = d.max_entries,
           max_strokes = d.max_strokes,
           max_connections = d.max_connections
      from private.plan_defaults('free') d
     where b.owner_id = c_owner;

    -- Over the storage limit: the daily job notes since when, keeps the
    -- first date while it lasts, and clears it once the account fits
    select used_bytes into v_used from private.owner_usage(c_owner);
    select quota_bytes into v_quota from public.billing_accounts where owner_id = c_owner;
    update public.billing_accounts set over_limit_since = null where owner_id = c_owner;
    perform private.mark_over_limit();
    insert into __results values ('over limit: not marked while it fits',
        (select over_limit_since is null from public.billing_accounts where owner_id = c_owner)
        and v_used > 1 and v_used <= v_quota, v_used::text);
    update public.billing_accounts set quota_bytes = 1 where owner_id = c_owner;
    perform private.mark_over_limit();
    insert into __results values ('over limit: marked once over',
        (select over_limit_since = now() from public.billing_accounts where owner_id = c_owner), null);
    update public.billing_accounts set over_limit_since = now() - interval '40 days' where owner_id = c_owner;
    perform private.mark_over_limit();
    insert into __results values ('over limit: first date kept',
        (select over_limit_since = now() - interval '40 days' from public.billing_accounts where owner_id = c_owner), null);
    update public.billing_accounts set quota_bytes = v_quota where owner_id = c_owner;
    perform private.mark_over_limit();
    insert into __results values ('over limit: cleared once it fits',
        (select over_limit_since is null from public.billing_accounts where owner_id = c_owner), null);
    if to_regclass('cron.job') is not null then
        execute 'select command from cron.job where jobname = $1 limit 1'
            into v_cron using 'over-limit-mark';
    else
        execute 'select command from cron.jobs where name = $1 limit 1'
            into v_cron using 'over-limit-mark';
    end if;
    insert into __results values ('over limit: cron job is scheduled',
        v_cron like '%mark_over_limit%', v_cron);

    -- ------------------------------------------------------------------
    -- Upload tickets: ownership, request binding and atomic idempotency. No B2
    -- is needed here: only the service role can assert the final object size.
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role service_role';
    v_upload := public.register_upload(v_ws, c_owner, 'blob', '.png', 3600);
    v_request := jsonb_build_object('id', gen_random_uuid(), 'parent_id', v_root,
        'name', 'ticket-file.png', 'mime', 'image/png', 'client_id', null);
    insert into __results values ('upload: staging key is server-issued',
        v_upload like 'uploads/blob/' || v_ws::text || '/%', null);
    begin
        perform public.prepare_upload(v_upload, c_other, 'blob', v_request);
        insert into __results values ('upload: another account cannot consume ticket', false, 'accepted');
    exception when others then
        insert into __results values ('upload: another account cannot consume ticket', sqlerrm like '%ticket not found%', sqlerrm);
    end;
    perform public.prepare_upload(v_upload, c_owner, 'blob', v_request);
    v_gc_a := v_ws::text || '/' || gen_random_uuid()::text || '.png';
    v_gc_b := v_ws::text || '/' || gen_random_uuid()::text || '.png';
    v_receipt := public.complete_upload(v_upload, c_owner, 'blob', v_request, v_gc_a, 4);
    insert into __results values ('upload: retry returns first result, not a second entry',
        public.complete_upload(v_upload, c_owner, 'blob', v_request, v_gc_b, 8) = v_receipt
        and (select count(*) from public.entries where storage_key in (v_gc_a, v_gc_b)) = 1,
        v_receipt::text);
    begin
        perform public.prepare_upload(v_upload, c_owner, 'blob', v_request || '{"name":"changed.png"}'::jsonb);
        insert into __results values ('upload: mismatched retry refused', false, 'accepted');
    exception when others then
        insert into __results values ('upload: mismatched retry refused', sqlerrm like '%upload_conflict%', sqlerrm);
    end;
    begin
        perform public.prepare_upload(v_gc_a, c_owner, 'blob', v_request);
        insert into __results values ('upload: existing blob cannot be a ticket', false, 'accepted');
    exception when others then
        insert into __results values ('upload: existing blob cannot be a ticket', sqlerrm like '%ticket not found%', sqlerrm);
    end;
    -- a finalize that create_blob_entry would refuse is refused before the
    -- copy, and a ticket that keeps failing is spent
    v_upload := public.register_upload(v_ws, c_owner, 'blob', '.png', 3600);
    begin
        perform public.prepare_upload(v_upload, c_owner, 'blob', jsonb_build_object(
            'id', gen_random_uuid(), 'parent_id', gen_random_uuid(), 'name', 'x.png', 'mime', 'image/png'));
        insert into __results values ('upload: a missing folder is refused before the copy', false, 'accepted');
    exception when others then
        insert into __results values ('upload: a missing folder is refused before the copy',
            sqlerrm like '%parent folder%', sqlerrm);
    end;
    begin
        perform public.prepare_upload(v_upload, c_owner, 'blob', jsonb_build_object(
            'id', gen_random_uuid(), 'parent_id', v_root, 'name', 'x.png', 'mime', 'image/png',
            'client_id', repeat('c', 65)));
        insert into __results values ('upload: anything the entry insert refuses is refused before the copy', false, 'accepted');
    exception when others then
        insert into __results values ('upload: anything the entry insert refuses is refused before the copy',
            sqlstate = '23514', sqlerrm);
    end;
    v_request := jsonb_build_object('id', gen_random_uuid(), 'parent_id', v_root,
        'name', 'spent.png', 'mime', 'image/png', 'client_id', null);
    v_receipt := public.prepare_upload(v_upload, c_owner, 'blob', v_request)::jsonb;
    insert into __results values ('upload: prepare answers the quota picture for the size check',
        (v_receipt->>'quota_bytes')::bigint > 0 and (v_receipt->>'used_bytes') is not null, v_receipt::text);
    -- prepares cost nothing; copies do
    for v_n in 1..5 loop
        perform public.prepare_upload(v_upload, c_owner, 'blob', v_request);
    end loop;
    for v_n in 1..5 loop
        perform public.begin_upload_copy(v_upload, c_owner, 'blob');
    end loop;
    begin
        perform public.prepare_upload(v_upload, c_owner, 'blob', v_request);
        insert into __results values ('upload: a ticket is spent after 5 attempts', false, 'accepted');
    exception when others then
        insert into __results values ('upload: a ticket is spent after 5 attempts',
            sqlerrm like '%too many attempts%', sqlerrm);
    end;
    v_upload := public.register_upload(v_ws, c_owner, 'hub_preview', '.png', 3600);
    v_gc_a := 'hub/' || v_ws::text || '/' || gen_random_uuid()::text || '.png';
    v_receipt := public.complete_upload(v_upload, c_owner, 'hub_preview', '{}'::jsonb, v_gc_a, 4);
    insert into __results values ('upload: Hub returns immutable key and retries idempotently',
        v_receipt->>'storage_key' = v_gc_a and public.prepare_upload(v_upload, c_owner, 'hub_preview', '{}'::jsonb)->'result' = v_receipt, null);
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- Upload tickets are bounded per uploader: what is in flight, and what a
    -- day may start. c_owner is on Free: 100 MB of room, 20000 entries.
    -- Tickets made above carry no size (the five-argument call) or are done.
    insert into __results values ('upload: a Hub cover ticket holds its 2 MiB cap',
        (select size_bytes from private.upload_sessions where storage_key = v_upload) = 2097152, null);
    execute 'set local role service_role';
    begin
        perform public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, -1);
        insert into __results values ('upload: a negative size is refused', false, 'accepted');
    exception when others then
        insert into __results values ('upload: a negative size is refused', sqlerrm like '%invalid size%', sqlerrm);
        execute 'set local role service_role';
    end;
    v_gc_a := public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 30 * 1024 * 1024);
    v_gc_b := public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 30 * 1024 * 1024);
    v_upload := public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 30 * 1024 * 1024);
    begin
        perform public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 30 * 1024 * 1024);
        insert into __results values ('upload: open tickets hold at most the plan''s room', false, 'accepted');
    exception when others then
        insert into __results values ('upload: open tickets hold at most the plan''s room',
            sqlerrm like '%upload_rate_exceeded: too many unfinished uploads%', sqlerrm);
        execute 'set local role service_role';
    end;
    -- a ticket from a backend that sends no size is counted, not sized
    insert into __results values ('upload: a ticket without a size still opens beside a full room',
        public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600) like 'uploads/blob/%', null);
    execute 'reset role';
    insert into __results values ('upload: the declared size is kept on the ticket',
        (select size_bytes from private.upload_sessions where storage_key = v_gc_a) = 30 * 1024 * 1024, null);
    -- a finished upload and an expired ticket give their room back
    update private.upload_sessions set result = '{}'::jsonb where storage_key = v_gc_a;
    update private.upload_sessions set expires_at = clock_timestamp() - interval '1 minute' where storage_key = v_gc_b;
    execute 'set local role service_role';
    insert into __results values ('upload: finished and expired tickets free the room',
        public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 60 * 1024 * 1024) like 'uploads/blob/%', null);
    execute 'reset role';
    -- a day's tickets: 5 GiB on Free (three times the room is less)
    update private.upload_sessions set result = '{}'::jsonb where uploaded_by = c_owner and result is null;
    insert into private.upload_sessions (storage_key, workspace_id, uploaded_by, kind, expires_at, result, size_bytes)
    values ('uploads/blob/' || v_ws::text || '/day-filler.bin', v_ws, c_owner, 'blob',
            clock_timestamp() + interval '1 hour', '{}'::jsonb,
            5::bigint * 1024 * 1024 * 1024 - 10 * 1024 * 1024
              - (select coalesce(sum(size_bytes), 0) from private.upload_sessions where uploaded_by = c_owner));
    execute 'set local role service_role';
    begin
        perform public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 20 * 1024 * 1024);
        insert into __results values ('upload: a day''s tickets hold at most the daily allowance', false, 'accepted');
    exception when others then
        insert into __results values ('upload: a day''s tickets hold at most the daily allowance',
            sqlerrm like '%upload_rate_exceeded: too many uploads started today%', sqlerrm);
        execute 'set local role service_role';
    end;
    insert into __results values ('upload: a ticket inside the daily allowance still opens',
        public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 5 * 1024 * 1024) like 'uploads/blob/%', null);
    execute 'reset role';
    -- yesterday's tickets no longer count
    update private.upload_sessions set created_at = clock_timestamp() - interval '25 hours'
     where storage_key = 'uploads/blob/' || v_ws::text || '/day-filler.bin';
    execute 'set local role service_role';
    insert into __results values ('upload: the allowance is a rolling day',
        public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 20 * 1024 * 1024) like 'uploads/blob/%', null);
    execute 'reset role';
    -- no more uploads in a day than the account may hold files
    update private.upload_sessions set result = '{}'::jsonb where uploaded_by = c_owner and result is null;
    update public.billing_accounts
       set max_entries = (select count(*) from private.upload_sessions
                           where uploaded_by = c_owner and created_at > clock_timestamp() - interval '1 day')
     where owner_id = c_owner;
    execute 'set local role service_role';
    begin
        perform public.register_upload(v_ws, c_owner, 'blob', '.bin', 3600, 1);
        insert into __results values ('upload: a day has at most max_entries tickets', false, 'accepted');
    exception when others then
        insert into __results values ('upload: a day has at most max_entries tickets',
            sqlerrm like '%upload_rate_exceeded: too many uploads started today%', sqlerrm);
        execute 'set local role service_role';
    end;
    execute 'reset role';
    update public.billing_accounts b set max_entries = d.max_entries
      from private.plan_defaults('free') d where b.owner_id = c_owner;
    delete from private.upload_sessions where storage_key = 'uploads/blob/' || v_ws::text || '/day-filler.bin';

    -- ------------------------------------------------------------------
    -- Bytes deleted for good stay in the owner's count while the storage
    -- still holds them, beyond one turnover of the plan's room (as postgres)
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    v_ws2 := public.create_workspace('rls-leaving');
    select e.id into v_root2 from public.entries e where e.workspace_id = v_ws2 and e.parent_id is null;
    insert into public.entries (workspace_id, parent_id, name, kind, mime, storage_key, size_bytes)
    values (v_ws2, v_root2, 'a.bin', 'file', 'application/octet-stream',
            v_ws2::text || '/31313131-3131-4131-8131-313131313131.bin', 7),
           (v_ws2, v_root2, 'b.bin', 'file', 'application/octet-stream',
            v_ws2::text || '/32323232-3232-4232-8232-323232323232.bin', 11),
           (v_ws2, v_root2, 'c.bin', 'file', 'application/octet-stream',
            v_ws2::text || '/33333333-3333-4333-8333-333333333333.bin', 13);
    delete from public.entries where workspace_id = v_ws2 and name = 'a.bin';
    insert into __results values ('gc queue: a purged file is queued with its owner and size',
        (select count(*) from public.blob_deletions
          where storage_key = v_ws2::text || '/31313131-3131-4131-8131-313131313131.bin'
            and owner_id = c_owner and size_bytes = 7) = 1, null);
    execute 'set local role service_role';
    perform public.replace_blob_entry(
        (select id from public.entries where workspace_id = v_ws2 and name = 'c.bin'), v_ws2,
        v_ws2::text || '/34343434-3434-4434-8434-343434343434.bin', 17, 'application/octet-stream', c_owner, null);
    execute 'reset role';
    insert into __results values ('gc queue: a replaced file leaves its old bytes with the owner',
        (select count(*) from public.blob_deletions
          where storage_key = v_ws2::text || '/33333333-3333-4333-8333-333333333333.bin'
            and owner_id = c_owner and size_bytes = 13) = 1, null);
    delete from public.workspaces where id = v_ws2;
    insert into __results values ('gc queue: a workspace deleted whole queues each blob once, with the owner',
        (select count(*) from public.blob_deletions
          where storage_key = v_ws2::text || '/32323232-3232-4232-8232-323232323232.bin') = 1
        and (select count(*) from public.blob_deletions
              where storage_key in (v_ws2::text || '/32323232-3232-4232-8232-323232323232.bin',
                                    v_ws2::text || '/34343434-3434-4434-8434-343434343434.bin')
                and owner_id = c_owner and size_bytes in (11, 17)) = 2, null);
    -- (A deleted account's blobs are queued for nobody: postgres.test.ts checks
    -- it. Here the account's rows would be made in this same transaction, and
    -- Postgres then re-checks their foreign keys while the cascades are still
    -- half done, which a real deletion, of rows committed long before, never
    -- sees.)
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);

    -- c_owner is on Free: 100 MB of room, so the turnover that leaves the
    -- count at once is 1 GiB
    insert into public.blob_deletions (storage_key, owner_id, size_bytes)
    values ('probe/leaving-1', c_owner,
            1024::bigint * 1024 * 1024
              - (select coalesce(sum(size_bytes), 0) from public.blob_deletions where owner_id = c_owner));
    insert into __results values ('quota: one turnover of deleted bytes leaves the count at once',
        (select used_bytes = live_bytes + trash_bytes from private.owner_usage(c_owner)), null);
    insert into public.blob_deletions (storage_key, owner_id, size_bytes)
    values ('probe/leaving-2', c_owner, 10 * 1024 * 1024);
    insert into __results values ('quota: deleted bytes beyond it count until the GC removes them',
        (select used_bytes = live_bytes + trash_bytes + 10 * 1024 * 1024 from private.owner_usage(c_owner)), null);
    begin
        -- fits beside the files, but not beside the 10 MB still in storage
        perform private.assert_owner_can_add(c_owner,
            (select 100 * 1024 * 1024 - live_bytes - trash_bytes - 5 * 1024 * 1024 from private.owner_usage(c_owner)), null);
        insert into __results values ('quota: an upload does not fit while those bytes are still held', false, 'accepted');
    exception when others then
        insert into __results values ('quota: an upload does not fit while those bytes are still held',
            sqlerrm like '%quota_exceeded%', sqlerrm);
    end;
    insert into public.blob_deletions (storage_key, owner_id, size_bytes)
    values ('probe/leaving-3', c_other, 50::bigint * 1024 * 1024 * 1024),
           ('probe/leaving-4', null, 50::bigint * 1024 * 1024 * 1024);
    insert into __results values ('quota: another account''s and nobody''s deleted bytes are not counted',
        (select used_bytes = live_bytes + trash_bytes + 10 * 1024 * 1024 from private.owner_usage(c_owner)), null);
    -- the GC removing a row is what ends the count
    delete from public.blob_deletions where storage_key = 'probe/leaving-2';
    insert into __results values ('quota: the count ends when the GC removes the object',
        (select used_bytes = live_bytes + trash_bytes from private.owner_usage(c_owner)), null);
    -- a row the GC could not clear in three days is not the owner's problem
    insert into public.blob_deletions (storage_key, owner_id, size_bytes, queued_at)
    values ('probe/leaving-5', c_owner, 10 * 1024 * 1024, now() - interval '4 days');
    insert into __results values ('quota: a deletion stuck for three days stops counting',
        (select used_bytes = live_bytes + trash_bytes from private.owner_usage(c_owner)), null);
    delete from public.blob_deletions where storage_key like 'probe/leaving-%';

    -- the operations watch reads counts and sizes, as the service role only
    insert into public.blob_deletions (storage_key, attempts, queued_at)
    values ('probe/ops-dead', 25, now() - interval '5 days'),
           ('probe/ops-waiting', 0, now() - interval '30 hours');
    insert into private.mail_events (kind, email) values ('complaint', 'rls-hot@example.invalid');
    execute 'set local role service_role';
    v_receipt := public.ops_snapshot(25);
    insert into __results values ('ops: the snapshot counts what the watch mails about',
        (v_receipt->>'database_bytes')::bigint > 0
        and (v_receipt->>'stored_bytes')::bigint >= 0
        and (v_receipt->>'gc_dead')::int = 1
        and (v_receipt->>'gc_queue')::int >= 2
        and (v_receipt->>'gc_oldest_hours')::numeric between 29 and 31
        and (v_receipt->>'mail_complaints_day')::int >= 1, v_receipt::text);
    execute 'set local role authenticated';
    begin
        perform public.ops_snapshot(25);
        insert into __results values ('ops: an account cannot read the snapshot', false, 'accepted');
    exception when insufficient_privilege then
        insert into __results values ('ops: an account cannot read the snapshot', true, null);
    end;
    execute 'reset role';
    delete from public.blob_deletions where storage_key like 'probe/ops-%';

    -- A thousand copies of one object cannot hide another object's reference.
    v_gc_a := v_ws::text || '/' || gen_random_uuid()::text || '.bin';
    v_gc_b := v_ws::text || '/' || gen_random_uuid()::text || '.bin';
    insert into public.entries (workspace_id, parent_id, name, kind, mime, storage_key, size_bytes)
    select v_ws, v_root, 'gc-reference-' || n, 'file', 'application/octet-stream',
           case when n <= 1000 then v_gc_a else v_gc_b end, 1
    from generate_series(1, 1001) n;
    execute 'set local role service_role';
    insert into __results values ('gc: all key answers survive more than 1000 references',
        public.blob_references(array[v_gc_a, v_gc_b, 'missing']) =
            jsonb_build_object(v_gc_a, true, v_gc_b, true, 'missing', false), null);
    execute 'reset role';

    -- ------------------------------------------------------------------
    -- a top-level cloud folder in the trash
    -- ------------------------------------------------------------------
    execute 'reset role';
    update public.workspaces set is_public = true, slug = 'suite-board' where id = v_ws;
    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_ws, c_editor, 'editor')
    on conflict (workspace_id, user_id) do update set role = 'editor';
    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_ws, c_viewer, 'viewer')
    on conflict (workspace_id, user_id) do nothing;
    select coalesce(sum(size_bytes) filter (where deleted_at is null), 0) into v_used
      from public.entries where workspace_id = v_ws;
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select live_bytes::int, trash_bytes into v_n, v_ws_used from public.owner_usage();
    perform public.trash_workspace(v_ws);
    insert into __results values ('trash: owner cannot select a trashed workspace',
        (select count(*) from public.workspaces where id = v_ws) = 0, null);
    insert into __results values ('trash: owner state is trashed',
        public.workspace_state(v_ws) = 'trashed', public.workspace_state(v_ws));
    insert into __results values ('trash: owner_usage moves the board into trash_bytes',
        (select live_bytes = v_n - v_used and trash_bytes = v_ws_used + v_used from public.owner_usage()),
        (select live_bytes::text || '/' || trash_bytes::text from public.owner_usage()));
    begin
        perform public.folder_read(v_ws, '/');
        insert into __results values ('trash: owner folder_read refused', false, 'accepted');
    exception when others then
        insert into __results values ('trash: owner folder_read refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    begin
        perform public.fork_workspace(v_ws);
        insert into __results values ('trash: fork refused', false, 'accepted');
    exception when others then
        insert into __results values ('trash: fork refused', sqlerrm like '%not public%' or sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role authenticated';
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', c_editor, 'role', 'authenticated')::text, true);
    insert into __results values ('trash: editor cannot select',
        (select count(*) from public.workspaces where id = v_ws) = 0, null);
    insert into __results values ('trash: member state is trashed',
        public.workspace_state(v_ws) = 'trashed', null);
    begin
        perform public.trash_workspace(v_ws);
        insert into __results values ('trash: editor cannot trash', false, 'accepted');
    exception when others then
        insert into __results values ('trash: editor cannot trash', sqlerrm like '%only the owner%', sqlerrm);
        execute 'set local role authenticated';
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', c_viewer, 'role', 'authenticated')::text, true);
    insert into __results values ('trash: viewer cannot select',
        (select count(*) from public.workspaces where id = v_ws) = 0, null);
    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    insert into __results values ('trash: stranger state is gone',
        public.workspace_state(v_ws) = 'gone', public.workspace_state(v_ws));
    insert into __results values ('trash: stranger cannot select',
        (select count(*) from public.workspaces where id = v_ws) = 0, null);
    execute 'set local role anon';
    insert into __results values ('trash: anon cannot select',
        (select count(*) from public.workspaces where id = v_ws) = 0, null);
    execute 'set local role service_role';
    begin
        perform public.register_upload(v_ws, c_owner, 'blob', '.webp', 60);
        insert into __results values ('trash: upload refused', false, 'accepted');
    exception when others then
        insert into __results values ('trash: upload refused', sqlerrm like '%access denied%', sqlerrm);
        execute 'set local role service_role';
    end;
    execute 'reset role';
    insert into public.workspaces (owner_id, name, deleted_at)
    values (c_owner, 'Old board', now() - interval '31 days')
    returning id into v_ws2;
    perform private.purge_expired_workspaces();
    insert into __results values ('trash: cron purges a workspace older than 30 days',
        (select count(*) from public.workspaces where id = v_ws2) = 0, null);
    -- cron.job is pg_cron on Supabase; cron.jobs is the local stub in
    -- postgres.test.ts. A static reference to either table aborts the
    -- suite where that relation does not exist, so both reads are dynamic.
    if to_regclass('cron.job') is not null then
        execute 'select command from cron.job where jobname = $1 limit 1'
            into v_cron using 'workspaces-hard-delete';
    else
        execute 'select command from cron.jobs where name = $1 limit 1'
            into v_cron using 'workspaces-hard-delete';
    end if;
    insert into __results values ('trash: cron job is scheduled',
        v_cron like '%purge_expired_workspaces%', v_cron);
    insert into __results values ('trash: cron leaves a fresh trashed workspace',
        (select count(*) from public.workspaces where id = v_ws and deleted_at is not null) = 1, null);
    perform set_config('request.jwt.claims', json_build_object('sub', c_owner, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.restore_workspace(v_ws);
    insert into __results values ('trash: restore keeps members and drops publication',
        (select count(*) from public.workspace_members where workspace_id = v_ws and user_id = c_editor) = 1
        and (select is_public is not true and slug is null from public.workspaces where id = v_ws), null);
    insert into __results values ('trash: restored workspace is live',
        public.workspace_state(v_ws) = 'live', null);
    perform set_config('request.jwt.claims', json_build_object('sub', c_other, 'role', 'authenticated')::text, true);
    insert into __results values ('trash: purge is gone for a stranger',
        public.workspace_state('00000000-0000-4000-8000-000000000099') = 'gone', null);
    execute 'reset role';

    -- Function grants. EXECUTE defaults to PUBLIC on every new function, and
    -- `drop function` + `create` RESETS it — several functions in rpc.sql are
    -- recreated that way, so a backend-only path can reopen to anon without
    -- anyone touching its body. Assert the shape instead of trusting review.
    -- to_regprocedure keeps a renamed signature from aborting the suite:
    -- it comes back as a failed row saying so
    -- ------------------------------------------------------------------
    -- Everything in `public` that a caller without a session may run. A new
    -- wrapper is executable by PUBLIC until someone decides otherwise: this
    -- row fails until it is revoked or added here on purpose
    select coalesce(array_agg(p.proname::text order by p.proname::text), '{}') into v_open
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prokind = 'f'
       and has_function_privilege('anon', p.oid, 'execute')
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
    insert into __results values ('grants: a visitor without a session may run only what a public board and the Hub need',
        v_open = array['download_target', 'folder_read', 'hub_preview_target', 'list_hub_authors',
                       'list_hub_publications', 'list_hub_tags', 'preview_workspace_invite', 'workspace_usage'],
        array_to_string(v_open, ', '));

    for v_grant in
        select *
          from (values
            -- backend-only: callable by neither anon nor authenticated
            ('private.owner_rows_cap()', false, false),
            -- invites only from the backend, which sends the mail it counts
            ('private.add_workspace_member(uuid, uuid, text, text)', false, false),
            ('public.invite_workspace_member(uuid, uuid, text, text)', false, false),
            ('private.begin_upload_copy(text, uuid, text)', false, false),
            ('public.begin_upload_copy(text, uuid, text)', false, false),
            ('private.assert_owner_workspaces(uuid)', false, false),
            ('private.my_confirmed_email()', false, false),
            ('private.mailbox_of(text)', false, false),
            ('private.invites_suspended(uuid)', false, false),
            ('private.note_invite_mail(uuid, uuid, text, text)', false, false),
            ('public.note_invite_mail(uuid, uuid, text, text)', false, false),
            ('private.record_mail_event(text, text, text)', false, false),
            ('public.record_mail_event(text, text, text)', false, false),
            ('private.drop_signup_captcha()', false, false),
            ('private.drop_password_on_confirm()', false, false),
            ('private.handle_new_user()', false, false),
            ('private.profiles_hold_username()', false, false),
            ('private.profiles_release_username()', false, false),
            ('private.lock_workspace_tree(uuid)', false, false),
            ('private.lock_entry_workspace(uuid)', false, false),
            ('private.purge_expired_entries()', false, false),
            ('private.purge_expired_workspaces()', false, false),
            ('private.mark_over_limit()', false, false),
            ('public.entries_tree_lock()', false, false),
            ('private.blob_references(text[])', false, false),
            ('public.blob_references(text[])', false, false),
            ('private.ops_snapshot(int)', false, false),
            ('public.ops_snapshot(int)', false, false),
            ('private.assert_upload_access(uuid, uuid, text)', false, false),
            ('private.register_upload(uuid, uuid, text, text, int, bigint)', false, false),
            ('public.register_upload(uuid, uuid, text, text, int, bigint)', false, false),
            ('private.prepare_upload(text, uuid, text, jsonb)', false, false),
            ('public.prepare_upload(text, uuid, text, jsonb)', false, false),
            ('private.complete_upload(text, uuid, text, jsonb, text, bigint)', false, false),
            ('public.complete_upload(text, uuid, text, jsonb, text, bigint)', false, false),
            -- trust the backend's word on a user id, an object size or a key
            ('private.create_blob_entry(uuid, uuid, uuid, text, text, text, bigint, uuid, text)', false, false),
            ('public.create_blob_entry(uuid, uuid, uuid, text, text, text, bigint, uuid, text)', false, false),
            ('private.replace_blob_entry(uuid, uuid, text, bigint, text, uuid, text)', false, false),
            ('public.replace_blob_entry(uuid, uuid, text, bigint, text, uuid, text)', false, false),
            ('private.record_hub_preview_upload(text, bigint, uuid)', false, false),
            ('public.record_hub_preview_upload(text, bigint, uuid)', false, false),
            -- list blob keys of an arbitrary subtree with no access check inside
            ('private.list_subtree_files(uuid)', false, false),
            ('public.list_subtree_files(uuid)', false, false),
            ('private.list_foreign_blob_entries(int, timestamptz, uuid)', false, false),
            ('public.list_foreign_blob_entries(int, timestamptz, uuid)', false, false),
            -- the meters and the preview worker write on the backend's word
            ('private.egress_sync(date, jsonb)', false, false),
            ('public.egress_sync(date, jsonb)', false, false),
            ('private.download_sync(date, jsonb)', false, false),
            ('public.download_sync(date, jsonb)', false, false),
            ('private.record_derivative(text, text, text, text, bigint, int, int, text)', false, false),
            ('public.record_derivative(text, text, text, text, bigint, int, int, text)', false, false),
            ('private.fail_derivative(text, text, text, int)', false, false),
            ('public.fail_derivative(text, text, text, int)', false, false),
            ('private.prune_entry_derivatives(int)', false, false),
            ('public.prune_entry_derivatives(int)', false, false),
            ('private.list_pending_derivatives(text[], int, int)', false, false),
            ('public.list_pending_derivatives(text[], int, int)', false, false),
            ('public.moderation_digest_payload()', false, false),
            ('public.mark_moderation_digest_sent()', false, false),
            ('private.entry_subtree_fingerprint(ltree)', false, false),

            -- the other half: a revoke sweep must not break public boards or
            -- the predicates the RLS policies themselves evaluate
            ('private.readable_workspace_ids()', true, true),
            ('private.writable_workspace_ids()', true, true),
            ('private.can_read_workspace(uuid)', true, true),
            ('private.can_write_workspace(uuid)', true, true),
            ('private.folder_read(uuid, text)', true, true),
            ('public.folder_read(uuid, text)', true, true),
            ('private.download_target(uuid)', true, true),
            ('public.download_target(uuid)', true, true),
            ('private.hub_preview_target(text)', true, true),
            ('public.hub_preview_target(text)', true, true),
            ('public.preview_workspace_invite(text)', true, true),
            ('public.list_hub_publications(text, text, int, int)', true, true),

            -- signed-in only
            ('private.plan_defaults(text)', false, true),
            ('public.plan_limits(text)', false, true),
            ('public.plan_catalog()', false, true),
            ('private.claim_workspace_invites()', false, true),
            ('public.claim_workspace_invites()', false, true),
            ('private.list_my_invites()', false, true),
            ('public.list_my_invites()', false, true),
            ('private.accept_workspace_invite(uuid)', false, true),
            ('public.accept_workspace_invite(uuid)', false, true),
            ('private.decline_workspace_invite(uuid)', false, true),
            ('public.decline_workspace_invite(uuid)', false, true),
            ('private.leave_workspace(uuid)', false, true),
            ('public.leave_workspace(uuid)', false, true),
            ('public.merge_entry_xattrs(uuid, jsonb, text)', false, true),
            ('public.create_text_file(uuid, text, text, text, text, uuid, jsonb)', false, true),
            ('public.delete_entry(uuid, text)', false, true),
            ('public.purge_trash(uuid)', false, true),
            ('public.fork_workspace(uuid)', false, true),
            ('public.list_workspace_members(uuid)', false, true),
            ('public.sweep_pile_images(uuid, text, text[], text)', false, true),
            ('public.report_hub_listing(uuid, text)', false, true),
            ('public.owner_usage()', false, true),
            ('public.touch_sync_device(uuid, text)', false, true),
            ('public.trash_workspace(uuid)', false, true),
            ('private.trash_workspace(uuid)', false, true),
            ('public.restore_workspace(uuid)', false, true),
            ('private.restore_workspace(uuid)', false, true),
            ('public.purge_workspace(uuid)', false, true),
            ('private.purge_workspace(uuid)', false, true),
            ('public.list_trashed_workspaces()', false, true),
            ('private.list_trashed_workspaces()', false, true),
            ('public.workspace_state(uuid)', false, true),
            ('private.workspace_state(uuid)', false, true),
            ('public.ai_reserve(uuid, uuid, bigint)', false, false),
            ('public.ai_settle(uuid, bigint, text, integer, integer, bigint)', false, false),
            ('public.ai_grant_pack(uuid, bigint, text)', false, false),
            ('public.ai_refund_pack(uuid, bigint, text)', false, false),
            ('public.ai_grant_plan(uuid, text, timestamp with time zone, text)', false, false),
            ('public.ai_set_access(uuid, text, bigint)', false, false),
            ('private.ai_release_stale()', false, false)
          ) as g(signature, anon_may, authenticated_may)
    loop
        if to_regprocedure(v_grant.signature) is null then
            insert into __results values (
                format('grants: %s', v_grant.signature), false, 'no such function — signature drifted');
        else
            insert into __results values (
                format('grants: %s → anon=%s authenticated=%s',
                       v_grant.signature, v_grant.anon_may, v_grant.authenticated_may),
                has_function_privilege('anon', v_grant.signature, 'execute') = v_grant.anon_may
                and has_function_privilege('authenticated', v_grant.signature, 'execute') = v_grant.authenticated_may,
                format('actual anon=%s authenticated=%s',
                       has_function_privilege('anon', v_grant.signature, 'execute'),
                       has_function_privilege('authenticated', v_grant.signature, 'execute')));
        end if;
    end loop;
end $$;

select step, ok, detail from __results order by ok, step;
select count(*) filter (where not ok) as failed, count(*) as total from __results;

rollback;
