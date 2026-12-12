import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = mkdtempSync(join(tmpdir(), 'tabletopmcp-pack-'));
const tarball = fileURLToPath(new URL('../output/server.tgz', import.meta.url));
const { name, version } = JSON.parse(readFileSync(new URL('../packages/mcp-server/package.json', import.meta.url)));
try {
  execFileSync('npm', ['install', '--ignore-scripts', '--no-fund', '--no-audit', '--registry=https://registry.npmjs.org/',
    '--prefix', cwd, tarball], { cwd, timeout: 120000, stdio: 'inherit' });
  const message = {
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } },
  };
  const stdout = execFileSync(join(cwd, 'node_modules/.bin/tabletopmcp-server'), [], {
    cwd, input: JSON.stringify(message) + '\n', encoding: 'utf8', timeout: 15000,
    env: { PATH: process.env.PATH, HOME: cwd, TABLETOPMCP_MEMORY: '0' },
  });
  const { result } = JSON.parse(stdout);
  assert.equal(result.serverInfo.name, name);
  assert.equal(result.serverInfo.version, version);
  assert.ok(result.capabilities.tools);
  console.log('MCP initialize passed', name, version);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
