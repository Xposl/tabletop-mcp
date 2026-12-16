import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

function readJson(relPath) {
  return JSON.parse(readFileSync(join(ROOT, relPath), 'utf8'));
}

const SERVER_VERSION = readJson('packages/mcp-server/package.json').version;

test('marketplace manifests reference existing grok-bot plugin at the current release version', () => {
  for (const manifestPath of ['.grok-plugin/marketplace.json', '.claude-plugin/marketplace.json']) {
    const data = readJson(manifestPath);
    assert.equal(data.name, 'tabletopmcp', `${manifestPath} name`);
    assert.ok(Array.isArray(data.plugins) && data.plugins.length >= 1, `${manifestPath} plugins`);
    const entry = data.plugins.find((p) => p.name === 'tabletopmcp');
    assert.ok(entry, `${manifestPath} tabletopmcp entry`);
    assert.equal(entry.source, './plugins/grok-bot');
    assert.equal(entry.version, SERVER_VERSION, `${manifestPath} version matches @tabletopmcp/server`);
    assert.ok(existsSync(join(ROOT, entry.source)), `${entry.source} exists`);
  }
});

test('grok-bot plugin manifests and remote OAuth 2.1 MCP connector are valid', () => {
  const pluginDir = join(ROOT, 'plugins/grok-bot');
  for (const manifestRel of ['plugins/grok-bot/plugin.json', 'plugins/grok-bot/.claude-plugin/plugin.json']) {
    const manifest = readJson(manifestRel);
    assert.equal(manifest.name, 'tabletopmcp');
    assert.equal(manifest.version, SERVER_VERSION, `${manifestRel} version matches @tabletopmcp/server`);
    assert.ok(existsSync(join(pluginDir, manifest.skills)), `${manifestRel} skills path`);
    assert.ok(existsSync(join(pluginDir, manifest.mcpServers)), `${manifestRel} mcpServers path`);
  }

  const mcp = readJson('plugins/grok-bot/.mcp.json');
  assert.deepEqual(mcp, {
    mcpServers: {
      tabletopmcp: {
        type: 'http',
        url: 'https://api.tabletopmcp.com/mcp/oauth',
      },
    },
  });
});

test('grok-bot SKILL.md contains required frontmatter, anti-deadlock, OAuth, and feedback rules', () => {
  const skillPath = join(ROOT, 'plugins/grok-bot/skills/tabletopmcp/SKILL.md');
  const content = readFileSync(skillPath, 'utf8');
  assert.match(content, /^---\n[\s\S]*name:\s*tabletopmcp\n[\s\S]*description:\s*.+\n[\s\S]*---/u);
  assert.match(content, /https:\/\/api\.tabletopmcp\.com\/mcp\/oauth/);
  assert.match(content, /human_url/);
  assert.match(content, /Do not call `handle_game\(wait\)` before delivering the link/i);
  assert.match(content, /wait_ms:\s*20000/);
  assert.match(content, /expected_revision/);
  assert.match(content, /all_on_autopilot/);
  assert.match(content, /review_game/);
  assert.match(content, /submit_feedback/);
});
