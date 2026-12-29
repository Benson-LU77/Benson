// B面 唱片箱：說明裡可以操作的那支手機。間距、弧線、傾斜、收起與黑膠滑出的時間，照 App 的 crateMath／crateScroll／crateGlow。
// 只有翻找與拿出來兩件事：不放分數、不連外、不記錄。
import { carton, STAGE_AT, OPEN_END } from "./crate-box.js?v=1";
const DISCS = [
  ["laroux", "Old Flames", "La Roux"], ["fontaines", "Dopamine Chamber", "Fontaines D.C."], ["u2", "Carnaval de Luz", "U2"],
  ["shygirl", "SWALLOW!", "Shygirl"], ["qotsa", "Perfecth", "Queens of the Stone Age"], ["yeule", "a+e", "yeule"],
  ["paloma", "The Architect", "Paloma Faith"], ["rex", "Dream Fatigue", "Rex Orange County"], ["gabriel", "o\\i", "Peter Gabriel"],
];
const N = DISCS.length, STEP = 260, SLEEVE = 212, W = 402, CY = 367, DOWN = 34;       // DOWN：拿出來時封套往下一點，讓黑膠和字有位置
const DIM = [1, 0.95, 0.62, 0.28, 0], LIFT = [0, 6, 10, 13, 13], STACK = [1, 0.85, 0.6, 0.35, 0];
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), at = (l, a) => { const k = Math.min(l.length - 2, Math.floor(a)); return mix(l[k], l[k + 1], Math.min(1, a - k)); };
const out = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4), band = (o) => 0.6 * (1 - 1 / ((o * 0.55) / 0.6 + 1));       // 拉過頭尾：拉得動，會彈回
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };

export function crate(host, scroller) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), src = (n) => new URL(`bside/crate/${n}.webp`, import.meta.url).href;
  const phone = el("div", "crate__phone"), view = el("div", "crate__view"), tilt = el("div", "crate__screen"), disc = el("div", "crate__disc"), shade = el("div", "crate__shade"), info = el("div", "crate__info"), title = el("p", "crate__title"), artist = el("p", "crate__artist"), num = el("p", "crate__num"), say = el("p", "crate__say"), shell = el("i", "crate__shell");
  const glows = DISCS.map(([n]) => { const g = el("i", "crate__glow"); g.style.backgroundImage = `url(${src(n + "-glow")})`; return g; });
  const sleeves = DISCS.map(([n]) => { const s = el("i", "crate__sleeve"); s.style.backgroundImage = `url(${src(n)})`; s.append(el("b")); return s; });
  shell.style.backgroundImage = `url(${src("shell")})`; info.append(num, title, artist); disc.append(el("i"));
  const top = el("div", "crate__top"); top.innerHTML = '<span>9:41</span><em></em><svg viewBox="0 0 26 13" width="26" height="13" fill="none"><rect x=".5" y=".5" width="22" height="12" rx="3.6" stroke="#fff" stroke-opacity=".45"/><rect x="2" y="2" width="19" height="9" rx="2.3" fill="#fff"/><path d="M24.2 4.4v4.2c.9-.3 1.4-1.1 1.4-2.1s-.5-1.8-1.4-2.1z" fill="#fff" fill-opacity=".5"/></svg>';
  const stage = el("div", "crate__stage"), box = carton(DISCS.map(([n]) => [src(n), src(n + "-glow")]), N), back = el("button", "crate__back"); back.type = "button"; back.tabIndex = -1; back.setAttribute("aria-label", "蓋回箱子");
  stage.append(...glows, shade, disc, ...sleeves, info); tilt.append(stage, box.root, back, top); view.append(tilt); phone.append(view, shell); host.prepend(phone); host.append(say);
  say.setAttribute("aria-live", "polite");
  Object.assign(phone, { tabIndex: 0 }); phone.setAttribute("role", "group");
  // 箱子：shut 蓋著、opening 正在開、open 可以翻
  let state = "", lidAt = 0, skip = false, shutAt = 0, nodAt = 0, nodder = 0;
  const name = (s) => { state = s; host.dataset.state = s; phone.setAttribute("aria-label", s === "open" ? `唱片箱，共 ${N} 張。上下鍵翻找，Enter 拿出一張，再按一次放回去` : `唱片箱，共 ${N} 張。按 Enter 打開`); };
  const open = () => { if (state !== "shut") return; name("opening"); lidAt = performance.now(); skip = false; shutAt = 0; say.textContent = "唱片箱打開了"; wake(); };
  const shut = () => { if (state !== "open") return; pull(0); name("shut"); shutAt = performance.now(); wake(); };
  back.addEventListener("pointerdown", (e) => e.stopPropagation()); back.addEventListener("click", (e) => { e.stopPropagation(); shut(); });
  function chest(t) {
    if (state === "opening") {
      const quick = calm.matches || skip, ms = t - lidAt, p = quick ? clamp(ms / 200, 0, 1) : clamp((ms - STAGE_AT) / (OPEN_END - STAGE_AT), 0, 1);
      if (!quick) box.draw(ms, nodAt); box.root.style.opacity = quick ? (1 - p).toFixed(3) : ""; stage.style.opacity = p.toFixed(3);
      if (p < 1) return true; name("open"); box.root.style.visibility = "hidden"; return false;
    }
    if (shutAt) {       // 蓋回去：唱片淡掉，箱子從下面一點回到原位
      const ms = calm.matches ? 9999 : t - shutAt, a = clamp(ms / 240, 0, 1), b = out((ms - 160) / 560); box.root.style.visibility = ""; box.draw(0, 0); stage.style.opacity = (1 - a).toFixed(3); box.root.style.opacity = b.toFixed(3); box.root.style.transform = `translateY(${((1 - b) * 46).toFixed(1)}px)`;
      if (b < 1) return true; shutAt = 0; box.root.style.transform = ""; pos = goal = 1; span = 0; seen = -1; return false;
    }
    if (nodder) { const p = 0.78 + (t - nodder) / 4200; nodAt = p < 0.93 ? p : 0; if (!nodAt) nodder = 0; box.draw(0, nodAt); return !!nodder; }
    return false;
  }
  // 沒人碰的時候，蓋子每隔幾秒輕輕動一下
  const nodLoop = setInterval(() => { if (!phone.isConnected) return clearInterval(nodLoop); if (state === "shut" && !shutAt && quiet && !calm.matches) { nodder = performance.now(); wake(); } }, 4200);

  let pos = 1, goal = 1, from = 0, t0 = 0, span = 0, out0 = 0, show = 0, showTo = 0, showAt = 0, rise = 1, riseAt = 0, live = 0, drag = null, seen = -1, held = -1, aim = 0, scale = 1;
  const near = () => clamp(Math.round(pos), 0, N - 1);
  function glide(to, quick) { goal = clamp(to, 0, N - 1); from = pos; t0 = performance.now(); span = calm.matches ? 1 : quick || Math.min(700, 260 + Math.abs(goal - pos) * 60); wake(); }
  function pull(on) { if (showTo === on) return; showTo = on; phone.classList.toggle("is-out", !!on); if (on) { const d = DISCS[goal]; say.textContent = `${d[1]}，${d[2]}`; } wake(); }
  let quiet = false; const still = (v) => { if (quiet !== v) { quiet = v; dispatchEvent(new CustomEvent("crate", { detail: v })); } };       // 手機在畫面裡的時候請後面的牆停一下
  function wake() { if (!live && phone.isConnected) live = requestAnimationFrame(tick); }
  function tick(t) {
    live = 0; if (!phone.isConnected) return; let busy = !!drag;
    if (!drag && span) { const k = out((t - t0) / span); pos = mix(from, goal, k); if (t - t0 >= span) { pos = goal; span = 0; } else busy = true; }
    // 黑膠只屬於拿出來的那一張（held）：換一張之前，先讓它收回自己的封套
    if (showTo && held !== goal && !show) { held = goal; disc.style.setProperty("--label", held % 2 ? "#603cf0" : "#ddf35b"); }
    const want = showTo && held === goal ? 1 : 0; if (want !== aim) { aim = want; out0 = show; showAt = t; }
    if (aim && Math.abs(goal - pos) > 0.02 && !show) showAt = t;
    else if (show !== aim) { const k = calm.matches ? 1 : out((t - showAt) / (aim ? 520 : 320)); show = k > 0.999 ? aim : mix(out0, aim, k); }
    if (show !== showTo) busy = true;
    if (chest(t)) busy = true;
    if (state !== "shut" || shutAt) draw(); if (busy) wake();
  }
  function draw() {
    let disk = "", under = 0;
    sleeves.forEach((s, i) => {
      const d = i - pos, a = Math.abs(d); if (a >= 4) { s.style.opacity = 0; return; }
      const up = out(clamp(rise * 1.7 - clamp(d, 0, 3) * 0.2, 0, 1)), dark = a <= 1 ? 0.58 * a : 0.58 + 0.12 * (Math.min(a, 3) - 1);
      const place = `translate(${mix((200 * d * d) / 9, -47, show).toFixed(2)}px, ${(mix(d * STEP, DOWN - at(LIFT, a), show) + (1 - up) * 620).toFixed(2)}px) rotate(${(mix(-9 * d, 0, show) + (1 - up) * 14).toFixed(3)}deg) scale(${mix(1 - 0.07 * Math.min(a, 3), 1, show).toFixed(4)})`; s.style.transform = place; if (i === held) { disk = place; under = 999 - Math.round(a * 100) * 2 - (d > 0 ? 1 : 0); }
      s.style.opacity = mix(at(DIM, a), at(STACK, a), show).toFixed(3); s.style.zIndex = 1000 - Math.round(a * 100) * 2 - (d > 0 ? 1 : 0); s.firstChild.style.opacity = dark.toFixed(3);
      s.style.setProperty("--cast", (1 - Math.min(1, a) * show).toFixed(2));
    });
    glows.forEach((g, i) => { const o = 0.7 * Math.max(0, 1 - Math.abs(i - clamp(pos, 0, N - 1))) * out(rise * 1.2); g.style.opacity = o.toFixed(3); g.style.transform = `translate(${(-30 * show).toFixed(1)}px, ${mix((i - pos) * 90, DOWN, show).toFixed(1)}px) scale(8.883)`; });
    disc.style.visibility = show > 0.01 && disk ? "" : "hidden"; if (disk) { disc.style.transform = `${disk} translateX(${(94 * show).toFixed(2)}px)`; disc.style.zIndex = under; }       // 跟著自己那張走，永遠在它後面
    const i = clamp(goal, 0, N - 1), s = clamp((show - 0.55) / 0.45, 0, 1); info.style.opacity = s.toFixed(3); info.style.transform = `translateY(${((1 - s) * 10).toFixed(1)}px)`;
    if (seen !== i && (showTo || !show)) { seen = i; num.textContent = `${String(i + 1).padStart(2, "0")} / ${String(N).padStart(2, "0")}`; title.textContent = DISCS[i][1]; artist.textContent = DISCS[i][2]; }
  }
  // 點在哪一張：離中間近的在上面
  function hit(x, y) {
    if (show > 0.5) return Math.abs(x - (W / 2 - 47)) < SLEEVE / 2 + 6 && Math.abs(y - CY - DOWN) < SLEEVE / 2 + 6 ? near() : -1;
    return [...DISCS.keys()].sort((a, b) => Math.abs(a - pos) - Math.abs(b - pos)).find((i) => { const d = i - pos, a = Math.abs(d); if (a > 2.6) return false; const r = (9 * d * Math.PI) / 180, dx = x - W / 2 - (200 * d * d) / 9, dy = y - CY - d * STEP, h = (SLEEVE / 2) * (1 - 0.07 * a); return Math.abs(dx * Math.cos(r) - dy * Math.sin(r)) < h && Math.abs(dx * Math.sin(r) + dy * Math.cos(r)) < h; }) ?? -1;
  }
  function tap(x, y) { const i = hit(x, y); if (showTo) return pull(0); if (i < 0) return; if (i !== near() || Math.abs(pos - i) > 0.01) glide(i, 260); else goal = i; pull(1); }
  // 滑鼠上下拖；手指左右滑，上下留給讀頁面
  view.addEventListener("pointerdown", (e) => { if (e.button || state !== "open") { tapped = e.button ? null : { x: e.clientX, y: e.clientY }; return; } drag = { x: e.clientX, y: e.clientY, p: pos, far: 0, v: 0, t: performance.now(), last: pos, touch: e.pointerType !== "mouse" }; span = 0; view.setPointerCapture(e.pointerId); });
  view.addEventListener("pointermove", (e) => {
    if (!drag) return; const move = drag.touch ? e.clientX - drag.x : e.clientY - drag.y; drag.far = Math.max(drag.far, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); if (drag.far < 7) return;
    if (showTo) pull(0); phone.classList.add("is-held");
    const raw = drag.p - move / scale / (drag.touch ? 190 : STEP); pos = raw < 0 ? -band(-raw) : raw > N - 1 ? N - 1 + band(raw - N + 1) : raw;
    const t = performance.now(), dt = t - drag.t; if (dt > 0) { drag.v = mix(drag.v, ((pos - drag.last) / dt) * 1000, 0.5); drag.last = pos; drag.t = t; } goal = near(); used(); wake();
  });
  const drop = (e, lost) => { if (!drag) return; const d = drag; drag = null; phone.classList.remove("is-held"); if (d.far < 7) { if (!lost) { const b = view.getBoundingClientRect(); used(); tap((e.clientX - b.left) / scale, (e.clientY - b.top) / scale); } return glideBack(); } glide(Math.round(pos + (performance.now() - d.t < 80 ? d.v : 0) * 0.3)); };
  const glideBack = () => { if (!span && Math.abs(pos - goal) > 0.001) glide(goal); };
  let tapped = null;
  view.addEventListener("pointerup", (e) => { if (tapped && state !== "open") { const near = Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 10; tapped = null; if (near) { if (state === "shut") open(); else if (!skip && performance.now() - lidAt > 500 && performance.now() - lidAt < STAGE_AT) { skip = true; lidAt = performance.now(); wake(); } } return; } drop(e); }); view.addEventListener("pointercancel", (e) => drop(e, true));
  const used = () => host.classList.add("is-used");
  phone.addEventListener("keydown", (e) => {
    const k = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (state !== "open") { if (k || e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } return; }
    if (k) { e.preventDefault(); used(); pull(0); glide(goal + k); say.textContent = `${DISCS[goal][1]}，${DISCS[goal][2]}`; }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); used(); pull(showTo ? 0 : 1); }
    else if (e.key === "Escape" && showTo) { e.preventDefault(); e.stopPropagation(); pull(0); }
  });
  // 封面先解開，第一次翻到才不會頓一下
  DISCS.forEach(([n]) => [n, n + "-glow"].forEach((k) => { const im = new Image(); im.src = src(k); im.decode().catch(() => {}); }));
  const size = new ResizeObserver(() => { scale = view.clientWidth / W || 1; tilt.style.transform = `scale(${scale})`; }); size.observe(view);
  const eye = new IntersectionObserver((l) => { const on = l.at(-1).isIntersecting && phone.isConnected; still(on); if (!phone.isConnected) eye.disconnect(); }, { root: scroller, threshold: 0.35 }); eye.observe(phone);
  // 用 Tab 走到這裡才畫框；滑鼠點過就不畫
  let key = ""; const hear = (e) => { if (!phone.isConnected) return removeEventListener("keydown", hear, true); key = e.key; }; addEventListener("keydown", hear, true);
  phone.addEventListener("focus", () => phone.classList.toggle("is-key", key === "Tab")); phone.addEventListener("pointerdown", () => { key = ""; phone.classList.remove("is-key"); }); phone.addEventListener("blur", () => phone.classList.remove("is-key"));
  name("shut"); stage.style.opacity = 0; draw(); box.draw(0, 0);
}
