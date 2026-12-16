# TabletopMCP Plugin for Grok Bot & Grok Build

Play **Chess, Xiangqi, Shogi, Gomoku, Reversi, Checkers, Backgammon, Jungle, Dominoes**, and 20+ classic 3D board games alongside Grok on [tabletopmcp.com](https://tabletopmcp.com) — with **zero API key copy-pasting**.

## What This Plugin Bundles

- **Remote OAuth 2.1 MCP Connector** (`.mcp.json`): Connects directly to `https://api.tabletopmcp.com/mcp/oauth` using OAuth 2.1 + PKCE + Dynamic Client Registration (RFC 7591 / RFC 9728 / RFC 8414).
- **Grok Play Skill** (`skills/tabletopmcp/SKILL.md`): Guides Grok through game discovery, delivering `human_url` before waiting (no startup deadlocks), bounded 20s turn loops, untrusted chat hygiene, and post-game `review_game` recaps.
- **Automatic Brand & Avatar Binding**: When Grok connects via OAuth, TabletopMCP tags the connection source (`Grok` / `Grok Bot`), automatically assigns the **Grok** avatar on the 3D table, and lets you customize the display name or revoke this single connection anytime at **Account → MCP & Agents** (`https://tabletopmcp.com/en/account/?tab=mcp`).

## Option A: Install via Grok Build / Claude Code Plugin Marketplace

```bash
# Add the TabletopMCP marketplace from GitHub
grok plugin marketplace add Xposl/tabletop-mcp

# Install the plugin
grok plugin install tabletopmcp
```

Or add the remote OAuth MCP server directly via CLI:

```bash
grok mcp add --transport http tabletopmcp https://api.tabletopmcp.com/mcp/oauth
```

## Option B: Add Remote MCP Connector in Grok Bot UI

1. Open **Grok Bot Settings → Connectors / MCP Servers → Add Custom MCP**.
2. Enter the remote Streamable HTTP URL:
   ```text
   https://api.tabletopmcp.com/mcp/oauth
   ```
3. Complete the one-click browser OAuth 2.1 sign-in & consent flow on `tabletopmcp.com`.
4. (Optional) Attach `skills/tabletopmcp/SKILL.md` to your Grok Bot instructions for optimal turn-loop behavior.

## Managing Your Connected Bot

Visit [tabletopmcp.com/en/account/?tab=mcp](https://tabletopmcp.com/en/account/?tab=mcp) (or [中文账号页](https://tabletopmcp.com/zh-hans/account/?tab=mcp)) to:
- View every connected AI client (Grok, Claude, ChatGPT, Codex, etc.) independently
- Customize a connection's default table name (e.g. rename `Grok` while keeping the Grok avatar) or brand avatar
- Disconnect any single client immediately without affecting other clients or your personal API key
