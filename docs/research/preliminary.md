# 预调研（2026-12-28）

总控台为了出 ASK 卡片先做的一轮：四个子代理只读官方文档、README、更新日志和三个仓库的源码，什么都没运行。**没有逐条复核**，P1 要照 `CLAUDE.md` 规则 4 核实后写成正式的反证表和接口证据，核完删掉本文件。

读的版本：Pith v3.7.2（`8ac4cc8`）、Pomelo v2.2.5（`905342c`）、agent-engine v1.7.4（`7646b9e`）。下面 `P/` 是 pith 仓库，`S/` 是 `P/src-tauri/src/`，`M/` 是 pomelo 的 `src-tauri/src/`，`E/` 是 agent-engine 仓库。

## 一、竞品

结论：**本机 Agent 状态进刘海是做透了的拥挤品类**，「工作 / 等待 / 完成 + 批准 + 跳回」不构成差异。没有一家写明看得见云端任务，也没有一家显示「我自己的 App 的 MCP 被谁用」。

| 工具 | Agent 状态 | 开放面 | 许可、价格 | 最近 |
| --- | --- | --- | --- | --- |
| [boring.notch](https://github.com/TheBoredTeam/boring.notch) | 没写 | 扩展系统 README 说没做完，另有[扩展登记库](https://github.com/TheBoredTeam/boring-notch-extensions)（能不能用未核实） | GPL-3.0 | 2.7.3 |
| [NotchNook Pro](https://lo.cafe/notchnook/) | Claude Code、Codex，能批准和回答；[进阶模式](https://lo.cafe/changelog/)加 Cursor 等；走 hooks | 没找到公开 API | 闭源，买断或月付 | 3.0.5，2026-12-22 |
| [Alcove](https://tryalcove.com) | 没写 | 没找到；[用了私有 API](https://tryalcove.com/faqs) | 闭源 | 1.7.11 |
| [Vibe Island](https://github.com/vibeislandapp/vibe-island) | 工作 / 等待 / 待批 / 完成，30 多种 Agent；批准、回答、跳回标签页 | [自定义 Agent（beta）](https://vibeisland.app/docs/custom-agents/)：往本机命令喂 JSON | 闭源 | 1.0.62，2026-12-24 |
| [CodeIsland](https://github.com/wxtsky/CodeIsland) | 工作 / 待批 / 完成 / 出错；hooks → Unix socket | 自定义 CLI、对外 webhook、可 fork | MIT | 1.0.43 |
| [Open Island](https://github.com/Octane0411/open-vibe-island) | Claude、Codex 等；hooks、JSONL、Codex app-server | fork | GPL-3.0 | 1.4.0 |
| [Coucou](https://github.com/Louis-CFM/coucou) | Claude、Codex、Cursor、Gemini 等；hooks → socket | [有文档的 socket](https://github.com/Louis-CFM/coucou/blob/main/docs/AGENTS.md)：任何工具都能有自己的一粒 | 代码 MIT | 0.10.0，2026-12-04 |
| [Atoll](https://github.com/Ebullioscopic/Atoll) | 只有用量 | [XPC 套件](https://github.com/Ebullioscopic/AtollExtensionKit)、[WebSocket JSON-RPC](https://github.com/Ebullioscopic/AtollRPC) | GPL-3.0 | 活跃 |

- 「Agent Notch」「NotchAgent」各对应好几个不相干的仓库：[AppGram/agentnotch](https://github.com/AppGram/agentnotch)（OpenTelemetry，像是停更）、[realfishsam/agent-notch](https://github.com/realfishsam/agent-notch)（轮询进程和记录）、[ykushch/notchagent](https://github.com/ykushch/notchagent)（要配 herdr）、[Notch Agent](https://github.com/spencersa09/NotchAgent-releases)（闭源）。P1 要先认清站主指的是哪个。
- 各家在全屏、外接屏、无刘海屏上的真实表现、资源占用、焦点处理：都没核实。
- 这一品类更新很快（Vibe Island 一周三版），自己做外壳就要自己追系统和终端的变化。

## 二、Claude Code、Codex 的公开信号

已定不做（`docs/decisions.md`「不做」），这里只留理由：

- **本机钩子看不见云端任务**，两家都是。Claude 云端会话不读本机的 `~/.claude/settings.json`（[settings](https://code.claude.com/docs/en/settings)）；Codex 云端不支持本机配置里的 hooks（[hooks](https://developers.openai.com/codex/hooks)）。
- 本机 Claude Code 有官方的状态出口：[`claude agents --json`](https://code.claude.com/docs/en/agent-view)，文档原话是给状态栏这类外部工具读的。
- 云端「在等我回答」：两家都没找到机器可读的公开信号。GitHub 的 PR、检查只能说明「PR 开了、检查完了」。

## 三、Pith（场景一、二的主要来源）

| 信号 | 在哪 | 分类 |
| --- | --- | --- |
| 本地 MCP：`<Pith 可执行文件> --mcp`，stdio，各家客户端按需拉起，GUI 关着也能用 | `S/main.rs`、`S/pith_tools/mcp.rs` | 已存在；但没有「连接」这个东西，只有子进程 |
| 客户端是哪一家：按 `clientInfo.name` 归族 | `S/pith_tools/access.rs` | 状态在库里（`tool_clients`），**需适配器** |
| 调用日志：时间、客户端、本地 / 云端、工具、成没成、原因、用时，不记参数和结果；调用结束才写 | `S/pith_tools/calls.rs`，写到数据目录的 `logs/mcp.jsonl` | 在私人数据目录里，**需适配器**（由 Pith 自己发一份状态出来） |
| 云端 MCP：本机回环端口 + 隧道 + OAuth 配对，App 开着才有 | `S/pith_tools/remote/` | 在线 / 离线只在内存，**需适配器** |
| 云端配对请求：内部事件 `mcp-ask`，现在会把主窗口拉到前面 | `S/pith_tools/remote/mod.rs:245` | **需适配器** |
| 入库队列：`queued / reading / completing / needs_you / done / failed / skipped`，内部事件 `intake-changed` | `P/src-tauri/migrations/0030_intake.sql`、`S/import/commands.rs` | **需适配器** |
| 元数据冲突待核对 | `S/metadata/mod.rs:494` | **需适配器** |
| 「正在调用」「Agent 此刻在场」 | 没找到 | **尚无可靠信号**（要加「调用开始」和子进程存活） |
| 回到 Pith 的某一条 | 没有 URL scheme，只能激活 App | **需适配器**（加 `pith://`） |

- Pith 的 `app.emit` 事件只到自己的网页，别的进程收不到。
- 最小适配器的两个候选：运行中的 App 原子地写一份小状态文件；或在已有的本机服务上加一个只读的状态端点。只给计数、不透明的编号、状态、更新时间、有效期。
- Pith 已有的系统通知只有两种：「Pith 在问你」「Pith 答好了」（`P/src/chat/notify.ts`），入库没有通知。
- 菜单栏图标是静态的，只有打开和退出（`S/window.rs:200-221`）。

## 四、Pomelo

| 信号 | 在哪 | 分类 |
| --- | --- | --- |
| 本地 MCP `pomelo-mcp`：stdio、只读、默认关，Pomelo 关着也能用 | `M/mcp.rs`、`M/bin/pomelo-mcp.rs` | 已存在；同样没有常驻连接 |
| 调用日志 `mcp.log`（留两三百行，手册里能看） | `M/mcp.rs` | 在数据目录里，**需适配器** |
| 云端 MCP（给 Muse）：本机端口 + 隧道 + OAuth 配对，能写四个模块 | `M/mcp/http.rs`、`oauth.rs`、`remote.rs`、`write.rs` | 在线 / 离线、配对请求（`mcp-ask`）只在内存，**需适配器** |
| 回到 Pomelo 的某一页 | 没有对外的 URL scheme | **需适配器** |

- 用 MCP 轮询 Pomelo 来拿状态不合适：结果是中文散文、没有订阅、每次调用都进 `mcp.log`。
- 隐私：隐藏的模块不出现在通知、首页、MCP 里；MCP 永远不给芝麻开门、记忆本、柚子的对话。适配器只给计数和状态。

## 五、Engine

| 信号 | 在哪 | 分类 |
| --- | --- | --- |
| `engine usage --json`：近 24 小时、30 天的调用数、出错数、花费，按工具、调用方、服务分 | `E/core/src/callers.rs:341` | **已存在可接** |
| 调用日志：`<应用支持目录>/engine/calls/<UTC 日期>.jsonl`，字段 `t, caller, app, tool, outcome, ms, usd`，留 32 天，不记参数和路径 | `E/core/docs/design.md` §14.6 | **已存在可接**（有文档的格式） |
| 花费账本：每个服务一份 JSON Lines | `E/core/src/spend.rs:104` | 已存在；有估算和冲正，合计用 `engine usage` |
| 「引擎正在跑」 | 没有开始 / 进度的出口，引擎也不起常驻进程 | **尚无可靠信号** |

## 六、P1 要回答的

1. 「按客户端列出在场的」需要什么：stdio 子进程的存活怎么可靠地知道（Pith、Pomelo 各自），云端配对的客户端怎么算在场。
2. 「正在调用」要不要：现在只有「刚调完」。加「调用开始」事件要动三个仓库，值不值。
3. 入库 `needs_you` 是不是真的卡住流程（决定它算不算「阻塞在等我」）。
4. 三个来源的状态怎么出：各写各的状态文件，还是统一一种；谁写、多久算过期、App 没开时显示什么。
5. 现成工具能不能直接装下这两个场景（Coucou 的 socket、Atoll 的 RPC、CodeIsland 的 fork）：站主的目标是自建外壳，但反证要如实写。
