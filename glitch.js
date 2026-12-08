// 番外·后室的故障 shader：把背景图画进一块 WebGL 画布，盖在原来的背景上面。
//
// 平时：轻微的色差、录像带「跟踪线」从上往下滚、画面微微晃。
// 隔一阵子来一下「故障」：横条错位、色块花屏、颜色断层、一条条噪点线，立绘也跟着抖一下、出红蓝重影（body.br-glitching）。
// 换层（换背景）的时候也闪一下，顺便把硬切遮过去。
// 四种层的味道不一样：一般的层（黄）、暗的层（更频繁更狠）、相反层（颜色在 shader 里反过来）、输出层（几乎不坏，很干净）。
//
// 浏览器不支持 WebGL，或者系统设了「减少动态效果」，就什么都不做（底下原来的背景照样在，style.css 的录像带滤镜也照样有）。
import * as sfx from './sfx.js';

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
export function setBursts(on) {
  bursts = !!on;
  if (!bursts) {
    burst = { t0: 0, dur: 0, amt: 0 };
    document.body.classList.remove('br-glitching');
  }
  document.body.classList.toggle('br-calm', !bursts);
}

/** 后室的背景：url 是图片网址（不带 #inv），kindName 是 yellow / deep / inv / out；url 为空就关掉 */
export function show(url, kindName = 'yellow') {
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
export const _debug = () => ({ ok, want, loaded, on: !!canvas?.classList.contains('on'), size: canvas ? [canvas.width, canvas.height] : null, burst: { ...burst } });
export const _kick = (amt = 1, dur = 600) => kick(amt, dur);
