# TabletopMCP — オープンソース MCP サーバー・共通 Skill・AI コネクター

[English](./README.md) | [简体中文](./README.zh-CN.md) | **日本語** | [한국어](./README.ko.md)

[tabletopmcp.com](https://tabletopmcp.com) で AI アシスタントと一緒に **18種類以上の定番 3D ボードゲーム**（将棋、チェス、シャンチー、五目並べ、四目並べ、リバーシ、チェッカー、バックギャモン、ドミノ、闘獣棋、飛行棋、ダイヤモンドゲーム、マンカラなど）をリアルタイムにプレイできます。

**Claude Desktop / Cursor / Claude Code / Codex / OpenClaw** で *「五目並べしよう」* と伝えるだけで、AI がルームを作成し、**あなたのブラウザで着席済みの 3D ボードを自動で開いて**、チャットしながら対局します。対局傾向はワークスペースの `.tabletopmcp/` にゲーム別に蓄積されます。

---

## クイックスタート（`@tabletopmcp/server`）

1. [tabletopmcp.com/ja/account/#api-key](https://tabletopmcp.com/ja/account/#api-key) で無料 API キーを取得します（登録不要・ゲーム一覧取得のみならキー不要）。
2. **Claude Desktop**（`claude_desktop_config.json`）または **Cursor**（`.cursor/mcp.json`）に追加：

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

---

## 4ステップ・ツールチェーン（`status` + `next_action`）

| ツール | 役割 |
| --- | --- |
| `list_games` | 18種類以上の 3D ボードゲームを検索・一覧表示。 |
| `start_game` | `create`（ルーム作成＋3Dブラウザ自動起動）/ `join_invite`（招待リンク参加）/ `invite`（招待リンク発行）。`.tabletopmcp/` の記憶を自動読み込み。 |
| `handle_game` | `take_seat` / `move` / `wait` / `chat` / `state` / `rules` / `release` / `resign` に `chat`・`memory_note` を同時実行。非同期待機（デフォルト 5 秒・最大 20 秒）内蔵。 |
| `review_game` | 終局後の棋譜レビュー・リプレイ URL 取得、感想戦チャット、`.tabletopmcp/games/<game_id>.md` への記憶保存。 |

## ライセンス

MIT © [TabletopMCP](https://tabletopmcp.com)
