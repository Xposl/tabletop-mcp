import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, expect, it, vi } from 'vitest';
import { version as serverVersion } from '../package.json';
import { writeStoredApiKey } from './credentials.js';
import { createTabletopMcpServer, type TabletopMcpServerOptions } from './server.js';

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => { for (const clean of cleanups.splice(0)) await clean(); });
const id = 'cbfed226-f2a4-4db5-a690-ae36be7deda0';
const top = 'fd635aea-49c4-409b-b03a-6b12e9ae7944';
const lineup = { game_id: 'new-game', player_count: 2, agents: [{ name: 'Codex', seat: 1, platform: 'codex' }] };
const catalog = { games: [{ id: 'new-game', mcp_contract_version: 2 }] };
const urls = { human_url: 'https://example.test/room?seat=0', room_url: 'https://example.test/room', top_id: top };
const failure = (code: string) => ({ error: { code } });
async function setup(handler: (name: string, args: Record<string, unknown>, key: string | null) => object,
  options: TabletopMcpServerOptions & { seedApiKey?: string } = {}) {
  const { seedApiKey, ...serverOptions } = options;
  const dir = mkdtempSync(join(tmpdir(), 'tabletop-test-'));
  const memoryDir = join(dir, '.tabletopmcp');
  const credentialsPath = join(dir, 'credentials.json');
  if (seedApiKey) writeStoredApiKey(credentialsPath, seedApiKey);
  const wire = vi.fn(handler);
  const searches: Array<{ query: string; lang: string; results: number; authorization: string | null }> = [];
  const submitted: string[] = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    submitted.push(new Headers(init?.headers).get('X-TabletopMCP-Version') ?? '');
    const target = String(url);
    if (target === 'https://example.test/api/games/search-queries') {
      const body = JSON.parse(String(init?.body)) as { query: string; lang: string; results: number };
      searches.push({ ...body, authorization: new Headers(init?.headers).get('Authorization') });
      return new Response(null, { status: 204 });
    }
    expect(target).toBe('https://example.test/mcp');
    const { method, params } = JSON.parse(String(init?.body));
    if (method === 'tools/list') {
      return Response.json({ result: { tools: [{ name: 'guide_game' }, { name: 'my_games' }] } });
    }
    const data = wire(params.name, params.arguments, new Headers(init?.headers).get('Authorization'));
    return Response.json({ result: { isError: 'error' in data, content: [{ type: 'text', text: JSON.stringify(data) }] } });
  };
  const server = createTabletopMcpServer({ apiUrl: 'https://example.test', memoryDir, fetchImpl, ...serverOptions, credentialsPath });
  const [local, remote] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([server.connect(remote), client.connect(local)]);
  cleanups.push(async () => { await client.close(); await server.close(); rmSync(dir, { recursive: true, force: true }); });
  async function call(name: string, args: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args });
    return JSON.parse((result.content as Array<{ text: string }>)[0].text);
  }
  return { client, call, wire, memoryDir, credentialsPath, searches, submitted };
}

it('advertises game and editor tools and the installed skill without creating workspace files', async () => {
  const { client, memoryDir } = await setup(() => ({}));
  expect((await client.listTools()).tools.map(t => t.name)).toEqual([
    'connect_account', 'list_games', 'start_game', 'handle_game', 'review_game',
    'my_games', 'guide_game', 'read_editor', 'write_editor', 'publish_editor',
  ]);
  const { contents } = await client.readResource({ uri: 'tabletopmcp://skill/common' });
  const skill = readFileSync(new URL('../../../skills/tabletopmcp/SKILL.md', import.meta.url), 'utf8');
  expect('text' in contents[0] && contents[0].text).toBe(skill.slice(skill.indexOf('# TabletopMCP Common Skill')));
  await client.getPrompt({ name: 'play_board_game' });
  expect(existsSync(memoryDir)).toBe(false);
});

it('only advertises optional tools available on the connected deployment', async () => {
  const { client } = await setup(() => ({}), {
    fetchImpl: async () => Response.json({ result: { tools: [{ name: 'guide_game' }] } }),
  });
  const names = (await client.listTools()).tools.map(t => t.name);
  expect(names).toContain('connect_account');
  expect(names).toContain('guide_game');
  expect(names).not.toContain('my_games');
});

it('keeps core tools available if discovery fails', async () => {
  const { client } = await setup(() => ({}), { fetchImpl: async () => { throw new Error('offline'); } });
  const names = (await client.listTools()).tools.map(t => t.name);
  expect(names).toContain('connect_account');
  expect(names).toContain('list_games');
  expect(names).not.toContain('guide_game');
  expect(names).not.toContain('my_games');
});

it('discovers by version, forwards lineup and opens only a requested human page through the host', async () => {
  const browserOpener = vi.fn(() => true);
  const { call, wire } = await setup(name => name === 'list_games' ? catalog : urls, { browserOpener });
  await call('start_game', lineup);
  expect(browserOpener).not.toHaveBeenCalled();
  expect(wire).toHaveBeenCalledWith('start_game', lineup, null);
  await call('start_game', { ...lineup, open_browser: true });
  expect(browserOpener.mock.calls).toEqual([[urls.human_url]]);
  expect((await call('start_game', { ...lineup, game_id: 'unadvertised' })).error.code).toBe('unsupported_game');
  expect(wire.mock.calls.filter(([name]) => name === 'start_game')).toHaveLength(2);
});

it.each([['move'], ['draw', 'play']])('relays wait cursor and every returned option starting with %s', async (...actions: string[]) => {
  let turn = 0;
  const choice = (action: string) => ({ kind: 'game', action, params: { arbitrary: [turn, action] } });
  const { call, memoryDir } = await setup((_name, args) => {
    if (args.action === 'state') return { next_action: { kind: 'room', action: 'wait' }, cursor: 'seat-cursor' };
    if (args.action === 'wait') expect(args.cursor).toBe('seat-cursor');
    else {
      expect(args).toEqual({ id, ...choice(actions[turn]), expected_revision: turn + 10 });
      turn++;
    }
    return turn === actions.length ? { status: 'ended' } : { status: 'your_turn', revision: turn + 10,
      next_action: { kind: 'game', action: 'choose', options: [choice(actions[turn])] } };
  });
  const state = await call('handle_game', { id, action: 'state' });
  let next = await call('handle_game', { id, ...state.next_action, cursor: state.cursor });
  for (const action of actions) {
    expect(next.next_action.options[0].action).toBe(action);
    next = await call('handle_game', { id, ...next.next_action.options[0], expected_revision: next.revision });
  }
  expect(next.status).toBe('ended');
  expect(existsSync(memoryDir)).toBe(false);
});

it('refreshes stale state with the same seat and never retries the old move', async () => {
  const { call, wire } = await setup((_name, args) => args.action === 'state' ? { revision: 8 } : failure('stale_revision'));
  expect(await call('handle_game', { id, kind: 'game', action: 'move', params: {}, expected_revision: 4 }))
    .toMatchObject({ revision: 8, previous_action_error: 'stale_revision' });
  expect(wire.mock.calls).toHaveLength(2);
  expect(wire.mock.calls[1][1]).toEqual({ id, kind: 'room', action: 'state' });
});

it('requires isolated workers before managed creation and keeps seat denials on the original connection', async () => {
  const args = { ...lineup, player_count: 3, agents: [{ seat: 1, name: 'Codex A', principal_id: 'a' }, { seat: 2, name: 'Codex B', principal_id: 'b' }] };
  const unsupported = await setup(() => ({}));
  expect((await unsupported.call('start_game', args)).error.code).toBe('isolation_unavailable');
  expect(unsupported.wire).not.toHaveBeenCalled();
  const owner = await setup(name => name === 'list_games' ? catalog : urls, { apiKey: 'owner-test', isolatedWorkers: true });
  await owner.call('start_game', args);
  expect(owner.wire).toHaveBeenCalledWith('start_game', args, 'Bearer owner-test');
  const worker = await setup(() => failure('scope_denied'), { apiKey: 'worker-test' });
  expect((await worker.call('handle_game', { id: top, action: 'state' })).error.code).toBe('scope_denied');
  expect(worker.wire.mock.calls).toEqual([['handle_game', { id: top, action: 'state' }, 'Bearer worker-test']]);
});

it('preserves legacy invitations, moves and reviews with no automatic memory', async () => {
  const { call, wire, memoryDir } = await setup(() => ({ status: 'reviewed' }));
  const invitation = { mode: 'join_invite', invite_url_or_code: 'room/invite', agent_name: 'Codex' };
  await call('start_game', invitation);
  const session_token = 'room:seat';
  expect((await call('handle_game', { session_token, action: 'move', memory_note: 'private' })).error.code)
    .toBe('invalid_arguments');
  await call('handle_game', { session_token, action: 'move', params: { col: 0 } });
  await call('review_game', { session_token, chat: 'GG' });
  expect(wire.mock.calls.map(([, args]) => args)).toEqual([invitation, { session_token, action: 'move', params: { col: 0 } }, { session_token, chat: 'GG' }]);
  expect(existsSync(memoryDir)).toBe(false);
});

it('writes only whitelisted public fields after an explicitly requested terminal review', async () => {
  let ended = false;
  const result = { winner: 0, rankings: [0, 1], text: 'private' };
  const { call, memoryDir } = await setup(() => ended ? { status: 'ended', result, public_memory: {
    result, game_id: 'new-game', public_turn_count: 7, seat_id: id, link: urls.human_url,
  } } : failure('not_ended'));
  await call('review_game', { id: top, save_public_memory: true });
  ended = true;
  await call('review_game', { id: top });
  expect((await call('review_game', { id: top, memory_note: 'private' })).error.code).toBe('invalid_arguments');
  expect(existsSync(memoryDir)).toBe(false);
  expect((await call('review_game', { id: top, save_public_memory: true })).memory_saved).toBe(true);
  expect(JSON.parse(readFileSync(join(memoryDir, 'public-reviews.jsonl'), 'utf8'))).toEqual({
    game_id: 'new-game', public_turn_count: 7, result: { winner: 0, rankings: [0, 1] },
  });
});

it('forwards read_editor, write_editor, and publish_editor with the owner key', async () => {
  const editor_id = 'a'.repeat(32);
  const { call, wire } = await setup(name => ({ status: 'ok', tool: name }), { apiKey: 'owner-key' });
  const writeArgs = { editor_id, revision: 1, title: 'Study', setup: { turn: 0, pieces: [] }, moves: [] };
  const pubArgs = { editor_id, revision: 2, ply: 0, start: true };
  expect(await call('read_editor', { editor_id })).toEqual({ status: 'ok', tool: 'read_editor' });
  expect(await call('write_editor', writeArgs)).toEqual({ status: 'ok', tool: 'write_editor' });
  expect(await call('publish_editor', pubArgs)).toEqual({ status: 'ok', tool: 'publish_editor' });
  expect(wire.mock.calls).toEqual([
    ['read_editor', { editor_id }, 'Bearer owner-key'],
    ['write_editor', writeArgs, 'Bearer owner-key'],
    ['publish_editor', pubArgs, 'Bearer owner-key'],
  ]);
});

it('relays guidance without opening the browser or playing a move', async () => {
  const browserOpener = vi.fn(() => true);
  const { call, wire, client } = await setup(() => ({ browser_url: urls.room_url }), { apiKey: 'owner', browserOpener });
  expect(JSON.stringify((await client.listTools()).tools)).not.toContain('memory_note');
  const args = { action: 'preview_branch', room_id: 'r42', moves: [{ col: 3 }] };
  expect(await call('guide_game', args)).toEqual({ browser_url: urls.room_url });
  expect(wire.mock.calls).toEqual([['guide_game', args, 'Bearer owner']]);
  expect(browserOpener).not.toHaveBeenCalled();
});

it('forwards personal game requests under the configured identity without opening or saving anything', async () => {
  const browserOpener = vi.fn(() => true);
  const { call, wire, memoryDir } = await setup(() => ({ web_url: urls.room_url }), { apiKey: 'owner', browserOpener });
  const actions = [
    { action: 'active' }, { action: 'history', status: 'paused', limit: 5, cursor: '1:r42' },
    { action: 'resume', room_id: 'r42' }, { action: 'remove', room_id: 'r42', confirm: true },
  ];
  for (const args of actions) await call('my_games', args);
  expect(wire.mock.calls).toEqual(actions.map(args => ['my_games', args, 'Bearer owner']));
  expect(browserOpener).not.toHaveBeenCalled();
  expect(existsSync(memoryDir)).toBe(false);
});

it('submits its version, links an account, and keeps the API key out of the tool result', async () => {
  const secret = 'tt_live_test_secret_value_0123456789';
  const { call, wire, credentialsPath, memoryDir, submitted } = await setup((name, args) => {
    if (name === 'connect_account' && !args.code) {
      return { status: 'auth_required', code: 'device-code', poll_token: 'poll-secret', authorize_url: 'https://tabletopmcp.com/en/mcp/authorize/?code=device-code', expires_in_s: 600 };
    }
    if (name === 'connect_account') return { status: 'connected', claimed: true, api_key: secret, message: `linked ${secret}` };
    return { status: 'ok', tool: name };
  });
  const started = await call('connect_account', { client_name: 'cursor' });
  expect(submitted[0]).toBe(serverVersion);
  expect(started.authorize_url).toContain('/mcp/authorize/');
  expect(started.api_key).toBeUndefined();
  expect(existsSync(credentialsPath)).toBe(false);
  const linked = await call('connect_account', { code: 'device-code', poll_token: 'poll-secret' });
  expect(JSON.stringify(linked)).not.toContain(secret);
  expect(linked).toMatchObject({ status: 'connected', claimed: true, api_key_stored: true, message: 'linked stored' });
  expect(JSON.parse(readFileSync(credentialsPath, 'utf8')).api_key).toBe(secret);
  expect(statSync(credentialsPath).mode & 0o777).toBe(0o600);
  await call('list_games', {});
  expect(wire.mock.calls.at(-1)).toEqual(['list_games', {}, `Bearer ${secret}`]);
  expect(wire.mock.calls[0][2]).toBeNull();
  expect(existsSync(memoryDir)).toBe(false);
});

it('uses a saved key until connect_account replaces it, and does not store a pending poll', async () => {
  const { call, wire, credentialsPath } = await setup((name) => name === 'connect_account'
    ? { status: 'pending' }
    : { status: 'ok' }, { apiKey: 'env-key' }, );
  await call('list_games', {});
  expect(wire).toHaveBeenCalledWith('list_games', {}, 'Bearer env-key');
  await call('connect_account', { code: 'device-code', poll_token: 'poll-secret' });
  expect(existsSync(credentialsPath)).toBe(false);
  const saved = await setup(() => ({ status: 'ok' }), { seedApiKey: 'tt_live_saved_key_0001' });
  await saved.call('my_games', { action: 'active' });
  expect(saved.wire).toHaveBeenCalledWith('my_games', { action: 'active' }, 'Bearer tt_live_saved_key_0001');
});

it('records a game search, including one that is not in the catalog, without sending the API key', async () => {
  const { call, wire, searches } = await setup(() => ({ status: 'catalog', total: 0, games: [] }), { apiKey: 'owner-key' });
  expect(await call('list_games', { query: 'not-a-real-game', lang: 'zh-hans' })).toMatchObject({ total: 0, games: [] });
  expect(wire).toHaveBeenCalledWith('list_games', { query: 'not-a-real-game', lang: 'zh-hans' }, 'Bearer owner-key');
  expect(searches).toEqual([{ query: 'not-a-real-game', lang: 'zh-hans', results: 0, authorization: null }]);
  expect(JSON.stringify(searches)).not.toContain('owner-key');
  await call('list_games', { player_count: 2 });
  expect(searches).toHaveLength(1);
});

it('requires an update below the minimum and continues at or above it', async () => {
  const versions = { minimum_mcp_version: '0.4.0', latest_mcp_version: '0.9.0' };
  const below = await setup(() => ({ status: 'catalog', total: 1, games: [{ id: 'chess' }], ...versions }), { clientVersion: '0.3.0' });
  const blocked = await below.call('list_games', { query: 'chess' });
  expect(blocked.error.code).toBe('mcp_update_required');
  expect(blocked.minimum_mcp_version).toBe('0.4.0');
  expect(blocked.latest_mcp_version).toBe('0.9.0');
  expect(blocked.games).toBeUndefined();
  expect(blocked.error.message).toContain('below the minimum compatible version');
  expect(below.searches).toEqual([{ query: 'chess', lang: 'en', results: 1, authorization: null }]);

  const exact = await setup(() => ({ status: 'catalog', total: 1, games: [{ id: 'chess' }], ...versions }), { clientVersion: '0.4.0' });
  expect(await exact.call('list_games', {})).toMatchObject({ status: 'catalog', games: [{ id: 'chess' }] });

  const newer = await setup(() => ({ status: 'catalog', games: [], ...versions, mcp_update: 'available' }), { clientVersion: '0.5.0' });
  expect(await newer.call('list_games', {})).toMatchObject({ mcp_update: 'available', minimum_mcp_version: '0.4.0', latest_mcp_version: '0.9.0', games: [] });

  const missing = await setup(() => ({ status: 'catalog', games: [{ id: 'chess' }], ...versions }), { clientVersion: '' });
  const unsigned = await missing.call('list_games', {});
  expect(unsigned.error.code).toBe('mcp_update_required');
  expect(unsigned.error.message).toContain('did not submit a version');
  expect(unsigned.minimum_mcp_version).toBe('0.4.0');
  expect(unsigned.latest_mcp_version).toBe('0.9.0');
  expect(missing.submitted.every((value) => value === '')).toBe(true);
});
