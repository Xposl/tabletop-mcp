import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, realpathSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cwd = resolve(root, 'packages/mcp-server');
const file = resolve(root, 'output/server.tgz');
const registry = 'https://registry.npmjs.org/';
const { name, version } = JSON.parse(readFileSync(resolve(cwd, 'package.json')));
assert.equal(name, '@tabletopmcp/server');

export function newer(candidate, latest, published) {
  const parse = v => {
    assert.match(v, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
    return v.split('.').map(BigInt);
  };
  const current = parse(latest);
  const next = parse(candidate);
  if (published.includes(candidate)) return false;
  const diff = next.findIndex((n, i) => n !== current[i]);
  assert.ok(diff >= 0 && next[diff] > current[diff], 'Refusing to move latest backwards');
  return true;
}

function npm(...args) {
  return JSON.parse(execFileSync('npm', [...args, '--json', '--registry', registry], { cwd, encoding: 'utf8' }));
}

function digest() {
  return 'sha512-' + createHash('sha512').update(readFileSync(file)).digest('base64');
}

async function run(mode) {
  if (mode === 'pack') {
    mkdirSync(resolve(root, 'output'), { recursive: true });
    const [pack] = npm('pack', '--ignore-scripts', '--pack-destination', resolve(root, 'output'));
    assert.equal(pack.name, name);
    assert.equal(pack.version, version);
    const paths = pack.files.map(f => f.path);
    for (const path of ['package.json', 'README.md', 'LICENSE', 'dist/cli.js', 'dist/server.js', 'dist/server.d.ts']) {
      assert.ok(paths.includes(path), path);
    }
    for (const path of paths) assert.match(path, /^(?:package\.json|README\.md|LICENSE|dist\/[\w.-]+\.(?:js|d\.ts))$/);
    renameSync(resolve(root, 'output', pack.filename), file);
    assert.equal(digest(), pack.integrity);
    console.log(name, version, file, digest());
    return;
  }
  if (mode === 'plan') {
    const info = npm('view', name, 'versions', 'dist-tags', '--prefer-online');
    const publish = newer(version, info['dist-tags'].latest, info.versions);
    console.log(name, version, publish ? 'ready' : 'already published');
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'publish=' + publish + '\n');
    return;
  }
  assert.equal(mode, 'verify');
  const expected = digest();
  const maxAttempts = 24;
  const intervalMs = 10_000;
  for (let i = 0; i < maxAttempts; i++) {
    if (i) await sleep(intervalMs);
    try {
      const meta = npm('view', name + '@latest', 'version', 'dist.integrity', '--prefer-online', '--fetch-retries=1');
      assert.equal(meta.version, version);
      assert.equal(meta['dist.integrity'], expected);
      console.log('Verified', name, version, expected);
      return;
    } catch (error) {
      if (i === maxAttempts - 1) throw error;
      console.log(`Waiting for ${name}@${version} on npm (${i + 1}/${maxAttempts})...`);
    }
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await run(process.argv[2]);
