# 架构

核实日期 2026-12-28。**什么都没在 Mac 上跑过**：下面写「文档写明」的是 Apple 或源码里有原话，「未核实」的都要回 Mac 做实验。JSON 全是编的。三个仓库的版本和缩写照 [research/interfaces.md](research/interfaces.md) 开头。

```
Pith App ──┐                                                    ┌─ 收起：圆点、数字
Pith --mcp ┤  状态文件（各写各的）  ──▶  Mac Notch（只读）──────┤
Pomelo App ┤  ~/Library/Application Support/Notch Signals/v1/   └─ 展开：卡片
pomelo-mcp ┘                              ▲
Engine ── 已有的调用日志 + engine usage --json
```

Mac Notch 不连任何 App、不开端口、不联网。三个来源都不知道它存在，删掉它什么也不坏。

## 一、接口三分

证据和行号在 [research/interfaces.md](research/interfaces.md)，这里只写用不用、归哪类。

| 类 | 信号 | 首版 |
| --- | --- | --- |
| **已存在可接** | Engine 24 小时花费（`engine usage --json`）、Engine 调用日志 | 用 |
| | Pith、Pomelo 开没开（系统列出在跑的 App） | 只在适配器做好前顶一下；做好后改看在场文件的锁 |
| **回 Mac 后需加的最小适配器** | Pith：本地客户端在场、最近动态、`needs_you` 数、待核对数、隧道、配对请求 | 用 |
| | Pomelo：本地客户端在场、最近动态、隧道、配对请求 | 用 |
| | 点一下回到具体那一条（`pith://`、`pomelo://`） | 后做，首版只打开 App |
| **尚无可靠信号** | 云端客户端「在场」 | 不做，只说多久前用过 |
| | 「正在调用」 | 不做 |
| | Engine 在跑 | 不做，Engine 没有「在线」这个状态 |

## 二、事件格式

一种信封，五种 `kind`。原则：**只有编号、状态、计数、时间；没有任何一个字段装得下内容。**

| 字段 | 必有 | 说明 |
| --- | --- | --- |
| `v` | 是 | 格式版本，现在是 `1`。不认得的版本整份当「未知」 |
| `source` | 是 | `pith`、`pomelo`、`engine` |
| `kind` | 是 | `count`、`tunnel`、`pair`、`presence`、`call`；不认得的跳过 |
| `id` | 是 | 不透明的编号，写的一方现造。不用库里的主键，不用配对流程里的内部编号 |
| `state` | 是 | 见下表 |
| `at` | 是 | 这个状态从什么时候开始，UTC，RFC 3339 |
| `ttl_s` / `expires_at` | 看种类 | 有效期，见下表 |
| `link` | 否 | 来源链接。只认 `pith://`、`pomelo://`，别的丢掉；没有就只打开 App |
| `agent` | 否 | 客户端族：`claude`、`chatgpt`、`codex`、`gemini`、`agy`、`muse`、`other` |
| `tool` | 否 | 工具名，只收 `[a-z0-9_]{1,64}` |

| `kind` | `state` | 有效期 | 放在哪 |
| --- | --- | --- | --- |
| `count` | `waiting`（等我）、`open`（不急） | 整份文件的 `ttl_s` | `status.json` |
| `tunnel` | `on`、`starting`、`failed`、`off` | 同上，且醒来即作废（第三节） | `status.json` |
| `pair` | `waiting` | 自己的 `expires_at` | `status.json` |
| `presence` | `present` | 文件锁还握着 | `presence/<id>.json` |
| `call` | `ok`、`error`、`cancelled` | 不过期，已经发生的事 | `activity/<UTC 日期>.jsonl` |

### 三种文件

**状态快照**，每次整份重写：

```json
{
  "v": 1, "source": "pith", "writer": "k3v9", "rev": 42,
  "at": "2026-12-28T07:42:10Z", "ttl_s": 300,
  "items": [
    {"kind": "count", "id": "intake", "state": "waiting", "n": 3, "at": "2026-12-28T07:40:02Z", "link": "pith://intake"},
    {"kind": "count", "id": "review", "state": "open", "n": 12, "at": "2026-12-27T15:11:40Z"},
    {"kind": "tunnel", "id": "remote", "state": "on", "at": "2026-12-28T01:03:00Z"},
    {"kind": "pair", "id": "k3v9-p1", "state": "waiting", "agent": "chatgpt", "at": "2026-12-28T07:42:10Z", "expires_at": "2026-12-28T07:47:10Z"}
  ]
}
```

**在场**，一个进程一份，写一次不再改，写的进程一直握着它的文件锁：

```json
{"v": 1, "source": "pith", "kind": "presence", "id": "m2xq", "state": "present", "role": "mcp", "pid": 5120, "agent": "codex", "at": "2026-12-28T07:12:00Z"}
```

`role` 是 `app` 或 `mcp`。App 自己也写一份，这样「App 开没开」和「客户端在不在」是同一个办法。

**动态**，只追加，一行一次调用：

```json
{"v": 1, "source": "pith", "kind": "call", "id": "m2xq-17", "state": "ok", "agent": "codex", "tool": "pdf_read", "origin": "local", "via": "engine", "at": "2026-12-28T07:41:51Z"}
```

`origin` 是 `local` 或 `cloud`；`via: "engine"` 表示这是经 Pith 调的 Engine 工具。

### 绝不写进去的

标题、文件名、路径、搜索词、参数、结果、报错原文、配对码、令牌、域名、客户端自报的原名、模块名。源码里有两处容易漏：

- Pith 日志的 `tool` 是客户端传来什么就记什么，最长 300 字（`S/pith_tools/calls.rs:75`）；Pomelo 同样照记（`M/mcp.rs:274`）。适配器只写清单里有的工具名，别的写 `unknown`。
- Pith 的 `reason`、Pomelo 的 `label` 会带内容，不抄。

## 三、状态机

### 每个信号都落在四种里的一种

| 判为 | 条件 | 画法 |
| --- | --- | --- |
| **有效** | 读得懂，写的进程还在，没过有效期 | 平常 |
| **过期** | 以前读到过，现在证据不新了 | 留着旧值，变淡、空心，写多久 |
| **断连** | 有证据说它断了：写的进程不在了，或隧道报 `failed`、`starting` | 列进「说不准的」 |
| **未知** | 从没读到过、文件坏了、版本不认得、没有读的权限 | `?`，不写数字，更不写 0 |

「断连」要有断开的证据，「过期」是证据没了，两样不混。没有一种情况会从「没消息」推出「在线」或「运行中」。

### 各种情况

| 情况 | 怎么处理 |
| --- | --- |
| **App 没开** | App 的在场锁没人握着：计数判为过期（留旧数）；隧道判为断连；配对请求直接去掉（它只在那个 App 的内存里）。本地 MCP 照常，因为它不靠 App |
| **站主自己关了云端** | `tunnel: off`：不显示，不算断连 |
| **App 开着但卡死** | 锁还在，心跳停了：过了 `ttl_s` 判为过期 |
| **`--mcp` 被强杀** | 系统放锁，该客户端从在场里消失。不需要它自己来得及写「我走了」 |
| **休眠再醒来** | 重读一遍全部文件、重查全部锁。有效期只算醒着的时间（两边一起睡，睡着时计数不会变）。**隧道例外**：一醒来就判为过期，等写的一方给出更新的 `rev` 才算数。配对请求按 `expires_at` 去掉 |
| **时钟回拨、改时区** | 有效期不看墙上时钟，看单调时钟；多久前按墙上时钟算，算出来是负的就当「刚刚」，比现在晚 1 分钟以上的不写时间、排在最后、不闪光。时区不影响，全是 UTC |
| **刚启动** | 没有「我什么时候看到的」，只能信 `at`：在 0 到 `ttl_s` 之间算有效，别的算过期 |
| **重复** | 动态按 `id` 去重；快照的 `writer` 和 `rev` 都没变就不处理；`rev` 变了但某一项没变，那一项不动、不出动效 |
| **乱序** | 快照每次都是整份替换，读到的就是最新的，没有顺序问题；同一个 `writer` 的 `rev` 变小就不收。动态按 `at` 排，迟到 10 秒以上的插到该在的位置，不闪光 |
| **同一次调用两边都记** | Pith 的动态带 `via: "engine"`，算 Engine 的。Engine 日志里 `app` 以 `Pith` 开头、`caller` 不是 `pith` 的那几行，只在 Pith 的动态读不到时才用。不靠时间去猜是不是同一次 |
| **一下来很多** | 200 毫秒内的合成一次刷新；同一家只闪一次光 |
| **文件事件丢了** | 展开、醒来、改时钟时都整份重读，所以最多错到下一次展开。不为此定时轮询 |

唯一的定时器是「下一个要到期的东西」：到点重算一次，再定下一个。没有东西要到期就没有定时器。

### 在场怎么判

1. 读在场文件，用 `fcntl(F_GETLK)` 问「有没有人锁着」。它只问、不上锁，不会挡住写的一方；手册写明能看到 `flock` 上的锁（[fcntl(2)](https://github.com/apple-oss-distributions/xnu/blob/main/bsd/man/man2/fcntl.2)，查到时 `l_pid` 是 -1）。Rust 标准库的 `File::lock` 现在用的就是 `flock`（[文档](https://doc.rust-lang.org/std/fs/struct.File.html#method.lock)）。
2. 有人锁着：用 `DispatchSource.makeProcessSource(.exit)` 盯那个 `pid` 的退出（[文档](https://developer.apple.com/documentation/dispatch/dispatchsource/makeprocesssource(identifier:eventmask:queue:))），再问一次锁，防止刚好在这中间退了。
3. 收到退出就再问锁。**锁说了算，`pid` 只用来叫醒**，所以进程号被重用也不会认错。

放锁不会产生文件事件，所以要第 2 步。`F_GETLK` 对上 Rust 的锁、对不是自己子进程的进程收到退出通知，这两样都未在 Mac 上试过。

## 四、适配器

### 约定（两家相同）

- 位置：`~/Library/Application Support/Notch Signals/v1/<来源>/`，目录权限 `0700`，文件 `0600`。不放进 `~/Pith`、Pomelo 的数据目录。
- 开发版、测试、换了数据目录的，一律不写。环境变量 `NOTCH_SIGNALS_DIR` 可以指到别处，给测试用。
- 快照：先写同目录的临时文件再改名。
- 在场：建临时文件 → 上锁 → 写内容 → 改名。所以看得见的在场文件必定上过锁。正常结束时自己删；启动时顺手删掉同来源里没人锁着的。
- 动态：每行一次写完、不超过 512 字节；按 UTC 日期分文件，只留 3 天。不轮换，所以没有几个进程抢着换文件的问题。
- 写不进去只丢掉这次，不影响 App 和 MCP 的正事。
- 有变化就写；没变化每 120 秒重算、重写一次，`ttl_s` 是 300。

心跳没照 P1 的 30 / 90 秒：App 死没死已经由锁马上知道，心跳只用来发现「活着但卡死」，以及补上 `--mcp` 进程改了库而 App 没得到通知的计数（Pith 的 MCP 能往入库队列加条目，`S/pith_tools/library_write.rs:11`）。App Nap 会不会把 120 秒拖过 300 秒，未核实。

### 谁写什么

| 来源 | 谁写 | 写什么 | 在哪加 | 估计 |
| --- | --- | --- | --- | --- |
| Pith | 每个 `--mcp` 进程 | 在场；本地调用的动态 | `initialize` 和 `tools/call` 办完以后，现在记日志的那一处（`S/pith_tools/mcp.rs:315-321`） | 约 90 行 |
| Pith | App | 自己的在场；云端调用的动态；快照：`intake`、`review`、`remote`、配对请求 | 发 `intake-changed`、`library-changed` 的地方；隧道状态变化；配对请求来、答、过期 | 约 110 行 |
| Pomelo | 每个 `pomelo-mcp` 进程 | 在场；本地调用的动态。要先开始读 `clientInfo.name` | `M/mcp.rs:229`、`:397`；写日志的那一处 | 约 90 行 |
| Pomelo | App | 自己的在场；云端调用的动态；快照：`remote`、配对请求 | `M/mcp/remote.rs` | 约 90 行 |
| Engine | 不改 | — | — | 0 |

- **客户端族**：两家用同一张表，照 Pith 现在的规则（`S/pith_tools/mod.rs:464-482`），另把名字里有 `codex` 的从 `chatgpt` 分出来。云端按授权时认定的族。
- **隧道 `on` 的意思**：cloudflared 报告连上了、还没报告断开（Pith `S/pith_tools/remote/mod.rs:581-596`，Pomelo `M/mcp/remote.rs:506-512`）。不等于从外面一定打得通。Pomelo 只在进程退出时才改回断开，比 Pith 迟钝。
- **配对请求的 `expires_at`**：两家都是 300 秒（`S/pith_tools/remote/oauth.rs:17`、`M/mcp/oauth.rs:30`），用的是睡着不走的时钟，所以睡过一觉会有出入；App 收回时会重写快照，以快照为准。
- **Pomelo 的结果归并**：`ok`、`wrote`、`deleted`、`asked` 算 `ok`；`blocked`、`failed`、`off` 算 `error`。

### Engine 怎么读

- **动态和「多久前」**：读 `~/Library/Application Support/engine/calls/` 里最近两天的日志，格式有文档（`E/docs/design.md` §14.6），没承诺稳定，读不懂就判未知。`id` 用「日期 + 行在文件里的位置」。
- **花费**：跑 `~/.local/bin/engine usage --json`，把 `services[].last_24h_usd` 加起来。只在展开时跑，并且离上次满 5 分钟；最多等 5 秒，超时留旧数、判为过期。24 小时的窗口会自己往前走，所以不能只看日志变没变。
- 不直接读账本文件：里面有估算和冲正，口径归 `engine` 管。

## 五、桌面方案

最低 macOS 27（Pomelo 已经要求 27.0，`pomelo/src-tauri/tauri.conf.json:48`）。不进沙盒：沙盒里读不到上面那个目录，也跑不了包外的 `engine`（[文档](https://developer.apple.com/documentation/security/accessing-files-from-the-macos-app-sandbox)）。只自己编、自己用，不公证、不上架。

### 窗口

无边框 `NSPanel`，里面放 SwiftUI。App 是 `.accessory`：不进 Dock，没有菜单栏。

| 要的效果 | 用什么 | 文档写明 | 未核实 |
| --- | --- | --- | --- |
| 不激活自己 | [`.nonactivatingPanel`](https://developer.apple.com/documentation/appkit/nswindow/stylemask-swift.struct/nonactivatingpanel) | 「does not activate the owning app」 | 和「accessory App 点窗口可能被激活」叠在一起时听谁的 |
| 不抢键盘 | `canBecomeKey` 固定为否 | 无边框窗口[默认就是否](https://developer.apple.com/documentation/appkit/nswindow/canbecomekey)。要明写：非激活面板本来[可以收键盘](https://developer.apple.com/library/archive/releasenotes/AppKit/RN-AppKitOlderNotes/index.html) | 点面板时前台窗口的光标是否一直在闪 |
| 切走不消失 | `hidesOnDeactivate = false` | `NSPanel` [默认是真](https://developer.apple.com/documentation/appkit/nswindow/hidesondeactivate)，必须改 | — |
| 放到前面但不抢 | [`orderFrontRegardless()`](https://developer.apple.com/documentation/appkit/nswindow/orderfrontregardless()) | 不改变 key 和 main 窗口 | — |
| 悬停 | [`NSTrackingArea`](https://developer.apple.com/documentation/appkit/nstrackingarea/options-swift.struct/activealways) 加 `.activeAlways` | App 不活动也收得到 | 指针停在刘海下面（看不见的地方）时收不收得到 |
| 第一下点击就有用 | [`acceptsFirstMouse`](https://developer.apple.com/documentation/appkit/nsview/acceptsfirstmouse(for:)) 返回真 | 默认是否 | SwiftUI 的按钮在这种面板里认不认 |
| 盖在菜单栏那一条上 | `level`，从 `.statusBar` 试起 | 文档只说各层的用途；`.mainMenu` [留给系统](https://developer.apple.com/library/archive/documentation/Cocoa/Conceptual/WinPanel/Concepts/WindowLevel.html) | 哪一层真的盖得住。boring.notch 用的是 `.mainMenu + 3`，不照抄，先试公开写明用途的层 |

- **窗口永远和看得见的黑色一样大**：收起时只有刘海加两侧，展开时才变大。透明区域的点击会不会穿过去，文档没写，所以不留透明区域。
- **两侧会盖住菜单栏**：左边可能压到前台 App 的长菜单，右边可能压到菜单栏图标，压住的地方点不到。没有东西显示时窗口缩回刘海那么大。会不会碍事是第一阶段要看的。
- **固定后怎么收**：再点一次刘海。「点别处收回」要监听别的 App 的鼠标，文档没写这要不要权限（只写了[按键要](https://developer.apple.com/documentation/appkit/nsevent/addglobalmonitorforevents(matching:handler:))），不做。
- **键盘**：首版不能用键盘操作。公开的全局快捷键接口在现行文档里没找到，不做。给 VoiceOver 的标签照写。

### 刘海和屏幕（站主定：只在有刘海的屏显示）

- 找屏：在 `NSScreen.screens` 里找 [`safeAreaInsets.top`](https://developer.apple.com/documentation/appkit/nsscreen/safeareainsets) 大于 0，且 [`auxiliaryTopLeftArea`](https://developer.apple.com/documentation/appkit/nsscreen/auxiliarytopleftarea-uglc)、[`auxiliaryTopRightArea`](https://developer.apple.com/documentation/appkit/nsscreen/auxiliarytoprightarea-gr2n) 都有值的。顶部没被挡时后两个是空，文档写明。
- 刘海的矩形：没有直接的接口，用两块辅助区域之间的空档推算。和真刘海差几个点，未核实。
- 不用 `NSScreen.main`：它是键盘焦点所在的屏，不是内建屏。
- 屏幕变了：收 [`didChangeScreenParametersNotification`](https://developer.apple.com/documentation/appkit/nsapplication/didchangescreenparametersnotification) 后重找。找不到带刘海的屏就收掉窗口，适配器照读；屏回来再出现。合盖、开盖、插拔时它各来几次、多快，文档没写。
- 系统的「缩放以适合内建摄像头下方」打开后，同一空间的 App 都会[移到摄像头下面](https://support.apple.com/en-us/102125)，那时两侧能不能用未核实。

### 全屏和 Spaces（站主定：全屏时不显示）

- 平常：`collectionBehavior` 用 [`canJoinAllSpaces`](https://developer.apple.com/documentation/appkit/nswindow/collectionbehavior-swift.struct/canjoinallspaces)、`stationary`、`ignoresCycle`、`fullScreenNone`。不加 `fullScreenAuxiliary`、`canJoinAllApplications`。
- **不加也不保证就不出现**：10.7 的[旧说明](https://developer.apple.com/library/archive/releasenotes/AppKit/RN-AppKitOlderNotes/index.html)写着 UIElement App 的窗口允许出现在别人的全屏空间里，而我们正是这种 App。现在是否还这样，未核实。
- 如果真出现了：收到 [`activeSpaceDidChangeNotification`](https://developer.apple.com/documentation/appkit/nsworkspace/activespacedidchangenotification) 时看 [`currentSystemPresentationOptions`](https://developer.apple.com/documentation/appkit/nsapplication/currentsystempresentationoptions) 里有没有 `.fullScreen`，有就藏。它在别的 App 全屏时会不会带这一项，文档没说死。
- 没有专门的公开接口能问「现在是不是别人的全屏空间」。两条路都不行，就改成全屏时也显示，回来问站主；不用私有接口。

### 休眠、唤醒、时钟

- 收 [`didWakeNotification`](https://developer.apple.com/documentation/appkit/nsworkspace/didwakenotification)、[`screensDidWakeNotification`](https://developer.apple.com/documentation/appkit/nsworkspace/screensdidwakenotification) 就按第三节重读。必须登记在 `NSWorkspace.shared.notificationCenter`，登记在默认的中心收不到，文档写明。
- 有效期用 [`SuspendingClock`](https://developer.apple.com/documentation/swift/suspendingclock)：睡着不走。别用 `CLOCK_MONOTONIC`，它在 macOS 上是拿墙上时钟减开机时刻算的（[源码](https://github.com/apple-oss-distributions/Libc/blob/main/gen/clock_gettime.c)）。
- 改时钟收 [`NSSystemClockDidChange`](https://developer.apple.com/documentation/foundation/nsnotification/name-swift.struct/nssystemclockdidchange)。自动校时那种小调整会不会触发，文档没写。

### 看文件

- 用 FSEvents 盯两个目录：`Notch Signals/v1/` 和 `engine/calls/`。先开始盯、再读第一遍，系统说「可能漏了」就整份重读，这是[官方指南](https://developer.apple.com/library/archive/documentation/Darwin/Conceptual/FSEvents_ProgGuide/UsingtheFSEventsFramework/UsingtheFSEventsFramework.html)的写法。
- 休眠前后的事件会不会丢，文档没写；醒来反正整份重读。
- 只读：单个文件超过 256 KB、单行超过 1 KB 的跳过。

### 打开 App

点一行用 [`NSWorkspace.openApplication`](https://developer.apple.com/documentation/appkit/nsworkspace/openapplication(at:configuration:completionhandler:))，它默认会把 App 带到前面。macOS 14 起激活只是[「请求」，不保证成功](https://developer.apple.com/documentation/appkit/passing-control-from-one-app-to-another-with-cooperative-activation)；从一个从不激活的面板里点，算不算数，未核实。

### 辅助功能

跟随「减少动态效果」「降低透明度」「增强对比度」。开了[「不以颜色区分」](https://developer.apple.com/documentation/appkit/nsworkspace/accessibilitydisplayshoulddifferentiatewithoutcolor)时，圆点里加两个字母（`product.md`）：平时圆点只靠颜色分家，这是文档点名不该只用颜色的情形。

### 截图和共享屏幕

面板会出现在截图和共享的屏幕里，**没有公开办法排除**：`sharingType = .none` 被文档称作[系统已不再使用的旧常量](https://developer.apple.com/documentation/appkit/nswindow/sharingtype-swift.enum/none)。所以面板上本来就不放任何内容性的字，这条不能松。

## 六、权限矩阵

| 信号 | 读什么 | 系统权限 | 绝不读 |
| --- | --- | --- | --- |
| Pith 计数、隧道、配对 | `Notch Signals/v1/pith/status.json` | 见下 | `~/Pith` 整个目录、`pith.db`、配对码、令牌 |
| Pith 在场、动态 | `…/pith/presence/`、`…/pith/activity/` | 见下 | `logs/mcp.jsonl`（有报错原文） |
| Pomelo 隧道、配对 | `…/pomelo/status.json` | 见下 | Pomelo 的数据目录、各个库 |
| Pomelo 在场、动态 | `…/pomelo/presence/`、`…/pomelo/activity/` | 见下 | `mcp.log`（有搜索词和记录名） |
| Engine 动态 | `engine/calls/` 最近两天 | 见下 | 账本、预占、开关文件、逐字稿 |
| Engine 花费 | `engine usage --json` 的输出 | 见下 | 不传 `--context`，不交任何密钥 |
| 进程退出 | `pid` 退没退 | 没找到要权限的说法 | 进程的参数、环境、打开的文件 |
| 屏幕、空间、休眠 | 系统通知 | 没找到要权限的说法 | 屏幕内容、别的窗口的标题 |

**「见下」**：WWDC24 说容器以外的数据，不进沙盒的进程都能读（[10123](https://developer.apple.com/videos/play/wwdc2024/10123/)）。但 macOS 27 的[发行说明](https://developer.apple.com/documentation/macos-release-notes/macos-27-release-notes)新加了一条：XProtect 可能默认拒绝读「别的开发者的 App」创建的文件，不弹窗，没给出范围。三个工具都是自己编、临时签名的，算不算「别的开发者」，未核实。读不到就判「未知」；真挡住了，先用同一个开发身份签三个 App，再不行由站主在系统设置里放行。

**一律不申请**：辅助功能、输入监控、屏幕录制、完全磁盘访问、自动化、通知。哪个功能需要其中之一，就不做那个功能。

## 七、资源与隐私边界

**常驻时做的**：等文件事件、等进程退出、等系统通知，一个「下一个到期」的定时器。

**不做的**：定时轮询；收起时跑动画（闪光一次就停）；收起时跑 `engine`；联网；写任何来源的文件；记自己的日志到磁盘（最近动态只在内存里）；读进程列表。

**目标**（自己定的，不是官方数，也没测过）：收起且没有事件时，CPU 10 分钟平均低于 0.1%，每分钟醒来不到 5 次；内存低于 80 MB；事件写下到屏幕上变化不到 1 秒。官方能查到的参考只有「空闲时每秒醒来超过一次就该查」（[能耗指南](https://developer.apple.com/library/archive/documentation/Performance/Conceptual/power_efficiency_guidelines_osx/Timers.html)）。

**隐私**：

- 不抓私有接口、令牌、会话正文；不直读别的 App 的 SQLite；不读私人数据目录。
- 永远只读：没有批准、回答、删除、已读。点一下只是打开 App。
- 任何本机程序都能往那个目录写假状态。后果只是显示错：数据只拿来画，链接只认两个协议，不会触发任何操作。所以也不能拿它当批准依据。
- Agent 的名字是客户端自报的，只当显示用。

## 八、回 Mac 的分阶段清单

每阶段做完停下，站主看过再进下一阶段。

### 第一阶段（第一周）：原生窗口和真实信号

只做一个窗口、一个来源，不做展开的卡片，不做动效。

1. **Pith 的适配器先做**：在场、快照里的 `intake` 和 `review`。其余字段先不写。
2. **SwiftBar 小脚本**读同一份文件，先看到数字。
3. **一个刘海窗口**：左侧画在场的圆点，右侧画 `needs_you` 的数字，都不能点。

**窗口怎么验收**（全部要站主在真机上做）：

| 试什么 | 算过 |
| --- | --- |
| 在别的 App 里打字，同时指针扫过、点击面板 | 光标不丢，字一个不少，前台 App 不变 |
| 面板显示时点菜单栏两侧 | 常用 App 的菜单和图标都还点得到 |
| 切空间、开调度中心、进出别的 App 的全屏 | 普通空间都在，位置不动；全屏里不出现 |
| 插拔外接屏、合盖再开 | 只在带刘海的屏上，不留残影，不跑位 |

**信号怎么验收**：

| 试什么 | 算过 |
| --- | --- |
| 让一条入库变成 `needs_you`，再处理掉 | 1 秒内数字出现、消失 |
| 打开、正常退出、强杀一个 `--mcp` 客户端 | 圆点跟着亮灭，强杀也灭 |
| 退出 Pith | 数字留着、变淡 |
| 休眠 10 分钟再醒 | 没有东西假装有效 |
| 读目录时有没有被系统挡 | 没弹窗、没被拒；或记下怎么放行 |

**三个实验同时跑**（来自 [research/recommendation.md](research/recommendation.md)）：

| 实验 | 怎么做 | 该回头的结果 | 回头做什么 |
| --- | --- | --- | --- |
| **看不看** | 一周里每次因为那个数字去做了什么，记一笔（刘海窗口和 SwiftBar 都算） | 不到 3 次 | 停在这里，不做第二阶段，问站主还要不要为了样子继续 |
| **在场有没有信息量** | 记一整天各客户端的亮灭 | Claude 几乎一直亮着 | 不停工；去掉「在场」，只留「多久前用过」，Pomelo 的在场也不用做 |
| **Atoll 够不够** | 同一份状态接进 Atoll，关掉它的预览，用两天 | 站主觉得够用 | 停掉外壳，只留适配器 |

窗口本身也有两种该回头的结果：**抢焦点或丢字，用公开接口改不掉**，外壳停，改用 SwiftBar；**两侧经常挡住要点的菜单**，先收窄，还挡就只留一侧，再不行也停。无论哪种，适配器都不白做。

### 第二阶段：三个来源接齐

- Pith 补动态、隧道、配对；Pomelo 全部；读 Engine。
- 状态机写成不依赖界面的一块，第三节每一行有一个测试。
- 验收：第三节「各种情况」逐行在真机上做一遍；用假的目录重放乱序、重复、坏文件；翻一遍真实的状态文件，确认没有标题、路径、搜索词、报错原文。

### 第三阶段：样子

- 照 C「夜读」和 P3 的原型做收起、展开、固定、动效。
- 验收：站主拿原型对着看；减少动态效果、不以颜色区分、增强对比度各看一遍；VoiceOver 念得出每一行；点一行能把 App 带到前面。

### 第四阶段：常驻

- 开机启动用 [`SMAppService`](https://developer.apple.com/documentation/servicemanagement/smappservice)；第七节的目标逐条量；连续开一周。
- 验收：量到的数写进文档；一周里没有卡死、残影、错状态。过了再定 `1.0.0`。

### 以后

`pith://`、`pomelo://` 直接回到那一条；「正在调用」，真觉得缺了再说。

## 九、还没核实的，汇总

都是回 Mac 的实验，括号里是在哪一阶段。

1. 点面板时前台窗口的键盘焦点是否不变（一）
2. 哪一个窗口层级盖得住菜单栏那一条；两侧挡不挡菜单（一）
3. 全屏时会不会自己冒出来，能不能可靠地藏（一）
4. 指针在刘海下面时有没有悬停事件（一）
5. macOS 27 的 XProtect 会不会挡住读状态目录（一）
6. `F_GETLK` 看不看得到 Rust 上的锁；别人的进程退出收不收得到（一）
7. 合盖、插拔屏、唤醒时各种通知的次数和先后（一）
8. App Nap 会不会拖慢两个 App 的心跳，或拖慢本工具（二）
9. 从不激活的面板里点一下，能不能把别的 App 带到前面（三）
10. SwiftUI 按钮在这种面板里第一下点击有没有反应（三）
11. 真实的 CPU、唤醒次数、内存（四）
