// 投影機裡的一段短片：竹狐在竹湖裡醒來，一場比一場有力量。
// 畫面是先算好的影片（角色和竹林都是立體模型算的），影片下半藏著兩份資料：每一點有多遠、哪裡是角色和水。
// 所以滑鼠移過去的時候，遠近會錯開、角色和斗篷跟著擺、光照到牠們身上、水面起漣漪。
import * as THREE from "./vendor/three.module.min.js";

// 每一格：[從第幾秒開始, 光的顏色, 直式畫面要看哪裡（從哪裡移到哪裡，0 是正中間）]
const JADE = [0.12, 1, 0.48], WARM = [1, 0.66, 0.34], RED = [1, 0.20, 0.10], GOLD = [1, 0.80, 0.48];
const SHOTS = [
  [0, JADE, 0.04, 0.02], [2.6, JADE, 0.02, 0.02], [4, JADE, -0.28, -0.22], [5.5, JADE, -0.10, -0.04], [7.5, JADE, 0.08, 0.14], [8.9, JADE, -0.20, -0.29], [10.2, JADE, 0.06, -0.12], [11.1, JADE, 0.02, 0.04],
  [12.6, JADE, 0.04, 0], [14.7, JADE, 0, 0], [15.9, JADE, -0.24, -0.15], [19.5, WARM, -0.32, 0.33], [21.3, JADE, 0.03, 0.03], [22.5, RED, 0.02, -0.02], [24, JADE, -0.16, 0.27], [26, GOLD, 0.12, 0.12], [28.2, GOLD, 0, 0],
];
// 過場放慢：換場前後那一小段用兩倍時間演。[原本從第幾秒, 到第幾秒, 多出幾秒]；下面所有時間都先照原本的寫，再換算成影片裡的時間
const SLOW = [[5.21, 5.5, 7], [5.5, 5.83, 8], [10.68, 11.1, 10], [11.1, 11.6, 12], [15.48, 15.9, 10], [15.9, 16.4, 12], [19.21, 19.5, 7], [19.5, 19.83, 8], [20.88, 21.3, 10], [21.3, 21.59, 7], [22.125, 22.5, 9], [22.5, 22.917, 10], [27.74, 28.2, 11], [28.2, 28.78, 14]];
const late = (t) => SLOW.reduce((s, [a, b, n]) => s + (n / 24) * Math.min(1, Math.max(0, (t - a) / (b - a))), t);
SHOTS.forEach((s) => { s[0] = late(s[0]); });
const END = late(31), FIGHT = [[late(19.5), late(21.3), 0, -0.24, 0.16], [late(28.2), END, 1, 0.05, 0.05]];   // 選「戰鬥」的時候，跟主線不一樣的兩段
const LEAD = late(19.5) - 2.5;                                                         // 戰鬥線那支影片從這裡開始（前 2.5 秒跟主線一模一樣），之後一路播到結局
const T = { say: 0.7, ask: late(17.2), done: late(19.4) }, HOLD = 4.2;                // HOLD：演完停在最後一幕多久，再從頭來
const NAMES = ["血刃刺客", "鏡狐", "獵岩", "狂刃"];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export function createEnigma(renderer) {
  const film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const pic = () => Object.assign(new THREE.Texture(), { colorSpace: THREE.NoColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const cover = pic(), last = pic(), reel = pic(), other = pic();         // 還沒開始時的畫面、最後一幕、影片、另一條路線
  const stage = new THREE.Scene(), flat = new THREE.Camera();
  let order = 0;
  const soft = { transparent: true, depthTest: false, depthWrite: false };
  const put = (geo, mat) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial(mat)); m.frustumCulled = false; m.renderOrder = order++; stage.add(m); return m; };

  const lab = { pic: { value: cover }, crop: { value: new THREE.Vector2(0.5, 1) }, asp: { value: 1.6 }, move: { value: new THREE.Vector2() }, sway: { value: 0 }, hand: { value: new THREE.Vector3(0.5, 0.5, 0) }, tint: { value: new THREE.Vector3(...JADE) }, ring: { value: new THREE.Vector3(0, 0, 99) }, time: { value: 0 }, dim: { value: 0 } };
  put(new THREE.PlaneGeometry(2, 2), { depthTest: false, depthWrite: false, uniforms: lab, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `uniform sampler2D pic; uniform vec2 crop, move; uniform vec3 hand, tint, ring; uniform float asp, sway, time, dim; varying vec2 vUv;
      vec2 full(vec2 p){ p = clamp(p, .002, .998); return vec2(crop.x + (p.x - .5) * crop.y, p.y); }
      vec3 color(vec2 p){ vec2 q = full(p); return pow(texture2D(pic, vec2(q.x, (1. + 2. * clamp(q.y, .0015, .999)) / 3.)).rgb, vec3(2.2)); }
      float far(vec2 p){ vec2 q = full(p); return texture2D(pic, vec2(clamp(q.x, .002, .998) * .5, clamp(q.y, .003, .996) / 3.)).r; }          // 0 最遠、1 最近
      float who(vec2 p){ vec2 q = full(p); return texture2D(pic, vec2(.5 + clamp(q.x, .002, .998) * .5, clamp(q.y, .003, .996) / 3.)).r; }     // 1 是角色、不到一半是水
      vec2 calmAt(vec2 p){ vec2 s = vec2(far(p), who(p)) * 2.; float w = 2.; for (int k = 0; k < 10; k++) { float a = float(k) * .6283, q = k % 2 == 0 ? .011 : .021; vec2 o = p + vec2(cos(a), sin(a) * asp) * q; s += vec2(far(o), who(o)); w += 1.; } return s / w; }      // 先抹柔再位移，邊緣才不會被扯歪
      void main(){
        vec2 base = .5 + (vUv - .5) * .962, p = base;
        if (abs(move.x) + abs(move.y) + abs(sway) > 2e-5) for (int i = 0; i < 3; i++) { vec2 f = calmAt(p);      // 滑鼠沒動就不用算
          p = base - move * (f.x - .42) - vec2(sway * smoothstep(.45, .95, f.y) * smoothstep(-.1, 1., p.y), 0.); }
        float d = far(p), w = who(p), body = smoothstep(.6, .95, w), water = smoothstep(.2, .4, w) * (1. - smoothstep(.5, .62, w));
        vec2 v = (vUv - ring.xy) * vec2(asp, 2.6); float r = length(v) + 1e-4, k = r - ring.z * .34, wave = water * sin(k * 58.) * exp(-k * k * 90.) * exp(-ring.z * 1.1) * smoothstep(0., .12, ring.z);     // 手指滑過水面
        p += v / r * wave * .012;
        vec3 c = color(p);
        vec2 h = (hand.xy - vUv) * vec2(asp, 1.); float near = exp(-dot(h, h) * 7.) * hand.z, e = .006;
        vec2 g = vec2(who(p + vec2(e, 0.)) - who(p - vec2(e, 0.)), who(p + vec2(0., e * asp)) - who(p - vec2(0., e * asp)));
        float rim = body * clamp(-dot(g, normalize(h + 1e-4)), 0., 1.);
        c += tint * near * (rim * .42 + (1. - body) * (.012 + .024 * (1. - d)) + water * .010) ; c *= 1. + near * (body * .8 + .14) * mix(vec3(1.), tint, .35);
        c += (tint * .5 + .3) * max(wave, 0.) * .10;
        vec3 s3 = pow(max(c, 0.), vec3(1. / 2.2)); s3 += (fract(sin(dot(floor(vUv * vec2(asp, 1.) * 620.) + fract(time * 7.3) * 91., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .030; c = pow(max(s3, 0.), vec3(2.2)); c *= 1. - dim; vec2 q = clamp(min(vUv, 1. - vUv) / .035, 0., 1.); gl_FragColor = vec4(c * smoothstep(0., 1., q.x) * smoothstep(0., 1., q.y), 1.);
      }` });

  // ── 字：小小的，像字幕 ──
  const FONT = `"Noto Serif TC","Songti TC","PMingLiU",serif`, frameAsp = { value: 1.6 }, textK = { value: 1 };
  function words(text, size, upright) {                                     // size：字高佔畫面的幾分之幾
    const letters = [...text], gap = 1.42, w = upright ? 2 : letters.length * gap + 1, h = upright ? letters.length * gap + 1 : 2.4, PX = 96, cv = document.createElement("canvas"); cv.width = Math.round(w * PX); cv.height = Math.round(h * PX);
    const t = Object.assign(new THREE.CanvasTexture(cv), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4, premultiplyAlpha: false }), u = { tex: { value: t }, at: { value: new THREE.Vector3() }, size: { value: new THREE.Vector2(w * size, h * size) }, asp: frameAsp, k: textK, show: { value: 0 }, lit: { value: 1 }, line: { value: 0 }, upright: { value: upright ? 1 : 0 } };
    const m = put(new THREE.PlaneGeometry(1, 1), { ...soft, uniforms: u, vertexShader: `uniform vec3 at; uniform vec2 size; uniform float asp, k; varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(at.xy + position.xy * size * k * 2. / vec2(asp, 1.), 0., 1.); }`,
      fragmentShader: `uniform sampler2D tex; uniform float show, lit, line, upright; varying vec2 vUv;
        void main(){ float k = mix(vUv.x, 1. - vUv.y, upright), on = smoothstep(k, k + .35, show * 1.35), a = texture2D(tex, vUv, -.4).a * on * mix(.42, 1., lit), s = textureLod(tex, vUv, 4.).a * on;
          float u = smoothstep(.02, .006, abs(vUv.y - .14)) * smoothstep(line * .3, line * .3 - .03, abs(vUv.x - .5)) * step(.01, line); a = max(a, u); float b = max(a, s * .5); gl_FragColor = vec4(vec3(.86, .9, .84) * a / max(b, .001), b); }` });
    const paint = () => { const g = cv.getContext("2d"); g.setTransform(PX, 0, 0, PX, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `400 ${PX}px ${FONT}`; g.setTransform(1, 0, 0, 1, 0, 0); letters.forEach((ch, i) => (upright ? g.fillText(ch, (w / 2) * PX, (0.5 + gap * (i + 0.5)) * PX) : g.fillText(ch, (0.5 + gap * (i + 0.5)) * PX, (h / 2) * PX)));      /* 用真正的字級畫：字級 1px 時 Safari 會把字擺歪 */ t.needsUpdate = true; };
    paint(); return { u, m, paint };
  }
  const voice = [words("時機到了……", 0.034), words("該醒來了。", 0.034)], names = NAMES.map((n) => words(n, 0.03, true)), fight = words("戰鬥", 0.042), talk = words("說服", 0.042), script = [...voice, ...names, fight, talk];

  // ── 聲音的時間表（both：兩條路線都有；0 戰鬥、1 說服） ──
  const score = [], cue = (t, name, force = 1, at = 0, way = "both") => score.push({ t: late(t), name, force, at, way });
  cue(0.3, "gem", 1, 0); cue(1.5, "gem", 0.7, 0); cue(2.65, "seal", 1, 0.2); cue(2.95, "wake", 1, 0); cue(4.2, "glint", 0.6, 0.1); cue(5.6, "come", 0.7, 0.2); cue(6.6, "heart", 1, 0.2); cue(7.75, "come", 1, 0.4); cue(8.35, "glint", 1, 0.4);
  cue(8.86, "slash", 1, 0.2); cue(9.04, "block", 1, -0.3); cue(9.06, "hit", 0.8, -0.3); cue(10.2, "seal", 0.8, -0.3); cue(10.3, "throw", 1, 0.3); cue(11.22, "drop", 1, 0.1); cue(12.7, "heart", 0.7, 0); cue(14.0, "glint", 0.6, 0); cue(14.75, "drop", 0.9, 0);
  cue(16.15, "come", 0.8, 0.5); cue(17.2, "ask", 1, 0.2); cue(19.4, "chosen", 1, 0.2); cue(19.8, "slash", 1, 0.3, 0); cue(20.24, "hit", 1.1, 0.4, 0);
  cue(21.4, "heart", 1.1, 0); cue(22.05, "heart", 1.3, 0); cue(22.6, "come", 1.6, 0.3); cue(22.95, "slash", 1.1, 0.3); cue(24.45, "seal", 1.2, 0); cue(24.52, "hit", 1.3, 0.2); cue(26.1, "dawn", 1, 0);

  // ── 影片：整支先抓下來再播，換路線的時候才不會頓 ──
  let wake = 0, W = 0, over = 0, tall = false, on = null, pick = 1, ally = 1, loop = 0, open = 0, mid = 0, lastRing = -9, seen = -1, spot = null, busy = false, tries = 0, again = 0, live = false;
  const roll = (src) => {
    const v = document.createElement("video"); v.muted = v.defaultMuted = true; v.playsInline = true; v.preload = "auto"; v.setAttribute("playsinline", ""); v.at = 0;
    const tick = (ms, info) => { v.at = info.mediaTime; v.fresh = true; v.show = Math.min(info.expectedDisplayTime || ms, ms + 20); v.requestVideoFrameCallback(tick); };
    v.show = 0; if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick);
    v.good = false; v.load_ = () => fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => new Promise((ok) => { v.onloadeddata = () => { v.width = v.videoWidth; v.height = v.videoHeight; v.good = true; ok(); }; v.onerror = () => { v.bad = true; ok(); }; v.src = URL.createObjectURL(b); v.load(); })).catch(() => {});
    return v;
  };
  const main = roll("exhibit/img/film/enigma.mp4?v=57"), side = roll("exhibit/img/film/enigma-b.mp4?v=58"); reel.image = main; other.image = side;
  let lead = main;                                                         // 現在看的是哪一支
  // 網路斷一下、抓不到的時候，隔一會兒自己再抓（2、4、8… 最久 30 秒一次）；檔案本身放不出來就不再試
  const fetchAll = () => {
    if (busy || performance.now() < again) return;
    const v = [main, side].find((x) => !x.good && !x.bad); if (!v) return;
    busy = true; v.load_().then(() => { busy = false; if (v.good || v.bad) tries = 0; else again = performance.now() + Math.min(2000 * 2 ** tries++, 30000); });
  };
  const now = (v) => (v.requestVideoFrameCallback ? v.at : v.currentTime);
  const play = (v) => { if (v.good && v.paused && !v.ended) v.play().catch(() => {}); }, stop = (v) => { if (!v.paused) v.pause(); };
  let idle = 0; const rest = () => { stop(main); stop(side); live = false; };           // 沒有人在看就停下來

  const hand = { x: 0, y: 0, vx: 0, vy: 0, on: 0, lag: 0, vl: 0 };
  function feel(dt, q) {                                                   // 跟著滑鼠：有重量，慢半拍，停了會晃一下才定住
    const tx = q ? q[0] : 0, ty = q ? q[1] : 0, n = Math.ceil(dt / 0.012), h = dt / n;
    for (let i = 0; i < n; i++) {
      hand.vx += ((tx - hand.x) * 46 - hand.vx * 10.5) * h; hand.vy += ((ty - hand.y) * 46 - hand.vy * 10.5) * h; hand.x += hand.vx * h; hand.y += hand.vy * h;
      hand.vl += ((hand.x - hand.lag) * 30 - hand.vl * 4.6) * h; hand.lag += hand.vl * h;                 // 斗篷比身體更慢
    }
    hand.on += ((q ? 1 : 0) - hand.on) * Math.min(1, dt * 5);
    lab.move.value.set(clamp(hand.x, -1.2, 1.2) * 0.015, clamp(hand.y, -1.2, 1.2) * 0.010); lab.sway.value = clamp(hand.lag - hand.x, -0.9, 0.9) * 0.013; lab.hand.value.set(hand.x * 0.5 + 0.5, hand.y * 0.5 + 0.5, hand.on);
  }
  const at = (t) => { let i = SHOTS.length - 1; while (i && t < SHOTS[i][0] - 0.004) i--; return i; };
  const branch = (t) => (ally ? null : FIGHT.find(([a, b]) => t >= a - 0.004 && t < b - 0.004 || (b === END && t >= a)) || null);

  function paintText() {
    const X = tall ? 0.8 : 0.86, say = (o, x, y, a, b, lit = 1) => { const e = 1 - smooth(b, b + 0.4, W); o.m.visible = live && !over && W > a && e > 0; o.u.at.value.set(x, y, 0); o.u.show.value = smooth(a, a + 0.7, W) * e; o.u.lit.value = lit; };
    say(voice[0], tall ? -0.16 : -0.13, tall ? -0.7 : -0.8, T.say, 2.5); say(voice[1], tall ? 0.2 : 0.15, tall ? -0.8 : -0.88, T.say + 0.8, 2.7);
    say(names[0], X, tall ? 0.45 : 0.45, late(7.7), late(8.5)); say(names[1], tall ? 0.72 : 0.42, tall ? -0.4 : -0.4, late(13.5), late(14.3)); say(names[2], tall ? 0.8 : -0.02, 0.45, late(16.3), late(18.9)); say(names[3], X, tall ? 0.45 : -0.45, late(22.75), late(23.6));
    const cx = tall ? 0 : 0, dx = tall ? 0.4 : 0.2, cy = tall ? -0.8 : -0.78; say(fight, cx - dx, cy, T.ask, T.done + (pick ? -0.1 : 0.1), 1 - pick); say(talk, cx + dx, cy, T.ask + 0.12, T.done + (pick ? 0.1 : -0.1), pick);
    const l = W > T.ask + 0.4 ? 1 : 0; fight.u.line.value += ((1 - pick) * l - fight.u.line.value) * 0.22; talk.u.line.value += (pick * l - talk.u.line.value) * 0.22; mid = cx;
  }
  function draw() {
    const b = live ? branch(W) : null, use = !live ? (W >= END ? last : cover) : lead === side ? other : reel;
    lab.pic.value = use; if (live) use.needsUpdate = true;
    const i = live ? at(W) : W >= END ? SHOTS.length - 1 : 2, s = SHOTS[i], t1 = i + 1 < SHOTS.length ? SHOTS[i + 1][0] : END, u = live ? smooth(s[0], t1, W) : 0.5, tint = b && b[2] === 0 ? JADE : s[1];
    lab.tint.value.set(...tint); lab.crop.value.set(tall ? clamp(0.5 + mix(b ? b[3] : s[2], b ? b[4] : s[3], u) / 1.6, 0.25, 0.75) : 0.5, tall ? 0.5 : 1);
    paintText(); renderer.setRenderTarget(film); renderer.render(stage, flat); renderer.setRenderTarget(null);
  }
  const get = (t, src) => new Promise((ok) => { const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; ok(); }; img.onerror = ok; img.src = src; });
  const start = () => { W = 0; over = 0; lead = main; stop(side); side.playbackRate = 1; main.at = side.at = 0; if (main.good) main.currentTime = 0; if (side.good) side.currentTime = 0; };
  // 選擇的時候，戰鬥線先在背後跟著播、對到同一張；選定了就換過去，那一刻兩支畫面一樣，看不出來
  function pair() {
    if (lead === side || !side.good) { if (W >= T.done && lead === main) ally = 1; return; }
    if (W < LEAD + 0.08 || (W >= T.done && ally)) { stop(side); return; }
    play(side); const off = now(side) - (W - LEAD);
    if (Math.abs(off) > 0.3 && !side.seeking) side.currentTime = W - LEAD + 0.06;
    side.playbackRate = Math.abs(off) < 0.02 ? 1 : clamp(1 - off * 1.5, 0.8, 1.25);
    if (W >= T.done && (Math.abs(off) < 0.05 || W > late(19.5) - 0.03)) { lead = side; side.playbackRate = 1; stop(main); }
  }

  return {
    texture: film.texture, end: END, point: null,                           // point：滑鼠在投影畫面的哪裡（-1 到 1）
    ready: Promise.all([get(cover, "exhibit/img/film/cover.webp?v=55"), get(last, "exhibit/img/film/last.webp?v=55"), document.fonts.load(`400 40px "Noto Serif TC"`, "時機到了……該醒來了。戰鬥說服" + NAMES.join("")).then(() => script.forEach((o) => o.paint()), () => {})])
      .then(() => { for (const t of [cover, last, ...script.map((o) => o.u.tex.value)]) if (t.image) renderer.initTexture(t); draw(); }),
    get wake() { return wake; }, get pick() { return pick; }, get at() { return W; }, get playing() { return live; },
    // 短片正在演：該換下一張了嗎（true／false）；其他時候是 undefined，照平常的節奏。
    // 通知有時會提早一格到，一收到就換會忽快忽慢；影片會說這張該在什麼時候出現（show），照那個時間換，每張停的時間才平均
    due(ms) {
      if (!live || over || !lead.requestVideoFrameCallback || lead.paused || lead.ended) return undefined;
      return !!lead.fresh && ms >= lead.show - 4;
    },
    near() { fetchAll(); },                                                // 快輪到這一件了，先把影片抓下來（不看的人就不用下載）
    set on(f) { on = f; },
    fit(t) { tall = t; const w = tall ? 1120 : 1600, h = tall ? 1400 : 1000;      // 影片本身是 1440 寬，再大只是多費力
      film.setSize(w, h); frameAsp.value = lab.asp.value = w / h; textK.value = tall ? 1.12 : 1; draw(); },
    step(dt) {
      main.fresh = side.fresh = false;
      wake += dt; fetchAll(); clearTimeout(idle); idle = setTimeout(rest, 400);
      const q = this.point; feel(dt, q); lab.time.value = wake;
      if (q && Math.hypot(q[0] - (spot ? spot[0] : 9), q[1] - (spot ? spot[1] : 9)) > 0.06 && wake - lastRing > 0.7) { lastRing = wake; spot = [q[0], q[1]]; lab.ring.value.set(q[0] * 0.5 + 0.5, q[1] * 0.5 + 0.5, 0); }
      lab.ring.value.z = wake - lastRing;
      // 先停在封面，收暗，再從頭開始演；演完停一下，換另一條路線再來一次
      if (!live) {
        open = main.good && wake > 0.6 ? open + dt : 0; if (W === 0) lab.dim.value = smooth(0, 0.7, open);
        if (open > 0.75 || (W > 0 && main.good)) { live = true; play(main); lab.dim.value = 0; if (!W) start(); }
      } else {
        play(lead); const was = W; let t = now(lead) + (lead === side ? LEAD : 0); if (lead.ended || t > END - 0.06) { over += dt; t = END; } W = Math.max(t, over ? END : 0, lead === side ? was : 0);
        if (!over && Math.abs(W - was) < 1 && on) for (const s of score) if (s.t > was && s.t <= W && (s.way === "both" || s.way === ally)) on(s.name, s.name === "chosen" ? pick : s.force, s.at);
        if (q && W > T.ask - 0.5 && W < T.done) { const p = q[0] > mid ? 1 : 0; if (p !== pick) { pick = p; if (on && W > T.ask) on("turn", p, p ? 0.6 : 0.1); } }
        if (W < T.done) ally = pick;
        if (!over) pair();
        lab.dim.value = over ? smooth(HOLD - 0.9, HOLD, over) : 0;
        if (over > HOLD) { loop++; pick = ally = loop % 2 ? 0 : 1; start(); play(main); }
      }
      const now_ = (live ? at(W) + (branch(W) ? 50 : 0) : -1); this.cut = now_ !== seen || (live && !over && SHOTS.some((s) => W > s[0] - 0.09 && W < s[0] + 0.09)); seen = now_;        // 換鏡頭前後：請投影機不要疊圖，免得上一格留下殘影（影片的畫面有時比時間早到一張）
      draw();
    },
    set(t) { if (t === wake) return; wake = t; rest(); clearTimeout(idle); open = 0; loop = 0; pick = ally = 1; lastRing = -9; spot = null; start(); W = t >= END ? END : 0; lab.dim.value = 0; Object.assign(hand, { x: 0, y: 0, vx: 0, vy: 0, on: 0, lag: 0, vl: 0 }); feel(0.001, null); fight.u.line.value = talk.u.line.value = 0; draw(); },
  };
}
