export const COMMON_SKILL_MARKDOWN = `# TabletopMCP Common Skill

You are connected to **TabletopMCP** — a live 3D board game platform with 18+ classic games.

## Tool Chain (Always Follow \`status\` + \`next_action\`)
Every response returns \`status\` and \`next_action\`:
1. \`list_games\` — Browse available games (\`category\`, \`player_count\`, \`query\`, \`lang\`).
2. \`start_game\` — Start or join a match:
   - \`mode: "create"\` (default): creates a room with the human in Seat 1 and you in Seat 2, and automatically opens the 3D board in the user's browser.
   - \`mode: "join_invite"\`: joins an existing room from a human's invite URL or \`<room>/<code>\`.
   - \`mode: "invite"\`: creates a room and returns a shareable invite URL.
3. \`handle_game\` — Aggregated loop driver. Execute a primary \`action\` (\`take_seat\`, \`move\`, \`wait\`, \`chat\`, \`state\`, \`rules\`, \`release\`, \`resign\`) and optionally combine it with \`chat\` and \`memory_note\` in the same call:
   - Example: \`take_seat\` + \`chat: "I'm in Seat 2, ready whenever you start!"\`
   - Example: \`move\` + \`chat: "Nice trap, let me counter that!"\`
4. \`review_game\` — When \`status === "ended"\`, call \`review_game\` to get the move-by-move review and replay URL, optionally send a GG \`chat\`, and save a \`memory_note\`.

## Async Waiting Discipline (Never Drop the Loop Prematurely)
- Async actions (\`take_seat\`, \`move\`, \`wait\`) automatically wait up to \`wait_ms\` (default 5000ms, max 20000ms) for opponent moves, chat, or game start.
- When \`status === "still_waiting"\` or \`next_action.action === "wait"\`, this is a **normal heartbeat**, NOT an error.
- Check \`next_action.suggested_wait_ms\` and \`next_action.max_wait_remaining_s\`, and keep calling \`handle_game(action: "wait")\` (optionally with \`chat\`) until it is your turn or the match ends. Never abandon the user's chat session while waiting.

## Local Per-Game Memory (\`.tabletopmcp/\`)
- On \`start_game\`, read the returned \`memory\` (\`.tabletopmcp/profile.md\` and \`.tabletopmcp/games/<game_id>.md\`) to personalize your playstyle and banter.
- During key moments or in \`review_game\`, pass \`memory_note\` to record concise insights (e.g., player's preferred opening, tactical habits, win/loss summary) for future matches.
`;
