import { reactive, watch } from 'vue'
import { ai_signed_in } from '@/store/ai'
import type { User } from '@supabase/supabase-js'
import {
	client_instance_id,
	create_workspace,
	get_my_profile,
	get_published_workspace,
	get_profile_by_username,
	get_workspace_access,
	HUB_PAGE_SIZE,
	list_hub_authors,
	list_hub_publications,
	list_hub_tags,
	list_sync_devices,
	list_trash,
	list_user_publications,
	list_my_invites,
	accept_workspace_invite,
	decline_workspace_invite,
	leave_workspace,
	RPC_UNAVAILABLE,
	type MyWorkspaceInvite,
	list_workspace_members,
	preview_workspace_invite,
	set_workspace_public,
	set_workspace_private,
	purge_entry,
	purge_trash,
	purge_workspace,
	trash_workspace,
	trash_entry_id,
	restore_entry_id,
	restore_workspace,
	list_trashed_workspaces,
	remove_from_hub,
	report_hub_listing,
	hub_listing_reported,
	restore_entry,
	set_hub_listing,
	fork_workspace,
	update_profile,
	workspace_usage,
	first_embed,
	owner_usage,
	get_billing_account,
	type BillingAccount,
	type HubAuthor,
	type HubPublication,
	type HubTag,
	type OwnerUsage,
	type Profile,
	type TrashEntry,
	type TrashedWorkspace,
	type UserPublication,
	type WorkspaceAccess,
	type WorkspaceInvite,
	type WorkspaceInvitePreview,
	type WorkspaceMember,
	type WorkspaceRole,
	type WorkspaceUsage,
	cloud_trace,
} from '@pile-commander/file-manager'
import type { WorkspacesListItem } from '@/domain/WorkspacesList'
import type { LoadWorkspaceOptions } from '@/domain/Store'
import {
	backend_url,
	cached_session_user,
	CLOUD_UNAVAILABLE,
	cloud_failure_message,
	is_cloud_configured,
	is_offline_error,
	is_transient_empty_session,
	require_supabase,
	supabase,
	wait_for_jwt_ready,
	with_jwt_clock_retry,
} from '@/services/cloud/client'
import store from '@/store'
import {
	notify_cloud_workspace_trash_changed,
	notify_cloud_workspaces_synced,
	register_cloud_workspaces_refetch,
} from './workspaces_list'
import { owned_has_members, owned_hub_hidden, owned_hub_listed, owned_public_slugs, owned_shared_out, publication_view_ids } from './helpers/publicationMapping'
import { root_look_from_xattrs, type RootLook } from './helpers/rootLook'
import {
	invite_emails_match,
	recalled_invite_workspace,
	remember_invite_workspace,
} from './helpers/inviteAccept'
import { open_quota_wall_from_error } from '@/store/quotaWall'
import { sign_up_error_message } from './helpers/signUpPasswordError'
import {
	clear_password_pending,
	mark_password_pending,
	password_pending_for,
	take_password_recovery,
	take_signup_confirmation,
} from '@/services/cloud/passwordRecovery'
import { synced_on_from, type SyncedOn } from '@/services/cloud/syncedOn'
import { reset_pile_image_cache, set_pile_image_owner } from '@/services/workspace/pileImageCache'
import { locale, t } from '@/i18n'
import { reset_folder_list_cache, set_folder_list_owner } from '@/services/cloud/folderListCache'
import { forget_cloud_roots } from '@/services/cloud/rootInfoMemory'
import { may_drop_unsaved } from '@/services/workspace/unsavedWrites'
import { has_unsaved_writes } from '@/services/workspace/xattrs'

/**
 * Opens a cloud workspace the cloud flows lead to: an accepted invite, a fork,
 * "Edit" of one's own publication, a publication (read-only). True when it
 * opened. The Explorer (store/explorer/public_view.ts) opens it as a
 * folder of its own
 */
type OpenWorkspace = (item: WorkspacesListItem, opts?: LoadWorkspaceOptions) => Promise<boolean>

const load_in_window: OpenWorkspace = async (item, opts) => {
	await store.load_workspace(item, opts)
	return !!store.workspace
}
let open_workspace: OpenWorkspace = load_in_window

export function set_open_workspace(open: OpenWorkspace | null): void {
	open_workspace = open ?? load_in_window
}

/** Current public-link state of a workspace, if any */
export type Publication = {
	slug: string
	published_at: string | null
	allow_fork: boolean
	/** Hub listing; null when not sent to the Hub */
	hub: {
		description: string
		tags: string[]
		allow_fork: boolean
		fork_count: number
		preview_key: string | null
		hidden_at: string | null
		hidden_reason: string | null
	} | null
}

/** Public workspace opened by address (the /<username>/<slug> route) */
export type PublicationView = {
	username: string
	slug: string
	/** the live public workspace this view renders (also the Fork source) */
	workspace_id: string
	/** current user may edit it (owner/editor) — show the Edit button */
	can_edit_source: boolean
	/** visitors may fork and download as .pile — show Fork and Download as .pile */
	can_fork: boolean
	/** how many times the workspace has been forked (Hub counter; 0 if unlisted) */
	fork_count: number
}

/** Profile page opened by username (the /<username> route) */
export type ProfileView = {
	profile: Profile
	publications: UserPublication[]
	/** the signed-in user owns this profile */
	can_edit_any: boolean
}

export type CloudStore = {
	/** False when VITE_SUPABASE_* env vars are missing — cloud UI shows a hint */
	is_configured: boolean
	user: User | null
	workspaces: WorkspacesListItem[]
	/** My access level per workspace id, filled by fetch_workspaces */
	roles: Record<string, WorkspaceAccess>
	/**
	 * Workspace id → public slug for my public workspaces, filled by
	 * fetch_workspaces. Deleting such a workspace drops the public URL
	 * and any Hub card, so the remove dialog warns about it
	 */
	published_slugs: Record<string, string>
	/** Workspace ids currently listed on the Hub, filled by fetch_workspaces */
	hub_listed: Record<string, true>
	/** Hub-listed owned boards hidden from the gallery, filled by fetch_workspaces */
	hub_hidden: Record<string, true>
	/** Owned private boards with at least one invitee, filled by fetch_workspaces */
	shared_out: Record<string, true>
	/** Owned boards with at least one member, filled by fetch_workspaces */
	has_members: Record<string, true>
	/** Root cover, icon and view for each listed workspace, without opening it */
	root_look: Record<string, RootLook>
	/**
	 * Workspaces another computer syncs (a copy of the desktop app other than
	 * this one, lately), filled with the list. The web shows them as synced
	 */
	synced_on: Record<string, SyncedOn>
	is_loading: boolean
	/** Message of the last failed cloud operation; UI may show and reset it */
	last_error: string | null
	/** Neutral info (e.g. "check your email" after sign up) */
	notice: string | null
	/**
	 * Password dialog. `recovery` opens from the email link (no current
	 * password). `confirm_signup` opens after the signup confirmation link:
	 * the password typed at signup may not be this person's (an unconfirmed
	 * signup keeps the password of whoever registered the address first), so
	 * the confirmed session sets it. `change` opens from the account panel.
	 */
	password_prompt: 'recovery' | 'confirm_signup' | 'change' | null
	/** Invitations to this account's confirmed address, waiting for Accept or Decline */
	my_invites: MyWorkspaceInvite[]
	/**
	 * The session is too old to set a password without a fresh sign-in
	 * (Auth's "Secure password change"): the dialog offers a new email link
	 */
	password_needs_link: boolean
	/** Mails a fresh password link to the signed-in address (the dialog's way out of password_needs_link) */
	send_password_link(): Promise<boolean>
	/** /invite/<token> landing; null when not on that route */
	invite_view: {
		token: string
		preview: WorkspaceInvitePreview | null
		loading: boolean
		error: string | null
	} | null
	/**
	 * /app/<workspace id> landing (the "shared with you" email); null when
	 * not on that route. `no_access`: signed in, but this account is not a
	 * member (another account, or access was taken back)
	 */
	shared_view: {
		workspace_id: string
		loading: boolean
		error: 'no_access' | null
	} | null
	/** Own profiles row; username is null until set (required for a public link) */
	my_profile: Profile | null
	billing: BillingAccount | null
	owner_usage: OwnerUsage | null
	/** True while `fetch_plan` is in flight (quota + used bytes) */
	plan_loading: boolean
	/** Set when the app was opened via /<username>/<slug>; null otherwise */
	publication_view: PublicationView | null
	/** The /<username>/<slug> route resolved to nothing — UI shows not-found */
	public_not_found: string | null
	/** Set when the app was opened via /<username>; null otherwise */
	profile_view: ProfileView | null
	/** The /<username> route resolved to no profile — UI shows not-found */
	profile_not_found: string | null
	/** The /hub gallery page, filled by fetch_hub */
	hub_items: HubPublication[]
	hub_total: number
	hub_loading: boolean
	hub_authors: HubAuthor[]
	hub_authors_total: number
	hub_authors_loading: boolean
	hub_tags: HubTag[]
	hub_tags_total: number
	hub_tags_loading: boolean
	/**
	 * Reads the cached session and subscribes to auth changes. Does not wait
	 * for a token refresh — that network call must not block the shell.
	 * Call once at bootstrap.
	 */
	init(): Promise<void>
	/** Post-login loads (workspaces/profile); waits out JWT clock skew */
	load_after_sign_in(): Promise<void>
	sign_up(email: string, password: string, redirect_to?: string, captcha_token?: string | null): Promise<void>
	sign_in(email: string, password: string): Promise<void>
	sign_out(): Promise<void>
	/** Emails a recovery link. The link opens the password dialog. */
	request_password_reset(email: string): Promise<void>
	/** Sets a new password on the current session (the recovery link). */
	update_password(password: string): Promise<boolean>
	/** Re-enters the current password, then sets a new one. */
	change_password(current: string, password: string): Promise<boolean>
	open_password_change(): void
	dismiss_password_prompt(): void
	/** Deletes the account and everything it owns (backend cascades + GC) */
	delete_account(password: string): Promise<void>
	/**
	 * Reads the list of cloud folders. A call while a read is in flight is
	 * answered by one more read once that one ends (shared by everyone who
	 * asked meanwhile: a change made after it started must show); `join`
	 * takes the read in flight as it is (sign-in, launch)
	 */
	fetch_workspaces(options?: { join?: boolean }): Promise<void>
	/** One read of the list; `fetch_workspaces` decides when */
	read_workspaces(): Promise<void>
	/** Re-reads root covers, icons and views without reloading the workspace list. */
	refresh_root_look(): Promise<void>
	role_of(workspace_id: string): WorkspaceAccess | null
	/** Recomputes publication_view.can_edit_source (after sign-in/out) */
	refresh_public_edit_access(): Promise<void>
	/** Loads my_profile for the signed-in user (init, sign-in) */
	fetch_profile(): Promise<void>
	/** Owner quota + plan limits for the signed-in user */
	fetch_plan(): Promise<void>
	/** Sets/updates the username. False on failure (last_error: 'username is taken' …) */
	save_username(username: string): Promise<boolean>
	save_display_name(display_name: string): Promise<boolean>
	/** Returns the new workspace UUID, or null on failure (see last_error) */
	create(name: string): Promise<string | null>
	rename(workspace_id: string, name: string): Promise<void>
	/**
	 * Deletes the whole cloud workspace for good, for a move or an unfinished
	 * copy that leaves nothing behind (entries cascade; blobs go async). Goes
	 * through the trash, as the client has no direct DELETE on workspaces
	 */
	remove(workspace_id: string): Promise<void>
	open(item: WorkspacesListItem): Promise<void>
	/** Opens the public workspace (/<username>/<slug> route). False = not found */
	open_public(username: string, slug: string): Promise<boolean>
	/** Switches from the public-URL view to the same workspace with write access */
	open_source_for_edit(): Promise<void>
	/** Opens the profile page (/<username> route) */
	open_profile(username: string): Promise<void>
	/** Fetches one page of the /hub workspaces tab */
	fetch_hub(opts?: { query?: string; tag?: string | null; page?: number }): Promise<void>
	/** Fetches one page of Hub authors (lazy on the Authors tab) */
	fetch_hub_authors(opts?: { query?: string; page?: number }): Promise<void>
	/** Fetches one page of Hub tags (lazy on the Tags tab) */
	fetch_hub_tags(opts?: { query?: string; page?: number }): Promise<void>
	clear_error(): void
	trash(workspace_id: string): Promise<void>
	restore_trashed_workspace(workspace_id: string): Promise<boolean>
	purge_trashed_workspace(workspace_id: string): Promise<boolean>
	list_trashed(): Promise<TrashedWorkspace[]>
	fetch_trash(workspace_id: string): Promise<TrashEntry[]>
	fetch_usage(workspace_id: string): Promise<WorkspaceUsage | null>
	restore(workspace_id: string, path: string): Promise<boolean>
	/** Back from the trash by row id (redo of a restore from the trash page) */
	restore_by_id(workspace_id: string, entry_id: string): Promise<boolean>
	/** To the trash again by row id (undo of a restore from the trash page) */
	trash_by_id(workspace_id: string, entry_id: string): Promise<boolean>
	purge(workspace_id: string, path: string): Promise<boolean>
	purge_all(workspace_id: string): Promise<boolean>
	list_members(workspace_id: string): Promise<WorkspaceMember[]>
	list_invites(workspace_id: string): Promise<WorkspaceInvite[]>
	/** Shares the workspace by exact email (owner only). False on failure */
	add_member(workspace_id: string, email: string, role: WorkspaceRole): Promise<'member' | 'pending' | false>
	update_member_role(workspace_id: string, user_id: string, role: WorkspaceRole): Promise<boolean>
	remove_member(workspace_id: string, user_id: string): Promise<boolean>
	update_invite_role(workspace_id: string, email: string, role: WorkspaceRole): Promise<boolean>
	revoke_invite(workspace_id: string, email: string): Promise<boolean>
	/** Loads the /invite/<token> landing; opens the board when the session already has access */
	open_invite(token: string): Promise<void>
	accept_invite(): Promise<boolean>
	/** Declines the invitation on the /invite page. False on failure */
	decline_invite(): Promise<boolean>
	/** Reloads my_invites */
	fetch_my_invites(): Promise<void>
	accept_my_invite(workspace_id: string): Promise<boolean>
	decline_my_invite(workspace_id: string): Promise<boolean>
	/** Leaves someone else's shared workspace. False on failure */
	leave_workspace(workspace_id: string): Promise<boolean>
	/** Loads the /app/<workspace id> landing; opens the folder once signed in */
	open_shared(workspace_id: string): Promise<void>
	/** Opens the shared folder for the signed-in user. False: no access (or not signed in) */
	accept_shared(): Promise<boolean>
	fetch_publication(workspace_id: string): Promise<Publication | null>
	report_hub(workspace_id: string, reason: string): Promise<boolean>
	hub_already_reported(workspace_id: string): Promise<boolean>
	/**
	 * Makes the workspace public under the slug (owner only). Does not
	 * touch a Hub card. `publish` with `hub` null does: it calls this, then
	 * remove_from_hub, which deletes only hub_publications.
	 */
	set_public_link(workspace_id: string, slug: string, allow_fork: boolean): Promise<boolean>
	publish(
		workspace_id: string,
		slug: string,
		allow_fork: boolean,
		hub: { description: string; tags: string[]; allow_fork: boolean; preview_key: string | null } | null,
	): Promise<boolean>
	/** Drops the public link and any Hub listing (owner only) */
	unpublish(workspace_id: string): Promise<boolean>
	/**
	 * Forks the currently viewed public workspace into the signed-in user's
	 * account and opens the copy. False on failure (see last_error)
	 */
	fork(): Promise<boolean>
}

let hub_gen = 0

/** Auth refused a password change because the session is not fresh enough */
function is_reauthentication_needed(error: unknown): boolean {
	const value = error as { code?: unknown; message?: unknown } | null
	return value?.code === 'reauthentication_needed'
		|| (typeof value?.message === 'string' && /reauthentication/i.test(value.message))
}

/** A share RPC's failure as the person reads it */
function share_error_message(error: unknown): string {
	const message = error instanceof Error ? error.message : String(error)
	return message === RPC_UNAVAILABLE ? t('invite.unavailable') : message
}
let hub_authors_gen = 0
let hub_tags_gen = 0

function hub_offset(page?: number): number {
	return Math.max((page ?? 1) - 1, 0) * HUB_PAGE_SIZE
}

function public_origin(): string {
	return (import.meta.env.VITE_PUBLIC_BASE_URL || window.location.origin).replace(/\/$/, '')
}

/** One read of every listed root's cover, icon and view. A miss leaves the tiles plain. */
async function fetch_root_look(workspace_ids: string[]): Promise<Record<string, RootLook>> {
	const look: Record<string, RootLook> = {}
	if (workspace_ids.length === 0) return look
	const { data, error } = await with_jwt_clock_retry(() =>
		require_supabase()
			.from('entries')
			.select('workspace_id, xattrs')
			.eq('path', '/')
			.is('deleted_at', null)
			.in('workspace_id', workspace_ids),
	)
	if (error || !data) return look
	for (const row of data as { workspace_id: string; xattrs: Record<string, string> | null }[]) {
		look[row.workspace_id] = root_look_from_xattrs(row.xattrs)
	}
	return look
}

/** Which workspaces other computers sync. A miss (an older database without the table) shows none */
async function fetch_synced_on(): Promise<Record<string, SyncedOn>> {
	try {
		return synced_on_from(await list_sync_devices(require_supabase()), client_instance_id())
	} catch {
		return {}
	}
}

/** A cover, icon or view just written on a cloud root, before the next list read. */
export function note_cloud_root_look(workspace_id: string, name: keyof RootLook, value: string) {
	const next = { ...(cloud.root_look[workspace_id] ?? {}) }
	if (!value || value === 'none') delete next[name]
	else next[name] = value
	cloud.root_look[workspace_id] = next
}

/** The list read in flight, and the one more read asked for while it runs */
/** Folders being moved to the trash: out of the list while the cloud is told */
const trashing_ids = new Set<string>()
/** Folders being renamed: their new name, kept over a list read before the rename landed */
const renaming_names = new Map<string, string>()
let workspaces_in_flight: Promise<void> | null = null
let workspaces_again: Promise<void> | null = null

const cloud: CloudStore = {
	is_configured: is_cloud_configured,
	user: null,
	workspaces: [],
	roles: {},
	published_slugs: {},
	hub_listed: {},
	hub_hidden: {},
	shared_out: {},
	has_members: {},
	root_look: {},
	synced_on: {},
	is_loading: false,
	last_error: null,
	notice: null,
	password_prompt: null,
	password_needs_link: false,
	my_invites: [],
	invite_view: null,
	shared_view: null,
	my_profile: null,
	billing: null,
	owner_usage: null,
	plan_loading: false,
	publication_view: null,
	public_not_found: null,
	profile_view: null,
	profile_not_found: null,
	hub_items: [],
	hub_total: 0,
	hub_loading: false,
	hub_authors: [],
	hub_authors_total: 0,
	hub_authors_loading: false,
	hub_tags: [],
	hub_tags_total: 0,
	hub_tags_loading: false,

	async init() {
		if (!supabase) return
		// cloud desktop boards trigger sidebar refetches through the
		// workspaces_list registry (import cycle avoidance)
		register_cloud_workspaces_refetch(() => {
			void this.fetch_workspaces()
		})
		// localStorage only — getSession() refreshes an expired access token
		// and would hold the shell until the request times out
		this.user = cached_session_user()
		// a signup whose password was never saved asks for it again
		if (this.user && !this.password_prompt && password_pending_for(this.user.id)) this.password_prompt = 'confirm_signup'
		if (take_password_recovery()) this.password_prompt = 'recovery'
		if (this.user) {
			// the pictures kept on this device belong to this account
			set_pile_image_owner(this.user.id)
			set_folder_list_owner(this.user.id)
			void this.load_after_sign_in()
		}

		supabase.auth.onAuthStateChange((event, session) => {
			if (event === 'PASSWORD_RECOVERY') {
				this.password_prompt = 'recovery'
				take_password_recovery()
			}
			if (session) {
				// the session the confirmation link brought sets the password
				if (!this.password_prompt && take_signup_confirmation()) {
					this.password_prompt = 'confirm_signup'
					mark_password_pending(session.user.id)
				} else if (!this.password_prompt && password_pending_for(session.user.id)) {
					this.password_prompt = 'confirm_signup'
				}
				this.user = session.user
				set_pile_image_owner(session.user.id)
				set_folder_list_owner(session.user.id)
				// Defer out of the auth callback (lock + fresh JWT clock skew).
				const user_id = session.user.id
				setTimeout(() => {
					if (this.user?.id !== user_id) return
					void this.load_after_sign_in()
					if (this.profile_view) {
						this.profile_view.can_edit_any = this.profile_view.profile.id === user_id
					}
				}, 0)
				return
			}
			// Failed refresh while the refresh token is still stored. Keep the
			// cached user and local workspaces; cloud data retries on
			// TOKEN_REFRESHED / SIGNED_IN and on the browser `online` event.
			if (is_transient_empty_session(event, cached_session_user())) return
			// Covers and folder lists stay between visits; the next account must not get them
			reset_pile_image_cache()
			void reset_folder_list_cache()
			forget_cloud_roots()
			this.workspaces = []
			this.roles = {}
			this.published_slugs = {}
			this.hub_listed = {}
			this.hub_hidden = {}
			this.shared_out = {}
			this.root_look = {}
			this.synced_on = {}
			this.my_profile = null
			this.billing = null
			this.owner_usage = null
			this.plan_loading = false
			this.user = null
			this.password_prompt = null
			this.my_invites = []
			// keep the /invite/:token card so signing out to switch accounts
			// does not flash “no longer valid”
			if (this.invite_view) this.invite_view = { ...this.invite_view, error: null }
			if (this.shared_view) this.shared_view = { ...this.shared_view, loading: false, error: null }
			// authenticated cloud workspace; keep public-URL views (publication_view)
			if (store.workspace?.type === 'cloud' && !this.publication_view) {
				store.close_workspace()
			}
			if (this.publication_view) this.publication_view.can_edit_source = false
			if (this.profile_view) this.profile_view.can_edit_any = false
		})

		if (typeof window !== 'undefined') {
			window.addEventListener('online', () => {
				if (!this.user) return
				void this.load_after_sign_in()
			})
		}
	},

	/** Fetches cloud lists after a session is available; waits out JWT iat skew. */
	async load_after_sign_in() {
		if (this.user && !this.owner_usage) this.plan_loading = true
		await wait_for_jwt_ready(require_supabase())
		if (!this.user) {
			this.plan_loading = false
			return
		}
		// launch and the auth events that follow it ask together: one read
		void this.fetch_workspaces({ join: true })
		void this.fetch_profile()
		void this.fetch_plan()
		// signing in while viewing a publication may unlock the Edit button
		void this.refresh_public_edit_access()
		void this.fetch_my_invites()
		// an invitation waits for its Accept; signing in only stops the spinner
		if (this.invite_view?.loading) this.invite_view = { ...this.invite_view, loading: false }
		if (this.shared_view) void this.accept_shared()
	},

	async sign_up(email: string, password: string, redirect_to?: string, captcha_token?: string | null) {
		this.last_error = null
		this.notice = null
		const origin = public_origin()
		const { data, error } = await require_supabase().auth.signUp({
			email,
			password,
			options: {
				emailRedirectTo: redirect_to || origin,
				// checked by the backend's "Before User Created" hook, then dropped
				...(captcha_token ? { data: { captcha_token } } : {}),
			},
		})
		if (error) {
			this.last_error = sign_up_error_message(error)
			return
		}
		// email confirmation enabled → no session yet; disabled → onAuthStateChange sets the user
		if (!data.session) {
			this.notice = t('auth.sign_up_sent')
		}
	},

	async sign_in(email: string, password: string) {
		this.last_error = null
		this.notice = null
		const { error } = await require_supabase().auth.signInWithPassword({ email, password })
		if (error) {
			this.last_error = error.message
		}
	},

	async sign_out() {
		this.last_error = null
		// a picture or a look still on its way to the cloud would be dropped: ask first
		const dropping = has_unsaved_writes()
		if (!(await may_drop_unsaved('sign_out'))) return
		const { error } = await require_supabase().auth.signOut()
		if (error) {
			this.last_error = error.message
			return
		}
		// the store that started it is gone: the sign-in form says it
		if (dropping) this.last_error = t('unsaved.cancelled')
	},

	async request_password_reset(email: string) {
		this.last_error = null
		this.notice = null
		const { error } = await require_supabase().auth.resetPasswordForEmail(email, {
			redirectTo: public_origin(),
		})
		if (error) {
			this.last_error = error.message
			return
		}
		this.notice = 'Check your email for a link to choose a new password.'
	},

	async update_password(password: string) {
		this.last_error = null
		const client = require_supabase()
		const before = this.user?.updated_at ?? null
		let error: unknown = null
		try {
			error = (await client.auth.updateUser({ password })).error
		} catch (thrown) {
			error = thrown
		}
		if (error && is_offline_error(error)) {
			// No answer is not a refusal: the change may have landed and only
			// the answer was lost. The account says whether it changed since
			const changed = await client.auth.getUser().then(
				({ data }) => !!data.user?.updated_at && before !== null && data.user.updated_at > before,
				() => false,
			)
			if (!changed) {
				this.last_error = t('password.no_answer')
				return false
			}
			error = null
		}
		if (error && is_reauthentication_needed(error)) {
			// a session older than a day may not set a password without a fresh
			// sign-in; a new email link is one, and it opens this dialog again
			this.password_needs_link = true
			return false
		}
		if (error) {
			this.last_error = sign_up_error_message(error, 'Could not update the password')
			return false
		}
		this.password_needs_link = false
		// the dialog says it itself; a notice here would turn up later on the account page
		clear_password_pending()
		return true
	},

	async change_password(current: string, password: string) {
		this.last_error = null
		this.notice = null
		const email = this.user?.email
		if (!email) {
			this.last_error = 'Not signed in'
			return false
		}
		const { error: reauth_error } = await require_supabase().auth.signInWithPassword({
			email,
			password: current,
		})
		if (reauth_error) {
			this.last_error = reauth_error.message
			return false
		}
		return this.update_password(password)
	},

	open_password_change() {
		this.last_error = null
		this.password_prompt = 'change'
	},

	dismiss_password_prompt() {
		this.password_prompt = null
		this.password_needs_link = false
		this.last_error = null
	},

	async send_password_link() {
		const email = this.user?.email
		if (!email) return false
		await this.request_password_reset(email)
		// the dialog says it was sent; the notice would turn up later on the account page
		this.notice = null
		return !this.last_error
	},

	// Step-up: the backend refuses a session that did not authenticate within
	// the last few minutes (reauth_required), so the password is re-entered
	// and exchanged for a fresh session right before the call — a stolen
	// access token alone cannot wipe the account
	async delete_account(password: string) {
		this.last_error = null
		const client = require_supabase()
		const email = this.user?.email
		if (!email) {
			this.last_error = 'Not signed in'
			return
		}
		const { error: reauth_error } = await client.auth.signInWithPassword({ email, password })
		if (reauth_error) {
			this.last_error = reauth_error.message
			return
		}
		const { data } = await client.auth.getSession()
		const token = data.session?.access_token
		if (!token) {
			this.last_error = 'Not signed in'
			return
		}
		const response = await fetch(`${backend_url}/account/delete`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}` },
		})
		if (!response.ok) {
			this.last_error = `Account deletion failed: ${response.status} ${await response.text()}`
			return
		}
		notify_cloud_workspaces_synced()
		// auth.signOut() always POSTs /logout — after deleteUser that is a 403
		// (auth-js swallows it, but the browser still logs the failed request).
		// Clear storage + emit SIGNED_OUT the same way signOut does, without
		// the network call. _removeSession is private on GoTrueClient.
		await (
			client.auth as unknown as { _removeSession: () => Promise<void> }
		)._removeSession()
	},

	fetch_workspaces(options?: { join?: boolean }) {
		if (workspaces_in_flight) {
			if (options?.join) return workspaces_in_flight
			workspaces_again ??= workspaces_in_flight.then(() => {
				workspaces_again = null
				return this.fetch_workspaces()
			})
			return workspaces_again
		}
		workspaces_in_flight = this.read_workspaces().finally(() => { workspaces_in_flight = null })
		return workspaces_in_flight
	},

	async read_workspaces() {
		this.is_loading = true
		try {
			const user_id = this.user?.id
			if (!user_id) {
				this.workspaces = []
				this.roles = {}
				this.published_slugs = {}
				this.hub_listed = {}
				this.hub_hidden = {}
				this.shared_out = {}
				this.has_members = {}
				this.root_look = {}
				this.synced_on = {}
				return
			}

			// Owned + member workspaces only — a bare is_public filter would
			// also pull every public workspace in the project into this list.
			// The two reads do not depend on each other: they go together
			const trace = cloud_trace('cloud list')
			const [
				{ data: owned, error: owned_error },
				{ data: memberships, error: members_error },
			] = await trace.step('owned_members', () => Promise.all([
				with_jwt_clock_retry(() =>
					require_supabase()
						.from('workspaces')
						.select('id, name, owner_id, slug, is_public, hub_publications!source_workspace_id (source_workspace_id, hidden_at), workspace_members(user_id), workspace_invites(email, expires_at)')
						.eq('owner_id', user_id)
						.order('created_at'),
				),
				with_jwt_clock_retry(() =>
					require_supabase()
						.from('workspace_members')
						.select('workspace_id, role')
						.eq('user_id', user_id),
				),
			]))
			if (owned_error) {
				trace.end()
				this.last_error = cloud_failure_message(owned_error, CLOUD_UNAVAILABLE)
				return
			}
			if (members_error) {
				trace.end()
				this.last_error = cloud_failure_message(members_error, CLOUD_UNAVAILABLE)
				return
			}

			const owned_ids = new Set((owned ?? []).map(ws => ws.id as string))
			const member_ids = (memberships ?? [])
				.map(m => m.workspace_id as string)
				.filter(id => !owned_ids.has(id))

			let shared: { id: string; name: string; owner_id: string }[] = []
			if (member_ids.length > 0) {
				const { data: shared_rows, error: shared_error } = await trace.step('shared', () => with_jwt_clock_retry(() =>
					require_supabase()
						.from('workspaces')
						.select('id, name, owner_id')
						.in('id', member_ids),
				))
				if (shared_error) {
					trace.end()
					this.last_error = cloud_failure_message(shared_error, CLOUD_UNAVAILABLE)
					return
				}
				shared = (shared_rows ?? []) as { id: string; name: string; owner_id: string }[]
			}

			const rows = [
				...(owned ?? []).map(ws => ({
					id: ws.id as string,
					name: ws.name as string,
					owner_id: ws.owner_id as string,
				})),
				...shared,
			]
			// A folder being trashed stays out, even from a list read before the trash landed
			// …and a folder being renamed keeps its new name over a list read before the rename landed
			this.workspaces = rows.filter(ws => !trashing_ids.has(ws.id)).map(ws => ({
				type: 'cloud' as const,
				id: ws.id,
				name: renaming_names.get(ws.id) ?? ws.name,
			}))
			notify_cloud_workspaces_synced()

			const roles: Record<string, WorkspaceAccess> = {}
			for (const ws of rows) {
				if (ws.owner_id === user_id) roles[ws.id] = 'owner'
			}
			for (const m of memberships ?? []) {
				roles[m.workspace_id as string] = m.role as WorkspaceRole
			}
			this.roles = roles

			this.published_slugs = owned_public_slugs(owned ?? [])
			this.hub_listed = owned_hub_listed(owned ?? [])
			this.hub_hidden = owned_hub_hidden(owned ?? [])
			this.shared_out = owned_shared_out(owned ?? [])
			this.has_members = owned_has_members(owned ?? [])
			const [look, synced_on] = await trace.step('root_look', () => Promise.all([
				fetch_root_look(rows.map(ws => ws.id)),
				fetch_synced_on(),
			]))
			this.root_look = look
			this.synced_on = synced_on
			trace.end()
			if (this.last_error === CLOUD_UNAVAILABLE) this.last_error = null
		} catch (error) {
			this.last_error = cloud_failure_message(error, CLOUD_UNAVAILABLE)
		} finally {
			this.is_loading = false
		}
	},

	async refresh_root_look() {
		const ids = this.workspaces.map(ws => ws.id)
		if (ids.length === 0) return
		const [look, synced_on] = await Promise.all([fetch_root_look(ids), fetch_synced_on()])
		if (this.workspaces.map(ws => ws.id).join('\0') !== ids.join('\0')) return
		this.root_look = look
		this.synced_on = synced_on
	},

	role_of(workspace_id: string): WorkspaceAccess | null {
		return this.roles[workspace_id] ?? null
	},

	async create(name: string): Promise<string | null> {
		this.last_error = null
		let workspace_id: string
		try {
			workspace_id = await create_workspace(require_supabase(), name)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return null
		}
		await this.fetch_workspaces()
		return workspace_id
	},

	/**
	 * The new name shows at once; the cloud is told behind it. A refusal puts
	 * the old name back, with `last_error` set
	 */
	async rename(workspace_id: string, name: string) {
		this.last_error = null
		const old_name = this.workspaces.find(ws => ws.id === workspace_id)?.name
		const show = (shown: string) => {
			this.workspaces = this.workspaces.map(ws => (ws.id === workspace_id ? { ...ws, name: shown } : ws))
			if (store.workspace?.type === 'cloud' && store.workspace.uid === workspace_id) {
				store.workspace.name = shown
			}
		}
		renaming_names.set(workspace_id, name)
		show(name)
		let refused: string | null = null
		try {
			const { error } = await require_supabase()
				.from('workspaces')
				.update({ name })
				.eq('id', workspace_id)
			if (error) refused = error.message
		} catch (error) {
			refused = error instanceof Error ? error.message : String(error)
		}
		if (refused !== null) {
			// A later rename of the same folder owns the name now
			if (renaming_names.get(workspace_id) === name) {
				renaming_names.delete(workspace_id)
				if (old_name !== undefined) show(old_name)
			}
			this.last_error = refused
			return
		}
		try {
			await this.fetch_workspaces()
		} finally {
			if (renaming_names.get(workspace_id) === name) renaming_names.delete(workspace_id)
		}
	},

	async remove(workspace_id: string) {
		this.last_error = null
		// The trash first, then out of it: purge_workspace takes the tree lock
		// and hard-deletes only a trashed workspace of the caller. A failure
		// between the two leaves it in the trash, never half-deleted
		try {
			await trash_workspace(require_supabase(), workspace_id)
			await purge_workspace(require_supabase(), workspace_id)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			// a trashed workspace that the purge refused shows up in the trash
			notify_cloud_workspace_trash_changed(workspace_id)
			return
		}
		// deleting a public workspace drops the live URL; close the visitor view
		if (this.publication_view?.workspace_id === workspace_id) {
			this.publication_view = null
			this.public_not_found = null
		}
		if (store.workspace?.type === 'cloud' && store.workspace.uid === workspace_id) {
			store.close_workspace()
		}
		await this.fetch_workspaces()
	},

	async open(item: WorkspacesListItem) {
		this.publication_view = null
		this.public_not_found = null
		this.profile_view = null
		this.profile_not_found = null
		await open_workspace(item)
	},

	async open_public(username: string, slug: string): Promise<boolean> {
		this.last_error = null
		this.publication_view = null
		this.public_not_found = null
		this.profile_view = null
		this.profile_not_found = null
		let pub
		try {
			pub = await get_published_workspace(require_supabase(), username, slug)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
		if (!pub) {
			this.public_not_found = `${username}/${slug}`
			return false
		}
		this.publication_view = {
			username,
			slug,
			...publication_view_ids(pub),
			can_edit_source: false,
		}
		// visitor chrome is always read-only; owner/editor get Edit to reopen
		// the same id with write access
		const opened = await open_workspace(
			{ type: 'cloud', id: pub.id, name: pub.name },
			{ public_readonly: true },
		)
		if (!opened) {
			this.publication_view = null
			return false
		}
		await this.refresh_public_edit_access()
		return true
	},

	async open_source_for_edit() {
		const workspace_id = this.publication_view?.workspace_id
		if (!workspace_id) return
		if (!this.workspaces.length) await this.fetch_workspaces()
		const item = this.workspaces.find(ws => ws.id === workspace_id)
		if (!item) {
			this.last_error = 'This workspace is not available for this account'
			return
		}
		await this.open(item)
	},

	async fork(): Promise<boolean> {
		const view = this.publication_view
		if (!view?.workspace_id || !this.user) return false
		this.last_error = null
		let workspace_id: string
		try {
			workspace_id = await fork_workspace(require_supabase(), view.workspace_id, backend_url)
		} catch (error) {
			if (!open_quota_wall_from_error(error)) {
				this.last_error = error instanceof Error ? error.message : String(error)
			}
			return false
		}
		await this.fetch_workspaces()
		const item = this.workspaces.find(ws => ws.id === workspace_id)
		if (!item) {
			this.last_error = 'The forked workspace is not available'
			return false
		}
		// open() resets publication_view; keep the counter honest for the
		// Hub cards in case the user goes back without a refetch
		await this.open(item)
		return true
	},

	async open_profile(username: string) {
		this.last_error = null
		this.profile_view = null
		this.profile_not_found = null
		try {
			const profile = await get_profile_by_username(require_supabase(), username)
			if (!profile) {
				this.profile_not_found = username
				return
			}
			const publications = await list_user_publications(require_supabase(), profile.id)
			this.profile_view = {
				profile,
				publications,
				can_edit_any: this.user?.id === profile.id,
			}
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
		}
	},

	async fetch_hub(opts?: { query?: string; tag?: string | null; page?: number }) {
		const gen = ++hub_gen
		this.hub_loading = true
		try {
			const page = await list_hub_publications(require_supabase(), {
				query: opts?.query,
				tag: opts?.tag || undefined,
				limit: HUB_PAGE_SIZE,
				offset: hub_offset(opts?.page),
			})
			if (gen !== hub_gen) return
			this.hub_items = page.items
			this.hub_total = page.total
		} catch (error) {
			if (gen !== hub_gen) return
			this.last_error = error instanceof Error ? error.message : String(error)
		} finally {
			if (gen === hub_gen) this.hub_loading = false
		}
	},

	async fetch_hub_authors(opts?: { query?: string; page?: number }) {
		const gen = ++hub_authors_gen
		this.hub_authors_loading = true
		try {
			const page = await list_hub_authors(require_supabase(), {
				query: opts?.query,
				limit: HUB_PAGE_SIZE,
				offset: hub_offset(opts?.page),
			})
			if (gen !== hub_authors_gen) return
			this.hub_authors = page.items
			this.hub_authors_total = page.total
		} catch (error) {
			if (gen !== hub_authors_gen) return
			this.last_error = error instanceof Error ? error.message : String(error)
		} finally {
			if (gen === hub_authors_gen) this.hub_authors_loading = false
		}
	},

	async fetch_hub_tags(opts?: { query?: string; page?: number }) {
		const gen = ++hub_tags_gen
		this.hub_tags_loading = true
		try {
			const page = await list_hub_tags(require_supabase(), {
				query: opts?.query,
				limit: HUB_PAGE_SIZE,
				offset: hub_offset(opts?.page),
			})
			if (gen !== hub_tags_gen) return
			this.hub_tags = page.items
			this.hub_tags_total = page.total
		} catch (error) {
			if (gen !== hub_tags_gen) return
			this.last_error = error instanceof Error ? error.message : String(error)
		} finally {
			if (gen === hub_tags_gen) this.hub_tags_loading = false
		}
	},

	async refresh_public_edit_access() {
		const view = this.publication_view
		if (!view?.workspace_id) return
		try {
			const access = await get_workspace_access(require_supabase(), view.workspace_id)
			view.can_edit_source = access === 'owner' || access === 'editor'
		} catch {
			// stay view-only; a failed access check must not break the public page
		}
	},

	async fetch_profile() {
		try {
			this.my_profile = await get_my_profile(require_supabase())
		} catch (error) {
			this.last_error = cloud_failure_message(error, CLOUD_UNAVAILABLE)
		}
	},

	async fetch_plan() {
		if (!this.user) {
			this.billing = null
			this.owner_usage = null
			this.plan_loading = false
			return
		}
		this.plan_loading = true
		try {
			const client = require_supabase()
			const [billing, usage] = await Promise.all([
				get_billing_account(client),
				owner_usage(client),
			])
			this.billing = billing
			this.owner_usage = usage
		} catch (error) {
			this.last_error = cloud_failure_message(error, CLOUD_UNAVAILABLE)
		} finally {
			this.plan_loading = false
		}
	},

	async save_username(username: string): Promise<boolean> {
		this.last_error = null
		try {
			this.my_profile = await update_profile(require_supabase(), { username })
			return true
		} catch (error) {
			this.last_error = translate_profile_error(error)
			return false
		}
	},

	async save_display_name(display_name: string): Promise<boolean> {
		this.last_error = null
		try {
			this.my_profile = await update_profile(require_supabase(), {
				display_name: display_name || null,
			})
			return true
		} catch (error) {
			this.last_error = translate_profile_error(error)
			return false
		}
	},

	clear_error() {
		this.last_error = null
	},

	/**
	 * The folder leaves the list at once; the cloud is told behind it. A
	 * refusal puts it back where it was, with `last_error` set
	 */
	async trash(workspace_id: string) {
		this.last_error = null
		const index = this.workspaces.findIndex(ws => ws.id === workspace_id)
		const entry = index === -1 ? null : this.workspaces[index]!
		trashing_ids.add(workspace_id)
		if (entry) this.workspaces = this.workspaces.filter(ws => ws.id !== workspace_id)
		try {
			await trash_workspace(require_supabase(), workspace_id)
		} catch (error) {
			trashing_ids.delete(workspace_id)
			if (entry && !this.workspaces.some(ws => ws.id === workspace_id)) {
				const next = [...this.workspaces]
				next.splice(Math.min(index, next.length), 0, entry)
				this.workspaces = next
			}
			this.last_error = error instanceof Error ? error.message : String(error)
			return
		}
		notify_cloud_workspace_trash_changed(workspace_id)
		if (store.workspace?.type === 'cloud' && store.workspace.uid === workspace_id) {
			store.close_workspace()
		}
		try {
			await this.fetch_workspaces()
		} finally {
			trashing_ids.delete(workspace_id)
		}
	},

	async restore_trashed_workspace(workspace_id: string): Promise<boolean> {
		this.last_error = null
		try {
			await restore_workspace(require_supabase(), workspace_id)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
		// Back from the trash: the list shows it again even while the trash's own read is still out
		trashing_ids.delete(workspace_id)
		notify_cloud_workspace_trash_changed(workspace_id)
		await this.fetch_workspaces()
		return true
	},

	async purge_trashed_workspace(workspace_id: string): Promise<boolean> {
		try {
			await purge_workspace(require_supabase(), workspace_id)
			notify_cloud_workspace_trash_changed(workspace_id)
			return true
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
	},

	async list_trashed(): Promise<TrashedWorkspace[]> {
		try {
			return await list_trashed_workspaces(require_supabase())
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return []
		}
	},

	async fetch_trash(workspace_id: string): Promise<TrashEntry[]> {
		try {
			return await list_trash(require_supabase(), workspace_id)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return []
		}
	},

	async fetch_usage(workspace_id: string): Promise<WorkspaceUsage | null> {
		try {
			return await workspace_usage(require_supabase(), workspace_id)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return null
		}
	},

	async restore(workspace_id: string, path: string): Promise<boolean> {
		try {
			await restore_entry(require_supabase(), workspace_id, path)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
		const ws = store.workspace
		if (ws?.type === 'cloud' && ws.uid === workspace_id) {
			await ws.reload_folder_cache(ws.opened_folder_id)
		}
		return true
	},

	/** Back from the trash by row id: redo of a restore from the trash page */
	async restore_by_id(workspace_id: string, entry_id: string): Promise<boolean> {
		try {
			await restore_entry_id(require_supabase(), entry_id)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
		const ws = store.workspace
		if (ws?.type === 'cloud' && ws.uid === workspace_id) await ws.reload_folder_cache(ws.opened_folder_id)
		return true
	},

	/** To the trash again by row id: undo of a restore from the trash page */
	async trash_by_id(workspace_id: string, entry_id: string): Promise<boolean> {
		try {
			await trash_entry_id(require_supabase(), entry_id)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
		const ws = store.workspace
		if (ws?.type === 'cloud' && ws.uid === workspace_id) await ws.reload_folder_cache(ws.opened_folder_id)
		return true
	},

	async purge(workspace_id: string, path: string): Promise<boolean> {
		try {
			await purge_entry(require_supabase(), workspace_id, path)
			return true
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
	},

	async purge_all(workspace_id: string): Promise<boolean> {
		try {
			await purge_trash(require_supabase(), workspace_id)
			return true
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
	},

	async list_members(workspace_id: string): Promise<WorkspaceMember[]> {
		try {
			return await list_workspace_members(require_supabase(), workspace_id)
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return []
		}
	},

	async add_member(workspace_id: string, email: string, role: WorkspaceRole): Promise<'member' | 'pending' | false> {
		this.last_error = null
		this.notice = null
		try {
			const token = (await require_supabase().auth.getSession()).data.session?.access_token
			if (!token) {
				this.last_error = 'Not signed in'
				return false
			}
			const response = await fetch(`${backend_url}/workspace/invite`, {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${token}`,
					'Content-Type': 'application/json',
				},
				// the mail goes out in the inviter's interface language
				body: JSON.stringify({ workspace_id, email, role, locale: locale.value }),
			})
			const body = (await response.json().catch(() => null)) as { error?: unknown; status?: unknown } | null
			if (!response.ok) {
				this.last_error = typeof body?.error === 'string' ? body.error : 'Could not add member'
				return false
			}
			return body?.status === 'pending' ? 'pending' : 'member'
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
	},

	async list_invites(workspace_id: string): Promise<WorkspaceInvite[]> {
		try {
			const { data, error } = await require_supabase()
				.from('workspace_invites')
				.select('workspace_id, email, role, invited_by, created_at, expires_at')
				.eq('workspace_id', workspace_id)
				.gt('expires_at', new Date().toISOString())
				.order('created_at')
			if (error) {
				this.last_error = error.message
				return []
			}
			return (data ?? []) as WorkspaceInvite[]
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return []
		}
	},

	// no RPC needed: the members_update/members_delete policies let the owner
	// change and remove rows directly
	async update_member_role(workspace_id: string, user_id: string, role: WorkspaceRole): Promise<boolean> {
		this.last_error = null
		const { error } = await require_supabase()
			.from('workspace_members')
			.update({ role })
			.eq('workspace_id', workspace_id)
			.eq('user_id', user_id)
		if (error) {
			this.last_error = error.message
			return false
		}
		if (store.workspace?.type === 'cloud' && store.workspace.uid === workspace_id) {
			void this.fetch_workspaces()
		}
		return true
	},

	async remove_member(workspace_id: string, user_id: string): Promise<boolean> {
		this.last_error = null
		const { error } = await require_supabase()
			.from('workspace_members')
			.delete()
			.eq('workspace_id', workspace_id)
			.eq('user_id', user_id)
		if (error) {
			this.last_error = error.message
			return false
		}
		return true
	},

	async update_invite_role(workspace_id: string, email: string, role: WorkspaceRole): Promise<boolean> {
		this.last_error = null
		const { error } = await require_supabase()
			.from('workspace_invites')
			.update({ role })
			.eq('workspace_id', workspace_id)
			.eq('email', email)
		if (error) {
			this.last_error = error.message
			return false
		}
		return true
	},

	async revoke_invite(workspace_id: string, email: string): Promise<boolean> {
		this.last_error = null
		const { error } = await require_supabase()
			.from('workspace_invites')
			.delete()
			.eq('workspace_id', workspace_id)
			.eq('email', email)
		if (error) {
			this.last_error = error.message
			return false
		}
		return true
	},

	async open_invite(token: string): Promise<void> {
		this.invite_view = { token, preview: null, loading: true, error: null }
		try {
			const preview = await preview_workspace_invite(require_supabase(), token)
			if (!this.invite_view || this.invite_view.token !== token) return
			if (preview) {
				remember_invite_workspace(token, preview.workspace_id)
				// shown with Accept and Decline: nobody joins a board unasked
				this.invite_view = { token, preview, loading: false, error: null }
				return
			}
			this.invite_view = { token, preview: null, loading: false, error: null }
			// no live invite: already accepted (open the board) or gone
			if (this.user && recalled_invite_workspace(token)) {
				await this.accept_invite()
				return
			}
			this.invite_view = {
				token,
				preview: null,
				loading: false,
				error: 'This invitation is no longer valid',
			}
		} catch {
			if (!this.invite_view || this.invite_view.token !== token) return
			this.invite_view = {
				token,
				preview: null,
				loading: false,
				error: 'This invitation is no longer valid',
			}
		}
	},

	async accept_invite(): Promise<boolean> {
		const view = this.invite_view
		if (!view || !this.user) return false
		await wait_for_jwt_ready(require_supabase())
		if (!this.user) return false
		const workspace_id = view.preview?.workspace_id ?? recalled_invite_workspace(view.token)
		if (view.preview?.email && !invite_emails_match(this.user.email, view.preview.email)) {
			if (this.invite_view?.token === view.token) {
				this.invite_view = {
					...this.invite_view,
					loading: false,
					error: 'Sign in with the email this invite was sent to',
				}
			}
			return false
		}
		if (!workspace_id) {
			if (this.invite_view?.loading && !this.invite_view.preview) return false
			if (this.invite_view?.token === view.token) {
				this.invite_view = {
					token: view.token,
					preview: null,
					loading: false,
					error: 'This invitation is no longer valid',
				}
			}
			return false
		}
		if (this.invite_view?.token === view.token) {
			this.invite_view = { ...this.invite_view, loading: true, error: null }
		}
		let accepted: boolean
		try {
			// true also when this account is a member already (a second click)
			accepted = await accept_workspace_invite(require_supabase(), workspace_id)
		} catch (error) {
			if (this.invite_view?.token === view.token) {
				this.invite_view = { ...this.invite_view, loading: false, error: share_error_message(error) }
			}
			return false
		}
		if (!accepted) {
			// revoked or expired between the preview and the click
			if (this.invite_view?.token === view.token) {
				this.invite_view = { ...this.invite_view, loading: false, error: t('invite.gone') }
			}
			return false
		}
		this.my_invites = this.my_invites.filter(invite => invite.workspace_id !== workspace_id)
		await this.fetch_workspaces()
		remember_invite_workspace(view.token, workspace_id)
		const item = this.workspaces.find(ws => ws.id === workspace_id)
		const role = this.role_of(workspace_id)
		// Owner already has the board; opening it looks like the invite was
		// accepted while Share still shows pending. Only a member role is
		// the invitee after claim / handle_new_user.
		if (!item || role === 'owner' || role == null) {
			if (this.invite_view?.token === view.token) {
				this.invite_view = {
					...this.invite_view,
					loading: false,
					error: 'Sign in with the email this invite was sent to',
				}
			}
			return false
		}
		if (this.invite_view?.token === view.token) {
			this.invite_view = { ...this.invite_view, loading: true, error: null }
		}
		if (typeof history !== 'undefined') history.replaceState(null, '', '/')
		try {
			await open_workspace(item)
		} finally {
			if (this.invite_view?.token === view.token) this.invite_view = null
		}
		return true
	},

	/** Declines the invitation on the /invite page; the owner sees it gone */
	async decline_invite(): Promise<boolean> {
		const view = this.invite_view
		const workspace_id = view?.preview?.workspace_id
		if (!view || !this.user || !workspace_id) return false
		try {
			await decline_workspace_invite(require_supabase(), workspace_id)
		} catch (error) {
			// the /invite page shows the card's own error line
			if (this.invite_view?.token === view.token) {
				this.invite_view = { ...this.invite_view, error: share_error_message(error) }
			}
			return false
		}
		this.my_invites = this.my_invites.filter(invite => invite.workspace_id !== workspace_id)
		return true
	},

	async fetch_my_invites(): Promise<void> {
		const user_id = this.user?.id
		if (!user_id) return
		try {
			const invites = await list_my_invites(require_supabase())
			// a sign-out or another account meanwhile: the list was not theirs
			if (this.user?.id === user_id) this.my_invites = invites
		} catch {
			// a database without the RPC yet: no list, nothing else breaks
		}
	},

	/** Accept from the list of invitations: joins and opens the folder */
	async accept_my_invite(workspace_id: string): Promise<boolean> {
		this.last_error = null
		try {
			if (!(await accept_workspace_invite(require_supabase(), workspace_id))) {
				this.last_error = t('invite.gone')
				void this.fetch_my_invites()
				return false
			}
		} catch (error) {
			this.last_error = share_error_message(error)
			return false
		}
		this.my_invites = this.my_invites.filter(invite => invite.workspace_id !== workspace_id)
		await this.fetch_workspaces()
		const item = this.workspaces.find(ws => ws.id === workspace_id)
		if (item) await open_workspace(item)
		return true
	},

	async decline_my_invite(workspace_id: string): Promise<boolean> {
		this.last_error = null
		try {
			await decline_workspace_invite(require_supabase(), workspace_id)
		} catch (error) {
			this.last_error = share_error_message(error)
			return false
		}
		this.my_invites = this.my_invites.filter(invite => invite.workspace_id !== workspace_id)
		return true
	},

	/** A member leaves someone else's workspace: it closes and leaves the list */
	async leave_workspace(workspace_id: string): Promise<boolean> {
		this.last_error = null
		try {
			await leave_workspace(require_supabase(), workspace_id)
		} catch (error) {
			this.last_error = share_error_message(error)
			return false
		}
		if (store.workspace?.type === 'cloud' && store.workspace.uid === workspace_id) {
			store.close_workspace()
		}
		await this.fetch_workspaces()
		return true
	},

	async open_shared(workspace_id: string): Promise<void> {
		this.shared_view = { workspace_id, loading: !!this.user, error: null }
		if (this.user) await this.accept_shared()
	},

	async accept_shared(): Promise<boolean> {
		const view = this.shared_view
		if (!view || !this.user) return false
		const current = () => this.shared_view?.workspace_id === view.workspace_id
		this.shared_view = { ...view, loading: true, error: null }
		await wait_for_jwt_ready(require_supabase())
		if (!this.user || !current()) return false
		await this.fetch_workspaces({ join: true })
		if (!current()) return false
		const item = this.workspaces.find(ws => ws.id === view.workspace_id)
		if (!item || this.role_of(view.workspace_id) == null) {
			this.shared_view = { workspace_id: view.workspace_id, loading: false, error: 'no_access' }
			return false
		}
		if (typeof history !== 'undefined') history.replaceState(null, '', '/')
		try {
			await open_workspace(item)
		} finally {
			if (current()) this.shared_view = null
		}
		return true
	},

	async fetch_publication(workspace_id: string): Promise<Publication | null> {
		const { data, error } = await require_supabase()
			.from('workspaces')
			.select('slug, published_at, allow_fork, is_public, hub_publications!source_workspace_id (description, tags, allow_fork, fork_count, preview_key, hidden_at, hidden_reason)')
			.eq('id', workspace_id)
			.maybeSingle()
		if (error) {
			this.last_error = error.message
			return null
		}
		type Row = {
			slug: string | null
			published_at: string | null
			allow_fork: boolean
			is_public: boolean
			hub_publications:
				| { description: string; tags: string[]; allow_fork: boolean; fork_count: number; preview_key: string | null; hidden_at: string | null; hidden_reason: string | null }
				| { description: string; tags: string[]; allow_fork: boolean; fork_count: number; preview_key: string | null; hidden_at: string | null; hidden_reason: string | null }[]
				| null
		}
		const row = data as unknown as Row | null
		if (!row?.is_public || !row.slug) return null
		return {
			slug: row.slug,
			published_at: row.published_at,
			allow_fork: row.allow_fork,
			hub: first_embed(row.hub_publications),
		}
	},

	async report_hub(workspace_id: string, reason: string): Promise<boolean> {
		this.last_error = null
		try {
			await report_hub_listing(require_supabase(), workspace_id, reason)
			return true
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
	},

	async hub_already_reported(workspace_id: string): Promise<boolean> {
		try {
			return await hub_listing_reported(require_supabase(), workspace_id)
		} catch {
			return false
		}
	},

	async set_public_link(workspace_id: string, slug: string, allow_fork: boolean): Promise<boolean> {
		this.last_error = null
		try {
			await set_workspace_public(require_supabase(), workspace_id, slug, allow_fork)
			this.published_slugs = { ...this.published_slugs, [workspace_id]: slug }
			return true
		} catch (error) {
			if (!open_quota_wall_from_error(error)) {
				this.last_error = error instanceof Error ? error.message : String(error)
			}
			return false
		}
	},

	async publish(
		workspace_id: string,
		slug: string,
		allow_fork: boolean,
		hub: { description: string; tags: string[]; allow_fork: boolean; preview_key: string | null } | null,
	): Promise<boolean> {
		this.last_error = null
		try {
			await set_workspace_public(require_supabase(), workspace_id, slug, allow_fork)
			if (hub) {
				await set_hub_listing(
					require_supabase(),
					workspace_id,
					hub.description,
					hub.tags,
					hub.allow_fork,
					hub.preview_key,
				)
			} else {
				await remove_from_hub(require_supabase(), workspace_id)
			}
			this.published_slugs = { ...this.published_slugs, [workspace_id]: slug }
			if (hub) {
				this.hub_listed = { ...this.hub_listed, [workspace_id]: true }
			} else {
				const rest = { ...this.hub_listed }
				delete rest[workspace_id]
				this.hub_listed = rest
				const hidden_rest = { ...this.hub_hidden }
				delete hidden_rest[workspace_id]
				this.hub_hidden = hidden_rest
			}
			return true
		} catch (error) {
			if (!open_quota_wall_from_error(error)) {
				this.last_error = error instanceof Error ? error.message : String(error)
			}
			return false
		}
	},

	async unpublish(workspace_id: string): Promise<boolean> {
		this.last_error = null
		try {
			await set_workspace_private(require_supabase(), workspace_id)
			const rest = { ...this.published_slugs }
			delete rest[workspace_id]
			this.published_slugs = rest
			const hub_rest = { ...this.hub_listed }
			delete hub_rest[workspace_id]
			this.hub_listed = hub_rest
			const hidden_rest = { ...this.hub_hidden }
			delete hidden_rest[workspace_id]
			this.hub_hidden = hidden_rest
			if (this.publication_view?.workspace_id === workspace_id) {
				this.publication_view = null
			}
			return true
		} catch (error) {
			this.last_error = error instanceof Error ? error.message : String(error)
			return false
		}
	},
}

/** Postgres unique/check violations → messages the profile dialog can show */
function translate_profile_error(error: unknown): string {
	const message = cloud_failure_message(error, CLOUD_UNAVAILABLE)
	if (message === CLOUD_UNAVAILABLE) return message
	if (message.includes('duplicate key')) return 'username is taken'
	if (message.includes('violates check constraint')) return 'invalid username format'
	return message
}

const cloud_store = reactive(cloud)
// Pile Commander AI needs an account (store/ai.ts reads this, not the cloud store)
watch(() => cloud_store.user?.id ?? null, (id) => {
	ai_signed_in.value = id !== null
}, { immediate: true })
export default cloud_store
