import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { version } from '../package.json';
import { readAdvertisedVersions, type AdvertisedVersions } from './version.js';

export interface RemoteClientOptions {
  apiUrl: string;
  apiKey?: string;
  /** Package version submitted to the API. An empty string submits nothing. */
  clientVersion?: string;
  userAgent?: string;
  fetchImpl?: typeof fetch;
}

export interface RemoteToolResponse {
  result: CallToolResult;
  advertised: AdvertisedVersions;
}

interface JsonRpcResponse {
  result?: CallToolResult;
  error?: { code: number; message: string };
}

/** Calls the stateless TabletopMCP Streamable HTTP /mcp endpoint for a single tool invocation. */
export class RemoteMcpClient {
  private readonly endpoint: string;
  private apiKey?: string;
  private readonly clientVersion: string;
  private readonly userAgent: string;
  private readonly fetchImpl: typeof fetch;
  private nextId = 1;

  constructor(options: RemoteClientOptions) {
    const base = options.apiUrl.replace(/\/+$/u, '');
    this.endpoint = base.endsWith('/mcp') ? base : `${base}/mcp`;
    this.apiKey = options.apiKey?.trim() || undefined;
    this.clientVersion = options.clientVersion === undefined ? version : options.clientVersion.trim();
    this.userAgent = options.userAgent ?? `tabletopmcp-server/${this.clientVersion || version}`;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  submittedVersion(): string {
    return this.clientVersion;
  }

  setApiKey(apiKey: string | undefined): void {
    this.apiKey = apiKey?.trim() || undefined;
  }

  private async request(
    method: string,
    params: object,
    signal?: AbortSignal,
    extraHeaders?: Record<string, string>,
  ): Promise<Response> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'User-Agent': this.userAgent,
      ...extraHeaders,
    };
    if (this.clientVersion) headers['X-TabletopMCP-Version'] = this.clientVersion;
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    return this.fetchImpl(this.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: this.nextId++,
        method,
        params,
      }),
      signal,
    });
  }

  async optionalTools(): Promise<Set<string>> {
    const names = new Set<string>();
    try {
      const response = await this.request('tools/list', {}, AbortSignal.timeout(3000));
      if (!response.ok) return names;
      const data = await response.json() as { result?: { tools?: Array<{ name: string }> } };
      for (const tool of data.result?.tools ?? []) names.add(tool.name);
    } catch {
      // Keep the base tools usable while discovery is unavailable.
    }
    return names;
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
    extraHeaders?: Record<string, string>,
  ): Promise<RemoteToolResponse> {
    const response = await this.request('tools/call', { name, arguments: args }, undefined, extraHeaders);
    const text = await response.text();
    let body: unknown;
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = undefined;
    }
    const advertised = readAdvertisedVersions(response.headers, body);
    if (!response.ok) {
      return {
        advertised,
        result: {
          isError: true,
          content: [{
            type: 'text',
            text: JSON.stringify({
              error: { code: 'remote_http_error', message: `TabletopMCP API returned HTTP ${response.status}: ${text.slice(0, 300)}` },
            }),
          }],
        },
      };
    }
    const parsed = body as JsonRpcResponse;
    if (parsed?.error) {
      return {
        advertised,
        result: {
          isError: true,
          content: [{
            type: 'text',
            text: JSON.stringify({ error: { code: 'remote_rpc_error', message: parsed.error.message } }),
          }],
        },
      };
    }
    return {
      advertised,
      result: parsed?.result ?? { isError: true, content: [{ type: 'text', text: '{"error":{"code":"empty_result"}}' }] },
    };
  }
}
