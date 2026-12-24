/**
 * What a person copies to connect their own agent (Claude Code, Claude
 * Desktop, Codex, Grok Build, Antigravity) to this app over MCP: a terminal command, a config block,
 * or a prompt that asks the agent to do it. Plain text, built from the one
 * command that starts the MCP pipe (the app's binary with `mcp`, or the dev
 * script under bun).
 */

export type McpAgent = 'claude_code' | 'claude_desktop' | 'codex' | 'cursor' | 'antigravity'

export const MCP_AGENTS: McpAgent[] = ['claude_code', 'claude_desktop', 'codex', 'cursor', 'antigravity']

/** Agents connected by a terminal command; the others by a settings file */
export function connects_by_command(agent: McpAgent): agent is 'claude_code' | 'codex' {
	return agent === 'claude_code' || agent === 'codex'
}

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

/** Codex: its app, CLI and IDE extension share one settings file */
export function codex_command(command: McpCommand): string {
	return ['codex mcp add pile-commander --', command.command, ...command.args].map((word, i) => (i === 0 ? word : shell_word(word))).join(' ')
}

/** The same server as Codex's TOML (JSON strings are valid TOML basic strings) */
export function codex_config_toml(command: McpCommand): string {
	return `[mcp_servers.pile-commander]\ncommand = ${JSON.stringify(command.command)}\nargs = [${command.args.map(arg => JSON.stringify(arg)).join(', ')}]`
}

/** The command the person runs for an agent connected by a command */
export function agent_command(agent: 'claude_code' | 'codex', command: McpCommand): string {
	return agent === 'codex' ? codex_command(command) : claude_code_command(command)
}

/** The settings block an agent's file takes */
export function agent_config(agent: Exclude<McpAgent, 'claude_code'>, command: McpCommand): string {
	return agent === 'codex' ? codex_config_toml(command) : mcp_config_json(command)
}

/** Where the agent keeps its MCP servers, as the person would look for it */
export function mcp_config_path(agent: Exclude<McpAgent, 'claude_code'>, platform: McpPlatform): string {
	if (agent === 'codex') return platform === 'windows' ? '%USERPROFILE%\\.codex\\config.toml' : '~/.codex/config.toml'
	// Cursor was renamed Grok Build (2026-11-30) and still reads its old folder
	if (agent === 'cursor') return platform === 'windows' ? '%USERPROFILE%\\.cursor\\mcp.json' : '~/.cursor/mcp.json'
	// One file for the Antigravity app, IDE and CLI
	if (agent === 'antigravity') return platform === 'windows' ? '%USERPROFILE%\\.gemini\\config\\mcp_config.json' : '~/.gemini/config/mcp_config.json'
	if (platform === 'windows') return '%APPDATA%\\Claude\\claude_desktop_config.json'
	if (platform === 'mac') return '~/Library/Application Support/Claude/claude_desktop_config.json'
	return '~/.config/Claude/claude_desktop_config.json'
}
