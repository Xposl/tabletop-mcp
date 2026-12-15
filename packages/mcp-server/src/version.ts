import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { isRecord } from './memory.js';

/**
 * Compatibility rule for the version this package submits:
 * a client below the API's minimum compatible version must update;
 * a client at or above that minimum works normally.
 * A client that submits no version must update.
 * When an update is required, or the API offers one on demand, the result
 * includes both latest_mcp_version and minimum_mcp_version when they are known.
 */
export interface AdvertisedVersions {
  minimum?: string;
  latest?: string;
  /** Set by the API. `available` is an on-demand offer for a client that can still run. */
  mcpUpdate?: 'required' | 'available';
}

export function parseVersion(input: string | undefined): number[] | undefined {
  if (!input) return undefined;
  const core = input.trim().replace(/^v/iu, '').split('-')[0]?.split('+')[0] ?? '';
  if (!/^\d+(?:\.\d+){0,3}$/u.test(core)) return undefined;
  return core.split('.').map((part) => Number(part));
}

/** Negative when left is older. Undefined when either side is not a dotted numeric version. */
export function compareVersions(left: string, right: string): -1 | 0 | 1 | undefined {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return undefined;
  const width = Math.max(a.length, b.length);
  for (let index = 0; index < width; index += 1) {
    const delta = (a[index] ?? 0) - (b[index] ?? 0);
    if (delta < 0) return -1;
    if (delta > 0) return 1;
  }
  return 0;
}

function clean(value: string | null | undefined): string | undefined {
  const text = value?.trim();
  return text || undefined;
}

function parseMcpUpdate(value: unknown): 'required' | 'available' | undefined {
  return value === 'required' || value === 'available' ? value : undefined;
}

function absorb(value: unknown, advertised: AdvertisedVersions): void {
  if (!isRecord(value)) return;
  const minimum = clean(typeof value.minimum_mcp_version === 'string' ? value.minimum_mcp_version : undefined);
  const latest = clean(typeof value.latest_mcp_version === 'string' ? value.latest_mcp_version : undefined);
  if (minimum) advertised.minimum = minimum;
  if (latest) advertised.latest = latest;
  const mcpUpdate = parseMcpUpdate(value.mcp_update);
  if (mcpUpdate) advertised.mcpUpdate = mcpUpdate;
  if (isRecord(value.error)) absorb(value.error, advertised);
  if (isRecord(value.data)) absorb(value.data, advertised);
  if (isRecord(value.result)) absorb(value.result, advertised);
  if (!Array.isArray(value.content)) return;
  for (const item of value.content) {
    if (!isRecord(item) || item.type !== 'text' || typeof item.text !== 'string') continue;
    try {
      absorb(JSON.parse(item.text) as unknown, advertised);
    } catch {
      // Tool text is not JSON.
    }
  }
}

export function readAdvertisedVersions(headers: { get(name: string): string | null }, body: unknown): AdvertisedVersions {
  const advertised: AdvertisedVersions = {
    minimum: clean(headers.get('x-tabletopmcp-minimum-version')),
    latest: clean(headers.get('x-tabletopmcp-latest-version')),
    mcpUpdate: parseMcpUpdate(clean(headers.get('x-tabletopmcp-update'))),
  };
  absorb(body, advertised);
  return advertised;
}

export type VersionAssessment =
  | { kind: 'ok' }
  | { kind: 'update_required'; reason: 'missing_version' | 'below_minimum' | 'unparseable_client' | 'server_required'; minimum?: string; latest?: string }
  | { kind: 'update_available'; minimum?: string; latest?: string };

export function assessClientVersion(clientVersion: string | undefined, advertised: AdvertisedVersions): VersionAssessment {
  const client = clientVersion?.trim() || undefined;
  const { minimum, latest } = advertised;
  if (!client) return { kind: 'update_required', reason: 'missing_version', minimum, latest };
  if (advertised.mcpUpdate === 'required') return { kind: 'update_required', reason: 'server_required', minimum, latest };
  if (minimum && parseVersion(minimum)) {
    const compared = compareVersions(client, minimum);
    if (compared === undefined) return { kind: 'update_required', reason: 'unparseable_client', minimum, latest };
    if (compared < 0) return { kind: 'update_required', reason: 'below_minimum', minimum, latest };
  }
  if (advertised.mcpUpdate === 'available') return { kind: 'update_available', minimum, latest };
  return { kind: 'ok' };
}

function versionFields(minimum?: string, latest?: string): Record<string, string> {
  return {
    ...(minimum ? { minimum_mcp_version: minimum } : {}),
    ...(latest ? { latest_mcp_version: latest } : {}),
  };
}

function updateMessage(assessment: Extract<VersionAssessment, { kind: 'update_required' }>, clientVersion: string | undefined): string {
  if (assessment.reason === 'missing_version') return 'This MCP client did not submit a version. Update @tabletopmcp/server.';
  if (assessment.reason === 'below_minimum') {
    return `This MCP client ${clientVersion?.trim()} is below the minimum compatible version ${assessment.minimum}. Update @tabletopmcp/server.`;
  }
  if (assessment.reason === 'unparseable_client') return 'This MCP client version could not be compared with the minimum compatible version. Update @tabletopmcp/server.';
  return 'This MCP client must be updated before it can continue.';
}

function toolPayload(result: CallToolResult): Record<string, unknown> | undefined {
  const first = result.content[0];
  if (first?.type !== 'text') return undefined;
  try {
    const parsed: unknown = JSON.parse(first.text);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function applyClientVersion(result: CallToolResult, clientVersion: string | undefined, advertised: AdvertisedVersions): CallToolResult {
  const assessment = assessClientVersion(clientVersion, advertised);
  if (assessment.kind === 'ok') return result;
  const versions = versionFields(assessment.minimum, assessment.latest);
  if (assessment.kind === 'update_available') {
    const data = toolPayload(result);
    if (!data || result.isError) return result;
    return { ...result, content: [{ type: 'text', text: JSON.stringify({ ...data, ...versions, mcp_update: 'available' }) }, ...result.content.slice(1)] };
  }
  const retained = toolPayload(result);
  return {
    isError: true,
    content: [{
      type: 'text',
      text: JSON.stringify({
        status: 'error',
        error: { code: 'mcp_update_required', message: updateMessage(assessment, clientVersion) },
        ...versions,
        ...(typeof retained?.api_key_stored === 'boolean' ? { api_key_stored: retained.api_key_stored } : {}),
        next_action: { action: 'stop' },
      }),
    }],
  };
}
