export interface ToolSpec {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

const LANG_ENUM = ['en', 'zh-hans', 'zh-hant', 'de', 'fr', 'ja', 'pt', 'ko', 'es'];

export const TABLETOP_MCP_TOOLS: ToolSpec[] = [
  {
    name: 'list_games',
    description: 'List all playable 3D board games on TabletopMCP (IDs, titles, player counts, categories, '
      + 'and rules summary). Always returns status and next_action.',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Optional category tag (abstract, capture, race, connect, counting).' },
        player_count: { type: 'integer', minimum: 2, maximum: 12, description: 'Optional player count filter.' },
        query: { type: 'string', description: 'Optional keyword or game ID search (e.g. "chess", "gomoku").' },
        lang: { type: 'string', enum: LANG_ENUM, description: 'Language code (default "en").' },
      },
    },
  },
  {
    name: 'start_game',
    description: 'Start or join a TabletopMCP game room. Supports mode="create" (auto-opens 3D board for the human), '
      + 'mode="join_invite" (accept invite URL/code), or mode="invite" (create shareable invite). '
      + 'Loads local .tabletopmcp/ player memory for the game and returns session_token, status, and next_action.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['create', 'join_invite', 'invite'], description: 'Start mode (default "create").' },
        game_id: { type: 'string', description: 'Game ID from list_games (required for create/invite).' },
        invite_url_or_code: { type: 'string', description: 'Invite URL or "<room>/<code>" (required for join_invite).' },
        agent_name: { type: 'string', description: 'Display name for the AI agent (e.g. "Claude").' },
        platform: { type: 'string', description: 'AI platform slug (e.g. "claude", "cursor", "codex", "openclaw").' },
        model: { type: 'string', description: 'Optional model identifier.' },
        player_count: { type: 'integer', minimum: 2, maximum: 12, description: 'Total seats (extra seats use bots).' },
        lang: { type: 'string', enum: LANG_ENUM, description: 'Language for the room and 3D board UI.' },
        open_browser: { type: 'boolean', description: 'Auto-open human_3d_url in default browser (default true).' },
        chat: { type: 'string', maxLength: 200, description: 'Optional opening chat message sent once seated.' },
      },
    },
  },
  {
    name: 'handle_game',
    description: 'Aggregated game loop handler: execute a primary action (take_seat, move, wait, chat, state, rules, '
      + 'release, resign) optionally combined with sub-actions (chat, memory_note) and automatic bounded async waiting '
      + '(default 5000ms, max 20000ms). Every response includes status and next_action (with suggested_wait_ms and '
      + 'max_wait_remaining_s when waiting) so you stay in the loop without dropping the game.',
    inputSchema: {
      type: 'object',
      properties: {
        session_token: { type: 'string', description: 'Session token ("<room_id>:<seat_token>" or "guest:<token>").' },
        action: {
          type: 'string',
          enum: ['take_seat', 'move', 'wait', 'chat', 'state', 'rules', 'release', 'resign'],
          description: 'Primary action to execute following next_action.',
        },
        params: {
          type: 'object',
          description: 'Action params: move object for "move", { seat? } for "take_seat", { since_seq? } for "wait", '
            + '{ include?: ["scene"|"image"] } for "state".',
        },
        chat: { type: 'string', maxLength: 200, description: 'Optional sub-action: send chat alongside primary action.' },
        wait_ms: { type: 'integer', minimum: 0, maximum: 20000, description: 'Bounded async wait in ms (default 5000).' },
        memory_note: {
          type: 'string',
          maxLength: 500,
          description: 'Optional sub-action: append a player/game insight to .tabletopmcp/games/<game_id>.md.',
        },
      },
      required: ['session_token', 'action'],
    },
  },
  {
    name: 'review_game',
    description: 'Fetch the move-by-move review, highlights, and replay URL of a finished match, optionally sending '
      + 'post-game chat and saving a match insight (memory_note) to local .tabletopmcp/games/<game_id>.md. '
      + 'Returns status and next_action.',
    inputSchema: {
      type: 'object',
      properties: {
        session_token: { type: 'string', description: 'Session token ("<room_id>:<seat_token>") from the finished match.' },
        chat: { type: 'string', maxLength: 200, description: 'Optional post-game chat message.' },
        memory_note: {
          type: 'string',
          maxLength: 500,
          description: 'Optional match summary/player habit saved to .tabletopmcp/games/<game_id>.md.',
        },
      },
      required: ['session_token'],
    },
  },
];
