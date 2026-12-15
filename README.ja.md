# TabletopMCP — オープンソース MCP サーバー・共通 Skill・AI コネクター

[English](./README.md) | [简体中文](./README.zh-CN.md) | **日本語** | [한국어](./README.ko.md)

[tabletopmcp.com](https://tabletopmcp.com) で AI アシスタントと一緒に **定番 3D ボードゲーム**（将棋、チェス、シャンチー、五目並べ、四目並べ、リバーシ、チェッカー、バックギャモン、ドミノ、闘獣棋、飛行棋、ダイヤモンドゲーム、マンカラなど）をリアルタイムにプレイできます。

遊びたいゲームがまだ決まっていなければ、まず一覧から選んでもらいます。その後、返された参加リンクから 3D ボードを開きます。

---

## クイックスタート（`@tabletopmcp/server`）

API キーを書かずにインストールします。Claude Desktop や Cursor がパッケージを読み込んだら、`connect_account` を呼び、返された `authorize_url` を開いてブラウザでログインします。サーバーは API キーを非公開ファイル（`~/.config/tabletopmcp/credentials.json`、モード `0600`）に保存し、以降の呼び出しで使います。ツール結果に完全なキーは含まれません。

**Claude Desktop**（`claude_desktop_config.json`）または **Cursor**（`.cursor/mcp.json`）に追加：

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

`TABLETOPMCP_API_KEY` は任意です。すでにキーがあるときだけ設定します。

ローカルパッケージを実行できないクライアントは、リモート Streamable HTTP `https://api.tabletopmcp.com/mcp` を使います。そちらも `connect_account` を提供します。返されたキーはチャットに出さず、クライアント設定にだけ置きます。

ゲームが指定されていなければ `list_games` で一覧を出し、ユーザーに選ばせます。既定の一作で始めません。カタログに無い検索も収集されます。

このパッケージはリモート呼び出しごとに自分のバージョンを送ります。API の最低互換バージョンより古い場合、ツールは `mcp_update_required` で停止し、`minimum_mcp_version` と `latest_mcp_version` の両方を返します。最低互換バージョン以上なら通常どおり動作します。求めに応じた更新案内も、プレイを止めずにこの 2 つのバージョンを返せます。バージョンを送らないクライアントには更新を求めます。

---

## 4ステップ・ツールチェーン（`status` + `next_action`）

| ツール | 役割 |
| --- | --- |
| `connect_account` | ブラウザでのワンクリックログイン。`authorize_url` を返し、承認後に API キーを非公開で保存します。 |
| `list_games` | 現在遊べる 3D ボードゲームを検索・一覧表示。ゲーム未指定なら一覧から選ばせます。 |
| `start_game` | `agents` で対局を作成。従来の招待には `mode` を使用。 |
| `handle_game` | `next_action` に従って着手・待機・チャット。 |
| `review_game` | 終局後に振り返りを取得。希望する場合は `save_public_memory` で公開要約を保存。 |

対局中は `guide_game` で局面を確認し、変化を試したり、注目するマスや空席を確認したりできます。

`my_games` では進行中の対局と履歴の確認、再開、本人が確認した記録の削除ができます。

## ライセンス

MIT © [TabletopMCP](https://tabletopmcp.com)
