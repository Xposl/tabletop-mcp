export interface ManagedGameProgress {
  status: string;
  cursor?: string;
  next_action: { kind?: string; action: string };
  deadline_ms?: number;
  revision?: number;
  view?: unknown;
  agent_context?: unknown;
  player_chat?: { seq: number; seat: number; text: string; elapsed_ms: number }[];
  wait?: {
    reason: 'heartbeat' | 'chat' | 'state_change';
    server_time_ms: number;
    deadline_ms?: number;
    next_seq?: number;
  };
  public_progress?: { all_on_autopilot?: boolean };
  error?: { code: string; message?: string };
}

export type ManagedGameCall = (
  tool: 'handle_game' | 'review_game',
  args: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<ManagedGameProgress>;

export async function watchManagedGame(call: ManagedGameCall, id: string, options: {
  signal?: AbortSignal;
  closeOnAutopilot?: boolean;
  onProgress?: (progress: ManagedGameProgress) => void;
} = {}): Promise<ManagedGameProgress> {
  const { signal } = options;
  const handle = (action: string, params?: Record<string, unknown>) =>
    call('handle_game', { id, kind: 'room', action, ...params }, signal);
  signal?.throwIfAborted();
  let progress = await handle('state');
  for (;;) {
    signal?.throwIfAborted();
    options.onProgress?.(progress);
    if (progress.error || progress.next_action.action === 'stop') return progress;
    if (progress.status === 'ended' || progress.next_action.action === 'review_game') {
      return call('review_game', { id }, signal);
    }
    if (progress.next_action.action !== 'wait') return progress;
    if (progress.public_progress?.all_on_autopilot) {
      if (!options.closeOnAutopilot) return progress;
      progress = await handle('close');
      if (progress.error?.code === 'seats_still_controlled') progress = await handle('state');
      continue;
    }
    progress = await handle('wait', { cursor: progress.cursor, wait_ms: 5000 });
  }
}
