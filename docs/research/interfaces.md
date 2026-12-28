# 接口证据

核实日期 2026-12-28，只读源码，没有运行。版本：Pith v3.7.2（`8ac4cc8`）、Pomelo v2.2.5（`905342c`）、agent-engine v1.7.4（`7646b9e`）。`S/` = `pith/src-tauri/src/`，`M/` = `pomelo/src-tauri/src/`，`E/` = `agent-engine/core/`。行数都是估计。

## 一、信号分类

### 已存在可接

| 信号 | 证据 | 注意 |
| --- | --- | --- |
| Engine 近 24 小时花费、调用数、出错数 | `engine usage --json`：`E/src/callers.rs:342-389` | 花费用 `services[].last_24h_usd` 相加（账本口径）；`callers` 里的 `usd` 来自日志，可能对不上。不含 Pith、Pomelo 自己调语言模型的钱 |
| Engine 最近动态 | `<应用支持目录>/engine/calls/<UTC 日期>.jsonl`，字段 `t, caller, app, tool, outcome, ms, usd`：`E/docs/design.md` §14.6 | 有文档，没承诺稳定。只有 `engine` 程序记；App 直接链库的不记（§14.4） |
| Pith、Pomelo 开没开 | 系统能列出在跑的 App | 系统接口本期没查 |

### 回 Mac 后需加的最小适配器

| 信号 | 现状 | 加在哪、加什么 |
| --- | --- | --- |
| Pith 本地客户端在场 | 日志已记 `connected`、`closed` 和 `pid`（`S/pith_tools/calls.rs:52,58`、`mcp.rs:187,319`）；进程被强杀就没有 `closed` | pith，`mcp.rs`：在场文件，约 50 行 |
| Pith 最近动态 | `logs/mcp.jsonl`，办完才记（`calls.rs:68-85`，说明在 `pith/docs/architecture.md`）。`reason` 是最长 300 字的报错原文，可能带内容 | pith：抄一份去掉 `reason` 的，约 40 行 |
| Pith 入库待处理数 | `import_queue.status`（`S/import/intake/mod.rs:104-110`）；内部事件 `intake-changed` | pith，App 进程：状态文件，约 100 行，下面三行共用 |
| Pith 元数据待核对数 | 现成的计数 `review`（`S/library/mod.rs:54`、`S/metadata/mod.rs:494`） | 同上 |
| Pith 云端隧道、配对请求 | 只在内存（`S/pith_tools/remote/mod.rs:106-111,397-405`） | 同上 |
| Pomelo 本地客户端在场 | **完全没有**：不读 `clientInfo`，启动、退出都不记（`M/mcp.rs:229-244,397-415`） | pomelo，`mcp.rs`：读客户端名、写在场文件，约 60 行 |
| Pomelo 最近动态 | `mcp.log` 有时间、工具、结果，**没有客户端**，云端一律写 `muse`（`M/mcp.rs:128-137,274`）。`label` 带搜索词和记录名（`:330`），不能外传 | pomelo：同上，另写一份不带 `label` 的，约 30 行 |
| Pomelo 云端隧道、配对请求 | 只在内存（`M/mcp/remote.rs:283-306,336-356`） | pomelo，App 进程：状态文件，约 80 行 |
| 点一下回到具体那条 | 两家都没有 URL scheme，只能激活 App | 两家各加一个协议，约 50 行；可以后做 |

### 尚无可靠信号

- **云端客户端「在场」**：HTTP 没有常驻连接。两家的会话号都不带时间，满 32 个就挤掉旧的（`S/pith_tools/remote/http.rs:16,94,379-386`）。MCPProxy 的源码注释也是同一结论，改用「多久前用过」。
- **「正在调用」**：三家都是办完才写。Pith 进程里有在办的表（`S/pith_tools/inflight.rs`），但只在内存。
- **Engine 在跑**：没有开始信号。付费调用有预占记录，但不带工具名（`E/src/spend.rs:838-848`）。

## 二、改掉预调研的几处

1. Pith 日志**已经**记连上、断开和进程号，在场不用从零做。
2. Pomelo 本地 MCP **不知道对面是谁**。不改 Pomelo，它的动态就没有「哪家」。
3. **agent-engine 没有 MCP 服务**。外部 Agent 经 Pith 的 MCP 调引擎（`agent-engine/README.md:56`、`S/pith_tools/engine.rs:186-192`），所以同一次调用会同时出现在 Pith 和 Engine 的日志里，要去重：`caller` 不是 `pith`、`pomelo` 而 `app` 是 Pith 的，只算一次。
4. **配对请求不会凭空来**：站主先在 App 里点开 120 秒窗口，外面才能登记、授权（Pith `S/pith_tools/remote/oauth.rs:16,302-306,375`；Pomelo `M/mcp/oauth.rs:29,347,387`）。来了以后 App 自己会跳到最前（Pith `remote/mod.rs:244`；Pomelo `remote.rs:354`）。

## 三、五个问题

**1. 怎么可靠地知道谁在场**
- 本地：`--mcp` 进程在 `initialize` 后写一份在场文件并一直握着文件锁，结束时删。进程怎么死系统都会放锁，读的一方试一下锁就知道真假，比查进程号稳（进程号会被重用）。
- 云端：不说「在场」，只说「多久前用过」。
- 要留意：「在场」只说明客户端把子进程开着，不等于在用。桌面版 Claude 这类常开的 App 可能一直亮着（未核实），那这一行就没有信息量。

**2. 「正在调用」要不要：第一版不要。** 多数调用很短，看到「刚调完」就够；只有付费、联网的调用长。在场文件里可以留一个「在办的工具」位置，等真觉得缺了再填，那时只动 Pith、Pomelo，不动 Engine。

**3. 入库 `needs_you` 不卡流程，只停它自己那一条。**
- 后台只取 `queued / reading / completing`（`S/import/intake/worker.rs:16-24`），别的条目照常往下走，也不会过期。
- 三种原因：可能重复、要花钱、认不出题名（`S/import/intake/card.rs:20-53`）。
- 那一条通常还没入库；断网先入了库、后来才发现重复的，已经在库里（`S/import/intake/mod.rs:33-34`）。
- 建议 P2 定为**安静的数字，不打断**。

**4. 状态怎么出：同一种格式，各写各的。**
- App 写自己的状态文件，每个 `--mcp` 进程写自己的在场文件，都先写临时文件再改名；放在约定的公共目录，不进 `~/Pith` 或 Pomelo 的数据目录。
- 只写：来源、状态、计数、客户端、工具名、成败、时间、有效期。不写标题、参数、报错原文。
- App 每 30 秒刷新，90 秒没动算过期（P2 可改）。App 没开：待处理数仍可显示，但标成旧的；隧道显示断开；本地 MCP 照常，因为它不靠 App。
- 格式不绑外壳，SwiftBar、Atoll、自建外壳都读同一份。

**5. 现成工具装不装得下**：见 [competitors.md](competitors.md)。Atoll 大部分，SwiftBar 几乎全部，但不在刘海。

## 四、客户端族（给颜色用）

| 族 | Pith | Pomelo 本地 | Pomelo 云端 | Engine |
| --- | --- | --- | --- | --- |
| Claude | 有 | 不知道 | — | 有 |
| ChatGPT | 有，**Codex 也算在里面** | 不知道 | — | 有，同左 |
| Gemini、AGY | 有 | 不知道 | — | 有 |
| Muse | 有 | 不知道 | 只有它 | 有 |
| 其他 | 有 | 不知道 | — | 有 |
| Pith、Pomelo 自己 | 有 Pith，但不进日志 | — | — | 都有 |

- Pith 按名字里含什么归族（`S/pith_tools/mod.rs:464-482`）；云端按回调网址归族，不看自报的名字（`remote/oauth.rs:168-192`）。
- 想把 Codex 和 ChatGPT 分开：Pith 日志另有原名 `client`，本地分得出；Engine 只收族名，分不出（`E/src/callers.rs:30-50`）。
- 名字是客户端自报的，只当显示用，不当凭证。
