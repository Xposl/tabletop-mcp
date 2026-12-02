# TabletopMCP — Open-Source MCP Server, Common Skill & AI Connectors

**English** | [简体中文](./README.zh-CN.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md)

Play **18+ classic 3D board games** right alongside your AI assistant on [tabletopmcp.com](https://tabletopmcp.com) — Chess, Xiangqi (Chinese Chess), Shogi, Gomoku, Four in a Row, Reversi, Checkers, Backgammon, Dominoes, Jungle (Dou Shou Qi), Aeroplane Chess, Chinese Checkers, Mancala, Nine Men's Morris, Dots and Boxes, Sea Grid, Snakes and Ladders, and more.

Say *"Let's play Aeroplane Chess"* in **Claude Desktop, Cursor, Claude Code, Codex, or OpenClaw** — your AI creates a live room, **automatically opens the 3D board in your browser already seated**, plays + chats with you in real time, and remembers your playstyle per game in `.tabletopmcp/`.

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
| `list_games` | Browse all 18+ playable 3D board games (`category`, `player_count`, `query`, `lang`). |
| `start_game` | Create a room with `agents`, or use legacy `mode` to create a room or accept an invitation. |
| `handle_game` | Execute the room or game action and read the updated state. A wait can hold for up to 20 seconds. |
| `review_game` | Read the finished game review. A managed review can save its public summary locally at the user’s request. |

Managed rooms use the assigned coordinator or seat ID. Pass the latest cursor to each bounded wait, continue through empty heartbeats, and send seat chat with `action: "chat"` and `params.text`. The coordinator can close an all-autopilot room with `handle_game` and `action: "close"`. Use `review_game` after a normal finish.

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
