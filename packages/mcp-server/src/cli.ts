#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { defaultCredentialsPath } from './credentials.js';
import { createTabletopMcpServer, DEFAULT_API_URL } from './server.js';

async function main(): Promise<void> {
  const server = createTabletopMcpServer({
    apiUrl: process.env.TABLETOPMCP_API_URL || DEFAULT_API_URL,
    apiKey: process.env.TABLETOPMCP_API_KEY,
    credentialsPath: process.env.TABLETOPMCP_CREDENTIALS_PATH || defaultCredentialsPath(),
    isolatedWorkers: process.env.TABLETOPMCP_ISOLATED_WORKERS === '1',
    autoOpenBrowser: process.env.TABLETOPMCP_OPEN_BROWSER !== '0',
    enableMemory: process.env.TABLETOPMCP_MEMORY !== '0',
    memoryDir: process.env.TABLETOPMCP_MEMORY_DIR || undefined,
  });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error: unknown) => {
  process.stderr.write(`@tabletopmcp/server failed to start: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
