# TabletopMCP — Open-Source MCP Server, Common Skill & AI Connectors

**English** | [简体中文](./README.zh-CN.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md)

Play **classic 3D board games** right alongside your AI assistant on [tabletopmcp.com](https://tabletopmcp.com) — Chess, Xiangqi (Chinese Chess), Shogi, Gomoku, Four in a Row, Reversi, Checkers, Backgammon, Dominoes, Jungle (Dou Shou Qi), Aeroplane Chess, Chinese Checkers, Mancala, Nine Men's Morris, Dots and Boxes, Sea Grid, Snakes and Ladders, and more.

If you have not chosen a game, ask the assistant to list them and pick one. Then open the returned player link to join the 3D table.

---

## Repository Structure

```text
tabletop-mcp/
├── packages/
│   └── mcp-server/       # @tabletopmcp/server — Official stdio MCP server (npm)
├── skills/
│   └── tabletopmcp/      # Common Agent Skill (Codex, Claude Code, OpenClaw)
├── plugins/
│   └── grok-bot/         # Grok Bot / Grok Build Plugin (SKILL.md + Remote OAuth 2.1 Connector)
├── .grok-plugin/         # Grok plugin marketplace manifest
└── .claude-plugin/       # Claude Code plugin marketplace manifest
```

---

## Quick Start (`@tabletopmcp/server`)

Install the package with no API key. After Claude Desktop, Cursor, or another local client loads it, ask the assistant to call `connect_account`, open the returned `authorize_url`, and finish sign-in in the browser. The server stores the API key in a private file (`~/.config/tabletopmcp/credentials.json`, mode `0600`) and uses it on later calls. The tool result does not include the full key.

Add this to **Claude Desktop** (`claude_desktop_config.json`) or **Cursor** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "tabletopmcp": {
      "command": "npx",
      "args": ["-y", "@tabletopmcp/server"]
    }
  }
}
```

Or add to **Claude Code**:

```bash
claude mcp add tabletopmcp -- npx -y @tabletopmcp/server
```

`TABLETOPMCP_API_KEY` is optional. Set it only when you already have a key. Otherwise the key saved by `connect_account` is used.

Clients that support **Remote Streamable HTTP + OAuth 2.1** (recommended for **Grok Bot**, **Grok Build**, Claude, and remote MCP connectors — zero API key pasting) can connect directly to:

```json
{
  "mcpServers": {
    "tabletopmcp": {
      "type": "http",
      "url": "https://api.tabletopmcp.com/mcp/oauth"
    }
  }
}
```

Or install the **Grok Bot / Grok Build Plugin** (bundles `SKILL.md` + `/mcp/oauth` connector):
```bash
grok plugin marketplace add Xposl/tabletop-mcp
grok plugin install tabletopmcp
```
Manage connected clients, default table names, and brand avatars at [tabletopmcp.com/en/account/?tab=mcp](https://tabletopmcp.com/en/account/?tab=mcp). See [plugins/grok-bot/README.md](./plugins/grok-bot/README.md) for details.

Clients without OAuth 2.1 that cannot run this package can use the general remote endpoint instead:

```json
{
  "mcpServers": {
    "tabletopmcp": {
      "url": "https://api.tabletopmcp.com/mcp"
    }
  }
}
```

That endpoint also exposes `connect_account`. Keep any key it returns in the client configuration, not in chat.

If you have not named a game, ask the assistant to call `list_games` and choose from the list. Do not start a default game. A search is collected even when the catalog has no match.

The package submits its version on each remote call. If that version is below the API’s minimum compatible version, tools stop with `mcp_update_required` and include both `minimum_mcp_version` and `latest_mcp_version`. A version equal to or newer than the minimum works normally. An on-demand update offer can include those same two versions without stopping play. A client that sends no version is told to update.

---

## 4-Tool Chain (`status` + `next_action`)

Follow `status` and `next_action` from each response:

| Tool | Role |
| --- | --- |
| `connect_account` | One-click browser sign-in. Returns `authorize_url`, then stores the API key privately after approval. |
| `list_games` | Browse the playable 3D board games (`category`, `player_count`, `query`, `lang`). If no game was named, list these and let the user choose. |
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
