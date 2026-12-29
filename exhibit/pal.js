// 從投影裡走出來的 MELU：照角色三視圖用幾何體建成的模型，沒有外部素材。
// 石膏就是場地：樹樁和林間空地，手機上排得窄一點。走路的腳步跟著實際移動的距離，腳不會打滑。
import * as THREE from "./vendor/three.module.min.js";

const HEIGHT = 7.15;                      // 三視圖上的總高，下面的尺寸都用同一個單位
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LEAVE = 3.5;                        // 對上後幾秒跳出來

// 可以站的地方，由左到右：[左, 右, 高, 前後, 種類]
const SPOTS = (tall) => (tall
  ? [[-1.09, -1.07, 1.02, 2.73], [-0.79, -0.77, 0.78, 2.89], [-0.51, -0.49, 0.57, 3.03], [-0.24, 0.3, 0.5, 3.12], [0.62, 0.62, 1.08, 2.95, "ball"], [1.02, 1.06, 0.82, 2.98]]
  : [[-2.23, -2.17, 1.05, 2.78], [-1.63, -1.57, 0.8, 2.98], [-1.08, -1.04, 0.58, 3.1], [-0.5, 0.4, 0.5, 3.12], [0.97, 0.97, 1.12, 2.95, "ball"], [1.88, 1.98, 0.84, 2.98]]
).map(([x0, x1, y, z, kind]) => ({ x0, x1, y, z, kind }));

// 圓角的橢球：e 越大越方
function pebble(hx, hy, hz, e = 2.5, flat = 0, nu = 48, nv = 32) {
  const g = new THREE.SphereGeometry(1, nu, nv), p = g.attributes.position, n = g.attributes.normal, h = [hx, hy, hz];
  for (let i = 0; i < p.count; i++) {
    const d = [p.getX(i), p.getY(i), p.getZ(i)], m = Math.pow(d.reduce((s, v) => s + Math.abs(v) ** e, 0), -1 / e), q = d.map((v) => v * m);
    const k = q.map((v, j) => (Math.sign(v) * Math.abs(v) ** (e - 1)) / h[j]), l = Math.hypot(...k) || 1;
    if (flat && q[1] < 0) { q[1] *= flat; k[1] = k[1] / flat; }
    p.setXYZ(i, ...q.map((v, j) => v * h[j])); n.setXYZ(i, ...k.map((v) => v / l));
  }
  return g;
}

export function createPal({ common, defines, shared, own }) {
  const u = { ...shared, flip: own.flip, stage: { value: 0 }, blink: { value: 0 }, joy: { value: 0 }, gaze: { value: new THREE.Vector2() }, lampAt: own.palLamp, fire: { value: new THREE.Vector3(1.5, 0.95, 3) }, power: { value: 1 } };
  const paint = (kind) => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, defines: { ...defines, KIND: kind }, uniforms: u,
    vertexShader: /* glsl */ `
      uniform float flip; varying vec3 vP, vN, vL, vM;
      void main(){ vL = position; vM = normal; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP * vec3(1., flip, 1.), 1.); }`,
    fragmentShader: common + /* glsl */ `
      uniform float stage, blink, joy, power; uniform vec2 gaze; uniform vec3 lampAt, fire; varying vec3 vP, vN, vL, vM;
      float rbox(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      float ink(float d){ return clamp(.5 - d / max(fwidth(d), 1e-4), 0., 1.); }
      void main(){
        const vec3 MINT = vec3(.17, .78, .42);
        #if KIND == 2
          gl_FragColor = vec4(MINT * (1.1 + .5 * power) * stage, 1.); return;
        #endif
        vec3 N = normalize(vN), V = normalize(cameraPosition - vP), alb = vec3(.034, .078, .058), own = vec3(0.);
        float metal = 1., glass = 0., shade = 1.;
        #if KIND == 1
          alb = vec3(.01, .015, .014); metal = .45;
        #elif KIND == 3                              // 頭：黑玻璃面罩、一圈框線、眼睛、嘴、背後的接縫
          if (vM.z > 0.) {
            vec2 f = vL.xy - vec2(0., -.24);
            float s = (pow(pow(abs(f.x) / 1.52, 3.) + pow(abs(f.y) / .88, 3.), 1. / 3.) - 1.) * .88;
            glass = ink(s);
            alb = mix(alb * mix(1., .3, ink(abs(s - .05) - .035)), vec3(.0022, .0045, .0036), glass);
            own += vec3(.05, .075, .065) * ink(abs(s + .012) - .014) * (.4 + .6 * step(0., f.y));
            vec2 e = vec2(abs(f.x - gaze.x) - .62, f.y - .13 - gaze.y);
            float h = .375 * max(1. - blink, .08), open = ink(rbox(e, vec2(.205, h), min(.17, h)));
            // 笑的時候：上緣是圓的，下面往上凹一道
            float smile = ink(rbox(e - vec2(0., .02), vec2(.225, .31), .2)) * ink(-(length((e + vec2(0., .34)) / vec2(.105, .36)) - 1.) * .105);
            vec2 m = vec2(f.x - gaze.x * .8, f.y + .25 - gaze.y * .8); float r = mix(.36, .33, joy);
            float mouth = max(abs(length(m) - r) - .055, m.y + mix(.21, .1, joy));
            own += vec3(.86, .87, .6) * 1.15 * max(mix(open, smile, step(.5, joy)), ink(mouth)) * glass;
          } else alb *= 1. - .75 * ink(abs(vL.x) - .03) * step(abs(vL.y + .1), .95);
          shade = .55 + .45 * smoothstep(-1.3, -.3, vL.y);
        #elif KIND == 4                              // 身體：胸口的燈、腰線、背後的散熱孔；脖子在頭的影子裡
          if (vM.z > 0.) {
            float d = length(vL.xy - vec2(0., 2.1));
            alb = mix(alb, vec3(.004, .008, .006), ink(d - .43)); alb = mix(alb, vec3(.03, .075, .055), ink(d - .36)); own += MINT * (1. + .5 * power) * ink(d - .27);
            own += MINT * .16 * power * exp(-max(d - .27, 0.) * 4.5);
            alb = mix(alb, vec3(.012, .02, .017), ink(rbox(vL.xy - vec2(-.8, 2.47), vec2(.15, .16), .06)));
          } else alb = mix(alb, vec3(.01, .02, .016), ink(rbox(vL.xy - vec2(0., 2.2), vec2(.37, .3), .04)) * (.55 + .45 * step(.5, fract(vL.y * 5.))));
          alb *= 1. - .7 * ink(abs(vL.y - 1.5) - .022);
          shade = mix(1., .22, smoothstep(2.35, 3.1, vL.y));
        #endif
        // 光：投影打在身上的顏色、月光、提燈的暖光（離得近就更金）、天線自己的光
        vec3 P = normalize(eye - vP), beam = slide(vP, 7.5), R = reflect(-V, N);
        vec3 W3 = fire - vP; float wd = dot(W3, W3); W3 = normalize(W3 + vec3(0., .1, .55));
        float warm = .5 + 1.1 / (1. + wd * 1.4);
        vec3 dif = beam * (.35 + .7 * max(dot(N, P), 0.));
        dif += vec3(.55, .75, 1.) * 1.0 * pow(max(dot(N, normalize(vec3(-.5, .85, .3))) * .75 + .25, 0.), 1.8);
        dif += vec3(1., .56, .2) * 4.2 * warm * pow(max(dot(N, W3), 0.), 1.5);
        vec3 a = lampAt - vP; float ad = dot(a, a); dif += MINT * power * .05 * (max(dot(N, normalize(a)), 0.) * .85 + .15) / (ad + .02);
        dif *= .3 + .7 * smoothstep(-1., .4, N.y);
        float nv = clamp(dot(N, V), 0., 1.), fr = pow(1. - nv, 4.);
        // 金屬會映出眼前這片森林：上面是月光，下面是草地
        vec3 env = textureLod(texA, vec2(.5, .47) + R.xy * vec2(.4, .43), 5.8).rgb * .85 + textureLod(texA, vec2(.5, .47) + R.xy * vec2(.4, .43), 7.).rgb * .7;
        vec3 spec = vec3(.8, .92, 1.) * (pow(max(dot(R, normalize(vec3(-.45, .72, .52))), 0.), 60.) * 2.2 + smoothstep(.55, .8, R.y) * smoothstep(.4, -.15, R.x) * .15);
        spec += vec3(1., .62, .26) * warm * (pow(max(dot(R, W3), 0.), 5.) * 1.9 + pow(max(dot(R, W3), 0.), 60.) * 1.6);
        vec3 tint = mix(vec3(1.), vec3(.66, .8, .64), metal * (1. - glass));
        float k = mix(.3 * metal + .05, .035, glass) + fr * mix(.55, .4, glass);
        vec3 col = (alb * dif + (env + spec * mix(1., .75, glass)) * tint * k) * shade + own;
        gl_FragColor = vec4(col * stage, 1.);
      }`,
  });
  const M = [0, 1, 2, 3, 4].map(paint), root = new THREE.Group();
  root.visible = false;
  const add = (to, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, M[m]); o.position.set(x, y, z); o.frustumCulled = false; o.renderOrder = 5; to.add(o); return o; };
  const group = (to, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); to.add(o); return o; };
  const rod = (r, l, m, to, y = 0) => add(to, new THREE.CapsuleGeometry(r, l, 8, 20), m, 0, y, 0);

  // ── 身體 ──
  const torso = group(root), profile = new THREE.SplineCurve([[0.02, 1.05], [0.62, 1.08], [1.0, 1.28], [1.2, 1.68], [1.2, 2.05], [1.07, 2.5], [0.82, 2.88], [0.5, 3.16], [0.3, 3.3]].map((p) => new THREE.Vector2(...p)));
  const egg = new THREE.LatheGeometry(profile.getPoints(48), 64); egg.scale(1.02, 1, 0.95); egg.computeVertexNormals();
  { const n = egg.attributes.normal, p = egg.attributes.position; for (let i = 0; i < p.count; i++) if (n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
  add(torso, egg, 4);
  // ── 頭 ──
  const head = group(torso, 0, 3.2);
  add(head, pebble(2.07, 1.37, 1.86, 2.55, 0, 80, 56), 3, 0, 1.3);
  // 耳機：一條貼著頭的帶子，兩邊耳罩，外緣一圈會亮
  const band = new THREE.CatmullRomCurve3(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI, c = Math.cos(a), s = Math.sin(a), m = Math.pow(Math.abs(c) ** 2.6 + Math.abs(s) ** 2.6, -1 / 2.6); return new THREE.Vector3(c * m * 2.23, 1.18 + s * m * 1.62, -0.12); }));
  add(head, new THREE.TubeGeometry(band, 72, 0.085, 12), 1);
  const cups = [-1, 1].map((s) => {
    const cup = group(head, s * 2.1, 1.18, -0.12); cup.rotation.z = -s * Math.PI / 2;
    add(cup, pebble(0.6, 0.27, 0.6, 3), 1, 0, 0.02);
    add(cup, pebble(0.45, 0.2, 0.45, 2.6), 0, 0, 0.2);
    add(cup, new THREE.TorusGeometry(0.51, 0.055, 12, 48), 2, 0, 0.2).rotation.x = Math.PI / 2;
    return cup;
  });
  const mast = group(head, 0, 2.66);
  add(mast, pebble(0.22, 0.1, 0.22, 3), 1, 0, 0.04);
  const wire = rod(0.075, 0.5, 0, mast, 0.34); wire.rotation.z = -0.2; wire.position.x = 0.06;
  const halo = add(mast, new THREE.TorusGeometry(0.4, 0.055, 14, 56), 2, 0.14, 0.92), bulb = add(mast, new THREE.SphereGeometry(0.2, 28, 20), 2, 0.14, 0.92);
  halo.rotation.y = 0.25;
  // ── 手 ──
  const arms = [-1, 1].map((s) => {
    const sh = group(torso, s * 0.98, 2.68), up = rod(0.18, 0.42, 0, sh, -0.24), el = group(sh, 0, -0.5);
    rod(0.17, 0.32, 0, el, -0.2);
    const cuff = add(el, new THREE.CylinderGeometry(0.25, 0.27, 0.14, 28), 1, 0, -0.46);
    const hand = group(el, 0, -0.78);
    add(hand, pebble(0.37, 0.33, 0.31, 2.3), 0);
    [-0.19, 0.17].forEach((x, i) => { add(hand, new THREE.CapsuleGeometry(0.135, 0.16, 8, 18), 0, x, -0.3, 0.02); add(hand, pebble(0.1, 0.12, 0.12, 2.2, 0, 20, 14), 2, x, -0.37 - i * 0.02, 0.06); });
    add(hand, new THREE.CapsuleGeometry(0.1, 0.1, 8, 16), 0, -s * 0.33, -0.02, 0.12);
    return { s, sh, el, up, cuff, hand };
  });
  // ── 腳 ──
  const legs = [-1, 1].map((s) => {
    const foot = group(root, s * 0.48);
    add(foot, pebble(0.46, 0.56, 0.6, 2.5, 0.05), 0, 0, 0.13, 0.12);
    add(foot, pebble(0.475, 0.1, 0.62, 3.4), 1, 0, 0.09, 0.12);
    add(foot, new THREE.CylinderGeometry(0.24, 0.27, 0.13, 28), 1, 0, 0.7, -0.05);
    const leg = add(root, new THREE.CylinderGeometry(0.18, 0.18, 1, 24), 0);
    return { s, foot, leg };
  });

  // ── 燈的光暈：永遠面向鏡頭的一小片柔光 ──
  const glows = [[bulb, 1.9, 0.42], [cups[0], 1.15, 0.2], [cups[1], 1.15, 0.2], [arms[0].hand, 0.95, 0.13], [arms[1].hand, 0.95, 0.13]].map(([on, r, a]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { flip: own.flip, stage: u.stage, power: u.power, size: { value: 1 }, amp: { value: a } },
      vertexShader: `uniform float flip, size; varying vec2 vUv; void main(){ vUv = position.xy; vec4 c = modelMatrix * vec4(0., 0., 0., 1.); c.y *= flip; vec4 v = viewMatrix * c; v.xyz += vec3(position.xy * size, size * .35); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform float stage, power, amp; varying vec2 vUv; void main(){ float d = length(vUv), k = max(1. - d, 0.); gl_FragColor = vec4(vec3(.16, .85, .5) * (k * k * k * .7 + exp(-d * d * 14.) * .3) * smoothstep(1., .8, d) * amp * power * stage, 0.); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 7; on.add(m);
    return { m, r };
  });
  // ── 落地揚起的一點石膏粉 ──
  const D = 16, dust = { p: new Float32Array(D * 3), v: Array.from({ length: D }, () => [0, 0, 0]), a: new Float32Array(D), age: 9 };
  const cloud = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...u, view: own.view, grow: { value: 0 }, fade: { value: 0 } }, defines,
    vertexShader: `uniform float flip, grow; uniform vec2 view; attribute float big; varying vec3 vP; void main(){ vP = position; gl_Position = flip < 0. ? vec4(9.) : projectionMatrix * viewMatrix * vec4(position, 1.); gl_PointSize = big * grow * projectionMatrix[1][1] * view.y * .5 / gl_Position.w; }`,
    fragmentShader: common + `uniform float fade, stage; varying vec3 vP; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4((slide(vP, 6.) * .9 + vec3(.1, .12, .14)) * stage, pow(max(1. - d, 0.), 1.6) * fade); }`,
  }));
  cloud.geometry.setAttribute("position", new THREE.BufferAttribute(dust.p, 3)); cloud.geometry.setAttribute("big", new THREE.BufferAttribute(dust.a, 1));
  cloud.frustumCulled = false; cloud.renderOrder = 6; cloud.visible = false;
  function puff(force) {
    for (let i = 0; i < D; i++) {
      const a = (i / D) * 6.283 + Math.random() * 0.4, s = unit * (3 + Math.random() * 4) * force;
      dust.p.set([x + Math.cos(a) * unit * 0.9, y + unit * 0.12, z + Math.sin(a) * unit * 0.6], i * 3);
      dust.v[i] = [Math.cos(a) * s, unit * (0.8 + Math.random() * 1.8) * force, Math.sin(a) * s * 0.5]; dust.a[i] = unit * (1 + Math.random() * 1.1);
    }
    dust.age = 0; dust.force = force; cloud.visible = true;
  }
  function settle(dt) {
    if (!cloud.visible) return;
    dust.age += dt; const k = Math.exp(-dt * 5);
    for (let i = 0; i < D; i++) for (let j = 0; j < 3; j++) { dust.v[i][j] *= k; dust.p[i * 3 + j] += dust.v[i][j] * dt; }
    cloud.geometry.attributes.position.needsUpdate = cloud.geometry.attributes.big.needsUpdate = true;
    cloud.material.uniforms.grow.value = 1 + dust.age * 1.6; cloud.material.uniforms.fade.value = 0.2 * dust.force * smooth(0.9, 0.05, dust.age);
    if (dust.age > 0.9) cloud.visible = false;
  }
  const say = (name, force = 1) => { if (api.on) api.on(name, force, x); };

  // ── 狀態 ──
  let spots = [], unit = 0.1, born = null, tall = false;
  let clock, mode, at, x, y, z, v, yaw, phase, gait, hop, crouch, squash, squashV, waving, joy, whip, whipV, lean, balance, dance, idle, stroll, blinkAt, glow, size, turn, lookX, lookY, flap, flapV, push, tread;
  const lamp = own.palLamp.value, foot = own.pal.value, V3 = THREE.Vector3, up = new V3(0, 1, 0), t0 = new V3(), t1 = new V3();
  function reset() {
    clock = 0; mode = "home"; at = 3; v = yaw = phase = gait = crouch = squash = squashV = joy = whip = whipV = lean = balance = dance = idle = lookX = lookY = turn = flap = flapV = push = 0; tread = [1, 1]; cloud.visible = false;
    waving = -1; stroll = null; blinkAt = 2; glow = 0; size = 1; hop = null;
    root.visible = false; own.palOn.value = 0;
  }
  const locate = (px) => {
    let best = 0, d = 1e9;
    spots.forEach((s, i) => { const e = Math.max(s.x0 - px, px - s.x1, 0) + (i === at ? -0.04 : 0); if (e < d) { d = e; best = i; } });
    return [best, clamp(px, spots[best].x0, spots[best].x1)];
  };
  function leap(to, tx, high) {
    const s = spots[to], d = Math.hypot(tx - x, s.y - y, s.z - z);
    hop = { x, y, z, tx, ty: s.y, tz: s.z, to, t: 0, dur: 0.34 + 0.2 * Math.sqrt(d) + (high ? 0.16 : 0), h: 0.1 + 0.16 * d + Math.abs(s.y - y) * 0.32 + (high || 0) };
    mode = "hop"; crouch = 0; v = 0; say("hop", clamp(0.5 + d * 0.5, 0.5, 1));
  }

  function think(dt, env) {
    clock += dt;
    if (mode === "home") {
      if (clock < LEAVE) return;
      mode = "duck"; crouch = 0; say("born");
    }
    // 圖上那一隻先自己縮一下；要跳的那一格才換成立體的，同樣的位置、大小、舉手的姿勢，一出現就已經在動
    if (mode === "duck") {
      crouch += dt; if (crouch < 0.3) return;
      const s = spots[3]; ({ x, y, z } = born); size = born.size; yaw = 0; glow = 1.4; root.visible = true;
      leap(3, tall ? s.x0 : (s.x0 + s.x1) / 2, 0.34); hop.dur = 0.95; hop.first = true;
    }
    if (mode === "hop") {
      hop.t += dt / hop.dur;
      const k = Math.min(hop.t, 1);
      x = hop.x + (hop.tx - hop.x) * k; z = hop.z + (hop.tz - hop.z) * k; y = hop.y + (hop.ty - hop.y) * k + hop.h * 4 * k * (1 - k);
      if (hop.first) size = born.size + (1 - born.size) * smooth(0, 0.8, k);
      if (k === 1) {
        at = hop.to; squashV += 2.6 + hop.h * 3; whipV -= 5 * Math.sign(hop.tx - hop.x); flapV += 9 + hop.h * 14;
        { const f = clamp(0.45 + hop.h * 1.3, 0.5, 1.1); y = hop.ty; puff(f); say("land", f); }
        if (hop.first || hop.cheer) { waving = 0; idle = 0; say("hello"); }
        hop = null; mode = "stand"; size = 1; y = spots[at].y;
      }
      return;
    }
    // 站著或走著
    idle += dt;
    let [to, tx] = env.aim == null ? [at, x] : locate(env.aim);
    if (env.still > 8 || env.aim == null) {                 // 沒人理就自己逛一逛
      if (idle > 6 && !env.playing) { stroll = locate(spots[0].x0 + Math.random() * (spots.at(-1).x1 - spots[0].x0)); if (stroll[0] === at && Math.abs(stroll[1] - x) < 0.15) stroll = [clamp(at + (Math.random() < 0.5 ? -1 : 1), 0, spots.length - 1), null]; if (stroll[1] == null) stroll[1] = spots[stroll[0]].x0; idle = -1; }
      [to, tx] = stroll || [at, x];
    } else stroll = null;
    if (waving >= 0) { v *= Math.exp(-dt * 12); return; }     // 揮手的時候先站好
    const s = spots[at], dir = Math.sign(to - at), goal = dir > 0 ? s.x1 : dir < 0 ? s.x0 : tx, d = goal - x;
    const near = Math.abs(d) < (Math.abs(v) > 0.01 || dir ? 0.012 : 0.07);
    if (near) {
      v *= Math.exp(-dt * 14);
      if (dir) { crouch += dt; if (crouch > 0.13) leap(at + dir, dir > 0 ? spots[at + dir].x0 : spots[at + dir].x1); }
      if (dir) idle = 0;
    } else {
      crouch = 0; idle = Math.min(idle, 0);
      const top = unit * 7.4, w = Math.sign(d) * Math.min(top, Math.sqrt(2 * unit * 34 * Math.abs(d)) + unit * 0.4);
      const was = v; v += (w - v) * (1 - Math.exp(-dt * 9)); whipV -= (v - was) * 9; push += ((v - was) / (unit * 7.4)) * 0.9;
      const nx = x + v * dt; x = (goal - x) * (goal - nx) <= 0 ? goal : nx;
      phase += (v * dt * Math.PI) / (unit * 1.25);
    }
  }

  function pose(dt, env) {
    const ease = (r) => 1 - Math.exp(-dt * r), U = unit * size, fly = mode === "hop" ? Math.sin(Math.PI * Math.min(hop.t, 1)) : 0, run = Math.min(Math.abs(v) / (unit * 6.4), 1);
    gait += (run - gait) * ease(14);
    // 有重量的東西：落地的壓縮、天線的甩動，都用彈簧
    squashV += (-squash * 420 - squashV * 19) * dt; squash += squashV * dt;
    whipV += (-whip * 190 - whipV * 7) * dt; whip += whipV * dt;
    flapV += (-flap * 150 - flapV * 11) * dt; flap += flapV * dt; push *= Math.exp(-dt * 6);
    const bend = smooth(0, 0.13, crouch) * 0.13, sq = clamp(squash, -0.12, 0.2) + bend - fly * 0.06;
    const ball = spots[at].kind === "ball" && mode === "stand";
    balance += ((ball ? 1 : 0) - balance) * ease(6);
    dance += ((env.playing && mode === "stand" && gait < 0.1 && waving < 0 ? 1 : 0) - dance) * ease(4);
    if (waving >= 0) { waving += dt; if (waving > 1.9) waving = -1; }
    const sit = hop && hop.first ? smooth(0.32, 0, hop.t) : 0;   // 剛離開圖的時候，手腳還是坐著揮手的樣子
    const hi = waving >= 0 ? smooth(0, 0.22, waving) * smooth(1.9, 1.6, waving) : sit;
    const glad = hi > 0.2 || fly > 0.3 || dance > 0.5; u.joy.value = glad ? 1 : 0;
    // 走路時側身，但臉還是朝觀眾多一點；停下來轉回正面
    const moon = !env.gaze && mode === "stand" && gait < 0.05 && idle > 1.5 ? smooth(1.5, 2.4, idle) : 0;   // 閒著就抬頭看月亮
    const gx = moon ? clamp(((tall ? -1.4 : -0.7) - x) * 0.5, -0.8, 0.8) * moon : env.gaze ? clamp((env.gaze.x - x) * 0.55, -1, 1) : 0, gy = moon ? 0.55 * moon : env.gaze ? clamp((env.gaze.y - (y + 5 * U)) * 0.5, -0.5, 0.6) : 0;
    const face = mode === "hop" ? clamp((hop.tx - hop.x) * 3, -1, 1) * (hop.first ? 0.5 : 0.95) : gait > 0.12 && v ? Math.sign(v) * 1.12 : waving >= 0 ? 0 : gx * 0.35;
    turn += ((face - yaw) * 90 - turn * 17) * dt; yaw += turn * dt;
    lookX += (gx - lookX) * ease(7); lookY += (gy - lookY) * ease(7);
    if (clock > blinkAt) blinkAt = clock + 0.16 + 1.8 + Math.random() * 3.4;
    const toBlink = blinkAt - clock; u.blink.value = toBlink < 0.16 ? Math.sin((toBlink / 0.16) * Math.PI) : 0;

    const wob = balance * (Math.sin(clock * 2.7) * 0.075 + Math.sin(clock * 6.1) * 0.03), beat = clock * 7.4;
    root.position.set(x, y, z); root.scale.setScalar(U); root.rotation.set(0, yaw, 0);
    const breathe = Math.sin(clock * 2.1) * 0.012 * (1 - gait), groove = dance * Math.abs(Math.sin(beat / 2)) * 0.16;
    torso.position.set(balance * Math.sin(clock * 2.7) * 0.1, -sq * 1.6 + gait * (0.12 * Math.abs(Math.sin(phase)) - 0.05) - groove, 0);
    torso.scale.set(1 + sq * 0.45, 1 - sq * 0.8 + breathe, 1 + sq * 0.45);
    lean += (gait * 0.13 + Math.abs(push) * Math.sign(push * v || 1) * 0.35 + (mode === "hop" ? 0.12 * Math.cos(Math.PI * hop.t) : 0) - lean) * ease(10);
    torso.rotation.set(lean, gait * 0.1 * Math.cos(phase), wob + gait * 0.055 * Math.sin(phase) + dance * 0.07 * Math.sin(beat / 2));
    head.rotation.set(-lean * 0.7 - lookY * 0.35 - squash * 0.5 + gait * 0.03 * Math.cos(phase * 2) - hi * 0.06, clamp(lookX * 0.6 - yaw * (0.32 + 0.2 * hi), -0.75, 0.75), -wob * 0.8 - gait * 0.03 * Math.sin(phase) + hi * 0.1 + dance * 0.09 * Math.sin(beat / 2 + 0.6));
    u.gaze.value.set(clamp(lookX * 0.2, -0.2, 0.2), clamp(lookY * 0.2, -0.1, 0.12));
    mast.rotation.set(squash * 1.2, 0, clamp(whip * 0.16, -0.5, 0.5) - wob);

    arms.forEach(({ s, sh, el, hand }) => {
      const wave = s < 0 ? hi : 0, swing = Math.sin(phase) * 0.75 * gait * s, wide = 0.3 + gait * 0.05 + fly * 1.25 + balance * (1.15 + Math.sin(clock * 2.7 + s) * 0.22) + dance * (0.35 + 0.3 * Math.sin(beat / 2 + s)) + clamp(flap, -0.25, 0.8) * (1 - balance);
      sh.rotation.set(swing * (1 - wave) - lean, 0, s * (wide * (1 - wave) + 1.6 * wave));
      sh.scale.y = 1 + 0.32 * wave;
      el.rotation.set(-0.35 * gait - 0.12, 0, s * (-0.22 * (1 - fly) * (1 - balance) * (1 - wave) + wave * (0.72 + 0.42 * Math.sin((waving - 0.15) * 13))));
      hand.rotation.z = s * wave * 0.25 * Math.sin((waving - 0.22) * 13);
    });
    const c = Math.cos(yaw), k = Math.sin(yaw);
    legs.forEach(({ s, foot: f, leg }, i) => {
      const w = (((phase * Math.sign(v || 1) + i * Math.PI) / (2 * Math.PI)) % 1 + 1) % 1, half = 0.625, sw = (w - 0.5) * 2;
      const off = (w < 0.5 ? half * (1 - 4 * w) : -half * Math.cos(Math.PI * sw)) * gait * Math.sign(v || 1), lift = w < 0.5 ? 0 : Math.sin(Math.PI * sw) * 0.36 * gait;
      const roll = w < 0.5 ? -0.3 * smooth(0.12, 0, w) + 0.42 * smooth(0.36, 0.5, w) : 0.42 * smooth(0.3, 0, sw) - 0.3 * smooth(0.6, 1, sw);   // 腳跟先著地，最後用腳尖推
      if (tread[i] >= 0.5 && w < 0.5 && gait > 0.25 && mode === "stand") say("step", 0.6 + 0.4 * gait);
      tread[i] = w;
      const tap = dance * Math.max(0, Math.sin(beat / 2 + i * Math.PI)) * 0.1;
      // 世界座標的前後，換回身體的方向
      f.position.set(s * (0.48 + balance * 0.05) + off * c, lift + Math.abs(roll) * 0.14 * gait + fly * (0.12 + 0.1 * i) + tap + sit * 0.3, off * k + fly * (i ? 0.3 : -0.3) + sit * 0.5);
      f.rotation.set(roll * gait + fly * 0.45, s * 0.1 + balance * s * 0.25, balance * -s * 0.16);
      t0.copy(f.position).add(t1.set(0, 0.66, -0.05).applyEuler(f.rotation));
      t1.set(s * 0.47, 1.5, 0).applyEuler(torso.rotation).add(torso.position).sub(t0);
      leg.scale.set(1, t1.length(), 1); leg.position.copy(t0).addScaledVector(t1, 0.5); leg.quaternion.setFromUnitVectors(up, t1.normalize());
    });
    glow += ((env.playing ? 1.25 + 0.35 * Math.sin(beat) : 1 + 0.12 * Math.sin(clock * 3)) + hi * 0.7 - glow) * ease(5);
    u.power.value = glow;
    glows.forEach(({ m, r }) => { m.material.uniforms.size.value = r * U; });
    root.updateMatrixWorld(true);
    bulb.getWorldPosition(lamp);
    own.palHead.value.set(0, 1.3, 0).applyMatrix4(head.matrixWorld); own.palBody.value.set(0, 2, 0).applyMatrix4(torso.matrixWorld);
    foot.set(x, y, z, U); own.palOn.value = root.visible ? 1 : 0; own.palGlow.value = glow;
  }

  const api = {
    cloud, on: null, root, materials: M, reset,
    // 換成直式或橫式的場地；home 是牆上那一隻在空間裡的位置
    fit(t, home) { tall = t; spots = SPOTS(t); unit = (t ? 0.6 : 0.72) / HEIGHT; born = home; born.size = home.h / (unit * HEIGHT); reset(); },
    step(dt, env) { for (let n = Math.max(1, Math.ceil(dt / 0.017)), i = 0; i < n; i++) { think(dt / n, env); if (root.visible) pose(dt / n, env); settle(dt / n); } },
    // 換場地：打到石膏的光線要照新的那一組算
    place(d) { for (const m of [...Object.values(M), cloud.material]) { for (const k of ["NB", "NC", "STILLS", "CITY", "SKY"]) delete m.defines[k]; Object.assign(m.defines, d); m.needsUpdate = true; } },
    lantern(...p) { u.fire.value.set(...p); },
    set stage(s) { u.stage.value = s; },
    get out() { return mode === "home" || mode === "duck" ? 0 : 1; },
    get duck() { return mode === "duck" ? smooth(0, 0.26, crouch) : 0; },
    get busy() { return root.visible && (mode !== "stand" || gait > 0.02 || waving >= 0 || dance > 0.05 || Math.abs(squash) > 0.004 || Math.abs(turn) > 0.05); },
    get state() { return { mode, at, x: +x?.toFixed(2), y: +y?.toFixed(2), waving: waving >= 0 }; },
    get center() { return t0.set(x, y + unit * size * 3.7, z); },
    get radius() { return unit * size * 3.9; },
    hello() { if (mode !== "stand" || waving >= 0) return; idle = 0; leap(at, x, 0.08); hop.cheer = true; },
  };
  reset();
  return api;
}
