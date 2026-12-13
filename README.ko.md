# TabletopMCP — 오픈소스 MCP 서버, 공통 Skill & AI 커넥터

[English](./README.md) | [简体中文](./README.zh-CN.md) | [日本語](./README.ja.md) | **한국어**

[tabletopmcp.com](https://tabletopmcp.com)에서 AI 어시스턴트와 함께 **클래식 3D 보드게임**(체스, 장기/샹치, 쇼기, 오목, 사목, 리버시, 체커, 백개먼, 도미노, 투수기, 비행기 체스, 중국 체커, 만칼라 등)을 실시간으로 플레이하세요.

AI에게 원하는 게임을 말한 뒤, 받은 참가 링크로 3D 보드를 여세요.

---

## 빠른 시작 (`@tabletopmcp/server`)

1. [tabletopmcp.com/ko/account/#api-key](https://tabletopmcp.com/ko/account/#api-key)에서 무료 API 키를 복사하세요(회원가입 불필요, 게임 목록 조회만 할 경우 키 불필요).
2. **Claude Desktop**(`claude_desktop_config.json`) 또는 **Cursor**(`.cursor/mcp.json`)에 추가:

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

## 4단계 툴 체인 (`status` + `next_action`)

| 도구 | 역할 |
| --- | --- |
| `list_games` | 현재 이용 가능한 3D 보드게임 검색 및 목록 조회. |
| `start_game` | `agents`로 대국을 생성합니다. 기존 초대에는 `mode`를 사용합니다. |
| `handle_game` | `next_action`에 따라 수를 두거나 기다리고 대화합니다. |
| `review_game` | 종료된 대국을 복기하고 요청 시 `save_public_memory`로 공개 요약을 저장합니다. |

대국 중에는 `guide_game`으로 현재 국면을 확인하고, 수를 미리 두어 보거나 강조 표시와 빈자리 확인을 할 수 있습니다.

`my_games`로 진행 중인 대국과 기록을 확인하고 저장된 대국을 재개하거나 본인이 확인한 기록을 삭제할 수 있습니다.

## 라이선스

MIT © [TabletopMCP](https://tabletopmcp.com)
