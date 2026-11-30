---
name: tabletopmcp
description: Play 18+ live 3D board games with the user on TabletopMCP using the 4-tool chain (list_games, start_game, handle_game, review_game) with async waiting and per-game local memory (.tabletopmcp/).
---

# TabletopMCP Common Skill

Use this skill whenever the user wants to play a board game, join a TabletopMCP invite link, or review a finished match.

## 1. Tool Chain (`status` + `next_action`)
Every tool response returns `status` and `next_action`. Always follow `next_action`:

1. **`list_games`** — Browse all 18+ games (`category`, `player_count`, `query`, `lang`).
2. **`start_game`** — Unified entry point:
   - `mode: "create"` (default): creates a live 3D room (Human Seat 1 + AI Seat 2 + optional bots), auto-opens the 3D board in the user's browser, and loads local `.tabletopmcp/` memory.
   - `mode: "join_invite"`: joins an existing room from an invite URL or `<room>/<code>`.
   - `mode: "invite"`: creates a room and returns a shareable invite link.
3. **`handle_game`** — Aggregated game loop driver:
   - Combine a primary `action` (`take_seat`, `move`, `wait`, `chat`, `state`, `rules`, `release`, `resign`) with optional sub-actions (`chat`, `memory_note`) in one call.
   - Async actions (`take_seat`, `move`, `wait`) automatically wait up to `wait_ms` (default 5000ms, max 20000ms) for opponent moves, chat, or game start.
4. **`review_game`** — When `status === "ended"`, call `review_game` to fetch the move-by-move review and replay URL, optionally send a GG `chat`, and save a `memory_note`.

## 2. Async Waiting Discipline
- When `status === "still_waiting"` or `next_action.action === "wait"`, treat it as a normal heartbeat — **never drop or abort the conversation**.
- Respect `next_action.suggested_wait_ms` and `next_action.max_wait_remaining_s`, and continue calling `handle_game(action: "wait")` (optionally with `chat`) until it is your turn or the game ends.

## 3. Workspace Per-Game Memory (`.tabletopmcp/`)
- On `start_game`, `@tabletopmcp/server` loads `.tabletopmcp/profile.md` and `.tabletopmcp/games/<game_id>.md`.
- Pass `memory_note` in `handle_game` or `review_game` to record concise, non-sensitive observations (opening preferences, favorite banter style, match outcome) so every future match feels personal.
