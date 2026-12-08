// 背景音乐：跟着场景换曲（标题 / 白天 / 夜晚 / 投票 / 复盘），换的时候旧的淡出、新的淡入。
//
// 曲子放在 public/bgm/，按场景起名：title、day、night、vote、review，后缀 mp3 / ogg / m4a 都行。
// public/bgm/bgm.json 里记着每首的曲名、作者和响度校正（gain，分贝）。自己换了歌、没写校正也能放，只是音量可能和别的不太齐。
// 和蹦字音效共用一个 AudioContext（sfx.js 的 mixer()），一起过软限幅。
// 浏览器规定页面要先被点过一下才能出声，所以第一次点击、按键之后才开始放。
import * as sfx from './sfx.js';

const FADE_OUT = 1.6; // 旧曲淡出（秒）
const FADE_IN = 1.2; // 新曲淡入（秒）
const SETTLE = 700; // 场景停稳这么久才换曲（毫秒）：快进、来回翻的时候不会一会儿换一首
const RESUME_WITHIN = 30000; // 离开不到这么久又回到这首：接着放，不从头来（毫秒）
const DEFAULT_GAIN_DB = -5; // 没量过响度的曲子先压一点（免费配乐大多做得很响，量过的几首在 -9 到 -17 LUFS 之间）
// 缺哪首就往下找：缺投票那首接着放白天的；番外·后室的几首缺了就退到 backrooms，再缺就放白天的
const FALLBACK = { vote: 'day', backrooms: 'day', 'backrooms-deep': 'backrooms', inverse: 'backrooms', output: 'backrooms' };

const curve = (x) => x * x * 0.7; // 和蹦字音效一样的音量曲线

let tracks = {}; // 场景 → { url, title, author, gain }
let level = 0.45; // 音量 0~1，0 就是关
let want = null; // 现在该放哪个场景
let playing = null; // 正在放的那首（场景名）
let timer = 0;
let onTrack = null;
const decks = {}; // 场景 → { url, el, src, gain, norm, leftAt, keep, stopTimer }
const announced = new Set();
export const stats = { starts: 0, errors: 0 };

const resolve = (scene) => {
  for (let s = scene, n = 0; s && n < 4; s = FALLBACK[s], n++) if (tracks[s]) return s;
  return null;
};

/** 服务器给的曲目表（/api/status 里的 bgm） */
export function configure(list) {
  tracks = list && typeof list === 'object' ? list : {};
  for (const key of Object.keys(decks)) {
    if (tracks[key]?.url !== decks[key].url) drop(key); // 文件换了或者删了：旧的扔掉，下次重新加载
  }
  apply();
}

/** 有没有任何一首曲子 */
export const hasTracks = () => Object.keys(tracks).length > 0;

/** 音量 0~100，0 就是关 */
export function setVolume(v) {
  level = Math.max(0, Math.min(1, (Number(v) || 0) / 100));
  const m = sfx.mixer();
  if (m) m.music.gain.setTargetAtTime(curve(level), m.c.currentTime, 0.05);
  apply();
}

/** 现在看到的是哪个场景：title / day / night / vote / review。场景停稳了（settle 毫秒）才真的换曲 */
export function setScene(scene, settle = SETTLE) {
  if (scene === want) return;
  want = scene;
  clearTimeout(timer);
  timer = setTimeout(apply, playing ? settle : 0);
}

/** 第一次放某首曲子时通知一下（界面上显示「♪ 曲名」） */
export function onNowPlaying(fn) {
  onTrack = fn;
}

function apply() {
  clearTimeout(timer);
  const m = sfx.mixer();
  if (!m || m.c.state !== 'running') return; // 还没点过页面：等 sfx 打开音频后（onReady）再来
  const target = level > 0 && !document.hidden ? resolve(want) : null;
  if (target === playing) return;
  if (playing) stop(playing, target === null);
  playing = target;
  if (target) start(target);
}

function ramp(d, to, secs) {
  const c = sfx.mixer().c;
  const g = d.gain.gain;
  const t = c.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(to, t + secs);
}

function start(key) {
  const d = deck(key);
  if (!d) return;
  clearTimeout(d.stopTimer);
  if (d.el.paused) {
    // 切走很久了就从头放；只是切后台、调成静音，或者刚走开一会儿，就接着放
    if (!d.keep && performance.now() - d.leftAt > RESUME_WITHIN) {
      try {
        d.el.currentTime = 0;
      } catch {}
    }
    d.keep = false;
    d.el.preload = 'auto';
    d.el.play().catch((e) => {
      if (e.name !== 'AbortError') console.warn('背景音乐放不出来：', e.message);
    });
  }
  ramp(d, d.norm, FADE_IN);
  stats.starts++;
  const t = tracks[key];
  if (!announced.has(key) && t?.title) {
    announced.add(key);
    onTrack?.({ scene: key, title: t.title, author: t.author });
  }
}

// keep：只是暂时不放（切到后台、调成静音、这个场景没有曲子），回来时接着放
function stop(key, keep) {
  const d = decks[key];
  if (!d) return;
  ramp(d, 0, FADE_OUT);
  clearTimeout(d.stopTimer);
  d.stopTimer = setTimeout(() => {
    if (playing === key) return;
    d.el.pause();
    d.el.preload = 'none'; // 停着的曲子别再接着下：手机上每首都占着一条连接，占满了网页的请求就全卡在「读取中」
    d.leftAt = performance.now();
    d.keep = keep;
  }, FADE_OUT * 1000 + 150);
}

function deck(key) {
  const t = tracks[key];
  const m = sfx.mixer();
  if (!t || !m) return null;
  if (decks[key]?.url === t.url) return decks[key];
  drop(key);
  const el = new Audio();
  el.loop = true;
  el.preload = 'none'; // 真要放的时候（play）才开始下
  el.src = t.url;
  const gain = m.c.createGain();
  gain.gain.value = 0;
  let src;
  try {
    src = m.c.createMediaElementSource(el);
  } catch (e) {
    console.warn('背景音乐接不上：', e);
    return null;
  }
  src.connect(gain).connect(m.music);
  el.addEventListener('error', () => {
    stats.errors++;
    console.warn(`背景音乐加载失败：${t.url}`);
  });
  const db = Number.isFinite(t.gain) ? t.gain : DEFAULT_GAIN_DB;
  return (decks[key] = { url: t.url, el, src, gain, norm: 10 ** (db / 20), leftAt: 0, keep: false, stopTimer: 0 });
}

function drop(key) {
  const d = decks[key];
  if (!d) return;
  clearTimeout(d.stopTimer);
  try {
    d.el.pause();
    d.el.removeAttribute('src');
    d.el.load();
    d.src.disconnect();
    d.gain.disconnect();
  } catch {}
  delete decks[key];
  if (playing === key) playing = null;
}

// 音频一打开（第一次点击）就把音量接上，开始放现在这个场景的曲子
sfx.onReady(() => {
  const m = sfx.mixer();
  if (m) m.music.gain.setValueAtTime(curve(level), m.c.currentTime);
  apply();
});
document.addEventListener('visibilitychange', apply);

// 调试用：现在在放什么、放到哪了
export const _debug = () => ({
  want,
  playing,
  level,
  decks: Object.fromEntries(Object.entries(decks).map(([k, d]) => [k, { t: +d.el.currentTime.toFixed(2), paused: d.el.paused, gain: +d.gain.gain.value.toFixed(3), norm: +d.norm.toFixed(3) }])),
});
