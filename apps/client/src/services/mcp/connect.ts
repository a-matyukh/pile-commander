/**
 * What a person copies to connect their own agent (Claude Code, Claude
 * Desktop, Cursor) to this app over MCP: a terminal command, a config block,
 * or a prompt that asks the agent to do it. Plain text, built from the one
 * command that starts the MCP pipe (the app's binary with `mcp`, or the dev
 * script under bun).
 */

export type McpAgent = 'claude_code' | 'claude_desktop' | 'cursor'

export const MCP_AGENTS: McpAgent[] = ['claude_code', 'claude_desktop', 'cursor']

export type McpCommand = { command: string; args: string[] }

export type McpPlatform = 'mac' | 'windows' | 'linux'

export function mcp_platform(user_agent: string): McpPlatform {
	if (/Windows/i.test(user_agent)) return 'windows'
	if (/Mac OS X|Macintosh/i.test(user_agent)) return 'mac'
	return 'linux'
}

export function mcp_config_json(command: McpCommand): string {
	return JSON.stringify({ mcpServers: { 'pile-commander': command } }, null, 2)
}

/** A word for the shell: quoted when it has a space or a shell character */
function shell_word(word: string): string {
	return /^[\w@%+=:,./-]+$/.test(word) ? word : `"${word.replace(/(["\\$`])/g, '\\$1')}"`
}

/** Claude Code, for every project of this person (user scope) */
export function claude_code_command(command: McpCommand): string {
	return ['claude mcp add --scope user pile-commander --', command.command, ...command.args].map((word, i) => (i === 0 ? word : shell_word(word))).join(' ')
}

/** Where the agent keeps its MCP servers, as the person would look for it */
export function mcp_config_path(agent: Exclude<McpAgent, 'claude_code'>, platform: McpPlatform): string {
	if (agent === 'cursor') return platform === 'windows' ? '%USERPROFILE%\\.cursor\\mcp.json' : '~/.cursor/mcp.json'
	if (platform === 'windows') return '%APPDATA%\\Claude\\claude_desktop_config.json'
	if (platform === 'mac') return '~/Library/Application Support/Claude/claude_desktop_config.json'
	return '~/.config/Claude/claude_desktop_config.json'
}
