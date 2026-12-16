# TabletopMCP (`@tabletopmcp/server`)

Play classic 3D board games with your AI assistant. This stdio server connects to the live TabletopMCP catalog.

## Quick Start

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

No API key is required in the config. Call `connect_account`, open the returned `authorize_url`, and finish sign-in in the browser. The server stores the key privately at `~/.config/tabletopmcp/credentials.json` (mode `0600`) and does not return the full key.

If the user has not named a game, call `list_games` and let them choose. Do not default to one game. A `query` is collected even when nothing matches.

Clients that support remote OAuth 2.1 MCP (such as Grok Bot, Grok Build, or remote connectors) can connect directly to `https://api.tabletopmcp.com/mcp/oauth` with zero API key setup. Clients without OAuth 2.1 can use `https://api.tabletopmcp.com/mcp`, which also exposes `connect_account`.

## Version

Each remote call sends this package’s version in `X-TabletopMCP-Version`. If it is below the minimum compatible version advertised by the API, tool calls stop with `mcp_update_required` and include both `minimum_mcp_version` and `latest_mcp_version`. A version equal to or newer than the minimum works normally. When the API offers an update on demand (`mcp_update: "available"`, or the `X-TabletopMCP-Update: available` header), a successful response includes those same two versions. A client that submits no version is told to update.

## Tools

- `connect_account` — Browser sign-in. Returns `authorize_url`, then stores the API key privately.
- `list_games` — Discover games, supported player counts, and each game’s `mcp_contract_version`. Pass `query` for what the user asked to play.
- `start_game` — Create a v2 table with `agents`, or use `mode` for legacy rooms and invitations.
- `handle_game` — Follow `next_action` to play, chat or wait. Stop polling a frozen all-autopilot table. Otherwise continue heartbeats with the returned cursor.
- `review_game` — Review a finished game. Set `save_public_memory: true` when the user asks to save its public summary.
- `my_games` (when available on the connected server) — List active games, page through history, resume a save or remove a confirmed history item.
- `guide_game` — Inspect a table, preview a variation, manage highlights or check open seats.
- `read_editor`, `write_editor`, `publish_editor` — Read, update or publish a private Free Mode draft.

## Environment Variables

- `TABLETOPMCP_API_KEY`: Optional. When unset, the server uses the key saved by `connect_account`.
- `TABLETOPMCP_CREDENTIALS_PATH`: Override the private credentials file. The default is `~/.config/tabletopmcp/credentials.json` (`XDG_CONFIG_HOME` when set).
- `TABLETOPMCP_API_URL`: Override API origin (default `https://api.tabletopmcp.com`).
- `TABLETOPMCP_OPEN_BROWSER`: Set to `0` to disable a configured host browser opener. The CLI returns the player link.
- `TABLETOPMCP_ISOLATED_WORKERS`: Set to `1` when the host provides separately authenticated workers with private tool outputs.
- `TABLETOPMCP_MEMORY`: Set to `0` to disable local `.tabletopmcp/` memory.
- `TABLETOPMCP_MEMORY_DIR`: Custom directory for `.tabletopmcp/` memory files.

## License

MIT © [TabletopMCP](https://tabletopmcp.com)
