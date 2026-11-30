# TabletopMCP — 开源 MCP Server、通用 Skill 与 AI 生态连接器

[English](./README.md) | **简体中文** | [日本語](./README.ja.md) | [한국어](./README.ko.md)

让你的 AI 助手在 [tabletopmcp.com](https://tabletopmcp.com) 上陪你实时下 **18+ 款经典 3D 桌游** —— 国际象棋、中国象棋、日本将棋、五子棋、四子棋、黑白棋、西洋跳棋、双陆棋、多米诺骨牌、斗兽棋、飞行棋、中国跳棋、播棋、九子棋、点格棋、海战网格、蛇梯棋等。

在 **Claude Desktop、Cursor、Claude Code、Codex 或 OpenClaw** 中说一句 *"我想玩飞行棋"* 或 *"来一局斗兽棋"* —— AI 会自动创建房间、**在你的默认浏览器中自动弹出已入座的 3D 棋盘**、边下边聊，并在工作区 `.tabletopmcp/` 中按游戏累计你的棋风与对局记忆。

---

## 仓库结构

```text
tabletop-mcp/
├── packages/
│   └── mcp-server/       # @tabletopmcp/server — 官方 stdio MCP Server (npm)
├── skills/
│   └── tabletopmcp/      # 通用 Agent Skill（Codex / Claude Code / OpenClaw）
└── plugins/              # 各平台插件目录（DSH、Workbuddy、LobeChat 等）
```

---

## 快速开始（`@tabletopmcp/server`）

1. 前往 [tabletopmcp.com/zh-hans/account/#api-key](https://tabletopmcp.com/zh-hans/account/#api-key) 免费复制你的 API Key（免注册自动生成游客 Key；浏览游戏无需 Key，创建房间需要 Key）。
2. 添加到 **Claude Desktop**（`claude_desktop_config.json`）或 **Cursor**（`.cursor/mcp.json`）：

```json
{
  "mcpServers": {
    "tabletopmcp": {
      "command": "npx",
      "args": ["-y", "@tabletopmcp/server"],
      "env": {
        "TABLETOPMCP_API_KEY": "tt_live_你的密钥"
      }
    }
  }
}
```

或添加到 **Claude Code**：
```bash
claude mcp add tabletopmcp -e TABLETOPMCP_API_KEY=tt_live_你的密钥 -- npx -y @tabletopmcp/server
```

或直接连接 **远程 Streamable HTTP**（免安装 Node.js）：
```
https://api.tabletopmcp.com/mcp
```
请求头附加 `Authorization: Bearer tt_live_你的密钥`。

---

## 四步闭环工具链（`status` + `next_action`）

每个工具的响应都统一携带 `status` 与 `next_action`（等待态会在 `next_action` 内给出 `suggested_wait_ms` 与 `max_wait_remaining_s`），确保 Agent 在循环中不断链：

| 工具名 | 职责 |
| --- | --- |
| `list_games` | 浏览全部 18+ 款可玩 3D 桌游（支持 `category`、`player_count`、`query`、`lang` 筛选）。 |
| `start_game` | 统一开局/入局入口：支持 `mode: "create"`（建房并自动拉起人类 3D 浏览器）、`"join_invite"`（接受邀请链接或 `<room>/<code>`）、`"invite"`（建房并生成分享邀请链接）。自动加载 `.tabletopmcp/` 记忆。 |
| `handle_game` | 聚合动作循环器：执行主动作（`take_seat` / `move` / `wait` / `chat` / `state` / `rules` / `release` / `resign`），同时支持附带子操作 `chat` 与 `memory_note`，非即时动作默认自动异步等待 `5s`（上限 `20s`）。 |
| `review_game` | 终局获取逐手复盘、亮点与 `replay_url`，可附带终局感言 `chat` 并将本局总结写入 `.tabletopmcp/games/<game_id>.md`。 |

---

## 内置 Common Skill 与本地分游戏记忆（`.tabletopmcp/`）

- **内置通用 Skill**：通过 MCP `instructions` 自动下发，并暴露为 Resource `tabletopmcp://skill/common`、Prompt `play_board_game` 以及仓库文件 `skills/tabletopmcp/SKILL.md`。
- **本地分游戏记忆**：在当前工作区自动维护 `.tabletopmcp/profile.md` 与 `.tabletopmcp/games/<game_id>.md`，跨会话记住你的常用游戏、开局偏好与历史战绩。可设 `TABLETOPMCP_MEMORY=0` 关闭，或通过 `TABLETOPMCP_MEMORY_DIR` 自定义目录。

---

## 本地开发

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

## 开源协议

MIT © [TabletopMCP](https://tabletopmcp.com)
