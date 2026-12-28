// 产品界面：画出 Model.derive 的结果，管悬停、点击、固定、键盘。
// 外面只用四样：Notch.setSignals、Notch.changed、Notch.collapse、Notch.onOpenApp。
const Notch = (() => {
  const { AGENTS } = Model;
  const $ = (id) => document.getElementById(id);
  const root = $('notch'), strip = $('strip'), panel = $('panel'), screen = $('screen');
  const NAMES = { pith: 'Pith', pomelo: 'Pomelo', engine: 'Engine' };
  const STATES = { unknown: '未知', stale: '过期', down: '断开' };

  let signals = null, now = () => Date.now(), onOpenApp = () => {};
  let known = new Set(), order = [];
  let batch = null, due = null, ticker = null;

  const still = () => document.documentElement.dataset.motion === 'off';

  // ── 小工具 ──
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const svg = (cls, w, h, body, label) => {
    const t = document.createElement('template');
    t.innerHTML = `<svg class="${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${body}</svg>`;
    return t.content.firstChild;
  };
  const CLOUD = '<path d="M4.6 12.4a4 4 0 0 1-.5-8A5.4 5.4 0 0 1 14.3 5a3.8 3.8 0 0 1 .3 7.4z"/>';
  const MARKS = {
    ok: ['成', '<path d="M2 6.6L4.8 9.2 10 3"/>'],
    error: ['败', '<path d="M2.2 2.2l7.6 7.6M9.8 2.2L2.2 9.8"/>'],
    cancelled: ['取消', '<path d="M2.5 6h7"/>'],
  };
  const ago = (ms) => {
    if (ms == null) return '';
    const s = Math.floor(ms / 1e3);
    if (s < 2) return '刚刚';
    if (s < 60) return s + ' 秒';
    if (s < 3600) return Math.floor(s / 60) + ' 分';
    if (s < 86400) return Math.floor(s / 3600) + ' 时';
    return Math.floor(s / 86400) + ' 天';
  };
  // 字重表示新旧：刚发生的粗，久的细，但不细到看不清
  const weight = (ms) => (ms == null ? 340 : Math.round(Math.max(340, 780 - 82 * Math.log(1 + ms / 4e3))));
  const count = (n) => (n > 99 ? '99+' : String(n));

  // 动画的类用完就拿掉，不然隐藏再出现时会重放（隐藏时等不到 animationend，所以用定时）
  function once(e, cls, ms) {
    clearTimeout(e[cls]);
    e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls);
    e[cls] = setTimeout(() => e.classList.remove(cls), ms);
  }

  // 按 key 增删改，位置变了就平移过去
  function keyed(box, items, key, make, update) {
    const old = new Map([...box.children].map((e) => [e.dataset.key, e]));
    const from = new Map([...old].map(([k, e]) => [k, e.offsetTop]));
    const focused = box.contains(document.activeElement);
    const made = [];
    items.forEach((item, i) => {
      const k = String(key(item));
      let e = old.get(k);
      if (!e) { e = make(item); e.dataset.key = k; made.push(e); }
      old.delete(k);
      update(e, item);
      if (box.children[i] !== e) box.insertBefore(e, box.children[i] ?? null);
    });
    old.forEach((e) => e.remove());
    if (focused && !box.contains(document.activeElement)) strip.focus();
    if (!still() && open !== 'no') for (const e of box.children) {
      const dy = (from.get(e.dataset.key) ?? e.offsetTop) - e.offsetTop;
      if (dy) e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.85,.25,1)' });
    }
    return made;
  }

  function dot(agent) {
    const e = el('span', 'dot');
    e.style.setProperty('--c', AGENTS[agent].color);
    e.append(el('b', '', AGENTS[agent].short));
    e.setAttribute('role', 'img');
    e.setAttribute('aria-label', AGENTS[agent].name);
    return e;
  }
  // 圆点越久越小越暗：0 分钟 12px，15 分钟 6px
  function age(e, ms) {
    const t = Math.min(1, Math.log(1 + ms / 2e4) / Math.log(1 + 9e5 / 2e4));
    e.style.setProperty('--s', (12 - 6 * t).toFixed(1) + 'px');
    e.style.setProperty('--o', (1 - .4 * t).toFixed(2));
  }

  // 数字只淡入淡出
  function number(box, text, state, zero) {
    const cur = box.querySelector('.num:not(.out)');
    if (cur && cur.textContent === text && cur.dataset.state === state) return;
    if (!cur && !text) return;
    box.querySelectorAll('.num.out').forEach((e) => e.remove());
    if (cur) {
      if (still()) cur.remove();
      else { cur.classList.remove('in'); cur.classList.add('out'); setTimeout(() => cur.remove(), 250); }
    }
    if (!text) return;
    const e = el('span', 'num', text);
    e.dataset.state = state;
    if (zero) e.dataset.zero = '';
    if (text.length > 2) e.dataset.long = '';
    box.append(e);
    if (!still()) once(e, 'in', 400);
  }

  // ── 画 ──
  function draw(flash = new Set()) {
    if (!signals) return;
    const v = Model.derive(signals, now());

    // 左侧：次序不随新旧变，免得跳
    const ids = v.recent.map((r) => r.agent);
    order = order.filter((a) => ids.includes(a));
    for (const a of ids) if (!order.includes(a)) order.push(a);
    const byAgent = new Map(v.recent.map((r) => [r.agent, r]));
    keyed($('dots'), order.map((a) => byAgent.get(a)), (r) => r.agent, (r) => dot(r.agent), (e, r) => {
      age(e, r.age);
      if (flash.has(r.agent) && !still()) once(e, 'flash', 1150);
    });

    // 右侧
    const { n, stale } = v.waiting;
    $('total').style.setProperty('--k', 'var(--signal)');
    number($('total'), n ? count(n) : '', stale ? 'stale' : 'ok');
    root.dataset.empty = !order.length && !n ? 'yes' : 'no';
    strip.setAttribute('aria-label', ['Mac Notch', n && `${count(n)} 件等我${stale ? '，过期' : ''}`, order.length && `刚用过：${order.map((a) => AGENTS[a].name).join('、')}`].filter(Boolean).join('，'));

    // 花费
    const cost = $('cost');
    if (!cost.firstChild) cost.append(el('small', '', '24 时'), el('span', 'n'));
    number(cost.lastChild, v.cost.state === 'unknown' ? '?' : '$' + v.cost.usd.toFixed(2), v.cost.state);

    // 配对
    keyed($('pairs'), v.pairs, (p) => p.id, (p) => {
      const b = el('button');
      b.type = 'button'; b.dataset.app = p.source;
      b.append(dot(p.agent), el('span', '', AGENTS[p.agent].name),
        svg('pair', 30, 12, '<g stroke-width="1.6" stroke-linecap="round"><path d="M1 6h7M22 6h7"/><path d="M12 2a4 4 0 0 0 0 8M18 2a4 4 0 0 1 0 8"/></g>'),
        el('span', '', NAMES[p.source]), el('span', 'word go', '配对'));
      return b;
    }, () => {});

    // 三个来源
    keyed($('sources'), v.sources, (s) => s.source, (s) => {
      const e = el(s.source === 'engine' ? 'div' : 'button');
      if (s.source !== 'engine') { e.type = 'button'; e.dataset.app = s.source; }
      e.append(el('span', 'name', NAMES[s.source]), el('span', 'rest'));
      e.lastChild.style.cssText = 'display:flex;align-items:center;gap:8px';
      return e;
    }, (e, s) => {
      e.firstChild.style.fontWeight = weight(s.age);
      const sig = JSON.stringify([s.clients, s.cloud, s.unknown, s.source === 'engine' && ago(s.age)]);
      if (e.dataset.sig === sig) return;
      e.dataset.sig = sig;
      const parts = s.clients.map((a) => { const d = dot(a); d.setAttribute('aria-label', AGENTS[a].name + ' 在场'); return d; });
      if (s.cloud) parts.push(svg('cloud', 19, 13, CLOUD, '云端在线'));
      if (s.unknown) parts.push(el('span', 'ago', '?'));
      else if (s.source === 'engine') parts.push(el('span', 'ago', ago(s.age)));
      e.lastChild.replaceChildren(...parts);
    });

    // 入库、待核对
    for (const id of ['intake', 'review']) {
      const c = v[id];
      number($(id).lastElementChild, c.state === 'unknown' ? '?' : count(c.n), c.state, c.n === 0);
      $(id).setAttribute('aria-label', `${id === 'intake' ? '入库' : '待核对'} ${c.state === 'unknown' ? '未知' : count(c.n) + (c.state === 'stale' ? '，过期' : '')}`);
    }

    // 最近动态
    const made = keyed($('calls'), v.calls, (c) => c.id, (c) => {
      const li = el('li'), [word, path] = MARKS[c.state] ?? MARKS.cancelled;
      li.append(dot(c.agent), el('span', 'who', AGENTS[c.agent].name), el('span', 'tool', c.tool), svg('mark ' + c.state, 12, 12, path, word), el('span', 'ago'));
      return li;
    }, (li, c) => {
      li.querySelector('.who').style.fontWeight = weight(c.age);
      li.lastChild.textContent = ago(c.age);
      li.toggleAttribute('data-old', c.age == null || c.age > 12e4);
    });
    if (flash.size && !still()) made.forEach((e) => once(e, 'new', 650));

    // 说不准的
    keyed($('unsure'), v.unsure, (u) => u.id, (u) => {
      const b = el(u.source === 'engine' ? 'div' : 'button');
      if (u.source !== 'engine') { b.type = 'button'; b.dataset.app = u.source; }
      const name = el('span', 'name', NAMES[u.source]);
      if (u.what === 'cloud') name.append(svg('cloud hollow', 19, 13, CLOUD, '云端'));
      b.append(svg('ring', 14, 14, '<circle cx="7" cy="7" r="5.4" stroke-dasharray="2.3 2"/>'), name, el('span', 'word'), el('span', 'ago'));
      return b;
    }, (b, u) => {
      b.children[2].textContent = STATES[u.state];
      b.children[3].textContent = u.age == null ? '?' : ago(u.age);
    });

    size();
    clearTimeout(due);
    const next = Model.nextDue(signals, now());
    if (next) due = setTimeout(() => draw(), Math.min(next - now() + 20, 2 ** 31 - 1));
  }

  // 200 毫秒内来的合成一次刷新
  function changed(quiet) {
    const go = () => {
      batch = null;
      const flash = quiet ? new Set() : Model.flashes(signals, known, now());
      signals.calls.forEach((c) => known.add(c.id));
      draw(flash);
    };
    clearTimeout(batch);
    if (quiet) go(); else batch = setTimeout(go, 200);
  }

  // ── 展开、固定、收回 ──
  // no：收起；peek：悬停展开；pin：固定
  let open = 'no', timer = null, muted = false;
  function set(next) {
    clearTimeout(timer);
    if (open === next) return;
    const hadFocus = panel.contains(document.activeElement);
    open = next;
    root.dataset.open = next;
    strip.setAttribute('aria-expanded', String(next !== 'no'));
    if (next === 'no' && hadFocus) strip.focus({ preventScroll: true });
    panel.inert = next === 'no';
    clearInterval(ticker);
    if (next !== 'no') { panel.scrollTop = 0; draw(); ticker = setInterval(() => draw(), 1000); }   // 展开时重读一遍，秒数才走
  }
  function size() {
    const W = screen.clientWidth, H = screen.clientHeight;
    root.style.setProperty('--pw', Math.min(584, W - 20) + 'px');
    root.style.setProperty('--pmax', H - 38 - 10 + 'px');
    root.style.setProperty('--ph', 38 + panel.offsetHeight + 'px');
  }
  const sizer = new ResizeObserver(size);
  sizer.observe(screen); sizer.observe(panel);

  root.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch') return;
    clearTimeout(timer);
    if (open === 'no' && !muted) timer = setTimeout(() => set('peek'), 90);   // 路过不算
  });
  root.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return;
    clearTimeout(timer);
    muted = false;
    if (open === 'peek') timer = setTimeout(() => set('no'), 260);
  });
  strip.addEventListener('click', () => {
    if (open === 'pin') { muted = root.matches(':hover') && matchMedia('(hover: hover)').matches; set('no'); }   // 指针还在上面，别马上又展开
    else set('pin');
  });
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-app]');
    if (!b) return;
    muted = matchMedia('(hover: hover)').matches && root.matches(':hover');
    set('no');
    onOpenApp(b.dataset.app);
  });

  // 键盘：Tab 到刘海，回车固定或收回，上下选行，回车打开，Esc 收回
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open !== 'no') { muted = root.matches(':hover'); set('no'); return; }
    if (!root.contains(document.activeElement) || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    if (open !== 'pin') set('pin');
    const rows = [strip, ...panel.querySelectorAll('button')];
    const i = rows.indexOf(document.activeElement);
    const to = { ArrowDown: Math.min(rows.length - 1, i + 1), ArrowUp: Math.max(0, i - 1), Home: 0, End: rows.length - 1 }[e.key];
    rows[to].focus();
  });

  return {
    setSignals(s, clock) { signals = s; if (clock) now = clock; known = new Set(); order = []; changed(true); },
    changed,
    collapse: () => set('no'),
    onOpenApp: (f) => { onOpenApp = f; },
    letters: (on) => { root.dataset.letters = on ? 'yes' : 'no'; },
  };
})();
