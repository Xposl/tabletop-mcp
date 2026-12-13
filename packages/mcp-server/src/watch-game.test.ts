import { expect, it, vi } from 'vitest';
import { watchManagedGame, type ManagedGameCall, type ManagedGameProgress } from './watch-game.js';

const waiting = (cursor: string, allOnAutopilot = false): ManagedGameProgress => ({
  status: 'still_waiting', cursor, next_action: { action: 'wait' },
  public_progress: { all_on_autopilot: allOnAutopilot },
});

it('passes each new cursor to wait and reviews a normally finished game', async () => {
  const review = { status: 'ended', next_action: { action: 'stop' } };
  const call = vi.fn<ManagedGameCall>()
    .mockResolvedValueOnce(waiting('first'))
    .mockResolvedValueOnce(waiting('second'))
    .mockResolvedValueOnce({ status: 'ended', next_action: { action: 'review_game' } })
    .mockResolvedValueOnce(review);
  expect(await watchManagedGame(call, 'owner')).toEqual(review);
  expect(call.mock.calls.map(([tool, args]) => [tool, args])).toEqual([
    ['handle_game', { id: 'owner', kind: 'room', action: 'state' }],
    ['handle_game', { id: 'owner', kind: 'room', action: 'wait', cursor: 'first', wait_ms: 5000 }],
    ['handle_game', { id: 'owner', kind: 'room', action: 'wait', cursor: 'second', wait_ms: 5000 }],
    ['review_game', { id: 'owner' }],
  ]);
});

it('rechecks progress after a seat is recovered just before an opted-in close', async () => {
  const call = vi.fn<ManagedGameCall>()
    .mockResolvedValueOnce(waiting('bot', true))
    .mockResolvedValueOnce({
      status: 'error', error: { code: 'seats_still_controlled' }, next_action: { action: 'stop' },
    })
    .mockResolvedValueOnce(waiting('recovered'))
    .mockResolvedValueOnce(waiting('bot-again', true))
    .mockResolvedValueOnce({ status: 'closed', next_action: { action: 'stop' } });
  expect(await watchManagedGame(call, 'owner', { closeOnAutopilot: true })).toMatchObject({ status: 'closed' });
  expect(call.mock.calls.map(([, args]) => args.action)).toEqual(['state', 'close', 'state', 'wait', 'close']);
});

it('returns a frozen game to the coordinator without polling or closing it', async () => {
  const frozen = waiting('saved', true);
  const call = vi.fn<ManagedGameCall>().mockResolvedValueOnce(frozen);
  expect(await watchManagedGame(call, 'owner')).toEqual(frozen);
  expect(call).toHaveBeenCalledTimes(1);
});
