import { expect, it } from 'vitest';
import { assessClientVersion, compareVersions, readAdvertisedVersions } from './version.js';

it('reads the minimum and latest versions from headers or the tool payload', () => {
  const headers = new Headers({
    'X-TabletopMCP-Minimum-Version': '0.4.0',
    'X-TabletopMCP-Latest-Version': '0.9.0',
    'X-TabletopMCP-Update': 'available',
  });
  expect(readAdvertisedVersions(headers, {})).toEqual({ minimum: '0.4.0', latest: '0.9.0', mcpUpdate: 'available' });
  const body = { result: { content: [{ type: 'text', text: JSON.stringify({ minimum_mcp_version: '0.5.0', latest_mcp_version: '0.8.0', mcp_update: 'required' }) }] } };
  expect(readAdvertisedVersions(headers, body)).toEqual({ minimum: '0.5.0', latest: '0.8.0', mcpUpdate: 'required' });
});

it('compares dotted versions numerically', () => {
  expect(compareVersions('0.3.0', '0.4.0')).toBe(-1);
  expect(compareVersions('0.4.0', '0.4.0')).toBe(0);
  expect(compareVersions('0.4.1', '0.4.0')).toBe(1);
  expect(compareVersions('0.10.0', '0.9.0')).toBe(1);
  expect(compareVersions('v1.2.0', '1.2.0')).toBe(0);
});

it('requires an update below the minimum and allows the minimum or newer', () => {
  const advertised = { minimum: '0.4.0', latest: '0.9.0' };
  expect(assessClientVersion('0.3.9', advertised)).toMatchObject({ kind: 'update_required', reason: 'below_minimum', minimum: '0.4.0', latest: '0.9.0' });
  expect(assessClientVersion('0.4.0', advertised)).toEqual({ kind: 'ok' });
  expect(assessClientVersion('1.0.0', advertised)).toEqual({ kind: 'ok' });
});

it('requires an update when the client submits no version, and offers one on demand when it is compatible', () => {
  const advertised = { minimum: '0.4.0', latest: '0.9.0' };
  expect(assessClientVersion(undefined, advertised)).toMatchObject({ kind: 'update_required', reason: 'missing_version' });
  expect(assessClientVersion('', advertised)).toMatchObject({ kind: 'update_required', reason: 'missing_version' });
  expect(assessClientVersion('0.4.0', { ...advertised, mcpUpdate: 'available' })).toMatchObject({ kind: 'update_available', minimum: '0.4.0', latest: '0.9.0' });
  expect(assessClientVersion('0.3.0', { ...advertised, mcpUpdate: 'available' })).toMatchObject({ kind: 'update_required', reason: 'below_minimum' });
  expect(assessClientVersion('9.0.0', { ...advertised, mcpUpdate: 'required' })).toMatchObject({ kind: 'update_required', reason: 'server_required' });
});
