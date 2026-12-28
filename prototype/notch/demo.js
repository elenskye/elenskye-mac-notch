// 演示：编的数据、模拟的时钟、布景窗口、控制台。产品界面不依赖这里。
{
  const $ = (id) => document.getElementById(id);
  const MIN = 60e3;

  // ── 模拟的时钟：从 12 月 28 日 15:42 起，能往前拨 ──
  const zero = new Date(2026, 11, 28, 15, 42).getTime(), born = performance.now();
  let skip = 0;
  const now = () => zero + (performance.now() - born) + skip;

  // ── 造信号（格式照 docs/architecture.md 第二节，时间用毫秒）──
  let seq = 0, S;
  const id = (p) => p + '-' + ++seq;
  const TOOLS = {
    claude: ['pith', 'pith_save_note', 'local'], codex: ['pith', 'pdf_read', 'local', 'engine'], chatgpt: ['pith', 'pith_search', 'cloud'],
    gemini: ['pith', 'web_read', 'local', 'engine'], muse: ['pomelo', 'pomelo_todo', 'cloud'], agy: ['pith', 'pith_search', 'local'],
  };
  const call = (agent, ago = 0, state = 'ok') => {
    const [source, tool, origin, via] = TOOLS[agent];
    return { v: 1, source, kind: 'call', id: id('c'), state, agent, tool, origin, ...(via && { via }), at: now() - ago };
  };
  const pair = (source, agent) => ({ kind: 'pair', id: id('p'), state: 'waiting', agent, at: now(), expires_at: now() + 5 * MIN });
  const here = (source, role, agent) => ({ v: 1, source, kind: 'presence', id: id('m'), state: 'present', role, agent, locked: true, at: now() - 30 * MIN });
  const snap = (source, items, ago = 0) => ({ v: 1, source, writer: 'k3v9', rev: ++seq, at: now() - ago, ttl_s: 300, items });
  const n = (cid, value) => ({ kind: 'count', id: cid, state: cid === 'intake' ? 'waiting' : 'open', n: value, at: now() });
  const tunnel = (state, ago = 90 * MIN) => ({ kind: 'tunnel', id: 'remote', state, at: now() - ago });

  const base = () => ({
    status: { pith: snap('pith', [n('intake', 3), n('review', 12), tunnel('on')]), pomelo: snap('pomelo', [tunnel('on')]) },
    presence: [here('pith', 'app'), here('pomelo', 'app'), here('pith', 'mcp', 'claude'), here('pith', 'mcp', 'codex'), here('pomelo', 'mcp', 'claude')],
    calls: [call('claude', 4e3), call('codex', 48e3), call('muse', 3 * MIN), call('chatgpt', 8 * MIN, 'error'), call('claude', 13 * MIN)],
    engine: { readable: true, selfAt: null, cost: { usd: 0.42, ok: true } },
    wokeAt: null,
  });
  const quit = (s, source) => { s.presence = s.presence.filter((p) => !(p.source === source && p.role === 'app')); };
  const item = (source, kind, cid) => S.status[source]?.items?.find((i) => i.kind === kind && (!cid || i.id === cid));

  const SCENES = {
    '平常': base,
    '没事': () => { const s = base(); s.calls = [call('claude', 52 * MIN), call('codex', 130 * MIN)]; s.status.pith = snap('pith', [n('intake', 0), n('review', 12), tunnel('on')]); return s; },
    '配对': () => { const s = base(); s.status.pith.items.push(pair('pith', 'chatgpt')); return s; },
    '堆满': () => {
      const s = base();
      s.status.pith = snap('pith', [n('intake', 128), n('review', 340), tunnel('on'), pair('pith', 'chatgpt')]);
      s.status.pomelo.items.push(pair('pomelo', 'muse'));
      s.presence.push(here('pith', 'mcp', 'gemini'), here('pith', 'mcp', 'agy'));
      s.calls = [call('gemini', 2e3), call('claude', 9e3), call('agy', 30e3, 'cancelled'), call('codex', 70e3, 'error'), call('muse', 2 * MIN), call('chatgpt', 6 * MIN)];
      return s;
    },
    'Pith 没开': () => { const s = base(); s.status.pith.at = now() - 12 * MIN; quit(s, 'pith'); return s; },
    'Pith 卡住': () => { const s = base(); s.status.pith.at = now() - 7 * MIN; s.engine.cost.ok = false; return s; },
    '隧道断开': () => { const s = base(); s.status.pith.items[2] = tunnel('failed', 2 * MIN); return s; },
    '云端关了': () => { const s = base(); s.status.pith.items[2] = tunnel('off'); s.status.pomelo.items[0] = tunnel('off'); return s; },
    '刚睡醒': () => { const s = base(); s.status.pith.at = s.status.pomelo.at = now() - 2 * MIN; s.wokeAt = now(); return s; },
    '读不到': () => {
      const s = base();
      s.status.pith = null; s.presence = s.presence.filter((p) => p.source !== 'pith');
      s.calls = [call('muse', 3 * MIN), call('claude', 9 * MIN)].map((c) => ({ ...c, source: 'pomelo', tool: 'pomelo_todo' }));
      s.engine = { readable: false, selfAt: null, cost: null };
      return s;
    },
  };
  let scene = '平常', wake = null;

  // 心跳：App 活着就每 120 秒重写一次快照。「卡住」「读不到」时没有心跳。
  const alive = (source) => S.presence.some((p) => p.source === source && p.role === 'app') && S.status[source] && !(source === 'pith' && scene === 'Pith 卡住');
  const beat = (force) => {
    if (S.wokeAt && !force) return;
    for (const s of ['pith', 'pomelo']) if (alive(s)) { S.status[s].at = now(); S.status[s].rev++; }
  };
  setInterval(() => { beat(); Notch.changed(); }, 120e3);

  function play(name) {
    clearTimeout(wake);
    scene = name; S = SCENES[name]();
    Notch.setSignals(S, now);
    if (name === '刚睡醒') wake = setTimeout(() => { beat(true); S.wokeAt = null; changed(); }, 12e3);   // 写的一方给出新的，才算数
    paintWindows(); paintDeck();
  }
  const changed = () => { Notch.changed(); paintWindows(); };

  // ── 事件 ──
  const emit = (...calls) => { S.calls.push(...calls); if (S.calls.length > 60) S.calls.splice(0, S.calls.length - 60); };
  const intake = (d) => { const i = item('pith', 'count', 'intake'); if (i && alive('pith')) { i.n = Math.max(0, i.n + d); i.at = now(); beat(); } };
  const askPair = (source, agent) => { if (alive(source)) { S.status[source].items.push(pair(source, agent)); beat(); } };
  const EVENTS = [
    ...['claude', 'codex', 'chatgpt', 'gemini', 'muse', 'agy'].map((a) => [Model.AGENTS[a].name, () => emit(call(a)), Model.AGENTS[a].color]),
    ['失败', () => emit(call('codex', 0, 'error'))],
    ['入库 +1', () => intake(1)],
    ['入库 −1', () => intake(-1)],
    ['来配对', () => askPair('pith', 'chatgpt')],
    ['同时到', () => {
      const twice = call('claude');
      emit(call('claude'), twice, { ...twice }, call('codex', 0, 'error'), call('gemini'), call('muse', 40e3));   // 有重复的、有迟到的
      intake(2); askPair('pomelo', 'muse');
    }],
    ['过 5 分', () => { skip += 5 * MIN; beat(); }],
  ];

  // ── 屏幕和辅助 ──
  const mac = $('mac'), doc = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = null, letters = false;   // motion：null 跟随系统，true / false 是手动
  const calm = () => motion ?? reduce.matches;
  const paintMotion = () => { doc.dataset.motion = calm() ? 'off' : 'on'; };
  reduce.addEventListener('change', () => { paintMotion(); paintDeck(); });
  const SCREENS = [['桌面', 'desk'], ['全屏', 'full'], ['无刘海屏', 'plain']];

  // ── 布景窗口：点开 App 看得见结果；在 Pith 里处理一条，数字自己少一个 ──
  const WINS = { doc: '文稿', pith: 'Pith', pomelo: 'Pomelo' };
  let stack = ['pomelo', 'pith', 'doc'];
  const wins = {};
  for (const k of Object.keys(WINS)) {
    const w = document.createElement('section');
    w.className = 'win ' + k; w.setAttribute('aria-label', WINS[k] + '（布景）');
    w.innerHTML = `<button type="button" class="bar"><i></i><i></i><i></i><span>${WINS[k]}</span></button><div class="in"></div>`;
    w.addEventListener('pointerdown', () => front(k));
    w.querySelector('.bar').addEventListener('click', () => front(k));
    if (k === 'doc') w.lastChild.innerHTML = [46, 94, 88, 91, 62, 90, 84, 40].map((p) => `<div class="sk" style="width:${p}%"></div>`).join('');
    wins[k] = w; $('windows').append(w);
  }
  function front(k) {
    if (stack.at(-1) === k) return;
    stack = [...stack.filter((x) => x !== k), k];
    wins[k].classList.remove('rise'); void wins[k].offsetWidth; wins[k].classList.add('rise');
    paintWindows();
  }
  function paintWindows() {
    stack.forEach((k, i) => { wins[k].style.zIndex = i + 1; wins[k].classList.toggle('front', i === stack.length - 1); });
    for (const k of ['pith', 'pomelo']) {
      const running = S.presence.some((p) => p.source === k && p.role === 'app');
      wins[k].hidden = !running;
      const list = wins[k].lastChild, todo = [];
      for (const p of S.status[k]?.items ?? []) if (p.kind === 'pair' && p.expires_at > now())
        todo.push([Model.AGENTS[p.agent].color, 44, '配对', () => { S.status[k].items = S.status[k].items.filter((x) => x !== p); }]);
      const waiting = k === 'pith' ? item('pith', 'count', 'intake')?.n ?? 0 : 0;
      for (let i = 0; i < Math.min(waiting, 5); i++) todo.push(['#ff9b86', [58, 47, 66, 52, 61][(waiting - i) % 5], '入库', () => intake(-1)]);
      const focused = list.contains(document.activeElement);
      list.replaceChildren(...todo.map(([color, w, word, done]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'todo'; b.style.setProperty('--c', color);
        b.innerHTML = `<i></i><span class="sk" style="width:${w}%"></span><em>${word}</em>`;
        b.setAttribute('aria-label', '处理一条' + word);
        b.addEventListener('click', () => { done(); beat(); changed(); });
        return b;
      }), ...(todo.length ? [] : [70, 86, 52].map((p) => { const d = document.createElement('div'); d.className = 'sk'; d.style.width = p + '%'; return d; })));
      if (focused) (list.querySelector('button') ?? wins[k].querySelector('.bar')).focus();
    }
    const top = [...stack].reverse().find((k) => !wins[k].hidden);
    $('front').textContent = WINS[top];
  }
  Notch.onOpenApp((source) => {
    if (S.status[source] && !S.presence.some((p) => p.source === source && p.role === 'app')) {   // 没开的 App：打开它，信号就新了
      S.presence.push(here(source, 'app'));
      const t = item(source, 'tunnel');
      if (t && t.state !== 'off') { t.state = 'starting'; t.at = now(); setTimeout(() => { if (t.state === 'starting') { t.state = 'on'; t.at = now(); beat(); changed(); } }, 2500); }
      beat();
    }
    front(source); changed();
  });

  // ── 控制台 ──
  const GROUPS = ['场景', '事件', '屏幕'];
  let tab = 0;
  const chip = (text, on, act, color) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (color) { const i = document.createElement('i'); i.style.setProperty('--c', color); b.append(i); }
    b.append(text);
    if (on) b.refresh = () => b.setAttribute('aria-pressed', String(on()));
    b.addEventListener('click', act);
    return b;
  };
  const deck = [
    Object.keys(SCENES).map((k) => chip(k, () => scene === k, () => play(k))),
    EVENTS.map(([k, f, c]) => chip(k, null, () => { f(); changed(); }, c)),
    [
      ...SCREENS.map(([k, v]) => chip(k, () => mac.dataset.screen === v, () => { mac.dataset.screen = v; Notch.collapse(); paintDeck(); })),
      chip('减少动效', calm, () => { motion = !calm(); paintMotion(); paintDeck(); }),
      chip('不以颜色区分', () => letters, () => { letters = !letters; Notch.letters(letters); paintDeck(); }),
    ],
  ];
  const boxes = deck.map((list, i) => {
    const d = document.createElement('div');
    d.setAttribute('role', 'group'); d.setAttribute('aria-label', GROUPS[i]);
    d.append(...list);
    return d;
  });
  $('groups').append(...boxes);
  const tabs = GROUPS.map((g, i) => chip(g, () => tab === i, () => { tab = i; paintDeck(); }));
  $('tabs').append(...tabs);
  function paintDeck() {
    [...tabs, ...deck.flat()].forEach((b) => b.refresh?.());
    boxes.forEach((b, i) => b.classList.toggle('on', i === tab));
  }

  const clock = () => {
    const d = new Date(now());
    $('clock').innerHTML = `<i>${d.getMonth() + 1}月${d.getDate()}日 周${'日一二三四五六'[d.getDay()]} </i>${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  setInterval(clock, 1000); clock();
  paintMotion(); play('平常');
}
