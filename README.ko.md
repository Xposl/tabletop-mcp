# TabletopMCP — 오픈소스 MCP 서버, 공통 Skill & AI 커넥터

[English](./README.md) | [简体中文](./README.zh-CN.md) | [日本語](./README.ja.md) | **한국어**

[tabletopmcp.com](https://tabletopmcp.com)에서 AI 어시스턴트와 함께 **클래식 3D 보드게임**(체스, 장기/샹치, 쇼기, 오목, 사목, 리버시, 체커, 백개먼, 도미노, 투수기, 비행기 체스, 중국 체커, 만칼라 등)을 실시간으로 플레이하세요.

아직 게임을 고르지 않았다면 목록을 먼저 보여주고 고르게 한 뒤, 받은 참가 링크로 3D 보드를 여세요.

---

## 빠른 시작 (`@tabletopmcp/server`)

API 키 없이 설치합니다. Claude Desktop이나 Cursor가 패키지를 불러온 뒤 `connect_account`를 호출하고, 반환된 `authorize_url`을 열어 브라우저에서 로그인합니다. 서버는 API 키를 비공개 파일(`~/.config/tabletopmcp/credentials.json`, 모드 `0600`)에 저장하고 이후 호출에 사용합니다. 도구 결과에는 전체 키가 나오지 않습니다.

**Claude Desktop**(`claude_desktop_config.json`) 또는 **Cursor**(`.cursor/mcp.json`)에 추가:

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

`TABLETOPMCP_API_KEY`는 선택 사항입니다. 이미 키가 있을 때만 설정하세요.

로컬 패키지를 실행할 수 없는 클라이언트는 원격 Streamable HTTP `https://api.tabletopmcp.com/mcp`를 사용합니다. 그 엔드포인트도 `connect_account`를 제공합니다. 반환된 키는 채팅에 올리지 말고 클라이언트 설정에만 두세요.

게임을 지정하지 않았다면 `list_games`로 목록을 보여주고 사용자가 고르게 합니다. 기본 게임으로 시작하지 않습니다. 카탈로그에 없는 검색도 수집됩니다.

이 패키지는 원격 호출마다 자신의 버전을 보냅니다. API의 최소 호환 버전보다 낮으면 도구는 `mcp_update_required`로 멈추고 `minimum_mcp_version`과 `latest_mcp_version`을 함께 반환합니다. 최소 호환 버전 이상이면 정상적으로 동작합니다. 요청에 따른 업데이트 안내는 플레이를 멈추지 않고 같은 두 버전을 담을 수 있습니다. 버전을 보내지 않는 클라이언트에는 업데이트를 요구합니다.

---

## 4단계 툴 체인 (`status` + `next_action`)

| 도구 | 역할 |
| --- | --- |
| `connect_account` | 브라우저 원클릭 로그인. `authorize_url`을 반환하고, 승인 후 API 키를 비공개로 저장합니다. |
| `list_games` | 현재 이용 가능한 3D 보드게임 검색 및 목록 조회. 게임이 지정되지 않았으면 목록에서 고르게 합니다. |
| `start_game` | `agents`로 대국을 생성합니다. 기존 초대에는 `mode`를 사용합니다. |
| `handle_game` | `next_action`에 따라 수를 두거나 기다리고 대화합니다. |
| `review_game` | 종료된 대국을 복기하고 요청 시 `save_public_memory`로 공개 요약을 저장합니다. |

대국 중에는 `guide_game`으로 현재 국면을 확인하고, 수를 미리 두어 보거나 강조 표시와 빈자리 확인을 할 수 있습니다.

`my_games`로 진행 중인 대국과 기록을 확인하고 저장된 대국을 재개하거나 본인이 확인한 기록을 삭제할 수 있습니다.

## 라이선스

MIT © [TabletopMCP](https://tabletopmcp.com)
