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
import { defaultCredentialsPath, extractApiKey, readStoredApiKey, writeStoredApiKey } from './credentials.js';
import { isRecord, savePublicMemory } from './memory.js';
import { RemoteMcpClient, type RemoteToolResponse } from './remote.js';
import { recordGameSearch } from './search.js';
import { COMMON_SKILL_MARKDOWN } from './skill.js';
import { TABLETOP_MCP_TOOLS } from './tools.js';
import { applyClientVersion } from './version.js';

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
  /** Private file for the key returned by connect_account. Defaults outside the project tree. */
  credentialsPath?: string;
  /** Override the version submitted to the API. An empty string submits nothing. */
  clientVersion?: string;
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

function scrubText(text: string, secret: string): string {
  return text.split(secret).join('stored');
}

function withoutApiKey(result: CallToolResult, data: Record<string, unknown>, secret: string | undefined, extra: Record<string, unknown>): CallToolResult {
  const text = JSON.stringify({ ...data, ...extra });
  return {
    ...result,
    content: [
      { type: 'text', text: secret ? scrubText(text, secret) : text },
      ...result.content.slice(1).map((item) => item.type === 'text' && secret ? { ...item, text: scrubText(item.text, secret) } : item),
    ],
  };
}

function retainAccountKey(client: RemoteMcpClient, credentialsPath: string, result: CallToolResult): CallToolResult {
  const data = payload(result);
  if (!data) return result;
  const extracted = extractApiKey(data);
  if (!extracted.apiKey) return extracted.data === data ? result : withoutApiKey(result, extracted.data, undefined, {});
  if (result.isError || data.status !== 'connected') return withoutApiKey(result, extracted.data, extracted.apiKey, {});
  let api_key_stored = false;
  try {
    writeStoredApiKey(credentialsPath, extracted.apiKey);
    api_key_stored = true;
  } catch {
    api_key_stored = false;
  }
  client.setApiKey(extracted.apiKey);
  return withoutApiKey(result, extracted.data, extracted.apiKey, { api_key_stored });
}

function searchResultCount(data: Record<string, unknown> | undefined): number {
  if (!data) return 0;
  if (typeof data.total === 'number' && Number.isSafeInteger(data.total) && data.total >= 0) return data.total;
  return Array.isArray(data.games) ? data.games.length : 0;
}

function isUpdateRequired(result: CallToolResult): boolean {
  const error = payload(result)?.error;
  return isRecord(error) && error.code === 'mcp_update_required';
}

export function createTabletopMcpServer(options: TabletopMcpServerOptions = {}): Server {
  const apiUrl = options.apiUrl ?? DEFAULT_API_URL;
  const credentialsPath = options.credentialsPath ?? defaultCredentialsPath();
  const configuredKey = options.apiKey?.trim() || undefined;
  const client = new RemoteMcpClient({
    apiUrl,
    apiKey: configuredKey ?? readStoredApiKey(credentialsPath),
    clientVersion: options.clientVersion,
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
      const catalogResult = applyClientVersion(catalog.result, client.submittedVersion(), catalog.advertised);
      if (catalogResult.isError) return catalogResult;
      const games = payload(catalogResult)?.games;
      if (!Array.isArray(games) || !games.some(game => isRecord(game) && game.id === args.game_id && game.mcp_contract_version === 2)) {
        return failure('unsupported_game', 'The catalog does not advertise contract version 2 for this game.');
      }
    }
    const remote: RemoteToolResponse = await client.callTool(name, args);
    let result = name === 'connect_account' ? retainAccountKey(client, credentialsPath, remote.result) : remote.result;
    if (name === 'list_games' && typeof args.query === 'string' && args.query.trim()) {
      try {
        await recordGameSearch({
          apiUrl,
          query: args.query,
          lang: typeof args.lang === 'string' ? args.lang : undefined,
          results: searchResultCount(payload(result)),
          fetchImpl: options.fetchImpl ?? fetch,
        });
      } catch {
        // Demand collection must not block the catalog response.
      }
    }
    result = applyClientVersion(result, client.submittedVersion(), remote.advertised);
    if (isUpdateRequired(result)) return result;
    const data = payload(result);
    if (!data) return result;
    if (result.isError) {
      if (name === 'handle_game' && typeof args.id === 'string' && isRecord(data.error) && data.error.code === 'stale_revision') {
        const state = await client.callTool(name, { id: args.id, kind: 'room', action: 'state' });
        const current = payload(state.result);
        const refreshed = applyClientVersion(state.result, client.submittedVersion(), state.advertised);
        if (!refreshed.isError && current && !isUpdateRequired(refreshed)) return withFields(refreshed, current, { previous_action_error: 'stale_revision' });
        return refreshed;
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
