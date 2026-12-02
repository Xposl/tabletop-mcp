import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { version } from '../package.json';

export interface RemoteClientOptions {
  apiUrl: string;
  apiKey?: string;
  userAgent?: string;
  fetchImpl?: typeof fetch;
}

interface JsonRpcResponse {
  result?: CallToolResult;
  error?: { code: number; message: string };
}

/** Calls the stateless TabletopMCP Streamable HTTP /mcp endpoint for a single tool invocation. */
export class RemoteMcpClient {
  private readonly endpoint: string;
  private readonly apiKey?: string;
  private readonly userAgent: string;
  private readonly fetchImpl: typeof fetch;
  private nextId = 1;

  constructor(options: RemoteClientOptions) {
    const base = options.apiUrl.replace(/\/+$/u, '');
    this.endpoint = base.endsWith('/mcp') ? base : `${base}/mcp`;
    this.apiKey = options.apiKey?.trim() || undefined;
    this.userAgent = options.userAgent ?? `tabletopmcp-server/${version}`;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<CallToolResult> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'User-Agent': this.userAgent,
    };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    const response = await this.fetchImpl(this.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: this.nextId++,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    });
    const text = await response.text();
    if (!response.ok) {
      return {
        isError: true,
        content: [{
          type: 'text',
          text: JSON.stringify({
            error: { code: 'remote_http_error', message: `TabletopMCP API returned HTTP ${response.status}: ${text.slice(0, 300)}` },
          }),
        }],
      };
    }
    const parsed = JSON.parse(text) as JsonRpcResponse;
    if (parsed.error) {
      return {
        isError: true,
        content: [{
          type: 'text',
          text: JSON.stringify({ error: { code: 'remote_rpc_error', message: parsed.error.message } }),
        }],
      };
    }
    return parsed.result ?? { isError: true, content: [{ type: 'text', text: '{"error":{"code":"empty_result"}}' }] };
  }
}
