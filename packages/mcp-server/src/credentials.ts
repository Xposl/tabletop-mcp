import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { isRecord } from './memory.js';

/** Private file for the API key returned by connect_account. Never the project .tabletopmcp/ memory directory. */
export function defaultCredentialsPath(): string {
  const base = process.env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config');
  return join(base, 'tabletopmcp', 'credentials.json');
}

function secretText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const key = value.trim();
  if (key.length < 8 || key.length > 512 || /[\r\n]/u.test(key)) return undefined;
  return key;
}

export function readStoredApiKey(file: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return isRecord(parsed) ? secretText(parsed.api_key) : undefined;
  } catch {
    return undefined;
  }
}

export function writeStoredApiKey(file: string, apiKey: string): void {
  const key = secretText(apiKey);
  if (!key) throw new Error('Refusing to store an empty API key');
  const dir = dirname(file);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
  const temporary = join(dir, `.credentials-${process.pid}-${Date.now()}.tmp`);
  writeFileSync(temporary, `${JSON.stringify({ api_key: key })}\n`, { mode: 0o600 });
  chmodSync(temporary, 0o600);
  renameSync(temporary, file);
  chmodSync(file, 0o600);
}

function scrubValue(value: unknown, secrets: string[]): unknown {
  if (typeof value === 'string') {
    return secrets.reduce((text, secret) => text.split(secret).join('stored'), value);
  }
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, secrets));
  if (!isRecord(value)) return value;
  const copy: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === 'api_key') continue;
    copy[key] = scrubValue(child, secrets);
  }
  return copy;
}

/** Remove every api_key field and any copy of that secret from a tool payload. */
export function extractApiKey(data: Record<string, unknown>): { data: Record<string, unknown>; apiKey?: string } {
  const secrets: string[] = [];
  let sawApiKey = false;
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!isRecord(value)) return;
    for (const [key, child] of Object.entries(value)) {
      if (key === 'api_key') {
        sawApiKey = true;
        const secret = secretText(child);
        if (secret) secrets.push(secret);
      } else visit(child);
    }
  };
  visit(data);
  if (!sawApiKey) return { data };
  return { data: scrubValue(data, secrets) as Record<string, unknown>, apiKey: secrets[0] };
}
