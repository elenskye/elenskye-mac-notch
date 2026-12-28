# HANDOFF

## 现状（2026-12-28，v0.1.0 P1 做完）

- 建议**缩小范围**：先做适配器，外壳等实验（`docs/research/recommendation.md`）。站主还没定。
- 竞品反证在 `docs/research/competitors.md`，接口证据在 `docs/research/interfaces.md`；预调研已并入并删除。
- 没有代码，没碰别的仓库。

## 自检

- 三个仓库的引用照 `interfaces.md` 开头的提交核过，Pith 全部、Pomelo 和 Engine 抽查了要紧的。
- 竞品由子代理核实，要紧的几条（Atoll、Coucou、MCPProxy、Mac MCP、Vibe Island、CodeIsland）回到源码或官方页抽查过；其余没有逐条复查。
- 官方页链接能打开。GitHub 的网页在这个容器里打不开，改用克隆的源码核；只看简介的几个同名仓库没有克隆。

## 没做完的

- 没装、没运行任何竞品：Atoll 收起时的真实样子、各家的资源占用和焦点表现都未核实。
- 站主说的「Agent Notch」「NotchAgent」是哪两个没确认，只列了候选。
- 视觉方向没定：四个方向的源文件已在 `prototype/directions/`，等站主挑，定了写进 `docs/decisions.md`「视觉」。

## 下一期

等站主对建议表态，再照 `docs/plans/phase-2.md`；「对 P2、P3 的影响」写在 `recommendation.md` 末尾。P2 开工先问：`needs_you` 和配对请求算不算打断，P1 的证据见 `interfaces.md` 第二节第 4 条、第三节第 3 条。
