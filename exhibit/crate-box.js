// 唱片箱的紙箱：開蓋、唱片升起、旋開。箱子的面、鏡頭、姿勢與時間照 B面 App（crateScene3d、crateOpenTimeline），這裡改成網頁的 matrix3d。
const D = 1100, OX = 195, OY = 84, K = 402 / 390, COUNT = 20, EDGE = 150, SEEN = 6, rad = Math.PI / 180;
const mul = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0)); return r; };
const chain = (...m) => m.reduce(mul), T = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z], S = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
const RX = (d) => { const c = Math.cos(d * rad), s = Math.sin(d * rad); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; }, RY = (d) => { const c = Math.cos(d * rad), s = Math.sin(d * rad); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; }, RZ = (d) => { const c = Math.cos(d * rad), s = Math.sin(d * rad); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
// 面（左上角為原點）放進場景、做透視；有一角跑到鏡頭後面就不畫
function plane(a, w, h) {
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) if (1 - (a[8] * x + a[9] * y + a[11]) / D <= 0.05) return null;
  const r0 = [0, 1, 2, 3].map((i) => K * (a[i] - (OX * a[8 + i]) / D)), r1 = [0, 1, 2, 3].map((i) => K * (a[4 + i] - (OY * a[8 + i]) / D)), r3 = [-a[8] / D, -a[9] / D, -a[10] / D, 1 - a[11] / D];
  return [0, 1, 2, 3].flatMap((i) => [r0[i], r1[i], a[8 + i], r3[i]]);
}
const css = (m) => `matrix3d(${m.map((v) => +v.toFixed(6)).join()})`;
const facing = (m) => { const at = (x, y) => { const w = m[3] * x + m[7] * y + m[15]; return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w]; }, a = at(0, 0), b = at(EDGE, 0), c = at(0, EDGE); return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; };
const FRAME = chain(T(195, 200, 0), RX(-20), RY(-32), T(-120, -80, 0));
const local = ([left, top, w, h, tf]) => chain(T(left + w / 2, top + h / 2, 0), tf, T(-w / 2, -h / 2, 0));
const BOX = { floor: [0, -10, 240, 180, chain(RX(-90), T(0, 0, 80))], back: [0, 0, 240, 160, chain(RY(180), T(0, 0, 90))], left: [30, 0, 180, 160, chain(RY(-90), T(0, 0, 120))], right: [30, 0, 180, 160, chain(RY(90), T(0, 0, 120))], front: [0, 0, 240, 160, T(0, 0, 90)] };
const LID = { top: [-124, -94, 248, 188, chain(T(0, -7, 0), RX(90))], side: [-94, -7, 188, 28, chain(RY(90), T(0, 0, 124))], lip: [-124, -7, 248, 28, T(0, 0, 94)] };

function bez([x1, y1, x2, y2], x) { if (x <= 0) return 0; if (x >= 1) return 1; const f = (a, b, s) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s; let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (f(x1, x2, m) < x) lo = m; else hi = m; } return f(y1, y2, (lo + hi) / 2); }
const run = (t, at, len) => Math.min(1, Math.max(0, (t - at) / len)), ease = (x) => bez([0.25, 0.1, 0.25, 1], x), swing = (x) => bez([0.42, 0, 0.58, 1], x), mix = (a, b, p) => a + (b - a) * p;
export const STAGE_AT = 3250, OPEN_END = 3670;       // 這一刻起，箱子交給可以翻的那一疊
const nod = (p) => { const x = p <= 0.78 || p >= 0.93 ? 0 : p < 0.86 ? swing((p - 0.78) / 0.08) : 1 - swing((p - 0.86) / 0.07); return [0, -9 * x, 0, -1.5 * x]; };
function lid(t, phase) {
  const f = nod(phase); if (t <= 0) return f; let o;
  if (t < 270) { const p = bez([0.3, 0, 0.2, 1], t / 270); o = [0, -34 * p, -4 * p, 0]; }
  else if (t < 378) { const p = swing((t - 270) / 108); o = [0, -34 - 4 * p, -4 + p, p]; }
  else { const p = bez([0.45, 0, 0.2, 1], run(t, 378, 522)); o = [230 * p, -38 + 44 * p, -3 * (1 - p), 1 + 3 * p]; }
  const w = 1 - run(t, 0, 270); return o.map((v, i) => v + f[i] * w);
}
// 箱內 → 升起 → 旋成一圈，同一串參數一路內插
const inside = (i, up) => { const k = i % SEEN; return [0, 0, 0, up ? -170 - (SEEN - 1 - k) * 14 : 0, -66 + k * 26, 1, 0, 0, 0, 0, 0, 0, 1, 0]; };
const swirl = (i) => [32, 20, 0, -178, 0, 1.774, 560, -320, 10, ((i * 38 + 360) % 360) - 180, 240, (i - 10) * 30, 124 / EDGE, 180];
const FROM = Array.from({ length: COUNT }, (_, i) => inside(i, false)), UP = FROM.map((_, i) => inside(i, true)), OUT = FROM.map((_, i) => swirl(i));
function sleeve(t, i) {
  const at = 1850 + 24 * i, [a, b, p] = t < at ? [FROM[i], UP[i], bez([0.45, 0, 0.85, 0.6], run(t, 950, 900))] : [UP[i], OUT[i], bez([0.5, 0.05, 0.25, 1], run(t, at, 1500))], v = a.map((x, n) => mix(x, b[n], p));
  const m = chain(FRAME, T(120, 83, 0), RY(v[0]), RX(v[1]), T(v[2], v[3], v[4]), S(1, 1, v[5]), T(0, 0, v[6]), RY(v[7]), RX(v[8]), RY(v[9]), T(0, 0, v[10]), T(0, v[11], 0), S(v[12], v[12], 1), RY(v[13]), T(-EDGE / 2, -EDGE / 2, 0));
  const show = (i < SEEN ? 1 : ease(run(t, at, 300))) * (1 - ease(run(t, STAGE_AT, 300)));
  return { m: show > 0 ? plane(m, EDGE, EDGE) : null, z: Math.round(m[8] * 75 + m[9] * 75 + m[11]) + 1000, show };
}

// covers：[正面圖網址, 背面圖網址]；n：箱子標籤上的張數
export function carton(covers, n) {
  const el = (c, tag = "div") => { const e = document.createElement(tag); e.className = c; return e; };
  const root = el("carton"), hero = el("carton__hero"), scene = el("carton__scene"), floor = el("carton__floor"), rear = el("carton__part"), pile = el("carton__part"), fore = el("carton__part"), ask = el("carton__ask");
  hero.innerHTML = "<p>The B-side<br><em>Archive.</em></p><small>你評過的每一張，都在這裡。</small>";
  ask.innerHTML = '<i></i><span>點一下，打開唱片箱</span><i></i>'; ask.querySelectorAll("i").forEach((i) => { i.innerHTML = '<svg width="12" height="14" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 13V2M1.5 6.5 6 2l4.5 4.5"/></svg>'; });
  const face = (name, [, , w, h], into) => { const f = el(`carton__face carton__face--${name}`); f.style.width = w + "px"; f.style.height = h + "px"; into.append(f); return f; };
  for (const name in BOX) { const f = face(name, BOX[name], name === "right" || name === "front" ? fore : rear); f.style.transform = css(plane(chain(FRAME, local(BOX[name])), BOX[name][2], BOX[name][3])); }
  fore.querySelector(".carton__face--front").innerHTML = `<div class="carton__label"><span>B面 · RATED RECORDS</span><span>NO. ${String(n).padStart(3, "0")}</span></div><b class="carton__bars"></b><strong>archive</strong>`;
  const lids = Object.entries(LID).map(([name, f]) => [f, face("lid-" + name, f, fore)]);
  const cards = FROM.map((_, i) => { const c = el("carton__card"), [a, b] = covers[i % covers.length]; const f = el("", "i"), g = el("", "i"); f.style.backgroundImage = `url(${a})`; g.style.backgroundImage = `url(${b})`; c.append(f, g); pile.append(c); return [c, f, g]; });
  scene.append(floor, rear, pile, fore, ask); root.append(hero, scene);
  let was = -1;
  return {
    root,
    // t：開箱走到哪（毫秒）；phase：待機時蓋子輕輕動一下
    draw(t, phase = 0) {
      const p = lid(t, phase); for (const [f, e] of lids) e.style.transform = css(plane(chain(FRAME, T(120 + p[0], p[1], 0), RX(p[2]), RZ(p[3]), local(f)), f[2], f[3]));
      if (t === was) return; was = t;
      const fall = `translateY(${(520 * K * bez([0.55, 0, 1, 0.45], run(t, 1600, 450))).toFixed(1)}px)`, gone = t >= 2050 ? "hidden" : ""; for (const e of [rear, fore]) { e.style.transform = fall; e.style.visibility = gone; }
      floor.style.opacity = 1 - ease(run(t, 1600, 300)); hero.style.opacity = ask.style.opacity = 1 - ease(run(t, 0, 420)); pile.style.zIndex = t >= 1850 ? 4 : 1;
      cards.forEach(([c, f, g], i) => { const s = sleeve(t, i); if (!s.m) { c.style.visibility = "hidden"; return; } c.style.visibility = ""; c.style.transform = css(s.m); c.style.zIndex = s.z; c.style.opacity = s.show.toFixed(3); const on = facing(s.m); f.style.opacity = on ? 1 : 0; g.style.opacity = on ? 0 : 1; });
    },
  };
}
