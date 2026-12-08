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
export function show(want) {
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
export const _debug = () => ({ ok, on, size: canvas ? [canvas.width, canvas.height] : null });
