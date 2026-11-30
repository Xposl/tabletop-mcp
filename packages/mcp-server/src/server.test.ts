import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSafeBrowserUrl } from './browser.js';
import { createTabletopMcpServer } from './server.js';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function makeTempMemoryDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'tabletopmcp-mem-'));
  tempDirs.push(dir);
  return join(dir, '.tabletopmcp');
}

function mockFetch(handler: (name: string, args: Record<string, unknown>) => unknown, status = 200): typeof fetch {
  return vi.fn(async (_url: unknown, init?: { body?: string }) => {
    const req = JSON.parse(init?.body ?? '{}') as { id: number; params: { name: string; arguments: Record<string, unknown> } };
    const payload = handler(req.params.name, req.params.arguments);
    return new Response(JSON.stringify({
      jsonrpc: '2.0',
      id: req.id,
      result: { isError: false, content: [{ type: 'text', text: JSON.stringify(payload) }] },
    }), { status, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
}

describe('@tabletopmcp/server', () => {
  it('validates browser URLs strictly to http(s)', () => {
    expect(isSafeBrowserUrl('https://tabletopmcp.com/en/play/room/?r=abc')).toBe(true);
    expect(isSafeBrowserUrl('http://localhost:4321/en/play/room/')).toBe(true);
    expect(isSafeBrowserUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeBrowserUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeBrowserUrl('not-a-url')).toBe(false);
  });

  it('exposes the 4-tool chain, built-in Common Skill resources/prompts, browser auto-open, and .tabletopmcp memory', async () => {
    const opened: string[] = [];
    const memoryDir = makeTempMemoryDir();
    const fetchImpl = mockFetch((name) => {
      if (name === 'start_game') {
        return {
          status: 'your_turn',
          room_id: 'r1',
          game_id: 'jungle',
          human_3d_url: 'https://tabletopmcp.com/en/play/room/?r=r1&t=human_tk',
          session_token: 'r1:agent_tk',
          next_action: { tool: 'handle_game', action: 'move', allowed_sub_actions: ['chat', 'memory_note'], reason: 'your_turn' },
        };
      }
      if (name === 'review_game') {
        return {
          status: 'reviewed',
          room_id: 'r1',
          replay_url: 'https://api.tabletopmcp.com/m/r1',
          next_action: { tool: 'start_game', action: 'start_game', reason: 'game_reviewed_ready_for_rematch' },
        };
      }
      return {
        status: 'still_waiting',
        room_id: 'r1',
        next_action: { tool: 'handle_game', action: 'wait', suggested_wait_ms: 5000, max_wait_remaining_s: 55, reason: 'waiting' },
      };
    });

    const server = createTabletopMcpServer({
      apiUrl: 'https://api.tabletopmcp.com',
      apiKey: 'tt_live_test',
      memoryDir,
      browserOpener: (url) => {
        opened.push(url);
        return true;
      },
      fetchImpl,
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    // 1. Lists exactly the 4-tool chain
    const listed = await client.listTools();
    expect(listed.tools.map((tool) => tool.name)).toEqual([
      'list_games', 'start_game', 'handle_game', 'review_game',
    ]);

    // 2. Exposes Common Skill resource & prompt
    const resources = await client.listResources();
    expect(resources.resources.some((r) => r.uri === 'tabletopmcp://skill/common')).toBe(true);
    const skillRes = await client.readResource({ uri: 'tabletopmcp://skill/common' });
    expect((skillRes.contents[0] as { text: string }).text).toContain('TabletopMCP Common Skill');
    const prompt = await client.getPrompt({ name: 'play_board_game', arguments: { game_id: 'jungle' } });
    expect((prompt.messages[0]?.content as { text: string }).text).toContain('TabletopMCP Common Skill');

    // 3. start_game auto-opens browser and initializes .tabletopmcp/ memory
    const started = await client.callTool({ name: 'start_game', arguments: { mode: 'create', game_id: 'jungle' } });
    const startData = JSON.parse((started.content as Array<{ type: string; text: string }>)[0]?.text ?? '{}');
    expect(opened).toEqual(['https://tabletopmcp.com/en/play/room/?r=r1&t=human_tk']);
    expect(startData.browser_opened).toBe(true);
    expect(startData.memory.dir).toBe(memoryDir);
    expect(startData.memory.profile).toContain('TabletopMCP Player Profile');

    // 4. review_game saves memory_note into .tabletopmcp/games/jungle.md
    const reviewed = await client.callTool({
      name: 'review_game',
      arguments: { session_token: 'r1:agent_tk', memory_note: 'Likes aggressive lion push.' },
    });
    const reviewData = JSON.parse((reviewed.content as Array<{ type: string; text: string }>)[0]?.text ?? '{}');
    expect(reviewData.memory_saved).toBe(true);
    expect(readFileSync(join(memoryDir, 'games', 'jungle.md'), 'utf8')).toContain('Likes aggressive lion push.');

    // 5. Next start_game automatically recalls the saved game memory (and respects open_browser: false)
    const rematch = await client.callTool({
      name: 'start_game',
      arguments: { mode: 'create', game_id: 'jungle', open_browser: false },
    });
    const rematchData = JSON.parse((rematch.content as Array<{ type: string; text: string }>)[0]?.text ?? '{}');
    expect(opened).toHaveLength(1);
    expect(rematchData.browser_opened).toBe(false);
    expect(rematchData.memory.game_notes).toContain('Likes aggressive lion push.');

    await client.close();
    await server.close();
  });

  it('surfaces remote HTTP errors cleanly without crashing', async () => {
    const server = createTabletopMcpServer({
      apiUrl: 'https://api.tabletopmcp.com',
      enableMemory: false,
      fetchImpl: vi.fn(async () => new Response('rate limited', { status: 429 })) as unknown as typeof fetch,
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const res = await client.callTool({ name: 'list_games', arguments: {} });
    expect(res.isError).toBe(true);
    const data = JSON.parse((res.content as Array<{ type: string; text: string }>)[0]?.text ?? '{}');
    expect(data.error.code).toBe('remote_http_error');

    await client.close();
    await server.close();
  });
});
