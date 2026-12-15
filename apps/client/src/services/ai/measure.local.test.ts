// Measures what the AI actions really cost, how long they take and whether
// they answer in the content's language, on real folders, through a local
// backend in AI_MEASURE mode. Opt-in: skipped unless MEASURE=1. How to run it,
// and what the numbers were, is in .claude/skills/ai-model-check/SKILL.md
//
//   MEASURE=1 MEASURE_URL=http://localhost:3001 node_modules/.bin/vitest run src/services/ai/measure.local.test.ts
//
// It builds the requests with the app's own builders (summary, sort, ideas,
// a name per note and image), reads the folders from disk the way the app
// does (images reduced to 512 px with `sips`, macOS), sends them to
// MEASURE_URL/ai/v1/chat/completions and writes every answer with its tokens
// and time to MEASURE_OUT (JSON). The proxy prints the same usage per request.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test, vi } from 'vitest'

vi.mock('./imageInput', () => ({
	AI_IMAGE_MAX_SIDE: 512,
	fit_within: () => ({ width: 512, height: 512 }),
	image_to_data_url: async (_workspace: unknown, id: string) => to_data_url(id),
}))

const REPO = join(__dirname, '../../../../..')
const URL_BASE = process.env.MEASURE_URL ?? 'http://localhost:3000'
const OUT = process.env.MEASURE_OUT ?? join(tmpdir(), 'ai-measure.json')
/** MEASURE_FOLDERS: absolute folders, comma separated; default: the demo use cases */
const FOLDERS = process.env.MEASURE_FOLDERS
	? process.env.MEASURE_FOLDERS.split(',').map(path => path.trim()).filter(Boolean)
	: ['Moodboard', 'Recipes', 'Kanban', 'Trip planner', 'Brainstorm', 'Portfolio', 'Renovation']
		.map(name => join(REPO, 'piles/Use cases', name))

const scratch = mkdtempSync(join(tmpdir(), 'ai-measure-'))

/** What the app sends for an image: at most 512 px on the long side, JPEG */
function to_data_url(path: string): string | null {
	try {
		const out = join(scratch, `${Math.random().toString(36).slice(2)}.jpg`)
		execFileSync('sips', ['-Z', '512', '-s', 'format', 'jpeg', '-s', 'formatOptions', '85', path, '--out', out], { stdio: 'ignore' })
		return `data:image/jpeg;base64,${readFileSync(out).toString('base64')}`
	} catch {
		return null
	}
}

type Row = { folder: string; action: string; images: number; tokens_in: number; tokens_out: number; ms: number; text: string; error?: string }

async function ask(messages: unknown, extra: Record<string, unknown> = {}) {
	const started = Date.now()
	const response = await fetch(`${URL_BASE}/ai/v1/chat/completions`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ model: 'pile-commander', messages, ...extra }),
	})
	const json = await response.json() as {
		usage?: { prompt_tokens: number; completion_tokens: number }
		choices?: { message?: { content?: string } }[]
	}
	if (!response.ok || !json.usage) throw new Error(`${response.status} ${JSON.stringify(json).slice(0, 300)}`)
	return { tokens_in: json.usage.prompt_tokens, tokens_out: json.usage.completion_tokens, ms: Date.now() - started, text: json.choices?.[0]?.message?.content ?? '' }
}

describe.runIf(process.env.MEASURE === '1')('measure the AI actions', () => {
	test('on real folders', async () => {
		const { collect_summary_sources, build_summary_messages } = await import('./summarize')
		const { build_sort_messages } = await import('./sort')
		const { build_idea_messages } = await import('./ideas')
		const { build_name_messages, is_note_name, name_answer } = await import('./naming')
		const { get_media_kind } = await import('@/services/board/media')
		const rows: Row[] = []
		for (const folder of FOLDERS) {
			const label = folder.split('/').pop()!
			const entries = readdirSync(folder).filter(name => !name.startsWith('.')).sort().map(name => ({
				id: join(folder, name),
				name,
				type: statSync(join(folder, name)).isDirectory() ? 'folder' as const : 'file' as const,
			}))
			const workspace = { read_note_content: async (id: string) => readFileSync(id, 'utf8'), get_media_src: () => null }
			const sources = await collect_summary_sources(workspace as never, entries, { images_refused: false })
			const run = async (action: string, messages: unknown, extra: Record<string, unknown> = {}, images = sources.images.length) => {
				try {
					rows.push({ folder: label, action, images, ...(await ask(messages, extra)) })
				} catch (error) {
					rows.push({ folder: label, action, images, tokens_in: 0, tokens_out: 0, ms: 0, text: '', error: (error as Error).message })
				}
			}
			// the same options the app passes (SortDialog, ideasFlow, SummaryDialog, suggestName)
			await run('summary', build_summary_messages(sources, label))
			await run('sort', build_sort_messages(sources, label), { temperature: 0.3 })
			await run('ideas', build_idea_messages(sources, label, ''))
			for (const note of entries.filter(e => e.type === 'file' && is_note_name(e.name)).slice(0, 2)) {
				const text = readFileSync(note.id, 'utf8')
				if (text.trim()) await run('name: note', build_name_messages({ kind: 'note', name: note.name, text }), { temperature: 0.3 }, 0)
			}
			for (const pic of entries.filter(e => e.type === 'file' && get_media_kind(e.name) === 'image').slice(0, 2)) {
				const url = to_data_url(pic.id)
				if (url) await run('name: image', build_name_messages({ kind: 'image', name: pic.name, image_url: url }), { temperature: 0.3 }, 1)
			}
		}
		// the name the app would keep, next to the raw answer
		for (const row of rows) if (row.action.startsWith('name')) row.text = name_answer(row.text).trim()
		writeFileSync(OUT, JSON.stringify(rows, null, 2))
	}, 900_000)
})
