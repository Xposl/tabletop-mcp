# TabletopMCP — オープンソース MCP サーバー・共通 Skill・AI コネクター

[English](./README.md) | [简体中文](./README.zh-CN.md) | **日本語** | [한국어](./README.ko.md)

[tabletopmcp.com](https://tabletopmcp.com) で AI アシスタントと一緒に **定番 3D ボードゲーム**（将棋、チェス、シャンチー、五目並べ、四目並べ、リバーシ、チェッカー、バックギャモン、ドミノ、闘獣棋、飛行棋、ダイヤモンドゲーム、マンカラなど）をリアルタイムにプレイできます。

AI に遊びたいゲームを伝え、返された参加リンクから 3D ボードを開きます。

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
| `list_games` | 現在遊べる 3D ボードゲームを検索・一覧表示。 |
| `start_game` | `agents` で対局を作成。従来の招待には `mode` を使用。 |
| `handle_game` | `next_action` に従って着手・待機・チャット。 |
| `review_game` | 終局後に振り返りを取得。希望する場合は `save_public_memory` で公開要約を保存。 |

対局中は `guide_game` で局面を確認し、変化を試したり、注目するマスや空席を確認したりできます。

`my_games` では進行中の対局と履歴の確認、再開、本人が確認した記録の削除ができます。

## ライセンス

MIT © [TabletopMCP](https://tabletopmcp.com)
