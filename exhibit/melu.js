// 投影機裡那張會動的 MELU：底圖是首播影片最後的定格，把畫死的光圈拿掉，讓訊號真的一圈一圈送出去。
// 沒對上之前是一張靜止的幻燈片；站到對的位置，收音機先亮，光往森林裡傳，電台才開始播。
import * as THREE from "./vendor/three.module.min.js";

const FRAG = /* glsl */ `
  uniform sampler2D t, empty, body; uniform vec2 size, src, ring[7]; uniform float gone, duck; uniform vec3 view; uniform float T, W, beat;
  varying vec2 vUv;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.3; a *= .5; } return s; }
  vec2 spin(vec2 p, vec2 o, float a){ p -= o; float s = sin(a), c = cos(a); return o + vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  float box(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
  float gust(vec2 v){ return exp(-dot(v, v)); }
  // 天線送出的光圈：第 k 圈在哪裡，近的密、遠的疏（照原圖的間距）
  float ringAt(float k){ return 11. + 35.5 * k + 1.7 * k * k; }

  void main(){
    vec2 p = view.xy + (vUv - .5) * vec2(1., -1.) * size / view.z;           // 圖上的位置（1280×720 的格子）
    float awake = smoothstep(1.2, 3.2, W), on = smoothstep(.15, .7, W);

    // ── 機器人：頭跟著拍子輕輕點，手在揮 ──
    // 要跳之前先往樹樁縮一下
    float arm = seg(p, vec2(859., 572.), vec2(872., 586.)) - 10.;
    float self = min(min(min(box(p, vec2(909., 555.), vec2(46., 30.), 18.), length(p - vec2(912.5, 513.)) - 17.), box(p, vec2(906., 603.), vec2(23., 26.), 12.)), arm);
    vec2 b = p - vec2(0., duck * .11 * max(625. - p.y, 0.) * smoothstep(26., 2., self));
    vec2 q = b, neck = vec2(906., 586.), elbow = vec2(872., 587.);
    float nod = awake * (.026 * sin(T * 2.1) + beat * .03 * sin(T * 4.2));
    float headD = min(box(b, vec2(909., 555.), vec2(46., 30.), 18.), length(b - vec2(912.5, 513.)) - 17.);
    q = mix(q, spin(q, neck, nod), smoothstep(13., 1., headD));
    float wave = awake * smoothstep(-.25, .35, sin(T * .62)) * (.27 * sin(T * 7.4) + .05);
    q = mix(q, spin(q, elbow, wave), smoothstep(18., 11., seg(b, vec2(859., 572.), vec2(868., 583.))) * smoothstep(-1., 4., headD));
    // ── 樹梢 ──
    float up = smoothstep(470., 160., p.y) * smoothstep(92., 150., length(p - vec2(480., 108.)));
    q.x += awake * up * 2.2 * (noise(vec2(p.x * .012 + T * .32, p.y * .01)) - .5) * 2.;
    vec3 c = texture2D(t, vec2(q.x / 1280., 1. - q.y / 720.)).rgb; 
    // 走出去之後，原來站的地方是空的
    vec2 g = (p - vec2(814.6667, 460.)) / vec2(160., 230.);
    if (gone > 0. && abs(g.x - .5) < .5 && abs(g.y - .5) < .5) c = mix(c, texture2D(empty, vec2(g.x, 1. - g.y)).rgb, gone);
    float lum = dot(c, vec3(.3, .6, .1));

    // 機器人站在光圈和霧的前面
    // 照牠真正的輪廓（跟著點頭、揮手一起動），光才不會在身體外面切出一圈形狀
    vec2 h = (q - vec2(814.6667, 460.)) / vec2(160., 230.);
    float robot = abs(h.x - .5) < .5 && abs(h.y - .5) < .5 ? texture2D(body, vec2(h.x, 1. - h.y)).g : 0.;
    float behind = 1. - robot * (1. - gone);
    float stump = smoothstep(-4., 6., box(p, vec2(965., 648.), vec2(74., 26.), 8.));

    // ── 霧：兩層往不同方向慢慢飄 ──
    vec2 m = p / vec2(210., 95.);
    float fog = fbm(m + vec2(T * .055, 0.) + .8 * fbm(m * 1.7 - T * .03)), fog2 = fbm(m * 1.8 + vec2(-T * .085, 4.));
    float low = smoothstep(395., 545., p.y) * smoothstep(700., 610., p.y);
    float drift = smoothstep(.34, .78, fog) * .62 + smoothstep(.42, .85, fog2) * .38;
    float ship = 1. - .55 * gust((p - vec2(410., 535.)) / vec2(230., 48.));
    c *= 1. + awake * low * ship * (drift - .38) * .34;
    c += awake * low * behind * stump * ship * drift * vec3(.115, .15, .2);

    // ── 光圈 ──
    float phase = fract(T * .5), sum = 0., halo = 0.;
    for (int i = -1; i < 6; i++) {
      float k = float(i) + phase, rk = ringAt(k); if (rk < 0.) continue;
      vec2 o = p - ring[i + 1]; float r = length(vec2(o.x, o.y / .86));
      r = length(vec2(o.x, (o.y + .045 * r) / .835)); r = length(vec2(o.x, (o.y + .045 * r) / .835));
      float amp = smoothstep(0., 9., rk + 2.) * smoothstep(196., 104., rk), d = (r - rk) / (4.4 + rk * .008);
      amp *= 1. + (.35 * awake + .5 * beat) * smoothstep(70., 0., rk);
      sum += amp * exp(-d * d); halo += amp * exp(-d * d * .11);
    }
    float air = behind * (.86 + .14 * noise(p * .09 + T * .4));
    vec3 glow = vec3(1., .83, .58) * min(sum, 1.1) * .92 + vec3(.55, .33, .13) * halo * .26;
    c += glow * (1. - c * .8) * air;

    // ── 醒來：收音機亮、天線一閃，光往整座森林傳出去 ──
    float far = length((p - vec2(912., 513.)) / vec2(1., .92)), front = (W - 1.1) * 340.;
    float pulse = W < 7. && W > 1.1 ? exp(-pow((far - front) / (60. + front * .16), 2.)) * smoothstep(1250., 250., front) : 0.;
    float lit0 = dot(c, vec3(.3, .6, .1)), room = 1. - smoothstep(.12, .6, lit0);                                 // 已經很亮的地方（月亮、飛碟）不再加亮
    c += pulse * room * (lit0 * vec3(1.9, 1.2, .5) + c * .5 + vec3(.05, .032, .012)) * smoothstep(120., 330., p.y + 90.) * mix(1., .35, robot * (1. - gone));
    float ping = exp(-max(W - 1.1, 0.) * 2.6) * step(1.1, W) + awake * pow(max(0., 1. - phase * 2.4), 2.) * .3;
    c += vec3(.22, .95, .62) * ping * (1. - gone) * (gust((p - vec2(912.5, 513.)) / 26.) * .85 + gust((p - vec2(905., 600.)) / 17.) * .5);
    float dial = on * (.8 + .2 * sin(T * 11.) * sin(T * 5.3));
    c += vec3(1., .6, .2) * dial * (gust((p - vec2(935., 611.)) / vec2(10., 6.)) * .55 + gust((p - vec2(935., 614.)) / 34.) * .16);

    // ── 提燈 ──
    float flame = on * (.16 * noise(vec2(T * 5.1, 2.)) + .1 * noise(vec2(T * 11.7, 9.)) - .05 + .06 * on);
    c += flame * (c * 1.1 * gust((p - vec2(992., 605.)) / vec2(150., 100.)) + vec3(1., .6, .25) * gust((p - vec2(992., 604.)) / 26.) * .6);

    // ── 星星閃、螢火蟲飛 ──
    float sky = smoothstep(330., 210., p.y) * smoothstep(100., 125., length(p - vec2(480., 108.))), around = 0.;
    for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? 5. : 0., i < 2 ? 0. : 5.) * (i % 2 == 0 ? 1. : -1.); around += dot(texture2D(t, vec2((q.x + d.x) / 1280., 1. - (q.y + d.y) / 720.)).rgb, vec3(.3, .6, .1)) * .25; }
    c += awake * sky * clamp(lum - around - .06, 0., .4) * 1.5 * sin(T * 2.1 + 6.28 * noise(p * .11) * 3.);   // 只有針尖大的亮點會閃
    for (int i = 0; i < 18; i++) {
      float f = float(i), a = hash(vec2(f, 3.)), b = hash(vec2(f, 8.)), e = hash(vec2(f, 13.));
      vec2 at = vec2(60. + 1170. * a, 400. + 235. * b);
      float lit = smoothstep(0., .5, W - 1.1 - length((at - vec2(912., 513.)) / vec2(1., .92)) / 340.);
      at += vec2(sin(T * (.21 + .2 * b) + f) * 52. + sin(T * .83 + f * 2.) * 9., cos(T * (.27 + .16 * a) + f * 1.7) * 26. + sin(T * 1.1 + f) * 6.);
      vec2 d = p - at; if (dot(d, d) > 900.) continue;
      float blink = pow(.5 + .5 * sin(T * (1.1 + e) + f * 5.), 2.2), s = 1.5 + 1.1 * e;
      c += vec3(.8, .95, .32) * lit * blink * (gust(d / s) * 1.1 + gust(d / (s * 4.6)) * .3) * smoothstep(70., 125., length((p - src - vec2(0., 68.)) / vec2(1., 1.35)));
    }

    c = clamp(c, 0., 1.);
    c = clamp((c - .5) * 1.05 + .5, 0., 1.);                                    // 和其他幻燈片同一套調色
    c = max(mix(vec3(dot(c, vec3(.213, .715, .072))), c, .9), 0.);
    gl_FragColor = vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), 1.);
  }`;

export function createMelu(renderer) {
  const film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const sheetOf = () => Object.assign(new THREE.Texture(), { colorSpace: THREE.NoColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const plate = sheetOf(), empty = sheetOf(), body = sheetOf();
  const HOME = [911, 432];
  const u = { t: { value: plate }, empty: { value: empty }, body: { value: body }, gone: { value: 0 }, duck: { value: 0 }, src: { value: new THREE.Vector2(...HOME) }, ring: { value: Array.from({ length: 7 }, () => new THREE.Vector2(...HOME)) }, size: { value: new THREE.Vector2() }, view: { value: new THREE.Vector3() }, T: { value: 0 }, W: { value: 0 }, beat: { value: 0 } };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u, fragmentShader: FRAG,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  }));
  sheet.frustumCulled = false;
  const flat = new THREE.Scene(), eye = new THREE.Camera();
  flat.add(sheet);
  let wake = 0, playing = false, turn = 0;
  const gather = () => u.ring.value.forEach((c) => c.copy(u.src.value));

  const load = (tex, src) => new Promise((ok) => { const img = new Image(); img.onload = () => { tex.image = img; tex.needsUpdate = true; ok(); }; img.onerror = ok; img.src = src; });
  const ready = Promise.all([load(plate, "exhibit/img/melu.webp"), load(empty, "exhibit/img/melu-gone.webp"), load(body, "exhibit/img/melu-body.webp")]);

  // 每一圈都慢半拍跟上天線，越外圈越慢，像水波
  function trail(dt) {
    const c = u.ring.value, n = Math.floor(u.T.value * 0.5), f = u.T.value * 0.5 - n;
    if (n !== turn) { turn = n; for (let i = 6; i > 0; i--) c[i].copy(c[i - 1]); c[0].copy(u.src.value); }
    if (u.gone.value) c.forEach((p, i) => p.lerp(u.src.value, 1 - Math.exp((-dt * 13) / (1 + Math.max(0, i - 1 + f) * 1.5))));
    else gather();
  }
  function draw() {
    u.W.value = wake;
    renderer.setRenderTarget(film);
    renderer.render(flat, eye);
    renderer.setRenderTarget(null);
  }
  return {
    texture: film.texture, ready,
    get wake() { return wake; },
    // 音樂開著的時候，訊號亮一點、頭點得大一點
    set playing(v) { playing = v; },
    // 圖上的一點在投影畫面的哪裡（-1 到 1）
    where(x, y) { const v = u.view.value, s = u.size.value; return [((x - v.x) * v.z * 2) / s.x, (-(y - v.y) * v.z * 2) / s.y]; },
    // MELU 走出來以後，訊號跟著天線走；q 是天線在投影畫面的位置
    follow(out, q, duck = 0) {
      u.gone.value = out; u.duck.value = duck;
      const v = u.view.value, s = u.size.value;
      if (out) u.src.value.set(v.x + (q[0] * s.x) / v.z / 2, v.y - (q[1] * s.y) / v.z / 2); else u.src.value.set(...HOME);
    },
    fit(tall) {
      const w = tall ? 1120 : 1920, h = tall ? 1400 : 1200;
      film.setSize(w, h);
      u.size.value.set(w, h);
      u.view.value.set(1280 * (tall ? 0.69 : 0.5), 360, (w * (tall ? 2.25 : 1.12)) / 1280);
      draw();
    },
    step(dt) {
      wake += dt;
      u.beat.value += ((playing ? 1 : 0) - u.beat.value) * Math.min(1, dt * 2);
      u.T.value += dt * Math.min(1, Math.max(0, (wake - 0.6) / 0.8));   // 先安靜一下，再慢慢動起來
      trail(dt);
      draw();
    },
    set(t) { if (t === wake) return; wake = t; u.T.value = Math.max(0, t - 1); turn = Math.floor(u.T.value * 0.5); u.beat.value = 0; gather(); draw(); },
  };
}
