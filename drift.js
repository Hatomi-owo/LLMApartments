// AI 漂流记：选人、翻年份；左边书页，右边她的手机；底下十三个人的资产赛跑
// 数据：GET /api/drift（人物 + 已写的年份）、GET /api/drift/<id>/<年份>（一章，格式见 drift/章节格式.md）
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => {
  n = Number(n) || 0;
  const a = Math.abs(n);
  if (a >= 1e8) return `${(n / 1e8).toFixed(a >= 1e10 ? 0 : a >= 1e9 ? 1 : 2)} 亿`;
  if (a >= 1e4) return `${(n / 1e4).toFixed(a >= 1e6 ? 0 : 1)} 万`;
  return `${Math.round(n)} 元`;
};
const HOME_EP = 'index.html#ep-124'; // 番外「大屏幕」，在公寓里播
const TABS = [
  ['money', '¥', '资产'],
  ['stuff', '▤', '东西'],
  ['quote', '↗', '行情'],
  ['chat', '✉', '群聊'],
  ['goal', '◎', '目标'],
];
const S = { idx: null, who: null, year: 1980, tab: 'chat', ch: null, chat: [], cache: new Map(), shown: 1, seen: 0, mode: 'girl', pickG: null, pickI: null, hit: -1 };
const G = (id) => S.idx.girls.find((g) => g.id === id);
const face = (g) => (g?.art?.portrait ? `background-image:url('${encodeURI(g.art.portrait)}')` : '');

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) return null;
  return r.json();
}
async function chapter(id, year) {
  const k = `${id}-${year}`;
  if (!G(id).chapters.some((c) => c.year === year)) return null; // 没写的年份不去要（省得控制台一串 404）
  if (!S.cache.has(k)) S.cache.set(k, await getJson(`/api/drift/${id}/${year}`));
  return S.cache.get(k);
}

// 群聊一年一份，13 个人共用
async function yearChat(year) {
  const k = `chat-${year}`;
  if (!S.cache.has(k)) S.cache.set(k, (await getJson(`/api/drift/chat/${year}`))?.messages || []);
  return S.cache.get(k);
}

function readHash() {
  const m = /^#([a-z]+)-(\d{4})$/.exec(location.hash);
  const yr = (y) => Math.min(S.idx.last, Math.max(S.idx.first, +y));
  if (m && m[1] === 'chat') return { mode: 'chat', year: yr(m[2]) };
  if (m && G(m[1])) return { who: m[1], year: yr(m[2]) };
  const g = S.idx.girls.find((x) => x.chapters.length) || S.idx.girls[0];
  return { who: g.id, year: g.chapters[0]?.year || S.idx.first };
}

function setMode(m) {
  S.mode = m;
  document.body.classList.toggle('mode-chat', m === 'chat');
  for (const b of document.querySelectorAll('#modes button')) b.setAttribute('aria-selected', String(b.dataset.m === m));
  $('#ph-cap').textContent = m === 'chat' ? '中转站公寓 1980 · 点一条消息，看她那边发生了什么' : '她的手机 · 只有她看得见';
}

async function go(who, year, push = true) {
  setMode('girl');
  S.who = who;
  S.year = year;
  if (push) history.replaceState(null, '', `#${who}-${year}`);
  document.documentElement.style.setProperty('--k', G(who).color);
  renderGirls();
  renderStrip();
  [S.ch, S.chat] = await Promise.all([chapter(who, year), yearChat(year)]);
  if (S.who !== who || S.year !== year) return; // 翻得太快，这一章已经不是要看的了
  S.shown = 1; // 一章从第一段开始，点一下出下一段，群聊跟着走
  S.seen = visibleChat().length; // 一开始就看得到的不算「新消息」
  renderBook(true);
  renderPhone();
  renderRace();
}

function renderGirls() {
  $('#girls').innerHTML = S.idx.girls
    .map((g) => `<button class="gb" data-g="${esc(g.id)}" ${g.id === S.who ? 'aria-current="true"' : ''} style="--k:${esc(g.color)}"><span class="face" style="${face(g)}"></span>${esc(g.name)}<span class="cnt">${g.chapters.length ? `${g.chapters.length} 章` : '未开写'}</span></button>`)
    .join('');
}

function renderStrip() {
  const has = new Set(S.mode === 'chat' ? S.idx.girls.flatMap((x) => x.chapters.map((c) => c.year)) : G(S.who).chapters.map((c) => c.year));
  let h = '';
  for (let y = S.idx.first; y <= S.idx.last; y++) h += `<button class="yr${has.has(y) ? ' has' : ''}${y % 10 === 0 ? ' dec' : ''}" role="tab" aria-selected="${y === S.year}" data-y="${y}">${y}</button>`;
  const strip = $('#strip');
  strip.innerHTML = h;
  strip.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('#prev').disabled = S.year <= S.idx.first;
  $('#next').disabled = S.year >= S.idx.last;
}

// 读到第几段 → 群聊只显示到那段的月份为止（「7 月–8 月」取 8；没写月份就按段数估）
const total = () => S.ch?.events?.length || 0;
const allShown = () => !S.ch || S.shown >= total();
function cutoff() {
  if (allShown()) return null;
  const evs = S.ch.events.slice(0, S.shown);
  const m = Math.max(0, ...evs.flatMap((e) => [...String(e.when || '').matchAll(/(\d{1,2})\s*月/g)].map((x) => +x[1])).filter((x) => x >= 1 && x <= 12));
  const mm = m || Math.max(1, Math.round((12 * S.shown) / total()));
  return `${S.year}-${String(mm).padStart(2, '0')}-31`;
}
function visibleChat() {
  const c = cutoff();
  return [...(S.chat || []), ...(S.ch?.chat || [])]
    .map((m, i) => ({ m, i }))
    .sort((a, b) => String(a.m.date || '').localeCompare(String(b.m.date || '')) || a.i - b.i)
    .map(({ m }) => m)
    .filter((m) => !c || String(m.date || '') <= c);
}

function reveal(all = false) {
  if (allShown()) return;
  const from = S.shown;
  S.shown = all ? total() : S.shown + 1;
  renderBook(false);
  renderPhone();
  const sec = $('#book').querySelectorAll('.ev')[from];
  sec?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

const paras = (t) => String(t || '').split(/\n\s*\n/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

function renderBook(turn) {
  const g = G(S.who);
  const ch = S.ch;
  const book = $('#book');
  book.classList.remove('reading');
  if (turn) {
    book.classList.remove('turn');
    void book.offsetWidth;
    book.classList.add('turn');
  }
  if (!ch) {
    const next = g.chapters.find((c) => c.year > S.year) || g.chapters.at(-1);
    book.innerHTML = `<div class="empty"><div class="yearline" style="justify-content:center">${S.year} 年 · ${esc(g.name)}</div>
      <h2>这一年还没写</h2>
      <p class="first">「${esc(g.firstLine || '……')}」</p>
      <dl class="prof">
        <dt>起点</dt><dd>${esc(g.start)} · ${esc(g.city)}</dd>
        <dt>公司</dt><dd>${esc(g.company)}${g.companyWhy ? `<br><small>${esc(g.companyWhy)}</small>` : ''}</dd>
        <dt>两个模型</dt><dd>写代码的「${esc(g.codeModel)}」，写作的「${esc(g.writeModel)}」</dd>
        <dt>XX 娘</dt><dd>${esc(g.avatar)}</dd>
        <dt>子智能体</dt><dd>${g.subagents.map((s) => `${esc(s.name)}：${esc(s.good)}`).join('<br>')}</dd>
      </dl>
      ${next ? `<p style="margin-top:24px"><button class="yb" style="width:auto;padding:0 18px;border-radius:99px;color:var(--ink);background:#f4f2ea;border:0" data-jump="${next.year}">去看 ${next.year} 年</button></p>` : ''}</div>`;
    return;
  }
  const a = ch.assets || {};
  const evs = ch.events || [];
  const done = allShown();
  const nextEv = evs[S.shown];
  book.classList.toggle('reading', !done);
  book.innerHTML = `<div class="yearline"><span>${ch.year} 年 · ${esc(g.name)}</span><span>${esc(ch.phone?.city || '')}</span>${ch.byMonth ? '<span class="tag">按月份</span>' : ''}${ch.sample ? '<span class="tag">格式样例，正式稿还没写</span>' : ''}</div>
    <h2>${esc(ch.title)}</h2>
    ${evs.slice(0, done ? evs.length : S.shown).map((e, i) => `<section class="ev${!turn && i === S.shown - 1 ? ' fresh' : ''}"><h3><span class="no">${esc(e.no)}</span>${esc(e.title)}${e.when ? `<small>${esc(e.when)}</small>` : ''}</h3>${paras(e.text)}</section>`).join('')}
    ${done ? '' : `<div class="more"><button class="next" data-more>点一下，接着看 ${esc(nextEv?.no || '下一段')}${nextEv?.when ? ` <small>${esc(nextEv.when)}</small>` : ''}</button><button class="link" data-all>全部展开</button><p>点正文任意地方也行 · 群聊会跟着更新到这一段</p></div>`}
    ${done && ch.news?.length ? `<div class="box"><h4>这一年的同学们和行业</h4><ul>${ch.news.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
    ${done && a.rows?.length ? `<div class="box"><h4>资产总值表 · ${ch.year} 年底</h4><table class="asset"><thead><tr><th>类别</th><th>项目</th><th>数量</th><th class="n">折合人民币</th></tr></thead><tbody>${a.rows.map((r) => `<tr><td>${esc(r.kind)}</td><td>${esc(r.name)}</td><td>${esc(r.amount)}</td><td class="n">${fmt(r.cny)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">合计</td><td class="n">${fmt(a.total)}</td></tr></tfoot></table>${a.rate ? `<p class="rate">汇率：${esc(a.rate)}</p>` : ''}</div>` : ''}
    ${done && ch.year === S.idx.last ? homeward() : ''}`;
}

const homeward = () => `<div class="box homeward"><h4>番外 · 大屏幕</h4><p>跨年夜的零点，每个人面前突然多了一块很大的屏幕：带一成的钱回公寓，还是带同伴送的礼物？</p><a href="${HOME_EP}">回公寓 →</a></div>`;

function renderPhone() {
  if (S.mode === 'chat') return renderChatPhone();
  const g = G(S.who);
  const ch = S.ch;
  const ph = ch?.phone || {};
  const c = cutoff();
  $('#ph-status').innerHTML = `<span>${esc(c ? c.slice(0, 7) : ph.date || `${S.year}`)}</span><span>${esc(ph.city || g.city)} · 群聊 13</span>`;
  const vis = ch ? visibleChat().length : 0;
  const unread = S.tab === 'chat' ? 0 : Math.max(0, vis - S.seen);
  $('#ph-tabs').innerHTML = TABS.map(([k, ic, name]) => `<button class="pt" role="tab" aria-selected="${k === S.tab}" data-t="${k}"><b>${ic}</b>${name}${k === 'chat' && unread ? `<span class="badge">${unread}</span>` : ''}</button>`).join('');
  const body = $('#ph-body');
  if (!ch) {
    body.innerHTML = `<p class="none">${S.year} 年还没写到<br>手机里空空的</p>`;
    return;
  }
  const keep = S.tab === S.lastTab ? body.scrollTop : 0;
  body.innerHTML = { money, stuff, quote, chat, goal }[S.tab](g, ch);
  if (S.tab === 'chat') {
    const first = body.querySelector('.new');
    body.scrollTop = body.scrollHeight;
    if (first) first.scrollIntoView({ block: 'nearest' });
  } else body.scrollTop = keep;
  S.lastTab = S.tab;
}

function money(g, ch) {
  const a = ch.assets || {};
  const prev = g.chapters.filter((c) => c.year < ch.year).at(-1);
  const d = prev?.total ? (a.total - prev.total) / prev.total : null;
  const rows = (a.rows || []).slice().sort((x, y) => (y.cny || 0) - (x.cny || 0));
  const max = Math.max(1, ...rows.map((r) => r.cny || 0));
  return `<div class="card loc"><span class="pin">${esc((ch.phone?.city || '?')[0])}</span><div><b>${esc(ch.phone?.city || '')}</b><br><small style="color:#8a90b5">${esc(ch.phone?.where || '')}</small></div></div>
    <p class="app-h">总资产（人民币）</p><p class="big">${fmt(a.total)}</p>
    ${d != null ? `<p class="delta ${d >= 0 ? 'up' : 'down'}">比 ${prev.year} 年 ${d >= 0 ? '+' : ''}${(d * 100).toFixed(d > 10 ? 0 : 1)}%</p>` : ''}
    <div class="card">${rows.map((r) => `<div class="row"><div>${esc(r.name)}<small>${esc(r.kind)} · ${esc(r.amount)}</small><div class="bar"><i style="width:${(((r.cny || 0) / max) * 100).toFixed(1)}%"></i></div></div><div class="v">${fmt(r.cny)}</div></div>`).join('') || '<p class="none">没有资产</p>'}</div>
    ${a.rate ? `<p class="app-h">${esc(a.rate)}</p>` : ''}
    ${ch.phone?.notes?.length ? `<p class="app-h">备忘录</p><div class="card">${ch.phone.notes.map((n) => `<div class="row"><div>${esc(n)}</div></div>`).join('')}</div>` : ''}`;
}

function stuff(g, ch) {
  const p = ch.phone || {};
  return `<p class="app-h">手里的东西</p><div class="card">${(p.items || []).map((i) => `<div class="row"><div>${esc(i.name)}${i.note ? `<small>${esc(i.note)}</small>` : ''}</div><div class="v">${esc(i.qty)}</div></div>`).join('') || '<p class="none">两手空空</p>'}</div>
    <p class="app-h">子智能体</p><div class="card">${(p.subagents || g.subagents.map((s) => ({ name: s.name, doing: s.trait }))).map((s) => `<div class="row"><div>${esc(s.name)}<small>${esc(s.doing)}</small></div></div>`).join('')}</div>`;
}

function quote(g, ch) {
  const q = ch.phone?.quotes || [];
  return `<p class="app-h">${ch.year} 年底的行情</p><div class="card">${q.map((x) => `<div class="row"><div>${esc(x.name)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</div><div class="v">${esc(x.price)}</div></div>`).join('') || '<p class="none">没记行情</p>'}</div>
    <p class="app-h">她脑子里记得未来；手机上不了 2026 年的网。</p>`;
}

function chat(g, ch) {
  let day = '';
  const list = visibleChat();
  const seen = S.seen;
  S.seen = list.length;
  return (
    `<p class="app-h">中转站公寓 1980（13）</p>` +
    (list
      .map((m, i) => {
        const nw = seen && i >= seen ? ' new' : '';
        const sep = m.date && m.date !== day ? `<p class="day${nw}">${esc((day = m.date))}</p>` : '';
        if (m.from === 'system') return `${sep}<p class="sys${nw}">${esc(m.text)}</p>`;
        const who = G(m.from);
        return `${sep}<div class="msg${m.from === g.id ? ' me' : ''}${nw}"><span class="av" style="${face(who)}" title="${esc(who?.name || m.from)}"></span><div class="bub"><small>${esc(who?.name || m.from)}</small>${esc(m.text)}</div></div>`;
      })
      .join('') || '<p class="none">这一年群里还很安静</p>') + (allShown() ? '' : '<p class="sys">……读到下一段，群里还会有新消息</p>')
  );
}

function goal(g, ch) {
  const st = ch.goals || {};
  const pick = (no) => (S.idx.fixed.includes(no) ? { d: '做' } : g.picks[no] || { d: '做' });
  const line = (key, name, sub, off) => {
    const s = off ? '不做' : st[key] || '未开始';
    return `<div class="gl${off ? ' off' : ''}"><span class="st s-${esc(s)}">${esc(s)}</span><div>${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  };
  const common = S.idx.goals.map((x) => {
    const p = pick(x.no);
    return { x, p, off: p.d === '不做' };
  });
  return `<p class="app-h">专属目标</p><div class="card">${g.ownGoals.map((t, i) => line(`p${i + 1}`, t, '', false)).join('')}</div>
    <p class="app-h">共同目标</p><div class="card">${common
      .sort((a, b) => a.off - b.off)
      .map(({ x, p, off }) => line(String(x.no), x.short || x.text, p.d === '改' ? `她的版本：${p.to}` : off ? p.why : '', off))
      .join('')}</div>`;
}

function renderRace() {
  const y = S.year;
  const list = S.idx.girls.map((g) => {
    const c = g.chapters.filter((c) => c.year <= y && c.total > 0).at(-1);
    return { g, c };
  });
  list.sort((a, b) => (b.c?.total || -1) - (a.c?.total || -1));
  let rank = 0;
  $('#board').innerHTML = list
    .map(({ g, c }) => (c ? `<li data-g="${esc(g.id)}" class="${g.id === S.who ? 'on' : ''}"><span class="rk">${++rank}</span><span class="dot" style="background:${esc(g.color)}"></span><span>${esc(g.name)}${c.year < y ? ` <small style="color:#8a90b5">${c.year}</small>` : ''}</span><span class="v">${fmt(c.total)}</span></li>` : `<li class="nil"><span class="rk">–</span><span class="dot" style="background:${esc(g.color)};opacity:.4"></span><span>${esc(g.name)}</span><span class="v">还没写到</span></li>`))
    .join('');
  const n = list.filter((x) => x.c).length;
  $('#race-title').textContent = `${y} 年底，十三个地球的资产`;
  $('#race-sub').textContent = n ? `已经写到 ${y} 年的有 ${n} 个人。曲线是对数刻度：每往上一格，钱多十倍。` : '还没有人写到这一年。';
  draw();
}

const chartSvg = $('#chart');
function draw() {
  if (!S.idx) return;
  const W = chartSvg.clientWidth;
  const H = chartSvg.clientHeight;
  if (!W || !H) return;
  const all = S.idx.girls.flatMap((g) => g.chapters.filter((c) => c.total > 0));
  const narrow = W < 520;
  const padL = narrow ? 44 : 60, padR = 14, padT = 14, padB = 30;
  const lastYear = Math.min(S.idx.last, Math.max(S.idx.first + 10, ...all.map((c) => c.year + 3), S.year + 1));
  const x = (yr) => padL + ((yr - S.idx.first) / (lastYear - S.idx.first)) * (W - padL - padR);
  const maxV = Math.max(1e4, ...all.map((c) => c.total));
  const lo = 3, hi = Math.ceil(Math.log10(maxV * 1.2));
  const yv = (v) => padT + (1 - (Math.log10(Math.max(v, 10 ** lo)) - lo) / (hi - lo)) * (H - padT - padB);
  let s = '';
  for (let e = lo; e <= hi; e++) {
    const yy = yv(10 ** e);
    s += `<line x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}" stroke="#2c3566" stroke-width="1"/>`;
    if (!narrow || e % 2 === 1) s += `<text x="${padL - 8}" y="${yy + 4}" text-anchor="end" fill="#8a90b5" font-size="12">${fmt(10 ** e).replace(' ', '')}</text>`;
  }
  const step = lastYear - S.idx.first > 30 ? 10 : 5;
  for (let yr = S.idx.first; yr <= lastYear; yr += step) s += `<text x="${x(yr)}" y="${H - 8}" text-anchor="middle" fill="#8a90b5" font-size="12">${yr}</text>`;
  s += `<line x1="${x(S.year)}" x2="${x(S.year)}" y1="${padT}" y2="${H - padB}" stroke="#f3efe3" stroke-opacity=".35" stroke-dasharray="4 4"/>`;
  const order = S.idx.girls.slice().sort((a, b) => (a.id === S.who) - (b.id === S.who)); // 选中的那条最后画，压在最上面
  for (const g of order) {
    const pts = g.chapters.filter((c) => c.total > 0);
    if (!pts.length) continue;
    const me = g.id === S.who;
    const d = pts.map((c, i) => `${i ? 'L' : 'M'}${x(c.year).toFixed(1)},${yv(c.total).toFixed(1)}`).join('');
    s += `<path d="${d}" fill="none" stroke="${esc(g.color)}" stroke-width="${me ? 3.5 : 2}" stroke-opacity="${me ? 1 : 0.6}" stroke-linejoin="round"/>`;
    for (const c of pts) s += `<circle cx="${x(c.year).toFixed(1)}" cy="${yv(c.total).toFixed(1)}" r="${me ? 4.5 : 3}" fill="${esc(g.color)}"><title>${esc(g.name)} ${c.year}：${fmt(c.total)}</title></circle>`;
    const l = pts.at(-1);
    if (!narrow || me) s += `<text x="${x(l.year) + 7}" y="${yv(l.total) + 4}" fill="${esc(g.color)}" font-size="12">${esc(g.name)}</text>`;
  }
  chartSvg.innerHTML = s;
}
const ro = new ResizeObserver(draw);
ro.observe(chartSvg);


// ── 群聊主线：群聊当主线，点一条消息 → 右边翻到她这一年的那一段 ──
const sortedChat = () => (S.chat || []).map((m, i) => ({ m, i })).sort((a, b) => String(a.m.date || '').localeCompare(String(b.m.date || '')) || a.i - b.i).map(({ m }) => m);

async function goChat(year, push = true) {
  setMode('chat');
  S.year = year;
  S.pickG = null;
  S.pickI = null;
  S.hit = -1;
  S.ch = null;
  if (push) history.replaceState(null, '', `#chat-${year}`);
  document.documentElement.style.setProperty('--k', '#8a90b5');
  renderStrip();
  const c = await yearChat(year);
  if (S.mode !== 'chat' || S.year !== year) return;
  S.chat = c;
  S.list = sortedChat();
  renderChatPhone(true);
  renderSide(true);
  renderRace();
}

function renderChatPhone(top = false) {
  const body = $('#ph-body');
  const keep = body.scrollTop;
  $('#ph-status').innerHTML = `<span>${S.year}</span><span>群聊 13 人</span>`;
  $('#ph-tabs').innerHTML = '';
  let day = '';
  body.innerHTML =
    `<p class="app-h">中转站公寓 1980（13）· ${S.year} 年</p>` +
    ((S.list || [])
      .map((m, i) => {
        const sep = m.date && m.date !== day ? `<p class="day">${esc((day = m.date))}</p>` : '';
        if (m.from === 'system') return `${sep}<p class="sys">${esc(m.text)}</p>`;
        const who = G(m.from);
        const can = who && who.chapters.some((c) => c.year === S.year);
        return `${sep}<div class="msg${i === S.pickI ? ' on' : ''}${can ? '' : ' nolink'}" ${can ? `data-i="${i}" data-from="${esc(m.from)}" role="button" tabindex="0" title="看${esc(who.name)} ${S.year} 年的这一段"` : ''} style="--k:${esc(who?.color || '#8a90b5')}"><span class="av" style="${face(who)}"></span><div class="bub"><small>${esc(who?.name || m.from)}</small>${esc(m.text)}</div></div>`;
      })
      .join('') || '<p class="none">这一年群里还很安静</p>');
  body.scrollTop = top ? 0 : keep;
}

// 消息的月份 → 她那章的第几段（「1 月–3 月」这种按范围对；没写月份就按全年比例估）
function evFor(ch, month) {
  const evs = ch?.events || [];
  if (!evs.length || !month) return -1;
  const rng = evs.map((e) => {
    const ms = [...String(e.when || '').matchAll(/(\d{1,2})\s*月/g)].map((x) => +x[1]).filter((x) => x >= 1 && x <= 12);
    return ms.length ? [Math.min(...ms), Math.max(...ms)] : null;
  });
  if (rng.some(Boolean)) {
    const i = rng.findIndex((r) => r && month >= r[0] && month <= r[1]);
    if (i >= 0) return i;
    let k = 0;
    rng.forEach((r, j) => { if (r && r[0] <= month) k = j; });
    return k;
  }
  return Math.min(evs.length - 1, Math.floor(((month - 1) * evs.length) / 12));
}

async function pick(id, i) {
  const year = S.year;
  S.pickG = id;
  S.pickI = i;
  S.who = id;
  document.documentElement.style.setProperty('--k', G(id).color);
  renderChatPhone();
  const ch = await chapter(id, year);
  if (S.mode !== 'chat' || S.year !== year || S.pickG !== id) return;
  S.ch = ch;
  const month = i == null ? 0 : +String(S.list[i]?.date || '').slice(5, 7);
  S.hit = evFor(ch, month);
  renderSide(true);
  renderRace();
  const target = $('#book').querySelector('.ev.hit') || $('#book');
  const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  if (matchMedia('(max-width: 900px)').matches || S.hit > 0) target.scrollIntoView({ behavior: smooth, block: 'start' });
}

function renderSide(turn) {
  const book = $('#book');
  book.classList.remove('reading');
  if (turn) {
    book.classList.remove('turn');
    void book.offsetWidth;
    book.classList.add('turn');
  }
  const y = S.year;
  if (!S.pickG || !S.ch) {
    const who = S.idx.girls.map((g) => ({ g, c: g.chapters.find((c) => c.year === y), p: g.chapters.filter((c) => c.year < y && c.total > 0).at(-1) })).filter((x) => x.c);
    book.innerHTML = `<div class="yearline"><span>${y} 年 · 群聊主线</span></div>
      <h2>这一年，十三个地球</h2>
      <p class="hint">群聊是主线。点群里任意一条消息，这里就翻到她这一年对应的那一段；也可以直接点下面的人，从头看她这一年。</p>
      <div class="dir">${who.map(({ g, c, p }) => {
        const d = p?.total && c.total ? (c.total - p.total) / p.total : null;
        return `<button class="dg" data-pg="${esc(g.id)}" style="--k:${esc(g.color)}"><span class="face" style="${face(g)}"></span><span class="t"><b>${esc(g.name)}</b><small>${esc(c.title || '')}</small></span><span class="v">${c.total ? fmt(c.total) : ''}${d != null ? `<small class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${(d * 100).toFixed(Math.abs(d) > 10 ? 0 : 1)}%</small>` : ''}</span></button>`;
      }).join('') || '<p class="none">这一年还没人写到</p>'}</div>${y === S.idx.last ? homeward() : ''}`;
    return;
  }
  const g = G(S.pickG);
  const ch = S.ch;
  const m = S.pickI != null ? S.list[S.pickI] : null;
  book.innerHTML = `<div class="side-nav"><button class="link" data-back>← 回到这一年的目录</button><button class="link" data-up>↑ 回群聊</button><button class="link" data-follow>跟着她从这一年往下读 →</button></div>
    <div class="yearline"><span>${y} 年 · ${esc(g.name)}</span><span>${esc(ch.phone?.city || '')}</span></div>
    <h2>${esc(ch.title)}</h2>
    ${m ? `<div class="quoted"><span class="av" style="${face(g)}"></span><div><small>${esc(m.date || '')} · 群里说</small>${esc(m.text)}</div></div>` : ''}
    ${(ch.events || []).map((e, i) => `<section class="ev${i === S.hit ? ' hit' : ''}"><h3><span class="no">${esc(e.no)}</span>${esc(e.title)}${e.when ? `<small>${esc(e.when)}</small>` : ''}</h3>${paras(e.text)}</section>`).join('')}
    ${ch.assets?.total ? `<div class="box"><h4>${y} 年底总资产</h4><p class="big-ink">${fmt(ch.assets.total)}</p></div>` : ''}`;
}

function sideClick(e) {
  const d = e.target.closest('[data-pg]');
  if (d) return void pick(d.dataset.pg, null);
  if (e.target.closest('[data-back]')) {
    S.pickG = null;
    S.pickI = null;
    S.ch = null;
    document.documentElement.style.setProperty('--k', '#8a90b5');
    renderChatPhone();
    renderSide(true);
    return;
  }
  if (e.target.closest('[data-up]')) return void $('.phone-wrap').scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (e.target.closest('[data-follow]')) return void go(S.pickG, S.year);
}

function step(d) {
  const y = S.year + d;
  if (y >= S.idx.first && y <= S.idx.last) (S.mode === 'chat' ? goChat(y) : go(S.who, y));
}

{
  $('#girls').addEventListener('click', (e) => {
    const b = e.target.closest('.gb');
    if (!b) return;
    const g = G(b.dataset.g);
    const keep = g.chapters.some((c) => c.year === S.year);
    go(g.id, keep ? S.year : g.chapters[0]?.year || S.year);
  });
  $('#strip').addEventListener('click', (e) => {
    const b = e.target.closest('.yr');
    if (b) (S.mode === 'chat' ? goChat(+b.dataset.y) : go(S.who, +b.dataset.y));
  });
  $('#prev').addEventListener('click', () => step(-1));
  $('#next').addEventListener('click', () => step(1));
  $('#book').addEventListener('click', (e) => {
    if (S.mode === 'chat') return sideClick(e);
    const b = e.target.closest('[data-jump]');
    if (b) return void go(S.who, +b.dataset.jump);
    if (e.target.closest('[data-all]')) return reveal(true);
    if (e.target.closest('[data-more]')) return reveal();
    if (getSelection()?.toString()) return; // 在选字，不算点
    if (!e.target.closest('a, button, table')) reveal();
  });
  $('#ph-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.pt');
    if (!b) return;
    S.tab = b.dataset.t;
    renderPhone();
  });
  $('#board').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-g]');
    if (li) (S.mode === 'chat' ? pick(li.dataset.g, null) : go(li.dataset.g, S.year));
  });
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  addEventListener('hashchange', () => {
    const h = readHash();
    if (h.mode === 'chat') {
      if (S.mode !== 'chat' || h.year !== S.year) goChat(h.year, false);
    } else if (S.mode !== 'girl' || h.who !== S.who || h.year !== S.year) go(h.who, h.year, false);
  });
  $('#modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b || b.dataset.m === S.mode) return;
    if (b.dataset.m === 'chat') goChat(S.year);
    else go(S.pickG || S.who || readHash().who || S.idx.girls[0].id, S.year);
  });
  $('#ph-body').addEventListener('click', (e) => {
    if (S.mode !== 'chat') return;
    const m = e.target.closest('.msg[data-i]');
    if (m) pick(m.dataset.from, +m.dataset.i);
  });
  $('#ph-body').addEventListener('keydown', (e) => {
    const m = S.mode === 'chat' && (e.key === 'Enter' || e.key === ' ') && e.target.closest('.msg[data-i]');
    if (!m) return;
    e.preventDefault();
    pick(m.dataset.from, +m.dataset.i);
  });
  (async () => {
    S.idx = await getJson('/api/drift');
    if (!S.idx) {
      $('#book').innerHTML = '<div class="empty"><h2>没连上服务器</h2></div>';
      return;
    }
    const h = readHash();
    if (h.mode === 'chat') goChat(h.year);
    else go(h.who, h.year);
  })();
}
