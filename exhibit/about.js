// 投影機裡那張 About：斑馬線的白線原本散在路上，站到對的位置就一條一條排回去；太陽出來，影子跟著滑鼠轉。
// 人是原本的照片，只去背、不改；會動的只有白線、路面、光和影子。
// 座標：照片寬 1200、高 1500，路面往左右各補 600；路上的位置用公尺（x 往右、y 往鏡頭）。
import * as THREE from "./vendor/three.module.min.js";

const H = [790.583, -58.6468, 232.398, 12.8984, 94.2548, 26.1438, 0.00917223, -0.087446, 1], LONG = 3, GAP = 1.14286, HALF = 0.2;     // 路面的透視（照片裡白線的四個角算出來的）、白線長、兩條線的間隔、半條線寬
const FOOT = [618, 1318];                                    // 前腳踩在照片的哪裡：影子從這裡出去
// 每條白線散開時：往右、往前偏幾公尺，轉多少；幾秒出發
const LINES = [[-1.75, 0.55, 0.42], [1.9, -0.15, -0.36], [-2.35, 0.75, -0.52], [1.75, -0.25, 0.62], [-2.0, 0.35, 0.24], [2.05, -0.35, -0.42], [-1.55, 0.05, -0.2]];
const go = (i) => 0.7 + i * 0.42, TRIP = 2.1, SET = 0.9;     // 出發、路上多久、走到幾成的時候落地
const SUN = go(6) + TRIP + 0.55, END = SUN + 4;              // 太陽什麼時候出來

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const glide = (t) => { t = clamp(t, 0, 1) ** 0.85; return t * t * t * (t * (t * 6 - 15) + 10); };
const onto = (x, y) => { const u = x / LONG, v = y / GAP, w = H[6] * u + H[7] * v + H[8]; return [(H[0] * u + H[1] * v + H[2]) / w, (H[3] * u + H[4] * v + H[5]) / w]; };

export function createAbout(renderer) {
  const film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const pic = () => Object.assign(new THREE.Texture(), { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, premultiplyAlpha: false });
  const road = pic(), paint = pic(), man = pic();
  const toRoad = new THREE.Matrix3().set(...H).invert(), toPhoto = new THREE.Matrix3().set(...H);
  const u = {
    road: { value: road }, paint: { value: paint }, man: { value: man }, toRoad: { value: toRoad }, toPhoto: { value: toPhoto },
    view: { value: new THREE.Vector4(1200, 750, 1200, 750) }, fine: { value: 0 }, lines: { value: LINES.map(() => new THREE.Vector4()) }, near: { value: LINES.map((_, i) => { const a = onto(1, (i * GAP) + HALF), b = onto(2, (i * GAP) + HALF); return b[0] - a[0]; }) },
    foot: { value: new THREE.Vector4() }, day: { value: 0 }, sweep: { value: -9 }, sun: { value: new THREE.Vector3(0, -1, 1.6) }, time: { value: 0 },
  };
  { const a = new THREE.Vector3(FOOT[0], FOOT[1], 1).applyMatrix3(toRoad), x = (a.x / a.z) * LONG, y = (a.y / a.z) * GAP, l = onto(x - 0.5, y), r = onto(x + 0.5, y); u.foot.value.set(x, y, r[0] - l[0], 0); }

  const stage = new THREE.Scene(), flat = new THREE.Camera();
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: `varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; uniform sampler2D road, paint, man; uniform mat3 toRoad, toPhoto; uniform vec4 view, lines[7], foot; uniform float near[7], fine, day, sweep, time; uniform vec3 sun;
      const float LONG = ${LONG.toFixed(1)}, GAP = ${"${GAP}"}, HALF = ${HALF.toFixed(2)};
      vec3 g(vec3 c){ return pow(c, vec3(2.2)); }
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
      vec2 ground(vec2 p){ vec3 q = toRoad * vec3(p, 1.); return q.xy / q.z * vec2(LONG, GAP); }
      vec2 photo(vec2 m){ vec3 q = toPhoto * vec3(m / vec2(LONG, GAP), 1.); return q.xy / q.z; }
      vec2 wide(vec2 p){ return vec2((p.x + 600.) / 2400., 1. - p.y / 1500.); }
      vec2 body(vec2 p){ return vec2((p.x - 360.) / 444., 1. - (p.y - 396.) / 954.); }
      float figure(vec2 p, float lod){ vec2 q = body(p); vec2 e = step(vec2(0.), q) * step(q, vec2(1.)); return e.x * e.y * textureLod(man, q, lod).a; }
      // 雲走開、陽光掃過路面：邊緣是軟的，而且不直
      float lit(vec2 m){ float e = m.x + .32 * m.y + (noise(m * .55 + 3.) - .5) * 1.5 + (noise(m * 1.7) - .5) * .4; return smoothstep(-.95, .95, sweep - e); }
      // 人的影子：把人當成一片立著、正對太陽的剪影，投到路上；離腳越遠越糊
      float shade(vec2 m){
        vec2 r = m - foot.xy; float h = dot(r, sun.xy) / sun.z; if (h < -.12 || h > 2.1) return 0.;
        float s = clamp(h / 1.75, 0., 1.), rad = 1.6 + 24. * s * s + 7. * s, lod = max(log2(rad * 1.67 * .5), 0.), a = 0.;
        vec2 p = vec2(${FOOT[0].toFixed(1)} + dot(r, vec2(-sun.y, sun.x)) * foot.z * 1.12, ${FOOT[1].toFixed(1)} - h / 1.75 * 905.);
        for (int i = 0; i < 12; i++) { float k = float(i), t = k * 2.39996; a += figure(p + vec2(cos(t), sin(t)) * sqrt((k + .5) / 12.) * rad, lod); }
        return a / 12. * mix(1., .80, s);
      }
      void main(){
        vec2 p = vec2(view.x + vQ.x * view.z - 600., view.y - vQ.y * view.w), m = ground(p);
        vec3 c = textureLod(road, wide(p), fine).rgb; float under = 0.;
        for (int i = 0; i < 7; i++) {
          vec4 l = lines[i]; vec2 home = vec2(LONG * .5, float(i) * GAP + HALF), at = home + l.xy; float cs = cos(l.z), sn = sin(l.z);
          // 線離地的時候，底下有一道軟軟的影子
          if (l.w > .0005) { vec2 d = m - at - vec2(.35, .5) * l.w; d = abs(vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y)) - vec2(LONG * .5, HALF); float s = .02 + l.w * 1.1; c *= 1. - .62 * smoothstep(s, -s, d.x) * smoothstep(s, -s, d.y) * smoothstep(0., .02, l.w); }
          vec2 d = ground(p + vec2(0., l.w * near[i] * .72)) - at; d = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
          if (abs(d.x) < LONG * .5 + .10 && abs(d.y) < HALF + .09) { vec4 t = textureLod(paint, wide(photo(home + d)), fine); c = mix(c, t.rgb, t.a); }
        }
        // 光：陰天的冷光 → 一條一條排好就亮一點 → 太陽
        vec2 o = (p - vec2(562., 800.)) / vec2(1125., 775.); float pool = .55 + .5 * exp(-dot(o, o)), low = smoothstep(.8, 2.1, sun.z), k = lit(m);
        vec3 grey = mix(vec3(.52, .575, .63), vec3(.95, .965, .97), day), warm = mix(vec3(1.17, 1.155, 1.12), vec3(1.215, 1.135, 1.045), low), sky = vec3(.43, .485, .565);
        float s = k > .001 ? shade(m) : 0.; vec2 f = (p - vec2(618., 1326.)) / vec2(74., 20.), b = (p - vec2(540., 1206.)) / vec2(58., 18.);
        under = 1. - .42 * exp(-dot(f, f)) - .20 * exp(-dot(b, b));
        c *= g(mix(grey, mix(warm, sky, s), k) * pool * under);
        // 人：原照片，只跟著整張一起變亮、變暖
        vec2 q = body(p); if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) {
          vec4 t = textureLod(man, q, fine + .74); float km = lit(foot.xy + vec2((p.x - 618.) / foot.z, 0.));
          c = mix(c, t.rgb * g(mix(grey, warm * .93, km)) * (1. + .07 * km * sun.x * clamp((618. - p.x) / 170., -1., 1.)), t.a);
        }
        vec2 e = clamp((1. - abs(vQ)) / .14, 0., 1.); c *= mix(.5, 1., smoothstep(0., 1., e.x) * smoothstep(0., 1., e.y));
        gl_FragColor = vec4(c, 1.);
      }`.replace("${GAP}", GAP.toFixed(5)),
  }));
  plate.frustumCulled = false; stage.add(plate);

  // ── 聲音的時間表 ──
  const score = []; LINES.forEach((d, i) => { const x = clamp(d[0] / 2.4, -1, 1), n = 0.55 + i * 0.075; score.push({ t: go(i) + 0.12, name: "slide", force: n, at: x }, { t: go(i) + TRIP * SET, name: "set", force: i === 6 ? 1.35 : n, at: x * 0.25 }); });
  score.push({ t: SUN + 0.1, name: "sun", force: 1, at: 0 });

  let wake = 0, tall = false, on = null, turn = 138, spin = 0, tallness = 1.75, rise = 0, phase = 0, led = false, moving = false, tick = 0;
  const SPAN = () => (tall ? 46 : 60);
  function pose() {
    const W = wake; let aligned = 0;
    LINES.forEach(([x, y, r], i) => {
      const age = W - go(i), t = clamp(age / TRIP, 0, 1), k = glide(age / TRIP), far = 1 - k, land = age - TRIP * SET; aligned += k / 7;
      const ring = land > 0 ? Math.exp(-land * 5) * Math.sin(land * 17) * 0.006 : 0;
      u.lines.value[i].set(x * far, y * far, r * far + ring * Math.sign(r), 0.085 * Math.sin(Math.PI * clamp(t / SET, 0, 1)) ** 1.5);
    });
    u.day.value = aligned; u.sweep.value = mix(-3.2, 9.5, smooth(SUN, SUN + 3.4, W)); u.time.value = W;
    const a = (turn * Math.PI) / 180; u.sun.value.set(Math.cos(a), -Math.sin(a), tallness);
    // 鏡頭：一開始看整條路，太陽出來時慢慢靠近一點
    const c = smooth(0.5, SUN + 3, W), h = mix(750, tall ? 700 : 668, c); u.view.value.set(mix(1200, 1212, c), mix(750, tall ? 780 : 790, c), h * (tall ? 0.8 : 1.6), h);
    u.fine.value = Math.max(0, Math.log2((2 * h) / film.height));
  }
  function draw() { pose(); renderer.setRenderTarget(film); renderer.render(stage, flat); renderer.setRenderTarget(null); }
  function rest() { turn = 90 + SPAN() * 0.8; spin = rise = 0; tallness = tall ? 1.2 : 1.75; phase = Math.acos(0.8); led = moving = false; tick = Math.round(turn / 15); }

  const load = (t, src) => new Promise((ok) => { const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; ok(); }; img.onerror = ok; img.src = src; });
  rest();
  return {
    texture: film.texture, end: END, point: null,                           // point：滑鼠在投影畫面的哪裡（-1 到 1）
    ready: Promise.all([load(road, "exhibit/img/about/road.webp?v=1"), load(paint, "exhibit/img/about/lines.webp?v=1"), load(man, "exhibit/img/about/man.webp?v=1")]).then(() => { [road, paint, man].forEach((t) => t.image && renderer.initTexture(t)); draw(); }),
    get wake() { return wake; }, get sun() { return [turn, tallness]; },
    set on(f) { on = f; },
    // 白線在走、影子在轉的時候，跟著螢幕每一格更新才會滑順；其他時候照平常的節奏省電
    due() { return moving || undefined; },
    fit(t) { tall = t; film.setSize(tall ? 1120 : 1920, tall ? 1400 : 1200); if (!wake) rest(); draw(); },
    step(dt) {
      const was = wake; wake += dt;
      if (on) for (const s of score) if (s.t > was && s.t <= wake) on(s.name, s.force, s.at);
      const q = wake > SUN - 0.4 ? this.point : null, span = SPAN(); let to, high;
      if (q) { to = 90 + span * clamp(q[0] * 1.15, -1, 1); high = mix(tall ? 1.45 : 2.1, tall ? 0.8 : 1.05, clamp(q[1] * 0.5 + 0.5, 0, 1)); led = true; }
      else {
        if (led) { led = false; phase = Math.acos(clamp((turn - 90) / span, -1, 1)); }                      // 滑鼠離開：從現在的位置接著慢慢走
        if (wake > SUN + 3) phase += dt * 0.11; to = 90 + span * Math.cos(phase); high = (tall ? 1.05 : 1.45) + (tall ? 0.25 : 0.45) * Math.cos(phase) ** 2;
      }
      const n = Math.ceil(dt / 0.01), h = dt / n;                                                         // 太陽有重量：慢半拍跟上，不會抖
      for (let i = 0; i < n; i++) { spin += ((to - turn) * 20 - spin * 9) * h; turn += spin * h; rise += ((high - tallness) * 20 - rise * 9) * h; tallness += rise * h; }
      moving = wake < SUN + 3.6 || Math.abs(spin) > 7 || Math.abs(rise) > 0.12;
      const mark = Math.round(turn / 15); if (mark !== tick) { if (on && q && wake > SUN + 1) on("tick", 1, (turn - 90) / -90); tick = mark; }
      draw();
    },
    set(t) { if (t === wake) return; wake = t; rest(); draw(); },
  };
}
