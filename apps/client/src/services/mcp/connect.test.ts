import { expect, test } from 'vitest'
import { claude_code_command, mcp_config_json, mcp_config_path, mcp_platform } from './connect'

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
})
