# TabletopMCP 调度接口 v2 设计草案

评审基线为 `809c912`。目标是让用户用自己的账号开桌，自己在网页执棋，Codex 负责一个 AI 席，或协调多个独立 AI 席。本文的 `/mcp/v2`、授权绑定及工具字段是待实现的契约。同步更新的 Skill 可以先给 v1 使用。

游戏核心统一实现 `list_games`、`start_game`、`review_game`。每款游戏的 package 自带后端模块，独立实现 `handle_game` 的对局逻辑并计算完整的 `next_action`。`api/src/modules/mcp/` 暴露四个工具并转发请求。Codex 宿主负责创建子 Agent。

## 入口与身份

| 入口 | 身份取得 | 可见与可做 |
|---|---|---|
| 网站邀请 AI，无 JS HTML | 房主向指定 AI 分发单席邀请，沿用 HTML 表单流程 | 该席的页面与动作 |
| 网站邀请 AI，直接 HTTP | 同样的一对一邀请，沿用现有 API | 该席的投影与操作 |
| MCP 调度 | 账号认证开房，服务端签发本局能力，宿主绑定执行者 | 四工具控制大厅、执行席位回合及读取公开复盘 |

三种适配器在服务端汇合到同一房间引擎和按 viewer 投影的规则。每次入口请求先解析凭证的来源、用途、房间和主体，再调用引擎。v2 房间带持久化的 `access_policy=mcp_v2`，HTML、直调、旧 MCP 工具、WebSocket、场景图、回放及 `/me` 同样检查该策略。旧邀请不能兑换 v2 执棋权；`/me` 只列公开房间、席位标签与本人的人席入口，不返回代理的能力。

房主取自已验证 MCP key 对应的用户 ID；服务端忽略客户端自报的 owner。用户昵称属于人席。AI 的 `name/platform/model` 在建桌事务中写入 seat profile，加入大厅、刷新、重连都读同一个值。默认单席名 Codex，多席可用 Codex A/B/C 区分；平台和模型表示展示信息，不能证明身份。网页标出房主及席位类型；共同房间 URL 只打开大厅。未登录先登录或旁观；首位访客无隐式占席权。本人打开也须显式入座、就绪。好友邀请单次认领，认领后绑定账号；指定账号的邀请仅对该账号有效。

## 凭证与视图

公开 room ID、top UUID 和每席 UUID 都是定位符；生成独立随机 UUID，不能由顶层值推导。授权还需要服务端验证的、与调用主体绑定的凭据。用户 key 只用于建桌或恢复本人协调身份。随机 UUID 如果单独就能授权，仍是可转交的 bearer，父代理拿到三个即拥有三个席位。

| 主体 | 允许的实时数据 | 写操作 | 终局 |
|---|---|---|---|
| 人类房主浏览器 | 大厅、经登录绑定的自己人席视图 | 人席入座、就绪、行棋，房主开始 | 公开复盘 |
| 主 Agent，协调身份 | 席位名、是否绑定/就绪、公开轮次与终局标记 | 申请绑定、按约定开局、撤销绑定 | `review_game(top_id)` |
| AI 执棋主体 | 公共盘面、本席私有数据、本席可用动作 | 仅本席就绪、行棋、离席 | 结束并上报公开状态 |
| 观众/通用链接 | 观战投影 | 无 | 按游戏规则公开的记录 |
| 游戏引擎 | 完整状态、牌堆顺序及随机种子 | 裁决、按请求主体投影 | 输出经允许公开的字段 |

单 AI 时同一个主 Agent 可持有各自绑定的协调和执棋能力；多 AI 时主 Agent 只有协调权。服务端不接受调用参数中的 `viewer`、`seat` 或自报角色来扩大投影。合法动作只给当前有权行动的席位。公开事件、等待结果、错误、图片和重放分别走相同的可见性检查。

## MCP 接口

新增独立的 Streamable HTTP 端点 `POST /mcp/v2`，沿用 MCP 的 initialize、tools/list 和 tools/call。v2 目录只注册以下四项。部署时同时保留旧 `/mcp`，不在旧 schema 上悄悄忽略 `agents`。各请求使用 JSON 对象，未声明字段拒绝；UUID 在以下例子中使用占位符。除授权失败外，响应公共字段为 `status`、`next_action:{action}`，对象字段按调用主体投影；等待额外返回 `cursor`。无后续动作返回 `next_action.action=stop`。

| 工具 | 请求 | 成功结果 |
|---|---|---|
| `list_games` | 可选 `query, category, player_count, lang` | `games[]` 给出 `game_id, player_counts[], visibility`；`capabilities` 给出 `contract_version:2, isolation_modes[], browser_modes[]`。服务端能力与本次宿主实际可用能力取交集 |
| `start_game` | `mode=create, request_id, game_id, player_count, seats[], agents[]`，可选 `lang, open_browser`（v2 默认 false） | `status=lobby, room_id, top_id, assignments[], human_url`。assignment 为 `{ref,seat_index,seat_id}`；人席入口是需登录的普通地址。返回协调主体绑定的句柄。v2 仅接受 create；原单席 `join_invite`、`invite` 继续由旧入口处理 |
| `handle_game` | `id, action`；可选 `kind, params, cursor, wait_ms`；写操作必传 `request_id`，落子另传 `expected_revision` | 协调句柄返回 `public_progress`，席位句柄返回 `view, revision` 以及轮到自己时的 `legal_actions`；成功写入返回已提交的 revision，`next_action` 只建议本角色可做的操作 |
| `review_game` | `id=top_id`，可选 `save_public_memory`（默认 false） | 仅 `ended` 返回 `status=ended, result, public_moves[], public_memory`；可选账号可访问的 `replay_url` 仅用于展示。服务端输出稳定公开摘要供本地白名单写入 |

`seats[]` 按座号从 0 排序，每项 `kind` 为 `owner_human / friend / agent / bot`，agent 项必须带 `ref`。`agents[]` 每项 `ref,name,platform` 必填，`model` 可选。限定一个 owner_human，每个 ref 唯一且恰好被一个席位引用；校验总席数与目录支持集合一致。禁止自动补 bot、替用户决定人数、以重复昵称作为身份索引。参数不完整返回 `invalid_lineup`，附合法人数，无建桌副作用。

四人多米诺示例，假设用户已选定自己加三个 AI：

```json
{"mode":"create","request_id":"<creation-uuid>","game_id":"dominoes","player_count":4,"seats":[{"kind":"owner_human"},{"kind":"agent","ref":"a"},{"kind":"agent","ref":"b"},{"kind":"agent","ref":"c"}],"agents":[{"ref":"a","name":"Codex A","platform":"codex"},{"ref":"b","name":"Codex B","platform":"codex"},{"ref":"c","name":"Codex C","platform":"codex"}],"open_browser":false}
```

### 入座、开始与回合

1. 服务端在一个事务内保存房主、排座、各独立定位符和建桌幂等记录。创建完成进入 lobby；直到全部就绪并收到 start 才发牌。房主的人席在此时是预留席。
2. 单 AI 直接绑定当前执行者。多 AI 桌先检查可信宿主支持“一席一执行主体”，再创建三个空上下文的 worker。父代理只传公开 `seat_id` 和游戏任务。宿主从独立通道为每个 worker 安装只限该席的凭据。`handle_game(top_id,bind,{ref,worker_attestation})` 的证明须由宿主签发，绑定房间、席位、唯一 worker 身份、一次性挑战和失效时间。挑战由宿主经认证的绑定服务获取；服务端核销挑战，实际执棋调用由宿主附上该 worker 的持钥证明。响应只含绑定状态。禁止父代理自行指定公钥或直接兑换。一个主体不能同时绑定两个席位。
3. 宿主为用户导航到 `human_url`，网页以独立人的登录会话显式入座和就绪。首选仅用户可操作的内置浏览器；若宿主可让代理读 DOM、截图、cookie 或网络响应，则把入口交给用户在独立会话打开。受限 worker 无访问人席浏览器、共享 key、父会话、其他 worker 日志或文件的能力。
4. Worker 用 `handle_game` 调用 `take_seat`、`ready`。父代理用 `state/wait` 查询公开进度。全部就绪后 `next_action=start`，按用户约定由协调者调用 `handle_game(top_id,start)` 或由房主手动开始。并发开始只发一次牌；离席取消对应 ready。
5. `running` 中，执棋席从本席 `next_action.options` 选择游戏操作，原样回传动作名和参数；大厅可 `release`。`wait_ms` 为 0–20000，默认 5000；游标绑定主体和房间，每个可见事件推进，心跳返回 `still_waiting`。协调者只收到公共进度。强隔离隐藏信息桌禁用 AI 自由文本聊天与自由文本 worker 回报，宿主只往上游转发 `ready/playing/ended/disconnected`。
6. 引擎确定结束，进入 `ended`，停止执棋，协调者读公开复盘。取消未开桌进入 `cancelled`，不会生成比赛记录。UI 或工具中断后先读状态；正在运行的桌继续使用游戏既有回合超时规则。

典型工具参数如下（每行一次独立调用，示意值均不能授权）：

```jsonl
{"id":"<top>","action":"state"}
{"id":"<seat-a>","action":"ready","request_id":"<ready-request>"}
{"id":"<top>","action":"start","request_id":"<start-request>"}
{"id":"<seat-a>","action":"wait","cursor":"<seat-cursor>","wait_ms":5000}
{"id":"<top>","save_public_memory":true}
```

### 动作分派与能力发现

**每款游戏的 package 是局内动作的唯一规则来源。** 包通过 `actions` / `actionSchema` 描述操作，通过 `legalActions(state, seat)` 计算当前席位的候选，通过 `actionNameOf` 取得每个候选的调用名，最终由引擎 `apply` 裁决。`move` 是引擎对未声明命名动作的包提供的默认名。比如多米诺包的 payload 区分 `play`、`draw`、`pass`；以后新增动作，只在对应游戏包维护算法、参数和测试。

v2 的四个工具按以下职责落地：

| 工具 | 负责实现的一层 |
|---|---|
| `list_games` | 核心读取已注册游戏包的目录及元数据。 |
| `start_game` | 核心创建房间、绑定所选游戏包、预留席位。全部就绪并确认开始后，核心调用该包的 `init` 初始化局面。 |
| `handle_game` | 每个游戏包提供自己的 `handleGame(context, request)` 出口。核心从已认证句柄解析房间、绑定的包和调用身份，将请求交给该出口。 |
| `review_game` | 核心检查终局与复盘权限，读取本局已提交的结果和公开事件。胜负、计分以及允许揭示的游戏信息来自该包。 |

### 主项目 SDK 的约束位置

截至 2026-11-30，主项目 `packages/engine-core/src/package.ts` 的 `GamePackage` 已有 `id`、`engine`、`renderers`、可选 `scene` 和 `challenges`。`definePackage` 校验包 ID 和引擎。`api/src/modules/catalog/static-game-source.ts` 注册这些包，从 manifest 校验支持人数，并把引擎与渲染入口装入 `GameEntry`。当前 SDK 尚无包级 `handleGame` 字段。

v2 拟由该 SDK 声明可选的 `GamePackage.server.handleGame` 及其请求、授权视图和响应类型。各游戏包从 `definePackage` 导出实现；是否拆成 `src/server.ts` 由包自行决定。主项目目录从已注册实现推导支持能力。主项目的 SDK 契约测试覆盖旧包仍可注册、有处理器的包可发现、本席选项只使用授权视图；游戏专属阶段和选项顺序由包测试覆盖。MCP 适配器只透传服务端结果，Skill 只指导 Agent 使用返回的选项。

**后端模块随游戏包交付，但必须复用主代码已有的 `GameEngine` 契约。** 以 `games/dominoes` 为例，`src/engine.ts` 已维护 `actions`、`actionSchema`、`legalActions`、`apply`、`botAction` 和可选的 `actionName`。MCP 不再要求每个包另写一套平行的 `handleGame` 状态机。需要新增的只是一个薄的包适配层，读取 `RoomStateView`，把包已经计算出的候选动作和房间状态映射成 MCP 的 `next_action`，然后使用房间现有的 `submit(seat, controllerId, action, {name})` 提交。

| 主代码接口 | MCP/包层的用途 |
|---|---|
| `GameEngine.actions` / `actionSchema` | 校验游戏动作和命名动作 |
| `legalActions(state, seat)` | 计算本席当前可选动作，填充席位投影 |
| `actionNameOf(engine, state, seat, action)` | 确定动作名，兼容默认 `move` |
| `Room.submit(..., {name})` | 统一执行权限、schema、并发、记录和提交 |
| `RoomStateView.legalActions` | 对已认证席位公开当前合法动作 |
| `botAction(state, seat)` | 站内 Bot 的选招策略，由游戏包维护 |
| `view(state, viewer)` / `viewLevel` | 按席位生成私有或公开视图 |

包层只负责把这些已有结果组织成当前工具需要的 `next_action`，不得复制动作校验、重放、计时、日志或房间权限。核心 `list_games`、`start_game`、`review_game` 继续读取注册表、创建房间和读取终局数据。`handle_game` 作为 MCP 出口按 `game_id` 找到对应包和房间，把游戏动作交给统一的 Room 提交路径。

**站内机器人的选招策略由各游戏包维护。** 房间核心负责调度回合，调用当前包的 `botAction(state, seat)` 并通过同一个 `computeMove` / 记录流程提交。游戏包负责候选动作的评估、取舍和策略测试。隐藏信息游戏的策略只能依据本席可见的信息决策；包内实现和测试须守住这一边界。对 `kind:"agent"` 的席位，外部 Agent 从本席 `RoomStateView.legalActions` 和包层 `next_action` 选择动作。

`handleGame` 是拟新增的包契约。它在房间事务内使用已有引擎接口或房间公共操作（如就绪、等待），并按同一版本的状态和调用者身份返回 `{status, next_action, ...}`。**包计算完整的 `next_action`**，包括何时等待、请求选择、继续本席的下一阶段或结束，以及选项的名称、参数和次序。读取状态、提交动作和长轮询唤醒都走同一出口。游戏选项携带 `kind:"game"`、`action` 和 `params`；大厅与房间控制使用 `kind:"room"`。协调者只得到公共进度及自身可调用的下一步。

核心提供鉴权、提交、游标和等待机制，校验返回对象的结构和可见性；MCP 原样传递通过校验的 `next_action`。核心可在认证或并发检查失败时直接返回协议错误。包未实现该出口时，目录不宣告该游戏支持 v2 对局。现有的 `chainStepFromHandler` 会把 `your_turn` 等状态转换成固定的 `move/wait/review_game`；迁移时仅旧入口保留该转换。

| `handle_game` 调用者 | lobby | running | ended/cancelled |
|---|---|---|---|
| top | `state, wait, bind, revoke, start, cancel` | `state, wait, bind, revoke`（仅故障恢复可换绑定） | `state`，结束后引导 `review_game` |
| seat | `state, rules, take_seat, ready, release, wait` | `state, rules, wait, resign` 及本席游戏包提供的操作 | 停止执棋 |

`take_seat/ready/release/start/cancel/resign` 按句柄定位，无需附加席号；`revoke.params={ref}`。`bind` 只接受服务端配置的宿主签名者；创建前由宿主以受信连接证明其支持模式，未认证宿主只得到 `single_agent`。返回的 `isolation_modes` 枚举为 `single_agent`、`bound_workers`；两个以上 AI 必须支持后者。认证连接与 MCP 工具目录分开：worker 连接只获准调用席位动作，无法发起建桌、绑定、复盘或取得账号 key。绑定失败时保持 lobby、不发牌；可重试绑定或取消。

例如三席都绑定后协调者的 `wait` 可返回 `{"status":"lobby","public_progress":{"ready_count":4,"player_count":4},"cursor":"<public-cursor>","next_action":{"action":"start"}}`。调用 `review_game` 后协调者得到 `{"status":"ended","result":{"winner_seats":[2]},"public_moves":[],"public_memory":{"game_id":"dominoes","winner_seats":[2],"public_turn_count":0},"next_action":{"action":"stop"}}`（仅示意结构）。公共 progress 的 revision 与 cursor 按公开投影变化推进，避免暴露私有事件次数。

### 一致性与恢复

写请求按主体、房间、动作、request_id 去重；创建在房间产生前按账号和 request_id 去重，同 key 不同请求体报 `idempotency_conflict`。同一写入、事件和幂等结果原子提交，先判重再校验 revision；重试原请求不会再开桌或落子。服务端将席位授权、阶段、轮次和 revision 放进同一提交条件。冲突回 `stale_revision`，仅本人重读投影后决定下一步。协调者不能借重新绑定已有席位读取历史私牌。

凭据保存于可信宿主的独立密钥库，服务端记录主体、scope、到期时间和绑定版本。掉线重连用原主体续期。重启协调者可经账号恢复本人的 top 句柄和公开分配状态；重建 worker 需可信宿主证明新独立主体并原子撤销旧版本，只回当前本席投影。终局撤销 live 权限，协调复盘走独立读权限。撤销/到期立即终止待返回的长轮询，重新绑定后旧游标失效。

业务失败使用 MCP `isError:true` 加 `{error:{code,retryable},next_action}`；错误正文不含凭证、隐藏状态或其他主体信息。`auth_required` 提示正确账号登录；`scope_denied` 停止；`binding_expired` 走主体恢复；`isolation_unavailable` 在建桌前重新商定阵容；`seat_taken` 刷新大厅；`not_ready/invalid_phase/not_your_turn/stale_revision` 按可见状态重新决策；临时断线用原 request_id 重试。终局前复盘返回 `not_ended`，无部分历史。

## 复盘落盘与可观测性

只有终局 `review_game` 成功且开启保存时，本地适配器才可从结构化 `public_memory` 选择 `game_id`（目录白名单）、结果枚举、公开席位序号、公开回合数及按游戏规则允许的揭示，生成 `.tabletopmcp/games/<game_id>.md`。保存动作按公开内容摘要去重，原子更新；保存失败仍返回比赛结果和 `memory_saved:false`。摒弃任意模型文本、聊天、房间定位符、所有 UUID、凭证和链接。对局前和进行中均不创建目录，不写 session 映射。旧 profile/history 不自动加载、迁移或删除。应用日志只保留工具名、角色、耗时、结果码；私有 tool result、参数、请求头和登录地址禁止进入共享跟踪。宿主无法约束的 transcript、兄弟会话或共享文件意味着当前宿主不能宣告强隔离。

## Codex 安装与更新

首选入口是 npm 包 `@tabletopmcp/server`，配置里不必预先填写 API key。连接后调用 `connect_account`，打开返回的 `authorize_url` 完成登录。包私下保存返回的 key，并在后续调用中使用，不打印完整 key。用户未指定游戏时先 `list_games` 再让用户选择。包在每次远程调用中提交自己的版本（`X-TabletopMCP-Version`）。低于服务端维持的最低兼容版本时必须更新，响应同时给出 `latest_mcp_version` 与 `minimum_mcp_version`；等于或高于最低兼容版本时正常使用。未提交版本的旧客户端由服务端要求更新。

不能运行本地包的客户端继续使用远程 Streamable HTTP。不要把 key 写入仓库。`TABLETOPMCP_API_KEY` 只在已经持有 key 时才需要。

```toml
[mcp_servers.tabletopmcp]
url = "https://api.tabletopmcp.com/mcp"
enabled_tools = ["connect_account", "list_games", "start_game", "handle_game", "review_game"]
```

一键分发的目标产物是 Codex 插件，打包 Skill 和同一远程 MCP 配置。发布渠道、用户授权和插件安装体验需在目标 Codex 客户端实测。工具运行逻辑随远端发布；客户端重新连接时核对契约版本。插件内 Skill 按版本发布，服务端 initialize 指引和 resource/prompt 与之保持一致，版本不匹配只走双方支持的动作。插件自动更新时机未验证。普通 Codex 子代理可创建多个上下文；非导出凭证、限制跨席工具和人席浏览器需要另外验证。这里的官方依据是 Codex 的 [MCP 配置与插件提供的服务器](https://developers.openai.com/codex/mcp/) 和 [插件说明](https://developers.openai.com/codex/plugins/)。

## 迁移与验收

1. 保持 v1 `session_token` 合约。当前本地代理注册四工具，现有远程连接还展示三个旧入口。`tools.ts`、`server.ts`、`memory.ts`、`browser.ts` 分别负责 schema、代理增强、存储、系统浏览器。相邻服务端的 `mcp-tools.ts` 建桌、rooms facade 的 `/me`、Web 入座和引擎 viewer 投影是 v2 对接点。同步 Skill 可先改善自报身份和笔记行为；v1 本地测试仍验证旧自动 history 写入。严格模式先关闭旧 memory。
2. 在现有 MCP 模块内实现 v2 入口，接入统一房间访问策略、就绪/绑定事务、人席账号入口与公开复盘投影；客户端 `tools/list` 对齐后才启用 `agents[]`。先上线单 AI，再按宿主开放强隔离多席。旧客户端请求不支持的阵容应明确报错。回滚关闭新建 v2 房间，已有局继续固定版本至结束。
3. 在隔离测试环境用合成手牌跑以下验收，分别覆盖 HTTP/MCP 和网页正常入口；未实现的用例是发布条件。

| 场景 | 验收结果 |
|---|---|
| 同一通用链接分别由游客、另一登录用户、房主打开 | 前两者看到大厅，房主点击认领后仅获得自己的席位，两次并发认领仅一方成功；大厅正确标房主和 AI 名 |
| 一人一 AI 开棋 | 无 worker，默认主 AI 显示 Codex，刷新后保持；双方 ready 后单次开局 |
| 一人三 AI 四人多米诺 | 一个协调者、三个独立 worker；各自看本人牌与公共牌，行动席才收到合法着法；协调可等待到终局并复盘 |
| 逐步投影检查 | 使用唯一隐藏牌标记；逐席检查 state、wait、合法动作、公共事件、错误、渲染、聊天、回放和日志；共享目录全程没有私牌或定位符 |
| 不支持隔离的宿主 | 建桌前说明，用户可选单 AI、独立受邀 AI 或明确同意的站内 bot；不会静默降低隔离 |
| 凭证用途及恢复 | 合成授权测试验证角色×入口矩阵；账号恢复、断线替换、旧凭据过期、其他席位 ID、朋友链接重复打开都维持既有归属 |
| 重试与并发 | 重复建桌/就绪/开始/走子只产生一次效果；过期 revision 只返回本角色可见的恢复动作 |
| 终局及重复复盘 | 中局返回 not_ended；结束后只生成一份公开笔记，包含结果及公开回合数，无 UUID、URL 和任意自由文本 |

跨游戏契约验收：用只提供默认 `move` 的游戏和提供命名动作的游戏分别走一次正常回合，逐个响应比对包与 MCP 的完整 `next_action`。用同一席位连续处于两个不同选择阶段的例子验证：即使 `status` 相同，阶段、选项、参数和顺序均以包的本次输出为准。加入新动作或与房间动作重名的游戏操作后，应由 `kind` 正确分派，无需修改 MCP 或 Skill。
