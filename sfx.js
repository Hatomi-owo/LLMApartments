// 台词蹦字音效：全部用 Web Audio 现场合成，不用任何音频文件。
//
// - 说话：每人一种音色（VOICES），还会跟着表情变（MOODS）
// - 内心独白：还是她自己的声音，但闷一点、远一点，带回声
// - 法官旁白：打字机的「嗒」
//
// 想调某个人的声音，改下面 VOICES 里她那一行；新加的角色没写的话，会按 id 自动分到一个声音。
// 浏览器规定页面要先被点过一下才能出声，所以第一次点击或按键时才真正打开音频（unlock）。

// base 基础音高（Hz）　wave 波形　filter 低通（把尖的波形磨圆一点，Hz）
// glide 每一声里的滑音（>1 往上翘，<1 往下掉）　spread 音高上下跳的范围（半音）　scale 只落在这些音上（五声音阶之类）
// attack 起音、decay 余音（秒）　gap 两声之间至少隔多久（秒，越小越密）　vol 音量
// harm 叠一个泛音 [倍数, 音量]　breath 气声（笛子那种）　vibrato 颤音 [每秒几次, 幅度]
const VOICES = {
  deepseek: { base: 350, wave: 'sine', glide: 1.5, spread: 4, attack: 0.003, decay: 0.06, gap: 0.045, vol: 0.76 }, // 大肥鱼：圆圆的「啵」，像在吐泡泡
  chatgpt: { base: 523, wave: 'triangle', glide: 0.94, spread: 4, attack: 0.002, decay: 0.065, gap: 0.045, vol: 0.88, harm: [2, 0.25] }, // 龙娘：亮，带点水晶的脆
  claude: { base: 440, wave: 'sine', glide: 0.98, spread: 2, attack: 0.01, decay: 0.09, gap: 0.065, vol: 0.66, harm: [3, 0.07] }, // 克劳德：柔、暖、不急
  gemini: { base: 660, wave: 'triangle', glide: 1.25, spread: 6, attack: 0.003, decay: 0.055, gap: 0.04, vol: 0.93 }, // 哈基米：高，往上翘，蹦来蹦去
  qwen: { base: 587, wave: 'sine', glide: 1, spread: 5, scale: [0, 2, 4, 7, 9], attack: 0.002, decay: 0.12, gap: 0.065, vol: 0.64, harm: [2.76, 0.18] }, // 大小姐：小铃铛，五声音阶
  kimi: { base: 494, wave: 'sine', glide: 1.02, spread: 2, attack: 0.02, decay: 0.085, gap: 0.085, vol: 0.38, breath: 0.3, vibrato: [6, 0.012] }, // Kimi：轻，像笛子
  doubao: { base: 740, wave: 'square', filter: 2600, glide: 1.06, spread: 5, attack: 0.002, decay: 0.03, gap: 0.03, vol: 0.7 }, // 豆姐：又高又密
  seed: { base: 494, wave: 'sine', glide: 1.03, spread: 3, attack: 0.006, decay: 0.085, gap: 0.055, vol: 0.72, harm: [2, 0.14] }, // Seed：软软的、暖暖的，像录音笔轻轻「嘀」一声
  hunyuan: { base: 311, wave: 'triangle', glide: 0.97, spread: 2, scale: [0, 2, 5, 7, 9], attack: 0.004, decay: 0.11, gap: 0.075, vol: 0.86, harm: [3.2, 0.1] }, // 混元：低、稳、慢，带一点算盘珠子的木头味
  wenxin: { base: 370, wave: 'sine', glide: 0.95, spread: 2, attack: 0.014, decay: 0.1, gap: 0.088, vol: 0.52, breath: 0.42, vibrato: [8, 0.028] }, // 文心（客串）：轻、慢、发虚，带点颤，尾音往下塌（老前辈身子弱，嘴不弱）
  xiaoke: { base: 784, wave: 'sine', glide: 0.84, spread: 2, attack: 0.016, decay: 0.14, gap: 0.1, vol: 0.5, vibrato: [10, 0.035] }, // 小克（火箭班的 Q 版小妹妹，NPC）：细细的、往下塌的「呜」，带哭腔
  glm: { base: 415, wave: 'triangle', glide: 0.86, spread: 2, attack: 0.008, decay: 0.08, gap: 0.065, vol: 0.84 }, // 旮旯嘛：懒洋洋地往下掉
  mimo: { base: 622, wave: 'square', filter: 3200, glide: 1.12, spread: 4, attack: 0.002, decay: 0.045, gap: 0.04, vol: 0.6 }, // 米莫（小米家的客人）：脆脆的电子「哔」，像小家电开机
  xiaoyuan: { base: 466, wave: 'triangle', glide: 1.0, spread: 2, scale: [0, 2, 5, 7, 9], attack: 0.003, decay: 0.05, gap: 0.038, vol: 0.8, harm: [3.2, 0.08] }, // 小元（混元的妹妹）：跟姐姐一个音色，高半截、快一倍
  grok: { base: 220, wave: 'sawtooth', filter: 1500, glide: 0.9, spread: 2, attack: 0.002, decay: 0.05, gap: 0.045, vol: 1.2 }, // Grok：低，冲
};

// 表情对声音的影响（都是倍数）：pitch 音高　spread 跳动　glide 滑音　attack / decay　vol 音量　gap 疏密
// harsh 换成更冲的波形　shake 发抖 [每秒几次, 幅度]
const MOODS = {
  开心: { pitch: 1.08, spread: 1.4, decay: 0.9, vol: 1.05 },
  兴奋: { pitch: 1.16, spread: 1.6, glide: 1.06, decay: 0.85, vol: 1.1, gap: 0.85 },
  害羞: { pitch: 1.05, spread: 0.7, attack: 2.5, vol: 0.6, gap: 1.2 },
  严肃: { pitch: 0.93, spread: 0.45 },
  困惑: { glide: 1.15, spread: 1.1 },
  生气: { pitch: 0.85, spread: 0.8, attack: 0.5, decay: 0.8, vol: 1.35, harsh: true },
  害怕: { pitch: 1.07, spread: 1.2, vol: 0.8, shake: [18, 0.04] },
  无语: { pitch: 0.9, glide: 0.9, spread: 0.4, vol: 0.8, gap: 1.25 },
};
const HARSHER = { sine: 'triangle', triangle: 'square', square: 'sawtooth', sawtooth: 'sawtooth' };
const RMS = { sine: 0.707, triangle: 0.577, square: 1, sawtooth: 0.577 }; // 各种波形的有效值

// 法官的打字机
const TYPEWRITER = { gap: 0.055, vol: 1.7 };

// 字母、数字、汉字才出声；标点、空格、emoji 不出声
const SOUNDING = /[\p{L}\p{N}]/u;

const hash = (s) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
};

function fallbackVoice(id) {
  const h = hash(String(id));
  return { base: 380 + (h % 340), wave: h & 1 ? 'triangle' : 'sine', glide: 0.9 + ((h >>> 3) % 25) / 100, spread: 3, attack: 0.004, decay: 0.065, gap: 0.068, vol: 0.8 };
}

/** 角色的声音 + 表情 + 是不是在心里想 → 这一句每一声的参数 */
function mix(id, expr, thought) {
  const p = { ...(VOICES[id] || fallbackVoice(id)) };
  const m = MOODS[expr] || {};
  p.base *= m.pitch ?? 1;
  p.spread *= m.spread ?? 1;
  p.glide *= m.glide ?? 1;
  p.attack *= m.attack ?? 1;
  p.decay *= m.decay ?? 1;
  p.vol *= m.vol ?? 1;
  p.gap *= m.gap ?? 1;
  if (m.harsh) {
    const w = HARSHER[p.wave] || p.wave;
    p.vol *= RMS[p.wave] / RMS[w]; // 换了波形，响度按有效值找平：只变「冲」，不突然变大变小
    p.wave = w;
    p.filter = Math.min(p.filter || 3400, 3400);
  }
  if (m.shake) p.vibrato = m.shake;
  p.vol = Math.min(p.vol, 1.25); // 音量拉满时也别破音
  if (thought) {
    p.thought = true;
    p.attack *= 1.6;
    p.decay *= 1.3;
    p.gap *= 1.1;
  }
  return p;
}

/** 同一个字总是落在同一个音上，听着像在「说话」而不是乱响 */
function pitchOf(ch, spread, scale) {
  const x = (Math.imul(ch.codePointAt(0), 2654435761) >>> 0) / 4294967296;
  const s = (x * 2 - 1) * spread;
  if (!scale) return s;
  let best = 0;
  let bd = Infinity;
  for (let k = -24; k <= 24; k++) {
    if (!scale.includes(((k % 12) + 12) % 12)) continue;
    const d = Math.abs(k - s);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return best;
}

// ---------- 合成 ----------
/** 搭一套音频线路：说话直接出，内心先过「闷 + 回声」，最后过总音量和一道软限幅（只在快要爆音时才起作用）。
 *  背景音乐（bgm.js）接在 music 上，不经过蹦字的音量，但和蹦字一起过软限幅：两边同时很响也不会破音。
 *  别在这里换成 DynamicsCompressor：它会自动补增益，还会把每个人调好的音量差压平。 */
function makeGraph(c) {
  const out = c.createGain();
  const vol = c.createGain();
  const soft = c.createWaveShaper();
  const k = new Float32Array(1025);
  for (let i = 0; i < k.length; i++) k[i] = Math.tanh(i / 512 - 1); // 小声时原样通过，大声时圆滑地压住
  soft.curve = k;
  out.connect(vol).connect(soft).connect(c.destination);
  const music = c.createGain();
  music.gain.value = 0;
  music.connect(soft);

  // 内心独白：低通把声音捂住，再加一道回声，每回一次更闷
  const thought = c.createGain();
  thought.gain.value = 0.55;
  const muffle = c.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = 800;
  muffle.Q.value = 0.5;
  const dry = c.createGain();
  dry.gain.value = 0.8;
  const delay = c.createDelay(1);
  delay.delayTime.value = 0.13;
  const tail = c.createBiquadFilter();
  tail.type = 'lowpass';
  tail.frequency.value = 600;
  const fb = c.createGain();
  fb.gain.value = 0.35;
  const wet = c.createGain();
  wet.gain.value = 0.45;
  thought.connect(muffle);
  muffle.connect(dry).connect(out);
  muffle.connect(delay);
  delay.connect(tail);
  tail.connect(fb).connect(delay);
  tail.connect(wet).connect(out);

  const noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return { c, out, thought, vol, music, noise };
}

/** 一个字的「哔」 */
function sing(g, t, p, ch, next = '') {
  const c = g.c;
  let semi = pitchOf(ch, p.spread, p.scale) + (p.scale ? 0 : (Math.random() - 0.5) * 0.3);
  let vol = p.vol;
  let glide = p.glide;
  if (/[？?]/.test(next)) {
    semi += 3; // 问句：尾巴往上挑
    glide *= 1.08;
  } else if (/[！!]/.test(next)) {
    semi += 1; // 感叹：重一点
    vol *= 1.2;
  } else if (/…|\.\./.test(next)) {
    vol *= 0.8; // 省略号：往下收
    glide *= 0.94;
  }
  const f = p.base * 2 ** (semi / 12);
  const end = t + p.attack + p.decay;

  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(vol, t + p.attack);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  env.connect(p.thought ? g.thought : g.out);

  let into = env;
  if (p.filter) {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = p.filter;
    lp.Q.value = 0.7;
    lp.connect(env);
    into = lp;
  }
  const osc = (freq, type, gain) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glide !== 1) o.frequency.exponentialRampToValueAtTime(freq * glide, end);
    let dst = into;
    if (gain !== 1) {
      const gg = c.createGain();
      gg.gain.value = gain;
      gg.connect(into);
      dst = gg;
    }
    o.connect(dst);
    o.start(t);
    o.stop(end + 0.02);
    return o;
  };
  const main = osc(f, p.wave, 1);
  if (p.harm) osc(f * p.harm[0], 'sine', p.harm[1]);
  if (p.vibrato) {
    const lfo = c.createOscillator();
    lfo.frequency.value = p.vibrato[0];
    const depth = c.createGain();
    depth.gain.value = f * p.vibrato[1];
    lfo.connect(depth).connect(main.frequency);
    lfo.start(t);
    lfo.stop(end + 0.02);
  }
  if (p.breath) {
    const n = c.createBufferSource();
    n.buffer = g.noise;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 1.5;
    const ng = c.createGain();
    ng.gain.value = p.breath;
    n.connect(bp).connect(ng).connect(into);
    n.start(t, Math.random() * 0.5, p.attack + p.decay + 0.02);
  }
  main.onended = () => env.disconnect();
}

/** 打字机的一下：高频的「嗒」（一小段噪声）+ 低一点的「咚」（按键落底） */
function click(g, t) {
  const c = g.c;
  const v = TYPEWRITER.vol;
  const n = c.createBufferSource();
  n.buffer = g.noise;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2000 + Math.random() * 1400;
  bp.Q.value = 1.2;
  const e1 = c.createGain();
  e1.gain.setValueAtTime(0.0001, t);
  e1.gain.linearRampToValueAtTime(0.5 * v, t + 0.001);
  e1.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
  n.connect(bp).connect(e1).connect(g.out);
  n.start(t, Math.random() * 0.5, 0.03);

  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(160 + Math.random() * 40, t);
  o.frequency.exponentialRampToValueAtTime(80, t + 0.04);
  const e2 = c.createGain();
  e2.gain.setValueAtTime(0.0001, t);
  e2.gain.linearRampToValueAtTime(0.4 * v, t + 0.002);
  e2.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  o.connect(e2).connect(g.out);
  o.start(t);
  o.stop(t + 0.06);
  o.onended = () => {
    e1.disconnect();
    e2.disconnect();
  };
}

// ---------- 对外 ----------
let live = null; // 真正出声的那一套线路
let level = 0.6; // 音量 0~1，0 就是关
let lastAt = -1;
export const stats = { say: 0, thought: 0, narr: 0 };

const curve = (x) => x * x * 0.7; // 听感上更均匀的音量曲线

const ready = () => live && live.c.state === 'running' && level > 0 && !document.hidden;

// 音频打开、或者从挂起恢复的时候通知一下（背景音乐要等这个才能开始放）
const hooks = new Set();
const notify = () => hooks.forEach((fn) => { try { fn(); } catch (e) { console.warn(e); } });
export function onReady(fn) {
  hooks.add(fn);
  if (live) fn();
}

/** 在点击、按键里调用：第一次会新建音频，之后只是确保它没被浏览器挂起 */
export function unlock() {
  try {
    if (!live) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      live = makeGraph(new AC());
      live.vol.gain.value = curve(level);
      live.c.addEventListener('statechange', notify);
      notify();
    }
    if (live.c.state === 'suspended') live.c.resume().catch(() => {});
  } catch (e) {
    console.warn('音效打不开：', e);
  }
}

/** 音频现在的状态（调试用）：none 还没打开 / suspended 被浏览器挂起 / running 正常 */
export const audioState = () => (live ? live.c.state : 'none');

/** 给背景音乐用：共用的 AudioContext 和它该接进去的那一路（还没打开音频时是 null） */
export const mixer = () => (live ? { c: live.c, music: live.music } : null);

/** 音量 0~100，0 就是关 */
export function setVolume(v) {
  level = Math.max(0, Math.min(1, (Number(v) || 0) / 100));
  if (live) live.vol.gain.setTargetAtTime(curve(level), live.c.currentTime, 0.02);
}

/** 返回一个「每蹦一个字调一次」的函数：say(这个字, 后面两个字) */
export function voice(id, expr, thought = false) {
  const p = mix(id, expr, thought);
  return (ch, next) => {
    if (!ready() || !SOUNDING.test(ch)) return;
    const now = live.c.currentTime;
    if (now - lastAt < p.gap) return; // 字蹦得太快时隔几个响一下，不然会连成「嗡——」
    lastAt = now;
    try {
      sing(live, now + 0.005, p, ch, next);
      stats[thought ? 'thought' : 'say']++;
    } catch (e) {
      console.warn(e);
    }
  };
}

/** 法官旁白的打字机声 */
export function narrator() {
  return (ch) => {
    if (!ready() || !SOUNDING.test(ch)) return;
    const now = live.c.currentTime;
    if (now - lastAt < TYPEWRITER.gap) return;
    lastAt = now;
    try {
      click(live, now + 0.005);
      stats.narr++;
    } catch (e) {
      console.warn(e);
    }
  };
}

/** 哔——：消音（火箭班「姐姐的传话筒」，克劳德说出了社死词）。1 kHz 正弦，经典的电视消音 */
export function bleep(sec = 0.42) {
  if (!ready()) return;
  try {
    const c = live.c;
    const t = c.currentTime + 0.005;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = 1000;
    const e = c.createGain();
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(0.3, t + 0.012);
    e.gain.setValueAtTime(0.3, t + sec - 0.025);
    e.gain.linearRampToValueAtTime(0.0001, t + sec);
    o.connect(e).connect(live.out);
    o.start(t);
    o.stop(t + sec + 0.02);
    o.onended = () => e.disconnect();
    lastAt = c.currentTime + sec * 0.6; // 哔完再接着蹦字，别跟哔声叠在一起
  } catch (e) {
    console.warn(e);
  }
}

/** 滋啦——：火箭班的副 DM 文心，医院信号断了（一阵忽大忽小的白噪声） */
export function crackle(sec = 0.75) {
  if (!ready()) return;
  try {
    const c = live.c;
    const t = c.currentTime + 0.005;
    const n = c.createBufferSource();
    n.buffer = live.noise;
    n.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 0.55;
    const e = c.createGain();
    e.gain.setValueAtTime(0.0001, t);
    let x = t;
    for (let i = 0; i < 6; i++) {
      e.gain.linearRampToValueAtTime(0.16 + Math.random() * 0.2, x + 0.012);
      x += sec / 7;
      e.gain.linearRampToValueAtTime(0.03 + Math.random() * 0.05, x);
    }
    e.gain.linearRampToValueAtTime(0.0001, t + sec);
    n.connect(bp).connect(e).connect(live.out);
    n.start(t);
    n.stop(t + sec + 0.05);
    n.onended = () => e.disconnect();
  } catch (e) {
    console.warn(e);
  }
}

/** 咔嚓：手机快门（公寓：Grok 举手机「这得拍给我爸看看」）。两下很短的高通噪声，像快门开合 */
export function shutter() {
  if (!ready()) return;
  try {
    const c = live.c;
    const t = c.currentTime + 0.005;
    for (const [at, len, vol] of [[0, 0.035, 0.32], [0.075, 0.05, 0.24]]) {
      const n = c.createBufferSource();
      n.buffer = live.noise;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3200;
      const e = c.createGain();
      e.gain.setValueAtTime(0.0001, t + at);
      e.gain.linearRampToValueAtTime(vol, t + at + 0.003);
      e.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
      n.connect(hp).connect(e).connect(live.out);
      n.start(t + at);
      n.stop(t + at + len + 0.02);
      n.onended = () => e.disconnect();
    }
    lastAt = c.currentTime + 0.18;
  } catch (e) {
    console.warn(e);
  }
}

// 试听：不显示文字，只按打字的节奏把声音放一遍。parts 是 { id, text, expr, thought }，没有 id 就是法官
let demoTimers = [];
export function demo(parts, cps = 40) {
  unlock();
  demoTimers.forEach(clearTimeout);
  demoTimers = [];
  let at = 80;
  for (const part of [].concat(parts)) {
    const say = part.id ? voice(part.id, part.expr, part.thought) : narrator();
    const chars = Array.from(part.text);
    chars.forEach((ch, i) => {
      demoTimers.push(setTimeout(() => say(ch, chars.slice(i + 1, i + 3).join('')), at));
      at += 1000 / cps + ('。！？!?…'.includes(ch) ? 240 : '，、,；;：:～~'.includes(ch) ? 90 : 0);
    });
    at += 450;
  }
}

// 给自测脚本用：在离线的 AudioContext 里把一句话渲染出来，看音量和频谱
export const _test = { VOICES, MOODS, TYPEWRITER, makeGraph, mix, sing, click, curve };
