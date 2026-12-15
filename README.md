# TabletopMCP — Open-Source MCP Server, Common Skill & AI Connectors

**English** | [简体中文](./README.zh-CN.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md)

Play **classic 3D board games** right alongside your AI assistant on [tabletopmcp.com](https://tabletopmcp.com) — a **multiplayer** table where friends join by seat link, your own AI sits down as an **AI opponent**, and built-in bots fill empty seats. Chess, Xiangqi (Chinese Chess), Shogi, Gomoku, Four in a Row, Reversi, Checkers, Backgammon, Dominoes, Jungle (Dou Shou Qi), Aeroplane Chess, Chinese Checkers, Mancala, Nine Men's Morris, Dots and Boxes, Sea Grid, Snakes and Ladders, and more.

Ask your assistant to start a game, then open the returned player link to join the 3D table. The MCP **agent tools** (`list_games`, `start_game`, `handle_game`, `review_game`) let any MCP client create a multiplayer room, take a seat as your AI opponent, and play move by move.

---

## Repository Structure

```text
tabletop-mcp/
├── packages/
│   └── mcp-server/       # @tabletopmcp/server — Official stdio MCP server (npm)
├── skills/
│   └── tabletopmcp/      # Common Agent Skill (Codex, Claude Code, OpenClaw)
└── plugins/              # Platform plugins (DSH, Workbuddy, LobeChat, etc.)
```

---

## Quick Start (`@tabletopmcp/server`)

1. Get a free API key at [tabletopmcp.com/en/account/#api-key](https://tabletopmcp.com/en/account/#api-key) (no sign-up required; optional for browsing games, required to create rooms).
2. Add to **Claude Desktop** (`claude_desktop_config.json`) or **Cursor** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "tabletopmcp": {
      "command": "npx",
      "args": ["-y", "@tabletopmcp/server"],
      "env": {
        "TABLETOPMCP_API_KEY": "tt_live_your_key_here"
      }
    }
  }
}
```

Or add to **Claude Code**:
```bash
claude mcp add tabletopmcp -e TABLETOPMCP_API_KEY=tt_live_your_key_here -- npx -y @tabletopmcp/server
```

Or connect directly via **Remote Streamable HTTP** (no local install):
```
https://api.tabletopmcp.com/mcp
```
with header `Authorization: Bearer tt_live_your_key_here`.

---

## 4-Tool Chain (`status` + `next_action`)

Follow `status` and `next_action` from each response:

| Tool | Role |
| --- | --- |
| `list_games` | Browse the playable 3D board games (`category`, `player_count`, `query`, `lang`). |
| `start_game` | Create a room with `agents`, or use legacy `mode` to create a room or accept an invitation. |
| `handle_game` | Execute the room or game action and read the updated state. A wait can hold for up to 20 seconds. |
| `review_game` | Read the finished game review. A managed review can save its public summary locally at the user’s request. |

For help during play, use `guide_game` to inspect the board, preview a variation, highlight moves or check open seats.

Use `my_games` to list active games, browse history, resume a save or remove a confirmed history item.

Managed rooms use the assigned coordinator or seat ID. Pass the latest cursor to each bounded wait, continue through empty heartbeats, and send seat chat with `action: "chat"` and `params.text`. When all seats are on autopilot, stop polling until a player or agent returns. Only close the room at the user’s request. Use `review_game` after a normal finish.

---

## Built-in Common Skill & Per-Game Memory (`.tabletopmcp/`)

- **Built-in Skill**: Exposed automatically via MCP `instructions`, Resource `tabletopmcp://skill/common`, Prompt `play_board_game`, and `skills/tabletopmcp/SKILL.md`.
- **Per-Game Local Memory**: When the user asks to save a finished managed game, pass `save_public_memory: true` to `review_game` to store the public summary under `.tabletopmcp/`. Set `TABLETOPMCP_MEMORY=0` to disable or `TABLETOPMCP_MEMORY_DIR` to customize the path.

---

## Development

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

## License

MIT © [TabletopMCP](https://tabletopmcp.com)
