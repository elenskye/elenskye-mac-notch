// 状态模型：把三个来源的原始信号读成界面要画的样子。不碰界面，不碰时钟（now 由外面给，毫秒）。
// 格式和规则照 docs/architecture.md 第二、三节；「等我」照 docs/product.md。
const Model = (() => {
  const VERSION = 1;
  const RECENT = 15 * 60e3;   // 收起时：最近 15 分钟用过
  const FUTURE = 60e3;        // 比现在晚 1 分钟以上：不写时间，排最后
  const LATE = 10e3;          // 迟到 10 秒以上：不闪光
  const MAX_DOTS = 4, MAX_CALLS = 5;

  const AGENTS = {
    claude:  { name: 'Claude',  short: 'Cl', color: '#ffd873' },
    chatgpt: { name: 'ChatGPT', short: 'Gp', color: '#2fb562' },
    codex:   { name: 'Codex',   short: 'Cx', color: '#7fe3f5' },
    gemini:  { name: 'Gemini',  short: 'Ge', color: '#4a78ff' },
    muse:    { name: 'Muse',    short: 'Mu', color: '#df7cff' },
    agy:     { name: 'AGY',     short: 'Ag', color: '#a5813f' },
    other:   { name: '其他',    short: '··', color: '#8f8b84' },
  };
  const agentOf = (id) => (AGENTS[id] ? id : 'other');

  // 一家 App（Pith、Pomelo）
  function readApp(source, signals, now) {
    const snap = signals.status[source];
    const here = signals.presence.filter((p) => p.source === source && p.locked);
    const appUp = here.some((p) => p.role === 'app');
    const clients = [...new Set(here.filter((p) => p.role === 'mcp').map((p) => agentOf(p.agent)))];

    // 从没读到过、坏了、版本不认得：未知，不写 0
    if (!snap || snap.v !== VERSION || !Array.isArray(snap.items)) {
      return { source, state: 'unknown', at: null, clients, tunnel: null, pairs: [], counts: {}, appUp };
    }
    const fresh = appUp && now - snap.at <= snap.ttl_s * 1e3;
    const counts = {};
    for (const i of snap.items) if (i.kind === 'count') counts[i.id] = { n: i.n, state: fresh ? 'ok' : 'stale', at: snap.at };

    let tunnel = null;
    const t = snap.items.find((i) => i.kind === 'tunnel');
    if (t && t.state !== 'off') {                                  // 站主自己关的：不显示
      if (!appUp) tunnel = { state: 'down', at: snap.at };          // 写的进程不在了
      else if (t.state !== 'on') tunnel = { state: 'down', at: t.at };
      else if (!fresh || snap.at < (signals.wokeAt ?? -Infinity)) tunnel = { state: 'stale', at: snap.at };
      else tunnel = { state: 'ok', at: t.at };
    }
    // 配对请求只在那个 App 的内存里：App 没开就没有
    const pairs = !appUp ? [] : snap.items
      .filter((i) => i.kind === 'pair' && i.expires_at > now)
      .map((i) => ({ id: i.id, source, agent: agentOf(i.agent), at: i.at, expires_at: i.expires_at }));

    return { source, state: fresh ? 'ok' : 'stale', at: snap.at, clients, tunnel, pairs, counts, appUp };
  }

  function readCalls(list, now) {
    const seen = new Map();
    for (const c of list) if (c.kind === 'call' && !seen.has(c.id)) seen.set(c.id, c);  // 按 id 去重
    const rank = (c) => (c.at - now > FUTURE ? -Infinity : c.at);
    return [...seen.values()]
      .sort((a, b) => rank(b) - rank(a))
      .map((c) => ({ ...c, agent: agentOf(c.agent), age: c.at - now > FUTURE ? null : Math.max(0, now - c.at) }));
  }

  function derive(signals, now) {
    const pith = readApp('pith', signals, now), pomelo = readApp('pomelo', signals, now);
    const apps = [pith, pomelo];
    const calls = readCalls(signals.calls, now);

    // 收起时的左侧
    const byAgent = new Map();
    for (const c of calls) if (c.age !== null && c.age <= RECENT && !byAgent.has(c.agent)) byAgent.set(c.agent, c);
    const recent = [...byAgent.values()].slice(0, MAX_DOTS).map((c) => ({ agent: c.agent, age: c.age, id: c.id }));

    // 收起时的右侧
    const pairs = apps.flatMap((a) => a.pairs);
    const intake = pith.counts.intake ?? { n: null, state: 'unknown', at: null };
    const review = pith.counts.review ?? { n: null, state: 'unknown', at: null };
    const waiting = { n: pairs.length + (intake.n ?? 0), stale: intake.state === 'stale' && intake.n > 0 };

    // 三个来源的行
    const lastUse = (s) => {
      const c = calls.find((x) => x.age !== null && (x.via === 'engine' ? 'engine' : x.source) === s);
      return c ? c.age : null;
    };
    const eng = signals.engine;
    const engineAge = eng.readable ? [lastUse('engine'), eng.selfAt ? Math.max(0, now - eng.selfAt) : null]
      .filter((x) => x !== null).sort((a, b) => a - b)[0] ?? null : null;
    const sources = [
      ...apps.map((a) => ({ source: a.source, clients: a.clients, cloud: a.tunnel?.state === 'ok', unknown: a.state === 'unknown', age: lastUse(a.source) })),
      { source: 'engine', clients: [], cloud: false, unknown: !eng.readable, age: engineAge },
    ];
    const cost = !eng.cost ? { state: 'unknown' } : { state: eng.cost.ok ? 'ok' : 'stale', usd: eng.cost.usd };

    // 说不准的：只列来源和隧道，不列 Agent
    const unsure = [];
    for (const a of apps) {
      if (a.state === 'unknown') { unsure.push({ id: a.source, source: a.source, what: 'source', state: 'unknown', age: null }); continue; }
      const hasCounts = Object.keys(a.counts).length > 0;
      const row = a.state === 'stale' && (hasCounts || a.appUp);
      if (row) unsure.push({ id: a.source, source: a.source, what: 'source', state: 'stale', age: now - a.at });
      if (a.tunnel && a.tunnel.state !== 'ok' && !(row && a.tunnel.state === 'stale'))
        unsure.push({ id: a.source + '-cloud', source: a.source, what: 'cloud', state: a.tunnel.state, age: Math.max(0, now - a.tunnel.at) });
    }
    if (!eng.readable) unsure.push({ id: 'engine', source: 'engine', what: 'source', state: 'unknown', age: null });

    return { recent, waiting, pairs, sources, intake, review, cost, calls: calls.slice(0, MAX_CALLS), unsure };
  }

  // 这一批里哪几家该闪一次光：新的、没迟到的，同一家只算一次
  function flashes(signals, known, now) {
    const out = new Set();
    for (const c of signals.calls) if (!known.has(c.id) && Math.abs(now - c.at) <= LATE) out.add(agentOf(c.agent));
    return out;
  }

  // 下一个要到期的时刻；没有就是 null（没有东西要到期就没有定时器）
  function nextDue(signals, now) {
    const due = [];
    for (const s of ['pith', 'pomelo']) {
      const snap = signals.status[s];
      if (!snap?.items) continue;
      due.push(snap.at + snap.ttl_s * 1e3 + 1);
      for (const i of snap.items) if (i.kind === 'pair') due.push(i.expires_at);
    }
    for (const c of signals.calls) due.push(c.at + RECENT + 1);
    const next = due.filter((t) => t > now);
    return next.length ? Math.min(...next) : null;
  }

  return { AGENTS, derive, flashes, nextDue };
})();
if (typeof module !== 'undefined') module.exports = Model;
