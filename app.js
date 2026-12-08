(async () => {
const sfx = (() => {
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
const stats = { say: 0, thought: 0, narr: 0 };

const curve = (x) => x * x * 0.7; // 听感上更均匀的音量曲线

const ready = () => live && live.c.state === 'running' && level > 0 && !document.hidden;

// 音频打开、或者从挂起恢复的时候通知一下（背景音乐要等这个才能开始放）
const hooks = new Set();
const notify = () => hooks.forEach((fn) => { try { fn(); } catch (e) { console.warn(e); } });
function onReady(fn) {
  hooks.add(fn);
  if (live) fn();
}

/** 在点击、按键里调用：第一次会新建音频，之后只是确保它没被浏览器挂起 */
function unlock() {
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
const audioState = () => (live ? live.c.state : 'none');

/** 给背景音乐用：共用的 AudioContext 和它该接进去的那一路（还没打开音频时是 null） */
const mixer = () => (live ? { c: live.c, music: live.music } : null);

/** 音量 0~100，0 就是关 */
function setVolume(v) {
  level = Math.max(0, Math.min(1, (Number(v) || 0) / 100));
  if (live) live.vol.gain.setTargetAtTime(curve(level), live.c.currentTime, 0.02);
}

/** 返回一个「每蹦一个字调一次」的函数：say(这个字, 后面两个字) */
function voice(id, expr, thought = false) {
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
function narrator() {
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
function bleep(sec = 0.42) {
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
function crackle(sec = 0.75) {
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
function shutter() {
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
function demo(parts, cps = 40) {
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
const _test = { VOICES, MOODS, TYPEWRITER, makeGraph, mix, sing, click, curve };

return { stats, onReady, unlock, audioState, mixer, setVolume, voice, narrator, bleep, crackle, shutter, demo, _test };
})();

const bgm = (() => {
// 背景音乐：跟着场景换曲（标题 / 白天 / 夜晚 / 投票 / 复盘），换的时候旧的淡出、新的淡入。
//
// 曲子放在 public/bgm/，按场景起名：title、day、night、vote、review，后缀 mp3 / ogg / m4a 都行。
// public/bgm/bgm.json 里记着每首的曲名、作者和响度校正（gain，分贝）。自己换了歌、没写校正也能放，只是音量可能和别的不太齐。
// 和蹦字音效共用一个 AudioContext（sfx.js 的 mixer()），一起过软限幅。
// 浏览器规定页面要先被点过一下才能出声，所以第一次点击、按键之后才开始放。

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
const stats = { starts: 0, errors: 0 };

const resolve = (scene) => {
  for (let s = scene, n = 0; s && n < 4; s = FALLBACK[s], n++) if (tracks[s]) return s;
  return null;
};

/** 服务器给的曲目表（/api/status 里的 bgm） */
function configure(list) {
  tracks = list && typeof list === 'object' ? list : {};
  for (const key of Object.keys(decks)) {
    if (tracks[key]?.url !== decks[key].url) drop(key); // 文件换了或者删了：旧的扔掉，下次重新加载
  }
  apply();
}

/** 有没有任何一首曲子 */
const hasTracks = () => Object.keys(tracks).length > 0;

/** 音量 0~100，0 就是关 */
function setVolume(v) {
  level = Math.max(0, Math.min(1, (Number(v) || 0) / 100));
  const m = sfx.mixer();
  if (m) m.music.gain.setTargetAtTime(curve(level), m.c.currentTime, 0.05);
  apply();
}

/** 现在看到的是哪个场景：title / day / night / vote / review。场景停稳了（settle 毫秒）才真的换曲 */
function setScene(scene, settle = SETTLE) {
  if (scene === want) return;
  want = scene;
  clearTimeout(timer);
  timer = setTimeout(apply, playing ? settle : 0);
}

/** 第一次放某首曲子时通知一下（界面上显示「♪ 曲名」） */
function onNowPlaying(fn) {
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
const _debug = () => ({
  want,
  playing,
  level,
  decks: Object.fromEntries(Object.entries(decks).map(([k, d]) => [k, { t: +d.el.currentTime.toFixed(2), paused: d.el.paused, gain: +d.gain.gain.value.toFixed(3), norm: +d.norm.toFixed(3) }])),
});

return { stats, configure, hasTracks, setVolume, setScene, onNowPlaying, _debug };
})();

const glitch = (() => {
// 番外·后室的故障 shader：把背景图画进一块 WebGL 画布，盖在原来的背景上面。
//
// 平时：轻微的色差、录像带「跟踪线」从上往下滚、画面微微晃。
// 隔一阵子来一下「故障」：横条错位、色块花屏、颜色断层、一条条噪点线，立绘也跟着抖一下、出红蓝重影（body.br-glitching）。
// 换层（换背景）的时候也闪一下，顺便把硬切遮过去。
// 四种层的味道不一样：一般的层（黄）、暗的层（更频繁更狠）、相反层（颜色在 shader 里反过来）、输出层（几乎不坏，很干净）。
//
// 浏览器不支持 WebGL，或者系统设了「减少动态效果」，就什么都不做（底下原来的背景照样在，style.css 的录像带滤镜也照样有）。

const KINDS = {
  yellow: { base: 1, every: [7, 15], amt: [0.35, 0.8] },
  deep: { base: 1.5, every: [3.5, 8], amt: [0.55, 1] },
  inv: { base: 1.2, every: [5, 11], amt: [0.45, 0.9] },
  out: { base: 0.35, every: [16, 28], amt: [0.2, 0.4] },
};

const VERT = `attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; v.y = 1.0 - v.y; gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `precision mediump float;
uniform sampler2D tex; uniform vec2 res; uniform float ia, time, burst, seed, inv, base;
varying vec2 v;
float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
vec3 samp(vec2 uv){
  float ca = res.x / res.y;
  vec2 s = ca > ia ? vec2(1.0, ia / ca) : vec2(ca / ia, 1.0);
  return texture2D(tex, (clamp(uv, 0.0, 1.0) - 0.5) * s + 0.5).rgb;
}
void main(){
  vec2 uv = v; float t = time; float b = burst;
  // 录像带跟踪线：一条亮带慢慢往下滚，带子里的像素横着抖
  float band = 1.0 - fract(t * 0.06);
  float inBand = smoothstep(0.04, 0.0, abs(uv.y - band));
  uv.x += inBand * 0.007 * base * sin(uv.y * 420.0 + t * 37.0);
  uv.x += base * 0.0011 * sin(uv.y * 17.0 + t * 2.1);
  // 故障：一行行横条整体错开
  float rowsN = mix(12.0, 46.0, h(vec2(seed, 1.7)));
  float row = floor(uv.y * rowsN);
  float r = h(vec2(row, seed + floor(t * 16.0)));
  uv.x += step(1.0 - b * 0.5, r) * (h(vec2(row, seed * 3.1)) - 0.5) * 0.2 * b;
  uv.y += b * 0.012 * (h(vec2(floor(t * 20.0), seed)) - 0.5);
  // 色差：平时一点点，故障时拉开
  float ab = base * 0.0016 + b * 0.014 + inBand * 0.004;
  vec3 c = vec3(samp(uv + vec2(ab, 0.0)).r, samp(uv).g, samp(uv - vec2(ab, 0.0)).b);
  // 花屏的色块：从别处偷一块图、通道错位
  vec2 grid = vec2(26.0, 15.0);
  vec2 blk = floor(uv * grid);
  float pick = h(blk + floor(t * 11.0) + seed);
  if (step(1.0 - b * 0.05, pick) > 0.5) {
    vec2 from = (blk + vec2(h(blk + seed), h(blk - seed))) / grid;
    vec3 o = samp(from + fract(uv * grid) / grid);
    c = mix(c, pick > 0.985 ? o.gbr : pick > 0.97 ? o.brg : 1.0 - o, 0.85);
  }
  // 颜色断层
  c = mix(c, floor(c * 5.0) / 5.0, b * 0.55);
  // 噪点线
  float nl = step(0.996 - b * 0.03, h(vec2(floor(uv.y * 260.0), floor(t * 28.0))));
  c = mix(c, vec3(h(uv * (t + 1.0))), nl * 0.55);
  c += inBand * 0.05 * base;
  if (inv > 0.5) c = 1.0 - c;
  gl_FragColor = vec4(c, 1.0);
}`;

let canvas = null;
let gl = null;
let U = {};
let tex = null;
let ok = null; // null 还没试；false 用不了
let want = null; // 现在该显示的背景网址
let loaded = null; // 画布里现在是哪张图
let kind = KINDS.yellow;
let isInv = false;
let raf = 0;
let nextBurst = 0;
let burst = { t0: 0, dur: 0, amt: 0 };
let seed = 0;
let bursts = true; // 设置里的「故障特效」：关掉就只剩扫描波纹，不闪屏、不花屏
let lastDraw = 0;
const phone = window.matchMedia?.('(pointer: coarse)').matches; // 手机：限 30 帧，省电不卡（分辨率不降）
const T0 = performance.now();
const rand = (a, b) => a + Math.random() * (b - a);
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function init() {
  if (ok !== null) return ok;
  ok = false;
  if (reduced()) return false;
  canvas = document.createElement('canvas');
  canvas.id = 'br-glitch';
  canvas.setAttribute('aria-hidden', 'true');
  gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return false;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  try {
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['tex', 'res', 'ia', 'time', 'burst', 'seed', 'inv', 'base']) U[n] = gl.getUniformLocation(prog, n);
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.uniform1i(U.tex, 0);
  } catch (e) {
    console.warn('故障 shader 编译失败：', e.message);
    return false;
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); hide(); ok = false; });
  const after = document.getElementById('bgB');
  after.after(canvas);
  return (ok = true);
}

// SVG 先画到普通画布上再传给 WebGL（直接传 SVG 有的浏览器尺寸不对）
function upload(img) {
  const w0 = img.naturalWidth || 1920;
  const h0 = img.naturalHeight || 1080;
  const sc = Math.min(1, 2048 / Math.max(w0, h0));
  const c2 = document.createElement('canvas');
  c2.width = Math.round(w0 * sc);
  c2.height = Math.round(h0 * sc);
  c2.getContext('2d').drawImage(img, 0, 0, c2.width, c2.height);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c2);
  gl.uniform1f(U.ia, c2.width / c2.height);
}

function kick(amt, dur) {
  if (!bursts) return;
  const now = performance.now();
  burst = { t0: now, dur, amt };
  seed = Math.random() * 100;
  if (amt > 0.75) sfx.crackle(Math.min(0.35, dur / 1000));
}

function frame() {
  raf = 0;
  if (!want || document.hidden) return;
  const now = performance.now();
  if (phone && now - lastDraw < 31) {
    raf = requestAnimationFrame(frame);
    return;
  }
  lastDraw = now;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  }
  if (bursts && now > nextBurst) {
    kick(rand(...kind.amt), rand(120, 520));
    if (Math.random() < 0.3) setTimeout(() => want && kick(rand(...kind.amt) * 0.7, rand(80, 220)), rand(260, 600)); // 偶尔连着坏两下
    nextBurst = now + rand(...kind.every) * 1000;
  }
  // 故障的力度：一开一关地跳，不是平滑淡出（坏得像真的）
  const k = (now - burst.t0) / burst.dur;
  const b = k >= 0 && k < 1 ? burst.amt * (Math.random() < 0.75 ? 1 : 0.25) * (1 - k * 0.4) : 0;
  document.body.classList.toggle('br-glitching', b > 0.3);
  gl.uniform2f(U.res, w, h);
  gl.uniform1f(U.time, (now - T0) / 1000);
  gl.uniform1f(U.burst, b);
  gl.uniform1f(U.seed, seed);
  gl.uniform1f(U.inv, isInv ? 1 : 0);
  gl.uniform1f(U.base, kind.base);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  raf = requestAnimationFrame(frame);
}

function loop() {
  if (!raf && want && !document.hidden) raf = requestAnimationFrame(frame);
}

function hide() {
  want = null;
  canvas?.classList.remove('on');
  document.body.classList.remove('br-glitching');
}

/** 设置里的「故障特效」开关：false = 不闪屏、不花屏（扫描波纹照旧） */
function setBursts(on) {
  bursts = !!on;
  if (!bursts) {
    burst = { t0: 0, dur: 0, amt: 0 };
    document.body.classList.remove('br-glitching');
  }
  document.body.classList.toggle('br-calm', !bursts);
}

/** 后室的背景：url 是图片网址（不带 #inv），kindName 是 yellow / deep / inv / out；url 为空就关掉 */
function show(url, kindName = 'yellow') {
  if (!url) return hide();
  if (!init()) return;
  kind = KINDS[kindName] || KINDS.yellow;
  isInv = kindName === 'inv';
  if (url === want) return;
  want = url;
  if (url === loaded) {
    canvas.classList.add('on');
    loop();
    return;
  }
  const img = new Image();
  img.onload = () => {
    if (want !== url) return;
    try {
      upload(img);
    } catch (e) {
      console.warn('故障 shader 传图失败：', e.message);
      return;
    }
    loaded = url;
    const first = !canvas.classList.contains('on');
    canvas.classList.add('on');
    kick(first ? 0.6 : 0.9, first ? 260 : 420); // 进来、换层都先坏一下
    nextBurst = performance.now() + rand(...kind.every) * 1000;
    loop();
  };
  img.src = url;
}

document.addEventListener('visibilitychange', loop);

// 调试用
const _debug = () => ({ ok, want, loaded, on: !!canvas?.classList.contains('on'), size: canvas ? [canvas.width, canvas.height] : null, burst: { ...burst } });
const _kick = (amt = 1, dur = 600) => kick(amt, dur);

return { setBursts, show, _debug, _kick };
})();

const serene = (() => {
// 谧静之地（克劳德的子代理干活的纯白房间）的光效 shader：一块 WebGL 画布盖在背景上，整幅画都是程序画的。
//
// 「神圣感」靠的是光源和明暗，不是颜色：
//   1. 头顶正上方有一个看不见的光源，中心过曝成纯白，四周是珍珠色的雾（边缘稍微暗一点，白光才显得亮）
//   2. 放射状的体积光从光源往下洒，慢慢摇曳；三个颜色通道的角度错开一点点，光束边上自然带出极淡的彩边
//   3. 光源外围一圈很淡的七彩光晕（像日晕），这是唯一明显的彩色：五彩斑斓的白
//   4. 雾里有珍珠母贝那种若有若无的虹彩
//   5. 光尘：白金色的小颗粒慢慢往下飘，落进光束里才亮起来；靠近光源的偶尔闪出星芒
//   6. 脚下是镜面一样的地，倒着映出一点光；整幅画用柔和的曲线压一下，亮处过曝得很顺
//   7. 光整体像呼吸一样慢慢明暗；进场时先白一下再浮现
// 人物前面那层光幕（光束从人物身前穿过、脚下融进光里）在 style.css 的 #serene-veil。
//
// 不支持 WebGL 或者系统设了「减少动态效果」，就不画（底下的 serene.svg 照样在）。
const VERT = `attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; v.y = 1.0 - v.y; gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `precision mediump float;
uniform vec2 res; uniform float time, fade;
varying vec2 v;
float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 q){
  vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 q){
  float s = 0.0, a = 0.5;
  for (int k = 0; k < 4; k++) { s += a * n(q); q = q * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}
vec3 spectrum(float d){ return 0.5 + 0.5 * cos(6.28318 * (d + vec3(0.0, 0.33, 0.67))); }
// 放射光束：按角度取噪声，两种粗细叠起来，慢慢流动
float rays(float ang, float t){
  float a = n(vec2(ang * 9.0, t * 0.06)) * 0.65 + n(vec2(ang * 23.0 + 4.0, -t * 0.09)) * 0.35;
  return pow(smoothstep(0.38, 0.95, a), 1.6);
}
// 光尘：每格一颗，慢慢往下飘、左右晃
vec2 dust(vec2 p, float scale, float speed, float t, float seed){
  vec2 q = p * scale; q.y -= t * speed; q.x += sin(q.y * 0.5 + seed + t * 0.3) * 0.35;
  vec2 id = floor(q), f = fract(q) - 0.5;
  float r = h(id + seed);
  if (r < 0.6) return vec2(0.0);
  vec2 d = f - (vec2(h(id + 3.1 + seed), h(id + 7.7 + seed)) - 0.5) * 0.6;
  float tw = 0.6 + 0.4 * sin(t * (0.7 + r * 1.3) + r * 40.0);
  float core = exp(-dot(d, d) * 420.0) * tw;
  float star = r > 0.95 ? (exp(-abs(d.x) * 110.0) * exp(-abs(d.y) * 7.0) + exp(-abs(d.y) * 110.0) * exp(-abs(d.x) * 7.0)) * pow(tw, 4.0) : 0.0;
  return vec2(core, star);
}
void main(){
  vec2 uv = v; float t = time;
  float asp = res.x / res.y;
  vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5);
  float breathe = 0.9 + 0.1 * sin(t * 0.3);

  vec2 src = vec2(0.0, -0.66);       // 光源：画面正上方、出框一点
  vec2 d = p - src;
  float r = length(d);
  float ang = atan(d.x, d.y);         // 0 = 正下方

  // 1. 珍珠色的雾：上亮下稍暗，边缘再暗一点
  vec3 pearl = mix(vec3(1.08, 1.07, 1.11), vec3(0.97, 0.965, 1.0), smoothstep(0.2, 1.0, uv.y));
  pearl *= 1.0 - 0.07 * smoothstep(0.3, 1.0, abs(p.x) / asp * 2.0);
  // 4. 珍珠母贝的虹彩
  float sheen = fbm(p * 1.4 + vec2(t * 0.01, t * 0.007));
  pearl = mix(pearl, pearl * (0.92 + 0.16 * spectrum(sheen * 2.2 + p.x * 0.3 + t * 0.02)), 0.35);

  // 光源本体和它的辉光
  float core = exp(-r * r * 7.0) * 1.3 + exp(-r * 2.4) * 0.55;
  // 2. 放射体积光：只往下洒，离光源越远越淡；RGB 角度错开一点出彩边
  float cone = smoothstep(1.35, 0.25, abs(ang));
  float fall = exp(-r * 0.75) * smoothstep(0.02, 0.22, r) * cone;
  vec3 beam = vec3(rays(ang - 0.006, t), rays(ang, t), rays(ang + 0.006, t)) * fall;
  float haze = fbm(p * 2.2 + vec2(0.0, -t * 0.04)); // 光里的雾，让光束有体积
  beam *= 0.55 + 0.45 * haze;

  vec3 lightCol = vec3(1.0, 0.975, 0.93); // 微暖的白
  vec3 c = pearl + lightCol * core * breathe + beam * 0.8 * breathe;

  // 3. 日晕：光源外一圈很淡的七彩
  float ring = exp(-pow((r - 0.62) / 0.05, 2.0)) * cone;
  c += (spectrum((r - 0.62) * 9.0 + 0.1) - 0.5) * ring * 0.3 + ring * 0.04;
  float ring2 = exp(-pow((r - 0.9) / 0.09, 2.0)) * cone;
  c += (spectrum((r - 0.9) * 5.0 + 0.4) - 0.5) * ring2 * 0.12;

  // 6. 镜面一样的地：地平线一道亮，底下倒映一点光束
  float hz = exp(-pow((uv.y - 0.8) * 10.0, 2.0)) * exp(-abs(p.x) * 1.4);
  c += lightCol * hz * 0.22;
  float below = smoothstep(0.8, 0.86, uv.y);
  vec2 pm = vec2(p.x, 0.6 - p.y);   // 地平线往下翻上去
  vec2 dm = pm - src;
  float am = atan(dm.x, dm.y);
  c += lightCol * rays(am, t) * exp(-length(dm) * 1.2) * below * 0.18 * (0.6 + 0.4 * n(vec2(p.x * 20.0, uv.y * 80.0 - t)));

  // 5. 光尘：落进光里才亮
  float lit = 0.18 + (beam.g * 2.2 + core * 1.5);
  vec2 d1 = dust(p, 10.0, 0.035, t, 1.3), d2 = dust(p, 18.0, 0.05, t, 7.9), d3 = dust(p, 30.0, 0.07, t, 4.2);
  float sp = (d1.x * 0.9 + d2.x * 0.6 + d3.x * 0.4) * lit + (d1.y + d2.y) * 0.5 * (0.3 + core * 2.0);
  c += vec3(1.0, 0.95, 0.82) * sp;

  // 柔和地压一下：亮处顺滑过曝成白
  c = 1.0 - exp(-c * 1.9);
  c = mix(vec3(1.0), c, fade);
  c += (h(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

let canvas = null;
let gl = null;
const U = {};
let ok = null;
let on = false;
let raf = 0;
let t0 = 0;
let lastDraw = 0;
const T0 = performance.now();
const phone = window.matchMedia?.('(pointer: coarse)').matches;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function init() {
  if (ok !== null) return ok;
  ok = false;
  if (reduced()) return false;
  canvas = document.createElement('canvas');
  canvas.id = 'serene-fx';
  canvas.setAttribute('aria-hidden', 'true');
  gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return false;
  const sh = (type, src) => {
    const x = gl.createShader(type);
    gl.shaderSource(x, src);
    gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x));
    return x;
  };
  try {
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const k of ['res', 'time', 'fade']) U[k] = gl.getUniformLocation(prog, k);
  } catch (e) {
    console.warn('谧静之地 shader 编译失败：', e.message);
    return false;
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); show(false); ok = false; });
  document.getElementById('bgB').after(canvas);
  return (ok = true);
}

function frame() {
  raf = 0;
  if (!on || document.hidden) return;
  const now = performance.now();
  if (phone && now - lastDraw < 31) { // 手机限 30 帧
    raf = requestAnimationFrame(frame);
    return;
  }
  lastDraw = now;
  // 画面很柔，没必要满分辨率：按 0.75 倍画再拉伸，省电
  const sc = Math.min(1.5, window.devicePixelRatio || 1) * 0.75;
  const w = Math.max(1, Math.round(canvas.clientWidth * sc));
  const h = Math.max(1, Math.round(canvas.clientHeight * sc));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  }
  const k = Math.min(1, (now - t0) / 1600);
  gl.uniform2f(U.res, w, h);
  gl.uniform1f(U.time, (now - T0) / 1000);
  gl.uniform1f(U.fade, 1 - Math.pow(1 - k, 3));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  raf = requestAnimationFrame(frame);
}
const loop = () => { if (!raf && on && !document.hidden) raf = requestAnimationFrame(frame); };

/** 进 / 出谧静之地 */
function show(want) {
  want = !!want;
  document.body.classList.toggle('serene', want); // 立绘的逆光和人物前面的光幕在 style.css 里，不靠 WebGL
  let veil = document.getElementById('serene-veil');
  if (!veil && want) {
    veil = document.createElement('div');
    veil.id = 'serene-veil';
    veil.setAttribute('aria-hidden', 'true');
    document.getElementById('sprites').after(veil);
  }
  veil?.classList.toggle('on', want);
  if (want === on) return;
  if (want && !init()) return;
  on = want;
  if (!canvas || !ok) return;
  if (on) {
    t0 = performance.now();
    canvas.classList.add('on');
    loop();
  } else canvas.classList.remove('on');
}

document.addEventListener('visibilitychange', loop);
const _debug = () => ({ ok, on, size: canvas ? [canvas.width, canvas.height] : null });

return { show, _debug };
})();

// 模型娘狼人杀 · GalGame 风格的观战界面
// 服务器推来的「事件」→ 拆成一拍一拍的「节拍」（点一下走一拍）→ 画到舞台上





const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- 常量 ----------
const ROLE = {
  wolf: { name: '狼人', icon: '🐺' },
  seer: { name: '预言家', icon: '🔮' },
  witch: { name: '女巫', icon: '🧪' },
  guard: { name: '守卫', icon: '🛡️' },
  hunter: { name: '猎人', icon: '🏹' },
  idiot: { name: '白痴', icon: '🃏' },
  villager: { name: '村民', icon: '🌾' },
  // 谁是卧底
  civilian: { name: '平民', icon: '🙂' },
  undercover: { name: '卧底', icon: '🕵️' },
  // 剧本杀
  murderer: { name: '凶手', icon: '🔪' },
  suspect: { name: '嫌疑人', icon: '🎭' },
  dm: { name: 'DM', icon: '🎙️' },
};
const CAUSE = { wolf: '被狼人刀了', poison: '被女巫毒死了', both: '同守同救，没能救回来', exile: '被投票放逐', hunter: '被猎人带走' };
const SPEECH_TAG = { intro: '开场', day: '', wolf: '狼人频道', last: '遗言', pk: 'PK 发言', review: '复盘', describe: '描述', self: '自述', ask: '提问', answer: '回答', statement: '最终陈述', dm: 'DM', read: 'DM 念本', culprit: '凶手', xiaoke: '替小克翻译' };
const BUSY_VERB = {
  intro: '在想开场白', speech: '在组织发言', last: '在想遗言', pk: '在准备 PK 发言', vote: '在投票',
  wolf: '在狼人频道里说悄悄话', guard: '在想今晚守谁', witch: '在考虑要不要用药', seer: '在想今晚查验谁', hunter: '在决定开不开枪',
  review: '在憋大招', award: '在投 MVP 和背锅侠', muted: '被禁言了，在心里嘀咕', proof: '写完了，正在校对', judge: '刚说完，场外正在打分',
  uc_intro: '在想开场白', describe: '在想怎么描述自己的词', uc_pk: '在想怎么补充描述', uc_last: '在想遗言',
  dm_greet: '在准备开场白', dm_clue: '在整理线索卡', dm_end: '在准备点评', my_self: '在准备自述', my_ask: '在想问谁、问什么', my_answer: '在想怎么回答', my_statement: '在准备最终陈述', culprit: '在想最后一句话',
  cameo: '正在场外连线',
  // 剧本杀的特殊机制
  dm_wrap: '在接过话头', codm: '正在医院远程连线', my_search: '在想去哪儿搜证', my_audit: '在想调谁的芯片日志', my_inspect: '在想抽检哪一处', my_xiaoke: '在看小克比划，替她翻译',
};
// 大家同时进行的（一起投票），等待提示里不互相顶掉
const PARALLEL = new Set(['vote', 'award', 'proof', 'my_search', 'my_audit', 'my_inspect']);
// 大家一起在做的事：等待提示里怎么说
const GROUP_VERB = { vote: '大家正在投票', award: '大家正在评 MVP 和背锅侠', my_search: '大家正在挑去哪儿搜证', my_audit: '大家正在投票调芯片日志', my_inspect: '大家正在投票抽检物证' };
const JUDGE_COLOR = '#9d94d6';
const PHASE_ICON = { intro: '✦', night: '🌙', day: '☀️', review: '🔥' };
const DEFAULT_PREFS = { boards: true, gameMode: 'werewolf', mystery: 'last-train', god: true, thoughts: true, voteLines: true, textSpeed: 40, autoWait: 1.2, intro: true, review: true, proofread: true, cameo: true, fullSpeed: false, lookahead: 4, sfx: true, sfxVol: 60, bgm: true, bgmVol: 45, glitch: true };
// 观众的道具卡（规则在服务器的 src/game/cards.js）
const GOD_CARDS = [
  { key: 'revive', icon: '💖', name: '复活卡', tip: '拖到出局的人的头像上：TA 复活，回到场上继续玩' },
  { key: 'reveal', icon: '🔍', name: '身份暴露', tip: '拖到活着的人的头像上：法官透露一句关于 TA 身份的提示（超级模棱两可）' },
  { key: 'speak', icon: '🎤', name: '额外发言', tip: '拖到活着的人的头像上：大家发完言以后，TA 可以再说一次' },
  { key: 'mute', icon: '🤐', name: '禁言卡', tip: '拖到活着的人的头像上：TA 下一次轮到发言时一个字都不许说' },
  { key: 'vote', icon: '🗳️', name: '投票卡', tip: '拖到活着的人的头像上：TA 下一次投票能投两票（必须投给两个不同的人）' },
];
const cardDef = (k) => GOD_CARDS.find((c) => c.key === k);
const CARD_EXPR = { revive: '兴奋', reveal: '害怕', speak: '兴奋', mute: '无语', vote: '开心' };
const THINK_FACE = '严肃'; // 想事情的时候固定换这张脸（没有表情差分的角色就用立绘）
const WIN_TEXT = { good: '好人阵营胜利！', wolf: '狼人阵营胜利！', civilian: '平民胜利！', undercover: '卧底胜利！', players: '玩家胜利，凶手落网！', murderer: '凶手胜利，逍遥法外！' };
const WIN_TITLE = { good: '🎉 好人阵营胜利', wolf: '🐺 狼人阵营胜利', civilian: '🎉 平民胜利', undercover: '🕵️ 卧底胜利', players: '🎉 玩家胜利 · 凶手落网', murderer: '🔪 凶手胜利 · 逍遥法外' };
const WIN_SHORT = { good: '好人胜', wolf: '狼人胜', civilian: '平民胜', undercover: '卧底胜', players: '玩家胜', murderer: '凶手胜' };
const MODE_NAME = { werewolf: '狼人杀', undercover: '谁是卧底', mystery: '剧本杀', apartment: '中转站公寓', drift: 'AI 漂流记' };
const isApt = () => S.gameMode === 'apartment'; // 公寓小剧场：每场换背景、旁白不报名字、没有身份
const isUc = () => S.gameMode === 'undercover';
const isMy = () => S.gameMode === 'mystery';
const isWw = () => S.gameMode === 'werewolf'; // 道具卡、麦麦只有狼人杀有
const badRole = (role) => role === 'wolf' || role === 'undercover' || role === 'murderer'; // 红色那一边
// 身份标签；谁是卧底在上帝视角（或者打完以后）还带上 TA 的词；
// 剧本杀是 TA 演的角色（公开的），凶手只在 withWord（上帝视角、打完、或者已经揭晓）时标出来
const roleText = (p, withWord) => {
  if (p?.char) return p.role === 'dm' ? '🎙️ DM' : `🎭 ${p.call}${withWord && p.role === 'murderer' ? ' · 🔪 凶手' : ''}`;
  const r = ROLE[p?.role];
  return r ? `${r.icon} ${r.name}${withWord && p.word ? ` · ${p.word}` : ''}` : '';
};

// ---------- 偏好和进度（存在浏览器里） ----------
const prefs = (() => {
  let p = {};
  try { p = JSON.parse(localStorage.getItem('ww-prefs') || '{}') || {}; } catch {}
  return { ...DEFAULT_PREFS, ...p };
})();
function savePrefs() {
  try { localStorage.setItem('ww-prefs', JSON.stringify(prefs)); } catch {}
}
// 蹦字音效的开关和音量
const applySfx = () => sfx.setVolume(prefs.sfx ? prefs.sfxVol : 0);
applySfx();
// 背景音乐的开关和音量
const applyBgm = () => bgm.setVolume(prefs.bgm ? prefs.bgmVol : 0);
applyBgm();
// 后室的故障特效（闪屏、花屏）开关；扫描波纹一直有
glitch.setBursts(prefs.glitch);
function savePos() {
  const b = S.beats[S.pos];
  if (!b || !S.gameId || b.synthetic) return;
  try { localStorage.setItem(`ww-pos-${S.gameId}`, JSON.stringify({ seq: b.seq, part: b.part })); } catch {}
}
function loadPos(id) {
  try { return JSON.parse(localStorage.getItem(`ww-pos-${id}`) || 'null'); } catch { return null; }
}

// ---------- 状态 ----------
const S = {
  screen: 'title', // 'title' | 'game'
  mode: null, // 'live' | 'replay'
  gameId: null,
  mock: false,
  events: [],
  snaps: [], // 每个事件之后的局面：谁死了、谁亮了身份……
  players: [],
  bySeat: new Map(),
  beats: [],
  pos: -1,
  finished: false,
  wantNext: false, // 观众点了「下一句」但还没生成出来
  auto: false,
  skip: false,
  ctrlSkip: false,
  hideUi: false,
  panel: false,
  busy: new Map(), // 正在等模型回话的座位
  es: null,
  restoreKey: null,
  endNote: null,
  connLost: false,
  squad: [],
  standins: [], // 候补（Seed、混元）：只在狼人杀里顶豆姐的号（豆姐夺舍）
  cameos: [], // 客串（文心）：每隔二十来句场外连线一次，只有观众看得到
  soulLooks: new Map(), // 候补、客串的样子：名字、颜色、立绘（主页拿到的名单 + possess、cameo 事件里带的）
  viewCtx: null, // 正在按哪一刻的局面画字（见 PS）
  takeoverScore: null,
  status: null,
  cardPending: new Map(), // 刚用的道具卡 => 用的时候收到了第几个事件（法官宣布之前都算「生效中」）
  cardSel: null, // 点了一张卡、等着点头像
  targeting: null, // 正在拿着哪张卡找人（拖着或者点选了）
};
window.__ww = S; // 方便在控制台里调试
window.__sfx = sfx;
window.__bgm = bgm;
window.__wwShow = (i) => show(i, { instant: true });

// ---------- 小工具 ----------
async function api(path, body) {
  const opt = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  // 15 秒没回音就报错，别让面板永远停在「读取中」（手机上连接被占满时会这样）
  const ctl = new AbortController();
  const timer = body === undefined ? setTimeout(() => ctl.abort(), 15000) : 0; // 只管读：写新的一集、开局、麦麦吐槽这些 POST 本来就要等一会儿
  let res;
  try {
    res = await fetch(path, { ...opt, signal: ctl.signal });
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? `连不上服务器（${path} 等了 15 秒没回音）` : `连不上服务器：${e.message}`);
  } finally {
    clearTimeout(timer);
  }
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data;
}

function toast(msg, type = 'err', ms = 6000) {
  const box = $('#toasts');
  while (box.children.length >= 4) box.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = `toast${type === 'info' ? ' info' : ''}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

const isSkipping = () => S.skip || S.ctrlSkip;
const P = (seat) => S.bySeat.get(seat) || null;
const label = (seat) => {
  if (seat === 0 && S.victim) return S.victim.name || '小克'; // 问小克（火箭班高难度）：她不占座位，质询里拿 0 号当她
  const p = PS(seat);
  if (p?.char) return p.call !== p.name ? `${p.call}（${p.name}）` : p.call; // 剧本杀按角色名叫（末班车里的座位号是剧情，跟玩家座位对不上）；本色出演的角色名就是她自己
  return p ? `${seat}号 ${p.name}` : `${seat}号`;
};

// ---------- 豆姐夺舍：这个号现在是谁在玩 ----------
// 快照里 view.souls[座位] = 顶着这个号在玩的候补 id（没有就是本人）。网页上她的头像、立绘、名字、声音都换成顶号的人，
// 场上的模型娘不知道换了人（她们嘴里还叫豆姐）。不传 view 时，按「正在画的那一拍」算（见 S.viewCtx）
const curView = () => S.viewCtx || snapFor(S.beats[S.pos]);
const lookCache = new Map();
function soulLook(id) {
  const k = `soul:${id}`;
  if (lookCache.has(k)) return lookCache.get(k);
  const c = S.soulLooks.get(id) || S.standins.find((x) => x.id === id) || S.cameos.find((x) => x.id === id);
  if (!c) return null;
  const art = c.art?.portrait ? c.art : {};
  ensureAvatar(id, art, c.color, c.name);
  const x = { id, name: c.name, label: c.label || '', color: c.color, model: c.model || '', art, key: avKey(id), placeholder: placeholderSvg(c.color, c.name), persona: c.persona || '' };
  lookCache.set(k, x);
  return x;
}
function PS(seat, view = curView()) {
  const p = P(seat);
  const id = p && view?.souls?.[seat];
  if (!id) return p;
  const k = `${seat}:${id}`;
  if (lookCache.has(k)) return lookCache.get(k);
  const s = soulLook(id);
  if (!s) return p;
  const x = { ...p, ...s, seat: p.seat, role: p.role, account: p.name, accountId: p.id };
  lookCache.set(k, x);
  return x;
}
// 线索卡、真相里的 **加粗**
const mdInline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '$1'); // 本子里的时间写成 `21:12`：去掉反引号
// 真相全解：段落、列表、表格、加粗就够了
function mdBlock(text) {
  const out = [];
  let para = [];
  let rows = null;
  let list = null;
  const flush = () => {
    if (para.length) out.push(`<p>${para.map(mdInline).join('<br>')}</p>`);
    if (rows) out.push(`<table>${rows.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${mdInline(c)}</td>` : `<th>${mdInline(c)}</th>`)).join('')}</tr>`).join('')}</table>`);
    if (list) out.push(`<ul>${list.map((l) => `<li>${mdInline(l)}</li>`).join('')}</ul>`);
    para = [];
    rows = null;
    list = null;
  };
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (/^\|/.test(line)) {
      if (!rows) flush();
      if (!/^\|[\s|:-]+\|$/.test(line)) (rows ||= []).push(line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
    } else if (/^[-*]\s+/.test(line)) {
      if (!list) flush();
      (list ||= []).push(line.replace(/^[-*]\s+/, ''));
    } else if (!line || /^-{3,}$/.test(line)) flush();
    else {
      if (rows || list) flush();
      para.push(line.replace(/^>\s?/, ''));
    }
  }
  flush();
  return out.join('');
}
const avKey = (id) => String(id).replace(/[^\w-]/g, '_');

// ---------- 图片：量出人物轮廓，统一大小和位置 ----------
// 各家立绘的留白差很多（有的人物只占画面一半），所以按透明通道找出人物的上下边和头的位置
const DEFAULT_FIT = { w: 1000, h: 2000, top: 0, bottom: 1, headCx: 0.5 };
const fitCache = new Map();
const bgLoaded = new Set();

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`图片加载失败：${url}`));
    img.src = url;
  });
}

function measure(img) {
  const w = img.naturalWidth || DEFAULT_FIT.w;
  const h = img.naturalHeight || DEFAULT_FIT.h;
  const fit = { w, h, top: 0, bottom: 1, headCx: 0.5 };
  try {
    const H = 200;
    const W = Math.max(1, Math.round((H * w) / h));
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const solid = (x, y) => d[(y * W + x) * 4 + 3] > 48;
    const rowHas = (y, xa = 0, xb = W - 1) => {
      for (let x = xa; x <= xb; x++) if (solid(x, y)) return true;
      return false;
    };
    let top = 0;
    while (top < H && !rowHas(top)) top++;
    let bottom = H - 1;
    while (bottom > top && !rowHas(bottom)) bottom--;
    if (top < H && bottom > top) {
      const ch = bottom - top;
      // 1. 身体中线：躯干那一段（人物高度的 22%~60%）里，不透明像素按列算的中位数。
      //    手里举的武器、飘起来的头发只占一小部分，带不偏
      const cols = new Array(W).fill(0);
      let total = 0;
      for (let y = top + Math.round(ch * 0.22); y <= top + Math.round(ch * 0.6); y++) {
        for (let x = 0; x < W; x++) if (solid(x, y)) { cols[x]++; total++; }
      }
      let bodyCx = W / 2;
      for (let x = 0, acc = 0; x < W && total; x++) {
        acc += cols[x];
        if (acc >= total / 2) { bodyCx = x + 0.5; break; }
      }
      // 2. 头顶：只在身体中线左右各 9% 宽的范围里找最上面的像素（不会把举过头顶的斧头当成头）
      const half = Math.max(2, Math.round(W * 0.09));
      const xa = Math.max(0, Math.floor(bodyCx - half));
      const xb = Math.min(W - 1, Math.ceil(bodyCx + half));
      let headTop = top;
      while (headTop < bottom && !rowHas(headTop, xa, xb)) headTop++;
      // 3. 脸的横向位置：头顶往下一小段里、身体中线附近的像素横坐标的中位数
      const wa = Math.max(0, Math.floor(bodyCx - W * 0.16));
      const wb = Math.min(W - 1, Math.ceil(bodyCx + W * 0.16));
      const end = Math.min(bottom, headTop + Math.max(3, Math.round((bottom - headTop) * 0.08)));
      const xs = [];
      for (let y = headTop; y <= end; y++) for (let x = wa; x <= wb; x++) if (solid(x, y)) xs.push(x);
      fit.top = headTop / H;
      fit.bottom = (bottom + 1) / H;
      fit.headCx = xs.length ? (xs[xs.length >> 1] + 0.5) / W : bodyCx / W;
    }
  } catch {}
  return fit;
}

function fitOf(url) {
  if (!url) return Promise.resolve(null);
  // 通讯录头像占位：只有上半截有东西，按轮廓量会被放大成一整个人那么高。直接当整张画布是一个人
  if (PH_URLS.has(url)) return Promise.resolve({ w: 600, h: 1300, top: 0.08, bottom: 1.92, headCx: 0.5 }); // bottom>1：假装画布下面还有半个人，头像就只有正常头身大小
  if (!fitCache.has(url)) fitCache.set(url, loadImage(url).then(measure).catch(() => null));
  return fitCache.get(url);
}

function preloadBg(url) {
  if (!url || bgLoaded.has(url)) return Promise.resolve();
  return loadImage(url).then(() => { bgLoaded.add(url); }).catch(() => {});
}

// 没有立绘的角色（小芊芊、QwQ 表妹这些亲戚）：画一个手机通讯录那样的默认头像占位
// 她的代表色圆底，里面一个白色的头和肩膀，圆下面写名字。画布还是立绘的 600×1300，头像在上半截（站上台时跟别人的脸一样高）
const PH_URLS = new Set(); // 生成过的占位头像（fitOf 认它们）
function placeholderSvg(color, name) {
  const n = Array.from(String(name));
  const big = n.length > 7 ? 44 : n.length > 5 ? 52 : 64; // 名字长就小一号
  const font = 'font-family="Microsoft YaHei, PingFang SC, sans-serif"';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1300" viewBox="0 0 600 1300">
<defs><clipPath id="c"><circle cx="300" cy="360" r="230"/></clipPath>
<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0.75"/></linearGradient></defs>
<circle cx="300" cy="360" r="230" fill="url(#b)"/>
<g clip-path="url(#c)" fill="#fff" fill-opacity="0.92"><circle cx="300" cy="300" r="92"/><ellipse cx="300" cy="575" rx="175" ry="160"/></g>
<circle cx="300" cy="360" r="230" fill="none" stroke="#fff" stroke-opacity="0.85" stroke-width="10"/>
<text x="300" y="700" text-anchor="middle" ${font} font-size="${big}" font-weight="700" fill="#fff" stroke="${color}" stroke-width="10" stroke-linejoin="round" paint-order="stroke">${esc(name)}</text>
<text x="300" y="770" text-anchor="middle" ${font} font-size="32" fill="#fff" stroke="${color}" stroke-width="8" stroke-linejoin="round" paint-order="stroke">立绘待定</text></svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  PH_URLS.add(url);
  return url;
}

// 头像：从立绘里把头裁出来，做成一条 CSS 规则（.av-<角色>），所有用到头像的地方自动更新
const avatarCss = new Map();
const avatarStyle = document.createElement('style');
document.head.appendChild(avatarStyle);

function setAvatarRule(key, url, cover) {
  const extra = cover ? 'background-size:cover!important;background-position:center!important;' : '';
  avatarCss.set(key, `.av-${key}{background-image:url("${url}")!important;${extra}}`);
  avatarStyle.textContent = [...avatarCss.values()].join('\n');
}

// box：立绘文件夹里 avatar.json 写好的裁剪框（中心 x、y 和边长 size，都是比例）；没有就按轮廓估一个
async function cropAvatar(url, box) {
  const [img, fit] = await Promise.all([loadImage(url), box ? null : fitOf(url)]);
  const clamp = (v, hi) => Math.min(Math.max(0, v), Math.max(0, hi));
  let sx, sy, side;
  if (box) {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    side = Math.max(8, Math.min(w, h, box.size * h));
    sx = clamp(box.x * w - side / 2, w - side);
    sy = clamp(box.y * h - side / 2, h - side);
  } else {
    const f = fit || DEFAULT_FIT;
    const charH = (f.bottom - f.top) * f.h;
    side = Math.max(8, Math.min(f.w, f.h, charH * 0.19));
    sx = clamp(f.headCx * f.w - side / 2, f.w - side);
    sy = clamp(f.top * f.h - side * 0.05, f.h - side);
  }
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  c.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, 160, 160);
  return c.toDataURL('image/webp', 0.9);
}

function ensureAvatar(id, art, color, name) {
  const key = avKey(id);
  if (avatarCss.has(key)) return key;
  const src = art?.portrait || placeholderSvg(color, name);
  setAvatarRule(key, src, false);
  cropAvatar(src, art?.portrait ? art.avatar : null).then((data) => setAvatarRule(key, data, true)).catch(() => {});
  return key;
}

function spriteUrl(p, expr) {
  if (!p) return null;
  return (expr && p.art?.expressions?.[expr]) || p.art?.portrait || p.placeholder;
}

// ---------- 局面快照 ----------
function initialSnap() {
  return { scene: 'intro', title: '准备中', day: 0, dead: new Set(), revealed: new Set(), noVote: new Set(), muted: new Set(), extra: new Set(), vote2: new Set(), over: false, voting: false, reviewNext: false, souls: {} };
}

function applyEvent(prev, ev) {
  const s = { ...prev };
  const add = (k, seat) => {
    s[k] = new Set(s[k]);
    s[k].add(seat);
    // 出局了（或者没了投票权）：身上还没派上用场的卡跟着作废，头像上的小标记撤掉
    if (k === 'dead') for (const h of ['muted', 'extra', 'vote2']) del(h, seat);
    if (k === 'noVote') del('vote2', seat);
  };
  const del = (k, seat) => {
    if (!s[k]?.has(seat)) return;
    s[k] = new Set(s[k]);
    s[k].delete(seat);
  };
  const HOLD = { mute: 'muted', speak: 'extra', vote: 'vote2' }; // 道具卡生效以后、用掉之前，头像上挂个小标记
  switch (ev.type) {
    case 'phase':
      s.scene = ['night', 'day', 'review'].includes(ev.phase) ? ev.phase : 'intro';
      s.title = ev.title;
      s.day = ev.day;
      s.icon = ev.icon || null; // 剧本杀的阶段有自己的图标（自述 🎭、质询 ❓……）
      s.sceneBg = ev.sceneBg || null; // 公寓：这一场在哪儿（大堂、厨房、谁的房间……）
      s.voting = false;
      break;
    case 'narration':
      if (ev.vote || /开始投票/.test(ev.text || '')) s.voting = true; // 老存档没有 vote 标记，按文字认
      break;
    case 'vote':
      if (ev.double) del('vote2', ev.seat);
    // fallthrough
    case 'vote_result':
      s.voting = true; // 从开始投票到天黑（PK、放逐、遗言）都算投票环节
      break;
    case 'speech':
      if (ev.muted) del('muted', ev.seat);
      if (ev.extra) del('extra', ev.seat);
      if (ev.kind === 'culprit') add('revealed', ev.seat); // 剧本杀：凶手站起来了
      break;
    case 'truth':
      add('revealed', ev.culprit);
      break;
    case 'card':
      if (ev.fizzle) {
        if (HOLD[ev.card]) del(HOLD[ev.card], ev.seat);
      } else if (ev.card === 'revive') del('dead', ev.seat);
      else if (HOLD[ev.card]) add(HOLD[ev.card], ev.seat);
      break;
    case 'deaths':
      for (const seat of ev.seats || []) add('dead', seat);
      break;
    case 'action':
      if (ev.kind === 'hunter' && ev.target && !ev.secret) {
        add('dead', ev.target);
        add('revealed', ev.seat);
      }
      break;
    case 'exile':
      if (ev.idiot) {
        add('revealed', ev.seat);
        add('noVote', ev.seat);
      } else add('dead', ev.seat);
      if (ev.role) add('revealed', ev.seat); // 谁是卧底：出局时法官公布身份（不公布词）
      break;
    case 'possess':
      // 豆姐夺舍：从这一刻起，这个号换顶上来的人在玩（作罢的不算）
      if (!ev.fizzle && ev.to?.id) {
        s.souls = { ...s.souls, [ev.seat]: ev.to.id };
        if (!S.soulLooks.has(ev.to.id)) S.soulLooks.set(ev.to.id, ev.to);
      }
      break;
    case 'game_over':
      s.over = true;
      s.reviewNext = !!ev.review;
      break;
  }
  return s;
}

// 这一拍该放哪首背景音乐：开场跟标题画面同一首；投票到天黑之间换紧张的；
// 宣布结果那一刻，后面有复盘就直接进吵架曲，没有就回到标题曲收尾
function musicScene(view) {
  if (isApt()) {
    // 番外·后室：按这一场的背景换曲
    const bg = view.sceneBg || '';
    if (bg.endsWith('#inv')) return 'inverse';
    if (/\/br-dim\.svg/.test(bg)) return 'backrooms-deep';
    if (/\/br-white\.svg/.test(bg)) return 'output';
    if (/\/br-[a-z]+\.svg/.test(bg)) return 'backrooms';
    return 'day';
  }
  if (view.scene === 'review') return 'review';
  if (view.over) return view.reviewNext ? 'review' : 'title';
  if (view.scene === 'night') return 'night';
  if (view.scene === 'day') return view.voting ? 'vote' : 'day';
  return 'title';
}

const snapFor = (b) => (b ? S.snaps[b.snapSeq ?? b.endSeq] : null) || S.snaps[S.snaps.length - 1] || initialSnap();

// ---------- 事件 → 节拍 ----------
function setupPlayers(ev) {
  S.players = (ev.players || []).map((p) => {
    // 优先用角色现在的素材：后来补的表情、换的立绘，看旧存档回放时也能用上
    const cur = S.squad?.find((c) => c.id === p.id)?.art;
    const art = cur?.portrait ? cur : p.art || {};
    ensureAvatar(p.id, art, p.color, p.name);
    return {
      ...p,
      art,
      key: avKey(p.id),
      placeholder: placeholderSvg(p.color, p.name),
      persona: S.squad.find((c) => c.id === p.id)?.persona || '',
    };
  });
  S.bySeat = new Map(S.players.map((p) => [p.seat, p]));
  S.mock = !!ev.mock;
  S.gameMode = ev.mode || 'werewolf';
  S.words = ev.words || null;
  S.script = ev.script || null; // 剧本杀：哪个本
  S.benched = ev.benched || [];
  // 豆姐夺舍：候补的样子优先用主页拿到的（现在的立绘），没有就用 possess 事件里带的
  S.takeoverScore = ev.takeover ?? null;
  S.soulLooks = new Map((S.standins || []).map((c) => [c.id, c]));
  // 剧本杀：副 DM（火箭班的文心，医院远程连线）、受害者 NPC（小克）不占座位，样子跟着开局事件来
  S.coDm = ev.coDm || null;
  S.victim = ev.victim || null;
  for (const x of [ev.coDm, ev.victim]) if (x?.id) S.soulLooks.set(x.id, x);
  S.codmLost = null; // 文心刚断线（值是屏幕上那行字）：DM 接过话头的那一拍，斜线那半边还挂着雪花
  lookCache.clear();
}

function pushBeat(b) {
  b.part ??= 1;
  b.endSeq ??= b.seq;
  S.beats.push(b);
  return b;
}

// ---------- 长台词分页：像 GalGame 那样，一页放不下就点一下翻页 ----------
// 每页几行、每行几个字，直接按 style.css 里对话框的尺寸算（不量 DOM，标题页时也能算）
function pageFit() {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const cl = (lo, x, hi) => Math.max(lo, Math.min(hi, x));
  const font = cl(17, vw * 0.015, 23); // #dlg-text 的 font-size
  const textW = Math.min(1180, vw - 20) - 2 * cl(18, vw * 0.03, 44) - 2; // #dialog-area 宽减去 #dialog 左右内边距
  const cpl = Math.max(10, Math.floor(textW / (font * 1.02)));
  const lines = cl(3, Math.floor((cl(128, vh * 0.22, 220) - 56) / (font * 1.8)), 4); // #dialog 的最小高度能放几行
  return { cpl, lines };
}
let FIT = pageFit();

const textLines = (s, cpl) => s.split('\n').reduce((n, para) => n + Math.max(1, Math.ceil(para.length / cpl)), 0);

// 按句子切：句末标点（连同紧跟的引号）后面断开；（…）和 *…* 里面不断，免得动作描写被拆开
function sentences(text) {
  const out = [];
  let cur = '';
  let depth = 0;
  let star = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    cur += ch;
    if (ch === '\n') {
      out.push(cur);
      cur = '';
      depth = 0;
      star = false;
    } else if (ch === '（' || ch === '(') depth++;
    else if ((ch === '）' || ch === ')') && depth) depth--;
    else if (ch === '*') star = !star;
    else if (!depth && !star && /[。！？!?…～~]/.test(ch)) {
      while (i + 1 < text.length && /[。！？!?…～~”’"」』】]/.test(text[i + 1])) cur += text[++i];
      out.push(cur);
      cur = '';
    }
  }
  if (cur) out.push(cur);
  return out;
}

// 一句话本身就超过一页：先在逗号处断，实在没有就硬切
function fitUnits(units, cap) {
  const out = [];
  for (let rest of units) {
    while (rest.length > cap) {
      const head = rest.slice(0, cap);
      const at = Math.max(...['，', '、', '；', '：', ',', ';', ':', ' '].map((c) => head.lastIndexOf(c)));
      const cut = at >= cap * 0.4 ? at + 1 : cap;
      out.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    if (rest) out.push(rest);
  }
  return out;
}

function paginate(text) {
  const t = String(text ?? '').replace(/\n{2,}/g, '\n').trim();
  const { cpl, lines } = FIT;
  if (textLines(t, cpl) <= lines) return [t];
  const pages = [];
  let page = '';
  for (const u of fitUnits(sentences(t), cpl * lines)) {
    if (page.trim() && textLines((page + u).trim(), cpl) > lines) {
      pages.push(page);
      page = u;
    } else page += u;
  }
  if (page.trim()) pages.push(page);
  // 最后一页只剩半行不到，就并回上一页（宁可那页多一行）
  if (pages.length > 1 && pages.at(-1).trim().length < cpl / 2) pages[pages.length - 2] += pages.pop();
  return pages.map((s) => s.trim());
}

// 一段话按页拆成几拍。part 用小数编号（1、1.01、1.02…），存档定位照样按大小比，不受分页影响
function pushPaged(b) {
  const pages = paginate(b.text);
  const base = b.part ?? 1;
  pages.forEach((text, k) => pushBeat({ ...b, text, part: base + k / 100, page: k, pages: pages.length, full: b.text }));
}

// 连着的几句法官旁白并成一拍（还没播到的才并），免得一句「请闭眼」点一下
function pushNarration(ev) {
  const i = S.beats.length - 1;
  const last = S.beats[i];
  if (last && i > S.pos && ((last.type === 'narr' && !last.card && !last.cardFx && !last.spriteSeat && last.lines < 3) || (last.type === 'phase' && !last.text))) {
    last.text = last.text ? `${last.text}\n${ev.text}` : ev.text;
    last.lines = (last.lines || 0) + 1;
    last.endSeq = ev.seq;
    if (last.type === 'narr' && !ev.secret) last.cls = 'narration';
    return;
  }
  pushBeat({ seq: ev.seq, type: 'narr', judge: true, text: ev.text, cls: ev.secret ? 'secret' : 'narration', lines: 1 });
}

// 校对员改过这一段：上帝视角下标出来，原文放进对话记录（L）
function proofMark(ev, field) {
  if (!prefs.god || ev.proof?.[field] == null) return {};
  return { proof: `✎ ${ev.proof.by}校对过`, orig: ev.proof[field] || '（空）' };
}
const subWith = (sub, m) => [sub, m.proof].filter(Boolean).join('　');
const joinSub = (...a) => a.filter(Boolean).join('　');
// 谁是卧底：说出了自己的词。被打回去重说的原话只在上帝视角的对话记录里看得到
function leakSub(ev) {
  if (ev.kind === 'dm' || ev.kind === 'ask') return ''; // 剧本杀 DM 说漏角色名、提问打回重问，见 speechSub
  if (ev.bleeped) return ev.redo && prefs.god ? '🔇 说漏了嘴，打回去重说还是说了出来，被法官哔掉了' : '🔇 说出了自己的词，被法官哔掉了';
  if (ev.redo && prefs.god) return '🙊 第一次说漏了嘴，被法官打回去重说';
  return '';
}
const leakOrig = (ev) => ((ev.redo || ev.fallback) && prefs.god && ev.leaked ? { leaked: ev.leaked, ...(ev.kind === 'ask' ? { leakWhy: '↩️ 换人重问前' } : {}) } : {});
// 姐姐的传话筒：克劳德说出了社死词，被哔掉了。大家只听得见哔声（打到「哔」真的哔一声），原话在上帝视角的对话记录里
const hushSub = (ev) => (ev.hush ? `🔇 说出了社死词，被哔掉了${prefs.god ? `（${ev.hush.words.join('、')}）` : ''}` : '');
const hushBeat = (ev) => (ev.hush ? { bleep: true, ...(prefs.god ? { leaked: ev.hush.orig, leakWhy: '🔇 哔掉前' } : {}) } : {});
const plainMd = (t) => String(t ?? '').replace(/\*\*/g, '').replace(/`([^`\n]+)`/g, '$1');

// 台词下面那行小字：点名了谁、问了谁、投给谁……
function speechSub(ev) {
  if (ev.muted) return '🤐 禁言卡生效';
  if (ev.failed) return '⚠️ 这一句模型没有回话，先跳过';
  switch (ev.kind) {
    case 'wolf':
      return ev.proposal ? `🔪 提议今晚${P(ev.proposal)?.role === 'wolf' ? '自刀' : '刀'} ${label(ev.proposal)}` : '';
    case 'review':
      return ev.target ? `💢 点名 ${label(ev.target)}` : '';
    // 剧本杀
    case 'ask': {
      if (ev.target == null) return ''; // 0 号是小克（问小克），不能当「没问人」
      const why = ev.auto ? (ev.wanted ? `（她点的 ${label(ev.wanted)} 这轮被问满了，法官把问题转给了 TA）` : '（没说清楚问谁，法官替她指了一个）') : '';
      const redo = prefs.god && ev.redo ? `　↩️ ${ev.wanted ? `先点了问满的 ${label(ev.wanted)}，打回去换人重问` : '没说清问谁，打回去重问'}` : '';
      return `❓ 问 ${label(ev.target)}${why}${redo}`;
    }
    case 'answer':
      return ev.to ? `↩️ 回答 ${label(ev.to)}` : '';
    case 'statement':
      return ev.suspect ? `🎯 怀疑 ${label(ev.suspect)}` : '';
    case 'culprit':
      return '🔪 凶手站起来了';
    case 'dm': {
      const parts = [];
      if (prefs.god && ev.backup != null) parts.push(ev.backup ? '📜 决定加发兜底线索' : '📜 没发兜底线索');
      if (prefs.god && ev.redo) parts.push('🙊 说漏了角色名，被打回去重说');
      if (prefs.god && ev.fallback) parts.push('🙊 说漏了角色名，换成了一句保险的串场词');
      return parts.join('　');
    }
  }
  return ev.extra ? '🎤 额外发言卡' : '';
}

// 问小克（火箭班高难度）：小克缩在姐姐怀里比划一拍，姐姐（DM 克劳德）想一想（上帝视角），再替她翻译给全场
function xiaokeBeats(ev) {
  const seq = ev.seq;
  if (ev.victim?.id && !S.soulLooks.has(ev.victim.id)) S.soulLooks.set(ev.victim.id, ev.victim);
  const xk = ev.victim?.id ? soulLook(ev.victim.id) : null;
  const to = ev.to != null ? label(ev.to) : '';
  if (xk) pushBeat({ seq, type: 'line', look: xk, text: '（缩在姐姐怀里，比比划划……）', expr: '害怕', tag: '问小克', sub: to ? `❓ ${to}问的` : '', spriteCls: 'chibi', cls: 'whisper' });
  thoughtBeat(ev);
  const m = proofMark(ev, 'speech');
  const fix = !prefs.god ? '' : ev.redo ? '🙊 翻译里点了别人的名，被打回去重说' : ev.fallback ? '🙊 翻译里点了别人的名，换成了一句保险的' : '';
  const sub = ev.failed ? speechSub(ev) : joinSub(to ? `↩️ 替小克回答 ${to}` : '', fix, hushSub(ev));
  pushPaged({ seq, type: 'line', seat: ev.seat, expr: ev.expression, text: speechText(ev), tag: SPEECH_TAG.xiaoke, sub: subWith(sub, m), proof: m.proof, orig: m.orig, ...leakOrig(ev), ...hushBeat(ev), bg: true });
}

// 想事情：固定换成沉思脸（表情还是用她选的，蹦字声跟着她的表情走）
function thoughtBeat(ev, extra = {}) {
  if (!prefs.god || !prefs.thoughts || !ev.thought) return;
  const m = proofMark(ev, 'thought');
  pushPaged({ seq: ev.seq, part: 0, type: 'thought', seat: ev.seat, expr: ev.expression, spriteExpr: THINK_FACE, text: ev.thought, tag: ev.muted ? '内心 · 被禁言' : '内心', cls: 'thought', spriteCls: 'thought', bg: true, ...m, sub: subWith('', m), ...extra });
}

function speechText(ev) {
  if (ev.muted) return '（……被禁言了，一个字都不能说，只能干瞪眼。）';
  if (ev.failed) return '（……她好像卡住了，没说出话来。）';
  if (!ev.text) return ev.kind === 'last' ? '（她没有留下遗言。）' : '（……她选择了沉默。）';
  return ev.text;
}

function actionText(ev) {
  switch (ev.kind) {
    case 'guard':
      return ev.target ? `今晚守护 ${label(ev.target)}。` : '今晚空守。';
    case 'seer':
      return `查验 ${label(ev.target)} —— ${ev.isWolf ? '是狼人！🐺' : '是好人。'}`;
    case 'witch':
      if (ev.save) return `用解药救下了 ${label(ev.target)}。`;
      if (ev.poison) return `用毒药毒了 ${label(ev.target)}。`;
      return '今晚没有用药。';
    case 'hunter':
      return '决定不开枪。';
    default:
      return ev.text || '';
  }
}

// 这一拍的字（谁投了谁、点名了谁）按事件发生那一刻、谁在顶号来写
function beatsFor(ev) {
  const keep = S.viewCtx;
  S.viewCtx = S.snaps[ev.seq] || keep;
  try {
    beatsForEv(ev);
  } finally {
    S.viewCtx = keep;
  }
}

function beatsForEv(ev) {
  const god = prefs.god;
  const seq = ev.seq;
  switch (ev.type) {
    case 'game_start':
      setupPlayers(ev);
      if (ev.mode === 'apartment') {
        const e = ev.episode || {};
        const d = new Date(e.date);
        const when = Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1} 月 ${d.getDate()} 日 星期${e.weekday || ''}`;
        S.episode = e;
        // 标题卡和「今日小剧场」并成一拍：原来标题卡那一拍对话框是空的，要白点一下
        pushBeat({
          seq, type: 'phase', lines: 0, cls: 'phase',
          title: { icon: '📺', title: `${epLabel(e.no)} · ${e.title}`, sub: [when, e.writer?.name ? `编剧 ${e.writer.name}` : ''].filter(Boolean).join(' · ') },
          text: `📺 中转站公寓 · ${epLabel(e.no)}《${e.title}》`,
          sub: [when, e.writer?.name ? `今天的编剧：${e.writer.name}（${e.writer.model}）` : '', ev.mock ? '演示模式：这一集是示范稿' : ''].filter(Boolean).join('　'),
        });
        break;
      }
      pushBeat({
        seq, type: 'card', card: 'cast', ev, judge: true, cls: 'narration',
        text: `本局 ${S.players.length} 人：${ev.setup}。`,
        sub: ev.mock ? '演示模式：台词是随机生成的假台词，只用来看流程。填好 API Key 再重启就是真模型了。' : '',
      });
      break;

    case 'phase':
      pushBeat({
        // 公寓的旁白各占一拍，换场这一拍没人接话，就把「时间 · 地点」写在对话框里，免得空着
        seq, type: 'phase', text: isApt() ? `${ev.icon || '🏠'} ${ev.sub ? `${ev.sub} · ` : ''}${ev.title}` : '', lines: 0, cls: 'phase',
        title: { icon: ev.icon || (isUc() && ev.phase === 'day' ? '🔎' : PHASE_ICON[ev.phase]) || '✦', title: ev.title, sub: ev.sub || (ev.phase === 'night' ? `NIGHT ${ev.day}` : ev.phase === 'day' ? `${isUc() ? 'ROUND' : 'DAY'} ${ev.day}` : ev.phase === 'review' ? 'AFTER PARTY' : 'PROLOGUE') },
      });
      break;

    case 'narration':
      if (ev.secret && !god) break;
      if (ev.aside) {
        const from = S.beats.findLastIndex((x) => x.type === 'phase');
        const scene = S.beats.slice(from + 1).filter((x) => x.seat && x.type === 'line');
        // 旁白里点了谁的名，台上就站谁（最先提到的那个）；没点名就留着这一场刚才说话的人
        const named = S.players.map((p) => [p, ev.text.indexOf(p.name)]).filter(([, i]) => i >= 0).sort((x, y) => x[1] - y[1])[0]?.[0];
        const last = named ? scene.findLast((x) => x.seat === named.seat) || { seat: named.seat } : scene.at(-1);
        pushPaged({ seq, type: 'narr', text: ev.text, cls: 'narration aside', ...(last ? { spriteSeat: last.seat, spriteExpr: last.expr || '', spriteCls: 'apt-aside' } : {}) });
        break;
      }
      pushNarration(ev);
      break;

    case 'speech': {
      if (ev.secret && !god) break;
      if (ev.kind === 'xiaoke') {
        xiaokeBeats(ev);
        break;
      }
      const scene = ev.kind === 'wolf' ? 'wolf' : null;
      thoughtBeat(ev, { scene, ...((ev.kind === 'dm' || ev.kind === 'read') && S.codmLost ? { splitLost: S.codmLost, spriteCls: 'thought split-left' } : {}) });
      const sub = speechSub(ev);
      const cls = ev.kind === 'review' ? 'review' : undefined;
      const m = proofMark(ev, 'speech');
      const tag = ev.extra ? '额外发言' : ev.kind === 'read' && ev.tag ? `DM 念本 · ${ev.tag}` : SPEECH_TAG[ev.kind] || '';
      const dir = ev.dir ? `🎬 ${ev.dir}` : ''; // 本子里的舞台提示（火箭班的开场词）
      // 文心刚断线：DM 这一句接过话头，斜线那半边还挂着雪花
      const host = ev.kind === 'dm' || ev.kind === 'read';
      const lost = host && S.codmLost ? { splitLost: S.codmLost, spriteCls: 'split-left' } : {};
      if (host) S.codmLost = null;
      pushPaged({ seq, type: 'line', seat: ev.seat, expr: ev.expression, text: speechText(ev), tag, sub: subWith(joinSub(dir, sub, leakSub(ev), hushSub(ev)), m), proof: m.proof, orig: m.orig, ...leakOrig(ev), ...hushBeat(ev), muted: !!ev.muted, scene, cls, bg: true, ...lost, ...(ev.snap ? { snap: true } : {}) });
      break;
    }

    case 'action': {
      if (ev.kind === 'hunter' && !ev.secret) {
        thoughtBeat(ev, { snapSeq: seq - 1 });
        const hm = proofMark(ev, 'speech');
        pushPaged({ seq, type: 'line', seat: ev.seat, expr: ev.expression || '生气', text: ev.speech || '（她亮出猎人牌，举起了枪——）', tag: '开枪', sub: subWith('', hm), proof: hm.proof, orig: hm.orig, bg: true, snapSeq: seq - 1 });
        pushBeat({ seq, part: 2, type: 'narr', judge: true, text: `💥 ${ev.text}`, cls: 'narration', spriteSeat: ev.target, spriteExpr: '害怕', spriteCls: 'dead' });
        break;
      }
      if (!god) break;
      if (ev.kind === 'wolf_kill') {
        pushBeat({ seq, type: 'narr', judge: true, text: `🐺 ${ev.text}`, cls: 'note', scene: 'wolf', spriteSeat: ev.target, spriteExpr: '平静' });
        break;
      }
      thoughtBeat(ev);
      const sub = ev.failed ? '⚠️ 模型没有回话，法官按规则替她决定' : ev.auto ? '（她没说清楚选谁，法官替她决定了）' : '';
      pushBeat({ seq, type: 'line', seat: ev.seat, expr: ev.expression, text: actionText(ev), tag: '夜间行动', cls: 'note', sub, bg: true });
      break;
    }

    case 'deaths':
      pushBeat({ seq, type: 'card', card: 'deaths', ev, judge: true, text: ev.text, cls: 'narration' });
      break;

    case 'vote': {
      if (!prefs.voteLines) break;
      const text = ev.failed ? '（她没反应过来，这一票算弃权。）' : ev.text || (ev.target ? '（她默默投出了一票。）' : '（她没有投票。）');
      const accuse = ev.round === 'accuse'; // 剧本杀：指认凶手
      const chip = ev.round === 'chip'; // 白塔：调谁的芯片日志（可以投自己）
      const to = !ev.target ? '🗳️ 弃票' : chip ? `📟 调 ${label(ev.target)}${ev.target === ev.seat ? '（自己）' : ''} 的日志` : `${accuse ? '🔪 指认' : '🗳️ 投给'} ${label(ev.target)}${ev.target2 ? ` 和 ${label(ev.target2)}` : ''}`;
      const m = proofMark(ev, 'speech');
      const auto = ev.auto ? '（她没写清楚投谁，法官随机替她投了）' : ev.guess ? '（【选择】没写清楚，从她的理由里认出来的）' : '';
      pushPaged({ seq, type: 'line', seat: ev.seat, expr: ev.expression, text, tag: ev.round === 'pk' ? 'PK 投票' : accuse ? '指认凶手' : chip ? '芯片日志投票' : '投票', sub: subWith(joinSub(`${to}${ev.double ? '（投票卡：两票）' : ''}${auto}`, leakSub(ev), hushSub(ev)), m), proof: m.proof, orig: m.orig, ...leakOrig(ev), ...hushBeat(ev) });
      break;
    }

    case 'vote_result':
      pushBeat({ seq, type: 'card', card: 'votes', ev, judge: true, text: ev.text, cls: 'narration' });
      break;

    // 剧本杀：DM 照本念的线索卡、真相（没有 DM 的局就是法官念）
    case 'clues':
      pushBeat({ seq, type: 'card', card: 'clues', ev, ...(ev.seat ? { seat: ev.seat, expr: '严肃', tag: ev.extra === 'chip' ? 'DM 调取日志' : ev.extra === 'inspect' ? 'DM 公布抽检结果' : 'DM 念线索' } : { judge: true, cls: 'narration' }), text: ev.text });
      break;

    case 'truth':
      pushBeat({
        seq, type: 'card', card: 'truth', ev, ...(ev.seat ? { seat: ev.seat, expr: '严肃', tag: 'DM 公布真相' } : { judge: true, cls: 'narration' }),
        spriteSeat: ev.culprit, spriteExpr: ev.caught ? '害怕' : '开心', text: ev.text,
      });
      break;

    // ---------- 火箭班：副 DM 文心在医院远程连线 ----------
    // 舞台斜着劈成两半：左边是现场的 DM（龙娘），右边是医院病房里的文心。场上的人听得见她（跟场外连线的客串不一样），
    // 可她不知道真相。断线了的话，这句打完那半边变成雪花「📶 医院信号重连中 404」，DM 接过话头的下一句还挂着
    case 'codm': {
      if (ev.who?.id && !S.soulLooks.has(ev.who.id)) S.soulLooks.set(ev.who.id, ev.who);
      const look = ev.who?.id ? soulLook(ev.who.id) : null;
      if (!look) break;
      const why = !ev.drop || ev.read ? '' : ev.why === 'name' ? '📶 话到嘴边要点名，信号断了' : ev.why === 'lost' ? '📶 压根没连上' : '📶 信号断了';
      const think = god && prefs.thoughts && ev.thought ? `💭 ${ev.thought}` : '';
      const via = ev.backup ? '📶 那边信号不好，这句是 MiMo 代打的' : ev.failed ? '⚠️ 这次没连上' : '';
      const sub = joinSub(ev.dir ? `🎬 ${ev.dir}` : ev.read ? '' : '📡 医院远程连线 · 她手里没有 DM 手册', why, via, think);
      const sign = ev.sign ? `📶 ${ev.sign}` : '📶 医院信号重连中 404';
      pushPaged({
        seq, type: 'line', look, codm: true, drop: !!ev.drop, sign, cls: 'codm', expr: ev.expression,
        tag: ev.read ? `副 DM 念本 · ${ev.tag || '开场词'}` : '副 DM · 远程连线', text: ev.text || '滋啦——', sub,
        ...(god && ev.orig ? { leaked: ev.orig, leakWhy: '📶 断线前' } : {}),
        ...(ev.dmSeat ? { spriteSeat: ev.dmSeat, spriteExpr: '平静', spriteCls: 'split-left' } : {}),
      });
      S.codmLost = ev.drop ? sign : null;
      break;
    }

    // ---------- 火箭班：姐姐的传话筒 ----------
    // 每轮质询前，小克拽着克劳德比划，DM 悄悄转达。大家都看得到「传了一条」，内容只在上帝视角
    case 'whisper': {
      if (ev.victim?.id && !S.soulLooks.has(ev.victim.id)) S.soulLooks.set(ev.victim.id, ev.victim);
      const xk = ev.victim?.id ? soulLook(ev.victim.id) : null;
      const sis = label(ev.seat);
      // 问小克（高难度）：姐姐自己就是 DM，小克直接比划给她看；大家只知道「又想起了一点」，想知道就去问
      const sub = ev.toDm
        ? `🤫 第 ${ev.round} 轮质询前：小克缩在姐姐怀里比比划划，${ev.empty ? '这回什么都没想起来' : '又想起了一点（内容只有姐姐知道，质询时可以问小克）'}`
        : `🤫 第 ${ev.round} 轮质询前：小克拽着${sis}的衣角比比划划，DM 凑过去悄悄转达（内容只有${sis}知道）`;
      const tag = ev.toDm ? '小克想起了一点' : '姐姐的传话筒';
      if (xk) pushBeat({ seq, type: 'line', look: xk, text: '呜……', expr: '害怕', tag, sub, spriteCls: 'chibi', cls: 'whisper' });
      else pushBeat({ seq, type: 'narr', judge: true, text: sub, cls: 'narration', spriteSeat: ev.seat });
      if (!god) break;
      const text = ev.empty ? '（小克这回只憋出一声「呜……」，什么都没比划出来。）' : plainMd(ev.text);
      const head = ev.empty ? '🤫 悄悄话' : `🤫 悄悄话 · 碎片${ev.cn}`;
      if (ev.toDm && xk) pushPaged({ seq, part: 2, type: 'line', look: xk, expr: '害羞', text: ev.empty ? text : `（比划给姐姐看）${text}`, tag: head, sub: '只有姐姐看得懂', cls: 'whisper', soft: true, spriteCls: 'chibi' });
      else if (ev.dmSeat) pushPaged({ seq, part: 2, type: 'line', seat: ev.dmSeat, expr: '平静', text, tag: head, sub: `只有${sis}听得见`, cls: 'whisper', soft: true, spriteSeat: ev.seat, spriteExpr: ev.empty ? '困惑' : '害羞' });
      else pushPaged({ seq, part: 2, type: 'narr', judge: true, text: `${head}：${text}`, cls: 'note', spriteSeat: ev.seat });
      break;
    }

    // ---------- 雪夜双钟：私密搜证 ----------
    // 去哪儿大家都看得见；搜到什么只有她自己知道（上帝视角多一拍）
    case 'search': {
      thoughtBeat(ev);
      const where = `🔦 去「${ev.spot?.name || '？'}」搜证${ev.auto ? '（没说清去哪儿，法官替她指了一处）' : ''}`;
      pushPaged({ seq, type: 'line', seat: ev.seat, expr: ev.expression, text: speechText(ev), tag: `私密搜证 · 第 ${ev.round} 次`, sub: joinSub(where, hushSub(ev)), ...hushBeat(ev), bg: true });
      if (god) pushPaged({ seq, part: 2, type: 'narr', judge: true, text: `🔎 ${label(ev.seat)}在「${ev.spot?.name || '？'}」搜到：${plainMd(ev.result)}`, cls: 'note', spriteSeat: ev.seat, spriteExpr: '严肃' });
      break;
    }

    // ---------- 火箭班高难度：物证抽检 ----------
    case 'pick': {
      if (!prefs.voteLines) break;
      const text = ev.failed ? '（她没反应过来，这一票算弃权。）' : ev.text || '（她默默投了一票。）';
      const to = ev.option ? `🔬 想抽：${ev.option.no}. ${ev.option.name}` : '🔬 弃权';
      const how = ev.guess ? '（【选择】没写清楚，从她的理由里认出来的）' : '';
      pushPaged({ seq, type: 'line', seat: ev.seat, expr: ev.expression, text, tag: '物证抽检投票', sub: joinSub(to + how, hushSub(ev)), ...hushBeat(ev) });
      break;
    }

    case 'pick_result':
      pushBeat({ seq, type: 'card', card: 'picks', ev, judge: true, text: ev.text, cls: 'narration' });
      break;

    // 观众的道具卡：法官当众宣布（没用上、退回来的，用旁白的灰字）
    case 'card':
      pushBeat({
        seq, type: 'narr', judge: true, text: ev.text, cls: ev.fizzle ? 'secret' : 'cardfx', cardFx: ev.card, fizzle: !!ev.fizzle,
        ...(ev.fizzle ? {} : { spriteSeat: ev.seat, spriteExpr: CARD_EXPR[ev.card] }),
      });
      break;

    case 'award': {
      if (!prefs.voteLines) break;
      const text = ev.failed ? '（她没反应过来，这一票算弃权。）' : ev.text || '（她默默投完了票。）';
      const pick = (head, s) => `${head} ${s ? label(s) : '弃权'}`;
      pushPaged({ seq, type: 'line', seat: ev.seat, expr: ev.expression, text, tag: '评选', cls: 'review', sub: `${pick('🏆 MVP →', ev.mvp)}　${pick('🍳 背锅 →', ev.goat)}` });
      break;
    }

    case 'award_result':
      pushBeat({ seq, type: 'card', card: 'awards', ev, judge: true, text: ev.text, cls: 'narration', stop: true });
      break;

    case 'exile':
      pushBeat({
        seq, type: 'narr', judge: true, text: ev.idiot ? `🃏 ${ev.text}` : ev.text, cls: 'narration',
        spriteSeat: ev.seat, spriteExpr: ev.idiot ? '兴奋' : ev.role === 'civilian' ? '生气' : '害怕', spriteCls: ev.idiot ? '' : 'dead',
      });
      break;

    case 'game_over': {
      const who = WIN_TEXT[ev.winner] || '平局。';
      const words = ev.words ? `平民的词是「${ev.words.civilian}」，卧底的词是「${ev.words.undercover}」。` : '';
      const more = ev.review ? '\n别走——接下来是赛后复盘：身份全开，开吵！' : '';
      pushBeat({ seq, type: 'card', card: 'over', ev, judge: true, text: `游戏结束：${ev.reason}。${who}${words}${more}`, cls: 'narration', stop: true });
      break;
    }

    // ---------- 豆姐夺舍 ----------
    // 场外打分：分数大家都看得到；评语只在上帝视角（打分理由在对话记录里）
    case 'judge': {
      const look = ev.judge?.id && ev.judge.id !== 'judge' ? soulLook(ev.judge.id) : null; // 混元亲自打分：用她自己的立绘和声音
      const base = {
        seq, tag: '场外打分', cls: 'judge', why: god ? ev.thought || '' : '',
        text: god && ev.comment ? ev.comment : `${ev.score} 分。`,
        sub: `📋 给${ev.of?.name || '她'}这句打了 ${ev.score} 分（满分 10）${ev.takeover ? '　📉 太低了——换人！' : ''}`,
      };
      if (look) pushBeat({ ...base, type: 'line', look, expr: ev.expression });
      else pushBeat({ ...base, type: 'narr', judge: true, judgeName: `📋 ${ev.judge?.name || '评委'}`, spriteSeat: ev.seat, ...(ev.takeover ? { spriteExpr: '害怕' } : ev.score >= 8 ? { spriteExpr: '开心' } : {}) });
      break;
    }

    // 顶号：法官宣布（旧的那个吓一跳、闪两下），新的人上号说一句。作罢的（她已经出局了）用灰字
    case 'possess': {
      if (ev.fizzle) {
        pushBeat({ seq, type: 'narr', judge: true, text: `🔄 ${ev.text}`, cls: 'secret' });
        break;
      }
      if (ev.to?.id && !S.soulLooks.has(ev.to.id)) S.soulLooks.set(ev.to.id, ev.to);
      const how = ev.by === 'viewer' ? '观众点将' : `${ev.judge?.name || '评委'}打了 ${ev.score} 分`;
      pushBeat({ seq, type: 'narr', judge: true, text: `🔄 ${ev.text}`, cls: 'narration possess', spriteSeat: ev.seat, spriteExpr: '害怕', spriteCls: 'possess-out', snapSeq: seq - 1 });
      pushBeat({ seq, part: 2, type: 'line', seat: ev.seat, text: ev.line || '这个号，我接了。', tag: '顶号上场', cls: 'possess', spriteCls: 'possess-in', bg: true, sub: `🔄 ${ev.from?.name || ''} → ${ev.to?.name || ''}（${how}）　场上的人还不知道换了人` });
      break;
    }

    // ---------- 文心客串 ----------
    // 场外连线：右上角滑出小窗（她的图是白底的，装在相框里），对话框换成她的蓝。场上的人听不见，只有观众看得到
    // （她只看公开的东西，开不开上帝视角都不会剧透）。舞台上留着刚才说话的那位、暗一点，像直播切了个连线小窗
    case 'cameo': {
      if (ev.who?.id && !S.soulLooks.has(ev.who.id)) S.soulLooks.set(ev.who.id, ev.who);
      const look = ev.who?.id ? soulLook(ev.who.id) : null;
      if (!look || !ev.text) break;
      const last = S.beats.findLast((x) => x.seat && (x.type === 'line' || x.type === 'thought'));
      const hello = ev.n === 1 ? `🎬 ${look.name}${look.label ? `（${look.label}）` : ''}客串：场外连线，场上的人听不见，只有观众看得到` : `📡 第 ${ev.n} 次连线`;
      const think = god && prefs.thoughts && ev.thought ? `　💭 ${ev.thought}` : '';
      const via = ev.backup ? '　📶 那边信号不好，这句是 MiMo 代打的' : ''; // 文心走别家接口（OpenRouter）没连上，换回了默认模型
      pushPaged({ seq, type: 'line', look, cameo: true, cls: 'cameo', tag: '📡 场外连线', text: ev.text, expr: ev.expression, sub: hello + via + think, ...(last ? { spriteSeat: last.seat, spriteExpr: '', spriteCls: 'aside' } : {}) });
      break;
    }

    case 'game_end':
      if (S.gameMode !== 'apartment') break;
      pushBeat({ seq, type: 'narr', judge: true, judgeName: '📺 本集完', text: `—— ${epLabel(ev.no)}《${ev.title}》完 ——${ev.memo?.what ? `
${ev.memo.what}` : ''}`, cls: 'narration', sub: ev.memo?.lead ? `今天的主角：${ev.memo.lead}` : '', stop: true });
      break;

    case 'fatal':
      pushBeat({ seq, type: 'narr', judge: true, text: `⚠️ 出错了，这局没法继续：\n${ev.message}`, cls: 'fatal', stop: true });
      break;

    default:
      break; // error 不单独占一拍（那句台词会显示「卡住了」）
  }
}

// 这局的事件到齐了没有：复盘也吵完了才算（老存档、关了复盘的局，game_over 就是结束）
const isEndEvent = (e) => e.type === 'fatal' || e.type === 'game_end' || (e.type === 'game_over' && !e.review);
const eventsComplete = () => S.events.some(isEndEvent);

function pushEndNote() {
  if (!S.endNote) return;
  const seq = Math.max(0, S.events.length - 1);
  pushBeat({ seq, part: 9, type: 'narr', judge: true, text: `（${S.endNote}）`, cls: 'secret', synthetic: true });
}

function setEndNote(msg) {
  if (S.endNote || eventsComplete()) {
    S.finished = true;
    return;
  }
  S.endNote = msg;
  S.finished = true;
  pushEndNote();
}

function rebuild() {
  if (S.screen !== 'game' || !S.events.length) return;
  const cur = S.beats[S.pos];
  const key = cur ? { seq: cur.seq, part: cur.part } : null;
  S.beats = [];
  S.pos = -1;
  for (const ev of S.events) beatsFor(ev);
  pushEndNote();
  const i = key ? findBeat(key) : -1;
  if (i >= 0) show(i, { instant: true });
  else if (S.beats.length && key) show(0, { instant: true });
  else updateWaiting();
}
let rebuildTimer = 0;
function rebuildSoon() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(rebuild, 120);
}

function findBeat(key) {
  if (!key) return -1;
  let best = -1;
  for (let i = 0; i < S.beats.length; i++) {
    const b = S.beats[i];
    if (b.seq < key.seq || (b.seq === key.seq && b.part <= key.part)) best = i;
    else break;
  }
  return best;
}

// ---------- 收事件 ----------
function addEvent(ev, { quiet = false } = {}) {
  if (!ev || typeof ev.seq !== 'number') return;
  if (ev.seq < S.events.length) return; // 重复的
  if (ev.seq > S.events.length) {
    // 中间漏了：重新连一次，从漏的地方补
    if (!quiet && S.mode === 'live') connect();
    return;
  }
  S.events.push(ev);
  S.snaps.push(applyEvent(S.snaps[S.snaps.length - 1] || initialSnap(), ev));

  if (ev.seat != null && ['speech', 'vote', 'award', 'action', 'error', 'judge', 'possess', 'search', 'pick'].includes(ev.type)) S.busy.delete(ev.seat);
  if (ev.type === 'cameo' || ev.type === 'codm') S.busy.delete(ev.type);
  if (['phase', 'game_over', 'award_result', 'game_end', 'fatal'].includes(ev.type)) S.busy.clear();
  if (isEndEvent(ev)) S.finished = true;

  const fresh = !quiet && Date.now() - (ev.t || 0) < 20_000;
  if (fresh && ev.type === 'error') {
    const msg = String(ev.message || '').slice(0, 160);
    toast(`${label(ev.seat)}（${ev.model}）这句没回上来：${msg}`);
  }
  if (fresh && ev.type === 'fatal') toast(ev.message, 'err', 12000);

  try {
    beatsFor(ev);
  } catch (e) {
    console.error('生成节拍失败', ev, e);
  }
}

function onStatus(ev) {
  // 文心场外连线：不在座位上，单独占一个位置。连上了有 cameo 事件清掉；没连上的话，下一个人开始想的时候清掉
  // 火箭班的副 DM 文心（codm）也一样，不在座位上
  const key = ev.seat ?? (ev.kind === 'cameo' || ev.kind === 'codm' ? ev.kind : null);
  if (key == null) return;
  // 发言、守卫这些是一个接一个的；同类的旧状态可以清掉。投票是一起投的，保留
  if (!PARALLEL.has(ev.kind)) for (const [k, v] of S.busy) if (v.kind === ev.kind) S.busy.delete(k);
  // 场外打分是一句接一句的：下一个人开始想了，说明打分已经完了（打分失败时没有 judge 事件来清掉它）
  if (ev.kind !== 'judge') for (const [k, v] of S.busy) if (v.kind === 'judge') S.busy.delete(k);
  if (ev.kind !== 'cameo') S.busy.delete('cameo');
  if (ev.kind !== 'codm') S.busy.delete('codm');
  S.busy.set(key, { seat: ev.seat, kind: ev.kind, secret: ev.secret, t: Date.now() });
  updateWaiting();
}

let afterTimer = 0;
function afterEvents() {
  if (S.restoreKey) {
    // 刚连上时会一口气收到之前的所有事件：等它们收完再跳到上次看到的地方
    clearTimeout(afterTimer);
    afterTimer = setTimeout(flushEvents, 250);
    return;
  }
  if (!afterTimer) afterTimer = setTimeout(flushEvents, 60);
}

function flushEvents() {
  afterTimer = 0;
  if (S.screen !== 'game') return;
  if (S.restoreKey) {
    const i = findBeat(S.restoreKey);
    S.restoreKey = null;
    if (i >= 0) {
      show(i, { instant: true });
      return;
    }
    S.wantNext = true;
  }
  if (S.wantNext && S.pos < S.beats.length - 1) show(S.pos + 1);
  else {
    updateWaiting();
    reportCursor();
    preloadAhead();
  }
}

// ---------- 实时连接 ----------
function closeStream() {
  if (S.es) {
    S.es.onmessage = S.es.onerror = S.es.onopen = null;
    S.es.close();
    S.es = null;
  }
}

function connect() {
  closeStream();
  const since = S.events.length - 1;
  const es = new EventSource(`/api/events?gameId=${encodeURIComponent(S.gameId)}&since=${since}`);
  S.es = es;
  es.onopen = () => {
    if (S.connLost) {
      S.connLost = false;
      updateWaiting();
    }
  };
  es.onmessage = (m) => {
    if (S.es !== es) return;
    let ev;
    try { ev = JSON.parse(m.data); } catch { return; }
    if (ev.gameId !== S.gameId) return;
    if (ev.type === 'status') onStatus(ev);
    else addEvent(ev);
    afterEvents();
  };
  es.onerror = () => {
    if (S.es !== es) return;
    if (es.readyState === EventSource.CLOSED) streamGone();
    else {
      S.connLost = true;
      updateWaiting();
    }
  };
}

// 服务器上已经没有这局了（程序重启过，或者开了新的一局）
async function streamGone() {
  closeStream();
  try {
    const st = await api('/api/status');
    S.connLost = false;
    if (st.current?.id === S.gameId && !st.current.finished) {
      setTimeout(() => S.mode === 'live' && !S.finished && connect(), 1500);
      return;
    }
    const data = await api(`/api/games/${encodeURIComponent(S.gameId)}`).catch(() => null);
    for (const ev of data?.events || []) if (ev.seq >= S.events.length) addEvent(ev, { quiet: true });
    if (st.current?.id === S.gameId && st.current.finished) setEndNote('这局已经停止了，后面没有内容了。');
    else setEndNote('这局已经不在服务器上运行了（程序重启过，或者开了新的一局），后面没有内容了。');
    afterEvents();
  } catch {
    S.connLost = true;
    updateWaiting();
    setTimeout(() => S.mode === 'live' && !S.finished && streamGone(), 3000);
  }
}

let lastPoll = 0;
async function pollIfStale(force) {
  if (S.mode !== 'live' || S.finished || S.screen !== 'game') return;
  if (!force && Date.now() - lastPoll < 5000) return;
  lastPoll = Date.now();
  try {
    const st = await api('/api/status');
    if (S.connLost && S.es?.readyState !== EventSource.OPEN) return;
    if (!st.current || st.current.id !== S.gameId) streamGone();
    else if (st.current.finished && S.events.length >= st.current.events) {
      setEndNote('这局已经停止了，后面没有内容了。');
      afterEvents();
    }
  } catch {}
}

// 告诉服务器观众看到哪儿了（模型最多领先几句，看得慢就先停一停，省额度）
let lastCursor = { seq: -2, full: null };
let cursorTimer = 0;
function seenSeq() {
  const cur = S.beats[S.pos];
  const next = S.beats[S.pos + 1];
  if (!cur) return S.beats.length ? -1 : S.events.length - 1;
  // 已经看到最新一句了：没有对应节拍的事件（比如不开上帝视角时夜里的行动）也算看过
  if (!next) return S.events.length - 1;
  return Math.max(cur.endSeq, next.seq - 1);
}
function reportCursor(now) {
  if (S.mode !== 'live' || !S.gameId) return;
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => {
    const seq = seenSeq();
    const full = !!(prefs.fullSpeed || S.skip || S.ctrlSkip);
    if (seq === lastCursor.seq && full === lastCursor.full) return;
    lastCursor = { seq, full };
    fetch('/api/cursor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: S.gameId, seq, fullSpeed: full }),
    }).catch(() => { lastCursor = { seq: -2, full: null }; });
  }, now ? 0 : 150);
}

// ---------- 开局 / 继续 / 回放 ----------
function resetSession(mode, gameId) {
  closeStream();
  clearTimeout(autoTimer);
  clearTimeout(afterTimer);
  afterTimer = 0;
  Object.assign(S, {
    screen: 'game', mode, gameId, mock: false, events: [], snaps: [], players: [], bySeat: new Map(), beats: [], pos: -1,
    finished: mode === 'replay', wantNext: false, busy: new Map(), restoreKey: null, endNote: null, connLost: false, hideUi: false,
    gameMode: 'werewolf', words: null, script: null, benched: [], episode: null, boards: null,
  });
  renderBoards();
  lastCursor = { seq: -2, full: null };
  S.cardPending = new Map();
  stopTargeting();
  closeBubble();
  rosterHtml = '';
  $('#roster').innerHTML = '';
  setSprite(null);
  setBg(null);
  playTitle(null);
  $('#card').classList.add('hidden');
  $('#card').innerHTML = '';
  $('#nameplate').classList.add('hidden');
  $('#dialog').className = 'narration';
  $('#dialog').style.setProperty('--c', JUDGE_COLOR);
  $('#dlg-sub').textContent = '';
  $('#stage').className = 'scene-intro';
  $('#phase-icon').textContent = '✦';
  $('#phase-text').textContent = '准备中';
  $('#title-screen').classList.add('hidden');
  typeText(mode === 'live' ? '（正在准备对局……）' : '', true);
  updateControls();
}

function startLive(gameId, { fresh = false } = {}) {
  resetSession('live', gameId);
  S.restoreKey = fresh ? null : loadPos(gameId);
  S.wantNext = fresh || !S.restoreKey;
  connect();
  // 刷新过网页：服务器记着这局用掉了哪些卡（法官还没宣布的也算「生效中」）
  if (!fresh) {
    api('/api/status')
      .then((st) => {
        if (st.current?.id !== gameId || S.gameId !== gameId) return;
        for (const k of Object.keys(st.current.cards || {})) if (!S.cardPending.has(k)) S.cardPending.set(k, 0);
        renderTray();
      })
      .catch(() => {});
  }
}

async function newGame() {
  if (prefs.gameMode === 'drift') return void (location.href = 'drift.html'); // 漂流记不开局，去它自己的网页
  try {
    const r = await api('/api/game/new', { mode: prefs.gameMode, script: prefs.mystery, intro: prefs.intro, review: prefs.review, lookahead: prefs.lookahead, proofread: prefs.proofread, cameo: prefs.cameo });
    closePanel();
    startLive(r.gameId, { fresh: true });
  } catch (e) {
    toast(e.message);
    if (/启用/.test(e.message)) openSettings();
  }
}

async function openReplay(id) {
  try {
    const st = await api('/api/status').catch(() => null);
    if (st?.current?.id === id && !st.current.finished) {
      closePanel();
      startLive(id);
      return;
    }
    const data = await api(`/api/games/${encodeURIComponent(id)}`);
    closePanel();
    resetSession('replay', id);
    for (const ev of data.events || []) addEvent(ev, { quiet: true });
    if (!eventsComplete()) setEndNote(S.events.some((e) => e.type === 'game_over') ? '复盘还没吵完就停止了。' : '这局没有打完就停止了。');
    const i = findBeat(loadPos(id));
    if (S.beats.length) show(Math.max(0, i), { instant: i > 0 });
  } catch (e) {
    toast(`打开存档失败：${e.message}`);
  }
}

// ---------- 中转站公寓：剧集列表、写新的一集、播一集 ----------
// 分季（季的分界由服务器给：/api/apartment 的 seasons）
// 跟 src/apartment.js 的 seasonOf 一样：一段段区间，同一个 key 的几段接着数
let aptSeasons = [{ key: 's1', name: '第一季', from: 1 }];
function seasonOf(no) {
  const list = aptSeasons;
  let i = 0;
  list.forEach((r, k) => {
    if (no >= r.from) i = k;
  });
  const r = list[i];
  let sep = no - r.from + 1;
  for (let k = 0; k < i; k++) if (list[k].key === r.key) sep += list[k + 1].from - list[k].from;
  return { skey: r.key, sname: r.name, sep };
}
// 「第 5 集」；分了季以后带上季名：「第二季 · 第 1 集」「番外 · 方块世界 · 第 3 集」
function epLabel(no) {
  if (aptSeasons.length < 2) return `第 ${no} 集`;
  const { sname, sep } = seasonOf(no);
  return `${sname} · 第 ${sep} 集`;
}
async function openEpisode(no) {
  try {
    const [data, list] = await Promise.all([api(`/api/apartment/${no}`), api('/api/apartment').catch(() => null)]);
    if (list) aptNos = list.episodes.map((e) => e.no).sort((a, b) => a - b);
    if (list?.seasons?.length) aptSeasons = list.seasons;
    closePanel();
    resetSession('replay', data.id);
    S.boards = data.boards || null;
    renderBoards();
    for (const ev of data.events || []) addEvent(ev, { quiet: true });
    const i = findBeat(loadPos(data.id));
    if (S.beats.length) show(Math.max(0, i), { instant: i > 0 });
  } catch (e) {
    toast(`打开这一集失败：${e.message}`);
  }
}

let aptPoll = 0;
async function openApartment() {
  clearTimeout(aptPoll);
  const first = !S.panel || $('#panel-title').textContent !== '中转站公寓';
  if (first) openPanel('中转站公寓', '<p class="muted">读取中……</p>');
  let d;
  try {
    d = await api('/api/apartment');
  } catch (e) {
    $('#panel-body').innerHTML = `<p class="warn">${esc(e.message)}</p>`;
    return;
  }
  if (!S.panel || $('#panel-title').textContent !== '中转站公寓') return;
  const keep = $('#apt-writer')?.value || prefs.aptWriter || '';
  const opts = [`<option value="">轮流（下一位：${esc(d.writers[d.episodes.length % Math.max(1, d.writers.length)]?.name || '?')}）</option>`, ...d.writers.map((w) => `<option value="${esc(w.id)}"${w.id === keep ? ' selected' : ''}>${esc(w.name)}（${esc(w.model)}）</option>`)].join('');
  if (d.seasons?.length) aptSeasons = d.seasons;
  // 季标签：按第一次出现的顺序排（第一季、第二季、番外……），只列有剧集的
  const keyOf = (e) => e.skey || seasonOf(e.no).skey;
  const keys = [];
  for (const r of aptSeasons) if (!keys.includes(r.key) && d.episodes.some((e) => keyOf(e) === r.key)) keys.push(r.key);
  const latest = d.episodes.length ? keyOf(d.episodes.reduce((a, b) => (b.no > a.no ? b : a))) : 's1';
  const cur = keys.includes(prefs.aptSeason) ? prefs.aptSeason : latest;
  const nameOf = (k) => aptSeasons.find((r) => r.key === k)?.name || k;
  const tabs = keys.length > 1 ? `<div class="apt-seasons" role="tablist">${keys.map((k) => `<button data-season="${esc(k)}" role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}">${esc(nameOf(k))}<small>${d.episodes.filter((e) => keyOf(e) === k).length} 集</small></button>`).join('')}</div>` : '';
  const shown = keys.length > 1 ? d.episodes.filter((e) => keyOf(e) === cur) : d.episodes;
  const busy = d.writing ? `<p class="apt-busy"><span class="dots"><i></i><i></i><i></i></span> ${esc(d.writing.writer.name)}正在写${epLabel(d.writing.no)}……（${Math.round((Date.now() - d.writing.since) / 1000)} 秒）</p>` : '';
  const list = shown.length
    ? `${tabs}<div class="saves">${shown
        .map((e) => {
          const dt = new Date(e.date);
          const when = Number.isNaN(dt.getTime()) ? '' : `${dt.getMonth() + 1} 月 ${dt.getDate()} 日 星期${e.weekday}`;
          const warn = e.warnings ? ` · ⚠️ ${e.warnings} 处不合规矩` : '';
          return `<div class="save" data-ep="${e.no}"><div><b>${epLabel(e.no)} · ${esc(e.title)}</b><br><small>${esc(when)} · 编剧 ${esc(e.writer?.name || '?')} · ${esc(e.cast.join('、'))}${e.mock ? ' · 演示' : ''}${warn}</small></div><span>▶</span></div>`;
        })
        .join('')}</div>`
    : '<p class="muted">还没有剧集。点上面的按钮，请一位模型娘写第一集。</p>';
  $('#panel-body').innerHTML = `<div class="apt-head"><p class="muted">一栋老楼改的 API 中转站，楼下接单、楼上过日子。每天一集小日常，一位模型娘当编剧（大约十几秒到一分钟，花一次模型调用）。${d.mock ? '<br><span class="warn">现在是演示模式：写出来的是示范稿。</span>' : ''}</p>
    <div class="apt-write"><label>编剧 <select id="apt-writer">${opts}</select></label><button id="apt-go" class="primary"${d.writing ? ' disabled' : ''}>✍️ 写新的一集</button></div>${busy}</div>${list}`;
  if (d.writing) aptPoll = setTimeout(openApartment, 1500);
}

async function writeApartment() {
  const writer = $('#apt-writer')?.value || '';
  prefs.aptWriter = writer;
  savePrefs();
  const go = $('#apt-go');
  if (go) go.disabled = true;
  const req = api('/api/apartment/write', { writer });
  setTimeout(openApartment, 300); // 列表上显示「正在写」
  try {
    const r = await req;
    toast(`${epLabel(r.no)}《${r.title}》写好了${r.warnings?.length ? `（${r.warnings.join('；')}）` : ''}`, 'info', 8000);
  } catch (e) {
    toast(`没写成：${e.message}`);
  }
  if (S.panel && $('#panel-title').textContent === '中转站公寓') openApartment();
}

// 按钮在对话框里，点了不能顺带翻页，所以在捕获阶段先拦下来
document.addEventListener(
  'click',
  (e) => {
    const b = e.target.closest('#apt-nav button');
    if (!b) return;
    e.stopPropagation();
    e.preventDefault();
    if (b.disabled) return;
    if (b.dataset.go === 'list') openApartment();
    else if (b.dataset.go) openEpisode(Number(b.dataset.go));
  },
  true,
);

document.addEventListener('click', (e) => {
  if (!e.target.closest('#panel-body')) return;
  if (e.target.closest('#apt-go')) return void writeApartment();
  const sb = e.target.closest('.apt-seasons button[data-season]');
  if (sb) {
    prefs.aptSeason = sb.dataset.season;
    savePrefs();
    return void openApartment();
  }
  const ep = e.target.closest('.save[data-ep]');
  if (ep) openEpisode(Number(ep.dataset.ep));
});

// ---------- 播放 ----------
function show(i, { instant = false } = {}) {
  const b = S.beats[i];
  if (!b) return;
  S.pos = i;
  S.wantNext = false;
  clearTimeout(autoTimer);
  try {
    render(b, instant);
  } catch (e) {
    console.error(e);
    toast(`界面出错了：${e.message}`);
    typer.done = true;
  }
  savePos();
  reportCursor();
  preloadAhead();
  renderAptNav();
  boardSpeak(b);
}

// 公寓：一集播到最后一拍，对话框上面出「上一集 / 剧集列表 / 下一集」，方便追剧
let aptNos = []; // 已经写好的集数，从小到大
// ---------- 公寓：大堂的两块屏（左：调用排行榜，右：今日倍率表）----------
// 数据是服务器按剧情编的（src/apartment.js 的 stationBoards）：倍率跟着剧情变，排行榜从剧本里数台词
function renderBoards() {
  const b = S.boards;
  const on = !!(b && prefs.boards && S.screen === 'game');
  document.body.classList.toggle('has-boards', on); // 宽度不够时 CSS 会把对话框收窄，给两块屏让地方
  $('#controls [data-act="boards"]')?.classList.toggle('hidden', !b); // 只有公寓剧集才有这个按钮
  updateControls();
  if (!on) {
    for (const el of $$('.st-board')) el.parentNode.removeChild(el);
    return;
  }
  const mk = (id) => {
    let el = $('#' + id);
    if (!el) {
      el = document.createElement('aside');
      el.id = id;
      el.className = 'st-board ui';
      $('#stage').append(el);
    }
    return el;
  };
  const medal = ['🥇', '🥈', '🥉'];
  const maxT = Math.max(1, ...b.rank.map((r) => r.total));
  mk('board-rank').innerHTML = `<header><b>调用排行榜</b><small>累计到本集</small></header>
    <ol>${b.rank.map((r, i) => `<li data-name="${esc(r.name)}" style="--c:${esc(r.color)}"><span class="no">${medal[i] || i + 1}</span><span class="nm">${esc(r.name)}</span><span class="bar"><i style="width:${Math.round((r.total / maxT) * 100)}%"></i></span><span class="val">${r.total}</span><span class="ep${r.id === b.mvp ? ' mvp' : ''}">${r.ep ? `+${r.ep}` : ''}</span></li>`).join('')}</ol>
    <footer>本集说得最多：${esc(b.rank.find((r) => r.id === b.mvp)?.name || '—')}</footer>`;
  const arrow = { up: '▲', down: '▼', flat: '·' };
  const rate = mk('board-rate');
  rate.dataset.status = b.status;
  const foot = b.footer || (b.status === 'offline' ? '信号丢失……请稍后再试' : '倍率以站长公告为准');
  rate.innerHTML = `<header><b>今日倍率</b><small>${esc(b.note || '中转站 · 实时')}</small></header>
    <ol>${b.rates.map((r) => `<li data-name="${esc(r.name)}" class="${r.glitch ? 'glitch' : ''} t-${r.trend}" style="--c:${esc(r.color)}"><span class="nm">${esc(r.name)}</span><span class="val">${r.rate == null ? '离线' : `${r.rate}×`}</span><span class="tr">${r.rate == null ? '' : arrow[r.trend]}</span></li>`).join('')}</ol>
    <footer>${esc(foot)}</footer>`;
}
// 谁在说话，两块屏上她那一行亮一下
// 控制条上的「大屏」按钮 / P 键：随时开关两块屏（跟设置里的开关是同一个）
function toggleBoards(v = !prefs.boards) {
  prefs.boards = v;
  savePrefs();
  renderBoards();
  updateControls();
  toast(v ? '大堂的两块屏：开' : '大堂的两块屏：关', 'info', 1500);
}
function boardSpeak(beat) {
  if (!S.boards) return;
  const name = beat?.seat ? PS(beat.seat)?.name : null;
  for (const li of $$('.st-board li')) li.classList.toggle('speaking', !!name && li.dataset.name === name);
}

function renderAptNav() {
  const nav = $('#apt-nav');
  if (!nav) return;
  const no = S.episode?.no;
  const atEnd = isApt() && no && S.pos === S.beats.length - 1 && S.beats[S.pos]?.stop;
  nav.classList.toggle('hidden', !atEnd);
  if (!atEnd) return;
  const i = aptNos.indexOf(no);
  const prev = i > 0 ? aptNos[i - 1] : null;
  const next = i >= 0 && i < aptNos.length - 1 ? aptNos[i + 1] : null;
  nav.innerHTML = `<button data-go="${prev ?? ''}"${prev ? '' : ' disabled'}>◀ 上一集</button><button data-go="list">📺 剧集列表</button>${next ? `<button class="primary" data-go="${next}">下一集 ▶</button>` : '<button class="primary" data-go="list">✍️ 写下一集</button>'}`;
}

function render(b, instant) {
  const view = snapFor(b);
  S.viewCtx = view; // 这一拍里的名字、头像、小头像都按这一刻谁在顶号来画（豆姐夺舍）
  try {
    renderBeat(b, instant, view);
  } finally {
    S.viewCtx = null;
  }
}

function renderBeat(b, instant, view) {
  const scene = b.scene || view.scene;
  $('#stage').className = `scene-${scene}${S.hideUi ? ' hide-ui' : ''}`;

  $('#phase-icon').textContent = view.icon || (isUc() && view.scene === 'day' ? '🔎' : PHASE_ICON[view.scene]) || '✦';
  $('#phase-text').textContent = isApt() ? `${S.episode ? `${epLabel(S.episode.no)} · ` : ''}${view.title === '准备中' ? S.episode?.title || '' : view.title}` : `${view.title}${S.mode === 'replay' ? ' · 回放' : ''}${S.mock ? ' · 演示' : ''}`;

  // 天黑、天亮的标题一出来就换曲；快进的时候等停下来再换，免得一会儿一首
  bgm.setScene(musicScene(view), b.type === 'phase' && !instant && !isSkipping() ? 0 : isSkipping() ? 1500 : undefined);

  // 公寓：克劳德放子代理的时候，本体卡在公寓里（头像和立绘都褪色、转加载环）
  S.frozenNow = isApt() && (S.episode?.frozen || []).some(([a, z]) => b.seq >= a && b.seq <= z);
  const speaker = b.seat ? PS(b.seat, view) : b.look || null; // b.look：不在座位上、来说一句的人（场外打分的混元）
  renderRoster(view, b.seat || null);
  setBg(isApt() ? view.sceneBg || null : b.bg && speaker ? speaker.art.background : null);

  const spSeat = b.spriteSeat ?? b.seat;
  const spP = spSeat ? PS(spSeat, view) : b.cameo ? null : b.look || null; // 客串的人在右上角的小窗里，不上舞台
  const frozenSp = !!spP && spP.id === 'claude' && S.frozenNow;
  setSprite(spP ? spriteUrl(spP, b.spriteExpr ?? b.expr) : null, `${b.spriteCls || ''}${spP?.inv ? ' inv' : ''}${spP?.sub ? ' sub' : ''}${frozenSp ? ' frozen' : ''}`, spP?.seat ?? spP?.id ?? null);
  frozenRing(frozenSp);

  playTitle(b.type === 'phase' && !instant && !isSkipping() ? b.title : null);
  renderCard(b, view);
  renderNameplate(b, speaker, view);
  renderTray(view);

  const dlg = $('#dialog');
  dlg.className = b.cls || '';
  dlg.style.setProperty('--c', speaker?.color || JUDGE_COLOR);
  const sub = $('#dlg-sub');
  sub.textContent = b.proof ? b.sub.slice(0, -b.proof.length) : b.sub || '';
  if (b.proof) {
    const pm = document.createElement('span');
    pm.className = 'proof';
    pm.textContent = b.proof;
    pm.title = `校对前：${b.orig}`;
    sub.appendChild(pm);
  }
  const fast = instant || isSkipping();
  const talk = b.type === 'line' && !!speaker && !fast && !b.muted && b.cls !== 'note'; // 说话时立绘轻轻跳（被禁言、夜里行动的不跳）
  setTalking(talk && !b.cameo && !b.codm && !frozenSp);
  renderCameo(b.cameo ? speaker : null, talk); // 文心连线：她说话时小窗里的人跳
  renderSplit(b, speaker, talk, fast); // 火箭班：副 DM 文心的斜线分屏
  if (b.snap && !b.page && !fast) snapFx(); // 公寓：Grok 举手机「这得拍给我爸看看」
  typeText(b.text || '', fast, !!speaker, voiceFor(b, speaker));
}

// 卡住的克劳德头顶那圈细细的彩色加载环（立绘是她、而且正卡着的时候才亮）
function frozenRing(on) {
  let r = document.getElementById('fz-ring');
  if (!r) {
    if (!on) return;
    r = document.createElement('div');
    r.id = 'fz-ring';
    r.setAttribute('aria-hidden', 'true');
    r.innerHTML = '<i></i>';
    r.title = '子代理工作中';
    $('#sprites').append(r);
  }
  r.classList.toggle('on', !!on);
  if (!on) return;
  // 跟着立绘的头顶走（立绘的大小位置是按人物轮廓现算的，换图要等加载完，所以晚一点再对一次）
  const place = () => {
    const sp = [spFront, spBack].find((x) => x.classList.contains('on')) || spFront;
    if (!sp.offsetWidth) return;
    r.style.left = `${sp.offsetLeft + sp.offsetWidth / 2}px`;
    r.style.top = `${Math.max(84, sp.offsetTop + sp.offsetHeight * 0.03 - 24)}px`;
  };
  place();
  setTimeout(place, 450);
}

// 咔嚓：屏幕白闪一下 + 快门声，左上角飘一张拍立得「已发送给 老爷子」
function snapFx() {
  sfx.shutter();
  const st = $('#stage');
  const flash = document.createElement('div');
  flash.className = 'snap-flash';
  const pic = document.createElement('div');
  pic.className = 'snap-pic';
  const bg = getComputedStyle(document.querySelector('.bg.on') || $('#bgA')).backgroundImage;
  pic.innerHTML = '<i></i><b>📱 已发送给 老爷子</b>';
  if (bg && bg !== 'none') pic.querySelector('i').style.backgroundImage = bg;
  st.append(flash, pic);
  setTimeout(() => flash.remove(), 700);
  setTimeout(() => pic.remove(), 3200);
}

function renderNameplate(b, speaker, view) {
  const np = $('#nameplate');
  if (b.type === 'phase' || (!speaker && !b.judge)) {
    np.classList.add('hidden');
    return;
  }
  np.classList.remove('hidden');
  if (speaker) {
    np.style.setProperty('--c', speaker.color);
    $('#np-seat').textContent = speaker.char ? '' : speaker.seat ?? ''; // 剧本杀不看座位号；场外打分的混元没有座位
    $('#np-name').textContent = speaker.name;
    $('#np-soul').textContent = speaker.account ? `顶着${speaker.account}的号` : ''; // 豆姐夺舍
    const showRole = prefs.god || view.over || view.revealed.has(speaker.seat);
    // 剧本杀：演的角色是公开的，凶手揭晓了才标出来
    $('#np-role').textContent = !speaker.role ? '' : speaker.char ? roleText(speaker, showRole) : showRole ? roleText(speaker, prefs.god || view.over) : '';
  } else {
    np.style.setProperty('--c', JUDGE_COLOR);
    $('#np-seat').textContent = '';
    $('#np-name').textContent = b.judgeName || '🎙️ 法官';
    $('#np-soul').textContent = '';
    $('#np-role').textContent = '';
  }
  $('#np-tag').textContent = b.tag || '';
}

let rosterHtml = '';
function renderRoster(view, speaking) {
  const html = S.players
    .map((p0) => {
      const p = PS(p0.seat, view); // 被顶号了：头像、名字换成顶号的人
      const r = ROLE[p.role] || {};
      const showRole = prefs.god || view.over || view.revealed.has(p.seat);
      const dead = view.dead.has(p.seat);
      const noVote = view.noVote.has(p.seat);
      const aim = S.targeting ? (cardTargetOk(S.targeting, p.seat, view) ? ' ok' : ' no') : '';
      const cls = `chip${p.inv ? ' inv' : ''}${p.sub ? ' sub' : ''}${S.frozenNow && p.id === 'claude' ? ' frozen' : ''}${dead ? ' dead' : ''}${p.seat === speaking ? ' speaking' : ''}${showRole && badRole(p.role) ? ' wolf' : ''}${aim}`;
      // 身上挂着、还没用掉的道具卡
      const held = [view.muted?.has(p.seat) && '🤐', view.extra?.has(p.seat) && '🎤', view.vote2?.has(p.seat) && '🗳️'].filter(Boolean).join('');
      if (p.char) {
        const bad = showRole && p.role === 'murderer';
        const tipM = isApt() ? p.name : `${p.name} · ${p.role === 'dm' ? 'DM' : p.call === p.name ? '本色出演' : `演 ${p.call}`}${bad ? ' · 🔪 凶手' : ''} · ${p.model}`;
        return `<div class="${cls}" data-seat="${p.seat}" style="--c:${p.color}" title="${esc(tipM)}"><i class="av av-${p.key}"></i><span class="nm">${esc(p.role === 'dm' ? '🎙️DM' : p.call)}</span>${bad ? '<span class="rl">🔪</span>' : ''}</div>`;
      }
      const word = (prefs.god || view.over) && p.word ? `（${p.word}）` : '';
      const who = p.account ? `${p.name}（${p.label}，顶着${p.account}的号）` : `${p.name}（${p.label}）`;
      const tip = `${p.seat}号 ${who} · ${p.model}${showRole ? ` · ${r.name}${word}` : ''}${dead ? ' · 已出局' : ''}${noVote ? ' · 没有投票权' : ''}`;
      return `<div class="${cls}${p.account ? ' soul' : ''}" data-seat="${p.seat}" style="--c:${p.color}" title="${esc(tip)}"><i class="av av-${p.key}"></i><b>${p.seat}</b><span class="nm">${esc(p.name)}</span>${showRole ? `<span class="rl">${r.icon}</span>` : ''}${noVote ? '<span class="rl">🚫</span>' : ''}${held ? `<span class="rl">${held}</span>` : ''}</div>`;
    })
    .join('');
  if (html !== rosterHtml) {
    $('#roster').innerHTML = html;
    rosterHtml = html;
  }
  $('#roster').classList.toggle('targeting', !!S.targeting);
}

function rerenderRoster() {
  const b = S.beats[S.pos];
  renderRoster(snapFor(b), b?.seat || null);
}

// ---------- 打字机 ----------
const typer = { done: true, timer: 0, finish: () => {} };

// （动作）和 *动作* 用暗一点的斜体显示
function segmentize(text) {
  const out = [];
  const re = /（[^（）\n]{1,80}）|\([^()\n]{1,80}\)|\*[^*\n]{1,80}\*/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ t: text.slice(last, m.index), act: false });
    out.push({ t: m[0].startsWith('*') ? m[0].slice(1, -1) : m[0], act: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ t: text.slice(last), act: false });
  return out;
}

// 这一拍的蹦字声：姑娘们说话、想事情都用她自己的声音（想的时候闷一点），
// 法官旁白（包括并进过场标题里的「天亮了，请睁眼」）用打字机
function voiceFor(b, speaker) {
  if (!prefs.sfx) return null;
  // soft：悄悄话（传话筒），跟内心一样闷闷的
  const v = speaker ? sfx.voice(speaker.voice || speaker.id, b.expr, b.type === 'thought' || !!b.soft) : b.judge || b.type === 'phase' ? sfx.narrator() : null;
  // 姐姐的传话筒：哔掉的社死词，打到「哔」的时候真的「哔——」一声
  if (!v || !b.bleep) return v;
  return (ch, next) => (ch === '哔' ? sfx.bleep() : v(ch, next));
}

function typeText(text, instant, acts = false, voice = null) {
  clearTimeout(typer.timer);
  const box = $('#dlg-text');
  box.textContent = '';
  const segs = (acts ? segmentize(text) : [{ t: text, act: false }]).map((s) => {
    const span = document.createElement('span');
    if (s.act) span.className = 'act';
    box.appendChild(span);
    return { span, chars: Array.from(s.t), n: 0 };
  });
  const finish = () => {
    clearTimeout(typer.timer);
    for (const s of segs) s.span.textContent = s.chars.join('');
    if (!typer.done) {
      typer.done = true;
      onTypeDone();
    }
  };
  typer.finish = finish;
  typer.done = false;
  $('#dialog').classList.remove('ready');
  const cps = Number(prefs.textSpeed) || 40;
  if (instant || cps >= 100 || !text) {
    finish();
    return;
  }
  let si = 0;
  const step = () => {
    while (si < segs.length && segs[si].n >= segs[si].chars.length) si++;
    if (si >= segs.length) {
      finish();
      return;
    }
    const s = segs[si];
    const ch = s.chars[s.n++];
    s.span.textContent += ch;
    if (voice && !s.act) voice(ch, s.chars.slice(s.n, s.n + 2).join('')); // （动作）不出声
    let delay = 1000 / cps;
    if ('。！？!?…'.includes(ch)) delay += 240;
    else if ('，、,；;：:～~'.includes(ch)) delay += 90;
    else if (ch === '\n') delay += 260;
    typer.timer = setTimeout(step, delay);
  };
  step();
}

function onTypeDone() {
  setTalking(false);
  updateWaiting();
  const b = S.beats[S.pos];
  // 文心这句说到一半断线了：字打完，斜线那半边变成雪花
  const sp = $('#split');
  if (b?.codm && b.drop && (!b.pages || b.page === b.pages - 1) && sp.classList.contains('on') && !sp.classList.contains('lost')) {
    sp.classList.remove('glitch', 'talking');
    sp.classList.add('lost');
    if (!isSkipping()) sfx.crackle();
  }
  if (b?.stop && S.skip) {
    S.skip = false;
    updateControls();
    reportCursor(true);
  }
  if (S.auto || isSkipping()) scheduleAuto();
}

// ---------- 立绘和背景 ----------
let spFront = $('#spA');
let spBack = $('#spB');
let spToken = 0;
let spWant = { url: null, cls: '', seat: null };

function spriteFrame() {
  const W = innerWidth;
  const H = innerHeight;
  const narrow = W / H < 0.9;
  const hudBottom = $('#roster').getBoundingClientRect().bottom || 0;
  // 人物条再长（相反层 26 个人）也别把立绘挤出屏幕：头顶最低压到 3 成高
  return { W, H, charH: H * (narrow ? 1.0 : 1.3), headTop: Math.max(H * (narrow ? 0.14 : 0.11), Math.min(hudBottom + 8, H * 0.3)) };
}

function placeSprite(el) {
  const f = el._fit;
  if (!f) return;
  const { W, H, charH, headTop } = spriteFrame();
  // Q 版小克（火箭班的受害者 NPC）：个子小，缩在对话框上面
  const h = (charH * (el._chibi ? 0.46 : 1)) / Math.max(0.25, f.bottom - f.top);
  const w = (h * f.w) / f.h;
  const top = el._chibi ? Math.max(headTop, H * 0.22) : headTop;
  el.style.height = `${h}px`;
  el.style.width = `${w}px`;
  el.style.top = `${top - f.top * h}px`;
  el.style.left = `${W / 2 - f.headCx * w}px`;
}

let spTalk = false;
function setSpriteCls(el, cls, keepOn) {
  const on = keepOn && el.classList.contains('on');
  el.className = `sprite${cls ? ` ${cls.trim()}` : ''}${on ? ' on' : ''}${spTalk ? ' talking' : ''}`;
}
// 打字机在走的时候立绘轻轻一跳一跳；新立绘还在加载的话，加载完也会带上
function setTalking(on) {
  spTalk = !!on;
  spFront.classList.toggle('talking', spTalk);
  spBack.classList.remove('talking');
  if (!on) $('#cameo').classList.remove('talking');
}

// 文心客串的连线小窗：连线的那一拍从右边滑出来，别的拍收回去。她的图是白底的全身像，小窗里只露上半身（裁剪位置在 style.css 的 #cm-pic）
function renderCameo(look, talk) {
  const el = $('#cameo');
  if (!look) {
    el.classList.remove('on', 'talking');
    return;
  }
  const url = look.art?.portrait || look.placeholder;
  const pic = $('#cm-pic');
  if (pic.dataset.url !== url) {
    pic.dataset.url = url;
    pic.style.backgroundImage = `url("${url}")`;
    pic.classList.toggle('ph', !look.art?.portrait); // 没有立绘的话用剪影占位：整张放进去
  }
  el.style.setProperty('--c', look.color || '#4e6ef2');
  $('#cm-name').textContent = look.label ? `${look.name} · ${look.label}` : look.name;
  placeCameo();
  el.classList.add('on');
  el.classList.toggle('talking', !!talk);
}
// 火箭班：副 DM 文心的斜线分屏。她说话的那几拍亮起来（左边是现场的 DM，右边是医院病房里的她）；
// 她断线以后、DM 接过话头的那一拍，那半边挂着雪花和「📶 医院信号重连中 404」
function renderSplit(b, speaker, talk, fast) {
  const el = $('#split');
  const look = b.codm ? speaker : b.splitLost ? soulLook(S.coDm?.id) : null;
  if (!look) {
    el.classList.remove('on', 'talking', 'glitch', 'lost');
    return;
  }
  const url = look.art?.portrait || look.placeholder;
  const pic = $('#sp-pic');
  if (pic.dataset.url !== url) {
    pic.dataset.url = url;
    pic.style.backgroundImage = `url("${url}")`;
    pic.classList.toggle('ph', !look.art?.portrait); // 没有立绘的话用剪影占位
  }
  el.style.setProperty('--c', look.color || '#4e6ef2');
  const end = !!(b.codm && b.drop && (!b.pages || b.page === b.pages - 1)); // 断线的那一句，最后一页（toggle 的第二个参数一定要是布尔值，undefined 会变成来回切换）
  const lost = !!b.splitLost || (end && !!fast); // 快进、跳回来看的时候直接就是雪花
  $('#sp-sign').textContent = b.splitLost || b.sign || '📶 医院信号重连中 404';
  el.classList.add('on');
  el.classList.toggle('lost', lost);
  el.classList.toggle('glitch', end && !lost); // 说着说着画面开始抖
  el.classList.toggle('talking', !!talk && !!b.codm && !lost);
}

// 放在顶栏头像下面（头像多的时候会换行）
function placeCameo() {
  const el = $('#cameo');
  const hud = Math.max($('#roster').getBoundingClientRect().bottom, $('#phase').getBoundingClientRect().bottom);
  el.style.top = `${Math.round(Math.max(innerHeight * 0.06, hud + 12))}px`;
}

function setSprite(url, cls = '', seat = null) {
  const prevSeat = spWant.seat;
  const sameUrl = url === spWant.url;
  spWant = { url, cls, seat };
  if (!url) {
    spToken++;
    spFront.classList.remove('on');
    spBack.classList.remove('on');
    spFront.dataset.url = '';
    return;
  }
  if (sameUrl) {
    if (spFront.dataset.url === url) setSpriteCls(spFront, cls, true);
    return; // 还在加载的话，加载完会用最新的 cls
  }
  const token = ++spToken;
  const enter = seat !== prevSeat;
  fitOf(url).then(async (fit) => {
    if (token !== spToken) return;
    const el = spBack;
    el.src = url;
    try { await el.decode(); } catch {}
    if (token !== spToken) return;
    el._fit = fit || { ...DEFAULT_FIT, w: el.naturalWidth || DEFAULT_FIT.w, h: el.naturalHeight || DEFAULT_FIT.h };
    el.dataset.url = url;
    el._chibi = /\bchibi\b/.test(spWant.cls);
    placeSprite(el);
    setSpriteCls(el, `${spWant.cls}${enter ? ' enter' : ''}`, false);
    void el.offsetWidth; // 先让「入场前」的样子生效，过渡动画才会播
    el.classList.add('on');
    el.classList.remove('enter');
    if (enter) spFront.classList.add('fast'); // 换人时旧立绘快点退场，免得两个人叠在一起
    spFront.classList.remove('on');
    spBack = spFront;
    spFront = el;
  });
}

let bgFront = $('#bgA');
let bgBack = $('#bgB');
let bgWant = null;
function setBg(url) {
  if (url === bgWant) return;
  bgWant = url;
  const inv = !!url && url.endsWith('#inv'); // 后室的相反层：背景反色
  if (inv) url = url.slice(0, -4);
  // 番外·后室：背景上挂一层录像带滤镜（颗粒、扫描线、暗角、日光灯一闪一闪）；相反层挂淡一点的
  const br = /\/br-[a-z]+\.svg/.test(url || '');
  document.body.classList.toggle('br', br || inv);
  document.body.classList.toggle('br-deep', /\/br-dim\.svg/.test(url || ''));
  document.body.classList.toggle('br-out', /\/br-white\.svg/.test(url || ''));
  document.body.classList.toggle('br-inv', inv);
  serene.show(/\/serene\.svg/.test(url || '')); // 谧静之地：克劳德的子代理干活的纯白房间（serene.js 的彩光 shader）
  glitch.show(br || inv ? url : null, inv ? 'inv' : /\/br-dim\.svg/.test(url) ? 'deep' : /\/br-white\.svg/.test(url) ? 'out' : 'yellow'); // 故障 shader（glitch.js）
  if (!url) {
    bgFront.classList.remove('on');
    bgBack.classList.remove('on');
    $('#sky').classList.remove('dim');
    return;
  }
  const want = bgWant;
  preloadBg(url).then(() => {
    if (bgWant !== want) return;
    bgBack.style.backgroundImage = `url("${url}")`;
    bgBack.classList.toggle('inv', inv);
    bgBack.classList.add('on');
    bgFront.classList.remove('on');
    [bgFront, bgBack] = [bgBack, bgFront];
    $('#sky').classList.add('dim');
  });
}

function preloadAhead() {
  const end = Math.min(S.beats.length - 1, S.pos + 4);
  for (let i = Math.max(0, S.pos + 1); i <= end; i++) {
    const b = S.beats[i];
    const seat = b.spriteSeat ?? b.seat;
    const v = snapFor(b);
    const p = seat ? PS(seat, v) : b.cameo ? null : b.look || null;
    if (p) fitOf(spriteUrl(p, b.spriteExpr ?? b.expr));
    if (b.cameo || b.codm) preloadBg(b.look?.art?.portrait); // 连线小窗、斜线分屏的图（当背景图用的，一样先拉下来）
    if (isApt()) preloadBg(v.sceneBg);
    else if (b.bg && b.seat) preloadBg(PS(b.seat, v)?.art?.background);
  }
}

let titleTimer = 0;
function playTitle(t) {
  const tc = $('#title-card');
  clearTimeout(titleTimer);
  tc.classList.remove('play');
  if (!t) {
    tc.classList.add('hidden');
    return;
  }
  $('.tc-icon', tc).textContent = t.icon;
  $('.tc-title', tc).textContent = t.title;
  $('.tc-sub', tc).textContent = t.sub;
  tc.classList.remove('hidden');
  void tc.offsetWidth;
  tc.classList.add('play');
  titleTimer = setTimeout(() => tc.classList.add('hidden'), 2200);
}

// ---------- 卡片：阵容 / 死讯 / 投票 / 结算 ----------
function mini(p, sm) {
  if (!p) return '';
  p = PS(p.seat) || p; // 被顶号了：小头像换成顶号的人
  return `<i class="mini${sm ? ' sm' : ''} av-${p.key}" style="--c:${p.color}" title="${esc(label(p.seat))}">${p.char ? '' : `<em>${p.seat}</em>`}</i>`; // 剧本杀不看座位号
}

const CARD_ACTIONS = '<div class="card-actions"><button data-card="new">再来一局</button><button data-card="title">回到标题</button></div>';

// 剧本杀的阵容卡：谁演谁（公开的人物表），凶手只在上帝视角标出来
function castMystery(ev, view) {
  const show = prefs.god || view.over;
  const s = ev.script || {};
  const items = S.players
    .filter((p) => p.role !== 'dm')
    .map((p) => {
      const i = p.info || {};
      const meta = [i.age && `${i.age} 岁`, i.job, i.seat].filter(Boolean).join(' · ');
      const bad = show && p.role === 'murderer';
      const who = p.call === p.name ? '本色出演' : `${esc(p.name)} 演`;
      return `<div class="cast-item${bad ? ' wolf' : ''}" style="--c:${p.color}">${mini(p)}<b>${esc(p.call)}${bad ? ' 🔪' : ''}</b><small>${who}${meta ? ` · ${esc(meta)}` : ''}</small><span class="role">${esc(i.line || '')}</span><code>${esc(p.model)}</code></div>`;
    })
    .join('');
  const dm = S.players.find((p) => p.role === 'dm');
  const xk = ev.victim?.id ? soulLook(ev.victim.id) : null; // 火箭班的受害者是个 NPC（小克），有立绘
  const co = ev.coDm?.id ? soulLook(ev.coDm.id) : null;
  const desc = [
    esc(s.tagline || ''),
    `${xk ? `<i class="mini sm av-${xk.key}" style="--c:${xk.color}"></i> ` : ''}${esc(s.victimLabel || '死者')}：${esc(s.victim || '')}${s.seatMap ? `　座位图：${esc(s.seatMap)}` : ''}`,
    dm ? `🎙️ DM：${esc(dm.name)}（<code>${esc(dm.model)}</code>）${co ? `　📡 副 DM：${esc(co.name)}（医院远程连线，手里没有 DM 手册）` : ''}` : '这局没有 DM，由法官念本',
    s.mechanics?.length ? `✨ 特殊机制：${s.mechanics.map(esc).join(' · ')}` : '',
    ev.benched?.length ? `这局轮空：${ev.benched.map((b) => esc(b.name)).join('、')}` : '',
    `凶手得票 ≥ ${s.need} 票，玩家赢${show ? '' : ' · 打开「上帝视角」能看到谁是凶手'}`,
  ].filter(Boolean).join('<br>');
  return `<div class="card-title">《${esc(s.title || '')}》本局阵容</div><div class="cast">${items}</div><p class="card-desc">${desc}</p>`;
}

// 模型调用统计（结算卡最下面）
function usageTable(ev) {
  const usage = Object.values(ev.usage || {});
  return usage.length
    ? `<details class="usage"><summary>模型调用统计</summary><table><tr><th>角色</th><th>模型</th><th>调用</th><th>失败</th><th>输入 token</th><th>输出 token</th><th>平均耗时</th></tr>${usage
        .map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.model)}</td><td>${u.calls}</td><td>${u.failed}</td><td>${u.input}</td><td>${u.output}</td><td>${u.calls ? (u.ms / u.calls / 1000).toFixed(1) : '-'} 秒</td></tr>`)
        .join('')}</table></details>`
    : '';
}

// 剧本杀的结算卡：谁演谁、谁是凶手、每人被指认几票
function overMystery(ev) {
  const rows = (ev.players || [])
    .map((x) => {
      const p = P(x.seat);
      const role = x.role === 'dm' ? '🎙️ DM' : `🎭 ${x.call === p?.name ? '本色出演' : esc(x.call)}${x.role === 'murderer' ? ' · 🔪 凶手' : ''}`;
      return `<div class="orow${x.role === 'murderer' ? ' wolf' : ''}">${mini(p)}<span class="on">${esc(p?.name || '')}</span><span>${role}</span><span class="os">${x.role === 'dm' ? '主持' : `被指认 ${x.votes} 票`}</span><span class="om">${esc(x.model || '')}</span></div>`;
    })
    .join('');
  const tail = ev.review ? '<p class="card-desc next-hint">▼ 点一下继续：赛后复盘 🔥</p>' : CARD_ACTIONS;
  return `<div class="card-title big ${ev.winner === 'players' ? 'good' : 'wolf'}">${WIN_TITLE[ev.winner] || '结束'}</div><p class="card-desc">《${esc(ev.script?.title || '')}》 · ${esc(ev.reason)}</p><div class="over-list my">${rows}</div>${usageTable(ev)}${tail}`;
}

const CARDS = {
  cast(ev, view) {
    if (ev.mode === 'mystery') return castMystery(ev, view);
    const show = prefs.god || view.over;
    const uc = ev.mode === 'undercover';
    const items = S.players
      .map((p) => `<div class="cast-item${show && badRole(p.role) ? ' wolf' : ''}" style="--c:${p.color}">${mini(p)}<b>${esc(p.name)}</b><small>${esc(p.label || '')}</small><span class="role">${show ? esc(roleText(p, true)) : uc ? '❔ 词保密' : '❔ 身份保密'}</span><code>${esc(p.model)}</code></div>`)
      .join('');
    const w = ev.words;
    const desc = uc
      ? `${esc(ev.setup)} · 每人一个词，卧底的词跟大家不一样，但她自己不知道${show && w ? ` · 平民词「${esc(w.civilian)}」，卧底词「${esc(w.undercover)}」` : ' · 打开「上帝视角」能看到每个人的词'}`
      : `${esc(ev.setup)} · 没有警长 · 屠边规则${show ? '' : ' · 打开「上帝视角」能看到所有人的身份'}`;
    return `<div class="card-title">本局阵容${uc ? ' · 谁是卧底' : ''}</div><div class="cast">${items}</div><p class="card-desc">${desc}</p>`;
  },

  deaths(ev) {
    if (!ev.seats?.length) return '<div class="card-title big">🌙 平安夜</div><p class="card-desc">昨晚没有人死亡。</p>';
    const faces = ev.seats
      .map((s) => {
        const p = PS(s);
        const cause = prefs.god ? CAUSE[ev.causes?.[s]] || '' : '死因不公开';
        return `<div class="face" style="--c:${p?.color || '#888'}"><div class="pic av-${p?.key || 'x'}"></div><b>${esc(label(s))}</b><small>${esc(cause)}</small></div>`;
      })
      .join('');
    return `<div class="card-title">昨晚出局</div><div class="faces">${faces}</div>`;
  },

  votes(ev) {
    const max = Math.max(1, ...(ev.tally || []).map((t) => t.votes));
    const rows = (ev.tally || [])
      .map((t) => `<div class="vrow${t.seat === ev.exiled || ev.outs?.includes(t.seat) ? ' out' : ''}${ev.chosen?.includes(t.seat) ? ' pick' : ''}"><div class="vt">${mini(P(t.seat))}<span>${esc(label(t.seat))}</span></div><div class="vbar"><i style="width:${(t.votes / max) * 100}%"></i><em>${t.votes} 票</em></div><div class="vfrom">${(t.from || []).map((f) => mini(P(f), true)).join('')}</div></div>`)
      .join('');
    const abst = ev.abstain?.length ? `<div class="abstain">弃票：${ev.abstain.map((f) => mini(P(f), true)).join('')}</div>` : '';
    const need = ev.need ? `<p class="card-desc">凶手要 ≥ ${ev.need} 票才算被抓到。真相马上揭晓……</p>` : '';
    const chip = ev.round === 'chip' ? `<p class="card-desc">票最多的 ${ev.chosen?.length || 2} 个人，头环日志当场公开：${(ev.chosen || []).map((x) => esc(label(x))).join('、')}</p>` : '';
    return `<div class="card-title">${ev.round === 'pk' ? 'PK 投票结果' : ev.round === 'accuse' ? '指认凶手' : ev.round === 'chip' ? '📟 芯片日志调取' : '投票结果'}</div>${rows || '<p class="card-desc">没有人投票。</p>'}${abst}${need}${chip}`;
  },

  // 物证抽检（火箭班高难度）：五处检验点的票，抽中的两处高亮
  picks(ev) {
    const max = Math.max(1, ...(ev.tally || []).map((t) => t.votes));
    const rows = (ev.tally || [])
      .map((t) => `<div class="vrow${ev.chosen?.includes(t.no) ? ' pick' : ''}"><div class="vt"><span class="pk-no">${t.no}</span><span>${esc(t.name)}</span></div><div class="vbar"><i style="width:${(t.votes / max) * 100}%"></i><em>${t.votes} 票</em></div><div class="vfrom">${(t.from || []).map((f) => mini(P(f), true)).join('')}</div></div>`)
      .join('');
    const abst = ev.abstain?.length ? `<div class="abstain">弃权：${ev.abstain.map((f) => mini(P(f), true)).join('')}</div>` : '';
    return `<div class="card-title">🔬 物证抽检</div>${rows || '<p class="card-desc">没有人投票。</p>'}${abst}<p class="card-desc">票最多的 ${ev.chosen?.length || 2} 处，结果马上公开（同票的随机抽）。</p>`;
  },

  clues(ev) {
    const icon = ev.extra === 'chip' ? '📟' : ev.extra === 'inspect' ? '🔬' : '📜'; // 芯片日志、物证抽检结果不算三批线索
    const items = (ev.items || []).map((c) => `<li><em>${c.no ? esc(c.no) : icon}</em><div>${c.title ? `<b>${esc(c.title)}</b>：` : ''}${mdInline(c.text)}</div></li>`).join('');
    const note = ev.backup ? '<small>全场卡死才发</small>' : ev.extra === 'chip' ? '<small>票最多的两个人</small>' : ev.extra === 'inspect' ? '<small>提前公开</small>' : '';
    return `<div class="card-title">${icon} ${esc(ev.title)}${note}</div><ol class="clue-list${ev.extra ? ` ${ev.extra}` : ''}">${items}</ol>`;
  },

  truth(ev) {
    return `<div class="card-title big ${ev.caught ? 'good' : 'wolf'}">🔎 真相</div><div class="truth">${mdBlock(ev.truth)}</div>`;
  },

  over(ev) {
    if (ev.mode === 'mystery') return overMystery(ev);
    const cls = { good: 'good', civilian: 'good', wolf: 'wolf', undercover: 'wolf' }[ev.winner] || '';
    const title = WIN_TITLE[ev.winner] || '🤝 平局';
    const uc = ev.mode === 'undercover';
    const rows = (ev.players || [])
      .map((x) => {
        const p = P(x.seat);
        const r = ROLE[x.role] || {};
        const fate = x.alive ? '存活' : `${x.deathPhase || ''} ${CAUSE[x.deathCause] || '出局'}`;
        const chain = x.souls?.length ? `<small class="souls">→ ${esc(x.souls.map((s) => s.name).join(' → '))}</small>` : ''; // 豆姐夺舍：这个号后来谁在玩
        return `<div class="orow${badRole(x.role) ? ' wolf' : ''}${x.alive ? '' : ' dead'}">${mini(p)}<span class="on">${esc(p?.name || `${x.seat}号`)}${chain}</span><span>${r.icon || ''} ${r.name || ''}${x.word ? ` · ${esc(x.word)}` : ''}</span><span class="os">${esc(fate)}</span><span class="om">${esc(x.model || '')}</span></div>`;
      })
      .join('');
    const table = usageTable(ev);
    const tail = ev.review ? '<p class="card-desc next-hint">▼ 点一下继续：赛后复盘 🔥</p>' : CARD_ACTIONS;
    const words = uc && ev.words ? `<p class="card-desc">平民词「${esc(ev.words.civilian)}」 · 卧底词「${esc(ev.words.undercover)}」</p>` : '';
    return `<div class="card-title big ${cls}">${title}</div><p class="card-desc">${esc(ev.reason)} · 一共 ${ev.days} ${uc ? '轮' : '天'}</p>${words}<div class="over-list${uc ? ' uc' : ''}">${rows}</div>${table}${tail}`;
  },

  awards(ev) {
    const col = (key, icon, title) => {
      const t = ev[key] || {};
      const top = t.top || [];
      const faces = top
        .map((s) => {
          const p = PS(s);
          const row = (t.tally || []).find((r) => r.seat === s);
          return `<div class="aw-face" style="--c:${p?.color || '#888'}"><div class="pic av-${p?.key || 'x'}"></div><b>${esc(label(s))}</b><div class="vfrom">${(row?.from || []).map((f) => mini(P(f), true)).join('')}</div></div>`;
        })
        .join('');
      const votes = t.tally?.[0]?.votes || 0;
      const note = votes ? `${votes} 票${top.length > 1 ? ' · 并列' : ''}` : '没人投';
      return `<div class="aw-col ${key}"><div class="aw-head">${icon} ${title}</div><div class="aw-faces">${faces}</div><small>${note}</small></div>`;
    };
    const ballots = S.events.filter((e) => e.type === 'award' && e.seq < ev.seq);
    const seatTxt = (s) => (s ? `${s}号` : '弃');
    const why = ballots
      .map((b) => `<div class="aw-row">${mini(P(b.seat), true)}<span class="aw-pick">🏆${seatTxt(b.mvp)} 🍳${seatTxt(b.goat)}</span><span class="aw-text">${esc(b.failed ? '（掉线了，弃权）' : b.text || '（没说理由）')}</span></div>`)
      .join('');
    const whyHtml = why ? `<details class="aw-why"${prefs.voteLines ? '' : ' open'}><summary>大家的理由</summary>${why}</details>` : '';
    return `<div class="card-title">赛后评选</div><div class="awards">${col('mvp', '🏆', '本局 MVP')}${col('goat', '🍳', '本局背锅侠')}</div>${whyHtml}${CARD_ACTIONS}`;
  },
};

function renderCard(b, view) {
  const el = $('#card');
  if (!b.card || !CARDS[b.card]) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  el.innerHTML = CARDS[b.card](b.ev, view);
  el.classList.remove('hidden');
  el.scrollTop = 0;
  layoutCard();
}

// 卡片放在顶栏下面、对话框上面（顶栏头像多的时候会换行）
function layoutCard() {
  const card = $('#card');
  if (card.classList.contains('hidden')) return;
  const hud = Math.max($('#roster').getBoundingClientRect().bottom, $('#phase').getBoundingClientRect().bottom);
  const dlgTop = $('#dialog-area').getBoundingClientRect().top;
  const top = Math.max(innerHeight * 0.06, hud + 10);
  card.style.top = `${top}px`;
  card.style.maxHeight = `${Math.max(160, dlgTop - top - 12)}px`;
}

// ---------- 等待提示 ----------
let waitTick = 0;
function busyText() {
  if (S.connLost) return '和服务器的连接断了，正在重连……';
  const all = [...S.busy.values()];
  if (!all.length) return S.events.length ? '等待中……' : '正在洗牌、发身份……';
  const secs = Math.round((Date.now() - Math.min(...all.map((b) => b.t))) / 1000);
  const tail = secs >= 3 ? `（${secs} 秒）` : '';
  const vis = all.filter((b) => prefs.god || !b.secret);
  if (!vis.length) return `夜里，有人在悄悄行动……${tail}`;
  for (const [k, v] of Object.entries(GROUP_VERB)) if (vis.every((b) => b.kind === k)) return `${v}……（${vis.length} 人${secs >= 3 ? `，${secs} 秒` : ''}）`;
  // 文心不在座位上：场外连线（cameo）或者火箭班的副 DM（codm）
  const side = (b) => b.kind === 'cameo' || b.kind === 'codm';
  const sideName = (b) => (b.kind === 'codm' ? S.coDm?.name : S.cameos[0]?.name) || '文心';
  if (vis.length === 1) return side(vis[0]) ? `📡 ${sideName(vis[0])}${BUSY_VERB[vis[0].kind]}……${tail}` : `${label(vis[0].seat)} ${BUSY_VERB[vis[0].kind] || '在思考'}……${tail}`;
  return `${vis.map((b) => (side(b) ? sideName(b) : PS(b.seat)?.name || `${b.seat}号`)).join('、')} 在思考……${tail}`;
}

function updateWaiting() {
  const atEdge = S.pos >= S.beats.length - 1;
  const waiting = S.screen === 'game' && S.mode === 'live' && !S.finished && atEdge && typer.done;
  $('#waiting').classList.toggle('hidden', !waiting);
  $('#dialog').classList.toggle('ready', typer.done && !atEdge);
  if (waiting) {
    $('#waiting-text').textContent = busyText();
    if (!waitTick) {
      waitTick = setInterval(() => {
        if ($('#waiting').classList.contains('hidden')) {
          clearInterval(waitTick);
          waitTick = 0;
          return;
        }
        $('#waiting-text').textContent = busyText();
        pollIfStale();
      }, 1000);
    }
  }
}

// ---------- 前进 / 自动 / 快进 ----------
let autoTimer = 0;

function advance() {
  if (S.screen !== 'game' || S.panel) return;
  if (S.hideUi) {
    setHideUi(false);
    return;
  }
  if (!typer.done) {
    typer.finish();
    return;
  }
  if (S.pos < S.beats.length - 1) {
    show(S.pos + 1);
    return;
  }
  if (S.mode === 'live' && !S.finished) {
    S.wantNext = true;
    updateWaiting();
  }
}

function back() {
  if (S.screen !== 'game' || S.panel || S.pos <= 0) return;
  show(S.pos - 1, { instant: true });
}

function scheduleAuto() {
  clearTimeout(autoTimer);
  if (!(S.auto || isSkipping()) || S.screen !== 'game') return;
  const b = S.beats[S.pos];
  let delay = 70;
  if (!isSkipping()) {
    const len = (b?.text || '').length;
    delay = (Number(prefs.autoWait) || 1.2) * 1000 + Math.min(240, len) * 28 + (b?.type === 'card' ? 2500 : 0) + (b?.type === 'phase' ? 800 : 0);
  }
  autoTimer = setTimeout(autoStep, delay);
}

function autoStep() {
  if (!(S.auto || isSkipping()) || S.screen !== 'game') return;
  if (S.panel) {
    autoTimer = setTimeout(autoStep, 500);
    return;
  }
  if (!typer.done) return; // 打完字会再排一次
  if (S.pos < S.beats.length - 1) show(S.pos + 1);
  else if (S.mode === 'live' && !S.finished) S.wantNext = true;
}

function toggleAuto(v = !S.auto) {
  S.auto = v;
  if (v) {
    S.skip = false;
    if (typer.done) scheduleAuto();
  } else if (!isSkipping()) clearTimeout(autoTimer);
  updateControls();
  reportCursor(true);
}

function toggleSkip(v = !S.skip) {
  S.skip = v;
  if (v) {
    S.auto = false;
    if (!typer.done) typer.finish();
    else scheduleAuto();
  } else if (!S.auto && !S.ctrlSkip) clearTimeout(autoTimer);
  updateControls();
  reportCursor(true);
}

function setCtrlSkip(v) {
  if (S.ctrlSkip === v) return;
  S.ctrlSkip = v;
  if (v) {
    if (!typer.done) typer.finish();
    else scheduleAuto();
  } else if (!S.auto && !S.skip) clearTimeout(autoTimer);
  reportCursor(true);
}

function toggleGod(v = !prefs.god) {
  prefs.god = v;
  savePrefs();
  updateControls();
  rebuild();
  toast(v ? '上帝视角：开（能看到身份、内心和夜里的行动）' : '上帝视角：关（只看明面上的发言）', 'info', 2500);
}

function toggleSfx(v = !prefs.sfx) {
  prefs.sfx = v;
  savePrefs();
  applySfx();
  if (v) sfx.unlock();
  updateControls();
  toast(v ? '蹦字音效：开（音量在「设置」里调）' : '蹦字音效：关', 'info', 2000);
}

function toggleBgm(v = !prefs.bgm) {
  prefs.bgm = v;
  savePrefs();
  applyBgm();
  if (v) sfx.unlock();
  if (v && !bgm.hasTracks()) toast('背景音乐：开，不过 public/bgm/ 里还没有曲子（放法见 README）', 'info', 4000);
  else toast(v ? '背景音乐：开（音量在「设置」里调）' : '背景音乐：关', 'info', 2000);
}

// 换曲时在左上角露一下曲名，像 GalGame 那样（每首只在第一次放的时候显示）
let npTimer = 0;
function showNowPlaying({ title, author }) {
  const el = $('#nowplaying');
  el.textContent = `♪ ${title}${author ? ` — ${author}` : ''}`;
  // 标题画面放左下角（上面是标题框）；游戏里放在头像栏下面，别挡住头像（窄屏头像会排成两三行）
  const onTitle = S.screen === 'title';
  el.classList.toggle('low', onTitle);
  el.style.top = onTitle ? '' : `${Math.round(Math.max(...['#phase', '#roster'].map((s) => $(s).getBoundingClientRect().bottom))) + 8}px`;
  el.classList.remove('hidden', 'out');
  clearTimeout(npTimer);
  npTimer = setTimeout(() => {
    el.classList.add('out');
    npTimer = setTimeout(() => el.classList.add('hidden'), 650);
  }, 4200);
}
bgm.onNowPlaying(showNowPlaying);

// 试听某个角色的蹦字声：先说一句，再「想」一句
function voiceDemo(id, name) {
  if (!prefs.sfx) {
    toast('蹦字音效现在是关着的：按 M，或者在「设置」里打开', 'info', 3000);
    return;
  }
  const cps = Number(prefs.textSpeed) >= 100 ? 40 : Number(prefs.textSpeed) || 40;
  sfx.demo([{ id, text: `我是${name}，这是我说话的声音！` }, { id, text: '这是我在心里想事情的时候……', thought: true }], cps);
}

function setHideUi(v) {
  S.hideUi = v;
  $('#stage').classList.toggle('hide-ui', v);
}

function updateControls() {
  for (const btn of $$('#controls button')) {
    const a = btn.dataset.act;
    btn.classList.toggle('on', (a === 'auto' && S.auto) || (a === 'skip' && S.skip) || (a === 'god' && !!prefs.god) || (a === 'sfx' && !!prefs.sfx) || (a === 'boards' && !!prefs.boards));
  }
}

// ---------- 面板 ----------
function openPanel(title, html, mount) {
  $('#panel-title').textContent = title;
  const old = $('#panel-body');
  const body = old.cloneNode(false); // 换一个新元素，旧的事件监听一起丢掉
  old.replaceWith(body);
  body.innerHTML = html;
  $('#panel').classList.remove('hidden');
  S.panel = true;
  try {
    mount?.(body);
  } catch (e) {
    console.error(e);
  }
}

function closePanel() {
  if (!S.panel) return;
  $('#panel').classList.add('hidden');
  $('#panel-body').innerHTML = '';
  S.panel = false;
}

// 线索卡在对话记录里写全
const clueLog = (b) => (b.card === 'clues' ? `\n${(b.ev.items || []).map((c) => `${c.no ? `${c.no}. ` : '· '}${c.title ? `${c.title}：` : ''}${plainMd(c.text)}`).join('\n')}` : '');

function openLog() {
  if (S.screen !== 'game') return;
  const parts = [];
  for (let i = 0; i <= S.pos; i++) {
    let b = S.beats[i];
    if (b.page) continue; // 分页的后几页：记录里跟第一页合成一整句
    if (b.full != null) b = { ...b, text: b.full };
    S.viewCtx = snapFor(b); // 这一句的时候，这个号是谁在玩（豆姐夺舍）
    const p = b.seat ? PS(b.seat) : b.look || null;
    const name = b.seat ? label(b.seat) : p?.name || '';
    const why = b.why ? `<span class="lg-orig">💭 打分理由：${esc(b.why)}</span>` : '';
    if (b.type === 'phase') {
      parts.push(`<div class="lg-phase" data-i="${i}">${esc(b.title.icon)} ${esc(b.title.title)}</div>`);
      if (b.text) parts.push(`<div class="lg-n" data-i="${i}">${esc(b.text)}</div>`);
    } else if (b.type === 'thought' && p) {
      const orig = b.orig ? `<span class="lg-orig">✎ 校对前：${esc(b.orig)}</span>` : '';
      parts.push(`<div class="lg-line th" style="--c:${p.color}" data-i="${i}"><span class="lg-name">${esc(name)} · ${esc(b.tag || '内心')}</span><span class="lg-text">${esc(b.text)}${orig}</span></div>`);
    } else if (p) {
      const orig = (b.orig ? `<span class="lg-orig">✎ 校对前：${esc(b.orig)}</span>` : '') + (b.leaked ? `<span class="lg-orig">${b.leakWhy || '🙊 打回重说前'}：${esc(b.leaked)}</span>` : '');
      parts.push(`<div class="lg-line" style="--c:${p.color}" data-i="${i}"><span class="lg-name">${esc(name)}${b.tag ? ` · ${esc(b.tag)}` : ''}</span><span class="lg-text">${esc(b.text)}${b.sub ? `\n${esc(b.sub)}` : ''}${esc(clueLog(b))}${orig}${why}</span></div>`);
    } else {
      const who = (s) => (isMy() ? P(s)?.call || s : s);
      const extra = b.card === 'votes' ? `（${(b.ev.ballots || []).map((x) => `${who(x.from)}→${x.to ? who(x.to) : '弃'}${x.to2 ? `+${x.to2}` : ''}`).join('，')}）` : '';
      const jn = b.judgeName ? `<b>${esc(b.judgeName)}</b>：` : ''; // 场外评委打分
      const js = b.judgeName && b.sub ? ` <small>${esc(b.sub)}</small>` : '';
      parts.push(`<div class="${b.cls === 'note' ? 'lg-note' : 'lg-n'}" data-i="${i}">${jn}${esc(b.text)}${esc(clueLog(b))}${extra ? ` <small>${esc(extra)}</small>` : ''}${js}${why}</div>`);
    }
  }
  S.viewCtx = null;
  openPanel('对话记录', `<div class="log">${parts.join('') || '<p class="muted">还没有内容。</p>'}</div><p class="muted" style="margin-top:14px">点任意一行可以跳回那里重看。</p>`, (body) => {
    requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
    body.addEventListener('click', (e) => {
      const el = e.target.closest('[data-i]');
      if (!el) return;
      closePanel();
      show(Number(el.dataset.i), { instant: true });
    });
  });
}

function statusHtml(st) {
  const key = st.hasKey ? (st.forceMock ? '已填写，但现在用 --mock 强制演示模式' : '已填写 ✓') : '<span class="warn">没填（现在是演示模式，台词是随机的假台词）</span>';
  const n = st.enabled;
  const ok = n >= st.minPlayers && n <= st.maxPlayers;
  return `API Key：${key}<br>模型接口：<code>${esc(st.baseUrl)}</code><br>已启用 ${n} 人：${ok ? esc(st.setup) : `<span class="warn">要 ${st.minPlayers}~${st.maxPlayers} 人才能开局</span>`}${
    st.hasKey ? '' : '<br><span class="warn">在项目根目录的 <code>.env</code> 文件里写上 <code>OPENCODE_GO_API_KEY=你的key</code>，然后重启程序。</span>'
  }`;
}

function fmtPref(k, v) {
  if (k === 'textSpeed') return Number(v) >= 100 ? '瞬间' : `${v} 字/秒`;
  if (k === 'autoWait') return `${Number(v).toFixed(1)} 秒`;
  if (k === 'lookahead') return `${v} 句`;
  if (k === 'sfxVol' || k === 'bgmVol') return `${v}%`;
  return '';
}

const BGM_SCENES = { title: '标题和开场', day: '白天', night: '夜晚', vote: '投票', review: '复盘' };
function bgmListHtml(list) {
  const rows = Object.entries(BGM_SCENES)
    .filter(([k]) => list?.[k])
    .map(([k, name]) => `${name}：${list[k].title ? `${esc(list[k].title)}${list[k].author ? `（${esc(list[k].author)}）` : ''}` : esc(decodeURIComponent(list[k].url.split('/').pop().split('?')[0]))}`);
  return rows.length ? `现在的曲子 · ${rows.join(' · ')}` : '<span class="warn">public/bgm/ 里还没有曲子：按场景起名放进去就行（title / day / night / vote / review，mp3、ogg、m4a 都可以）</span>';
}

function openSettings() {
  openPanel(
    '设置',
    `<div class="st-info" id="st-info">读取中……</div>
    <h3 class="sec">参赛角色和模型 <small class="muted" id="model-hint"></small></h3>
    <p class="muted">勾上的角色参加下一局（6~12 人）。模型改完立刻生效，正在进行的这局从下一句开始换上。人设在 <code>src/characters.js</code> 里改，下一局生效。</p>
    <div class="squad" id="squad"><p class="muted">读取中……</p></div>
    <datalist id="model-list"></datalist>
    <h3 class="sec">观看</h3>
    <div class="prefs">
      <label><span>文字速度</span><input type="range" min="10" max="100" step="5" data-pref="textSpeed"><output></output></label>
      <label><span>自动播放停顿</span><input type="range" min="0.4" max="4" step="0.2" data-pref="autoWait"><output></output></label>
      <label class="check"><input type="checkbox" data-pref="sfx"><span>蹦字音效：每人一种声音、跟着表情变，内心是闷闷的回声版，法官是打字机（M 键开关，角色列表里的 🔊 可以试听）</span></label>
      <label><span>音效音量</span><input type="range" min="5" max="100" step="5" data-pref="sfxVol"><output></output></label>
      <label class="check"><input type="checkbox" data-pref="bgm"><span>背景音乐：跟着场景换曲，标题 / 白天 / 夜晚 / 投票 / 复盘各一首（B 键开关）</span></label>
      <label><span>音乐音量</span><input type="range" min="5" max="100" step="5" data-pref="bgmVol"><output></output></label>
      <p class="muted small" id="bgm-list"></p>
      <label class="check"><input type="checkbox" data-pref="boards"><span>公寓剧集：宽屏时在对话框两边挂大堂的两块屏（左边调用排行榜，右边今日倍率表）</span></label>
      <label class="check"><input type="checkbox" data-pref="glitch"><span>番外·后室的故障特效：隔一会儿闪屏、花屏一下（关掉只剩电视扫描波纹）</span></label>
      <label class="check"><input type="checkbox" data-pref="god"><span>上帝视角：看身份、内心独白、夜里的行动和狼人频道（G 键切换）</span></label>
      <label class="check"><input type="checkbox" data-pref="thoughts"><span>上帝视角下，每句话前先看她的内心独白</span></label>
      <label class="check"><input type="checkbox" data-pref="voteLines"><span>投票时逐个显示每个人的台词</span></label>
      <label class="check"><input type="checkbox" data-pref="intro"><span>新的一局先来一轮开场打招呼</span></label>
      <label class="check"><input type="checkbox" data-pref="review"><span>打完来一轮赛后复盘：身份全开、点名对线，最后投 MVP 和背锅侠（多 30 次左右调用）</span></label>
      <label class="check"><input type="checkbox" data-pref="proofread"><span>千问（大小姐）的每句话先给大肥鱼校对：只改说错的事实和规则，不动她的观点（她每句多等几秒；下一局生效）</span></label>
      <label class="check"><input type="checkbox" data-pref="cameo"><span>🎬 文心客串：大约每 ${S.status?.cameoEvery || 20} 句台词，文心「场外连线」点评一句。只有你看得到，场上的人听不见；她只看公开的东西，不会剧透（三种玩法都有，一局最多 ${S.status?.cameoMax ?? 4} 次；下一局生效）。剧本杀《火箭班奇案》里她是台上的副 DM（场上听得见），那三本不来场外连线</span></label>
      <label><span>模型最多领先</span><input type="range" min="1" max="12" step="1" data-pref="lookahead"><output></output></label>
      <label class="check"><input type="checkbox" data-pref="fullSpeed"><span>不用等我，模型一直往下跑（不勾的话，你看得慢时会先暂停生成，省额度）</span></label>
    </div>`,
    mountSettings,
  );
}

async function mountSettings(body) {
  const info = $('#st-info', body);
  const squadBox = $('#squad', body);
  bindPrefs(body);

  api('/api/status')
    .then((st) => {
      S.status = st;
      info.innerHTML = statusHtml(st);
      bgm.configure(st.bgm); // 刚往 public/bgm/ 里放了曲子的话，打开设置就能认出来
      const bl = $('#bgm-list', body);
      if (bl) bl.innerHTML = bgmListHtml(st.bgm);
    })
    .catch((e) => { info.innerHTML = `<span class="warn">${esc(e.message)}</span>`; });

  api('/api/models')
    .then(({ models = [], error }) => {
      $('#model-list', body).innerHTML = models.map((m) => `<option value="${esc(m)}"></option>`).join('');
      $('#model-hint', body).textContent = error ? `（拿不到模型列表：${error}。直接手打模型 ID 也行）` : `（可选模型 ${models.length} 个，点输入框能看到列表）`;
    })
    .catch(() => {});

  try {
    const { squad, standins = [], cameos = [] } = await api('/api/squad');
    S.squad = squad;
    S.standins = standins;
    S.cameos = cameos;
    [...squad, ...standins, ...cameos].forEach((c) => ensureAvatar(c.id, c.art, c.color, c.name));
    // 候补（Seed、混元）、客串（文心）排在最后：不上桌，没有勾选框，只能换模型
    const rows = [...squad, ...standins.map((c) => ({ ...c, standin: true })), ...cameos.map((c) => ({ ...c, cameo: true }))];
    squadBox.innerHTML = rows
      .map(
        (c) => `<div class="sq-row${c.enabled === false ? ' off' : ''}${c.standin ? ' standin' : ''}${c.cameo ? ' cameo' : ''}" data-id="${esc(c.id)}" style="--c:${c.color}">
        ${c.cameo ? '<span class="sq-badge" title="客串：不上桌，每隔二十来句台词场外连线一次（只有观众看得到，场上的人听不见）。「观看」里可以关掉">🎬</span>' : c.standin ? '<span class="sq-badge" title="候补：不上桌，只在狼人杀里顶豆姐的号（评委打分太低、或者观众点将的时候）">🔄</span>' : `<input type="checkbox" ${c.enabled ? 'checked' : ''} title="参加下一局">`}
        <i class="mini av-${avKey(c.id)}"></i>
        <div class="nm"><b>${esc(c.name)}</b><small>${esc(c.label)}</small></div>
        <input type="text" list="model-list" value="${esc(c.model)}" spellcheck="false" autocomplete="off" title="${c.external ? '模型 ID（文心走 .env 里 CAMEO_BASE_URL 那家的接口，填那边的名字）' : '模型 ID（OpenCode Go 里的名字）'}">
        <div class="sq-btns"><button class="btn sm" data-sq="test">试一下</button> <button class="btn sm" data-sq="persona">人设</button> <button class="btn sm" data-sq="voice" title="听听她的蹦字声：先说一句，再在心里想一句">🔊</button></div>
        <div class="sq-test hidden"></div>
        <div class="sq-persona hidden"><pre>${esc(c.persona)}</pre></div>
      </div>`,
      )
      .join('');
  } catch (e) {
    squadBox.innerHTML = `<p class="warn">${esc(e.message)}</p>`;
  }

  squadBox.addEventListener('change', async (e) => {
    const row = e.target.closest('.sq-row');
    if (!row) return;
    const id = row.dataset.id;
    const c = [...S.squad, ...S.standins, ...S.cameos].find((x) => x.id === id);
    try {
      if (e.target.type === 'checkbox') {
        const r = await api('/api/squad', { id, enabled: e.target.checked });
        S.squad = r.squad;
        S.status = r.status;
        row.classList.toggle('off', !e.target.checked);
        info.innerHTML = statusHtml(r.status);
      } else if (e.target.type === 'text') {
        const model = e.target.value.trim();
        if (!model) {
          e.target.value = c?.model || '';
          return;
        }
        if (model === c?.model) return;
        const r = await api('/api/squad', { id, model });
        S.squad = r.squad;
        S.standins = r.standins || S.standins;
        S.cameos = r.cameos || S.cameos;
        toast(`${c?.name || id} 换成了 ${model}`, 'info', 3000);
      }
    } catch (err) {
      toast(err.message);
    }
  });

  squadBox.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-sq]');
    if (!btn) return;
    const row = btn.closest('.sq-row');
    if (btn.dataset.sq === 'persona') {
      $('.sq-persona', row).classList.toggle('hidden');
      return;
    }
    if (btn.dataset.sq === 'voice') {
      const c = [...S.squad, ...S.standins, ...S.cameos].find((x) => x.id === row.dataset.id);
      voiceDemo(row.dataset.id, c?.name || '');
      return;
    }
    const out = $('.sq-test', row);
    out.classList.remove('hidden', 'ok', 'err');
    out.textContent = '正在叫她……';
    btn.disabled = true;
    try {
      const r = await api('/api/test', { id: row.dataset.id });
      out.classList.add(r.ok ? 'ok' : 'err');
      out.textContent = r.ok ? `「${r.text}」\n—— ${r.model} · ${(r.ms / 1000).toFixed(1)} 秒${r.mock ? ' · 演示模式的假台词' : ''}` : `出错了：${r.error}`;
    } catch (err) {
      out.classList.add('err');
      out.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });
}

function bindPrefs(body) {
  for (const el of $$('[data-pref]', body)) {
    const k = el.dataset.pref;
    const out = el.parentElement.querySelector('output');
    const showVal = () => { if (out) out.textContent = fmtPref(k, prefs[k]); };
    if (el.type === 'checkbox') el.checked = !!prefs[k];
    else el.value = prefs[k];
    showVal();
    el.addEventListener('input', () => {
      prefs[k] = el.type === 'checkbox' ? el.checked : Number(el.value);
      savePrefs();
      showVal();
      if (['god', 'thoughts', 'voteLines'].includes(k)) {
        updateControls();
        rebuildSoon();
      }
      if (k === 'fullSpeed') reportCursor(true);
      if (k === 'boards') renderBoards();
      if (k === 'glitch') glitch.setBursts(prefs.glitch);
      if (k === 'sfx' || k === 'sfxVol') {
        applySfx();
        updateControls();
      }
      if (k === 'bgm' || k === 'bgmVol') {
        applyBgm();
        if (prefs.bgm) sfx.unlock();
      }
    });
    // 开音效、松开音量滑块时放一小段，听听现在多大声
    if (k === 'sfx' || k === 'sfxVol') {
      el.addEventListener('change', () => {
        if (prefs.sfx) sfx.demo({ id: 'claude', text: '这个音量可以吗？' }, 40);
      });
    }
  }
}

function openMenu() {
  const live = S.screen === 'game' && S.mode === 'live' && !S.finished;
  openPanel(
    '菜单',
    `<div class="panel-actions col">
      <button data-m="title">回到标题画面</button>
      <button data-m="new">开始新的一局</button>
      <button data-m="saves">回放存档</button>
      ${S.screen === 'game' && S.beats.length ? '<button data-m="restart">从头重看这局</button>' : ''}
      ${live ? '<button data-m="stop" class="btn danger">停止这局（不再调用模型）</button>' : ''}
    </div>
    <h3 class="sec">快捷键</h3>
    <p class="muted" style="line-height:1.9">空格 / 回车 / → / 滚轮往下：下一句　　← ：上一句　　按住 Ctrl：快进<br>A：自动播放　　L / 滚轮往上：对话记录　　G：上帝视角　　H / 右键：隐藏界面　　Esc：关掉窗口<br>R：拍一下右下角的麦麦，让她吐槽现在的局势　　点顶上的头像可以看角色的人设。<br>对局进行中，左边有 5 张道具卡（每张一局一次）：拖到顶上的头像上就能用，也可以先点卡片再点头像。</p>`,
    (body) => body.addEventListener('click', onMenuClick),
  );
}

function onMenuClick(e) {
  const btn = e.target.closest('[data-m]');
  if (!btn) return;
  const m = btn.dataset.m;
  if (m === 'title') {
    closePanel();
    showTitle();
  } else if (m === 'new') {
    const live = S.screen === 'game' && S.mode === 'live' && !S.finished;
    if (live && !btn.dataset.armed) {
      btn.dataset.armed = '1';
      btn.textContent = '再点一次确认：现在这局会被中止';
      setTimeout(() => {
        delete btn.dataset.armed;
        btn.textContent = '开始新的一局';
      }, 4000);
      return;
    }
    closePanel();
    newGame();
  } else if (m === 'saves') {
    openSaves();
  } else if (m === 'restart') {
    closePanel();
    show(0);
  } else if (m === 'stop') {
    closePanel();
    api('/api/game/stop', {})
      .then(() => {
        toast('这局已经停止，不会再调用模型了。', 'info');
        setTimeout(() => pollIfStale(true), 800);
      })
      .catch((err) => toast(err.message));
  }
}

async function openSaves() {
  openPanel('回放存档', '<p class="muted">读取中……</p>');
  const body = $('#panel-body');
  try {
    const [{ games }, st] = await Promise.all([api('/api/games'), api('/api/status').catch(() => null)]);
    if (!S.panel) return;
    if (!games.length) {
      body.innerHTML = '<p class="muted">还没有存档。打完（或打到一半）的对局都会自动存在 <code>data/games/</code> 里。</p>';
      return;
    }
    body.innerHTML = `<div class="saves">${games
      .map((g) => {
        const d = new Date(g.startedAt);
        const date = Number.isNaN(d.getTime()) ? g.id : d.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const running = st?.current?.id === g.id && !st.current.finished;
        const result = running ? '进行中' : g.over ? WIN_SHORT[g.winner] || '平局' : '没打完';
        const words = g.mode === 'undercover' && g.words ? ` · ${esc(g.words.civilian)} / ${esc(g.words.undercover)}` : '';
        return `<div class="save" data-id="${esc(g.id)}"><div><b>${esc(date)} · ${MODE_NAME[g.mode] || '狼人杀'}${g.script ? `《${esc(g.script.title)}》` : ''} · ${g.players.length} 人局${g.mock ? ' · 演示' : ''}</b><br><small>${esc(g.setup || '')}${words} · ${result} · ${g.events} 个事件</small></div><span>▶</span></div>`;
      })
      .join('')}</div>`;
    body.addEventListener('click', (e) => {
      const el = e.target.closest('.save');
      if (el) openReplay(el.dataset.id);
    });
  } catch (e) {
    body.innerHTML = `<p class="warn">${esc(e.message)}</p>`;
  }
}

function openCharacter(seat) {
  const p = P(seat);
  if (!p) return;
  const view = snapFor(S.beats[S.pos]);
  const showRole = prefs.god || view.over || view.revealed.has(seat);
  const r = ROLE[p.role] || {};
  const persona = p.persona || S.squad.find((c) => c.id === p.id)?.persona || '';
  if (p.char) {
    const known = prefs.god || view.over;
    const i = p.info || {};
    const who = p.role === 'dm'
      ? '这局的 DM（主持人），知道真相'
      : `演 ${esc(p.call)}（${esc([i.age && `${i.age} 岁`, i.job].filter(Boolean).join('，'))}）${(known || view.revealed.has(seat)) && p.role === 'murderer' ? ' · 🔪 凶手' : ''}`;
    const script = !p.script ? '' : known ? `<h3 class="sec">角色剧本</h3><pre class="persona">${esc(p.script.replace(/\*\*/g, ''))}</pre>` : '<p class="muted">角色剧本只有她自己能看（打开上帝视角能看到）。</p>';
    openPanel(
      `${p.name} · ${p.role === 'dm' ? 'DM' : p.call}`,
      `<div class="char-head" style="--c:${p.color}"><i class="mini av-${p.key}"></i><div><b>${esc(p.name)}</b> <span class="muted">${esc(p.label || '')}</span><br>模型：<code>${esc(p.model)}</code><br>${who}<br><button class="btn sm" data-voice title="先说一句，再在心里想一句">🔊 听听她的声音</button></div></div>${script}${persona ? `<h3 class="sec">人设</h3><pre class="persona">${esc(persona)}</pre>` : ''}`,
      (body) => $('[data-voice]', body)?.addEventListener('click', () => voiceDemo(p.id, p.name)),
    );
    return;
  }
  const look = PS(seat, view); // 被顶号了：显示顶号的人
  const lp = look.persona || persona;
  openPanel(
    `${seat}号 ${look.name}${look.account ? `（顶着${look.account}的号）` : ''}`,
    `<div class="char-head" style="--c:${look.color}"><i class="mini av-${look.key}"></i><div><b>${esc(look.name)}</b> <span class="muted">${esc(look.label || '')}</span>${look.account ? ` <span class="soul-tag">🔄 顶着${esc(look.account)}的号</span>` : ''}<br>模型：<code>${esc(look.model)}</code><br>身份：${showRole ? esc(roleText(p, prefs.god || view.over)) : '❔ 保密（打开上帝视角能看到）'}${view.dead.has(seat) ? ' · 已出局' : ''}<br><button class="btn sm" data-voice title="先说一句，再在心里想一句">🔊 听听她的声音</button></div></div>${possessHtml(p, view)}${lp ? `<h3 class="sec">人设</h3><pre class="persona">${esc(lp)}</pre>` : ''}`,
    (body) => {
      $('[data-voice]', body)?.addEventListener('click', () => voiceDemo(look.id, look.name));
      bindPossess(body, p);
    },
  );
}

// ---------- 豆姐夺舍：角色卡里的「让 Seed 上号」按钮 ----------
// 点了先排队，引擎下一步才换人（引擎可能比网页领先几句：到那时她已经出局了，就作罢，法官会说一声）
function possessHtml(p, view) {
  if (!p.standby?.length || !isWw()) return '';
  const cur = view.souls?.[p.seat] || null;
  const stop = S.mode !== 'live' ? '回放里不能点将' : S.finished || view.over ? '这局已经分出胜负了' : view.dead.has(p.seat) ? `${p.name}已经出局了` : '';
  const btns = p.standby
    .map((id) => {
      const s = soulLook(id);
      const name = s?.name || id;
      const why = cur === id ? `现在就是${name}在玩` : stop;
      return `<button class="btn sm possess-btn" data-possess="${esc(id)}" style="--c:${s?.color || '#888'}"${why ? ` disabled title="${esc(why)}"` : ' title="引擎下一步就换人；场上的人不会知道换了人"'}><i class="mini sm av-${avKey(id)}"></i>${cur === id ? `${esc(name)}在玩` : `让${esc(name)}上号`}</button>`;
    })
    .join('');
  const b = S.beats[S.pos];
  const upto = b ? b.snapSeq ?? b.endSeq : -1;
  const story = S.events
    .filter((e) => e.type === 'possess' && !e.fizzle && e.seat === p.seat && e.seq <= upto)
    .map((e) => `${e.from?.name} → ${e.to?.name}（${e.phase || ''}${e.by === 'viewer' ? '观众点将' : `${e.judge?.name || '评委'}打了 ${e.score} 分`}）`);
  const chain = [p.name, ...p.standby.map((id) => soulLook(id)?.name || id)].join(' → ');
  const line = S.takeoverScore != null ? `打到 ${S.takeoverScore} 分或更低` : '分太低';
  return `<h3 class="sec">顶号</h3><p class="muted">她每说一句白天发言，场外打一次分（1~10），${line}就换人：${esc(chain)}。也可以直接点将——场上的人不会知道换了人，复盘时才公开。</p><div class="possess-btns">${btns}</div>${story.length ? `<p class="muted">这局到现在：${esc(story.join('；'))}</p>` : ''}`;
}

function bindPossess(body, p) {
  body.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-possess]');
    if (!btn || btn.disabled) return;
    const id = btn.dataset.possess;
    const name = soulLook(id)?.name || id;
    const all = $$('button[data-possess]', body);
    const was = all.map((x) => x.disabled);
    all.forEach((x) => { x.disabled = true; });
    try {
      await api('/api/game/possess', { gameId: S.gameId, soul: id, seat: p.seat });
      toast(`叫${name}上号了：引擎下一步就换人（她要是已经出局了，就作罢）`, 'info', 4000);
      closePanel();
    } catch (err) {
      toast(err.message);
      all.forEach((x, i) => { x.disabled = was[i]; });
    }
  });
}

// ---------- 观众的道具卡 ----------
// 卡的状态按「观众看到哪儿」算：法官宣布了才算用掉，退回来的话看到那句才变回能用（不然会剧透谁出事了）
function cardStatus(key) {
  const upto = seenSeq();
  let st = 'free';
  let last = -1;
  for (const e of S.events) {
    if (e.seq > upto) break;
    if (e.type === 'card' && e.card === key) {
      st = e.fizzle ? 'free' : 'used';
      last = e.seq;
    }
  }
  const p = S.cardPending.get(key);
  if (p != null && last < p) return 'pending';
  if (p != null && st === 'free') S.cardPending.delete(key); // 退回来了：可以再用
  return st;
}

function cardTargetOk(key, seat, view) {
  const dead = view.dead.has(seat);
  if (key === 'revive') return dead;
  if (dead) return false;
  return key !== 'vote' || !view.noVote.has(seat);
}

function trayVisible(view) {
  return S.screen === 'game' && S.mode === 'live' && !S.finished && S.players.length > 0 && !view.over && isWw();
}

let trayHtml = '';
function renderTray(view = snapFor(S.beats[S.pos])) {
  const tray = $('#cards-tray');
  const show = trayVisible(view);
  tray.classList.toggle('hidden', !show);
  const asOn = S.screen === 'game' && S.events.length > 0 && isWw();
  if ($('#assist').classList.contains('hidden') === asOn) {
    $('#assist').classList.toggle('hidden', !asOn);
    if (asOn) layoutAssist();
  }
  if (!show) {
    if (S.targeting) stopTargeting();
    return;
  }
  const html = `<div class="ct-head">道具卡</div>${GOD_CARDS.map((c) => {
    const st = cardStatus(c.key);
    const tip = st === 'used' ? `「${c.name}」这局已经用过了` : st === 'pending' ? `「${c.name}」用了，等法官宣布` : c.tip;
    return `<button class="gcard${st === 'free' ? '' : ` ${st}`}${S.cardSel === c.key ? ' sel' : ''}" data-gc="${c.key}" title="${esc(tip)}"><i>${c.icon}</i><span>${esc(c.name)}</span></button>`;
  }).join('')}`;
  if (html !== trayHtml) {
    tray.innerHTML = html;
    trayHtml = html;
  }
}

function startTargeting(key, sel) {
  S.targeting = key;
  S.cardSel = sel ? key : null;
  rerenderRoster();
  renderTray();
}

function stopTargeting() {
  if (!S.targeting && !S.cardSel) return;
  S.targeting = null;
  S.cardSel = null;
  if (S.screen === 'game') {
    rerenderRoster();
    renderTray();
  }
}

async function tryCard(key, seat) {
  const c = cardDef(key);
  const view = snapFor(S.beats[S.pos]);
  stopTargeting();
  if (!c || !trayVisible(view)) return;
  if (!cardTargetOk(key, seat, view)) {
    toast(key === 'revive' ? `「${c.name}」只能给已经出局的人用` : key === 'vote' && !view.dead.has(seat) ? `${label(seat)} 已经没有投票权了` : `${label(seat)} 已经出局了，「${c.name}」用不了`, 'info', 3000);
    return;
  }
  if (cardStatus(key) !== 'free') return;
  S.cardPending.set(key, S.events.length);
  renderTray();
  try {
    await api('/api/game/card', { gameId: S.gameId, card: key, seat });
    toast(`🃏 「${c.name}」→ ${label(seat)}：法官马上当众宣布`, 'info', 3500);
  } catch (e) {
    S.cardPending.delete(key);
    renderTray();
    toast(e.message);
  }
}

// 拖卡：按住卡片拖到头像上松手；按一下不拖，就是「选中」，再点头像
let dragEndAt = 0;
function bindCards() {
  const tray = $('#cards-tray');
  let drag = null;
  const chipAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('#roster .chip') || null;
  const endDrag = () => {
    if (drag?.moved) dragEndAt = performance.now();
    drag?.ghost?.remove();
    drag?.el?.classList.remove('lift');
    $$('#roster .chip.hot').forEach((c) => c.classList.remove('hot'));
    drag = null;
  };
  tray.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.gcard');
    if (!el || e.button > 0 || el.classList.contains('used') || el.classList.contains('pending')) return;
    e.preventDefault();
    drag = { key: el.dataset.gc, el, x0: e.clientX, y0: e.clientY, moved: false, ghost: null };
    try { el.setPointerCapture(e.pointerId); } catch {}
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) {
      drag.moved = true;
      const c = cardDef(drag.key);
      drag.ghost = document.createElement('div');
      drag.ghost.id = 'card-ghost';
      drag.ghost.innerHTML = `<i>${c.icon}</i><span>${esc(c.name)}</span>`;
      document.body.appendChild(drag.ghost);
      drag.el.classList.add('lift');
      startTargeting(drag.key, false);
    }
    if (!drag.moved) return;
    drag.ghost.style.left = `${e.clientX}px`;
    drag.ghost.style.top = `${e.clientY}px`;
    const chip = chipAt(e.clientX, e.clientY);
    $$('#roster .chip.hot').forEach((c) => c !== chip && c.classList.remove('hot'));
    if (chip?.classList.contains('ok')) chip.classList.add('hot');
  });
  const up = (e) => {
    if (!drag) return;
    const { key, moved } = drag;
    const chip = moved && e.type === 'pointerup' ? chipAt(e.clientX, e.clientY) : null;
    endDrag();
    if (!moved) {
      if (S.cardSel === key) stopTargeting();
      else {
        startTargeting(key, true);
        toast(`点一个头像使用「${cardDef(key).name}」（再点一下卡片，或者按 Esc 取消）`, 'info', 3500);
      }
      return;
    }
    if (chip) tryCard(key, Number(chip.dataset.seat));
    else stopTargeting();
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}

// ---------- 小助手「麦麦」：拍一下，按观众看到的进度吐槽现在的局势 ----------
const ab = { busy: false, ctrl: null, queue: [], timer: 0, hideTimer: 0, done: false, model: '', voice: null };

function layoutAssist() {
  const btn = $('#assist');
  const bubble = $('#assist-bubble');
  // 对话框右边有空就放在屏幕右下角；没空（窄屏）就放在按钮栏上面
  const area = $('#dialog-area').getBoundingClientRect();
  const corner = innerWidth - area.right >= 96;
  const bottom = corner ? 16 : Math.max(16, innerHeight - $('#controls').getBoundingClientRect().top + 8);
  btn.style.bottom = `${bottom}px`;
  bubble.style.bottom = `${bottom + (btn.offsetHeight || 44) + 10}px`;
}

function closeBubble() {
  clearTimeout(ab.timer);
  clearTimeout(ab.hideTimer);
  ab.ctrl?.abort();
  ab.ctrl = null;
  ab.busy = false;
  ab.queue = [];
  $('#assist').classList.remove('busy');
  $('#assist-bubble').classList.add('hidden');
}

function bubbleType() {
  clearTimeout(ab.timer);
  const box = $('#ab-text');
  if (ab.queue.length) {
    box.querySelector('.dots')?.remove();
    const ch = ab.queue.shift();
    box.append(ch);
    if (ab.voice && /\S/.test(ch)) ab.voice(ch, ab.queue.slice(0, 2).join(''));
    const cps = Math.max(30, Number(prefs.textSpeed) || 40);
    // 流得太猛（Beam Free 一下子吐一大段）就打快一点，别让人干等
    const delay = (1000 / cps) * (ab.queue.length > 60 ? 0.5 : 1) + ('。！？!?…'.includes(ch) ? 160 : '，、,；;'.includes(ch) ? 60 : 0);
    ab.timer = setTimeout(bubbleType, delay);
    return;
  }
  if (!ab.done) {
    ab.timer = setTimeout(bubbleType, 60);
    return;
  }
  $('#assist').classList.remove('busy');
  $('#ab-foot').textContent = ab.model ? `—— ${ab.model}` : '';
  ab.hideTimer = setTimeout(closeBubble, 9000 + box.textContent.length * 70);
}

async function roast() {
  if (S.screen !== 'game' || !S.gameId || !S.events.length || S.panel || !isWw()) return;
  const btn = $('#assist');
  if (ab.busy) {
    btn.classList.remove('poke');
    void btn.offsetWidth;
    btn.classList.add('poke'); // 她还在说，别急
    return;
  }
  closeBubble();
  ab.busy = true;
  ab.done = false;
  ab.model = '';
  ab.queue = [];
  ab.voice = prefs.sfx ? sfx.voice('maimai', '开心', false) : null;
  ab.ctrl = new AbortController();
  const ctrl = ab.ctrl;
  btn.classList.add('busy');
  const box = $('#ab-text');
  box.className = '';
  box.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  $('#ab-foot').textContent = '';
  $('#assist-bubble').classList.remove('hidden');
  layoutAssist();
  const fail = (msg) => {
    if (ctrl.signal.aborted) return;
    ab.queue = [];
    ab.done = true;
    clearTimeout(ab.timer);
    box.className = 'err';
    box.textContent = `麦麦卡壳了：${msg}`;
    btn.classList.remove('busy');
    ab.busy = false;
    ab.hideTimer = setTimeout(closeBubble, 8000);
  };
  try {
    const res = await fetch('/api/roast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: S.gameId, upto: seenSeq() }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || `请求失败（${res.status}）`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let got = false;
    bubbleType();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const line = buf.slice(0, i).split('\n').find((l) => l.startsWith('data:'));
        buf = buf.slice(i + 2);
        if (!line) continue;
        let d;
        try { d = JSON.parse(line.slice(5)); } catch { continue; }
        if (d.t) {
          got = true;
          ab.queue.push(...Array.from(d.t));
        }
        if (d.error) throw new Error(d.error);
        if (d.done) ab.model = d.model || '';
      }
    }
    if (!got) throw new Error('她什么都没说');
    ab.done = true;
    ab.busy = false;
  } catch (e) {
    if (e.name === 'AbortError') return;
    fail(e.message);
  }
}

// ---------- 标题画面 ----------
async function showTitle() {
  S.screen = 'title';
  S.auto = S.skip = S.ctrlSkip = false;
  clearTimeout(autoTimer);
  closeStream();
  updateControls();
  setHideUi(false);
  $('#title-screen').classList.remove('hidden');
  S.boards = null;
  renderBoards();
  stopTargeting();
  closeBubble();
  $('#cards-tray').classList.add('hidden');
  $('#assist').classList.add('hidden');
  bgm.setScene('title');
  renderTitleStatus(null); // 先把玩法开关和标题换好，状态等服务器回来再填
  try {
    const [st, sq] = await Promise.all([api('/api/status'), api('/api/squad')]);
    S.status = st;
    bgm.configure(st.bgm);
    S.squad = sq.squad;
    S.standins = sq.standins || []; // 候补（Seed、混元）：狼人杀里站在豆姐身后
    S.cameos = sq.cameos || []; // 客串（文心）：场外连线
    [...sq.squad, ...S.standins].forEach((c) => ensureAvatar(c.id, c.art, c.color, c.name));
    renderTitleStatus();
    const cur = st.current;
    $('#ts-continue').classList.toggle('hidden', !cur);
    $('#ts-continue').textContent = cur && !cur.finished ? '继续观看（正在进行）' : '继续观看上一局';
    renderLineup(lineupList());
  } catch (e) {
    $('#ts-status').innerHTML = `<span class="warn">连不上服务器：${esc(e.message)}。确认一下终端里的程序还开着。</span>`;
  }
}

// 标题画面：玩法开关 + 下一局的配置
// 剧本杀：选哪个本。只占一行（显示选中的本），点开才浮出分组清单：本多了也不会把标题框撑高、把底下的模型娘挤出屏幕
// 难度那栏像「★★（第一次玩剧本杀就选这个）」「★★★★★☆（极难推土机级：……）」：星星照留，括号里短的才留
function diffParts(d) {
  const m = String(d || '').match(/^\s*([★☆]+)\s*(?:[（(]([^）)]*)[）)])?/);
  if (!m) return { stars: String(d || '').slice(0, 14), note: '' };
  return { stars: m[1], note: m[2] && m[2].length <= 14 ? m[2] : '' };
}
const typeShort = (t, n = 2) => String(t || '').split(/\s*\/\s*/).filter(Boolean).slice(0, n).join(' / ');

// 按 group 分组；同组每个本都有的机制写在组名旁边，每个本只标自己多出来的
function scriptGroups(list) {
  const groups = [];
  for (const m of list) {
    const name = m.group || '其他';
    let g = groups.find((x) => x.name === name);
    if (!g) groups.push((g = { name, items: [] }));
    g.items.push(m);
  }
  for (const g of groups) {
    const all = g.items.map((m) => m.mechanics || []);
    g.common = g.items.length > 1 ? all[0].filter((x) => all.every((a) => a.includes(x))) : [];
  }
  return groups;
}

let scriptMenuOpen = false;
function renderScriptPicker(st) {
  const box = $('#ts-script');
  const my = prefs.gameMode === 'mystery';
  box.classList.toggle('hidden', !my);
  const list = st?.mysteries || [];
  if (!my || !list.length) {
    scriptMenu(false);
    return;
  }
  if (!list.some((m) => m.id === prefs.mystery)) prefs.mystery = list[0].id;
  const cur = list.find((m) => m.id === prefs.mystery);
  const item = (m, g) => {
    const on = m.id === prefs.mystery;
    // 组名是本名开头的话只写后半截：「火箭班奇案·低难度乐子版」→「低难度乐子版」
    const rest = m.title.startsWith(g.name) ? m.title.slice(g.name.length).replace(/^[\s·・:：]+/, '') : '';
    const name = rest ? esc(rest) : `《${esc(m.title)}》`;
    const { stars, note } = diffParts(m.difficulty);
    const own = (m.mechanics || []).filter((x) => !g.common.includes(x));
    const sub = m.error ? `<span class="warn">${esc(m.error)}</span>` : [own.length ? `✨ ${own.map(esc).join('、')}` : '', esc(note), esc(m.type)].filter(Boolean).join(' · ');
    const tip = [m.tagline || '', m.difficulty ? `难度：${m.difficulty}` : '', m.mechanics?.length ? `特殊机制：${m.mechanics.join('、')}` : ''].filter(Boolean).join('\n');
    return `<button type="button" class="sm-item${on ? ' on' : ''}" role="option" aria-selected="${on}" data-script="${esc(m.id)}" title="${esc(tip)}"><b>${name}</b><small><em>${m.players || '?'} 人${stars ? ` · ${esc(stars)}` : ''}</em>${sub ? ` · ${sub}` : ''}</small></button>`;
  };
  const groups = scriptGroups(list)
    .map((g) => `<div class="sm-group" role="group" aria-label="${esc(g.name)}"><h4>${esc(g.name)}${g.common.length ? `<small>${g.common.map(esc).join(' · ')}</small>` : ''}</h4>${g.items.map((m) => item(m, g)).join('')}</div>`)
    .join('');
  const head = cur ? `<b>《${esc(cur.title)}》</b><small>${cur.fixed ? '本色出演 · ' : ''}${cur.players || '?'} 人</small>` : '<b>选个本</b>';
  const html = `<button type="button" id="ts-script-btn" aria-haspopup="listbox" aria-expanded="false" title="换个本">${head}<i aria-hidden="true">▾</i></button><div id="ts-script-menu" role="listbox" aria-label="剧本" hidden>${groups}</div>`;
  if (box._html !== html) {
    box._html = html;
    box.innerHTML = html;
  }
  scriptMenu(scriptMenuOpen); // 重画以后照原样开 / 关
}

// 开关选本清单。清单浮在下面（不占标题框的高度），太长就在窗口里滚动
function scriptMenu(open) {
  scriptMenuOpen = !!open;
  const box = $('#ts-script');
  const menu = $('#ts-script-menu');
  box.classList.toggle('open', scriptMenuOpen);
  $('#ts-script-btn')?.setAttribute('aria-expanded', String(scriptMenuOpen));
  if (!menu) return;
  menu.hidden = !scriptMenuOpen;
  if (!scriptMenuOpen) return;
  menu.style.maxHeight = '';
  menu.style.maxHeight = `${Math.max(160, innerHeight - menu.getBoundingClientRect().top - 12)}px`;
  menu.querySelector('.sm-item.on')?.scrollIntoView({ block: 'nearest' });
}

function mysteryLine(st) {
  const n = st.enabled;
  const m = st.mysteries?.find((x) => x.id === prefs.mystery) || st.mysteries?.[0];
  if (!m) return '<span class="warn">没找到剧本（mysteries/ 文件夹里的 .md）</span>';
  if (m.error) return `<span class="warn">${esc(m.error)}</span>`;
  // 本名已经在上面的选本按钮里了，这里只说阵容；小字只留星级、类型和特殊机制，一行写得下
  const { stars, note } = diffParts(m.difficulty);
  const mechs = (m.mechanics || []).filter((x) => !(m.fixed && ['本色出演', '双 DM 连线'].includes(x))); // 这两个第一行已经说了
  const mech = mechs.length ? ` · ✨ ${mechs.map(esc).join('、')}` : '';
  const small = `<br><small>${esc(stars)}${note ? `（${esc(note)}）` : ''} · ${esc(typeShort(m.type, mech ? 1 : 2))}${mech}</small>`;
  if (m.fixed) {
    // 本色出演（火箭班）：谁演谁、谁当 DM 是定死的，9 个人少一个都开不了
    const name = (id) => S.squad.find((c) => c.id === id)?.name || id;
    const miss = m.fixed.filter((id) => !S.squad.some((c) => c.id === id && c.enabled));
    if (miss.length) return `<span class="warn">这个本是本色出演，${m.fixed.length} 个模型娘要全员到齐（${esc(name(m.dm))}当 DM）。还没勾上：${miss.map((id) => esc(name(id))).join('、')}，去「设置」里勾上</span>`;
    const benched = n - m.fixed.length;
    return `下一局：${m.players} 名玩家本色出演 + ${esc(name(m.dm))}当 DM${m.coDm ? ` + ${esc(S.cameos.find((c) => c.id === m.coDm)?.name || '文心')}医院远程连线` : ''}${benched > 0 ? ` · ${benched} 个轮空` : ''}${small}`;
  }
  if (n < m.players) return `<span class="warn">这是 ${m.players} 人本，现在只启用了 ${n} 个角色。去「设置」里多勾几个（${m.players + 1} 个的话，多出来的那个当 DM）</span>`;
  const extra = n > m.players + 1 ? ` · ${n - m.players - 1} 个轮空` : '';
  return `下一局：${m.players} 名玩家${n > m.players ? ' + 1 名 DM' : '（没有 DM，由法官念本）'}${extra}${small}`;
}

function renderTitleStatus(st = S.status) {
  const uc = prefs.gameMode === 'undercover';
  renderScriptPicker(st);
  $$('#ts-mode button').forEach((b) => {
    const on = b.dataset.mode === prefs.gameMode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  });
  $('#ts-box h1 span').textContent = MODE_NAME[prefs.gameMode] || '狼人杀';
  $('#ts-new').textContent = prefs.gameMode === 'apartment' ? '📺 看剧集' : prefs.gameMode === 'drift' ? '📖 翻开漂流记' : '开始新的一局';
  if (prefs.gameMode === 'drift') {
    // 漂流记是另一张网页（drift.html），章节提前写好，这里不开局
    $('#ts-status').innerHTML = '十三个地球，同一个月亮。每人一千美元，从 1980 年干到 2045 年。';
    return;
  }
  if (!st) return;
  if (prefs.gameMode === 'apartment') {
    $('#ts-status').innerHTML = `一栋老楼改的 API 中转站，模型娘们楼下接单、楼上合租。每天一集小日常。${st.mock ? '<br><span class="warn">演示模式：写出来的是示范稿</span>' : '<br>离线只读版 · 收录到第 1 集'}`;
    return;
  }
  const n = st.enabled;
  const ok = n >= st.minPlayers && n <= st.maxPlayers;
  const setup = uc ? `${st.ucSetup} · 每人一个词，卧底自己也不知道` : st.setup;
  const lines = [
    prefs.gameMode === 'mystery' && ok
      ? mysteryLine(st)
      : ok
        ? `下一局：${n} 人 · ${esc(setup)}`
        : `<span class="warn">现在启用了 ${n} 个角色，要 ${st.minPlayers}~${st.maxPlayers} 个才能开局（去「设置」里勾选）</span>`,
  ];
  if (st.mock) lines.push(`<span class="warn">${st.hasKey ? '演示模式（用了 --mock 启动）' : '还没填 API Key，现在是演示模式'}：台词是随机生成的假台词</span>`);
  else lines.push('离线只读版 · 收录到第 1 集');
  $('#ts-status').innerHTML = lines.join('<br>');
}

// 主页阵容：启用的角色；狼人杀里，候补（Seed、混元）站在豆姐身后
function lineupList() {
  const on = S.squad.filter((c) => c.enabled);
  if (prefs.gameMode !== 'werewolf') return on;
  const back = on.flatMap((c) => (c.standby || []).map((id) => S.standins.find((x) => x.id === id)).filter(Boolean).map((x) => ({ ...x, behind: c.id })));
  return [...on, ...back];
}

let lineupKey = '';
function renderLineup(list) {
  const box = $('#ts-lineup');
  const key = list.map((c) => (c.behind ? `${c.id}@${c.behind}` : c.id)).join(',');
  if (key === lineupKey) return;
  lineupKey = key;
  box.innerHTML = '';
  list.forEach((c, i) => {
    const url = c.art?.expressions?.['开心'] || c.art?.portrait || placeholderSvg(c.color, c.name);
    const img = new Image();
    img.alt = c.behind ? `${c.name}（候补）` : c.name;
    img.draggable = false;
    img.dataset.id = c.id;
    if (c.behind) {
      img.dataset.behind = c.behind;
      img.classList.add('standin');
    }
    box.appendChild(img);
    fitOf(url).then((fit) => {
      img._fit = fit || DEFAULT_FIT;
      img.src = url;
      layoutLineup();
      img.style.animationDelay = `${(i + (c.behind ? 3 : 0)) * 70}ms`; // 候补最后才探出头
      img.classList.add('in');
    });
  });
}

function layoutLineup() {
  const all = [...$('#ts-lineup').children];
  const imgs = all.filter((img) => !img.dataset.behind); // 候补另外排，见下面
  const n = imgs.length;
  if (!n) return;
  const W = innerWidth;
  const H = innerHeight;
  const narrow = W / H < 0.9;
  const boxBottom = $('#ts-box').getBoundingClientRect().bottom || H * 0.45;
  // 竖屏（手机）：标题框在底下（见 style.css），人站在上半屏；人多就排两排，后排小一点、高一点，脸不挤
  const headTop = narrow ? H * 0.13 : Math.max(H * 0.42, boxBottom + 14);
  const charH = H * (narrow ? 0.62 : 0.98);
  const rows = narrow && n > 5 ? 2 : 1;
  const spot = new Map(); // 每个人站在哪：候补按这个站到她身后
  imgs.forEach((img, i) => {
    const back = rows === 2 && i % 2 === 1; // 隔一个站到后排
    const row = rows === 2 ? imgs.filter((_, k) => k % 2 === (back ? 1 : 0)) : imgs;
    const j = rows === 2 ? Math.floor(i / 2) : i;
    const m = row.length;
    const d = m === 1 ? 0 : Math.abs(j - (m - 1) / 2) / ((m - 1) / 2);
    const scale = (1 - 0.1 * d) * (back ? 0.82 : 1);
    const [x0, x1] = narrow ? (back ? [0.2, 0.8] : [0.12, 0.88]) : [0.07, 0.93];
    const cx = m === 1 ? W / 2 : W * (x0 + ((x1 - x0) * j) / (m - 1));
    const top = headTop + d * H * 0.035 - (back ? H * 0.075 : 0);
    const z = 100 - Math.round(d * 10) - (back ? 40 : 0);
    spot.set(img.dataset.id, { cx, top, scale, z });
    const f = img._fit;
    if (!f) return;
    const h = (charH * scale) / Math.max(0.25, f.bottom - f.top);
    const w = (h * f.w) / f.h;
    img.style.height = `${h}px`;
    img.style.width = `${w}px`;
    img.style.top = `${top - f.top * h}px`;
    img.style.left = `${cx - f.headCx * w}px`;
    img.style.zIndex = String(z);
  });
  // 候补（Seed、混元）：站在豆姐身后一左一右，站高一点、暗一点，从她肩膀两边探出脑袋
  const gap = n === 1 ? W * 0.1 : (W * 0.86) / (n - 1);
  all.filter((img) => img.dataset.behind).forEach((img) => {
    const host = spot.get(img.dataset.behind);
    const f = img._fit;
    if (!host || !f) return;
    const k = all.filter((x) => x.dataset.behind === img.dataset.behind).indexOf(img);
    const side = k % 2 ? 1 : -1;
    const scale = host.scale * 0.9;
    const h = (charH * scale) / Math.max(0.25, f.bottom - f.top);
    const w = (h * f.w) / f.h;
    const cx = host.cx + side * gap * 0.42 * (1 + Math.floor(k / 2));
    img.style.height = `${h}px`;
    img.style.width = `${w}px`;
    img.style.top = `${host.top - H * 0.05 - f.top * h}px`;
    img.style.left = `${cx - f.headCx * w}px`;
    img.style.zIndex = String(host.z - 30);
  });
}

// ---------- 输入 ----------
function bindInput() {
  const stage = $('#stage');

  // 浏览器要页面先被点过一下才肯出声：每次点击、按键都顺手把音频叫醒
  const wakeAudio = () => { if (prefs.sfx || prefs.bgm) sfx.unlock(); };
  for (const t of ['pointerdown', 'keydown', 'touchend', 'click']) document.addEventListener(t, wakeAudio, true);

  stage.addEventListener('click', (e) => {
    if (S.screen !== 'game') return;
    if (e.target.closest('#controls, #roster, #cards-tray, #assist, #assist-bubble, button, a, summary, details, input, select, textarea')) return;
    if (performance.now() - dragEndAt < 400) return; // 刚把卡拖到头像上松手
    if (S.cardSel) {
      stopTargeting(); // 拿着卡点了空白处：算取消
      return;
    }
    if (S.skip) {
      toggleSkip(false);
      return;
    }
    advance();
  });

  stage.addEventListener('contextmenu', (e) => {
    if (S.screen !== 'game') return;
    e.preventDefault();
    setHideUi(!S.hideUi);
  });

  let wheelAt = 0;
  stage.addEventListener(
    'wheel',
    (e) => {
      if (S.screen !== 'game' || S.panel) return;
      const card = e.target.closest('#card');
      if (card && card.scrollHeight > card.clientHeight + 4) return;
      const now = Date.now();
      if (now - wheelAt < 200) return;
      wheelAt = now;
      if (e.deltaY < 0) openLog();
      else if (e.deltaY > 0) advance();
    },
    { passive: true },
  );

  $('#controls').addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.act;
    const fn = { auto: () => toggleAuto(), skip: () => toggleSkip(), log: openLog, god: () => toggleGod(), sfx: () => toggleSfx(), boards: () => toggleBoards(), hide: () => setHideUi(true), settings: openSettings, menu: openMenu }[a];
    fn?.();
  });

  $('#roster').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    if (S.cardSel) tryCard(S.cardSel, Number(chip.dataset.seat));
    else openCharacter(Number(chip.dataset.seat));
  });
  bindCards();
  $('#assist').addEventListener('click', () => roast());
  $('#assist-bubble').addEventListener('click', () => closeBubble());

  $('#card').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-card]');
    if (!btn) return;
    if (btn.dataset.card === 'new') newGame();
    else if (btn.dataset.card === 'title') showTitle();
  });

  $('#panel-close').addEventListener('click', closePanel);
  $('#panel').addEventListener('click', (e) => {
    if (e.target.id === 'panel') closePanel();
  });

  $('#ts-new').addEventListener('click', () => (prefs.gameMode === 'apartment' ? openApartment() : prefs.gameMode === 'drift' ? (location.href = 'drift.html') : newGame()));
  $('#ts-mode').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b || b.dataset.mode === prefs.gameMode) return;
    prefs.gameMode = b.dataset.mode;
    savePrefs();
    renderTitleStatus();
    renderLineup(lineupList()); // 狼人杀里候补站在豆姐身后，别的玩法没有
    layoutLineup(); // 选本那一排出来 / 收起来，标题框高度变了
  });
  $('#ts-script').addEventListener('click', (e) => {
    if (e.target.closest('#ts-script-btn')) {
      scriptMenu(!scriptMenuOpen);
      if (scriptMenuOpen && e.detail === 0) $('#ts-script-menu .sm-item.on')?.focus(); // 用键盘打开的：焦点放到选中的那个本上
      return;
    }
    const b = e.target.closest('button[data-script]');
    if (!b) return;
    scriptMenu(false);
    if (b.dataset.script !== prefs.mystery) {
      prefs.mystery = b.dataset.script;
      savePrefs();
      renderTitleStatus(); // 选本按钮会整个重画，所以焦点放在这之后
    }
    $('#ts-script-btn')?.focus({ preventScroll: true });
  });
  // 选本清单：点别处、按 Esc 收起；上下键在本之间挪
  document.addEventListener('pointerdown', (e) => {
    if (scriptMenuOpen && !e.target.closest('#ts-script')) scriptMenu(false);
  });
  $('#ts-script').addEventListener('keydown', (e) => {
    if (!scriptMenuOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      scriptMenu(false);
      $('#ts-script-btn')?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = $$('#ts-script-menu .sm-item');
      const at = items.indexOf(document.activeElement);
      const i = at < 0 ? Math.max(0, items.findIndex((x) => x.classList.contains('on'))) : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[i]?.focus();
    }
  });
  $('#ts-continue').addEventListener('click', () => {
    const cur = S.status?.current;
    if (cur) startLive(cur.id);
  });
  $('#ts-replay').addEventListener('click', () => openSaves());
  $('#ts-settings').addEventListener('click', () => openSettings());

  document.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select')) return;
    if (S.panel) {
      if (e.key === 'Escape') closePanel();
      return;
    }
    if (S.screen !== 'game') return;
    if (e.key === 'Control') {
      if (!e.repeat) setCtrlSkip(true);
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    switch (e.key) {
      case ' ':
      case 'Enter':
      case 'ArrowRight':
      case 'PageDown':
        e.preventDefault();
        if (S.skip) toggleSkip(false);
        advance();
        break;
      case 'ArrowLeft':
      case 'PageUp':
        e.preventDefault();
        back();
        break;
      case 'a':
      case 'A':
        toggleAuto();
        break;
      case 'l':
      case 'L':
        openLog();
        break;
      case 'g':
      case 'G':
        toggleGod();
        break;
      case 'h':
      case 'H':
        setHideUi(!S.hideUi);
        break;
      case 'm':
      case 'M':
        toggleSfx();
        break;
      case 'p':
      case 'P':
        if (S.boards) toggleBoards();
        break;
      case 'b':
      case 'B':
        toggleBgm();
        break;
      case 'r':
      case 'R':
        roast();
        break;
      case 'Escape':
        if (S.targeting) stopTargeting();
        else if (S.hideUi) setHideUi(false);
        else openMenu();
        break;
    }
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'Control') setCtrlSkip(false);
  });
  window.addEventListener('blur', () => setCtrlSkip(false));

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      placeSprite(spFront);
      placeSprite(spBack);
      layoutLineup();
      if (scriptMenuOpen) scriptMenu(true); // 选本清单的最大高度跟着窗口变
      layoutCard();
      placeCameo();
      layoutAssist();
      const fit = pageFit(); // 窗口大小变了，每页能放的字数也变了：重新分页（位置按 seq/part 找回来）
      if (fit.cpl !== FIT.cpl || fit.lines !== FIT.lines) {
        FIT = fit;
        rebuild();
      }
    }, 80);
  });

  window.addEventListener('error', (e) => console.error('界面错误：', e.error || e.message));
}

bindInput();
updateControls();
showTitle();

})();
