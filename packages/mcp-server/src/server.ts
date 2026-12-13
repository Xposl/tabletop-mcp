import { join } from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema,
  type CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { version } from '../package.json';
import { isSafeBrowserUrl } from './browser.js';
import { isRecord, savePublicMemory } from './memory.js';
import { RemoteMcpClient } from './remote.js';
import { COMMON_SKILL_MARKDOWN } from './skill.js';
import { TABLETOP_MCP_TOOLS } from './tools.js';

export { watchManagedGame } from './watch-game.js';
export type { ManagedGameCall, ManagedGameProgress } from './watch-game.js';

export const DEFAULT_API_URL = 'https://api.tabletopmcp.com';

export interface TabletopMcpServerOptions {
  apiUrl?: string;
  apiKey?: string;
  autoOpenBrowser?: boolean;
  browserOpener?: (url: string) => boolean;
  /** Set by a host that provisions separate authenticated connections and private worker outputs. */
  isolatedWorkers?: boolean;
  memoryDir?: string;
  enableMemory?: boolean;
  fetchImpl?: typeof fetch;
}

const KNOWN_TOOLS = new Set(TABLETOP_MCP_TOOLS.map((tool) => tool.name));

function payload(result: CallToolResult): Record<string, unknown> | undefined {
  const first = result.content[0];
  if (first?.type !== 'text') return undefined;
  try {
    const parsed: unknown = JSON.parse(first.text);
    return isRecord(parsed) ? parsed : undefined;
  } catch { return undefined; }
}

function withFields(result: CallToolResult, data: Record<string, unknown>, fields: Record<string, unknown>): CallToolResult {
  return { ...result, content: [{ type: 'text', text: JSON.stringify({ ...data, ...fields }) }, ...result.content.slice(1)] };
}

function failure(code: string, message: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text: JSON.stringify({ status: 'error', error: { code, message }, next_action: { action: 'stop' } }) }] };
}

export function createTabletopMcpServer(options: TabletopMcpServerOptions = {}): Server {
  const client = new RemoteMcpClient({
    apiUrl: options.apiUrl ?? DEFAULT_API_URL,
    apiKey: options.apiKey,
    fetchImpl: options.fetchImpl,
  });
  const server = new Server(
    { name: '@tabletopmcp/server', version },
    {
      capabilities: { tools: {}, resources: {}, prompts: {} },
      instructions: COMMON_SKILL_MARKDOWN,
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const available = await client.optionalTools();
    return { tools: TABLETOP_MCP_TOOLS.filter(({ name }) =>
      (name !== 'my_games' && name !== 'guide_game') || available.has(name)) };
  });

  const skillUri = 'tabletopmcp://skill/common';
  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: [{ uri: skillUri, name: 'TabletopMCP Common Skill', mimeType: 'text/markdown' }],
  }));
  server.setRequestHandler(ReadResourceRequestSchema, async ({ params }) => {
    if (params.uri !== skillUri) throw new McpError(ErrorCode.InvalidParams, 'Unknown resource');
    return { contents: [{ uri: skillUri, mimeType: 'text/markdown', text: COMMON_SKILL_MARKDOWN }] };
  });
  server.setRequestHandler(ListPromptsRequestSchema, async () => ({ prompts: [{ name: 'play_board_game',
    description: 'Load the TabletopMCP Common Skill.', arguments: [{ name: 'game_id', required: false }] }] }));
  server.setRequestHandler(GetPromptRequestSchema, async ({ params }) => {
    if (params.name !== 'play_board_game') throw new McpError(ErrorCode.InvalidParams, 'Unknown prompt');
    return { messages: [{ role: 'user', content: { type: 'text', text: COMMON_SKILL_MARKDOWN } }] };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
    const { name, arguments: rawArgs } = request.params;
    if (!KNOWN_TOOLS.has(name)) {
      throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`);
    }
    const args = { ...rawArgs };
    if ('memory_note' in args) {
      return failure('invalid_arguments', 'memory_note is unsupported. Request save_public_memory on a managed review.');
    }
    if (name === 'start_game' && 'agents' in args) {
      if (!Array.isArray(args.agents) || !args.agents.length || typeof args.game_id !== 'string') {
        return failure('invalid_lineup', 'Provide a game ID and the agreed AI seats.');
      }
      const principals = args.agents.map(agent => isRecord(agent) ? agent.principal_id : undefined);
      if ((principals.length > 1 || principals.some(id => id !== undefined)) && !options.isolatedWorkers) {
        return failure('isolation_unavailable', 'This host has not configured isolated worker credentials and outputs.');
      }
      if (principals.length > 1 && (principals.some(id => typeof id !== 'string' || !id) || new Set(principals).size !== principals.length)) {
        return failure('isolation_unavailable', 'Each worker needs its own authenticated principal.');
      }
      const catalog = await client.callTool('list_games', { query: args.game_id });
      if (catalog.isError) return catalog;
      const games = payload(catalog)?.games;
      if (!Array.isArray(games) || !games.some(game => isRecord(game) && game.id === args.game_id && game.mcp_contract_version === 2)) {
        return failure('unsupported_game', 'The catalog does not advertise contract version 2 for this game.');
      }
    }
    const result = await client.callTool(name, args);
    const data = payload(result);
    if (!data) return result;
    if (result.isError) {
      if (name === 'handle_game' && typeof args.id === 'string' && isRecord(data.error) && data.error.code === 'stale_revision') {
        const state = await client.callTool(name, { id: args.id, kind: 'room', action: 'state' });
        const current = payload(state);
        if (!state.isError && current) return withFields(state, current, { previous_action_error: 'stale_revision' });
        return state;
      }
      return result;
    }
    if (name === 'start_game' && args.open_browser === true) {
      const url = 'agents' in args ? data.human_url : data.human_3d_url;
      const opened = options.autoOpenBrowser !== false && typeof url === 'string' && isSafeBrowserUrl(url)
        && (options.browserOpener?.(url) ?? false);
      return withFields(result, data, { browser_opened: opened });
    }
    if (name === 'review_game' && typeof args.id === 'string' && args.save_public_memory === true) {
      const saved = options.enableMemory !== false && savePublicMemory(options.memoryDir ?? join(process.cwd(), '.tabletopmcp'), data);
      return withFields(result, data, { memory_saved: saved });
    }
    return result;
  });
  return server;
}
