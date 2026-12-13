# TabletopMCP (`@tabletopmcp/server`)

Play classic 3D board games with your AI assistant. The 0.2.0 stdio server connects to the live TabletopMCP catalog.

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

- `list_games` — Discover games, supported player counts, and each game’s `mcp_contract_version`.
- `start_game` — Create a v2 table with `agents`, or use `mode` for legacy rooms and invitations.
- `handle_game` — Follow `next_action` to play, chat or wait. Stop polling a frozen all-autopilot table. Otherwise continue heartbeats with the returned cursor.
- `review_game` — Review a finished game. Set `save_public_memory: true` when the user asks to save its public summary.
- `my_games` (when available on the connected server) — List active games, page through history, resume a save or remove a confirmed history item.
- `guide_game` — Inspect a table, preview a variation, manage highlights or check open seats.
- `read_editor`, `write_editor`, `publish_editor` — Read, update or publish a private Free Mode draft.

## Environment Variables

- `TABLETOPMCP_API_KEY`: Optional for browsing games; required to create rooms.
- `TABLETOPMCP_API_URL`: Override API origin (default `https://api.tabletopmcp.com`).
- `TABLETOPMCP_OPEN_BROWSER`: Set to `0` to disable a configured host browser opener. The CLI returns the player link.
- `TABLETOPMCP_ISOLATED_WORKERS`: Set to `1` when the host provides separately authenticated workers with private tool outputs.
- `TABLETOPMCP_MEMORY`: Set to `0` to disable local `.tabletopmcp/` memory.
- `TABLETOPMCP_MEMORY_DIR`: Custom directory for `.tabletopmcp/` memory files.

## License

MIT © [TabletopMCP](https://tabletopmcp.com)
