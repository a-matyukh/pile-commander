import { expect, test } from 'vitest'
import { agent_command, agent_config, claude_code_command, codex_command, codex_config_toml, connects_by_command, mcp_config_json, mcp_config_path, mcp_platform } from './connect'

const app = { command: '/Applications/Pile Commander.app/Contents/MacOS/pile-commander', args: ['mcp'] }

test('the Claude Code command adds the server for every project and quotes a path with spaces', () => {
	expect(claude_code_command(app)).toBe('claude mcp add --scope user pile-commander -- "/Applications/Pile Commander.app/Contents/MacOS/pile-commander" mcp')
	expect(claude_code_command({ command: 'bun', args: ['/x/apps/mcp/src/stdio.ts'] })).toBe('claude mcp add --scope user pile-commander -- bun /x/apps/mcp/src/stdio.ts')
})

test('a shell character inside a quoted word is escaped', () => {
	expect(claude_code_command({ command: '/a b/$x"y', args: [] })).toBe('claude mcp add --scope user pile-commander -- "/a b/\\$x\\"y"')
})

test('the config block names the server and its command', () => {
	expect(JSON.parse(mcp_config_json(app))).toEqual({ mcpServers: { 'pile-commander': app } })
})

test('config paths follow the platform', () => {
	expect(mcp_platform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('mac')
	expect(mcp_platform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
	expect(mcp_platform('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux')
	expect(mcp_config_path('claude_desktop', 'mac')).toBe('~/Library/Application Support/Claude/claude_desktop_config.json')
	expect(mcp_config_path('claude_desktop', 'windows')).toBe('%APPDATA%\\Claude\\claude_desktop_config.json')
	expect(mcp_config_path('cursor', 'mac')).toBe('~/.cursor/mcp.json')
	expect(mcp_config_path('antigravity', 'mac')).toBe('~/.gemini/config/mcp_config.json')
	expect(mcp_config_path('antigravity', 'windows')).toBe('%USERPROFILE%\\.gemini\\config\\mcp_config.json')
	expect(mcp_config_path('codex', 'mac')).toBe('~/.codex/config.toml')
	expect(mcp_config_path('codex', 'windows')).toBe('%USERPROFILE%\\.codex\\config.toml')
})

test('Codex is connected by its own command, for its app, CLI and IDE extension at once', () => {
	expect(codex_command(app)).toBe('codex mcp add pile-commander -- "/Applications/Pile Commander.app/Contents/MacOS/pile-commander" mcp')
	expect(connects_by_command('codex')).toBe(true)
	expect(connects_by_command('cursor')).toBe(false)
	expect(agent_command('codex', app)).toBe(codex_command(app))
	expect(agent_command('claude_code', app)).toBe(claude_code_command(app))
})

test('the Codex settings are TOML, with a Windows path escaped', () => {
	expect(codex_config_toml(app)).toBe('[mcp_servers.pile-commander]\ncommand = "/Applications/Pile Commander.app/Contents/MacOS/pile-commander"\nargs = ["mcp"]')
	expect(codex_config_toml({ command: 'C:\\Program Files\\Pile Commander\\pile-commander.exe', args: ['mcp'] }))
		.toBe('[mcp_servers.pile-commander]\ncommand = "C:\\\\Program Files\\\\Pile Commander\\\\pile-commander.exe"\nargs = ["mcp"]')
	expect(agent_config('codex', app)).toBe(codex_config_toml(app))
	expect(agent_config('cursor', app)).toBe(mcp_config_json(app))
	expect(agent_config('antigravity', app)).toBe(mcp_config_json(app))
})
