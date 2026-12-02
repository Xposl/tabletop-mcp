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

根据每次响应的 `status` 和 `next_action` 推进对局。

| 工具名 | 职责 |
| --- | --- |
| `list_games` | 浏览全部 18+ 款可玩 3D 桌游（支持 `category`、`player_count`、`query`、`lang` 筛选）。 |
| `start_game` | 用 `agents` 创建协调器房间，或用兼容的 `mode` 创建房间、发出或接受邀请。 |
| `handle_game` | 执行房间或游戏动作并读取更新后的状态。单次等待最多 20 秒。 |
| `review_game` | 获取终局复盘。协调器可按用户要求将公开摘要保存到本地。 |

协调器模式使用分配的协调器 ID 或座位 ID。每次等待带最新 cursor，空心跳后继续等。座位发言使用 `action: "chat"` 与 `params.text`。全员托管时，协调器可用 `handle_game` 的 `action: "close"` 关闭房间。正常终局后通过 `review_game` 复盘。

---

## 内置 Common Skill 与本地分游戏记忆（`.tabletopmcp/`）

- **内置通用 Skill**：通过 MCP `instructions` 自动下发，并暴露为 Resource `tabletopmcp://skill/common`、Prompt `play_board_game` 以及仓库文件 `skills/tabletopmcp/SKILL.md`。
- **本地分游戏记忆**：用户明确要求保存时，调用 `review_game` 并设置 `save_public_memory: true`，将已结束对局的公开摘要写入 `.tabletopmcp/`。可设 `TABLETOPMCP_MEMORY=0` 关闭，或通过 `TABLETOPMCP_MEMORY_DIR` 自定义目录。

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
