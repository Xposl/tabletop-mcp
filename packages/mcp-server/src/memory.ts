import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface MemorySnapshot {
  dir: string;
  profile: string;
  recent_history: string;
  game_id?: string;
  game_notes?: string;
}

export interface MatchHistoryRecord {
  gameId: string;
  roomId: string;
  outcome: string;
  replayUrl?: string;
  note?: string;
}

const DEFAULT_PROFILE = [
  '# TabletopMCP Player Profile',
  '',
  '- Preferred language: (auto-detected from conversation)',
  '- Chat style: Friendly, natural, concise',
  '- Favorite games: (updated as you play)',
  '',
].join('\n');

const DEFAULT_HISTORY = [
  '# TabletopMCP Match History',
  '',
  '| Date (UTC) | Game | Room | Outcome | Replay | Note |',
  '| --- | --- | --- | --- | --- | --- |',
  '',
].join('\n');

function sanitizeGameId(raw: string): string | null {
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9-]/gu, '');
  return clean.length > 0 && clean.length <= 64 ? clean : null;
}

function escapeCell(raw: string | undefined): string {
  return (raw ?? '').replace(/[\r\n|]+/gu, ' ').trim() || '-';
}

/** Manages per-workspace `.tabletopmcp/` player profile, match history, and per-game memory files. */
export class TabletopMemoryStore {
  readonly rootDir: string;
  private readonly gamesDir: string;
  private readonly profilePath: string;
  private readonly historyPath: string;
  private readonly roomGames = new Map<string, string>();

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    this.gamesDir = join(rootDir, 'games');
    this.profilePath = join(rootDir, 'profile.md');
    this.historyPath = join(rootDir, 'history.md');
  }

  ensureInitialized(): void {
    mkdirSync(this.gamesDir, { recursive: true });
    if (!existsSync(this.profilePath)) {
      writeFileSync(this.profilePath, DEFAULT_PROFILE, 'utf8');
    }
    if (!existsSync(this.historyPath)) {
      writeFileSync(this.historyPath, DEFAULT_HISTORY, 'utf8');
    }
  }

  rememberRoomGame(roomId: string, gameId: string): void {
    const clean = sanitizeGameId(gameId);
    if (roomId && clean) this.roomGames.set(roomId, clean);
  }

  gameIdForRoom(roomId: string | undefined): string | undefined {
    return roomId ? this.roomGames.get(roomId) : undefined;
  }

  readProfile(): string {
    if (!existsSync(this.profilePath)) return '';
    return readFileSync(this.profilePath, 'utf8').trim();
  }

  readHistory(maxRows = 10): string {
    if (!existsSync(this.historyPath)) return '';
    const lines = readFileSync(this.historyPath, 'utf8').trim().split('\n');
    if (lines.length <= 4) return lines.join('\n');
    const header = lines.slice(0, 4);
    const rows = lines.slice(4);
    return [...header, ...rows.slice(-maxRows)].join('\n');
  }

  readGameMemory(gameId: string): string {
    const clean = sanitizeGameId(gameId);
    if (!clean) return '';
    const file = join(this.gamesDir, `${clean}.md`);
    if (!existsSync(file)) return '';
    return readFileSync(file, 'utf8').trim();
  }

  listGameIds(): string[] {
    if (!existsSync(this.gamesDir)) return [];
    return readdirSync(this.gamesDir)
      .filter((name) => name.endsWith('.md'))
      .map((name) => name.slice(0, -3))
      .sort();
  }

  snapshot(gameId?: string): MemorySnapshot {
    const clean = gameId ? sanitizeGameId(gameId) ?? undefined : undefined;
    return {
      dir: this.rootDir,
      profile: this.readProfile(),
      recent_history: this.readHistory(5),
      ...(clean ? { game_id: clean, game_notes: this.readGameMemory(clean) } : {}),
    };
  }

  appendHistory(record: MatchHistoryRecord): string {
    this.ensureInitialized();
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const game = sanitizeGameId(record.gameId) ?? 'unknown';
    const replay = record.replayUrl ? `[replay](${record.replayUrl})` : '-';
    const row = `| ${stamp} | ${game} | ${escapeCell(record.roomId)} | ${escapeCell(record.outcome)} | ${replay} | ${escapeCell(record.note)} |\n`;
    appendFileSync(this.historyPath, row, 'utf8');
    return this.historyPath;
  }

  appendGameNote(gameId: string, note: string): string | null {
    const clean = sanitizeGameId(gameId);
    const trimmed = note.trim();
    if (!clean || !trimmed) return null;
    this.ensureInitialized();
    const file = join(this.gamesDir, `${clean}.md`);
    if (!existsSync(file)) {
      writeFileSync(file, `# ${clean} — Player Memory\n\n`, 'utf8');
    }
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    appendFileSync(file, `- [${stamp} UTC] ${trimmed}\n`, 'utf8');
    return file;
  }
}
