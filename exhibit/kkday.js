// 投影機裡那張會動的 KKday：桌上是訪談時真的用過的紙，從研究照片裡一張一張攤平下來。
// 沒對上之前是散在桌上的逐字稿；站到對的位置，紙自己歸成一組，螢光筆畫過重點，最後貼上手寫的那張結論。
import * as THREE from "./vendor/three.module.min.js";

const SHEET = [2048, 3748];                       // img/kkday-notes.webp：紅＝墨水、綠＝螢光筆、藍＝先後順序
const PAPER = { white: [0.66, 0.655, 0.635], cream: [0.72, 0.625, 0.33], green: [0.055, 0.3, 0.225] };
// 每張紙：圖上的位置、寬（10＝一張逐字稿）、哪一組、組裡的位置、散開時偏多少 [x, y, 轉角]、幾秒出發
const NOTES = [
  { id: "u019", at: [1024, 704, 1000, 520], w: 10, set: 0, to: [0.1, -7.75, 0.012], from: [-4.6, 1.6, -0.34], go: 1.75 },
  { id: "ud0235", at: [8, 704, 1000, 330], w: 10, set: 0, to: [-0.14, -3.72, -0.01], from: [5.2, -1.7, 0.3], go: 1.3 },
  { id: "u0327", at: [924, 8, 1000, 430], w: 10, set: 0, to: [0, 0, 0], from: [-3.1, 2.5, 0.22], go: 0.8 },
  { id: "u059", at: [8, 1804, 860, 918], w: 7.6, set: 1, to: [0, -3.5, 0.01], from: [1.6, -2.2, 0.26], go: 2.0 },
  { id: "ud0810", at: [704, 1240, 780, 390], w: 6.5, set: 1, to: [0.1, 1.98, -0.012], from: [2.6, 2.4, -0.3], go: 1.5 },
  { id: "green", at: [8, 1240, 680, 548], w: 6.35, set: 1, to: [-0.15, 5.95, 0.015], from: [1.2, 3.6, 0.36], go: 2.4, ink: "green" },
  { id: "u0745", at: [8, 3299, 800, 440], w: 7.6, set: 2, to: [0.15, -3.88, 0.01], from: [-1.6, -2.4, 0.24], go: 1.9 },
  { id: "u062", at: [824, 2738, 800, 545], w: 7.6, set: 2, to: [0, 0.6, -0.012], from: [-2.7, 1.8, -0.28], go: 1.1 },
  { id: "u072", at: [8, 2738, 800, 290], w: 7.4, set: 2, to: [0.12, 4.33, 0.012], from: [2.2, 3.1, 0.25], go: 1.6 },
  { id: "head", at: [884, 1804, 700, 446], w: 7, set: 2, to: [-0.05, 7.7, -0.016], from: [-1.2, 3.8, 0.3], go: 2.6, ink: "cream" },
  { id: "note", at: [8, 8, 900, 680], w: 9, set: 0, to: [-0.12, 5.28, -0.022], from: [1.6, 2.6, -0.3], go: 7, ink: "cream", drop: true },
];
const SETS = [{ x: 0, y: 0, r: -0.1 }, { x: 14.2, y: 1.2, r: 0.07 }, { x: -13.6, y: 2, r: -0.16 }];
// 螢光筆每一筆的 [起, 迄]（圖上藍色的值）和開始的秒數；手寫是每一行
const STROKES = { u0327: [[0.0, 0.1911, 3.6, 0.46], [0.1911, 0.535, 4.34, 0.83], [0.535, 0.7452, 5.44, 0.5], [0.7452, 1.0, 6.23, 0.61]], u059: [[0.0, 0.3954, 24.6, 1.11], [0.3954, 0.7511, 25.99, 1.0], [0.7511, 0.8546, 27.26, 0.4], [0.8546, 1.0, 27.94, 0.41]], u072: [[0.0, 0.4123, 36.4, 0.91], [0.4123, 0.6667, 37.59, 0.56], [0.6667, 1.0, 38.43, 0.73]] };
const LINES = [[0.0, 0.1852], [0.1852, 0.374], [0.374, 0.5557], [0.5557, 0.7334], [0.7334, 0.9222], [0.9222, 1.0]];
const TRIP = 1.25, FALL = 0.85, WRITE = 8.5, PACE = 4.2;     // 歸位、落下、開始寫、寫完要多久（秒）
const END = 14;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const glide = (t) => { t = clamp(t, 0, 1) ** 0.8; return t * t * t * (t * (t * 6 - 15) + 10); };

const NOISE = /* glsl */ `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.3; a *= .5; } return s; }
  // 桌上一盞燈：照著正在讀的地方，外面沒入黑暗
  uniform vec3 spot, eye; uniform float dusk;
  vec3 lampAt(vec3 p, vec3 n){
    vec3 l = normalize(vec3(spot.xy + vec2(-9., 13.), 21.) - p); vec2 d = (p.xy - spot.xy) / vec2(1.12, 1.);
    float pool = .035 + .965 * exp(-dot(d, d) / (spot.z * spot.z));
    return vec3(1., .93, .81) * max(dot(n, l), 0.) * 1.46 * pool + vec3(.03, .036, .046);
  }`;
const VIEW = `vec4 seen = viewMatrix * vec4(vP, 1.); gl_Position = projectionMatrix * seen;`;

export function createKkday(renderer) {
  const film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const raw = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const sheet = Object.assign(new THREE.Texture(), { colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, premultiplyAlpha: false });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  const all = { spot: { value: new THREE.Vector3(0, 0, 9) }, eye: { value: new THREE.Vector3() }, dusk: { value: 0 } };
  const soft = { transparent: true, depthTest: false, depthWrite: false };

  // ── 桌面：牛皮紙 ──
  const table = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: all,
    vertexShader: `varying vec3 vP; void main(){ vP = position; ${VIEW} }`,
    fragmentShader: NOISE + `varying vec3 vP;
      void main(){
        vec2 p = vP.xy; float f = noise(p * vec2(2.2, 26.)) * .5 + noise(p.yx * vec2(1.7, 31.) + 9.) * .5, g = noise(p * 34.);
        float fleck = smoothstep(.8, .95, noise(p * vec2(9., 38.) + 40.)) * smoothstep(.45, .7, noise(p * 1.3 + 3.));
        vec3 c = vec3(.255, .142, .055) * (.86 + .2 * f + .1 * (g - .5) + .22 * (fbm(p * .22) - .5)); c *= 1. - .3 * fleck;
        vec3 n = normalize(vec3((noise(p * 5. + .06) - noise(p * 5.)) * .5, (noise(p * 5. + 7.) - noise(p * 5. + 7.06)) * .5, 1.));
        gl_FragColor = vec4(c * lampAt(vP, n), 1.);
      }`,
  }));
  table.renderOrder = 0; scene.add(table);

  // ── 紙和影子 ──
  const plane = new THREE.PlaneGeometry(1, 1, 28, 20), card = new THREE.PlaneGeometry(1, 1);
  const notes = NOTES.map((d, i) => {
    const h = (d.w * d.at[3]) / d.at[2], s = SETS[d.set], c = Math.cos(s.r), n = Math.sin(s.r);
    const u = {
      ...all, sheet: { value: sheet }, hw: { value: new THREE.Vector2(d.w / 2, h / 2) }, place: { value: new THREE.Vector4() }, bend: { value: new THREE.Vector4() },
      rect: { value: new THREE.Vector4(d.at[0] / SHEET[0], 1 - (d.at[1] + d.at[3]) / SHEET[1], d.at[2] / SHEET[0], d.at[3] / SHEET[1]) },
      tone: { value: new THREE.Vector3(...PAPER[d.ink || "white"]) }, mark: { value: 0 }, pen: { value: 1 }, sticky: { value: d.ink ? 1 : 0 }, seed: { value: i * 7.3 }, press: { value: 1 }, show: { value: 1 },
    };
    // 紙的起伏：四角本來就有點翹，便利貼只有上緣黏著
    const LIFT = `uniform vec2 hw; uniform vec4 place, bend; uniform float sticky, seed;
      float lift(vec2 q){
        float side = mix(pow(abs(q.x), 3.) * .5 + pow(max(-q.y * sign(sin(seed * 3.)), 0.), 3.) * .35, pow(clamp(.5 - q.y * .5, 0., 1.), 2.4), sticky);
        float corner = pow(clamp((q.x * sign(cos(seed)) + sign(sin(seed * 1.7)) * mix(1., -1., sticky) * q.y) * .5, 0., 1.), 4.);
        return place.z + bend.x * side + bend.y * corner + bend.z * q.x * q.x * .5 + bend.w * q.x * .5;
      }
      vec2 turn(vec2 p){ float c = cos(place.w), s = sin(place.w); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }`;
    const shadow = new THREE.Mesh(card, new THREE.ShaderMaterial({
      ...soft, uniforms: u,
      vertexShader: LIFT + `varying vec2 vQ; void main(){ vQ = position.xy * 2. * (hw + 2.6); vec3 vP = vec3(turn(vQ) + place.xy + vec2(.42, -.6) * (place.z + .03), 0.); ${VIEW} }`,
      fragmentShader: LIFT + `varying vec2 vQ; uniform float show;
        float edge(float d, float s){ return smoothstep(s, -s, d); }
        void main(){
          vec2 q = clamp(vQ / hw, -1., 1.); float h = max(lift(q), 0.), s = .06 + h * .62;
          vec2 o = turn(vec2(.42, -.6)) * (h - place.z), d = abs(vQ - o * .8) - hw;
          float wide = edge(d.x, s) * edge(d.y, s), near = edge(d.x, .22) * edge(d.y, .22);
          gl_FragColor = vec4(0., 0., 0., (wide * .8 / (1. + h * .55) + near * .3 * exp(-h * 3.)) * show);
        }`,
    }));
    const paper = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      ...soft, uniforms: u,
      vertexShader: LIFT + `varying vec3 vP, vN; varying vec2 vUv, vQ;
        void main(){
          vUv = uv; vec2 q = position.xy * 2.; vQ = q * hw; float e = .02, z = lift(q);
          vec2 g = vec2(lift(q + vec2(e, 0.)) - z, lift(q + vec2(0., e)) - z) / (e * hw);
          vN = normalize(vec3(turn(-g), 1.)); vP = vec3(turn(vQ) + place.xy, z + .02); ${VIEW}
        }`,
      fragmentShader: NOISE + LIFT + `varying vec3 vP, vN; varying vec2 vUv, vQ;
        uniform sampler2D sheet; uniform vec4 rect; uniform vec3 tone; uniform float mark, pen, show;
        void main(){
          vec2 w = fwidth(vQ), d = (hw - abs(vQ)) + (noise(vQ.yx * 1.7 + seed) - .5) * .05; vec2 a = clamp(d / max(w, 1e-4), 0., 1.);
          vec3 t = texture2D(sheet, rect.xy + vUv * rect.zw, -.6).rgb;
          vec3 n = normalize(vN + vec3(noise(vQ * 1.1 + seed) - noise(vQ * 1.1 + seed + .12), noise(vQ * 1.1 + seed) - noise(vQ * 1.1 + seed - .12), 0.) * .55);
          vec3 c = tone * (.955 + .05 * noise(vQ * 42.) + .05 * noise(vQ * vec2(3., 1.4) + seed));
          float wet = smoothstep(mark, mark - .012, t.b) * step(.0001, mark), pass = t.g * wet * step(sticky, .5);
          c *= mix(vec3(1.), vec3(1.02, .84, .07), pass * (.86 + .14 * noise(vQ * vec2(1.5, 14.)))) * (1. - .16 * pass * smoothstep(.55, .2, t.g));
          float ink = t.r * mix(1., smoothstep(pen + .002, pen - .008, t.b), step(.5, sticky) * step(pen, .9999));
          c = mix(c, mix(vec3(.022), vec3(.03, .032, .04), sticky), ink * .94);
          vec3 l = lampAt(vP, n); vec3 v = normalize(eye - vP);
          l *= 1. + .25 * (n.y - n.x) * 1.4;                                       // 翹起來的地方接到比較多光
          gl_FragColor = vec4(c * l + pow(max(dot(n, normalize(v + vec3(-.35, .5, .8))), 0.), 40.) * .015, a.x * a.y * show);
        }`,
    }));
    [shadow, paper].forEach((m, k) => { m.frustumCulled = false; m.renderOrder = 1 + i * 2 + k; scene.add(m); });
    return { ...d, h, u, paper, shadow, home: [s.x + c * d.to[0] - n * d.to[1], s.y + n * d.to[0] + c * d.to[1], s.r + d.to[2]], up: 0, upV: 0 };
  });

  // ── 鏡頭：正在讀的地方清楚，其他糊掉 ──
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { t: { value: raw.texture }, size: { value: new THREE.Vector2() }, back: { value: new THREE.Matrix4() }, eye: all.eye, spot: { value: new THREE.Vector4() } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `uniform sampler2D t; uniform vec2 size; uniform mat4 back; uniform vec3 eye; uniform vec4 spot; varying vec2 vUv;
      float off(vec2 uv){ vec4 q = back * vec4(uv * 2. - 1., .5, 1.); vec3 d = q.xyz / q.w - eye; vec2 p = (eye + d * (-eye.z / d.z)).xy - spot.xy;
        return smoothstep(spot.z, spot.w, length(p / vec2(1.16, 1.))); }
      void main(){
        float o = off(vUv), r = o * .016 * size.x; vec3 c = vec3(0.); float w = 0.;
        if (r < .7) c = texture2D(t, vUv).rgb;
        else { float l = max(log2(r * .42), 0.);
          for (int i = 0; i < 22; i++) { float k = float(i), a = k * 2.39996; vec2 e = vUv + vec2(cos(a), sin(a)) * sqrt((k + .5) / 22.) * r / size; float g = .15 + off(e); vec3 s = textureLod(t, e, l).rgb; g *= 1. + dot(s, vec3(.5)); c += s * g; w += g; }
          c = mix(texture2D(t, vUv).rgb, c / w, smoothstep(.7, 1.8, r)); }
        vec2 e = clamp(min(vUv, 1. - vUv) / .07, 0., 1.); c *= mix(.45, 1., smoothstep(0., 1., e.x) * smoothstep(0., 1., e.y));
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  lens.frustumCulled = false;
  const flat = new THREE.Scene(), still = new THREE.Camera(); flat.add(lens);

  // ── 時間表：什麼時候該有什麼聲音 ──
  const score = [];
  const say = (t, name, force, at) => score.push({ t, name, force, at });
  notes.forEach((n) => { const quiet = n.set ? 0.35 : 1; if (!n.drop) say(n.go + 0.1, "glide", quiet, n.home[0]); say(n.go + (n.drop ? FALL * 0.94 : TRIP * 0.86), "place", n.drop ? 1.25 : quiet * 0.8, n.home[0]); });
  STROKES.u0327.forEach(([a, b, t, len]) => say(t, "mark", len, mix(-3, 3, a)));
  STROKES.u059.forEach(([, , t, len]) => say(t, "mark", len, 14)); STROKES.u072.forEach(([, , t, len]) => say(t, "mark", len, -13.6));
  LINES.forEach(([a, b]) => {
    const t0 = WRITE + a * PACE, t1 = WRITE + b * PACE; let t = t0, k = 0;
    while (t < t1 - 0.05) { const s = Math.abs(Math.sin(t * 91.7 + k)); say(t, "pen", 0.5 + s * 0.5, mix(-3, 3, (t - t0) / 0.8)); t += 0.075 + 0.075 * s; k++; }
  });
  score.sort((a, b) => a.t - b.t);

  let wake = 0, tall = false, on = null, last = -1, hover = null;
  const F = { x: 0, y: 0, d: 0 }, vec = new THREE.Vector3(), dir = new THREE.Vector3();
  // 看哪裡、看多大範圍。讀完一組之後，慢慢走去看旁邊兩組，再回來
  function gaze(W) {
    const wide = tall ? 21 : 15.4, start = [0, tall ? -1.2 : -1.6, wide], read = [0.2, -0.9, tall ? 15.5 : 11.4], note = [0.35, 4.1, tall ? 16 : 12.4], rest = [0.2, tall ? 1.2 : 2.7, tall ? 19.5 : 14.2];
    const right = [13.9, 0.8, tall ? 19.5 : 17], left = [-13.5, tall ? 2.2 : 2.75, tall ? 19.5 : 17.4];
    const go = (a, b, t0, t1) => { const k = smooth(t0, t1, W); return a.map((v, i) => mix(v, b[i], k)); };
    let g = go(start, read, 1.2, 4.2);
    if (W > 6.6) g = go(read, note, 6.6, 8.8);
    if (W > 13) g = go(note, rest, 13, 16);
    if (W > 19) { const c = (W - 19) % 36, at = [rest, right, left, rest], i = Math.min(2, Math.floor(c / 12)), k = smooth(0, 4.6, c - i * 12); g = at[i].map((v, j) => mix(v, at[i + 1][j], k)); g[2] += Math.sin(Math.PI * k) * (i === 1 ? 5 : 2); }
    return g;
  }
  const strokeAt = (list, W) => { let m = 0; for (const [a, b, t, len] of list) if (W > t) m = mix(a, b, 1 - (1 - clamp((W - t) / len, 0, 1)) ** 1.5) + (W > t + len ? 0.02 : 0); return m; };

  function pose() {
    const W = wake;
    for (const n of notes) {
      const age = W - n.go, k = n.drop ? 1 : glide(age / TRIP), [hx, hy, hr] = n.home, far = 1 - k;
      const up = n.drop ? 9 * (1 - clamp(age / FALL, 0, 1)) ** 2.1 : Math.sin(Math.PI * clamp(age / TRIP, 0, 1)) * 0.75;
      const land = age - (n.drop ? FALL * 0.94 : TRIP * 0.86), ring = land > 0 ? Math.exp(-land * 3.4) * Math.cos(land * 15) : 0;
      const air = 0.05 * Math.sin(W * 0.7 + n.home[0]) + 0.04 * Math.sin(W * 1.31 + n.home[1] * 2);
      const drift = n.drop ? clamp(up / 9, 0, 1) : 0;
      n.u.place.value.set(hx + n.from[0] * (n.drop ? drift : far), hy + n.from[1] * (n.drop ? drift : far), up + n.up * 0.35, hr + n.from[2] * (n.drop ? drift : far));
      n.u.bend.value.set((n.sticky ? 0.5 : 0.2) + (n.ink ? 0.34 : 0.05) + air * (W > 0 ? 1 : 0) + ring * (n.drop ? 0.55 : 0.16) + n.up * (n.ink ? 1.5 : 0.7), 0.3 + n.up * 0.9 + ring * 0.12, up * 0.22, n.from[0] * Math.sin(Math.PI * clamp(age / TRIP, 0, 1)) * (n.drop ? 0 : -0.06));
      n.u.show.value = n.drop ? smooth(0, 0.22, age) : 1;
      n.paper.visible = n.shadow.visible = !n.drop || age > 0;
    }
    const by = (id) => notes.find((n) => n.id === id).u;
    by("u0327").mark.value = strokeAt(STROKES.u0327, W); by("u059").mark.value = strokeAt(STROKES.u059, W); by("u072").mark.value = strokeAt(STROKES.u072, W); by("ud0810").mark.value = 1;
    by("note").pen.value = W < WRITE ? 0 : W > WRITE + PACE + 0.1 ? 1 : (W - WRITE) / PACE;
  }
  function draw() {
    pose();
    const [x, y, tallness] = gaze(wake), drift = Math.min(1, wake / 4);
    F.x = x + Math.sin(wake * 0.23) * 0.14 * drift; F.y = y + Math.sin(wake * 0.19 + 1) * 0.1 * drift;
    F.d = tallness / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const lean = 0.4 + 0.02 * Math.sin(wake * 0.17) * drift;
    camera.position.set(F.x + F.d * 0.05, F.y - Math.sin(lean) * F.d, Math.cos(lean) * F.d);
    camera.up.set(0, 1, 0); camera.lookAt(F.x, F.y, 0); camera.updateMatrixWorld();
    all.eye.value.copy(camera.position);
    const r = tallness * (tall ? 0.36 : 0.44);
    all.spot.value.set(F.x, F.y, r * 1.18);
    lens.material.uniforms.spot.value.set(F.x, F.y, r * 0.95, r * 2.3);
    lens.material.uniforms.back.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    renderer.setRenderTarget(raw); renderer.render(scene, camera);
    renderer.setRenderTarget(film); renderer.render(flat, still);
    renderer.setRenderTarget(null);
  }
  // 滑鼠指著哪一張：輕輕掀起來一點
  function under(q) {
    if (!q || Math.abs(q[0]) > 1 || Math.abs(q[1]) > 1 || wake < 5) return null;
    dir.set(q[0], q[1], 0.5).unproject(camera).sub(camera.position);
    const k = -camera.position.z / dir.z, px = camera.position.x + dir.x * k, py = camera.position.y + dir.y * k;
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i], p = n.u.place.value; if (!n.paper.visible || (n.drop && wake < WRITE + PACE)) continue;
      const c = Math.cos(p.w), s = Math.sin(p.w), a = px - p.x, b = py - p.y;
      if (Math.abs(c * a + s * b) < n.w / 2 && Math.abs(-s * a + c * b) < n.h / 2) return n;
    }
    return null;
  }
  const side = (x) => clamp((x - F.x) / 9, -1, 1);
  const load = new Promise((ok) => { const img = new Image(); img.onload = () => { sheet.image = img; sheet.needsUpdate = true; ok(); }; img.onerror = ok; img.src = "exhibit/img/kkday-notes.webp"; });

  return {
    texture: film.texture, ready: load, end: END,
    get wake() { return wake; },
    set on(f) { on = f; },
    point: null,                                    // 滑鼠在投影畫面的哪裡（-1 到 1）
    fit(t) {
      tall = t;
      const w = tall ? 1120 : 1920, h = tall ? 1400 : 1200;
      film.setSize(w, h); raw.setSize(w, h); lens.material.uniforms.size.value.set(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      draw();
    },
    step(dt) {
      const was = wake; wake += dt;
      if (on) for (const s of score) if (s.t > was && s.t <= wake) on(s.name, s.force, side(s.at));
      const h = under(this.point);
      if (h !== hover) { hover = h; if (h && on && wake - last > 0.25) { last = wake; on("rustle", 1, side(h.home[0])); } }
      for (const n of notes) { n.upV += (((n === hover ? 1 : 0) - n.up) * 70 - n.upV * 11) * dt; n.up += n.upV * dt; }
      draw();
    },
    set(t) { if (t === wake) return; wake = t; hover = null; last = -1; notes.forEach((n) => { n.up = n.upV = 0; }); draw(); },
  };
}
