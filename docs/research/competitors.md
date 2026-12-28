# 竞品反证

核实日期一律 2026-12-28。只读官方页和源码，**什么都没装、没运行**：观感、资源占用、焦点表现都未核实。源码引用写 `路径:行`，提交号见文末。

## 结论

- **「谁在调用哪个 MCP 工具」已经有人做了**，不能拿来当首创：MCPProxy、Cupertino、Mac MCP 都从服务端一侧显示。但它们要么让流量经过自己，要么只看自己那几个服务。
- **Atoll 加一个小脚本，就能在刘海里放下两个场景的大部分**；SwiftBar 加一个小脚本，能在菜单栏里放下几乎全部。
- 没找到一家能不改装、不经代理就看见 Pith、Pomelo、Engine，也没有一家知道 Pith 的入库待处理。这是没搜到，不是证明没有。
- 真正的差异只剩三样：来源是站主自己的三个工具；「谁在用」和「等我处理」放在一处；安静、几乎无字的样子。**前两样靠适配器，不靠外壳**；只有第三样要自建外壳。

## 反证表

场景一 = 谁在用我的 MCP；场景二 = Pith 入库待处理。

| 类 | 工具 | 能装下 | 装不下 | 来源 |
| --- | --- | --- | --- | --- |
| **能直接用** | 没有 | — | 三个来源现在都没有对外的状态，哪家都拿不到 | [interfaces.md](interfaces.md) |
| **能扩展，最接近** | [Atoll](https://github.com/Ebullioscopic/Atoll) | 本机 WebSocket JSON-RPC，默认开、自动授权。收起时有图标、短字、颜色、进度；展开页可放自己的 HTML，场景一、二、花费、过期都画得出 | 协议里没有点击动作，网页拦自定义协议，回不到 App；收起时只显示优先级最高的一条，多个点要自己画成一张图塞进去（没试过）；没有过期，脚本死了旧状态还在；默认会弹 2.5 秒预览，要逐条关 | `DynamicIsland/DynamicIslandApp.swift:756`、`models/Constants.swift:1508-1520`、`services/Extensions/ExtensionRPCService.swift:154`、`components/Extensions/ExtensionLockScreenWidgetView.swift:370-386`、`ContentView.swift:2005-2095` |
| **能扩展，最省事** | [SwiftBar](https://github.com/swiftbar/SwiftBar) | 菜单栏里的彩色点、数字、下拉列表；可持续推送；点击能开链接或跑命令 | 不在刘海；没找到动效；是系统菜单的样子 | `README.md:131-153,237-309` |
| 能扩展，走样 | [Coucou](https://github.com/Louis-CFM/coucou) | 有文档的 socket：每个客户端一粒，步骤里写工具名 | 没有数字、时间、颜色字段；卡通形象；颜色只有名录里的客户端稳定；`Stop` 会强行展开 | `docs/AGENTS.md:69`、`NotchBuddy/Sources/App/HookServer.swift:804-828,1038-1060`、`CoucouKit/IslandTypes.swift:309-315` |
| 能扩展，走样 | [Vibe Island](https://vibeisland.app/docs/custom-agents.md) | 自定义 Agent（beta）：每个客户端装成一张会话卡 | 没有计数、时间字段；成败只能写进文字；App 没开时事件直接丢；闭源 | 左侧官方指南 |
| 能扩展，走样 | [CodeIsland](https://github.com/wxtsky/CodeIsland) | 登记成「自定义 CLI」后，拿假会话装文字 | 没登记的来源直接丢；没有计数、时间；自动展开只有全局开关。要新卡片就得 fork 约 9 万行 Swift | `Sources/CodeIsland/HookServer.swift:605`、`Settings.swift:200-210` |
| 要改走代理 | [MCPProxy](https://docs.mcpproxy.app/features/activity-log) | 场景一几乎全有：客户端、工具、成败、时间，菜单栏里有客户端和最近活动 | 所有 MCP 都要改成经过它；没有场景二；不在刘海 | `native/macos/MCPProxy/MCPProxy/Menu/Glance/GlancePresence.swift:1-60` |
| 只看自己 | [Cupertino](https://cupertino.mgcrea.io/) | 「Every tool call, live, grouped by the client that made it」 | 只管它自带的服务 | 左侧官方页 |
| 只看自己 | [Mac MCP](https://github.com/bulutarkan/mac-mcp) | 菜单栏加刘海旁的岛，有会话时长、调用次数和「Needs Attention」 | 只管它自己的服务 | `docs/menu-app.md:56-60` |
| **确实要自建** | 适配器 | — | 三个来源各写一份状态，谁都替不了 | [interfaces.md](interfaces.md) |
| **确实要自建** | 外壳 | — | 只为：一点就回到 App、脚本死了能自己变成「未知」、样子完全由自己定。Atoll 差的是这些 | 上面 Atoll 一行 |

## 必查的几家

| 工具 | Agent 状态 | 快捷入口、提醒 | 开放集成 | 外接屏、无刘海、全屏 | 版本、价格 |
| --- | --- | --- | --- | --- | --- |
| [TheBoringNotch](https://github.com/TheBoredTeam/boring.notch) | 没有 | 音乐、文件架等 | **没做完**：`README.md:122` 未勾。未合并的分支里有插件机制，登记库只有一个天气插件 | 可在所有屏显示、可在全屏时隐藏（`Constants.swift:74,87,181`） | 2.7.3，GPL-3.0 |
| [NotchNook Pro](https://lo.cafe/notchnook/) | Claude Code、Codex：在想、要你、完成；能批准。进阶模式加 Cursor 等 | 托盘、剪贴板、待办、计时、日历倒数 | 没找到 | 「with or without a notch, including on external displays」 | [3.0.5](https://lo.cafe/changelog/)（12-22），闭源，月付或买断 |
| [Alcove](https://tryalcove.com) | 没找到 | 音乐、系统提示、日历 | 没找到 | 无刘海屏用药丸形，可在所有屏显示（更新日志） | [1.7.11](https://api.tryalcove.com/changelog)（12-17），$12.99 |

**叫 Agent Notch / NotchAgent 的至少有十几个互不相干的产品**，都从 Agent 一侧看，没有一个从 MCP 服务端看：

- [agentnotch.app](https://www.agentnotch.app)：商业版，2.8.1（12-19）。站主若说的是在卖的那个，多半是它；**这是猜的**。
- [spencersa09/NotchAgent-releases](https://github.com/spencersa09/NotchAgent-releases)：闭源，1.0.0，能批准、回答、跳回。
- [AppGram/agentnotch](https://github.com/AppGram/agentnotch)：读记录和 OpenTelemetry，2026-01 后没动。
- [realfishsam/agent-notch](https://github.com/realfishsam/agent-notch)：每 3 秒轮询进程。
- [ykushch/notchagent](https://github.com/ykushch/notchagent)：要配 herdr。
- 另有 mehmetfatihinal、Aforno、enderdev01、justcuriousde、sam-siavoshian、Kumario1、pnpmx 的同名仓库，只看了简介。

其余：[Open Island](https://github.com/Octane0411/open-vibe-island) 1.4.0，GPL-3.0，Agent 名单写死，加来源只能 fork。[notch-agents](https://github.com/rob-balfre/notch-agents) 有状态文件和「要你回答」，但标明实验性、没写许可，2026-03 后没动。

## 已定不做的，理由仍成立

- 本机 Agent 状态：Vibe Island（约 30 种）、CodeIsland、NotchNook Pro 等都做全了。Agent 一侧也看得到 MCP 工具名，但只限它们认识的本机 Agent，看不到网页版 ChatGPT、Claude 调用。
- 云端任务状态：本期没有重查，照 `docs/decisions.md`。

## 所引的提交

boring.notch `b7611bb`、CodeIsland `cf5b429`、Open Island `da67b31`、Coucou `5ddc932`、Atoll `ae9f6e3`、MCPProxy `6151caa`、Mac MCP `1f0d691`、SwiftBar `b7876ab`、notch-agents `bdc2d98`、AppGram `4139d6f`、realfishsam `443c0f5`、ykushch `32cd6cb`。
