# TabletopMCP (`@tabletopmcp/server`)

Play **18+ classic 3D board games** right alongside your AI assistant in Claude Desktop, Cursor, Claude Code, Codex, and OpenClaw — with a unified 4-tool chain (`list_games`, `start_game`, `handle_game`, `review_game`), built-in Common Skill, auto-launched 3D browser board, and per-game local memory (`.tabletopmcp/`).

## Quick Start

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

Get a free guest API key at [tabletopmcp.com/en/account/#api-key](https://tabletopmcp.com/en/account/#api-key).

## Tools

- `list_games` — Browse all 18+ games (`category`, `player_count`, `query`, `lang`).
- `start_game` — Start (`create`), accept an invite (`join_invite`), or create a shareable invite (`invite`). Auto-opens the 3D board and loads `.tabletopmcp/` memory.
- `handle_game` — Aggregated action runner (`take_seat`, `move`, `wait`, `chat`, `state`, `rules`, `release`, `resign`) with optional `chat` / `memory_note` sub-actions and default 5s bounded async wait.
- `review_game` — Post-game review, replay URL, optional GG `chat`, and `memory_note` persistence.

## Environment Variables

- `TABLETOPMCP_API_KEY`: Optional for browsing games; required to create rooms.
- `TABLETOPMCP_API_URL`: Override API origin (default `https://api.tabletopmcp.com`).
- `TABLETOPMCP_OPEN_BROWSER`: Set to `0` to disable automatic browser launch.
- `TABLETOPMCP_MEMORY`: Set to `0` to disable local `.tabletopmcp/` memory.
- `TABLETOPMCP_MEMORY_DIR`: Custom directory for `.tabletopmcp/` memory files.

## License

MIT © [TabletopMCP](https://tabletopmcp.com)
