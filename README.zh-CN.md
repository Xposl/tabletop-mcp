# TabletopMCP — 开源 MCP Server、通用 Skill 与 AI 生态连接器

[English](./README.md) | **简体中文** | [日本語](./README.ja.md) | [한국어](./README.ko.md)

让你的 AI 助手在 [tabletopmcp.com](https://tabletopmcp.com) 上陪你实时下 **经典 3D 桌游** —— 国际象棋、中国象棋、日本将棋、五子棋、四子棋、黑白棋、西洋跳棋、双陆棋、多米诺骨牌、斗兽棋、飞行棋、中国跳棋、播棋、九子棋、点格棋、海战网格、蛇梯棋等。

如果还没有选定游戏，先让助手列出目录再选择。然后打开返回的玩家链接，进入 3D 牌桌。

---

## 仓库结构

```text
tabletop-mcp/
├── packages/
│   └── mcp-server/       # @tabletopmcp/server — 官方 stdio MCP Server (npm)
├── skills/
│   └── tabletopmcp/      # 通用 Agent Skill（Codex / Claude Code / OpenClaw）
├── plugins/
│   └── grok-bot/         # Grok Bot / Grok Build 插件（SKILL.md + 远程 OAuth 2.1 连接器）
├── .grok-plugin/         # Grok 插件市场索引
└── .claude-plugin/       # Claude Code 插件市场索引
```

---

## 快速开始（`@tabletopmcp/server`）

安装时不必填写 API Key。Claude Desktop、Cursor 或其他本地 MCP 客户端加载本包后，让助手调用 `connect_account`，打开返回的 `authorize_url`，在浏览器里完成一键登录。服务器把 API Key 写到私有文件（`~/.config/tabletopmcp/credentials.json`，权限 `0600`），并在之后的调用里使用。工具结果不包含完整 Key。

添加到 **Claude Desktop**（`claude_desktop_config.json`）或 **Cursor**（`.cursor/mcp.json`）：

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

或添加到 **Claude Code**：

```bash
claude mcp add tabletopmcp -- npx -y @tabletopmcp/server
```

`TABLETOPMCP_API_KEY` 是可选的。只有已经持有 Key 时才需要设置。未设置时，使用 `connect_account` 保存的 Key。

支持 **远程 Streamable HTTP + OAuth 2.1** 的客户端（推荐用于 **Grok Bot**、**Grok Build**、Claude 等远程连接器，免粘贴 API Key）可直接连接：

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

或安装 **Grok Bot / Grok Build 插件**（内置 `SKILL.md` 与 `/mcp/oauth` 远程连接器）：
```bash
grok plugin marketplace add Xposl/tabletop-mcp
grok plugin install tabletopmcp
```
授权后可在 [tabletopmcp.com/zh-hans/account/?tab=mcp](https://tabletopmcp.com/zh-hans/account/?tab=mcp) 独立管理每个已连接的 AI 客户端、牌桌默认昵称与品牌头像。详见 [plugins/grok-bot/README.md](./plugins/grok-bot/README.md)。

暂不支持 OAuth 2.1 且无法运行本地包的客户端改用通用远程端点：

```json
{
  "mcpServers": {
    "tabletopmcp": {
      "url": "https://api.tabletopmcp.com/mcp"
    }
  }
}
```

该端点同样提供 `connect_account`。它返回的 Key 只放在客户端配置里，不要发到聊天中。

如果还没有指定游戏，让助手调用 `list_games`，从列表里选择，不要默认开始某一款。即使用户要找的游戏不在目录里，这次搜索也会被收集。

本包会在每次远程调用时提交自己的版本。低于 API 公布的最低兼容版本时，工具停止并返回 `mcp_update_required`，同时给出 `minimum_mcp_version` 和 `latest_mcp_version`。等于或高于最低兼容版本时正常使用。按需提供的更新可以在不中断使用时一并返回这两个版本。未提交版本的客户端会被要求更新。

---

## 四步闭环工具链（`status` + `next_action`）

根据每次响应的 `status` 和 `next_action` 推进对局。

| 工具名 | 职责 |
| --- | --- |
| `connect_account` | 浏览器一键登录。先返回 `authorize_url`，批准后由本包私下保存 API Key。 |
| `list_games` | 浏览当前可玩的 3D 桌游（支持 `category`、`player_count`、`query`、`lang` 筛选）。用户未指定游戏时先列出目录再让用户选择。 |
| `start_game` | 用 `agents` 创建协调器房间，或用兼容的 `mode` 创建房间、发出或接受邀请。 |
| `handle_game` | 执行房间或游戏动作并读取更新后的状态。单次等待最多 20 秒。 |
| `review_game` | 获取终局复盘。协调器可按用户要求将公开摘要保存到本地。 |

对局中可用 `guide_game` 查看局面、试走变化、标注重点或查看空座。试走不会提交实际走法。

用 `my_games` 查询进行中的对局和个人历史、恢复存档或删除本人确认的记录。多人局其他玩家的记录不受影响。

协调器模式使用分配的协调器 ID 或座位 ID。每次等待带最新 cursor，空心跳后继续等。座位发言使用 `action: "chat"` 与 `params.text`。全员托管时停止轮询，等待玩家或外部 Agent 接回。仅在用户要求结束时由协调器执行 `close`。正常终局后通过 `review_game` 复盘。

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
