import assert from 'node:assert/strict';
import test from 'node:test';
import { newer } from './npm-release.mjs';

test('compares stable versions numerically', () => {
  for (const v of ['0.10.0', '0.9.12', '1.0.0']) assert.equal(newer(v, '0.9.9', []), true);
});
test('retries skip published versions without moving latest', () => {
  for (const v of ['0.3.0', '0.2.0']) assert.equal(newer(v, '0.3.0', [v]), false);
});
test('rejects accidental downgrades and non-stable versions', () => {
  for (const v of ['0.1.1', '0.4.0-rc.1', 'v0.4.0', '0.04.0']) assert.throws(() => newer(v, '0.3.0', []));
});
