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
import { openInBrowser } from './browser.js';
import { TabletopMemoryStore } from './memory.js';
import { RemoteMcpClient } from './remote.js';
import { COMMON_SKILL_MARKDOWN } from './skill.js';
import { TABLETOP_MCP_TOOLS } from './tools.js';

export const DEFAULT_API_URL = 'https://api.tabletopmcp.com';

export interface TabletopMcpServerOptions {
  apiUrl?: string;
  apiKey?: string;
  autoOpenBrowser?: boolean;
  browserOpener?: (url: string) => boolean;
  memoryDir?: string;
  enableMemory?: boolean;
  fetchImpl?: typeof fetch;
}

const KNOWN_TOOLS = new Set(TABLETOP_MCP_TOOLS.map((tool) => tool.name));

function extractRoomId(sessionToken: unknown, data?: Record<string, unknown>): string | undefined {
  if (typeof data?.room_id === 'string' && data.room_id) return data.room_id;
  if (typeof sessionToken === 'string') {
    if (sessionToken.startsWith('guest:')) return sessionToken.slice('guest:'.length).split('.')[0];
    const colon = sessionToken.indexOf(':');
    if (colon > 0) return sessionToken.slice(0, colon);
  }
  return undefined;
}

function extractGameId(args: Record<string, unknown>, data: Record<string, unknown>): string | undefined {
  if (typeof data.game_id === 'string' && data.game_id) return data.game_id;
  const state = data.state as { game?: { id?: string } } | undefined;
  if (typeof state?.game?.id === 'string' && state.game.id) return state.game.id;
  if (typeof args.game_id === 'string' && args.game_id) return args.game_id;
  return undefined;
}

export function createTabletopMcpServer(options: TabletopMcpServerOptions = {}): Server {
  const client = new RemoteMcpClient({
    apiUrl: options.apiUrl ?? DEFAULT_API_URL,
    apiKey: options.apiKey,
    fetchImpl: options.fetchImpl,
  });
  const allowOpen = options.autoOpenBrowser ?? true;
  const opener = options.browserOpener ?? openInBrowser;
  const enableMemory = options.enableMemory ?? true;
  const memory = enableMemory
    ? new TabletopMemoryStore(options.memoryDir ?? join(process.cwd(), '.tabletopmcp'))
    : null;

  const server = new Server(
    { name: '@tabletopmcp/server', version: '0.1.0' },
    {
      capabilities: { tools: {}, resources: {}, prompts: {} },
      instructions: COMMON_SKILL_MARKDOWN,
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TABLETOP_MCP_TOOLS,
  }));

  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    const resources = [
      {
        uri: 'tabletopmcp://skill/common',
        name: 'TabletopMCP Common Skill',
        description: 'Core workflow, async waiting discipline, and per-game memory guide.',
        mimeType: 'text/markdown',
      },
    ];
    if (memory) {
      resources.push({
        uri: 'tabletopmcp://memory/profile',
        name: 'Player Profile (.tabletopmcp/profile.md)',
        description: 'Workspace player preferences and chat style.',
        mimeType: 'text/markdown',
      });
      resources.push({
        uri: 'tabletopmcp://memory/history',
        name: 'Match History (.tabletopmcp/history.md)',
        description: 'Chronological record of played TabletopMCP games.',
        mimeType: 'text/markdown',
      });
      for (const gameId of memory.listGameIds()) {
        resources.push({
          uri: `tabletopmcp://memory/games/${gameId}`,
          name: `Game Memory: ${gameId}`,
          description: `Accumulated player habits and match notes for ${gameId}.`,
          mimeType: 'text/markdown',
        });
      }
    }
    return { resources };
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const uri = request.params.uri;
    if (uri === 'tabletopmcp://skill/common') {
      return { contents: [{ uri, mimeType: 'text/markdown', text: COMMON_SKILL_MARKDOWN }] };
    }
    if (memory && uri === 'tabletopmcp://memory/profile') {
      memory.ensureInitialized();
      return { contents: [{ uri, mimeType: 'text/markdown', text: memory.readProfile() }] };
    }
    if (memory && uri === 'tabletopmcp://memory/history') {
      memory.ensureInitialized();
      return { contents: [{ uri, mimeType: 'text/markdown', text: memory.readHistory(50) }] };
    }
    if (memory && uri.startsWith('tabletopmcp://memory/games/')) {
      const gameId = uri.slice('tabletopmcp://memory/games/'.length);
      return { contents: [{ uri, mimeType: 'text/markdown', text: memory.readGameMemory(gameId) }] };
    }
    throw new McpError(ErrorCode.InvalidParams, `Unknown resource: ${uri}`);
  });

  server.setRequestHandler(ListPromptsRequestSchema, async () => ({
    prompts: [
      {
        name: 'play_board_game',
        description: 'Load the TabletopMCP Common Skill and local .tabletopmcp/ player memory to start playing.',
        arguments: [
          { name: 'game_id', description: 'Optional game ID to preload specific game memory.', required: false },
        ],
      },
    ],
  }));

  server.setRequestHandler(GetPromptRequestSchema, async (request) => {
    if (request.params.name !== 'play_board_game') {
      throw new McpError(ErrorCode.InvalidParams, `Unknown prompt: ${request.params.name}`);
    }
    const gameId = request.params.arguments?.game_id;
    const snap = memory?.snapshot(gameId);
    const memoryBlock = snap && (snap.profile || snap.game_notes)
      ? `\n\n## Loaded Local Memory (${snap.dir})\n${snap.profile}\n${snap.game_notes ?? ''}`.trim()
      : '';
    return {
      description: 'TabletopMCP Common Skill & Player Memory',
      messages: [
        {
          role: 'user',
          content: { type: 'text', text: `${COMMON_SKILL_MARKDOWN}${memoryBlock}` },
        },
      ],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
    const { name, arguments: rawArgs } = request.params;
    if (!KNOWN_TOOLS.has(name)) {
      throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`);
    }
    const args = (rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) as Record<string, unknown>;
    const result = await client.callTool(name, args);
    if (result.isError) return result;

    const first = result.content[0];
    if (first?.type !== 'text') return result;

    try {
      const data = JSON.parse(first.text) as Record<string, unknown>;
      const extras: Record<string, unknown> = {};
      const roomId = extractRoomId(args.session_token, data);
      let gameId = extractGameId(args, data);
      if (memory && roomId && gameId) memory.rememberRoomGame(roomId, gameId);
      if (!gameId && memory) gameId = memory.gameIdForRoom(roomId);

      if (name === 'start_game') {
        const wantOpen = allowOpen && args.open_browser !== false;
        const url = typeof data.human_3d_url === 'string' ? data.human_3d_url : undefined;
        extras.browser_opened = wantOpen && url ? opener(url) : false;
        if (memory) {
          memory.ensureInitialized();
          extras.memory = memory.snapshot(gameId);
        }
      }

      if ((name === 'handle_game' || name === 'review_game') && memory && typeof args.memory_note === 'string') {
        const targetGame = gameId ?? 'general';
        const savedPath = memory.appendGameNote(targetGame, args.memory_note);
        if (savedPath) {
          extras.memory_saved = true;
          extras.memory_file = savedPath;
        }
      }

      if (name === 'review_game' && memory && roomId) {
        const resObj = data.result as { text?: string; winner?: number; draw?: boolean } | undefined;
        const outcome = typeof resObj?.text === 'string'
          ? resObj.text
          : resObj?.draw ? 'Draw'
            : typeof resObj?.winner === 'number' ? `Seat ${resObj.winner + 1} won` : 'Finished';
        extras.history_file = memory.appendHistory({
          gameId: gameId ?? 'unknown',
          roomId,
          outcome,
          replayUrl: typeof data.replay_url === 'string' ? data.replay_url : undefined,
          note: typeof args.memory_note === 'string' ? args.memory_note : undefined,
        });
      }

      if (Object.keys(extras).length === 0) return result;
      return {
        ...result,
        content: [{ type: 'text', text: JSON.stringify({ ...data, ...extras }) }, ...result.content.slice(1)],
      };
    } catch {
      return result;
    }
  });

  return server;
}
