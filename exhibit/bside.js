// 投影機裡那張 B面：一堆大大小小的方塊，像字母積木：正面拼成 A、側面拼成 B，原地轉四分之一圈就換字。
// 沒對上之前是 A 面；站到對的位置，方塊一塊接一塊轉身變成 B，紅星從筆尖甩出來，停在右上角。
// 字形、顏色、翻面的節奏和紅星的路線都照 B面 App 的開場。滑鼠經過的方塊會轉回 A，走開又轉回來。
import * as THREE from "./vendor/three.module.min.js";
import { GLYPH } from "./bside-glyphs.js?v=1";

// 積木怎麼疊：[第幾欄, 第幾排（從下面數）, 佔幾格, 前緣, 深]。展場裡的石膏和投影裡會轉的方塊用同一份，正面、側面才是同一堆積木
export const WIDE_STACK = [[0, 0, 3, 1.45, 1.9], [3, 0, 2, 2.3, 1.6], [5, 0, 2, 1.5, 1.5], [7, 0, 1, 2.1, 0.9], [7, 1, 1, 1.55, 0.9], [3, 2, 1, 1.2, 0.9], [4, 2, 1, 1.95, 1.0], [5, 2, 1, 1.2, 0.9], [6, 2, 2, 0.85, 1.4], [0, 3, 2, 0.8, 1.3], [2, 3, 1, 1.6, 0.9], [2, 4, 1, 1.0, 0.8], [3, 3, 2, 1.25, 1.4], [5, 3, 1, 1.75, 1.0], [5, 4, 1, 1.05, 0.9], [6, 4, 1, 1.4, 0.8], [7, 4, 1, 0.95, 0.8]];
export const TALL_STACK = [[0, 0, 2, 1.95, 1.4], [2, 0, 1, 1.3, 0.8], [3, 0, 1, 1.75, 0.8], [2, 1, 2, 1.5, 1.3], [0, 2, 1, 1.25, 0.8], [1, 2, 1, 1.7, 0.8], [0, 3, 2, 1.0, 1.2], [2, 3, 1, 1.6, 0.8], [3, 3, 1, 1.05, 0.8], [2, 4, 1, 0.95, 0.8], [3, 4, 1, 1.4, 0.8]];

const P = 2, ROWS = 5, DEPTH = -6.6, FAR = 27;              // 一格多大、幾排、後面的牆多深、鏡頭多遠
const GO = 0.9, SPREAD = 0.95, TURN = 1, STAR = 2.55, FLY = 0.45, WINK = 0.15, LAND = STAR + FLY + WINK, END = LAND + 1.6;
const QUARTER = Math.PI / 2, MOST = 40, SIZE = (tall) => (tall ? 0.0415 : 0.046);   // 字的大小：一個字形單位等於多少

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const out = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const rnd = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
// 翻面的節奏：App 用的 bezier(0.65, 0, 0.25, 1.15)，最後會多翻一點再回來
const EASE = (() => {
  const at = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3, list = new Float32Array(257);
  for (let i = 0; i <= 256; i++) { let lo = 0, hi = 1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (at(0.65, 0.25, m) < i / 256) lo = m; else hi = m; } list[i] = at(0, 1.15, (lo + hi) / 2); }
  return (t) => { t = clamp(t, 0, 1) * 256; const i = Math.min(Math.floor(t), 255); return list[i] + (list[i + 1] - list[i]) * (t - i); };
})();
// 紅星的路線（App 的座標，除以 0.82 換成字形單位）
const PATH = [[-55.5, 60.8], [-155.5, -9.2], [-70, -128], [44, -53]].map((p) => p.map((v) => v / 0.82)), WIDE = 30 / 0.82 / 100;
const fly = (t) => { const u = out((t - STAR) / FLY), m = 1 - u, k = [m * m * m, 3 * m * m * u, 3 * m * u * u, u * u * u]; return [0, 1].map((i) => k.reduce((s, w, n) => s + w * PATH[n][i], 0)); };

const PLACE = /* glsl */ `
  attribute vec3 cell; attribute vec4 pose; varying vec3 vL, vN, vP, vM; varying vec2 vC; varying float vH; varying mat3 vR;
  mat3 spin(float a, float b, float c){ float x = cos(a), y = sin(a), u = cos(b), v = sin(b), p = cos(c), q = sin(c);
    return mat3(p, q, 0., -q, p, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., u, v, 0., -v, u) * mat3(x, 0., -y, 0., 1., 0., y, 0., x); }
  vec3 put(){ mat3 m = spin(pose.x, pose.y, pose.z); vR = m; vH = cell.z * .5 - .012; vL = position * vH * 2.; vM = normal; vC = cell.xy; vN = m * normal; vP = m * vL + vec3(cell.xy, pose.w - cell.z * .5); return vP; }`;

export function createBside(renderer) {
  const film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const dark = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const scene = new THREE.Scene(), under = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 1, 60), sun = new THREE.OrthographicCamera(-11, 11, 9, -9, 1, 40);
  scene.background = new THREE.Color(0, 0, 0); under.background = new THREE.Color(60, 0, 0);
  sun.position.set(-9.5, 12, 17); sun.lookAt(0, 0, 0); sun.updateMatrixWorld(); sun.updateProjectionMatrix();

  // ── 字：紅＝A、綠＝B、藍＝停好的星星 ──
  const sheet = document.createElement("canvas"), ink = new THREE.CanvasTexture(sheet);
  Object.assign(ink, { colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, premultiplyAlpha: false });
  const paths = { A: new Path2D(GLYPH.A), B: new Path2D(GLYPH.B), star: new Path2D(GLYPH.star) };
  const REST = PATH[3];
  function write() {
    const w = tall ? 1440 : 2560, h = tall ? 1800 : 1600, g = sheet.getContext("2d"), k = (h / 10) * SIZE(tall); if (sheet.width !== w || sheet.height !== h) { ink.dispose(); sheet.width = w; sheet.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
    const at = () => g.setTransform(k, 0, 0, k, w / 2 + mid()[0] * (h / 10), h / 2 - mid()[1] * (h / 10));
    at(); g.fillStyle = "#f00"; g.fill(paths.A); g.fillStyle = "#0f0"; g.fill(paths.B); g.translate(...REST); g.scale(WIDE, WIDE); g.fillStyle = "#00f"; g.fill(paths.star); ink.needsUpdate = true;
  }
  const mid = () => (tall ? [0, -0.05] : [0, -0.12]);
  // 飛的時候用的星星和刷筆尾巴
  const pic = (w, h, paint) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.fillStyle = "#fff"; paint(g); const t = new THREE.CanvasTexture(c); Object.assign(t, { colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, premultiplyAlpha: false }); return t; };
  const starPic = pic(512, 512, (g) => { g.translate(256, 256); g.scale(4, 4); g.fill(paths.star); });
  const tailPic = pic(1024, 128, (g) => {                    // App 的尾巴：一筆粗的收尖，旁邊分岔一筆細的
    g.translate(0, 64); g.scale(1024 / 180, 5.4); const w = 7, b = 180 * 0.03, w2 = 1.8, L = 180;
    g.beginPath(); g.moveTo(0, w); g.quadraticCurveTo(L * 0.45, w * 0.95 + b * 0.5, L, b); g.quadraticCurveTo(L * 0.5, -w * 0.45 + b * 0.6, 0, -w); g.fill();
    g.beginPath(); g.moveTo(L * 0.18, w * 1.45); g.quadraticCurveTo(L * 0.45, w * 1.45 + w2 + b * 0.4, L * 0.72, w * 1.15 + b * 0.8); g.quadraticCurveTo(L * 0.45, w * 1.45 - w2 + b * 0.4, L * 0.18, w * 1.45 - w2 * 0.5); g.fill();
  });

  const all = {
    ink: { value: ink }, dark: { value: dark.texture }, frame: { value: new THREE.Vector2(16, 10) }, sunAt: { value: sun.position }, eye: { value: new THREE.Vector3(0, 0, FAR) }, printed: { value: 0 },
    toSun: { value: new THREE.Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse) }, lamp: { value: new THREE.Vector2(-1.6, 1.2) },
  };
  const LIGHT = /* glsl */ `
    varying vec3 vL, vN, vP, vM; varying vec2 vC; varying float vH; uniform sampler2D ink, dark; uniform vec2 frame, lamp; uniform vec3 sunAt, eye; uniform mat4 toSun; uniform float printed;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    // 影子：離得越遠越糊
    float open(vec3 p, vec3 n){
      vec4 q = toSun * vec4(p + n * .035, 1.); vec3 s = q.xyz / q.w * .5 + .5; float z = s.z * 39., a = ign(gl_FragCoord.xy) * 6.2832, sum = 0., cnt = 0.;
      for (int i = 0; i < 8; i++) { float t = a + float(i) * 2.39996; float d = texture2D(dark, s.xy + vec2(cos(t), sin(t) * 1.22) * sqrt((float(i) + .5) / 8.) * .021).r; if (d < z - .05) { sum += z - d; cnt += 1.; } }
      if (cnt < .5) return 1.;
      float r = clamp(sum / cnt * .0068, .0012, .021), v = 0.;
      for (int i = 0; i < 18; i++) { float t = a + float(i) * 2.39996; v += step(z - .05, texture2D(dark, s.xy + vec2(cos(t), sin(t) * 1.22) * sqrt((float(i) + .5) / 18.) * r).r); }
      return v / 18.;
    }
    float pool(vec3 p){ vec2 d = (p.xy - lamp) / vec2(7.6, 5.6); return .13 + .74 * exp(-dot(d, d)); }`;
  const tiles = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(1, 1, 1));
  const cell = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3), pose = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
  tiles.setAttribute("cell", cell); tiles.setAttribute("pose", pose);
  const wall = new THREE.Mesh(tiles, new THREE.ShaderMaterial({
    uniforms: all, vertexShader: PLACE + "void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(put(), 1.); }",
    fragmentShader: LIGHT + /* glsl */ `
      varying mat3 vR;
      #define TURNED(d) (vR * (d))
      void main(){
        vec3 n = normalize(vN), l = normalize(sunAt - vP), v = normalize(eye - vP), h = normalize(l + v);
        // 正面和背面是 A，左右兩側是 B；right：這一面轉到前面時，哪邊是右邊
        bool cap = abs(vM.y) > .5; float isB = step(.5, abs(vM.x)); vec3 right = cap ? vec3(1., 0., 0.) : cross(vec3(0., 1., 0.), vM), up = cap ? vec3(0., 0., -1.) : vec3(0., 1., 0.);
        vec2 f = vec2(dot(vL, right), dot(vL, up)), e = vH - abs(f); float id = hash(vC * .371 + 3.1), gloss = .09, tight = 26.;
        // 方塊：上過色的石膏，每一塊差一點點；邊角磨圓、磨得淺一點
        float fibre = noise(f * 74. + id * 60.) - .5, cloud = noise(f * 1.3 + id * 31.) - .5, pit = smoothstep(.80, .92, noise(f * 23. + id * 90.));
        vec3 c = vec3(.1170, .0452, .8714) * (1. + .20 * (id - .5) + .14 * cloud + .09 * fibre - .10 * pit);
        float worn = smoothstep(.075, .0, min(e.x, e.y)) * (.35 + .65 * noise(f * 7. + id * 17.)); c = mix(c, vec3(.40, .30, .96), .34 * worn);
        vec2 r = clamp(1. - e / .07, 0., 1.); r *= r; vec3 side3 = r.x * sign(f.x) * TURNED(right) + r.y * sign(f.y) * TURNED(up);
        if (!cap) {
          vec2 here = vC + f, uv = here / frame + .5, px = vec2(.022) / frame; vec3 m = texture2D(ink, uv).rgb, mx = texture2D(ink, uv + vec2(px.x, 0.)).rgb - texture2D(ink, uv - vec2(px.x, 0.)).rgb, my = texture2D(ink, uv + vec2(0., px.y)).rgb - texture2D(ink, uv - vec2(0., px.y)).rgb;
          float on = isB > .5 ? m.g : m.r, st = isB * m.b * printed, dx = isB > .5 ? mx.g : mx.r, dy = isB > .5 ? my.g : my.r;
          // 油墨：厚一點、亮一點，筆畫的邊緣接得到光
          float brush = noise(vec2(here.x * 3.2 + here.y * 1.1, here.y * 1.3 - here.x * 34.)) - .5;
          vec3 paint = isB > .5 ? vec3(.7230, .8963, .1046) : vec3(.90, .885, .93); paint *= 1. + .055 * brush - .06 * pit;
          c = mix(c, paint, on); c = mix(c, vec3(.7454, .0369, .0252), st);
          float thick = max(on, st); gloss = mix(.09, .12, thick); tight = mix(26., 70., thick);
          n = normalize(n - TURNED(right) * dx * .20 - TURNED(up) * (dy * .20 - brush * .05 * on));
        }
        n = normalize(n + side3 * .8 + vec3(fibre, -fibre, 0.) * .03);
        float s = open(vP, normalize(vN)), d = max(dot(n, l), 0.) * s, deep = smoothstep(${DEPTH.toFixed(2)}, .1, vP.z);
        vec3 col = c * (d * 1.12 * vec3(1.03, 1., .96) * pool(vP) + (.05 + .07 * n.z) * mix(.45, 1., deep) * vec3(.86, .84, 1.12));
        col += pow(max(dot(n, h), 0.), tight) * gloss * s * pool(vP) * vec3(1., .97, .95);
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  wall.frustumCulled = false; scene.add(wall);
  const shade = new THREE.Mesh(tiles, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: PLACE + "varying float vZ; void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(put(), 1.); vZ = (gl_Position.z * .5 + .5) * 39.; }", fragmentShader: "varying float vZ; void main(){ gl_FragColor = vec4(vZ, 0., 0., 1.); }" }));
  shade.frustumCulled = false; under.add(shade);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.ShaderMaterial({
    uniforms: all, vertexShader: "varying vec3 vL, vN, vP, vM; varying vec2 vC; varying float vH; void main(){ vH = 1.; vM = vec3(0.); vL = position; vN = vec3(0., 0., 1.); vC = vec2(0.); vP = position + vec3(0., 0., " + DEPTH.toFixed(2) + "); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }",
    fragmentShader: LIGHT + "void main(){ vec3 l = normalize(sunAt - vP); gl_FragColor = vec4(vec3(.050, .021, .335) * (.93 + .14 * noise(vP.xy * 5.)) * (max(l.z, 0.) * open(vP, vN) * pool(vP) + .05), 1.); }",
  }));
  back.frustumCulled = false; scene.add(back);

  // ── 紅星：飛的時候浮在積木前面，經過字的地方躲到字後面 ──
  const flat = (map, cast) => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: map }, ink: all.ink, frame: all.frame, alpha: { value: 0 }, cut: { value: 1 } },
    vertexShader: "varying vec2 vU, vW; void main(){ vU = uv; vec4 p = modelMatrix * vec4(position, 1.); vW = p.xy; gl_Position = projectionMatrix * viewMatrix * p; }",
    fragmentShader: `varying vec2 vU, vW; uniform sampler2D map, ink; uniform vec2 frame; uniform float alpha, cut; void main(){ float a = ${cast ? "textureLod(map, vU, 3.6).a * .34" : "texture2D(map, vU).a"} * alpha * (1. - cut * texture2D(ink, vW / frame + .5).g); gl_FragColor = vec4(${cast ? "vec3(.012, .004, .10)" : "vec3(.7454, .0369, .0252) * 1.02"}, a); }`,
  });
  const plane = new THREE.PlaneGeometry(1, 1), piece = (map, cast) => { const m = new THREE.Mesh(plane, flat(map, cast)); m.frustumCulled = false; m.renderOrder = cast ? 2 : 3; scene.add(m); return m; };
  const drop = piece(starPic, true), tail = piece(tailPic, false), star = piece(starPic, false);

  // ── 聲音的時間表 ──
  let wake = 0, tall = false, on = null, cols = 8, count = 40, busy = false, idle = 0, lastHit = -9, hush = 0;
  const T = Array.from({ length: MOST }, () => ({ x: 0, y: 0, z: 0, n: 1, go: 0, turn: 0, from: 0, to: 1, t0: -9, len: 1, hold: -9, rx: 0, ry: 0, vx: 0, vy: 0 }));
  const was = { x: 0, y: 0, vx: 0, on: false };
  const SCORE = [[STAR + 0.02, "whoosh", 1, -0.3], [STAR + FLY, "land", 1, 0.3]];

  function lay() {
    const list = tall ? TALL_STACK : WIDE_STACK, mean = list.reduce((a, b) => a + b[3], 0) / list.length;
    cols = tall ? 4 : 8; count = list.length; tiles.instanceCount = count; all.frame.value.set(cols * P, ROWS * P); all.lamp.value.set(tall ? -0.8 : -1.6, 1.2);
    list.forEach(([c, r, n, front], i) => {
      const t = T[i]; t.n = n; t.x = (c + n / 2 - cols / 2) * P; t.y = (r + n / 2 - ROWS / 2) * P; t.z = (front - mean) * 0.34; cell.setXYZ(i, t.x, t.y, n * P);
      t.go = GO + SPREAD * clamp((t.x / (cols * P) + 0.5) * 0.68 + (t.y / (ROWS * P) + 0.5) * 0.2 + rnd(i) * 0.12, 0, 1);       // 從左下角（甩筆的地方）一路轉到右上角
    });
    cell.needsUpdate = true; write();
  }
  function pose_() {
    busy = false;
    for (let i = 0; i < count; i++) {
      const t = T[i]; let a, k;
      if (wake < LAND) { k = (wake - t.go) / TURN; a = QUARTER * EASE(k); if (k > -0.05 && k < 1.02) busy = true; }
      else { k = (wake - t.t0) / t.len; a = QUARTER * (t.from + (t.to - t.from) * EASE(k)); if (k < 1.02) busy = true; }
      const swing = Math.abs(Math.sin(2 * a)), lean = 1 / t.n;
      // 每一塊前後差一點，慢慢地進出，像沒完全推齊的抽屜；轉身的時候往前探一點
      const air = 0.07 * Math.sin(wake * 0.5 + rnd(i) * 6.28);
      pose.setXYZW(i, a + t.ry * lean, t.rx * lean, 0, t.z + air + 0.22 * swing); if (Math.abs(t.vx) + Math.abs(t.vy) > 0.02) busy = true;
    }
    pose.needsUpdate = true;
    // 紅星
    const s = SIZE(tall), m = mid(), t = wake, live = t >= STAR && t < LAND; all.printed.value = t >= LAND ? 1 : 0; star.visible = drop.visible = live; tail.visible = false;
    if (live) {
      busy = true; const p = fly(t), q = fly(t - 0.016), x = clamp((t - STAR - FLY) / WINK, 0, 1), u = out((t - STAR) / FLY), flying = t < STAR + FLY;
      const size = (flying ? 0.35 + 0.65 * u : 1 + 0.22 * Math.sin(Math.PI * x)), w = size * WIDE * 128 * s, turn = -0.35 * (1 - out(x)), px = m[0] + p[0] * s, py = m[1] - p[1] * s, h = flying ? 1 - u * 0.75 : 0.25 * (1 - x);
      star.position.set(px, py, 0.05); star.scale.set(w, w, 1); star.rotation.z = turn; star.material.uniforms.alpha.value = smooth(STAR, STAR + 0.04, t);
      drop.position.set(px + 0.5 * h, py - 0.62 * h, 0.05); drop.scale.set(w * 1.08, w * 1.08, 1); drop.rotation.z = turn; drop.material.uniforms.alpha.value = smooth(STAR, STAR + 0.1, t) * smooth(0, 0.12, h);
      const dx = (p[0] - q[0]) * 0.82, dy = (p[1] - q[1]) * 0.82, far = Math.hypot(dx, dy), long = Math.min(170, far * 5) * 1.25 * (30 / 38);
      if (flying && long > 8) { const L = (long / 0.82) * s, a = Math.atan2(dy, -dx); tail.visible = true; tail.scale.set(L, (18.6 / 0.82) * size * s, 1); tail.position.set(px + Math.cos(a) * L * 0.5, py + Math.sin(a) * L * 0.5, 0.05); tail.rotation.z = a; tail.material.uniforms.alpha.value = 1; }
    }
  }
  function draw() {
    pose_(); const clear = renderer.autoClear; renderer.autoClear = true;
    renderer.setRenderTarget(dark); renderer.render(under, sun); renderer.setRenderTarget(film); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.autoClear = clear;
  }
  function rest() { T.forEach((t, i) => Object.assign(t, { from: 0, to: 1, t0: -9, len: 1, hold: -9, rx: 0, ry: 0, vx: 0, vy: 0 })); idle = 0; was.on = false; hush = 0; }
  const flip = (t, by, len, wait = 0) => { t.from = t.to; t.to += by; t.t0 = wake + wait; t.len = len; };
  const hear = (name, force, x) => { if (!on || (name === "flip" && wake - lastHit < 0.05)) return; if (name === "flip") lastHit = wake; on(name, force, x); };

  return {
    texture: film.texture, end: END, point: null,            // point：滑鼠在投影畫面的哪裡（-1 到 1）
    ready: Promise.resolve(),
    get wake() { return wake; }, get tiles() { return T.slice(0, count).map((t) => t.to); },
    set on(f) { on = f; },
    due() { return busy || undefined; },                     // 有東西在動就每一格都更新，其他時候照平常的節奏省電
    fit(t) { tall = t; film.setSize(tall ? 1120 : 1920, tall ? 1400 : 1200); lay(); camera.aspect = (cols * P) / (ROWS * P); camera.fov = (Math.atan((ROWS * P) / 2 / FAR) * 360) / Math.PI; camera.position.set(0, 0, FAR); camera.updateProjectionMatrix(); draw(); },
    step(dt) {
      const last = wake; wake += dt; lastHit = Math.min(lastHit, wake);
      if (last < LAND) for (let i = 0; i < count; i++) { const at = T[i].go + 0.34; if (at > last && at <= wake) hear("flip", 0.75 + 0.4 * rnd(i), T[i].x / (cols * 1.3)); }
      for (const [at, name, force, x] of SCORE) if (at > last && at <= wake) hear(name, force, x);
      if (last < LAND && wake >= LAND) T.forEach((t) => Object.assign(t, { from: 0, to: 1, t0: -9 }));
      if (wake > LAND) {
        const q = this.point, w = (cols * P) / 2, h = (ROWS * P) / 2, x = q ? q[0] * w : 0, y = q ? q[1] * h : 0, inside = q && Math.abs(q[0]) < 1.02 && Math.abs(q[1]) < 1.02;
        const dx = x - was.x, dy = y - was.y, moved = inside && was.on ? Math.hypot(dx, dy) : 0; if (moved > 0.004) was.vx += (dx - was.vx) * 0.5;
        hush = moved > 0.03 ? 0 : hush + dt;
        for (let i = 0; i < count; i++) {
          const t = T[i], done = wake > t.t0 + t.len;
          // 滑鼠走過去：從上一個位置到現在這一段碰到的積木都轉成 A，停一下再轉回來
          if (moved > 0.03 || (inside && was.on && hush < 0.12)) { const f = clamp(((t.x - was.x) * dx + (t.y - was.y) * dy) / (moved * moved + 1e-6), 0, 1), reach = (t.n - 1) * P * 0.5, ex = Math.max(Math.abs(t.x - was.x - dx * f) - reach, 0), ey = Math.max(Math.abs(t.y - was.y - dy * f) - reach, 0); const near = Math.hypot(ex / 1.12, ey) / P; if (near < 0.95) t.hold = Math.max(t.hold, wake + 1.15 - near * 0.35); }
          const front = wake < t.hold, isA = Math.round(t.to) % 2 === 0;
          if (done && front !== isA) { flip(t, (front ? (was.vx < 0 ? -1 : 1) : -Math.sign(t.to - t.from) || 1), 0.9); hear("flip", front ? 0.9 : 0.7, t.x / (cols * 1.3)); }
          // 附近的積木跟著微微轉向滑鼠，光從表面滑過去
          const ax = t.x - x, ay = t.y - y, near = inside ? Math.exp(-(ax * ax + ay * ay) / 11) : 0, gx = 0.13 * near * clamp(ay / 2.2, -1, 1), gy = -0.15 * near * clamp(ax / 2.2, -1, 1), n = Math.ceil(dt / 0.012), s = dt / n;
          for (let k = 0; k < n; k++) { t.vx += ((gx - t.rx) * 60 - t.vx * 13) * s; t.rx += t.vx * s; t.vy += ((gy - t.ry) * 60 - t.vy * 13) * s; t.ry += t.vy * s; }
        }
        was.x = x; was.y = y; was.on = !!inside;
        // 沒人碰的時候，每隔幾秒自己翻一輪：經過 A 面再回到 B 面
        idle = moved > 0.03 ? 0 : idle + dt;
        if (idle > 7.5) { idle = -3.4; T.slice(0, count).forEach((t) => { if (wake > t.t0 + t.len) flip(t, 2, 1.7, (t.go - GO) * 1.25); }); for (let k = 0; k < 9; k++) setTimeout(() => hear("flip", 0.5 + 0.3 * rnd(k), k / 5 - 0.8), 450 + k * 130); }
      }
      draw();
    },
    set(t) { if (t === wake) return; wake = t; rest(); draw(); },
  };
}
