# P1：竞品反证和接口证据

交付第一件：**简洁的竞品反证与立项 / 不立项建议**，外加 P2 要用的接口证据。只读、只写本仓库的文档。

## 先读

`CLAUDE.md`、`docs/decisions.md`、`docs/research/preliminary.md`（预调研，没复核，是本期的起点和待核清单）。

## 做什么

1. **竞品反证** → `docs/research/competitors.md`
   - 对照最新的官方说明或源码，逐家核实：Agent 的工作 / 等待 / 完成状态、快捷入口、提醒、开放集成做到哪一步；外接屏、无刘海屏、全屏的说法。
   - 必查：TheBoringNotch、NotchNook Pro、Alcove，以及叫 Agent Notch、NotchAgent 的（先认清是哪几个）；预调研里的 Vibe Island、CodeIsland、Open Island、Coucou、Atoll 一并核。
   - 重点核对本仓库的两个场景（`docs/decisions.md`）：有没有哪家已经能显示「我自己的 MCP 服务被谁调用」「我自己 App 的待处理」；Coucou 的 socket、Atoll 的 RPC、Vibe Island 的自定义 Agent、CodeIsland 的 fork 各能装下多少、装不下什么。
   - 写成一张短的**反证表**，三类：能直接用、能扩展、确实要自建。每格带来源和核实日期。
   - 不能只把音乐和文件托盘换成 Agent 卡片就叫差异化；写清真正的差异在哪、有多窄。

2. **接口证据** → `docs/research/interfaces.md`
   - 读 Pith、Pomelo、agent-engine 的公开源码和文档（用 `add_repo` 以只读方式加进会话；不运行、不读私人数据），把预调研第三到五节逐条核实，补上 `路径:行` 和提交号。
   - 回答预调研第六节的五个问题。
   - 每条信号归三类之一：已存在可接、回 Mac 后需加的最小适配器（写清加在哪个仓库、加什么、多大）、尚无可靠信号。
   - 查清各来源有哪些 Agent 客户端族（给「不同 Agent 不同颜色」用）。

3. **建议** → `docs/research/recommendation.md`（一页以内）
   - 立项 / 不立项 / 缩小范围，三选一，写清依据和最强的反方理由。
   - 站主的目标是自建外壳；如果证据说现成工具加一个小适配器就够，照实建议不立项或只做适配器。
   - 列出回 Mac 后第一周就能证伪这个项目的两三个实验。

## 不做

- 不写架构、不做原型、不查桌面窗口的系统限制（P2、P3）。
- 不碰别的仓库；不装、不运行任何竞品。
- 已定「不做」的（本机 Agent 状态、云端任务状态）只在反证表里留一两行理由，不展开。

## 怎么做

- 逐家核对、抓网页、对行号这类活派 Sonnet 5.6 的子代理并行做；反证表的分类和最后的建议自己（或 Opus 5.6 子代理）定，子代理的结论抽查来源。
- 没法从一手来源核实的标「未核实」。

## 收尾

- 删 `docs/research/preliminary.md`（内容已并进正式文档）；更新 `HANDOFF.md`、`ROADMAP.md`、`README.md` 的进度。
- 提交（`v0.1.0: …`）、推送 `main`，然后停下。最后的汇报里给：建议、反证表里最要紧的三行、拿不准要站主定的。
