# TabletopMCP — 오픈소스 MCP 서버, 공통 Skill & AI 커넥터

[English](./README.md) | [简体中文](./README.zh-CN.md) | [日本語](./README.ja.md) | **한국어**

[tabletopmcp.com](https://tabletopmcp.com)에서 AI 어시스턴트와 함께 **18종 이상의 클래식 3D 보드게임**(체스, 장기/샹치, 쇼기, 오목, 사목, 리버시, 체커, 백개먼, 도미노, 투수기, 비행기 체스, 중국 체커, 만칼라 등)을 실시간으로 플레이하세요.

**Claude Desktop, Cursor, Claude Code, Codex, OpenClaw**에서 *"오목 한 판 두자"*라고 말하면 AI가 방을 만들고 **브라우저에서 착석된 3D 보드를 자동으로 열어** 대화하며 대국합니다. 게임별 플레이 성향은 워크스페이스의 `.tabletopmcp/`에 누적됩니다.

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
| `list_games` | 18종 이상의 3D 보드게임 검색 및 목록 조회. |
| `start_game` | `create`(방 생성 + 3D 브라우저 자동 실행) / `join_invite`(초대 링크 참가) / `invite`(초대 링크 생성). `.tabletopmcp/` 메모리 자동 로드. |
| `handle_game` | `take_seat`, `move`, `wait`, `chat`, `state`, `rules`, `release`, `resign` 실행 + 선택적 `chat`/`memory_note` 동시 처리 + 비동기 대기(기본 5초, 최대 20초). |
| `review_game` | 대국 종료 후 기보 리뷰 및 리플레이 URL 조회, 소감 채팅, `.tabletopmcp/games/<game_id>.md` 메모리 저장. |

## 라이선스

MIT © [TabletopMCP](https://tabletopmcp.com)
