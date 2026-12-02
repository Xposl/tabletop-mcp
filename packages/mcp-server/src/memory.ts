import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSeat(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 12;
}

/** Write only typed public fields, never arbitrary result text or a replay URL. */
export function savePublicMemory(dir: string, data: Record<string, unknown>): boolean {
  const memory = data.public_memory;
  if (data.status !== 'ended' || !isRecord(data.result) || !isRecord(memory) || !isRecord(memory.result)) return false;
  const { game_id, public_turn_count, result } = memory;
  if (typeof game_id !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/u.test(game_id)
    || typeof public_turn_count !== 'number' || !Number.isSafeInteger(public_turn_count) || public_turn_count < 0) return false;
  const summary = {
    ...(isSeat(result.winner) && { winner: result.winner }),
    ...(typeof result.draw === 'boolean' && { draw: result.draw }),
    ...(Array.isArray(result.rankings) && result.rankings.length <= 12 && result.rankings.every(isSeat) && { rankings: result.rankings }),
  };
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  appendFileSync(join(dir, 'public-reviews.jsonl'), JSON.stringify({ game_id, public_turn_count, result: summary }) + '\n', { mode: 0o600 });
  return true;
}
