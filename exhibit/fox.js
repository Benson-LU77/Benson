// 投影機裡那張會動的竹狐：站到對的位置，牠才醒過來。
// 有人問了一句話，牠第一版答錯，再一版一版改對：正名、刪掉捏造的、逐項檢查、排好順序，最後才是真正上線的那段開場白。
// 所有的字都來自作品頁和實際介面。
import * as THREE from "./vendor/three.module.min.js";

const PX = [624, 1118];                           // fox-body.webp 的座標（以原圖的像素算）
const ASK = "我想知道梅竹賽的歷史";
const HELLO = ["哈囉，我是你的", "梅竹熱血應援夥伴竹狐～"];
const ROWS = ["梅竹賽到底在幹嘛", "今年有哪些亮點、活動、紀念品", "要怎麼買票、入場、看比賽"];
const RULES = ["Basic Structure", "Naming Consistency", "Retrieval Control", "Execution Guard", "Progression Rules"];
const T = { open: 0.5, ask: 1.5, think: 2.7, v1: 3.9, strike: 5.4, v2: 6.3, rows: 7.7, cut: 9.5, check: 11.1, sort: 13, tell: 14.1, glad: 16.4 };
const AGE = [T.v1, T.v2, T.cut, T.check, T.sort];  // 五個版本各從幾秒開始
const END = 19;
const DPI = 128, SIZE = [9, 6.1];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const out = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const spring = (t) => (t <= 0 ? 0 : 1 - Math.exp(-7.5 * t) * Math.cos(12.5 * t));
const bump = (a, b, v, f = 0.25) => smooth(a, a + f, v) * (1 - smooth(b - f, b, v));

const COMMON = /* glsl */ `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  uniform vec4 lamp; uniform float up;                                      // 燈照著哪裡、開多亮
  vec3 key(vec3 p, vec3 n){
    vec3 l = normalize(vec3(lamp.xy + vec2(-7., 9.), 13.) - p); vec2 d = (p.xy - lamp.xy) / vec2(lamp.w, 1.);
    return vec3(1.08, 1., .9) * max(dot(n, l), 0.) * (.12 + 1.25 * exp(-dot(d, d) / (lamp.z * lamp.z))) * mix(.62, 1., up);
  }`;

export function createFox(renderer) {
  const film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const pic = (color) => Object.assign(new THREE.Texture(), { colorSpace: color ? THREE.SRGBColorSpace : THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, premultiplyAlpha: false });
  const skin = pic(true), relief = pic(false);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 1, 200);
  const all = { lamp: { value: new THREE.Vector4(0, 0, 8, 1.2) }, up: { value: 0 } };
  const soft = { transparent: true, depthTest: false, depthWrite: false };
  let order = 0;
  const put = (geo, mat) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial(mat)); m.frustumCulled = false; m.renderOrder = order++; scene.add(m); return m; };

  // ── 背景：校色的藍，後面一個剪紙的圓 ──
  const disc = { value: new THREE.Vector3(0, 0, 5) };
  put(new THREE.PlaneGeometry(80, 60), {
    depthTest: false, depthWrite: false, uniforms: { ...all, disc },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragmentShader: COMMON + `varying vec3 vP; uniform vec3 disc;
      void main(){
        vec2 p = vP.xy, c = p - disc.xy; float d = length(c) - disc.z, w = fwidth(d);
        float grain = noise(p * 38.) * .5 + noise(p * vec2(3., 60.)) * .25 + noise(p * vec2(60., 3.)) * .25;
        vec3 n = normalize(vec3((noise(p * 14.) - noise(p * 14. + .2)) * .22, (noise(p * 14. + 5.) - noise(p * 14. + 5.2)) * .22, 1.));
        vec3 back = vec3(.013, .034, .16), face = vec3(.045, .125, .47);
        float s = length(p - disc.xy - vec2(.16, -.26)) - disc.z;
        back *= 1. - .6 * smoothstep(.75, -.25, s);                         // 圓片落在後牆上的影子
        float rim = smoothstep(-.09, -.01, d); vec3 m = normalize(vec3(normalize(c + 1e-4) * rim * .9, 1.));
        vec3 col = mix(back * key(vP, n), face * key(vP, normalize(n + m - vec3(0., 0., 1.))), smoothstep(w, -w, d));
        gl_FragColor = vec4(col * (.88 + .24 * grain), 1.);
      }`,
  });

  // ── 竹狐：一張圖，但頭、耳朵、眼睛、嘴、身體分開動 ──
  const fox = {
    ...all, skin: { value: skin }, relief: { value: relief }, spot: { value: new THREE.Vector4(0, 0, 1, 0) },
    ears: { value: new THREE.Vector2() }, head: { value: new THREE.Vector4() }, turn: { value: new THREE.Vector2() }, body: { value: new THREE.Vector3() },
    gaze: { value: new THREE.Vector2() }, lids: { value: new THREE.Vector2(1, 0) }, mouth: { value: 0 }, grin: { value: 0 },
  };
  const BONES = /* glsl */ `
    uniform vec4 spot, head; uniform vec2 ears, turn; uniform vec3 body; varying vec2 vPx, vUv; varying vec3 vP;
    vec2 spin(vec2 p, vec2 c, float a){ float k = cos(a), s = sin(a); p -= c; return vec2(k * p.x - s * p.y, s * p.x + k * p.y) + c; }
    vec2 bones(vec2 p){
      float ear = 1. - smoothstep(48., 160., p.y);
      if (p.x < 330.) p = spin(p, vec2(238., 165.), -ears.x * ear); else p = spin(p, vec2(438., 160.), ears.y * ear);
      float brow = exp(-pow((p.y - 178.) / 15., 2.)); p.y -= body.z * 9. * brow;
      float h = 1. - smoothstep(395., 500., p.y); vec2 q = (p - vec2(300., 285.)) / vec2(250., 235.);
      float dome = max(1. - dot(q, q), 0.);                                  // 臉的中間離人比較近，轉頭時移得比較多
      p += turn * vec2(26., 18.) * dome * h;
      p = mix(p, spin(p, vec2(318., 480.), head.z) + head.xy, h);
      float chest = smoothstep(440., 760., p.y) * (1. - smoothstep(900., 1118., p.y));
      p.x += (p.x - 318.) * body.x * .02 * chest; p.y -= body.x * 5. * (1. - smoothstep(500., 1118., p.y));
      p = mix(p, spin(p, vec2(318., 1118.), body.y), 1.);
      return p;
    }
    vec3 stand(vec2 p){ return vec3((p - vec2(312., 0.)) * vec2(1., -1.) * spot.z / 624. + spot.xy, 0.); }`;
  const cloth = new THREE.PlaneGeometry(1, 1, 52, 92);
  const lay = (after) => BONES + `void main(){ vUv = uv; vPx = vec2(uv.x * ${PX[0]}., (1. - uv.y) * ${PX[1]}.); vP = stand(bones(vPx)); ${after} gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
  put(cloth, {
    ...soft, uniforms: fox, vertexShader: lay("vP += vec3(.55, -.75, .02); vP.xy += (vP.xy - spot.xy) * .015;"),
    fragmentShader: `uniform sampler2D skin; uniform float up; varying vec2 vUv;
      void main(){ float a = 0.; for (int i = 0; i < 8; i++) { float k = float(i) * .785; a += textureLod(skin, clamp(vUv + vec2(cos(k), sin(k)) * vec2(.022, .0125), .002, .998), 5.).a; } a /= 8.;
        gl_FragColor = vec4(0., .004, .03, a * .62); }`,
  });
  put(cloth, {
    ...soft, uniforms: fox, vertexShader: lay("vP.z = 1.4;"),
    fragmentShader: COMMON + `uniform sampler2D skin, relief; uniform vec2 gaze, lids; uniform float mouth, grin; varying vec2 vUv, vPx; varying vec3 vP;
      float lip(float x){                                                    // 嘴線的高度
        float d = abs(x - 232.); bool left = x < 232.; float u = d / (left ? 72. : 118.);
        float calm = 337. + (left ? 52. * (1. - exp(-d / 36.)) : 47. * (1. - exp(-d / 58.)));
        float glad = u < .42 ? 338. + 27. * (1. - pow(1. - u / .42, 2.)) : 365. - 19. * pow((u - .42) / .58, 2.);
        return mix(calm, glad, grin);
      }
      float oval(vec2 p, vec2 c, vec2 r){ vec2 q = (p - c) / r; float d = length(q) - 1.; return clamp(.5 - d / fwidth(d), 0., 1.); }
      void main(){
        vec4 t = texture2D(skin, vUv, -.6); vec3 m = texture2D(relief, vUv).rgb; if (t.a < .004) discard;
        vec3 c = t.rgb, n = vec3(m.xy * 2. - 1., 0.); n.z = sqrt(max(1. - dot(n.xy, n.xy), .05)); vec2 p = vPx; float px = fwidth(p.y), gloss = 0.;
        // 眼睛
        if (m.b > .004) {
          bool left = p.x < 280.; vec2 e = left ? vec2(196., 254.) : vec2(360., 253.), r = left ? vec2(24.5, 38.) : vec2(28., 39.), g = gaze * vec2(8., 9.);
          vec3 eye = vec3(.92, .885, .78); float iris = oval(p, e + g, r);
          vec3 dark = mix(vec3(.105, .058, .028), vec3(.2, .118, .058), oval(p, e + g + vec2(left ? -3. : 3., 21.), r * vec2(.78, .46)) * (1. - oval(p, e + g + vec2(0., 7.), r * vec2(.62, .62))));
          eye = mix(eye, dark, iris); eye = mix(eye, vec3(.93, .9, .82), oval(p, e + g * .75 + vec2(1., -27.), vec2(8.6, 7.))); eye = mix(eye, vec3(.5, .4, .3), .55 * oval(p, e + g * .8 + vec2(9., 17.), vec2(3.6, 3.2)));
          float top = left ? 206. : 203.; eye *= 1. - .3 * smoothstep(top + 20., top - 4., p.y);                      // 上眼皮的影子
          // 眼皮：lids.x 張開多少、lids.y 笑眼
          float shut = 1. - lids.x, dx = (p.x - e.x) / 34., arc = mix(-11., 15., lids.y) * dx * dx, line = 262. - 10. * lids.y + arc;
          float a = mix(190., line, shut), b = mix(306., line + 1.5, shut), seen = smoothstep(a - px, a + px, p.y) * (1. - smoothstep(b - px, b + px, p.y));
          vec3 fur = vec3(.497, .227, .078) * (1. - .1 * smoothstep(20., 0., abs(p.y - a)) * shut);
          vec3 lid = mix(eye, fur, 1. - seen); float ink = 1. - smoothstep(1.7 - px * .5, 1.7 + px, abs(p.y - a) - .5); lid = mix(lid, vec3(.075, .036, .016), ink * smoothstep(.12, .5, shut));
          c = mix(c, lid, m.b); gloss = m.b * iris * seen; n = normalize(mix(n, vec3(0., 0., 1.), m.b * .6));
        }
        // 嘴：平常是原本那條線，開心時兩邊彎上去；張口時下緣是圓的
        if (p.y > 325. && p.y < 415. && p.x > 135. && p.x < 430.) {
          float y = lip(p.x), slope = lip(p.x + .5) - lip(p.x - .5), far = p.x < 232. ? (232. - p.x) / mix(84., 66., grin) : (p.x - 232.) / mix(178., 112., grin);
          float a = lip(202.), b = lip(281.), k = (p.x - 202.) / 79., q = k * 2. - 1.;
          float low = mix(y, mix(a, b, clamp(k, 0., 1.)) + mouth * 25. * pow(max(1. - q * q, 0.), .62), smoothstep(0., .4, mouth)), inside = step(abs(q), 1.);
          vec3 ink = vec3(.2, .095, .06);
          if (mouth > .01) {
            float hole = smoothstep(y - px, y + px, p.y) * (1. - smoothstep(low - px, low + px, p.y)) * inside;
            float t2 = length((p - vec2(243., a + mouth * 27.)) / vec2(25., 14.)) - 1.;
            vec3 deep = mix(vec3(.15, .035, .03), vec3(.47, .15, .12), smoothstep(.12, -.12, t2));
            c = mix(c, deep, hole);
            c = mix(c, ink, .6 * inside * smoothstep(.05, .3, mouth) * (1. - smoothstep(.7, 1.5 + px, abs(p.y - low) * (1. - .55 * q * q))));
          }
          float d = abs(p.y - y) / sqrt(1. + slope * slope), w = mix(1.5, .5, smoothstep(.45, 1., far));
          c = mix(c, ink, .78 * (1. - smoothstep(w - px * .5, w + px, d)) * (1. - smoothstep(.8, 1.02, far)));
        }
        n = normalize(n + vec3(noise(p * .42) - noise(p * .42 + .5), noise(p * .42 + 9.) - noise(p * .42 + 9.5), 0.) * .1);
        vec3 l = key(vP, n) + vec3(.05, .085, .2) * (.55 + .45 * n.y) + vec3(.1, .2, .62) * pow(clamp(1. - n.z, 0., 1.), 2.2) * (.35 + .65 * smoothstep(-.3, .8, n.x)) * mix(.5, 1., up);
        c = c * l * (.95 + .1 * noise(p * .9)); c += gloss * vec3(.5) * pow(max(dot(n, normalize(vec3(-.35, .5, .8))), 0.), 60.);
        c *= mix(.5, 1., smoothstep(1118., 760., p.y));
        gl_FragColor = vec4(clamp(c, 0., 4.), t.a);
      }`,
  });

  // ── 對話框：厚一點的卡片，字畫在上面 ──
  function card(w, h, r, tone, tail) {
    const cv = document.createElement("canvas"); cv.width = Math.round(w * DPI); cv.height = Math.round(h * DPI);
    const t = Object.assign(new THREE.CanvasTexture(cv), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, premultiplyAlpha: false });
    const u = { ...all, words: { value: t }, hw: { value: new THREE.Vector3(w / 2, h / 2, r) }, tone: { value: new THREE.Vector3(...tone) }, place: { value: new THREE.Vector4(0, 0, 1, 0) }, tail: { value: new THREE.Vector4(...tail) }, show: { value: 0 } };
    const m = put(new THREE.PlaneGeometry(1, 1), {
      ...soft, uniforms: u,
      vertexShader: `uniform vec3 hw; uniform vec4 place; varying vec2 vQ; varying vec3 vP;
        void main(){ vQ = position.xy * 2. * (hw.xy + 1.7); float c = cos(place.w), s = sin(place.w); vec2 q = vQ * place.z; vP = vec3(vec2(c * q.x - s * q.y, s * q.x + c * q.y) + place.xy, 2.4); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: COMMON + `uniform sampler2D words; uniform vec3 hw, tone; uniform vec4 tail; uniform float show; varying vec2 vQ; varying vec3 vP;
        float seg(vec2 p, vec2 a, vec2 b){ vec2 e = b - a; float h = clamp(dot(p - a, e) / dot(e, e), 0., 1.); return length(p - a - e * h) - mix(.42, .05, h); }
        float shape(vec2 p){ vec2 q = abs(p) - hw.xy + hw.z; float b = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - hw.z, t = seg(p, tail.xy, tail.zw), k = clamp(.5 + .5 * (t - b) / .3, 0., 1.); return mix(t, b, k) - .3 * k * (1. - k); }
        void main(){
          float d = shape(vQ), w = fwidth(d), in_ = clamp(.5 - d / w, 0., 1.);
          vec2 g = vec2(shape(vQ + vec2(.02, 0.)) - d, shape(vQ + vec2(0., .02)) - d) / .02; float edge = smoothstep(-.16, -.0, d);
          vec3 n = normalize(vec3(g * edge * 1.1 + vec2(noise(vQ * 9.) - .5, noise(vQ * 9. + 4.) - .5) * .03, 1.));
          vec4 t = texture2D(words, vQ / hw.xy * .5 + .5, -.7); t.a *= step(max(abs(vQ.x) - hw.x, abs(vQ.y) - hw.y), 0.);
          vec3 c = mix(tone * (.97 + .05 * noise(vQ * 40.)), t.rgb, t.a) * (key(vP, n) + vec3(.05, .07, .14));
          float far = shape(vQ - vec2(.42, -.62)), near = shape(vQ - vec2(.07, -.12)), s = .5 * smoothstep(.95, -.75, far) + .32 * smoothstep(.2, -.1, near);
          float a = in_ + (1. - in_) * s; gl_FragColor = vec4(mix(vec3(0., .003, .02), c, in_ / max(a, 1e-4)), a * show);
        }`,
    });
    return { cv, g: cv.getContext("2d"), t, u, m, w, h, stamp: "" };
  }
  const FONT = `"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`, NAVY = "#1c2f78", WARM = "#d2552d", MUTE = "#7f88a6";
  const ask = card(6.7, 1.42, 0.62, [0.62, 0.4, 0.1], [-2.3, -0.4, -3.1, -1.25]);
  const say = card(SIZE[0], SIZE[1], 0.62, [0.74, 0.735, 0.7], [3.9, 0.9, 5.35, 1.35]);
  function pen(c) { const { g, cv } = c; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(DPI, 0, 0, DPI, 0, 0); g.textBaseline = "middle"; g.textAlign = "left"; g.globalAlpha = 1; return g; }
  // 字一律用大字級畫再縮小：字級只有 1px 左右的時候，Safari 會把字的高度取整數，字會往上或往下跳
  const BIG = 100, type = (g, size, weight = 500, family = FONT) => { g.font = `${weight} ${size * BIG}px ${family}`; };
  const ink = (g, s, x, y) => { g.save(); g.translate(x, y); g.scale(1 / BIG, 1 / BIG); g.fillText(s, 0, 0); g.restore(); };
  function writeAsk() { const g = pen(ask); g.fillStyle = "#182250"; type(g, 0.52); g.textAlign = "center"; ink(g, ASK, ask.w / 2, ask.h / 2 + 0.03); ask.t.needsUpdate = true; }

  // 回答的那張卡，隨時間改寫
  const pill = (g, x, y, w, h) => { g.beginPath(); g.roundRect(x, y - h / 2, Math.max(w, h), h, h / 2); };
  function writeSay(W) {
    const g = pen(say), x0 = 0.72, version = AGE.reduce((k, t) => k + (W >= t ? 1 : 0), 0);
    if (W < T.v1) {                                 // 想一下
      const f = 1 - smooth(T.v1 - 0.2, T.v1, W);
      for (let i = 0; i < 3; i++) { const s = Math.max(0, Math.sin((W - T.think) * 7 - i * 0.9)); g.globalAlpha = (0.35 + 0.5 * s) * f; g.fillStyle = NAVY; g.beginPath(); g.arc(x0 + 0.3 + i * 0.62, say.h / 2 - s * 0.16, 0.17, 0, 7); g.fill(); }
      say.t.needsUpdate = true; return;
    }
    // 第幾版
    const age = W - AGE[version - 1], k = out(age / 0.45);
    type(g, 0.34, 600, `Inter,${FONT}`); g.fillStyle = NAVY; g.globalAlpha = k; ink(g, `V${version}`, x0, 0.78 + (1 - k) * 0.2);
    type(g, 0.34, 400, `Inter,${FONT}`); g.fillStyle = MUTE; ink(g, RULES[version - 1], x0 + 0.72, 0.78 + (1 - k) * 0.2);
    for (let i = 0; i < 5; i++) { const on = out((W - AGE[i]) / 0.4); g.globalAlpha = 1; g.fillStyle = "#c3c6cf"; pill(g, say.w - x0 - 2.15 + i * 0.45, 0.78, 0.35, 0.085); g.fill(); if (on > 0) { g.fillStyle = NAVY; pill(g, say.w - x0 - 2.15 + i * 0.45, 0.78, 0.35 * on, 0.085); g.fill(); } }

    // 第一句：我們清大 → 我們交大 → 真正的開場白
    const go = smooth(T.sort + 0.1, T.sort + 0.6, W), lift = smooth(T.rows - 0.25, T.rows + 0.45, W), size = mix(1.42, 0.98, lift), y = mix(3.35, 1.98, lift) - go * 0.3;
    if (go < 1) {
      g.save(); g.globalAlpha = 1 - go; type(g, size, 600); const n = Math.floor(clamp((W - T.v1) / 0.17, 0, 4)), word = "我們清大", cw = size * 1.02;
      const wrong = smooth(T.strike - 0.25, T.strike, W), swap = smooth(T.v2, T.v2 + 0.42, W), calmed = smooth(T.v2 + 1.1, T.v2 + 1.8, W);
      for (let i = 0; i < n; i++) {
        const x = x0 + i * cw;
        if (i !== 2) { g.fillStyle = i === 3 && wrong ? blend(NAVY, WARM, wrong * (1 - swap)) : NAVY; ink(g, word[i], x, y); continue; }
        // 清退場、交進場：各自輕輕上移、整個字淡掉，不用框去切它
        const away = smooth(T.v2, T.v2 + 0.26, W), come = smooth(T.v2 + 0.14, T.v2 + 0.5, W);
        if (away < 1) { g.globalAlpha = (1 - go) * (1 - away); g.fillStyle = blend(NAVY, WARM, wrong); ink(g, "清", x, y - away * size * 0.22); }
        if (come > 0) { g.globalAlpha = (1 - go) * come; g.fillStyle = blend("#2f62e8", NAVY, calmed); ink(g, "交", x, y + (1 - come) * size * 0.22); }
        g.globalAlpha = 1 - go;
      }
      const s = out((W - T.strike) / 0.32) * (1 - smooth(T.v2 - 0.05, T.v2 + 0.2, W)), r = out((W - T.strike) / 0.32);
      if (s > 0) { g.globalAlpha = s; g.strokeStyle = WARM; g.lineWidth = 0.11; g.lineCap = "round"; g.beginPath(); g.moveTo(x0 + 2 * cw - 0.1, y + 0.1); g.lineTo(x0 + 2 * cw - 0.1 + (2 * cw + 0.12) * r, y + 0.1 - 0.16 * r); g.stroke(); }
      g.restore();
    }
    if (go > 0) {
      type(g, 0.62, 600); g.fillStyle = NAVY; const n = (W - T.sort - 0.4) / 0.045; let k2 = 0;
      HELLO.forEach((l, i) => { let x = x0; for (const ch of l) { g.globalAlpha = clamp(n - k2, 0, 1); ink(g, ch, x, 1.72 + i * 0.86); x += g.measureText(ch).width / BIG; k2++; } });
    }

    // 內容：一開始只是一條一條，順序亂的，還多了一條捏造的
    g.globalAlpha = 1; const top = 3.42, gap = 0.72, sort = (i, a) => smooth(T.sort + i * 0.1, T.sort + 0.75 + i * 0.1, W) * a;
    const items = [[1, 5.6], [-1, 6.7], [2, 4.7], [0, 3.7]], cut = smooth(T.cut, T.cut + 0.5, W), bad = smooth(T.cut - 0.75, T.cut - 0.3, W);
    items.forEach(([id, len], slot) => {
      const born = out((W - T.rows - slot * 0.13) / 0.6); if (born <= 0) return;
      if (id < 0) {
        if (cut >= 1) return; const yy = top + slot * gap; g.save(); g.globalAlpha = 1 - cut; g.translate(cut * 1.6, cut * 0.25); g.rotate(cut * 0.05);
        g.strokeStyle = blend("#b9bfd2", WARM, bad); g.lineWidth = 0.24; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
        for (let q = 0; q <= 60; q++) { const u = (q / 60) * len * born, a = 0.1 * bad * Math.sin(u * 5 + W * 9); q ? g.lineTo(x0 + 0.62 + u, yy + a) : g.moveTo(x0 + 0.62, yy + a); } g.stroke();
        const s = out((W - T.cut + 0.3) / 0.28); if (s > 0) { g.strokeStyle = WARM; g.lineWidth = 0.09; g.beginPath(); g.moveTo(x0 + 0.35, yy + 0.06); g.lineTo(x0 + 0.35 + (len + 0.55) * s, yy - 0.05); g.stroke(); }
        g.restore(); return;
      }
      const packed = slot > 1 ? slot - cut : slot, at = mix(packed, id, sort(id, 1)), hop = Math.sin(Math.PI * sort(id, 1)) * (id - packed) * 0.12, y2 = top + 0.1 + at * gap, x = x0 + 0.62 + hop;
      const tell = smooth(T.tell + id * 0.32, T.tell + 0.6 + id * 0.32, W), tick = spring(W - T.check - packed * 0.36);
      if (tell < 1) { g.save(); g.beginPath(); g.rect(x + len * tell, 0, 20, 10); g.clip(); g.globalAlpha = 1; g.fillStyle = "#b9bfd2"; pill(g, x, y2, len * born, 0.27); g.fill(); g.restore(); }
      if (tell > 0) { g.save(); g.beginPath(); g.rect(x - 0.2, y2 - 0.5, 0.2 + 7.8 * tell, 1); g.clip(); type(g, 0.47, 500); g.fillStyle = "#26315e"; ink(g, ROWS[id], x, y2 + 0.02); g.restore(); }
      if (W > T.check + packed * 0.36) {
        g.save(); g.translate(x0 + 0.17 + hop, y2); g.scale(tick, tick); g.strokeStyle = "#2f62e8"; g.lineWidth = 0.085; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(-0.15, 0.01); g.lineTo(-0.04, 0.12); g.lineTo(0.17, -0.13); g.stroke(); g.restore();
      }
    });
    say.t.needsUpdate = true;
  }
  function blend(a, b, t) { const f = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), p = f(a), q = f(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], t))).join(",")})`; }

  // ── 時間表 ──
  const score = [];
  const cue = (t, name, force = 1, at = 0) => score.push({ t, name, force, at });
  cue(T.open, "wake", 1, 0.4); cue(T.ask, "pop", 1, -0.5); cue(T.think, "pop", 0.6, -0.3);
  for (let i = 0; i < 4; i++) cue(T.v1 + 0.17 * (i + 1), "key", 1, -0.5 + i * 0.12);
  cue(T.strike, "strike", 1, -0.2); cue(T.v2 + 0.12, "fix", 1, -0.2);
  for (let i = 0; i < 4; i++) cue(T.rows + i * 0.13 + 0.05, "key", 0.7, -0.4);
  cue(T.cut - 0.3, "strike", 0.8, -0.2); cue(T.cut + 0.15, "drop", 1, 0);
  for (let i = 0; i < 3; i++) { cue(T.check + i * 0.36, "check", i, -0.5); cue(T.sort + 0.62 + i * 0.1, "slot", i, -0.3); }
  for (let i = 0; i < 9; i++) cue(T.sort + 0.42 + i * 0.13, "key", 0.6, -0.5 + i * 0.09);
  cue(T.glad, "glad", 1, 0.5);
  score.sort((a, b) => a.t - b.t);

  let wake = 0, tall = false, on = null, drawn = -1;
  const look = { x: 0, y: 0, vx: 0, vy: 0, turn: 0, nod: 0 }, near = new THREE.Vector3();
  const seat = { x: 0, y: 0, w: 1 };
  function rnd(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  function blink(W) {                                // 每隔幾秒眨一次眼，偶爾連眨兩下
    if (W < 2.4) return 1;
    const k = Math.floor(W / 3.3), t = W - k * 3.3 - 0.5 - rnd(k) * 1.9, one = (u) => (u > 0 && u < 0.2 ? Math.abs(u - 0.09) / 0.1 : 1);
    return clamp(Math.min(one(t), rnd(k + 9) > 0.7 ? one(t - 0.3) : 1), 0, 1);
  }
  // 現在該看哪裡：問題、自己的回答、還是面前的人
  function aim(W, point) {
    if (W < T.open + 0.5) return [0, 0.3];
    if (point && W > T.ask) { near.set(point[0], point[1], 0.5).unproject(camera).sub(camera.position); const k = (1.4 - camera.position.z) / near.z, x = camera.position.x + near.x * k - seat.x, y = camera.position.y + near.y * k - (seat.y - seat.w * 0.42); return [clamp(x / 5, -1, 1), clamp(-y / 4, -1, 1)]; }
    const paper = tall ? [-0.15, -0.95] : [-0.95, 0.35], q = tall ? [-0.5, -1] : [-0.95, -0.55];
    if (W > T.ask && W < T.think + 0.5) return q;
    if (W > T.strike - 0.1 && W < T.v2 + 0.9) return paper;
    if (W > T.rows && W < T.tell) return paper;
    if (W > END) { const k = Math.floor((W - END) / 5.2); return rnd(k + 3) > 0.55 ? paper : [(rnd(k) - 0.5) * 0.5, 0]; }
    return [-0.12, 0.02];
  }
  function pose() {
    const W = wake, open = smooth(T.open, T.open + 0.55, W), oops = bump(T.strike, T.v2 + 0.5, W, 0.3), glad = bump(T.glad, T.glad + 1.7, W, 0.22), settle = smooth(T.ask - 0.45, T.ask + 0.65, W);
    const idle = Math.sin(W * 1.7), hop = W > T.glad ? Math.abs(Math.sin((W - T.glad) * 6.6)) * Math.exp(-(W - T.glad) * 1.9) : 0;
    const talk = Math.max(bump(T.v1, T.v1 + 0.85, W, 0.12), bump(T.sort + 0.4, T.tell + 1.7, W, 0.15)) * (0.35 + 0.65 * Math.abs(Math.sin(W * 11) * Math.sin(W * 6.3 + 1)));
    if (tall) { seat.w = mix(7.4, 5.3, settle); seat.x = mix(0.1, 0.5, settle); seat.y = mix(4.3, -0.62, settle); }
    else { seat.w = mix(7.7, 7.2, settle); seat.x = mix(2.4, 5.35, settle); seat.y = mix(5.1, 4.9, settle); }
    fox.spot.value.set(seat.x, seat.y + hop * 0.32, seat.w, 0);
    disc.value.set(tall ? 0 : mix(2.2, 4.7, settle), tall ? mix(1.1, -3, settle) : 0.9, tall ? 4.1 : 5);
    const twitch = (s) => { const k = Math.floor((W + s) / 4.7), t = W + s - k * 4.7 - 1 - rnd(k + s) * 2; return t > 0 && t < 0.5 && W > 3 ? Math.sin(t * 25) * Math.exp(-t * 7) * 0.2 : 0; };
    const perk = (1 - open) * 0.2 - 0.14 * spring((W - T.open) * 0.8) * Math.exp(-Math.max(0, W - T.open) * 1.6), droop = oops * 0.3;
    fox.ears.value.set(perk + droop + twitch(0) + 0.012 * idle - glad * 0.06, perk + droop * 0.8 + twitch(2.1) + 0.012 * idle - glad * 0.06);
    fox.turn.value.set(look.x * 0.9, look.y * 0.75 + (1 - open) * 0.35);
    fox.head.value.set(look.x * 7, (1 - open) * 16 + look.y * 5 - glad * 6 + talk * 2.5, -0.012 + 0.02 * Math.sin(W * 0.9) - oops * 0.095 - look.x * 0.035 + glad * 0.06 * Math.sin((W - T.glad) * 9), 0);
    fox.body.value.set(idle * mix(1.2, 0.8, open), 0.004 * Math.sin(W * 0.9 + 1) - glad * 0.012 * Math.sin((W - T.glad) * 9), oops * 0.9 + glad * 0.8 + 0.5 * bump(T.open + 0.3, T.open + 1.2, W) + talk * 0.3);
    fox.gaze.value.set(clamp(look.x * 1.15, -1, 1), clamp(look.y, -1, 1));
    const lid = open * (0.25 + 0.75 * smooth(T.open + 0.35, T.open + 0.8, W)) * blink(W);
    fox.lids.value.set(Math.min(lid, 1 - glad), smooth(0.2, 0.7, glad));
    fox.mouth.value = Math.max(talk * 0.72, glad * 0.8);
    fox.grin.value = Math.max(glad, mix(0.1, 0.5, smooth(T.open + 0.4, T.open + 1.4, W)) * (1 - oops) + 0.25 * smooth(T.sort, T.tell, W) * (1 - oops));
    all.up.value = smooth(T.open, T.open + 1.1, W);
    // 卡片彈出來
    const s1 = spring(W - T.ask), s2 = spring(W - T.think), k = tall ? 0.88 : 1, float = Math.sin(W * 0.8) * 0.05;
    ask.m.visible = W > T.ask; say.m.visible = W > T.think;
    ask.u.show.value = smooth(T.ask, T.ask + 0.12, W); say.u.show.value = smooth(T.think, T.think + 0.12, W);
    ask.u.place.value.set(tall ? -1 : -4.9, (tall ? 5.1 : 4.25) + float, Math.max(s1, 0.001) * (tall ? 0.9 : 1), 0.02 + (1 - s1) * 0.1);
    say.u.place.value.set(tall ? 0 : -3.75, (tall ? 1.66 : -0.85) - float * 0.8, Math.max(s2, 0.001) * k, -0.012 + (1 - s2) * -0.08 + oops * 0.008 * Math.sin(W * 34) * Math.exp(-(W - T.strike) * 5));
    all.lamp.value.set(tall ? 0 : mix(2.2, 0.6, settle), tall ? mix(1.5, 0, settle) : 0.6, tall ? 7.6 : mix(6.4, 8.2, settle), tall ? 0.95 : 1.35);
  }
  function draw() {
    pose();
    const key = Math.min(wake, END); if (key !== drawn) { drawn = key; writeSay(key); }
    const d = 6 / Math.tan((camera.fov * Math.PI) / 360) + 1.6, sway = Math.min(1, wake / 4);
    camera.position.set(Math.sin(wake * 0.21) * 0.9 * sway, 0.3 + Math.sin(wake * 0.17 + 1) * 0.4 * sway, d); camera.lookAt(0, 0, 1.4); camera.updateMatrixWorld();
    renderer.setRenderTarget(film); renderer.render(scene, camera); renderer.setRenderTarget(null);
  }
  // 暗角
  put(new THREE.PlaneGeometry(2, 2), { ...soft, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`, fragmentShader: `varying vec2 vUv; void main(){ vec2 e = clamp(min(vUv, 1. - vUv) / .07, 0., 1.); gl_FragColor = vec4(0., 0., 0., .5 * (1. - smoothstep(0., 1., e.x) * smoothstep(0., 1., e.y))); }` });

  const get = (t, src) => new Promise((ok) => { const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; ok(); }; img.onerror = ok; img.src = src; });
  writeAsk();
  return {
    texture: film.texture, ready: Promise.all([get(skin, "exhibit/img/fox-body.webp"), get(relief, "exhibit/img/fox-map.webp")]), end: END,
    get wake() { return wake; },
    set on(f) { on = f; },
    point: null,                                    // 滑鼠在投影畫面的哪裡（-1 到 1），竹狐會看過去
    fit(t) {
      tall = t; say.u.tail.value.set(...(t ? [0.5, -2.7, 0.15, -3.75] : [3.9, 0.9, 5.35, 1.35])); const w = tall ? 1120 : 1920, h = tall ? 1400 : 1200;
      film.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); draw();
    },
    step(dt) {
      const was = wake; wake += dt;
      if (on) for (const s of score) if (s.t > was && s.t <= wake) on(s.name, s.force, s.at);
      const [x, y] = aim(wake, this.point);
      look.vx += ((x - look.x) * 60 - look.vx * 13) * dt; look.vy += ((y - look.y) * 60 - look.vy * 13) * dt; look.x += look.vx * dt; look.y += look.vy * dt;
      draw();
    },
    set(t) { if (t === wake) return; wake = t; const [x, y] = aim(t, null); look.x = t ? x : 0; look.y = t ? y : 0; look.vx = look.vy = 0; draw(); },
  };
}
