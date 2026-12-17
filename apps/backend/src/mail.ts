import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError } from "./auth";
import type { EgressAlert } from "./egress";
import type { Env } from "./env";

// Cloud Plunk; the legacy api.useplunk.com host rejects new-account keys
export const PLUNK_SEND_URL = "https://next-api.useplunk.com/v1/send";
const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

type EmailData = {
	token: string;
	token_hash: string;
	redirect_to: string;
	email_action_type: string;
	token_new: string;
	token_hash_new: string;
};

type HookUser = {
	email: string;
	new_email: string;
};

// Supabase stores the hook secret as `v1,whsec_<base64>`; the library and
// the dashboard also accept the bare `whsec_…` form, which is also what
// Polar hands out for a webhook endpoint
export function hook_secret_bytes(raw: string, what = "send-email hook"): Buffer {
	let value = raw.trim();
	if (value.startsWith("v1,")) value = value.slice(3);
	if (value.startsWith("whsec_")) value = value.slice(6);
	const key = Buffer.from(value, "base64");
	if (key.length === 0) throw new ApiError(503, `${what} is not configured`);
	return key;
}

export function verify_standard_webhook(
	payload: string,
	headers: { id: string; timestamp: string; signature: string },
	secret: Buffer,
	now_seconds = Math.floor(Date.now() / 1000),
): void {
	if (!headers.id || !headers.timestamp || !headers.signature) {
		throw new ApiError(401, "invalid webhook signature");
	}
	const timestamp = Number(headers.timestamp);
	if (!Number.isFinite(timestamp) || Math.abs(now_seconds - timestamp) > WEBHOOK_TOLERANCE_SECONDS) {
		throw new ApiError(401, "invalid webhook signature");
	}

	const expected = createHmac("sha256", secret)
		.update(`${headers.id}.${headers.timestamp}.${payload}`)
		.digest();

	for (const part of headers.signature.trim().split(/\s+/)) {
		const comma = part.indexOf(",");
		if (comma === -1) continue;
		if (part.slice(0, comma) !== "v1") continue;
		let provided: Buffer;
		try {
			provided = Buffer.from(part.slice(comma + 1), "base64");
		} catch {
			continue;
		}
		if (provided.length === expected.length && timingSafeEqual(provided, expected)) return;
	}
	throw new ApiError(401, "invalid webhook signature");
}

export function confirmation_url(
	supabase_url: string,
	token_hash: string,
	type: string,
	redirect_to: string,
): string {
	const params = new URLSearchParams({
		token: token_hash,
		type,
		redirect_to,
	});
	return `${supabase_url.replace(/\/$/, "")}/auth/v1/verify?${params.toString()}`;
}

/**
 * User text on its way into a mail SUBJECT. Subjects are not HTML, so
 * escape_html does not apply, but they are a header: a newline in a board
 * name or a display name is a header boundary, and nothing in the schema
 * stops one (workspaces.name and profiles.display_name are length-capped
 * only, unlike entries.name). Strip the control characters, collapse the
 * whitespace and clamp the length so one field cannot dominate the line
 */
export function subject_text(value: string, max_length = 120): string {
	const flat = value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
	return flat.length > max_length ? `${flat.slice(0, max_length - 1)}\u2026` : flat;
}

function escape_html(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

function link_body(lead: string, href: string, label: string): string {
	return `<p>${lead}</p><p><a href="${escape_html(href)}">${label}</a></p>`;
}

export function auth_email_copy(
	action: string,
	opts: { url: string; token: string; extra?: string },
): { subject: string; body: string } {
	const { url, token, extra } = opts;
	switch (action) {
		case "signup":
		case "email":
			return {
				subject: "Confirm your email address",
				body: link_body("Follow the link to confirm this address and finish signing up.", url, "Confirm email address"),
			};
		case "invite":
			return {
				subject: "You've been invited",
				body: link_body("You've been invited to create an account. Follow the link to accept.", url, "Accept invitation"),
			};
		case "magiclink":
			return {
				subject: "Your sign-in link",
				body: link_body("Follow the link to sign in. It expires shortly and can only be used once.", url, "Sign in"),
			};
		case "recovery":
			return {
				subject: "Reset your password",
				body: link_body(
					"We received a request to reset your password. Follow the link to choose a new one.",
					url,
					"Reset password",
				),
			};
		case "email_change":
			return {
				subject: extra === "current" ? "Confirm an email change" : "Confirm your new email address",
				body: link_body("Follow the link to confirm this email change.", url, "Confirm email address"),
			};
		case "reauthentication":
			return {
				subject: `${token} is your verification code`,
				body: `<p>Use this code to verify your identity. It expires shortly.</p><p>${escape_html(token)}</p>`,
			};
		case "password_changed_notification":
			return {
				subject: "Your password was changed",
				body: "<p>The password for your account was recently changed. If you didn't do this, reset your password.</p>",
			};
		case "email_changed_notification":
			return {
				subject: "Your email address was changed",
				body: "<p>The email address for your account was changed. If you didn't do this, contact support.</p>",
			};
		case "phone_changed_notification":
			return {
				subject: "Your phone number was changed",
				body: "<p>The phone number for your account was changed. If you didn't do this, contact support.</p>",
			};
		case "identity_linked_notification":
			return {
				subject: "A sign-in method was linked",
				body: "<p>A new sign-in method was linked to your account. If you didn't do this, contact support.</p>",
			};
		case "identity_unlinked_notification":
			return {
				subject: "A sign-in method was removed",
				body: "<p>A sign-in method was removed from your account. If you didn't do this, contact support.</p>",
			};
		case "mfa_factor_enrolled_notification":
			return {
				subject: "A verification method was added",
				body: "<p>A sign-in verification method was added to your account. If you didn't do this, contact support.</p>",
			};
		case "mfa_factor_unenrolled_notification":
			return {
				subject: "A verification method was removed",
				body: "<p>A sign-in verification method was removed from your account. If you didn't do this, contact support.</p>",
			};
		default:
			return url
				? {
						subject: "Confirm this action",
						body: link_body("Follow the link to continue.", url, "Continue"),
					}
				: {
						subject: "Account notification",
						body: "<p>There was an update to your account.</p>",
					};
	}
}

export function workspace_invite_url(app_url: string, token: string): string {
	return `${app_url.replace(/\/$/, "")}/invite/${token}`;
}

/** A folder already shared with a registered member: the client opens it (`/app/<id>`) */
export function workspace_open_url(app_url: string, workspace_id: string): string {
	return `${app_url.replace(/\/$/, "")}/app/${workspace_id}`;
}

export type MailLocale = "en" | "ru" | "es" | "de" | "fr" | "it" | "pt" | "ja" | "zh";

/** The inviter's interface language; anything else mails in English: older
 *  clients send no locale. */
export function mail_locale(value: unknown): MailLocale {
	return value === "ru" || value === "es" || value === "de" || value === "fr" || value === "it" || value === "pt" || value === "ja" || value === "zh" ? value : "en";
}

type WorkspaceMailOpts = {
	inviter: string;
	workspace_name: string;
	role: "editor" | "viewer";
	url: string;
	locale?: MailLocale;
};

// Russian: present tense ("приглашает", "делится") keeps the inviter's
// gender out of the sentence
function ru_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "Кто-то",
		folder: name ? `папку «${name}»` : "папку",
		role: opts.role === "viewer" ? "зритель" : "редактор",
	};
}

// Spanish: "tú", as the app's Spanish interface speaks
function es_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "Alguien",
		folder: name ? `la carpeta «${name}»` : "una carpeta",
		role: opts.role === "viewer" ? "lector" : "editor",
	};
}

// German: "du", as the app's German interface speaks
function de_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "Jemand",
		folder: name ? `den Ordner „${name}“` : "einen Ordner",
		role: opts.role === "viewer" ? "Betrachter" : "Bearbeiter",
	};
}

// French: "vous", as the app's French interface speaks; the present tense
// ("vous invite") keeps the inviter's gender out of the sentence; `role` is
// the whole phrase, because "que" elides before "éditeur"
function fr_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "Quelqu’un",
		folder: name ? `le dossier « ${name} »` : "un dossier",
		role: opts.role === "viewer" ? "en tant que lecteur" : "en tant qu’éditeur",
	};
}

// Italian: "tu", as the app's Italian interface speaks; `role` is the whole
// phrase, because "come" takes no article
function it_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; in_folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "Qualcuno",
		folder: name ? `la cartella «${name}»` : "una cartella",
		in_folder: name ? `nella cartella «${name}»` : "in una cartella",
		role: opts.role === "viewer" ? "come lettore" : "come editor",
	};
}

// Brazilian Portuguese: "você", as the app's Portuguese interface speaks
function pt_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; in_folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "Alguém",
		folder: name ? `a pasta “${name}”` : "uma pasta",
		in_folder: name ? `para a pasta “${name}”` : "para uma pasta",
		role: opts.role === "viewer" ? "como leitor" : "como editor",
	};
}

// Japanese: polite です・ます, as the app's Japanese interface speaks; the
// folder name takes 「」 and the role comes with its particle
function ja_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "だれか",
		folder: name ? `「${name}」フォルダ` : "フォルダ",
		role: opts.role === "viewer" ? "閲覧者" : "編集者",
	};
}

// Simplified Chinese: "你", as the app's Chinese interface speaks
function zh_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "有人",
		folder: name ? `“${name}”文件夹` : "一个文件夹",
		role: opts.role === "viewer" ? "查看者" : "编辑者",
	};
}

function en_names(opts: WorkspaceMailOpts): { inviter: string; folder: string; role: string } {
	const name = subject_text(opts.workspace_name);
	return {
		inviter: subject_text(opts.inviter) || "Someone",
		folder: name ? `the “${name}” folder` : "a folder",
		role: opts.role === "viewer" ? "a viewer" : "an editor",
	};
}

export function workspace_invite_email_copy(opts: WorkspaceMailOpts): { subject: string; body: string } {
	if (opts.locale === "ru") {
		const { inviter, folder, role } = ru_names(opts);
		return {
			subject: `${inviter} приглашает вас в ${folder}`,
			body: link_body(
				`${escape_html(inviter)} приглашает вас в ${escape_html(folder)}, ваша роль — ${role}. Создайте аккаунт, чтобы открыть её.`,
				opts.url,
				"Открыть папку",
			),
		};
	}
	if (opts.locale === "es") {
		const { inviter, folder, role } = es_names(opts);
		return {
			subject: `${inviter} te invitó a ${folder}`,
			body: link_body(
				`${escape_html(inviter)} te invitó a ${escape_html(folder)} como ${role}. Crea una cuenta para abrirla.`,
				opts.url,
				"Abrir la carpeta",
			),
		};
	}
	if (opts.locale === "de") {
		const { inviter, folder, role } = de_names(opts);
		return {
			subject: `${inviter} hat dich in ${folder} eingeladen`,
			body: link_body(
				`${escape_html(inviter)} hat dich als ${role} in ${escape_html(folder)} eingeladen. Erstelle ein Konto, um ihn zu öffnen.`,
				opts.url,
				"Ordner öffnen",
			),
		};
	}
	if (opts.locale === "fr") {
		const { inviter, folder, role } = fr_names(opts);
		return {
			subject: `${inviter} vous invite à rejoindre ${folder}`,
			body: link_body(
				`${escape_html(inviter)} vous invite à rejoindre ${escape_html(folder)} ${role}. Créez un compte pour l’ouvrir.`,
				opts.url,
				"Ouvrir le dossier",
			),
		};
	}
	if (opts.locale === "it") {
		const { inviter, in_folder, role } = it_names(opts);
		return {
			subject: `${inviter} ti ha invitato ${in_folder}`,
			body: link_body(
				`${escape_html(inviter)} ti ha invitato ${escape_html(in_folder)} ${role}. Crea un account per aprirla.`,
				opts.url,
				"Apri la cartella",
			),
		};
	}
	if (opts.locale === "pt") {
		const { inviter, in_folder, role } = pt_names(opts);
		return {
			subject: `${inviter} convidou você ${in_folder}`,
			body: link_body(
				`${escape_html(inviter)} convidou você ${escape_html(in_folder)} ${role}. Crie uma conta para abri-la.`,
				opts.url,
				"Abrir a pasta",
			),
		};
	}
	if (opts.locale === "ja") {
		const { inviter, folder, role } = ja_names(opts);
		return {
			subject: `${inviter}さんが${folder}にあなたを招待しました`,
			body: link_body(
				`${escape_html(inviter)}さんが${escape_html(folder)}に、${role}としてあなたを招待しました。開くには、アカウントを作成してください。`,
				opts.url,
				"フォルダを開く",
			),
		};
	}
	if (opts.locale === "zh") {
		const { inviter, folder, role } = zh_names(opts);
		return {
			subject: `${inviter} 邀请你加入${folder}`,
			body: link_body(
				`${escape_html(inviter)} 邀请你以${role}身份加入${escape_html(folder)}。创建账号即可打开它。`,
				opts.url,
				"打开文件夹",
			),
		};
	}
	const { inviter, folder, role } = en_names(opts);
	return {
		subject: `${inviter} invited you to ${folder}`,
		body: link_body(
			`${escape_html(inviter)} invited you to ${escape_html(folder)} as ${role}. Create an account to open it.`,
			opts.url,
			"Open the folder",
		),
	};
}

// A registered address joins at once, so this is a notice, not an invite:
// the link opens the folder itself
export function workspace_shared_email_copy(opts: WorkspaceMailOpts): { subject: string; body: string } {
	if (opts.locale === "ru") {
		const { inviter, folder, role } = ru_names(opts);
		const shared = folder.replace(/^папку/, "папкой");
		return {
			subject: `${inviter} делится с вами ${shared}`,
			body: link_body(
				`${escape_html(inviter)} делится с вами ${escape_html(shared)}, ваша роль — ${role}. Она уже есть в вашем Pile Commander.`,
				opts.url,
				"Открыть папку",
			),
		};
	}
	if (opts.locale === "es") {
		const { inviter, folder, role } = es_names(opts);
		return {
			subject: `${inviter} compartió contigo ${folder}`,
			body: link_body(
				`${escape_html(inviter)} compartió contigo ${escape_html(folder)} como ${role}. Ya está en tu Pile Commander.`,
				opts.url,
				"Abrir la carpeta",
			),
		};
	}
	if (opts.locale === "de") {
		const { inviter, folder, role } = de_names(opts);
		return {
			subject: `${inviter} hat ${folder} mit dir geteilt`,
			body: link_body(
				`${escape_html(inviter)} hat ${escape_html(folder)} mit dir geteilt, als ${role}. Er ist schon in deinem Pile Commander.`,
				opts.url,
				"Ordner öffnen",
			),
		};
	}
	if (opts.locale === "fr") {
		const { inviter, folder, role } = fr_names(opts);
		return {
			subject: `${inviter} partage ${folder} avec vous`,
			body: link_body(
				`${escape_html(inviter)} partage ${escape_html(folder)} avec vous ${role}. Il est déjà dans votre Pile Commander.`,
				opts.url,
				"Ouvrir le dossier",
			),
		};
	}
	if (opts.locale === "it") {
		const { inviter, folder, role } = it_names(opts);
		return {
			subject: `${inviter} ha condiviso con te ${folder}`,
			body: link_body(
				`${escape_html(inviter)} ha condiviso con te ${escape_html(folder)} ${role}. È già nel tuo Pile Commander.`,
				opts.url,
				"Apri la cartella",
			),
		};
	}
	if (opts.locale === "pt") {
		const { inviter, folder, role } = pt_names(opts);
		return {
			subject: `${inviter} compartilhou ${folder} com você`,
			body: link_body(
				`${escape_html(inviter)} compartilhou ${escape_html(folder)} com você ${role}. Ela já está no seu Pile Commander.`,
				opts.url,
				"Abrir a pasta",
			),
		};
	}
	if (opts.locale === "ja") {
		const { inviter, folder, role } = ja_names(opts);
		return {
			subject: `${inviter}さんが${folder}をあなたと共有しました`,
			body: link_body(
				`${escape_html(inviter)}さんが${escape_html(folder)}を、${role}としてあなたと共有しました。すでに、あなたの Pile Commander にあります。`,
				opts.url,
				"フォルダを開く",
			),
		};
	}
	if (opts.locale === "zh") {
		const { inviter, folder, role } = zh_names(opts);
		return {
			subject: `${inviter} 与你共享了${folder}`,
			body: link_body(
				`${escape_html(inviter)} 以${role}身份与你共享了${escape_html(folder)}。它已经在你的 Pile Commander 里了。`,
				opts.url,
				"打开文件夹",
			),
		};
	}
	const { inviter, folder, role } = en_names(opts);
	return {
		subject: `${inviter} shared ${folder} with you`,
		body: link_body(
			`${escape_html(inviter)} shared ${escape_html(folder)} with you as ${role}. It is already in your Pile Commander.`,
			opts.url,
			"Open the folder",
		),
	};
}

function format_gib(bytes: number): string {
	return `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
}

/** `2026-11-01` → "December 1": the day the month's allowance starts again (UTC). */
export function next_month_start(period: string): string {
	const first = new Date(`${period.slice(0, 7)}-01T00:00:00Z`);
	first.setUTCMonth(first.getUTCMonth() + 1);
	return first.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
}

/** Plan room as the app shows it: "20 GB", "1.5 GB". */
function format_gb(bytes: number): string {
	const value = Math.round((bytes / 1024 ** 3) * 10) / 10;
	return `${value} GB`;
}

export type EgressPausedMail = {
	/** first day of the UTC month the allowance was used up in */
	period: string;
	budget_bytes: number;
	/** the web app, for the link at the end; null leaves the link out */
	app_url: string | null;
};

// To the owner of the boards, once a month, when EGRESS_ENFORCE=all has
// started refusing their visitors: without it media would pause for
// visitors while the owner, who is never refused, sees nothing change
export function egress_paused_email_copy(mail: EgressPausedMail): { subject: string; body: string } {
	const until = next_month_start(mail.period);
	const month = new Date(`${mail.period.slice(0, 7)}-01T00:00:00Z`)
		.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
	const link = mail.app_url
		? `<p><a href="${escape_html(mail.app_url)}">Open Pile Commander</a></p>`
		: "";
	return {
		subject: `Files on your public boards are paused for visitors until ${until}`,
		body:
			`<p>In ${escape_html(month)} visitors of your public boards downloaded ` +
			`${format_gb(mail.budget_bytes)} of files, which is the monthly allowance of your plan.</p>` +
			`<p>Until ${escape_html(until)} pictures, video and other files on your public boards ` +
			`show a placeholder to visitors. The boards stay open: notes and layout are shown as before. ` +
			`You and the people you invited see everything, and nothing is deleted.</p>` +
			`<p>A larger plan has a larger allowance.</p>` +
			link,
	};
}

// Ops alert from the egress meter (egress.ts). Goes to EGRESS_ALERT_EMAIL,
// never to the board's owner
export function egress_alert_email_copy(alert: EgressAlert): { subject: string; body: string } {
	const what =
		alert.kind === "alert_day"
			? `served ${format_gib(alert.day_bytes)} to public-link visitors on ${alert.period}`
			: `reached its public-link budget for ${alert.period.slice(0, 7)}`;
	return {
		subject: `[egress] ${alert.kind === "alert_day" ? "Spike" : "Budget reached"}: owner ${alert.owner_id}`,
		body:
			`<p>Owner ${escape_html(alert.owner_id)} ${escape_html(what)}.</p>` +
			`<p>Today: ${format_gib(alert.day_bytes)}. This month: ${format_gib(alert.month_bytes)}. ` +
			`Budget: ${format_gib(alert.budget_bytes)}. Mode: ${escape_html(alert.mode)}.</p>`,
	};
}

export type HubMailBoard = {
	name: string;
	username: string | null;
	slug: string | null;
	url: string | null;
	abuse_email: string | null;
};

export function hub_hidden_email_copy(board: HubMailBoard): { subject: string; body: string } {
	const title = subject_text(board.name) || "Your board";
	const link = board.url
		? `<p>The public link still works: <a href="${escape_html(board.url)}">${escape_html(board.url)}</a></p>`
		: "";
	const appeal = board.abuse_email
		? `<p>To appeal, write to <a href="mailto:${escape_html(board.abuse_email)}">${escape_html(board.abuse_email)}</a>.</p>`
		: "";
	return {
		subject: `${title} is hidden from the Hub until review`,
		body:
			`<p>${escape_html(title)} was hidden from the Hub after several reports. ` +
			`It stays off the gallery until a moderator looks at it.</p>` +
			link +
			appeal,
	};
}

export function hub_made_private_email_copy(
	board: HubMailBoard,
	reason: string,
): { subject: string; body: string } {
	const title = subject_text(board.name) || "Your board";
	const appeal = board.abuse_email
		? `<p>Questions: <a href="mailto:${escape_html(board.abuse_email)}">${escape_html(board.abuse_email)}</a>.</p>`
		: "";
	return {
		subject: `${title} was unpublished`,
		body:
			`<p>${escape_html(title)} was taken private. The public link no longer works.</p>` +
			`<p>Reason: ${escape_html(reason)}</p>` +
			appeal,
	};
}

export type HubDigestPayload = {
	since: string;
	listings: Array<{
		workspace_id: string;
		listed_at: string;
		name: string;
		slug: string | null;
		username: string | null;
		hidden_at: string | null;
		hidden_reason: string | null;
	}>;
	hidden: Array<{
		workspace_id: string;
		hidden_at: string | null;
		name: string;
		slug: string | null;
		username: string | null;
		report_count: number;
		reasons: string[];
	}>;
};

export function moderation_digest_email_copy(
	payload: HubDigestPayload,
	app_url: string | null,
): { subject: string; body: string } {
	const listings = payload.listings
		.map((row) => {
			const addr = row.username && row.slug ? `/${row.username}/${row.slug}` : row.workspace_id;
			const href = app_url && row.username && row.slug ? `${app_url}/${row.username}/${row.slug}` : addr;
			const hidden = row.hidden_at ? " (already hidden)" : "";
			return `<li><a href="${escape_html(href)}">${escape_html(row.name)}</a>${hidden}</li>`;
		})
		.join("");
	const hidden = payload.hidden
		.map((row) => {
			const addr = row.username && row.slug ? `/${row.username}/${row.slug}` : row.workspace_id;
			const href = app_url && row.username && row.slug ? `${app_url}/${row.username}/${row.slug}` : addr;
			const reasons = row.reasons.length ? escape_html(row.reasons.join("; ")) : "—";
			return `<li><a href="${escape_html(href)}">${escape_html(row.name)}</a> — ${row.report_count} reports: ${reasons}</li>`;
		})
		.join("");
	return {
		subject: `Hub digest: ${payload.listings.length} new, ${payload.hidden.length} hidden by reports`,
		body:
			`<p>New listings since ${escape_html(payload.since)}.</p>` +
			`<p><strong>New</strong></p><ul>${listings || "<li>None</li>"}</ul>` +
			`<p><strong>Hidden by reports</strong></p><ul>${hidden || "<li>None</li>"}</ul>`,
	};
}

/**
 * To the moderator, the moment reports hide a card: the weekly digest is too
 * late to undo a hide that three accounts arranged
 */
export function hub_hidden_moderator_email_copy(row: {
	workspace_id: string;
	name: string;
	url: string | null;
	report_count: number | null;
	reasons: string[];
}): { subject: string; body: string } {
	const title = subject_text(row.name) || "A board";
	const link = row.url ? `<p><a href="${escape_html(row.url)}">${escape_html(row.url)}</a></p>` : "";
	const reasons = row.reasons.length
		? `<ul>${row.reasons.map((reason) => `<li>${escape_html(reason)}</li>`).join("")}</ul>`
		: "";
	const count = row.report_count === null ? "" : `<p>Reports: ${row.report_count}.</p>`;
	return {
		subject: `Hidden from the Hub by reports: ${title}`,
		body:
			`<p>${escape_html(title)} was hidden from the Hub by reports. Its public link still works; ` +
			`the owner has been told it waits for a moderator.</p>` +
			link +
			count +
			reasons +
			`<p>Board id: <code>${escape_html(row.workspace_id)}</code>. As an admin, ` +
			`<code>moderate_hub_listing(id, 'unhide')</code> puts the card back and ` +
			`<code>moderate_hub_listing(id, 'make_private', reason)</code> takes the board down.</p>`,
	};
}

function str_field(value: unknown): string {
	return typeof value === "string" ? value : "";
}

function parse_hook_payload(raw: string): { user: HookUser; email_data: EmailData } {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		throw new ApiError(400, "expected a JSON object body");
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new ApiError(400, "expected a JSON object body");
	}
	const body = parsed as Record<string, unknown>;
	const user_raw = body.user;
	const data_raw = body.email_data;
	if (!user_raw || typeof user_raw !== "object" || Array.isArray(user_raw)) {
		throw new ApiError(400, "expected a JSON object body");
	}
	if (!data_raw || typeof data_raw !== "object" || Array.isArray(data_raw)) {
		throw new ApiError(400, "expected a JSON object body");
	}
	const user_obj = user_raw as Record<string, unknown>;
	const data_obj = data_raw as Record<string, unknown>;
	const email = str_field(user_obj.email);
	const action = str_field(data_obj.email_action_type);
	if (!email || !action) throw new ApiError(400, "expected a JSON object body");
	return {
		user: { email, new_email: str_field(user_obj.new_email) },
		email_data: {
			token: str_field(data_obj.token),
			token_hash: str_field(data_obj.token_hash),
			redirect_to: str_field(data_obj.redirect_to),
			email_action_type: action,
			token_new: str_field(data_obj.token_new),
			token_hash_new: str_field(data_obj.token_hash_new),
		},
	};
}

export async function plunk_send(
	env: Env,
	to: string,
	subject: string,
	body: string,
	send: FetchLike,
): Promise<string | null> {
	const from = env.plunk_from_name
		? { email: env.plunk_from_email!, name: env.plunk_from_name }
		: env.plunk_from_email!;
	const res = await send(PLUNK_SEND_URL, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${env.plunk_secret_key}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ to, subject, body, from, subscribed: false }),
	});
	if (!res.ok) {
		const detail = await res.text().catch(() => "");
		console.error("plunk send:", res.status, detail);
		throw new ApiError(502, "email delivery failed");
	}
	// Plunk's id for the mail, which its bounce and complaint webhooks carry
	// (mail_events.ts); absent from an answer of another shape
	const answer = (await res.json().catch(() => null)) as { data?: { emails?: { email?: unknown }[] } } | null;
	const id = answer?.data?.emails?.[0]?.email;
	return typeof id === "string" ? id : null;
}

function message_for(
	env: Env,
	action: string,
	token_hash: string,
	token: string,
	redirect_to: string,
	extra?: string,
): { subject: string; body: string } {
	const url = token_hash
		? confirmation_url(env.supabase_url, token_hash, action, redirect_to)
		: "";
	return auth_email_copy(action, { url, token, extra });
}

// POST /auth/send-email — Supabase Auth Send Email hook. Auth mints the
// token; this handler only delivers. Enabling the hook disables Auth SMTP,
// so every email_action_type must be handled here.
export async function handle_send_email(
	env: Env,
	req: Request,
	send: FetchLike = fetch,
): Promise<Response> {
	if (!env.send_email_hook_secret || !env.plunk_secret_key || !env.plunk_from_email) {
		throw new ApiError(503, "send-email hook is not configured");
	}

	const raw = await req.text();
	verify_standard_webhook(
		raw,
		{
			id: req.headers.get("webhook-id") ?? "",
			timestamp: req.headers.get("webhook-timestamp") ?? "",
			signature: req.headers.get("webhook-signature") ?? "",
		},
		hook_secret_bytes(env.send_email_hook_secret),
	);

	const { user, email_data } = parse_hook_payload(raw);
	const action = email_data.email_action_type;

	if (action === "email_change" && email_data.token_hash_new && email_data.token_hash) {
		// Secure Email Change: token_hash_new + token → current address;
		// token_hash + token_new → new address (field names are reversed)
		const current = message_for(
			env,
			action,
			email_data.token_hash_new,
			email_data.token,
			email_data.redirect_to,
			"current",
		);
		const next = message_for(
			env,
			action,
			email_data.token_hash,
			email_data.token_new,
			email_data.redirect_to,
			"new",
		);
		await plunk_send(env, user.email, current.subject, current.body, send);
		await plunk_send(env, user.new_email || user.email, next.subject, next.body, send);
	} else {
		const to =
			action === "email_change" ? user.new_email || user.email : user.email;
		const copy = message_for(
			env,
			action,
			email_data.token_hash,
			email_data.token,
			email_data.redirect_to,
		);
		await plunk_send(env, to, copy.subject, copy.body, send);
	}

	return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
}
