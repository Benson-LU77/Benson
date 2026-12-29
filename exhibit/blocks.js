// 首頁：對位
// 暗房裡一組白色石膏，一台投影機從固定的位置打光。站到投影機的位置，碎片才會拼成完整的畫面。
// 影子、彈光、地面倒影和空氣裡的光束都是即時算的；人停下來，畫面會自己慢慢算得更細。
import * as THREE from "./vendor/three.module.min.js";
import { ROOMS, MENU } from "./rooms.js?v=5";
import { createReader } from "./read.js?v=64";
import { createTata } from "./tata.js?v=73";
import { createMelu } from "./melu.js?v=66";
import { createPal } from "./pal.js?v=74";
import { createKkday } from "./kkday.js";
import { createFox } from "./fox.js?v=48";
import { createEnigma } from "./enigma.js?v=59";
import { createAbout } from "./about.js?v=57";
import { createBside, WIDE_STACK, TALL_STACK } from "./bside.js?v=8";

// 展出 8 件：音樂併進 MELU，城市併進 Tata，選單的 Music、Play 直接帶過去
const MORE = {
  home: {},
  tata: { also: "play", href: "https://tata.page", link: "進入 Tata", live: true,   // 直接進到產品裡玩；作品頁 project-tata.html 保留，但這裡不指過去
    year: "2026\u00a0–\u00a0Present" },
  melu: { also: "music", href: "https://melu-fm.com", link: "進入 MELU", live: true, year: "2026\u00a0–\u00a0Present" },
  kkday: { live: true, year: "2026" },
  chatbot: { live: true, year: "2025" },
  enigma: { live: true, year: "2025" },
  about: { live: true },
};
const SHOW = ROOMS.filter((r) => MORE[r.id]).map((r) => ({ ...r, ...MORE[r.id] }));
// B面：排在 Tata 前面，直接進到產品
SHOW.splice(1, 0, { id: "bside", group: "work", tone: "dark", label: "Music news & ratings", title: "B面", line: "西洋音樂新聞、討論和評比。", href: "https://bside.day", link: "進入 B面", live: true, year: "2026\u00a0–\u00a0Present" });
// 說明牌點一下放大：讀正式作品頁的原文。有產品的三件另外留著「進入」；其他幾件點畫面就是打開說明
const TEXT = { bside: ["exhibit/bside-text.html"], tata: ["project-tata.html"], melu: ["project-melu.html"], kkday: ["project-kkday.html"], chatbot: ["project-bamboofox-chatbot.html"], enigma: ["project-enigma.html"], about: ["about.html"] };
SHOW.forEach((r) => { if (TEXT[r.id]) r.read = TEXT[r.id].map((f) => "" + f); r.enter = /^https/.test(r.href || ""); });
// Contact：走回寫著名字的那面牆，在名字旁邊打開聯絡方式（文字讀正式 Contact 頁）。About 只講人，聯絡方式只在這裡
const CONTACT = { id: "contact", at: "home", back: location.pathname + location.search, url: "#contact", title: "Contact", kind: "UX Research & AI Experience Design", line: "", read: ["contact.html"], href: "contact.html", only: true };
const N = SHOW.length;
const space = document.getElementById("space");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const mod = (n) => ((n % N) + N) % N;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

let renderer;
// 電腦正忙的時候，瀏覽器偶爾會暫時拿不到 3D 畫面：先放一張劇照，等一下再試，不要留一片黑
for (let i = 0; !renderer && i < 3; i++) {
  try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" }); }
  catch {
    if (!i) { space.innerHTML = '<p class="no-gl"><img src="exhibit/img/film/still.webp" alt="竹狐在竹湖裡抬頭看著竹印"><span>畫面準備中…</span></p>'; document.body.classList.add("is-waiting"); }
    await new Promise((ok) => setTimeout(ok, 1000));
  }
}
if (!renderer) {                              // 開不了 3D：改成一張安靜的目錄，每件作品都還進得去
  space.innerHTML = `<div class="no-gl is-list"><h1>Hong-Qi Lu</h1><p>UX Research &amp; AI Experience Design</p><ul>${[["B面", "https://bside.day/"], ["Tata", "project-tata.html"], ["MELU", "project-melu.html"], ["KKday", "project-kkday.html"], ["Bamboo Fox Chatbot", "project-bamboofox-chatbot.html"], ["The Enigma of Bamboo Fox", "project-enigma.html"], ["About", "about.html"], ["Contact", "contact.html"]].map(([t, u]) => `<li><a href="${u}">${t}</a></li>`).join("")}</ul><small>這個瀏覽器現在開不了 3D，先用目錄瀏覽</small></div>`;
  document.body.classList.remove("is-waiting"); document.body.classList.add("is-ready"); document.querySelector(".noise")?.remove();
  throw new Error("WebGL 無法使用");
}
if (document.body.classList.contains("is-waiting")) { space.innerHTML = ""; document.body.classList.remove("is-waiting"); }
renderer.domElement.addEventListener("webglcontextlost", () => { const k = "relit", n = +sessionStorage[k] || 0; if (n < 3) { sessionStorage[k] = n + 1; setTimeout(() => location.reload(), 1500); } });   // 看到一半斷掉就自己重來
renderer.autoClear = false;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 顏色轉換在最後一步自己做
renderer.getContext().getExtension("EXT_color_buffer_float");
space.append(renderer.domElement);

// ── 投影機的位置與畫面大小（眼睛高度 1.62 公尺）──
const EYE = new THREE.Vector3(0, 1.62, 13);
const AIM = new THREE.Vector3(0, 1.62, 1.6);
const TAN = new THREE.Vector2(0.2464, 0.154);
const RISE = 0.0385;                       // 畫面整個往上抬，石膏的底座留在暗處
const WALL = -3;                           // 後牆

// ── 石膏的寫法 ──
// box [x, 底, z, 寬, 高, 深, 轉角]；arch 多 [洞半徑, 起拱高]；cyl [x, 底, z, 半徑, 高]；ball [x, y, z, 半徑]
const top = (z) => EYE.y + (RISE + 0.154) * (EYE.z - z) * 0.998;
const panel = (x0, x1, front, d) => [(x0 + x1) / 2, 0, front - d / 2, x1 - x0, top(front), d, 0];
// ── Tata：一座石膏城市 ──
// 街道轉 45 度，跟像素城市的斜角一樣：從側面走進來會看進一條街，站到對的位置，樓群剛好疊成整張圖。
// 後面高、前面低；四個街區中間留一條十字街。樓從地面長出來。
const CITY = (tall) => {
  const s = tall ? 0.6 : 1, q = Math.SQRT1_2 * s, z0 = 0.3, turn = Math.PI / 4, y0 = 0.1;
  const v = [-1.77, -0.72, 0.72, 1.77];
  // [高, 寬, 深, 樓頂再加一截, 立面刻線]，由左到右、由後到前
  const plan = [
    [3, 0, 3.86, 0.74, 0.74, 0, 1], [2, 0, 3.52, 0.8, 0.62, 0.56, 2], [3, 1, 3.34, 0.62, 0.8, 0.5, 2], [1, 0, 2.86, 0.7, 0.7, 0, 1], [2, 1, 3.12, 0.72, 0.72, 0, 2], [3, 2, 2.95, 0.76, 0.6, 0, 1],
    [0, 0, 2.3, 0.66, 0.74, 0, 2], [1, 1, 2.02, 0.8, 0.7, 0.4, 1], [2, 2, 2.42, 0.62, 0.76, 0, 2], [3, 3, 2.16, 0.74, 0.64, 0, 1],
    [0, 1, 1.42, 0.78, 0.6, 0, 1], [1, 2, 1.66, 0.6, 0.78, 0, 2], [2, 3, 1.26, 0.76, 0.76, 0.34, 1],
    [0, 2, 1.06, 0.62, 0.8, 0, 2], [1, 3, 0.84, 0.8, 0.6, 0, 1], [0, 3, 0.52, 0.72, 0.72, 0, 0],
  ];
  const box = [[0, 0, z0, 4.5 * s, y0, 4.5 * s, turn]], cut = [0], rise = [[y0, 0]], cap = [];
  plan.forEach(([u, w, h, a, b, more, lines], i) => {
    const x = (v[u] + v[w]) * q, z = z0 + (v[w] - v[u]) * q, up = [y0 + h + more, 0.12 + i * 0.055 + (i % 3) * 0.05];
    box.push([x, y0, z, a * s, h, b * s, turn]); cut.push(lines); rise.push(up);
    if (more) cap.push([[x, y0 + h, z, a * s * 0.62, more, b * s * 0.62, turn], lines, up]);
  });
  cap.forEach(([b, c, r]) => { box.push(b); cut.push(c); rise.push(r); });
  return { box, cut, rise, cyl: [], city: true };
};
// ── 其他作品：積木長得像作品的內容 ──
// 每一組都接得住整張畫面：先排好後面的板子，再把跟內容有關的形狀放到前面。
// u 是畫面上的左右（-1 到 1），z 是前後。lag：第幾秒從地面長出來
const X = (u, z) => u * TAN.x * (EYE.z - z) * 0.998, slab = (u0, u1, front, d) => panel(X(u0, front), X(u1, front), front, d);
// 直式：畫面只有一半寬，前後拉得更開、往上疊；v 是畫面上的高低（-1 到 1）
const Y = (v, z) => EYE.y + (v * TAN.y + RISE) * (EYE.z - z) * 0.998;
const low = (u0, u1, v, front, d) => { const p = slab(u0, u1, front, d); p[4] = Y(v, front); return p; };
const row = (n, from, gap) => Array.from({ length: n }, (_, i) => from + i * gap);
// 方塊堆：照畫面的格子疊，[第幾欄, 第幾排, 佔幾格, 前緣, 深]；站到對的位置，每一塊的邊剛好落在畫面的格線上
const stack = (cols, rows, list) => list.map(([c, r, n, front, d]) => {
  const u = (i) => (-1 + (2 * i) / cols) * (i % cols ? 1 : 1.004), v = (i) => -1 + (2 * i) / rows, p = slab(u(c) - 0.001, u(c + n) + 0.001, front, d);
  p[1] = r ? Y(v(r), front) : 0; p[4] = (r + n === rows ? top(front) + 0.02 : Y(v(r + n), front)) - p[1]; return p;
});
const SETS = {
  // 名字：一排深淺不一的石板，把字切開
  home() {
    const u = [-1, -0.76, -0.47, -0.12, 0.2, 0.44, 0.79, 1], z = [1.0, 0.2, 1.75, 0.65, 2.2, 0.15, 1.35], d = [0.42, 0.5, 0.36, 0.5, 0.42, 0.5, 0.4];
    return { box: z.map((f, i) => slab(u[i] - 0.002, u[i + 1] + 0.002, f, d[i])), cyl: [], lag: [0.42, 0.3, 0.52, 0.26, 0.6, 0.34, 0.48] };
  },
  // B面：一堆大大小小的方塊，像疊起來的唱片箱
  bside() {
    const list = WIDE_STACK;
    return { box: stack(8, 5, list), cyl: [], lag: list.map(([, y], i) => 0.62 - y * 0.08 + ((i * 5) % 4) * 0.02) };
  },
  // MELU：樹幹，和牠可以踩著走的樹樁、林間空地（高度跟 pal.js 的落腳點一樣）
  melu() {
    const wood = [[-0.88, 1.7, 0.21], [-0.66, 0.95, 0.13], [-0.47, 2.2, 0.24], [-0.2, 0.75, 0.12], [0.02, 1.55, 0.17], [0.4, 1.2, 0.13], [0.63, 2.0, 0.2], [0.84, 1.15, 0.15], [0.9, 2.45, 0.23]];
    return {
      box: [slab(-1, 0.3, -0.1, 0.34), slab(0.28, 1, 0.45, 0.34)], lag: [0.24, 0.3],
      cyl: [...wood.map(([u, z, r]) => [X(u, z), 0, z, r, top(z)]), [-2.2, 0, 2.75, 0.24, 1.05], [-1.6, 0, 2.95, 0.27, 0.8], [-1.06, 0, 3.08, 0.25, 0.58], [-0.05, 0, 3.05, 0.74, 0.5], [0.97, 0, 2.95, 0.13, 1.12], [1.93, 0, 2.95, 0.27, 0.84]],
      lagC: [0.42, 0.34, 0.56, 0.3, 0.46, 0.38, 0.52, 0.36, 0.6, 0.62, 0.68, 0.74, 0.58, 0.8, 0.86],
    };
  },
  // KKday：一張張立起來的訪談卡片
  kkday() {
    const card = [[-0.62, 0.75, 1.75, 3.25, 0.07], [0.42, 0.7, 1.9, 3.5, -0.06], [-0.16, 1.45, 1.35, 2.5, -0.13], [0.76, 1.5, 1.1, 2.75, 0.12], [-0.82, 2.2, 1.2, 1.95, 0.2], [0.42, 2.35, 1.4, 1.75, -0.2], [-0.32, 3.0, 1.45, 1.2, 0.1], [0.74, 3.0, 0.95, 1.1, 0.16]];
    return { box: [slab(-1, 1, -0.1, 0.3), ...card.map(([u, z, w, h, a]) => [X(u, z), 0, z, w, h, 0.075, a])], cyl: [], lag: [0.24, ...row(8, 0.34, 0.075)] };
  },
  // 竹狐：五個版本，五層
  chatbot() {
    const tier = [[1, 0.35, 9], [0.86, 1.05, 2.95], [0.7, 1.75, 2.1], [0.54, 2.45, 1.32], [0.38, 3.15, 0.62]];
    return { box: tier.map(([u, f, h]) => { const p = slab(-u, u, f, 0.7); p[4] = Math.min(h, p[4]); return p; }), cyl: [], lag: row(5, 0.26, 0.13) };
  },
  // Enigma：竹竿，和一片水面
  enigma() {
    const cane = [[-0.95, 1.2, 0.075, 0.1], [-0.8, 2.6, 0.095, 0.5], [-0.68, 0.7, 0.05, 0.2], [-0.5, 1.7, 0.08, 0.3], [-0.31, 3.2, 0.1, 0.7], [-0.2, 0.9, 0.055, 0.15], [-0.02, 2.0, 0.08, 0.45], [0.17, 1.2, 0.06, 0.25], [0.3, 2.9, 0.095, 0.6], [0.46, 0.7, 0.05, 0.1], [0.58, 1.8, 0.08, 0.4], [0.74, 3.1, 0.1, 0.5], [0.86, 1.1, 0.065, 0.2], [0.96, 2.2, 0.085, 0.35]];
    return { box: [slab(-1, 1, 0, 0.3), [0.1, 0, 2.75, 5.0, 0.1, 1.5, 0]], lag: [0.24, 0.3], cyl: cane.map(([u, z, r, over]) => [X(u, z), 0, z, r, top(z) + over]), lagC: cane.map((_, i) => 0.34 + ((i * 5) % 14) * 0.045) };
  },
  // About：白線疊起來，再鋪到腳邊
  about() {
    const front = [1.95, 1.2, 1.65, 0.6, 1.2, 0.25, 0.8], off = [0.02, -0.14, 0.06, -0.08, 0.05, -0.12, 0];
    return {
      box: [...front.map((f, i) => [off[i], i * 0.6, f - 0.5, X(1, f) * 2 + 0.3, i === 6 ? top(f) - 3.6 : 0.6, 1.0, 0]), ...row(4, 3.2, 0.75).map((z) => [0.35, 0, z, 3.1, 0.05, 0.36, 0])],
      cyl: [], lag: [...row(7, 0.62, -0.055), ...row(4, 0.8, 0.12)],
    };
  },
};
const TALL = {
  // 名字分兩行：後面高的一排接住 Hong-Qi，前面矮的一排接住 Lu
  home() {
    const u = [-1, -0.56, -0.13, 0.4, 1], z = [1.05, 0.55, 1.0, 0.6];
    return {
      box: [...z.map((f, i) => slab(u[i] - 0.004, u[i + 1] + 0.004, f, 0.44)), low(-0.62, 0.045, -0.04, 2.3, 0.5), low(0.041, 0.78, -0.04, 1.75, 0.5), low(-0.3, 0.34, -0.52, 3.1, 0.44)],
      cyl: [], aim: 1.05, lag: [0.34, 0.24, 0.44, 0.3, 0.62, 0.54, 0.76],
    };
  },
  // B面：方塊堆窄一點，往上疊
  bside() {
    const list = TALL_STACK;
    return { box: stack(4, 5, list), cyl: [], aim: 1.2, lag: list.map(([, y], i) => 0.62 - y * 0.08 + ((i * 5) % 4) * 0.02) };
  },
  // MELU：林子窄一點，樹樁一階一階下到空地（位置跟 pal.js 的落腳點一樣）
  melu() {
    const wood = [[-0.84, 1.75, 0.13], [-0.5, 1.15, 0.09], [-0.2, 2.05, 0.14], [0.16, 1.3, 0.1], [0.5, 1.95, 0.13], [0.86, 1.4, 0.14]];
    return {
      box: [slab(-1, 0.24, 0.3, 0.34), slab(0.22, 1, 0.75, 0.34)], lag: [0.24, 0.3],
      cyl: [...wood.map(([u, z, r]) => [X(u, z), 0, z, r, top(z)]), [-1.08, 0, 2.7, 0.15, 1.02], [-0.78, 0, 2.86, 0.15, 0.78], [-0.5, 0, 3.0, 0.14, 0.57], [0.04, 0, 3.05, 0.42, 0.5], [0.62, 0, 2.95, 0.09, 1.08], [1.04, 0, 2.95, 0.16, 0.82]],
      aim: 1.4, lagC: [0.42, 0.32, 0.54, 0.36, 0.48, 0.4, 0.62, 0.68, 0.74, 0.58, 0.8, 0.86],
    };
  },
  // KKday：卡片換成直的，一張比一張靠前
  kkday() {
    const card = [[-0.46, 0.85, 1.12, 3.3, 0.09], [0.5, 1.0, 1.05, 2.95, -0.08], [-0.12, 1.6, 0.95, 2.4, -0.14], [0.62, 2.05, 0.7, 1.95, 0.16], [-0.62, 2.4, 0.74, 1.62, 0.2], [0.22, 2.85, 0.84, 1.16, -0.14]];
    return { box: [slab(-1, 1, 0.3, 0.3), ...card.map(([u, z, w, h, a]) => [X(u, z), 0, z, w, h, 0.07, a])], cyl: [], aim: 0.9, lag: [0.24, ...row(6, 0.36, 0.085)] };
  },
  // 竹狐：五層往上疊成一座塔
  chatbot() {
    const tier = [[1, 0.5, 9], [0.84, 1.1, 3.2], [0.68, 1.75, 2.42], [0.52, 2.4, 1.62], [0.36, 3.05, 0.82]];
    return { box: tier.map(([u, f, h]) => { const p = slab(-u, u, f, 0.6); p[4] = Math.min(h, p[4]); return p; }), cyl: [], aim: 0.9, lag: row(5, 0.26, 0.13) };
  },
  // Enigma：竹竿密一點、細一點
  enigma() {
    const cane = [[-0.9, 1.5, 0.055, 0.2], [-0.72, 2.7, 0.07, 0.5], [-0.48, 1.1, 0.045, 0.15], [-0.22, 2.1, 0.06, 0.4], [0.02, 1.3, 0.05, 0.2], [0.24, 2.85, 0.07, 0.65], [0.46, 1.6, 0.055, 0.3], [0.68, 2.35, 0.065, 0.45], [0.9, 1.2, 0.05, 0.1]];
    return { box: [slab(-1, 1, 0.4, 0.3), [0, 0, 2.35, 2.1, 0.1, 1.3, 0]], aim: 1.3, flat: [1], lag: [0.24, 0.3], cyl: cane.map(([u, z, r, over]) => [X(u, z), 0, z, r, top(z) + over]), lagC: cane.map((_, i) => 0.34 + ((i * 5) % 9) * 0.06) };
  },
  // About：白線疊得更高，鋪到地上的線往觀眾這邊走
  about() {
    const front = [2.25, 1.55, 1.95, 0.95, 1.5, 0.6, 1.1], off = [0.01, -0.045, 0.025, -0.035, 0.025, -0.04, 0];
    return {
      box: [...front.map((f, i) => [off[i], i * 0.6, f - 0.45, X(1, f) * 2 + 0.1, i === 6 ? top(f) - 3.6 : 0.6, 0.9, 0]), ...row(4, 3.25, 0.68).map((z) => [0.1 + (z - 3.25) * 0.12, 0, z, 1.7, 0.04, 0.32, 0])],
      cyl: [], aim: 1.25, flat: [10, 9, 8, 7], lag: [...row(7, 0.62, -0.055), ...row(4, 0.8, 0.12)],
    };
  },
};
// 燈：每件作品一盞，盡量不照正面，暗處留給投影。wash 是積木背後朝牆打的光，看得出牆在哪裡
const LOOK = {
  home:    { lamp: [-6.4, 5.2, 4.2],  size: 1.1, tint: [1, 0.92, 0.8],    wash: [1, 0.82, 0.6, 0.5] },
  bside:   { lamp: [2.8, 8.2, -0.2],   size: 1.0, tint: [0.86, 0.82, 1],   wash: [0.42, 0.2, 1, 0.9] },
  melu:    { lamp: [-3.4, 7.8, -1.2], size: 1.0, tint: [0.62, 0.78, 1],   wash: [0.32, 0.5, 1, 0.85] },
  kkday:   { lamp: [5.0, 7.2, 1.7],   size: 0.9, tint: [1, 0.82, 0.6],    wash: [1, 0.6, 0.28, 0.75] },
  chatbot: { lamp: [-2.6, 8.2, 0.15], size: 1.1, tint: [0.8, 0.87, 1],    wash: [0.26, 0.36, 1, 0.95] },
  enigma:  { lamp: [2.4, 8.0, -0.8],  size: 1.0, tint: [0.62, 0.95, 0.92], wash: [0.2, 0.75, 0.72, 0.85] },
  about:   { lamp: [2.6, 8.4, 0.1],   size: 1.0, tint: [1, 0.94, 0.84],   wash: [0.62, 0.72, 0.82, 0.55] },
};
const CITY_LOOK = { lamp: [5, 7.4, 7], size: 2.2, tint: [1, 0.955, 0.89], wash: [0, 0, 0, 0] };
// 每件作品一組，直式另外排
const recipes = () => SHOW.map((r) => (r.id === "tata" ? [CITY, CITY_LOOK, 1] : [(tall ? TALL : SETS)[r.id], LOOK[r.id], 2]));
const planOf = (r) => SHOW.indexOf(r);
const B = 21, C = 15, PARTS = B + C + 3;   // 方塊、拱門、圓柱、球，最後一個是不動的牆和地
const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
const v3 = (n) => Array.from({ length: n }, () => new THREE.Vector3());

// 貼間接光的格子：每個面一格，有幾面就留幾格，算得才快
const TILE = 128, COLS = 8, MOST = B * 5;
function tilesOf(set) {
  const t = [];
  set.box.forEach((_, b) => { for (let f = 0; f < 5; f++) t.push([b, f]); });
  if (set.arch) { for (let f = 0; f < 5; f++) t.push([0, 10 + f]); t.push([0, 8]); }
  set.cyl.forEach((_, i) => t.push([i, 5], [i, 6]));
  if (set.ball) t.push([0, 7]);
  return t;
}
const tileAt = (id) => [(id % COLS) * TILE, Math.floor(id / COLS) * TILE];

const shared = {
  boxA: { value: v4(B) }, boxB: { value: v3(B) }, boxR: { value: [] }, boxC: { value: v3(B) },
  archA: { value: new THREE.Vector4() }, archB: { value: new THREE.Vector3() }, archC: { value: new THREE.Vector2() },
  cylA: { value: v4(C) }, cylB: { value: new Array(C).fill(0) }, nb: { value: 0 }, nc: { value: 0 }, base: { value: 0 },
  sunAt: { value: new THREE.Vector3() }, sunSize: { value: 1 }, ball: { value: new THREE.Vector4() },
  eye: { value: EYE }, tanI: { value: TAN },
  texA: { value: null }, texB: { value: null },
  drop: { value: 0 }, lamp: { value: 1 }, blur: { value: 0 }, aspect: { value: 1.6 }, gain: { value: 1.42 },
};

const COMMON = /* glsl */ `
  #define B ${B}
  #define C ${C}
  #define WZ ${WALL.toFixed(1)}
  #define PI 3.14159265
  uniform vec4 boxA[B]; uniform vec3 boxB[B]; uniform vec2 boxR[B]; uniform vec3 boxC[B];
  uniform vec4 archA; uniform vec3 archB; uniform vec2 archC;
  uniform vec4 cylA[C]; uniform float cylB[C]; uniform vec4 ball;
  uniform vec3 eye, sunAt; uniform vec2 tanI; uniform int nb, nc; uniform float base, sunSize;   // base：格子在圖上到哪一列為止
  uniform sampler2D texA, texB; uniform float drop, lamp, blur, aspect, gain;

  vec3 toLocal(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c*v.x - s*v.z, v.y, s*v.x + c*v.z); }
  vec3 toWorld(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c*v.x + s*v.z, v.y, -s*v.x + c*v.z); }

  vec3 into(vec3 v, vec2 r){ return vec3(r.x*v.x - r.y*v.z, v.y, r.y*v.x + r.x*v.z); }
  vec3 outOf(vec3 v, vec2 r){ return vec3(r.x*v.x + r.y*v.z, v.y, -r.y*v.x + r.x*v.z); }

  // 拱門：方塊扣掉一個圓頂的洞。inner＝打到洞的內側
  float hitArch(vec3 ro, vec3 rd, out float inner){
    inner = 0.;
    vec3 k = 1. / rd, a = -ro * k, e = abs(k) * archB;
    float t0 = max(max(a.x - e.x, a.y - e.y), a.z - e.z), t1 = min(min(a.x + e.x, a.y + e.y), a.z + e.z);
    if (t1 <= max(t0, 0.)) return -1.;
    float r = archC.x, ys = archC.y, h0 = 1e5, h1 = -1e5;
    float x0 = -(ro.x + r * sign(rd.x)) * k.x, x1 = -(ro.x - r * sign(rd.x)) * k.x, ty = (ys - ro.y) * k.y;
    if (rd.y > 0.) x1 = min(x1, ty); else x0 = max(x0, ty);
    if (x1 > x0) { h0 = x0; h1 = x1; }
    vec2 o = vec2(ro.x, ro.y - ys), d = rd.xy; float A = dot(d, d), b = dot(o, d), q = b * b - A * (dot(o, o) - r * r);
    if (q > 0.) { q = sqrt(q); h0 = min(h0, (-b - q) / A); h1 = max(h1, (-b + q) / A); }
    if (h0 > max(t0, 0.) || h1 <= max(t0, 0.)) return t0;
    if (h1 >= t1) return -1.;
    inner = 1.; return h1;
  }
  float hitCyl(vec3 ro, vec3 rd, float r, float h, out float cap){
    float A = max(dot(rd.xz, rd.xz), 1e-7), b = dot(ro.xz, rd.xz), q = b * b - A * (dot(ro.xz, ro.xz) - r * r);
    cap = 0.; if (q <= 0.) return -1.;
    q = sqrt(q); float s0 = (-b - q) / A, s1 = (-b + q) / A, k = 1. / rd.y, y0 = -ro.y * k - abs(k) * h, y1 = -ro.y * k + abs(k) * h;
    float t0 = max(s0, y0); cap = step(s0, y0);
    return min(s1, y1) > max(t0, 0.) ? t0 : -1.;
  }
  float hitBall(vec3 ro, vec3 rd){
    float b = dot(ro, rd), q = b * b - dot(ro, ro) + ball.w * ball.w;
    return q > 0. ? -b - sqrt(q) : -1.;
  }
  bool hitAny(vec3 o, vec3 d, float far){
    float t, x;
    #ifdef CITY                                      // 街道方向都一樣，光線轉一次就好
      vec3 k = 1. / into(d, boxR[0]), ro = into(o, boxR[0]) * k, ak = abs(k);
      for (int i = 0; i < NB; i++) {
        vec3 a = boxC[i] * k - ro, e = ak * boxB[i], lo = a - e, hi = a + e;
        float t0 = max(max(lo.x, lo.y), lo.z);
        if (t0 > 0. && t0 < far && min(min(hi.x, hi.y), hi.z) > t0) return true;
      }
      return false;
    #else
    for (int i = 0; i < NB; i++) {
      vec3 ro = into(o - boxA[i].xyz, boxR[i]), k = 1. / into(d, boxR[i]);
      vec3 a = -ro * k, e = abs(k) * boxB[i];
      float t0 = max(max(a.x - e.x, a.y - e.y), a.z - e.z), t1 = min(min(a.x + e.x, a.y + e.y), a.z + e.z);
      #ifdef SOLID                                   // 轉角的點剛好落在隔壁積木裡面，也算被擋住，不然會漏出一小段白線
      if (t1 > max(t0, 0.) && t0 < far) return true;
      #else
      if (t1 > max(t0, 0.) && t0 > 0. && t0 < far) return true;
      #endif
    }
    #ifdef STILLS
      t = hitArch(toLocal(o - archA.xyz, archA.w), toLocal(d, archA.w), x); if (t > 0. && t < far) return true;
      t = hitBall(o - ball.xyz, d); if (t > 0. && t < far) return true;
    #endif
    for (int i = 0; i < NC; i++) { t = hitCyl(o - cylA[i].xyz, d, cylA[i].w, cylB[i], x); if (t > 0. && t < far) return true; }
    return false;
    #endif
  }
  float hit(vec3 o, vec3 d, out vec3 n){
    float best = 1e5, t, x; n = vec3(0.);
    if (d.y < 0.) { best = -o.y / d.y; n = vec3(0.,1.,0.); }
    if (d.z < 0.) { t = (WZ - o.z) / d.z; if (t < best) { best = t; n = vec3(0.,0.,1.); } }
    #ifdef CITY
      vec3 rd = into(d, boxR[0]), k = 1. / rd, ro = into(o, boxR[0]) * k, ak = abs(k), side = vec3(0.);
      for (int i = 0; i < NB; i++) {
        vec3 a = boxC[i] * k - ro, e = ak * boxB[i], lo = a - e, hi = a + e;
        float t0 = max(max(lo.x, lo.y), lo.z);
        if (t0 > 0. && t0 < best && min(min(hi.x, hi.y), hi.z) > t0) { best = t0; side = step(lo.yzx, lo.xyz) * step(lo.zxy, lo.xyz); }
      }
      if (side.x + side.y + side.z > .5) n = outOf(-sign(rd) * side, boxR[0]);
      return best;
    #else
    for (int i = 0; i < NB; i++) {
      vec3 ro = into(o - boxA[i].xyz, boxR[i]), rd = into(d, boxR[i]), k = 1. / rd;
      vec3 a = -ro * k, e = abs(k) * boxB[i], lo = a - e;
      float t0 = max(max(lo.x, lo.y), lo.z), t1 = min(min(a.x + e.x, a.y + e.y), a.z + e.z);
      if (t1 > max(t0, 0.) && t0 > 0. && t0 < best) {
        best = t0; n = outOf(-sign(rd) * step(lo.yzx, lo.xyz) * step(lo.zxy, lo.xyz), boxR[i]);
      }
    }
    #ifdef STILLS
    vec3 ro = toLocal(o - archA.xyz, archA.w), rd = toLocal(d, archA.w);
    t = hitArch(ro, rd, x);
    if (t > 0. && t < best) {
      best = t; vec3 h = ro + rd * t, q = abs(h) / archB;
      n = x > .5 ? (h.y < archC.y ? vec3(-sign(h.x), 0., 0.) : vec3(-normalize(vec2(h.x, h.y - archC.y)), 0.))
        : sign(h) * step(q.yzx, q.xyz) * step(q.zxy, q.xyz);
      n = toWorld(n, archA.w);
    }
    t = hitBall(o - ball.xyz, d);
    if (t > 0. && t < best) { best = t; n = (o + d * t - ball.xyz) / ball.w; }
    #endif
    for (int i = 0; i < NC; i++) {
      vec3 c = o - cylA[i].xyz; t = hitCyl(c, d, cylA[i].w, cylB[i], x);
      if (t > 0. && t < best) { best = t; vec3 h = c + d * t; n = x > .5 ? vec3(0., sign(h.y), 0.) : vec3(h.x, 0., h.z) / cylA[i].w; }
    }
    return best;
    #endif
  }
  // 這一點會被投影機打到什麼顏色。換片時幻燈片真的往下掉一張
  vec3 slide(vec3 p, float lod){
    vec3 v = p - eye; if (v.z > -.01) return vec3(0.);
    vec2 q = (v.xy / -v.z - vec2(0., ${RISE})) / tanI;
    // 片門不在焦點上：畫面到邊緣是慢慢散掉的，不是一刀切；散出去的光還會淡淡暈到旁邊的石膏和後牆
    vec2 e = (abs(q) - 1.) * vec2(aspect, 1.) + .14;
    float d = length(max(e, 0.)) - .14 + min(max(e.x, e.y), 0.); if (d > .6) return vec3(0.);
    float m = smoothstep(.004, -.10, d);
    vec2 u = q * .5 + .5; float y = u.y + drop * 1.08; vec3 c = vec3(0.);
    if (y < 1.) c = textureLod(texA, vec2(u.x, y), lod).rgb;
    else if (y > 1.08) c = textureLod(texB, vec2(u.x, y - 1.08), lod).rgb;
    vec2 h = clamp(u, .06, .94); vec3 far = drop < .5 ? textureLod(texA, h, 8.6).rgb : textureLod(texB, h, 8.6).rgb;   // 只要整片的大色調，太細會變成一塊塊顏色
    return (c * m * mix(1.03, .74, dot(q, q) * .5) + far * (1. - m) * .075 * exp(-max(d, 0.) * 5.5) * smoothstep(.6, .3, d)) * lamp * gain;
  }
  // 空氣裡的光只要大色調，比打在石膏上的那個算法省
  vec3 beam(vec3 p){
    vec3 v = p - eye; if (v.z > -.01) return vec3(0.);
    vec2 q = (v.xy / -v.z - vec2(0., ${RISE})) / tanI, e = smoothstep(vec2(1.08), vec2(.72), abs(q));
    float y = q.y * .5 + .5 + drop * 1.08; vec2 u = vec2(q.x * .5 + .5, y);
    return (y < 1.04 ? textureLod(texA, u, 6.4).rgb : textureLod(texB, u - vec2(0., 1.08), 6.4).rgb) * e.x * e.y * lamp * gain;
  }
  float rnd(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
`;

// ── 間接光：每一面一小格，慢慢累積到乾淨 ──
const store = (k, base, more) => new THREE.WebGLRenderTarget((TILE * COLS) / k, (base + 512) / k, { type: THREE.HalfFloatType, depthBuffer: false, ...more });
const PASS = `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`;
const ADD = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor };
// 三種場地：手機的靜物、Tata 的城市、其他作品（幾塊方塊、幾根圓柱用變數告訴它，換組不必重編程式）
const kinds = (n) => [
  { NB: 9, NC: 2, STILLS: 1, SKY: "false" },
  { NB: B, NC: 0, CITY: 1, SKY: "vP.z < WZ + .01" },
  { NB: "nb", NC: "nc", SKY: "false" },
][n];
const bakeMats = [0, 1, 2].map((n) => new THREE.ShaderMaterial({
  ...ADD, defines: kinds(n),
  uniforms: { ...shared, seed: { value: 0 }, only: { value: 0 }, tiles: { value: [] } },
  vertexShader: PASS,
  fragmentShader: COMMON + /* glsl */ `
    uniform float seed, only; uniform vec2 tiles[${MOST}];
    void face(int s, vec2 q, vec3 at, float ang, vec3 h, out vec3 p, out vec3 n){
      n = s == 0 ? vec3(1,0,0) : s == 1 ? vec3(-1,0,0) : s == 2 ? vec3(0,1,0) : s == 3 ? vec3(0,0,1) : vec3(0,0,-1);
      vec3 l = s < 2 ? vec3(n.x, q.y, q.x) : s == 2 ? vec3(q.x, 1., q.y) : vec3(q.x, q.y, n.z);
      p = at + toWorld(l * h * .999, ang); n = toWorld(n, ang);
    }
    // 上方偏左的一盞大柔光：展場唯一的環境燈
    float soft(vec3 p, vec3 n, float r1, float r2){
      vec3 l = sunAt + vec3(r1 - .5, 0., r2 - .5) * sunSize - p; float m = length(l); l /= m;
      float c = dot(n, l); if (c <= 0.) return 0.;
      return hitAny(p, l, m) ? 0. : c * max(l.y, 0.) * 84. / (m * m);
    }
    void main(){
      vec2 f = floor(gl_FragCoord.xy) * (only > .5 ? 1. : 2.) + (only > .5 ? .5 : 1.); vec3 p, n;
      if (f.y < base) {
        ivec2 t = ivec2(f) / ${TILE}; vec2 id = tiles[t.y * ${COLS} + t.x]; int b = int(id.x), s = int(id.y);
        if (b < 0) { gl_FragColor = vec4(0.); return; }
        vec2 q = (fract(f / ${TILE}.) * 2. - 1.) * ${TILE}. / ${TILE - 1}.;
        if (s < 5) face(s, q, boxA[b].xyz, boxA[b].w, boxB[b], p, n);
        else if (s >= 10) face(s - 10, q, archA.xyz, archA.w, archB, p, n);
        else if (s == 5) { float a = q.x * PI; n = vec3(sin(a), 0., cos(a)); p = cylA[b].xyz + vec3(n.x * cylA[b].w, q.y * cylB[b], n.z * cylA[b].w); }
        else if (s == 6) { n = vec3(0,1,0); p = cylA[b].xyz + vec3(q.x * cylA[b].w, cylB[b], q.y * cylA[b].w); }
        else if (s == 7) { float a = q.x * PI, h = q.y * PI * .5; n = vec3(cos(h) * sin(a), sin(h), cos(h) * cos(a)); p = ball.xyz + n * ball.w; }
        else {
          float r = archC.x, leg = archC.y + archB.y, w = (q.x * .5 + .5) * (2. * leg + PI * r); vec3 l;
          if (w < leg) { l = vec3(-r, w - archB.y, 0.); n = vec3(1,0,0); }
          else if (w > leg + PI * r) { l = vec3(r, archC.y - (w - leg - PI * r), 0.); n = vec3(-1,0,0); }
          else { float a = (w - leg) / r; l = vec3(-cos(a) * r, archC.y + sin(a) * r, 0.); n = vec3(cos(a), -sin(a), 0.); }
          l.z = q.y * archB.z; p = archA.xyz + toWorld(l, archA.w); n = toWorld(n, archA.w);
        }
      } else {
        vec2 q = vec2(mod(f.x, 512.), f.y - base) / 512.;
        if (f.x < 512.) { p = vec3(q.x * 16. - 8., 0., q.y * 12. + WZ); n = vec3(0,1,0); }
        else { p = vec3(q.x * 16. - 8., q.y * 8., WZ); n = vec3(0,0,1); }
      }
      p += n * .005;
      vec3 up = abs(n.y) > .5 ? vec3(1,0,0) : vec3(0,1,0), tx = normalize(cross(up, n)), ty = cross(n, tx);
      vec3 sum = vec3(0.); float h1 = rnd(vec3(f, 1.)), h2 = rnd(vec3(f.yx, 19.));
      for (int i = 0; i < 2; i++) {
        float k0 = seed * 2. + float(i);
        float u1 = fract(h1 + k0 * .7548777), u2 = fract(h2 + k0 * .5698403), a = 6.2832 * u1;
        vec3 d = normalize(tx * cos(a) * sqrt(u2) + ty * sin(a) * sqrt(u2) + n * sqrt(1. - u2)), m;
        if (only > .5) sum += soft(p, n, u1, u2);
        float t = hit(p, d, m);
        if (t > 16.) { sum += only > .5 ? .03 + .07 * max(d.y, 0.) : 0.; continue; }
        vec3 h = p + d * t + m * .004, l = eye - h;
        float al = h.y < .01 || h.z < WZ + .01 ? .1 : .8;
        if (only > .5) { sum += al * .62 * soft(h, m, u2, u1); continue; }
        float c = dot(normalize(l), m);
        if (c > 0. && !hitAny(h, normalize(l), 20.)) sum += al * c * slide(h, 5.);
      }
      gl_FragColor = vec4(sum / 2., 1.);
    }`,
}));
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMats[0]);
quad.frustumCulled = false;
const flatScene = new THREE.Scene();
flatScene.add(quad);
const flat = new THREE.Camera();
const paint = (material, into) => { quad.material = material; renderer.setRenderTarget(into); renderer.render(flatScene, flat); };

// ── 石膏表面 ──
function plaster() {
  const S = 1024, h = new Float32Array(S * S), m = new Float32Array(S * S);
  let q = 5;
  const next = () => (q = (Math.imul(q, 1664525) + 1013904223) >>> 0);
  const layer = (out, nx, ny, amp, seed) => {
    const g = new Float32Array(nx * ny);
    q = seed;
    for (let i = 0; i < g.length; i++) g[i] = next() / 4294967296 - 0.5;
    for (let y = 0; y < S; y++) {
      const v = (y / S) * ny, j = Math.floor(v), b = v - j, sb = b * b * (3 - 2 * b), r0 = j * nx, r1 = ((j + 1) % ny) * nx;
      for (let x = 0; x < S; x++) {
        const u = (x / S) * nx, i = Math.floor(u), a = u - i, sa = a * a * (3 - 2 * a), k = (i + 1) % nx;
        out[y * S + x] += amp * ((g[r0 + i] * (1 - sa) + g[r0 + k] * sa) * (1 - sb) + (g[r1 + i] * (1 - sa) + g[r1 + k] * sa) * sb);
      }
    }
  };
  // 大的抹刀起伏、細的顆粒，再加一點氣孔
  layer(h, 6, 9, 0.8, 11); layer(h, 17, 11, 0.45, 23); layer(h, 71, 64, 0.15, 37); layer(h, 230, 251, 0.12, 51); layer(h, 512, 512, 0.09, 67);
  layer(m, 4, 5, 0.8, 71); layer(m, 13, 11, 0.45, 83); layer(m, 47, 43, 0.25, 97);
  const d = new Uint8Array(S * S * 4);
  for (let n = 0; n < 300; n++) {
    const cx = next() % S, cy = next() % S, r = 0.9 + (next() >>> 28) / 6;
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const e = Math.hypot(x, y) / r;
      if (e < 1) h[((cy + y + S) % S) * S + ((cx + x + S) % S)] -= 0.42 * (1 - e * e);
    }
  }
  for (let i = 0; i < S * S; i++) { d[i * 4] = clamp(128 + h[i] * 110, 0, 255); d[i * 4 + 1] = clamp(128 + m[i] * 150, 0, 255); d[i * 4 + 3] = 255; }
  const x = new THREE.DataTexture(d, S, S);
  x.wrapS = x.wrapT = THREE.RepeatWrapping;
  x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter;
  x.generateMipmaps = true; x.anisotropy = 8; x.needsUpdate = true;
  return x;
}

// ── 看得到的場景 ──
const rt = (o) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o });
const mips = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
const now = rt({ samples: 4 }), sum = rt({ depthBuffer: false, ...mips }), mirror = rt(mips);
const own = {
  ...shared, light: { value: null }, calm: { value: null }, sink: { value: new Array(PARTS).fill(0) }, glow: { value: 0 }, skin: { value: plaster() },
  cityOn: { value: 0 }, bare: { value: 1 }, air: { value: 0 }, rough: { value: 0 }, room: { value: 1 }, even: { value: 0 }, melt: { value: 0 }, haze: { value: 0 }, view: { value: new THREE.Vector2() }, tick: { value: 0 }, flip: { value: 1 },
  pal: { value: new THREE.Vector4() }, palLamp: { value: new THREE.Vector3() }, palHead: { value: new THREE.Vector3() }, palBody: { value: new THREE.Vector3() }, palOn: { value: 0 }, palGlow: { value: 1 },
  tint: { value: new THREE.Vector3() }, wash: { value: new THREE.Vector4() }, walk: { value: new THREE.Vector4() },
};
// 頂點的位置兩道工序共用，深度才會完全一樣
const PLACE = /* glsl */ `
  invariant gl_Position;
  attribute vec2 part; uniform float flip, sink[${PARTS}]; varying vec3 vP;
  void place(){ vP = position; vP.y -= sink[int(part.x)]; gl_Position = projectionMatrix * viewMatrix * vec4(vP * vec3(1., flip, 1.), 1.); }`;
const surface = (floor, n) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, depthFunc: floor ? THREE.LessEqualDepth : THREE.EqualDepth, depthWrite: floor,
  uniforms: floor ? { ...own, mirror: { value: mirror.texture } } : own,
  defines: { ...kinds(n), SOLID: 1, ...(floor ? { FLOOR: 1 } : {}) },
  vertexShader: PLACE + /* glsl */ `
    attribute vec2 lm, st; attribute vec3 loc, hlf; attribute vec4 tile;
    varying vec3 vN, vL, vH; varying vec2 vT, vS; varying vec4 vR; varying float vC;
    void main(){ place(); vC = part.y; vN = normal; vL = loc; vH = hlf; vT = lm; vR = tile; vS = st; }`,
  fragmentShader: COMMON + /* glsl */ `
    uniform sampler2D light, calm, skin; uniform vec4 pal; uniform vec3 palLamp, palHead, palBody; uniform float palOn, palGlow; uniform float bare, air, cityOn, rough, room, even, melt, haze, tick, flip, glow; uniform vec2 view; uniform vec3 tint; uniform vec4 wash, walk;
    varying vec3 vP, vN, vL, vH; varying vec2 vT, vS; varying vec4 vR; varying float vC;
    #ifdef FLOOR
      uniform sampler2D mirror;
    #endif
    // 走出來的 MELU 也會擋到投影：頭和身體各當一顆橢球
    bool round3(vec3 o, vec3 d, vec3 c, vec3 r){ o = (o - c) / r; d /= r; float b = dot(o, d), a = dot(d, d); return b < 0. && b * b > a * (dot(o, o) - 1.); }
    bool hitPal(vec3 o, vec3 d){
      return palOn > 0. && (round3(o, d, palHead, vec3(1.8, 1.24, 1.7) * pal.w) || round3(o, d, palBody, vec3(1.05, 1.1, 1.) * pal.w));
    }
    void main(){
      vec3 n = normalize(vN), g = n; bool white = vH.x > 0.;
      vec2 sk = texture2D(skin, vS).rg;
      float worn = 0.;
      if (white) {   // 邊角有一點點圓，還有搬動留下的磨損
        float r = .014 + .018 * sk.g;
        vec3 ax = abs(toLocal(n, vR.w)), e = vH - abs(vL), k = clamp(1. - e / r, 0., 1.) * (1. - step(.5, ax));
        n = normalize(n + toWorld(k * sign(vL), vR.w) * .9); worn = max(k.x, max(k.y, k.z));
      }
      vec3 L = eye - vP; float dist = length(L); L /= dist;
      vec2 dh = vec2(texture2D(skin, vS + vec2(-.0016, 0.)).r, texture2D(skin, vS + vec2(0., .0016)).r) - sk.r;
      float grain = clamp((dh.x + dh.y) * 1.3, -.17, .17);
      float alb = white ? .83 + .09 * (sk.g - .5) + .05 * (sk.r - .5) - .05 * worn : .085 + .03 * (sk.g - .5);
      if (!white) grain *= .5;
      float noise = fract(52.98 * fract(dot(gl_FragCoord.xy + tick * 5.588238, vec2(.06711056, .00583715))));

      // 立面的刻線：1 是一層一層的樓板，2 是像素一樣的小窗格。對上時會淡掉，不干擾畫面
      float etch = 0., lampOn = 0.;
      if (vC > .5 && abs(n.y) < .5) {
        vec3 l = vL + vH; vec2 uv = vec2(abs(toLocal(g, vR.w).x) > .5 ? l.z : l.x, l.y), w = fwidth(uv);
        bool pane = vC > 1.5;
        vec2 cell = pane ? vec2(.082, .112) : vec2(.066, 90.), id = floor(uv / cell), f = uv - (id + .5) * cell, sz = pane ? vec2(.024, .035) : vec2(.011, 90.);
        vec2 a = clamp((sz - abs(f)) / max(w, 1e-4) + .5, 0., 1.);
        vec3 e = vH - abs(vL); float rim = min(min(uv.y, vH.y * 2. - uv.y) - .05, max(e.x, e.z) < .5 * .001 ? 0. : (abs(toLocal(g, vR.w).x) > .5 ? e.z : e.x) - .035);
        // 刻進去的凹槽：上緣和背光的一側有影子，下緣接到一點光
        vec2 o = pane ? vec2(.009, -.012) : vec2(.006, 0.), b = clamp((sz - abs(f - o)) / max(w, 1e-4) + .5, 0., 1.), c2 = clamp((sz - abs(f + o * .55)) / max(w, 1e-4) + .5, 0., 1.);
        float hole = a.x * a.y, inn = b.x * b.y, lip = max(c2.x * c2.y - hole, 0.);
        etch = (hole * (.42 + 1.15 * (1. - inn)) - lip * .5) * smoothstep(0., .012, rim) * smoothstep(.09, .03, max(w.x, w.y));
        // 少數幾扇窗亮著，像還在寫日記的人
        if (pane) lampOn = step(.955, rnd(vec3(id + 3., vC + floor(vR.x * 97.) + floor(vR.y * (base + 512.) * .0867599)))) * a.x * a.y * step(.001, rim);
      }
      if (vC > .5 && n.y > .5) {                      // 屋頂往下凹一點，留一圈女兒牆
        vec3 e = vH - abs(vL); float d = min(e.x, e.z), w = max(fwidth(d), 1e-4);
        etch = clamp((d - .034) / w + .5, 0., 1.) * (.3 + .7 * smoothstep(.075, .034, d));
      }
      // 每一塊底下有一條很細的陰影縫，像真的放在地上
      float seat = white && vH.y < 90. ? clamp((vL.y + vH.y) / max(fwidth(vL.y), 1e-4) * .5 - .004 / max(fwidth(vL.y), 1e-4), .28, 1.) : 1.;

      // 投影：鏡頭有一點大小，影子邊緣才會軟
      vec2 q = ((vP - eye).xy / -(vP - eye).z - vec2(0., ${RISE})) / tanI;
      float c = dot(n, L) * step(0., dot(g, L)), vis = 0.; vec3 direct = vec3(0.);
      // 看短片的時候，畫面範圍裡的石膏融進投影：側面和影子裡也接上畫面（沒有黑線），暗的地方不透出石膏的灰
      float rim = max(abs(q.x), abs(q.y)), over = white ? melt * smoothstep(1.02, .99, rim) : 0., into = over * (1. - .3 * smoothstep(.6, 1., rim)); c = max(c, 0.);
      bool back = !white && vP.z < WZ + .01;           // 後牆只接到暈出去的那一點光，畫面本身都被石膏擋住了
      if ((white || back) && (c > 0. || into > .01 || even > .01) && rim < 1.6) {   // 站定時，背對鏡頭的小面也接到暈光，兩側才不會冒出黑色小角
        float a = 6.2832 * noise, cnt = 0.; bool spill = back || rim > 1.;
        int most = (spill || c <= 0. && into < .01) && even > .915 && !(back && flip < 0.) ? 0 : back && flip > 0. ? 14 : spill || flip < 0. || into > .6 ? 1 : 16;   // 暈光很淡、倒影本來就糊、看短片時影子幾乎被蓋掉：一條就夠；站定時人和投影機在同一點，看得到的暈光一定沒被擋住，不用算；倒影是從底下看，牆上被擋住的那塊看得見，照樣要算
        if (most == 0) vis = cnt = 1.;
        // 先試 4 條；剛好落在影子邊緣才多算，邊緣才會柔順
        for (int i = 0; i < 16; i++) {
          if (i >= most) break;
          if (i == 4) { if (vis < .5 || vis > 3.5) break; }
          float w = a + float(i) * 2.4, rr = back ? fract(noise + float(i) * .618) : i < 4 ? (float(i) + noise) / 4. : (float(i) - 4. + noise) / 12.;
          vec3 to = eye + vec3(cos(w), sin(w), 0.) * (back ? .16 : .05) * sqrt(rr) - vP; float m = length(to);
          vis += hitAny(vP + g * .004, to / m, m) || hitPal(vP, to / m) ? 0. : 1.; cnt += 1.;
        }
        vis /= cnt;
        vec2 px = fwidth(q) * vec2(aspect, 1.) * 512.;
        float lod = max(log2(max(max(px.x, px.y), 1e-3)) - .8, 0.) + blur;
        // 站對位置時，投影機會補償每個斜面，畫面才會平整
        direct = slide(vP, lod) * mix(vis, 1., over) * mix(mix(c, 1., even), 1.06, into) * (1. + grain * mix(1., .45, even) * (1. - .4 * into));
      }
      // 取附近幾格平均，把最後一點雜訊抹掉
      vec3 gi = vec3(0.); float amb = 0., sw = 0., wide = exp2(rough);     // rough：反射光剛開始算、還有雜點的時候，先看糊一點的，算夠了再變細
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = clamp(vT * vR.z + vec2(x, y) * 1.4, vec2(1.), vec2(vR.z - 1.)) / vec2(${TILE * COLS}., base + 512.) + vR.xy;
        float w = x == 0 && y == 0 ? 2. : 1.;
        vec2 o2 = clamp(vT * vR.z + vec2(x, y) * 1.4 * wide, vec2(wide), vec2(vR.z - wide)) / vec2(${TILE * COLS}., base + 512.) + vR.xy;
        gi += textureLod(light, o2, rough).rgb * w; amb += texture2D(calm, o).r * w; sw += w;
      }
      gi /= sw; amb /= sw;
      if (!white) { vec2 o = vec2(abs(vT.x - .5), vT.y - .5); float k = smoothstep(.49, .2, o.x) * smoothstep(.49, .12, o.y); gi *= k; amb *= k; }
      alb *= mix(seat, 1., even * smoothstep(.05, .2, vP.y)) * (1. - etch * mix(.34, .1, even)); alb = mix(alb, .83, into);
      float hush = white ? max(into, melt * smoothstep(-1.04, -.96, q.y)) : 0.;    // 站定時，畫面外圍的石膏也不留房間的反光，才不會露出一塊塊直邊
      gi *= 1. - .92 * hush; amb *= 1. - .96 * hush;
      if (palOn > 0.) {                                // 腳下的陰影，還有天線照在石膏上的一點綠光
        vec3 r = vP - pal.xyz; float hi = max(-r.y, 0.) / pal.w, k = 1. + hi * .35;
        float under = step(-.35 * pal.w, -r.y) * max(n.y, 0.) * exp(-hi * .55);
        float shade = 1. - under * (.62 * exp(-dot(r.xz, r.xz) / (pal.w * pal.w * 1.9 * k)) + .25 * exp(-dot(r.xz, r.xz) / (pal.w * pal.w * 9. * k)));
        gi *= shade; amb *= shade; direct *= mix(1., shade, .8);
        vec3 a = palLamp - vP; float d2 = dot(a, a);
        gi += vec3(.3, .95, .62) * palGlow * .011 * max(dot(n, a / sqrt(d2)), 0.) / (d2 + .03) * lamp;
      }
      if (!white) direct *= SKY ? 3.2 : 9.;            // 城市以外的星空、暈出去的光，落在後牆上
      #ifndef CITY
        if (back) direct *= mix(1., mix(.16, 1., max(bare, cityOn)), smoothstep(1.06, .92, rim));   // 走到側面時，從積木頂端和縫裡漏過去的那一圈要遮掉，不然牆上會多一條亮線；站定時不遮，畫面四周才不會多出一圈框
        #ifdef FLOOR
        if (!back && cityOn > .01) {                   // 站定時，畫面的顏色落到前面的地板：哪一段亮，前面那塊地就跟著亮
          float d = max(vP.z - 1.6, 0.), w = max(abs(vP.x) - 2.5, 0.); vec2 u = vec2(clamp(.5 + vP.x / (5.6 + d * 1.6), .08, .92), .34);
          vec3 g = drop < .5 ? textureLod(texA, u, 7.2).rgb : textureLod(texB, u, 7.2).rgb;
          direct += g * 1.9 * exp(-d * .42 - w * w * .55) * smoothstep(-1.5, 1.6, vP.z) * (.8 + .8 * (sk.g - .5)) * cityOn * lamp;
        }
        #endif
      #endif
      #ifdef CITY
        // 站定時：畫面裡全黑的地方不再替石膏打底，城市的光改成落到牆和地板上
        if (white) direct *= mix(1., smoothstep(.012, .06, max(direct.r, max(direct.g, direct.b))), cityOn);
        else {
          vec3 g = (drop < .5 ? textureLod(texA, vec2(.5), 9.).rgb : textureLod(texB, vec2(.5), 9.).rgb) + vec3(.030, .032, .040);   // 整座城市的平均色
          float d = max(vP.z - 1.2, 0.);
          float f = back ? 3.4 * exp(-dot(q * vec2(.8, .9), q * vec2(.8, .9)) * 1.1)
            : mix(1., 6., smoothstep(WZ, 1.6, vP.z)) * exp(-vP.x * vP.x * .16 - d * .7) * (.8 + .8 * (sk.g - .5));
          direct += g * f * cityOn * lamp;
        }
      #endif
      vec3 col = alb * (direct + gi * 1.15 + tint * amb * room * (1. + grain));
      // 積木背後朝牆打的光：後牆從黑裡浮出來，積木才有輪廓
      if (!white && vP.z < WZ + .01) col += wash.rgb * wash.a * (.8 + .5 * sk.g) * smoothstep(5.6, 1.2, abs(vP.x)) * (.034 / (.32 + vP.y * vP.y * .22) + .012 * exp(-vP.y * .28));

      if (walk.a > .001) {   // 兩件之間的洗牆燈：一盞一盞，每 6.8 公尺一盞，兩件的正中間各有一盞
        float pool = .74 - .26 * cos(vP.x * .92399786);
        if (white) col += alb * walk.rgb * walk.a * amb * .06;
        else if (vP.z < WZ + .01) col += walk.rgb * walk.a * (.55 + .9 * sk.g) * pool * (.040 * exp(-vP.y * vP.y * .05) + .034 * exp(-vP.y * 1.1));
        else col += walk.rgb * walk.a * (.6 + .8 * sk.g) * mix(1., pool, .6) * .022 * exp(-max(vP.z - WZ, 0.) * .2);
      }

      if (!white) col *= 1. - .62 * exp(-(back ? vP.y : vP.z - WZ) * 4.2);      // 牆腳：兩個面互相擋光，慢慢暗下去，不是一條硬線
      #ifdef FLOOR
        // 打磨過的深色水泥：貼著地的東西倒影清楚，越高的越糊；磨得亮的地方比較清楚
        vec3 v = normalize(cameraPosition - vP); vec2 uv = gl_FragCoord.xy / view; vec3 r = vec3(0.);
        float far = smoothstep(2.4, 7.5, vP.z);
        float up = textureLod(mirror, uv, 4.).a, hazy = clamp(max(smoothstep(.05, 2.1, up), far) + .5 * (.5 - sk.g), 0., 1.), wide2 = mix(.003, .042, hazy);   // up：倒影裡的東西離地多高
        for (int i = 0; i < 12; i++) {
          float w = 6.2832 * noise + float(i) * 2.4, s = sqrt((float(i) + .5) / 12.);
          r += textureLod(mirror, uv + vec2(cos(w) * view.y / view.x, sin(w) * 2.4) * s * wide2, .4 + 3.1 * hazy).rgb;
        }
        col += r / 12. * (.05 + .5 * pow(1. - max(v.y, 0.), 4.)) * (.75 + .6 * (sk.g - .5)) * mix(1., .45, far);
      #endif

      // 空氣裡的光束：從側面才看得到
      if (haze > .01 && flip > 0.) {
        // 先算出視線在光束裡走了哪一段，只在那一段取樣，才不會露出網紋
        vec3 ray = vP - cameraPosition, ro = cameraPosition - eye; float len = length(ray); vec3 h = vec3(0.);
        vec2 E = tanI * 1.12, T = vec2(0., 1.);
        for (int i = 0; i < 4; i++) {
          float s = i < 2 ? 1. : -1.; bool up = i == 1 || i == 3;
          float a = up ? -ro.z * E.y - s * (ro.y + ro.z * ${RISE}) : -ro.z * E.x - s * ro.x;
          float b = up ? -ray.z * E.y - s * (ray.y + ray.z * ${RISE}) : -ray.z * E.x - s * ray.x;
          if (b > 1e-5) T.x = max(T.x, -a / b); else if (b < -1e-5) T.y = min(T.y, -a / b); else if (a < 0.) T.y = -1.;
        }
        if (T.y > T.x) {
          float jit = rnd(vec3(gl_FragCoord.xy, tick + 7.));
          for (int i = 0; i < 9; i++) {
            vec3 p = cameraPosition + ray * mix(T.x, T.y, (float(i) + jit) / 9.);
            float thick = textureLod(skin, vec2(p.z * .045 + p.x * .03 - air * .005, p.y * .085 + p.x * .02 + air * .0022), 2.).g;   // 空氣有濃有淡，慢慢流過去
            h += beam(p) * (.35 + .65 * smoothstep(12., 3., p.z)) * (.3 + 1.4 * thick);
          }
          h *= T.y - T.x;
        }
        col += h / 9. * len * haze;
      }
      col += vec3(1., .56, .2) * lampOn * glow;
      gl_FragColor = vec4(col, flip < 0. ? max(vP.y, 0.) : 1.);      // 算倒影的時候，順便記下離地多高
    }`,
});
const scene = new THREE.Scene();
const skins = [0, 1, 2].map((n) => ({ things: surface(false, n), ground: surface(true, n) }));
// 先只算誰在前面，被擋住的地方就不必算光；還沒長出來的部分在這裡就先拿掉
const mask = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
  side: THREE.DoubleSide, colorWrite: false, uniforms: own, vertexShader: PLACE + "void main(){ place(); }",
  fragmentShader: "varying vec3 vP; void main(){ if (vP.y < -.0005) discard; gl_FragColor = vec4(0.); }",
}));
const things = new THREE.Mesh(mask.geometry, skins[0].things), ground = new THREE.Mesh(mask.geometry, skins[0].ground);
[mask, things, ground].forEach((m, i) => { m.frustumCulled = false; m.renderOrder = i; scene.add(m); });
const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 80);
const pal = createPal({ common: COMMON, defines: kinds(2), shared, own });
pal.on = (name, force, x) => sfx.pal(name, force, x / (tall ? 1.3 : 2.6));
scene.add(pal.root, pal.cloud);

const addMat = new THREE.ShaderMaterial({
  ...ADD, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { t: { value: now.texture }, mixing: { value: 1 }, zone: { value: new THREE.Vector4(0, 0, 1, 0) } }, vertexShader: PASS,
  // zone：MELU 走動的那一圈換得快，才不會拖出殘影
  fragmentShader: `uniform sampler2D t; uniform float mixing; uniform vec4 zone;
    void main(){ float k = smoothstep(1.25, .85, length(gl_FragCoord.xy - zone.xy) / zone.z) * zone.w; vec3 c = texelFetch(t, ivec2(gl_FragCoord.xy), 0).rgb;
      if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.);              // 萬一有一點算壞了，不讓它擴散成黑塊
      gl_FragColor = vec4(c, max(mixing, k)); }`,
});
const lens = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, uniforms: { t: { value: sum.texture }, view: { value: null }, open: { value: 0 }, seed: { value: 3 } }, vertexShader: PASS,
  fragmentShader: /* glsl */ `
    uniform sampler2D t; uniform vec2 view; uniform float open, seed;
    float rnd(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    vec3 soft(vec2 u, float l){ vec2 s = exp2(l) / vec2(textureSize(t, 0)) * .75; return (textureLod(t, u + s, l).rgb + textureLod(t, u - s, l).rgb + textureLod(t, u + s * vec2(1., -1.), l).rgb + textureLod(t, u + s * vec2(-1., 1.), l).rgb) * .25; }
    void main(){
      vec2 u = gl_FragCoord.xy / view; vec3 c = textureLod(t, u, 0.).rgb;
      c = c * .93 + soft(u, 3.) * .03 + soft(u, 5.) * .03 + soft(u, 7.) * .025;    // 亮部在鏡頭裡散開一點點
      vec2 s = u - .5; c *= (1. - dot(s, s) * .5) * open * 1.12;
      c = max(c + vec3(.0021, .0020, .0019), 0.);
      c = c * (1. + c * .16) / (1. + c * .42);                                       // 亮部收斂
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      float g = rnd(vec3(gl_FragCoord.xy, seed)) - .5;
      gl_FragColor = vec4(c + g * mix(.013, .02, smoothstep(.05, .4, c.g)), 1.);
    }`,
});

// ── 把一組石膏做成模型 ──
function build([make, look, kind], tall) {
  const set = make(tall), list = tilesOf(set), base = Math.ceil(list.length / COLS) * TILE, sheet = () => ({ P: [], M: [], T: [], L: [], H: [], R: [], S: [], X: [], I: [] });
  const k0 = {
    boxA: v4(B), boxC: v3(B), boxB: v3(B), boxR: Array.from({ length: B }, () => new THREE.Vector2(1, 0)),
    archA: new THREE.Vector4(), archB: new THREE.Vector3(1, 1, 1), archC: new THREE.Vector2(0.1, 0), cylA: v4(C), cylB: new Array(C).fill(0), ball: new THREE.Vector4(0, 0, 0, 1),
    kind, look, city: !!set.city, aim: set.aim || (set.city ? 0.35 : 1.6), flat: set.flat,    // aim：繞著哪裡走，直式每組不同，側面看才置中
    nb: set.box.length, nc: set.cyl.length, base, tiles: Array.from({ length: MOST }, (_, i) => new THREE.Vector2(...(list[i] || [-1, -1]))),
    still: store(1, base), bounce: store(2, base, mips), done: 0,
    rest: [...set.box, ...set.cyl].map((b) => b[1] + b[4] / 2),
    rise: set.rise || (set.lag && [...set.box, ...set.cyl].map((b, i) => [b[1] + b[4], [...set.lag, ...(set.lagC || [])][i]])), span: set.rise ? 1.5 : 1.35,
  };
  let part = PARTS - 1, etch = 0;
  const a = sheet(), b = sheet();
  const push = (m, p, n, t, l, h, r, s) => { m.P.push(...p); m.M.push(...n); m.T.push(...t); m.L.push(...l); m.H.push(...h); m.R.push(...r); m.S.push(...s); m.X.push(part, etch); };
  const slot = (id, ang = 0) => { const [x, y] = tileAt(id); return [x / (TILE * COLS), y / (base + 512), TILE, ang]; };
  const K = 2.6;
  // 一片可以彎的面：at(u,v) 回傳 [位置, 法線, 本地座標, 材質座標]，u、v 都是 0–1
  const sheetOf = (m, nu, nv, at, half, r) => {
    const o = m.P.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const [p, n, l, s] = at(i / nu, j / nv);
      push(m, p, n, [i / nu, j / nv], l, half, r, s);
      if (i < nu && j < nv) { const k = o + j * (nu + 1) + i; m.I.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
    }
  };
  const solid = (i, [x, y, z, w, h, d, ang], base, skip) => {
    const half = [w / 2, h / 2, d / 2], at = [x, y + h / 2, z], c = Math.cos(ang), s = Math.sin(ang);
    const rot = ([u, v, t]) => [c * u + s * t, v, -s * u + c * t];
    [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].forEach((n, k) => {
      if (skip?.includes(k)) return;
      sheetOf(a, 1, 1, (u, v) => {
        const p = u * 2 - 1, q = v * 2 - 1, l = (k < 2 ? [n[0], q, p] : k === 2 ? [p, 1, q] : [p, q, n[2]]).map((e, j) => e * half[j]);
        const f = k < 2 ? [l[2], l[1]] : k === 2 ? [l[0], l[2]] : [l[0], l[1]];
        return [rot(l).map((e, j) => e + at[j]), rot(n), l, [f[0] / K + i * 0.37 + k * 0.21, f[1] / K + i * 0.53]];
      }, half, slot(base + k, ang));
    });
    return { half, at, rot, ang };
  };
  set.box.forEach((v, i) => {
    part = i; etch = set.cut?.[i] || 0;
    const { half, at } = solid(i, v, i * 5);
    k0.boxA[i].set(...at, v[6]); k0.boxB[i].set(...half);
    k0.boxC[i].set(Math.cos(v[6]) * at[0] - Math.sin(v[6]) * at[2], at[1], Math.sin(v[6]) * at[0] + Math.cos(v[6]) * at[2]); k0.boxR[i].set(Math.cos(v[6]), Math.sin(v[6]));
  });
  part = B; etch = 0;
  if (set.arch) {
    const [, , , , , , ang, r, ys] = set.arch, first = set.box.length * 5;
    const { half, at, rot } = solid(20, set.arch, first, [3, 4]);
    const y0 = ys - half[1], leg = ys, all = 2 * leg + Math.PI * r;
    k0.archA.set(...at, ang); k0.archB.set(...half); k0.archC.set(r, y0);
    [[3, 1], [4, -1]].forEach(([k, s]) => {   // 有洞的正面和背面
      const shape = new THREE.Shape([[-half[0], -half[1]], [-r, -half[1]]].map((p) => new THREE.Vector2(...p)));
      shape.lineTo(-r, y0); shape.absarc(0, y0, r, Math.PI, 0, true); shape.lineTo(r, -half[1]);
      shape.lineTo(half[0], -half[1]); shape.lineTo(half[0], half[1]); shape.lineTo(-half[0], half[1]);
      const g = new THREE.ShapeGeometry(shape, 48), p = g.attributes.position, o = a.P.length / 3;
      for (let i = 0; i < p.count; i++) {
        const l = [p.getX(i), p.getY(i), s * half[2]];
        push(a, rot(l).map((e, j) => e + at[j]), rot([0, 0, s]), [(l[0] / half[0] + 1) / 2, (l[1] / half[1] + 1) / 2], l, half, slot(first + k, ang), [l[0] / K + 0.3, l[1] / K + 0.6]);
      }
      a.I.push(...Array.from(g.index.array, (e) => e + o));
      g.dispose();
    });
    sheetOf(a, 96, 1, (u, v) => {
      const w = u * all; let l, n;
      if (w < leg) { l = [-r, w - half[1]]; n = [1, 0, 0]; }
      else if (w > leg + Math.PI * r) { l = [r, y0 - (w - leg - Math.PI * r)]; n = [-1, 0, 0]; }
      else { const e = (w - leg) / r; l = [-Math.cos(e) * r, y0 + Math.sin(e) * r]; n = [Math.cos(e), -Math.sin(e), 0]; }
      l.push((v * 2 - 1) * half[2]);
      return [rot(l).map((e, j) => e + at[j]), rot(n), l, [w / K, l[2] / K]];
    }, [99, 99, half[2]], slot(first + 5, ang));
  }
  set.cyl.forEach(([x, y, z, r, h], i) => {
    const own = set.box.length * 5 + (set.arch ? 6 : 0) + i * 2, cy = y + h / 2;
    part = B + 1 + i;
    k0.cylA[i].set(x, cy, z, r); k0.cylB[i] = h / 2;
    sheetOf(a, 128, 1, (u, v) => {
      const e = (u * 2 - 1) * Math.PI, n = [Math.sin(e), 0, Math.cos(e)], l = [n[0] * r, (v - 0.5) * h, n[2] * r];
      return [[x + l[0], cy + l[1], z + l[2]], n, l, [e * r / K + i * 0.4, l[1] / K]];
    }, [99, h / 2, 99], slot(own));
    const o = a.P.length / 3, cap = (px, pz) => push(a, [x + px * r, cy + h / 2, z + pz * r], [0, 1, 0], [(px + 1) / 2, (pz + 1) / 2], [px * r, h / 2, pz * r], [99, h / 2, 99], slot(own + 1), [px * r / K, pz * r / K]);
    cap(0, 0);
    for (let k = 0; k <= 128; k++) { cap(Math.sin(k / 64 * Math.PI), Math.cos(k / 64 * Math.PI)); if (k) a.I.push(o, o + k, o + k + 1); }
  });
  if (set.ball) {
    const [x, y, z, r] = set.ball;
    part = B + 1 + C;
    k0.ball.set(x, y, z, r);
    sheetOf(a, 96, 48, (u, v) => {
      const e = (u * 2 - 1) * Math.PI, f = (v - 0.5) * Math.PI, n = [Math.cos(f) * Math.sin(e), Math.sin(f), Math.cos(f) * Math.cos(e)];
      return [[x + n[0] * r, y + n[1] * r, z + n[2] * r], n, n, [e * r / K, f * r / K + 0.2]];
    }, [99, 99, 99], slot(list.length - 1));
  }
  part = PARTS - 1;
  // 牆和地板：中間有算間接光，外圍延伸出去沒入黑暗
  const plane = (m, y0, y1, size, pt, n, x) => {
    const o = m.P.length / 3;
    [[-60, y0], [60, y0], [60, y1], [-60, y1]].forEach(([s, t]) =>
      push(m, pt(s, t), n, [(s + 8) / 16, (t - y0) / size], [0, 0, 0], [0, 0, 0], [x, base / (base + 512), 512, 0], [s / 3.4, t / 3.4]));
    m.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  plane(a, 0, 40, 8, (s, t) => [s, t, WALL], [0, 0, 1], 0.5);
  plane(b, WALL, 40, 12, (s, t) => [s, 0, t], [0, 1, 0], 0);
  [k0.things, k0.ground] = [a, b].map((m) => {
    const g = new THREE.BufferGeometry(), put = (k, v, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    put("position", m.P, 3); put("normal", m.M, 3); put("lm", m.T, 2); put("loc", m.L, 3); put("hlf", m.H, 3); put("tile", m.R, 4); put("st", m.S, 2); put("part", m.X, 2);
    g.setIndex(m.I);
    return g;
  });
  return k0;
}

// ── 每件一組積木：離開時沉進地面，全暗的時候換好，新的再長出來 ──
let plans = [], plan = -1, grow = 1, sunk = 0, landed = true;
const NAMES = ["boxC", "boxA", "boxB", "boxR", "archA", "archB", "archC", "cylA", "cylB", "ball", "nb", "nc", "base"];
const tell = (k) => { for (const n of NAMES) shared[n].value = k[n]; shared.sunAt.value.set(...k.look.lamp); shared.sunSize.value = k.look.size; };
// 積木長到哪裡：g 是秒數，每一塊的起步時間不同；down 是往下沉了幾公尺
// flush：直式的字就在畫面正下方，對上以後，鋪在地上的那幾塊一條一條沉進地板，字後面才乾淨
let flush = 0;
function pose(k, g, down = 0, under = 0) {
  k.rise?.forEach(([travel, delay], i) => {
    const e = clamp((g - delay) / k.span, 0, 1), n = under && k.flat ? k.flat.indexOf(i) : -1, lay = n < 0 ? 0 : smooth(0.35 + n * 0.12, 0.6 + n * 0.12, under);
    const s = (travel + 0.02) * Math.max((1 - e) ** 3.2, lay) + Math.min(down, travel + 0.02), j = i - k.nb;
    if (j < 0) { own.sink.value[i] = s; k.boxA[i].y = k.boxC[i].y = k.rest[i] - s; }
    else { own.sink.value[B + 1 + j] = s; k.cylA[j].y = k.rest[i] - s; }
  });
}
const GROWN = 2.8;
const grown = (k) => (k.rise ? Math.max(...k.rise.map((r) => r[1])) + k.span : 0);
function swap(n, g = GROWN) {
  const k = plans[n];
  plan = n; k.full = grown(k); grow = Math.min(g, k.full); sunk = 0; landed = g > 0;
  own.sink.value.fill(0);
  tell(k); pose(k, grow);
  mask.geometry = things.geometry = k.things; ground.geometry = k.ground;
  things.material = skins[k.kind].things; ground.material = skins[k.kind].ground;
  own.calm.value = k.still.texture; own.light.value = k.bounce.texture;
  own.tint.value.set(...k.look.tint);
  samples = calmN = 0; mark = "";
}
// 程式都先編好，第一次換過去才不會頓一下
function warm() {
  const n = plan, seen = new Set();
  // 真的各畫一小角：顯示卡要畫過一次才算準備好，不然 MELU 跳出來和落地的時候會頓一下
  const corner = (on) => [now, mirror].forEach((t) => { t.scissorTest = on; if (on) t.scissor.set(0, 0, 2, 2); else t.scissor.set(0, 0, t.width, t.height); });
  corner(true);
  plans.forEach((k, i) => {
    if (seen.has(k.kind)) return; seen.add(k.kind); swap(i); ready(k, 1);
    const both = k.kind !== 1; pal.root.visible = pal.cloud.visible = both;
    [mirror, now].forEach((t) => { own.flip.value = t === mirror ? -1 : 1; ground.visible = t === now; renderer.setRenderTarget(t); renderer.render(scene, camera); });
  });
  pal.root.visible = pal.cloud.visible = false; corner(false); renderer.setRenderTarget(null);
  swap(n);
}
// 沒在展出的那幾組，趁空檔先把環境光算好
function ready(k, passes) {
  const now = plans[plan];
  pose(k, GROWN); tell(k);
  k.done = bake(k, 1, k.done, passes);
  own.sink.value.fill(0); tell(now); pose(now, grow, sunk, flush);
}

// ── 幻燈片：每一張都重新裁過、調過，才放進投影機 ──
// Tata 和 MELU 是活的幻燈片：畫面即時算出來，對上之後才開始動
const lives = { tata: createTata(renderer), melu: createMelu(renderer), kkday: createKkday(renderer), chatbot: createFox(renderer), enigma: createEnigma(renderer), about: createAbout(renderer), bside: createBside(renderer) };
// 還沒對上時停在哪一秒；選了「減少動態效果」的人直接看到整理好的桌面
const rest = (id) => (calm.matches && lives[id].end) || 0;
const liveOf = (i) => lives[SHOW[i].id];
const slides = SHOW.map((r) => {
  if (r.live) return { r, t: lives[r.id].texture, ready: lives[r.id].ready };
  const c = document.createElement("canvas"), t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const s = { r, c, t, img: new Image() };
  s.ready = new Promise((ok) => { s.img.onload = s.img.onerror = ok; });
  s.img.src = r.img;
  return s;
});
let tall = false, W = 1, H = 1, samples = 0, fine = 1, calmN = 0;
const dawn = () => plans[plan].done;

function draw(s) {
  if (s.r.live) { lives[s.r.id].fit(tall); lives[s.r.id].set(rest(s.r.id)); return; }
  const { r, c, img, t } = s, w = tall ? 1120 : 1920, h = tall ? 1400 : 1200;
  if (c.width !== w || c.height !== h) { t.dispose(); c.width = w; c.height = h; }
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.filter = "none"; g.globalCompositeOperation = "source-over";
  // 以圖上的 (x, y) 為中心，放大到寬度佔畫面 z 倍
  const place = (x, y, z, look = "none") => {
    const k = (w * z) / img.width;
    g.filter = look; g.drawImage(img, w / 2 - x * img.width * k, h / 2 - y * img.height * k, img.width * k, img.height * k); g.filter = "none";
  };
  const shade = (x, y, r0, r1, a, mode = "multiply") => {
    const f = g.createRadialGradient(w * x, h * y, r0 * w, w * x, h * y, r1 * w);
    f.addColorStop(0, "#fff"); f.addColorStop(1, a);
    g.globalCompositeOperation = mode; g.fillStyle = f; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "source-over";
  };
  g.fillStyle = "#050505"; g.fillRect(0, 0, w, h);
  if (r.id === "home") {
    // 一道從窗格進來的光，名字是光裡面的影子
    g.fillStyle = "#968b79"; g.fillRect(0, 0, w, h);
    g.save(); g.filter = `blur(${w * 0.006}px)`; g.fillStyle = "#fff4df";
    g.transform(1, 0, -0.2, 1, w * 0.1, 0);
    const nx = tall ? 2 : 4, ny = 3, gx = w * 0.02, pw = (w * 1.12) / nx, ph = (h * 1.1) / ny;
    for (let i = 0; i < nx + 1; i++) for (let j = 0; j < ny; j++) g.fillRect(-w * 0.06 + i * pw, -h * 0.05 + j * ph, pw - gx, ph - gx);
    g.restore();
    shade(0.44, 0.42, 0.18, tall ? 1 : 0.8, "#b9ab95");
    g.fillStyle = "#15120e"; g.textAlign = "center"; g.textBaseline = "alphabetic";
    const f = tall ? 272 : 338;
    g.letterSpacing = `${-f * 0.035}px`;
    g.font = `400 ${f}px Newsreader, serif`;
    if (tall) { g.fillText("Hong-Qi", w / 2, h * 0.47); g.fillText("Lu", w / 2, h * 0.67); }
    else g.fillText("Hong-Qi Lu", w / 2, h * 0.575);
  } else if (!img.width) { /* 圖沒載到就留黑 */
  } else {
    place(0.5, tall ? 0.52 : 0.5, 1.02, "contrast(1.05) saturate(.9)");
  }
  t.needsUpdate = true;
}

// 走動時可以算粗一點，換取順暢；人停下來就補回最細
let crisp = false, beat = 0, heavy = false, load = 33;
const screen = new THREE.Vector2();
let film = false;                              // 正在看短片或 About：精細度固定，不要一下清楚一下粗，每次重畫也趕得上螢幕的一格
function size() {
  const k = crisp ? 1 : film ? Math.min(fine, 0.86) : fine, w = Math.round(screen.x * k), h = Math.round(screen.y * k);
  now.setSize(w, h); sum.setSize(w, h); mirror.setSize(Math.ceil(w / 3), Math.ceil(h / 3));
  own.view.value.set(w, h);
  calmN = 0;
}

// ── 版面 ──
function layout() {
  W = innerWidth; H = innerHeight;
  const next = W / H < 0.85, first = !plans.length;
  if (next !== tall || first) {
    tall = next;
    TAN.x = tall ? 0.1232 : 0.2464;
    shared.aspect.value = tall ? 0.8 : 1.6;
    plans.forEach((k) => { k.still.dispose(); k.bounce.dispose(); k.things.dispose(); k.ground.dispose(); });
    plans = recipes().map((r) => build(r, tall));
    
    slides.forEach(draw);
    settlePal();
    swap(who(Math.round(pos)));
  }
  document.body.classList.toggle("is-tall", tall);
  const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.6e6 / (W * H))), w = Math.round(W * dpr), h = Math.round(H * dpr);
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  screen.set(w, h); lens.uniforms.view.value = screen;
  size();
  camera.aspect = W / H;
  frame();
}

// 牆上那一隻的腳，沿著投影機的光線往前拉，就是走出來的起點
function settlePal() {
  const at = (x, y, z) => { const [u, v] = lives.melu.where(x, y), d = EYE.z - z; return [EYE.x + u * TAN.x * d, EYE.y + (v * TAN.y + RISE) * d]; };
  const z = 3.36, [x, y] = at(908, 637, z), [, top] = at(908, 510, z);   // 頭和天線跟圖上那一隻疊在一起
  pal.fit(tall, { x, y, z, h: top - y });
  pal.lantern(...at(992, 600, 3.15), 3.15);
}
// 滑鼠或手指指著石膏上的哪裡
const point = { x: 0, y: 0, on: false, t: 0, over: null }, ray = new THREE.Vector3();
function aim() {
  if (!point.on) return null;
  ray.set((point.x / W) * 2 - 1, 1 - (point.y / H) * 2, 0.5).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld).sub(camera.position);
  const k = (2.95 - camera.position.z) / ray.z;
  return { x: camera.position.x + ray.x * k, y: camera.position.y + ray.y * k };
}
const onScreen = (v, pad = 0) => { const r = pal.radius, a = ray.copy(v).project(camera), x = a.x, y = a.y, b = ray.copy(v).setY(v.y + r).project(camera); return { x: (x + 1) / 2, y: (y + 1) / 2, r: Math.abs(b.y - y) / 2 + pad }; };
function touches(x, y) {
  if (!pal.root.visible || !solved || !here()) return false;
  const c = onScreen(pal.center);
  return Math.hypot((x / W - c.x) * W * 1.25, (1 - y / H - c.y) * H) < c.r * H * 1.02;
}
function movePal(dt) {
  const g = aim();
  pal.step(dt, { aim: g && g.x, gaze: g, still: (performance.now() - point.t) / 1000, playing: false });
  const p = own.palLamp.value, d = EYE.z - p.z;
  lives.melu.follow(pal.out, [(p.x - EYE.x) / d / TAN.x, ((p.y - EYE.y) / d - RISE) / TAN.y], pal.duck);
}
let still = 1;
let parked = false, sized = 0, calmFor = 0;       // 唱片箱在畫面裡的時候，牆先停住不重畫

function bake(k, only, n, passes) {
  const bakeMat = bakeMats[k.kind], into = only ? k.still : k.bounce;
  bakeMat.uniforms.only.value = only; bakeMat.uniforms.tiles.value = k.tiles;
  for (let i = 0; i < passes; i++) {
    bakeMat.uniforms.seed.value = only ? n : (bakeMat.uniforms.seed.value + 1) % 800;
    bakeMat.blendAlpha = 1 / (n + 1);
    if (!only) into.texture.generateMipmaps = n < 262 && i === passes - 1;     // 模糊版只有剛開始算的時候用得到
    paint(bakeMat, into);
    n++;
  }
  return n;
}

// ── 觀眾的位置 ──────────────────────────────────────
// yaw＝人站在哪個角度，0 就是投影機的位置。每一件都從側面開始，觀眾自己走過去找；
// 不想找的人停一下，或直接往下捲，就會自動走到。
const CATCH = 0.1;                         // 離多近就會被吸過去
const WAIT = 2.2, WAIT_FIRST = 4.2;        // 停多久沒動就自動走過去（秒）
const LIMIT = 0.92;
const start = (dir) => -dir * (tall ? 0.54 : 0.62);        // 往前走就是往右走：先從左側看到下一件，再走到正面
// 走的那一段：整條路是同一面牆，兩件隔 GAP 公尺；牆的紋理每 3.4 公尺接回來，換積木的那一刻背景才對得上
const gap = () => (tall ? 6.8 : W / H > 2 ? 20.4 : 13.6);
let ghost = null, pace2 = 0;                                 // ghost：跳著走的時候，出發的那一件暫時站在目的地的隔壁，中間的不經過
const who = (n) => (ghost && n === ghost.at ? ghost.show : mod(n));

let pos = 0, target = 0, yaw = 0, goal = 0, speed = 0;
let solved = false, auto = false, idle = 0, since = 0, settle = 0, dim = 0, tag = 0, lit = 0;
let zoom = 0, zoomTo = 0, via = "", held = false, lastInput = 0, reading = 0, wanted = null;   // wanted：走到之後要打開的說明
let before = performance.now(), time = 0, mark = "";
const look = { x: 0, y: 0, tx: 0, ty: 0 };
const sfx = createRoomSound();
lives.tata.on = sfx.tata; lives.kkday.on = sfx.kkday; lives.chatbot.on = sfx.fox; lives.enigma.on = sfx.enigma; lives.about.on = sfx.about; lives.bside.on = sfx.bside;

// 換到第 n 件。assist：直接帶到對的位置（選單、鍵盤用）
function visit(n, assist = false, group = "") {
  if (reader.on) reader.close({ back: false, quick: true });
  wanted = null;
  const at = Math.round(pos), dir = Math.sign(n - pos) || 1, now = who(at);
  if (ghost && at !== ghost.at) ghost = null;
  if (Math.abs(n - at) > 1 || (ghost && n === ghost.at)) { pos = n - dir + (pos - at); ghost = { at: n - dir, show: now }; }
  target = n; via = group; zoomTo = 0; point.on = false;
  solved = calm.matches; auto = assist; idle = since = 0;
  goal = calm.matches ? 0 : start(dir);
  if (calm.matches) yaw = 0;
  look.tx = look.ty = 0;
  lastInput = performance.now();
  sfx.slide();
}
function jump(i, group) {
  const d = mod(i - Math.round(target) + N * 10), n = Math.round(target) + (d > N / 2 ? d - N : d);
  if (n === target) { if (reader.on) reader.close(); via = group; auto = !solved; hud.show(i, via); return; }
  visit(n, true, group);
}
const step = (d) => visit(Math.round(target) + d);
const here = () => Math.abs(target - pos) < 0.12;

function snap() {
  solved = true; auto = false; goal = 0; settle = 1;
  look.tx = look.ty = 0;
  sfx.lock();
  if (!reader.on) history.replaceState(null, "", mod(target) ? "#" + SHOW[mod(target)].id : location.pathname);
  reader.warm(SHOW[mod(target)]);
}
// 觀眾走動：d 是角度
function walk(d) {
  if (!here() || calm.matches || zoomTo || reader.on) return;
  idle = 0;
  if (auto) { auto = false; goal = yaw; }
  const was = goal;
  goal = clamp(goal + d, -LIMIT, LIMIT);
  if (!solved && was * goal <= 0) snap();   // 走過頭也算找到了
}

// 跑不順的電腦：自動把畫面精細度降一點，換取順暢（只降不升，才不會忽清楚忽模糊）
let slow = 17, count = 0, moving = false, aside = false;
function pace(ms) {
  if (held || crisp || ms > 200 || aside || dawn() < DONE || (calmN > 2 && !moving)) { count = 0; return; }
  slow += (ms - slow) * 0.08;
  if (++count > 40 && slow > 20.5 && fine > (moving ? 0.7 : 0.5)) { fine *= 0.86; count = 0; slow = 17; size(); }
}

let breath = 0, turnN = 0;
const DONE = 150, SOON = 40, REST = 36;   // SOON：算到這裡就能看，剩下的等畫面停了再補
// 下一件先算好，其他的先算個大概，最後再全部補完
const next = () => {
  const near = []; for (let d = 1; d <= N / 2; d++) near.push(d, -d);
  const all = near.map((d) => plans[planOf(SHOW[mod(target + d)])]);
  return [all[0]].find((k) => k.done < DONE) || all.find((k) => k.done < SOON) || all.find((k) => k.done < DONE) || null;
};
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r - 0.5; };

function render(ms) {
  const real = ms - before, dt = clamp(real / 1000, 0, 0.05);
  before = ms; time += dt;
  pace(real);
  const ease = (r) => 1 - Math.exp(-dt * r);
  if (!held) {
    const far = target - pos;
    if (calm.matches) pos = target;
    else { pace2 += (4.4 * far - 4.2 * pace2) * dt; pos += pace2 * dt; }            // 起步慢、停下也慢，中途改主意也不會頓
    if (Math.abs(target - pos) < 0.0006 && Math.abs(pace2) < 0.01) { pos = target; pace2 = 0; }
    // 先看見空白的石膏，投影機才亮起來
    const on = time > (back > 0 || named ? 0.1 : 1.7) ? 1 : 0;
    lit += (on - lit) * ease(lit < 0.5 ? 5 : 2.6);

    if (here() && !solved && lit > 0.6 && grow > plans[plan].full - 1.6) {     // 等積木長得差不多才開始算時間
      idle += dt; since += dt;
      if (idle > (target === 0 ? WAIT_FIRST : WAIT) || since > 12) auto = true;
      if (Math.abs(yaw) < CATCH + since * 0.01) snap();   // 找得越久，吸力越大
    }
    if (auto && here()) goal *= Math.exp(-dt * 2);
    if (solved && !down) goal *= Math.exp(-dt * 3);
    // 人有重量：起步、停下都慢一拍；越接近對的位置，越像被輕輕拉住
    const turn = here() || calm.matches ? 1 : smooth(0, 1, 1 - Math.min(1, Math.abs(target - pos))), pull = goal * turn * (1 - 0.45 * Math.exp(-((goal / 0.17) ** 2)));
    const w = solved && !down ? 4.6 : here() ? 8.5 : 5;
    speed += (w * w * (pull - yaw) - 2 * w * speed) * dt;
    yaw += speed * dt;
    if (Math.abs(yaw) + Math.abs(speed) < 4e-5 && solved) yaw = speed = 0;
    settle *= Math.exp(-dt * 2.2); if (settle < 0.002) settle = 0;
    dim += ((solved ? 1 : 0) - dim) * ease(solved ? 1.7 : 3.2); if (solved && dim > 0.998) dim = 1;
    zoom += (zoomTo - zoom) * ease(3.6);
    look.x += (look.tx - look.x) * ease(2.4);
    look.y += (look.ty - look.y) * ease(2.4);
    const show = solved && here() && Math.abs(yaw) < 0.05 && dim > 0.55 && !zoomTo && !reader.on;
    if (wanted && show) { const w = wanted; wanted = null; reader.open(w); }
    reading += ((reader.on ? 1 : 0) - reading) * (calm.matches ? 1 : ease(reader.on ? 4.4 : 4.2)); if (Math.abs((reader.on ? 1 : 0) - reading) < 0.0008) reading = reader.on ? 1 : 0;
    tag += ((show ? 1 : 0) - tag) * ease(show ? 3 : 10);
  }

  const i = Math.floor(pos), f = pos - i, a = who(i), b = who(i + 1), near = who(Math.round(pos)), cx = gap() * (f < 0.5 ? f : f - 1);
  // 前後兩件的積木不一樣：舊的沉下去，燈全暗的那一刻換好，亮起來時新的才開始長
  const want = near, unlike = a !== b;
  const night = unlike ? smooth(0.2, 0.44, f) * smooth(0.86, 0.56, f) : 0;
  if (want !== plan) {
    swap(want, held || calm.matches ? GROWN : 0);
    if (!held && fine > 0.8) { fine = 0.8; size(); }     // 樹幹、竹竿多的那幾件，動的時候用八成的精細度；停下來會補回最細
  }
  const gone = Math.abs(pos - Math.round(pos)), k0 = plans[plan];
  if (gone < 0.04) landed = true;
  const down1 = landed && unlike ? 2.6 * clamp((gone - 0.24) / 0.22, 0, 1) ** 1.7 : 0;
  const growing = grow < k0.full || down1 > 0 || sunk > 0;
  if (growing) { if (!held) grow = Math.min(k0.full, grow + dt); sunk = down1; }
  const under = k0.flat ? dim * (1 - smooth(0.02, 0.4, Math.abs(yaw))) : 0;
  if (growing || under !== flush) { flush = under; pose(k0, grow, sunk, flush); }
  shared.texA.value = slides[a].t;
  shared.texB.value = slides[b].t;
  const off = Math.sin(Math.PI * f), side = smooth(0.02, 0.4, Math.abs(yaw)), shut = smooth(0.18, 0.42, f) * smooth(0.84, 0.58, f);
  // 換片：燈先暗下來，幻燈片掉一張，燈再亮（展間之間那段暗的過道）
  shared.drop.value = smooth(0.45, 0.55, f);
  shared.lamp.value = lit * (1 - 0.82 * shut) * (1 - night) * (0.9 + 0.16 * dim * (1 - side)) + 0.1 * settle * lit;
  shared.blur.value = 2.2 * shut + 0.7 * smooth(0.3, 0.7, Math.abs(yaw)) + (calm.matches ? 0 : 5.2 * settle * (1 - settle));      // 對上的那一刻，投影機輕輕失焦再對準
  own.even.value = 0.28 + 0.64 * (1 - side);
  own.melt.value = k0.kind === 2 || SHOW[near].id === "enigma" ? 0.94 * dim * (1 - side) * smooth(0.12, 0.02, Math.abs(pos - Math.round(pos))) : 0;
  own.bare.value = k0.kind === 1 ? 1 : Math.max(1 - smooth(0.3, 0.85, grow / Math.max(k0.full, 0.01)), smooth(0.2, 1.3, sunk)); own.air.value = held ? 0 : time;
  own.haze.value = side * 0.0105; own.cityOn.value = dim * (1 - side);
  own.rough.value = clamp(0.5 * Math.log2(260 / (samples + 1)), 0, 2.6);
  own.glow.value = smooth(1.5, GROWN, grow) * ((k0.city ? 0.05 : 0.12) + 0.5 * side) * lit * (1 - night);
  own.room.value = [0.86, 1, 0.58][k0.kind] * (1 - (tall || k0.city ? 0.985 : 0.945) * dim * (1 - side)) * (1 - 0.6 * off) * (1 - night);
  own.wash.value.set(...k0.look.wash); own.wash.value.w *= lit * (1 - 0.94 * dim * (1 - side)) * (1 - 0.6 * off) * (1 - night);
  // 過道的光：牆和地板一路亮著，走過去的時候看得到自己在往前；讀說明的時候留一點，牆才不會整面變黑
  const from = plans[a].look.wash, to = plans[b].look.wash, on = off ** 0.8;
  own.walk.value.set(...[0, 1, 2].map((q) => 0.55 + 0.45 * (from[q] + (to[q] - from[q]) * f)), lit * Math.max(on, 0.42 * reading, 0.45 * side));
  lens.uniforms.open.value = held ? 1 : smooth(0.1, 1.5, time);

  // 還沒動過的時候自己輕輕晃一點，看得出是立體的
  const sway = calm.matches || held || solved ? 0 : Math.sin(time * 0.6) * 0.02 * side;
  still += ((pal.out && mod(target) === near && SHOW[mod(target)].id === "melu" ? 0.3 : SHOW[mod(target)].id === "enigma" ? 0.35 : 1) - still) * ease(1.5);   // MELU 在走的時候，人就站穩一點
  const at = yaw + sway + look.x * (tall ? 0.02 : 0.032) * (1 - zoom) * still;
  const lift = 0.13 * smooth(0, 0.7, Math.abs(yaw)) + look.y * 0.014 * (1 - zoom) * still;
  AIM.z = plans[plan].aim;
  const R = (EYE.z - AIM.z) * (1 + 0.05 * side);
  camera.position.set(AIM.x + cx + Math.sin(at) * Math.cos(lift) * R, AIM.y + Math.sin(lift) * R, AIM.z + Math.cos(at) * Math.cos(lift) * R);
  camera.lookAt(ray.set(AIM.x + cx, AIM.y, AIM.z));
  const half = wide * (1 + (tall ? 0.16 : 0.04) * side) * (1 - zoom) * (1 + (aside2.back - 1) * reading) + close * zoom, k = 1 - zoom, e = camera.projectionMatrix.elements;
  camera.fov = (Math.atan(half) * 360) / Math.PI;
  camera.updateProjectionMatrix();
  e[8] -= (mid.x + (aside2.x - mid.x) * reading) * k * (1 - side) + (tall || plans[plan].city ? 0 : at * 0.16 * side);
  e[9] -= mid.y * k - RISE / half;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();   // 滑鼠指到哪裡要照偏移後的畫面算

  // 對上了才醒來：每秒 30 格，比較省電。離開畫面就回到睡著的樣子
  const scenery = liveOf(mod(target)), alive = !!scenery && solved && here() && !calm.matches && !held;
  let fresh = false;
  if (film !== (alive && (scenery === lives.enigma || scenery === lives.about || scenery === lives.bside))) { film = !film; if (film) crisp = false; size(); }
  sfx.air(alive && SHOW[mod(target)].id === "tata" && !zoomTo ? smooth(0.6, 3.5, scenery.wake) : 0);
  lives.kkday.point = lives.chatbot.point = lives.enigma.point = lives.about.point = lives.bside.point = alive && point.over && !down ? [point.over[0], point.over[1]] : null;
  if (!calm.matches && lives.enigma && [0, 1, N - 1].includes(mod(Math.round(target) - SHOW.findIndex((r) => r.id === "enigma")))) lives.enigma.near();
  if (alive && down && down.feel && point.over) scenery.point = [point.over[0], point.over[1]];     // 手機：手指拖著的時候，短片和影子跟著手指
  const palHere = SHOW[near].id === "melu", busy = palHere && pal.busy;
  moving = busy;
  pal.root.visible = pal.root.visible && palHere; pal.cloud.visible = pal.cloud.visible && palHere;
  pal.stage = lit * (1 - shut) * (0.55 + 0.45 * smooth(0.1, 1, lit));
  if (!palHere) own.palOn.value = 0;
  if (palHere && !held && !calm.matches && (alive || pal.out)) movePal(Math.min(real / 1000, 0.1));
  if (busy && crisp && alive) { crisp = false; size(); }
  // 唱片箱在畫面裡：等星星落定、積木都翻回來，牆就整面停住（時間也停），把力氣留給手上那張
  const wallB = lives.bside, whole = parked && reader.on && reading === 1 && pos === target && scenery === wallB && wallB.wake >= wallB.end && !wallB.due() && performance.now() - sized > 600;
  calmFor = whole ? calmFor + real : 0; const resting = calmFor > 400;
  // 短片每秒 24 張：影片換一張、牆上就換一張（每秒固定更新 30 次的話，節奏對不上，會走一下頓一下）
  if (resting) beat = 0;
  else if (alive) { beat += real / 1000; const due = scenery.due?.(ms); if (due === undefined ? beat > (busy ? 0.012 : 0.03) : due || beat > 0.06) { scenery.step(Math.min(beat, 0.1)); beat = 0; fresh = true; if (scenery.cut) calmN = 0; } }
  else beat = 0;
  if (!held) for (const id in lives) if (lives[id].wake !== rest(id) && SHOW[a].id !== id && (f === 0 || SHOW[b].id !== id)) { lives[id].set(rest(id)); if (id === "melu") { pal.reset(); lives.melu.follow(0); } }

  // 間接光：燈光有變就跟著算，停下來就慢慢變乾淨
  if (off > 0.02 || lit < 0.98 || growing) samples = Math.min(samples, 14);
  const gliding = alive && (scenery === lives.about || scenery === lives.bside) && scenery.due();          // About 的白線正在走：背景的計算讓路，才不會搶到它的時間
  if (samples < 360 && !resting) { samples = bake(k0, 0, samples, samples < 3 ? 5 : samples > 60 && !gliding ? 3 : 1); if (samples >= 360) mark = ""; }
  // 順便幫還沒看的作品先算好
  // 開場和還不能看的時候多算一點；積木在長、人在走、畫面正在換的時候不算，停下來每張只算一輪
  const quiet = !growing && off < 0.02 && !gliding && !down && Math.abs(speed) < 0.004, rush = dawn() < SOON || (time < 2.5 && dawn() < DONE);
  let late = resting ? null : rush ? plans[plan] : quiet && !(alive && fresh) ? (dawn() < DONE ? plans[plan] : next()) : null;
  if (late && !rush && !held) { if (breath > 0) { breath--; late = null; } else if (real > 24) breath = 4; }     // 剛才那張慢了，先算到這裡，隔幾張再繼續，讓動畫先走
  aside = !!late && !rush;
  if (late) ready(late, held ? 50 : rush && !growing ? 3 : 1);     // 積木正在長的時候一張只算一輪，全暗的那段剛好補得上

  // 畫面沒在動，就一張一張疊上去，邊緣和影子會越來越細；疊夠了就停，不浪費電
  const sign = [at, cx, own.walk.value.w, lift, half, shared.lamp.value, shared.drop.value, own.room.value, a, grow, sunk, reading, lens.uniforms.open.value].map((v) => v.toFixed(4)).join();
  if (sign !== mark || samples < 60 || dawn() < DONE) { calmN = 0; mark = sign; if (crisp) { crisp = false; size(); } }
  if (resting) {}
  else if (alive ? fresh || !calmN : calmN < REST) {
    if (calmN && !busy) { e[8] += (halton(calmN % REST, 2) * 2) / own.view.value.x; e[9] += (halton(calmN % REST, 3) * 2) / own.view.value.y; }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    own.tick.value = calmN || 64 + (turnN = (turnN + 1) % 32); lens.uniforms.seed.value = calmN || held ? 3 : 3 + turnN;      // 走動時雜點每張換位置，不會像髒玻璃黏在畫面上
    own.flip.value = -1; ground.visible = false;
    renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, camera);
    own.flip.value = 1; ground.visible = true;
    renderer.setRenderTarget(now); renderer.clear(); renderer.render(scene, camera);
    const z = addMat.uniforms.zone.value;
    if (pal.root.visible) { const c = onScreen(pal.center), v = own.view.value; z.set(c.x * v.x, c.y * v.y, c.r * v.y * (busy ? 2.4 : 1.25), busy ? 0.94 : 0.45); } else z.w = 0;
    addMat.uniforms.mixing.value = Math.max(1 / (calmN + 1), alive ? (scenery === lives.bside && gliding ? 0.9 : scenery !== lives.tata && scenery !== lives.melu ? 0.62 : 0.3) : 0);       // 城市在動的時候只留最近幾張，不拖影
    paint(addMat, sum);
    if (!crisp || calmN > (alive ? 2 : 10)) paint(lens, null);       // 補細的時候，先算好幾張再換上去，不會閃
    calmN++;
    // 補到最細還跑得動才留著；跑不動就回到粗一點的，順暢優先
    if (alive && crisp) { load += (real - load) * 0.1; if (load > 45) { heavy = true; crisp = false; size(); } }
    if (alive && !busy && calmN > REST && fine < 1 && !crisp && !heavy && !film) { crisp = true; load = 33; size(); }
  } else if (!alive && fine < 1 && !crisp && !held) { crisp = true; size(); }
  space.classList.toggle("can-open", solved && here() && !down && !!SHOW[mod(target)].href);
  hud.show(near, here() ? via : "");
  if (ghost && pos === target) ghost = null;
  hud.fade(tag);
}

// ── 畫面和標籤的位置：標籤固定在作品右邊乾淨的牆上，不壓到作品；不夠寬就放到下方 ──
let wide = 0.2, close = 0.15;
const mid = { x: 0, y: 0 }, aside2 = { x: 0, back: 1 };        // aside2：讀說明的時候，作品退到左邊
// 站在正面看，積木的底邊比畫面的下緣低多少（以畫面一半的高度為 1）；沉進地板的那幾塊不算
const hang = () => Math.max(...plans.map((k) => Math.max(...[
  ...k.boxA.slice(0, k.nb).map((b, i) => [i, k.rest[i] - k.boxB[i].y, b.z + Math.abs(k.boxB[i].z * Math.cos(b.w)) + Math.abs(k.boxB[i].x * Math.sin(b.w))]),
  ...k.cylA.slice(0, k.nc).map((c, i) => [k.nb + i, 0, c.z + c.w]),
].filter(([i]) => !k.flat?.includes(i)).map(([, y, z]) => ((EYE.y - y) / (EYE.z - z) + RISE) / TAN.y - 1))));
function frame() {
  const as = W / H, pad = clamp(W * 0.03, 20, 44), card = clamp(W * 0.17, 200, 270), gap = clamp(W * 0.032, 28, 52);
  // 直式：上面留給選單、下面留給文字和聲音開關，螢幕矮的時候畫面縮小一點讓位
  // 字從積木最低的那條底邊再往下 16 開始，八格同一個高度，不會壓在積木上；離 Sound 至少留 AIR
  const HEAD = 62, UNDER = 16, WORDS = 161, AIR = H < 620 ? 18 : 30, SOUND = 43, FOOT = UNDER + WORDS + AIR + SOUND, drop = tall ? hang() : 0;
  const most = (2 * (H - HEAD - FOOT)) / (2 + drop), tight = tall && W * 0.88 * (TAN.y / TAN.x) > most;      // most：畫面最高可以多高
  wide = tight ? (TAN.y * H) / most : tall ? TAN.x / 0.88 / as : Math.max(TAN.y / 0.65, TAN.x / 0.62 / as);
  close = Math.min(TAN.y, TAN.x / as) * 0.985;
  const hx = (TAN.x / (wide * as)) * W / 2, hy = (TAN.y / wide) * H / 2, all = hx * 2 + gap + card;
  const beside = !tall && all < W - pad * 2, left = beside ? (W - all) / 2 : W / 2 - hx;
  mid.x = ((left + hx) / W) * 2 - 1;
  mid.y = tall ? 1 - clamp((H / 2) * 0.77, HEAD + hy, Math.max(HEAD + hy, H - FOOT - (1 + drop) * hy)) / (H / 2) : beside ? 0.02 : 0.12;
  // 讀說明：左邊留給作品，右邊是一欄字
  const rw = clamp(W * 0.46, 380, 760), free = W - rw - pad - 72, hr = Math.min(hx, Math.max(150, (free - pad * 0.9 - clamp(W * 0.045, 30, 84)) / 2));
  aside2.back = beside ? hx / hr : 1; aside2.x = beside ? ((pad * 0.9 + hr) / W) * 2 - 1 : mid.x;
  document.body.style.setProperty("--rw", `${rw}px`);
  // 投影邊緣是柔的，看得到的畫面大約在 95% 就結束：連結的底線對齊那裡，不是對齊理論上的邊
  const cy = (H / 2) * (1 - mid.y), s = document.body.style;
  document.body.classList.toggle("is-below", !beside);
  s.setProperty("--x", `${beside ? left + hx * 2 + gap : pad}px`);
  s.setProperty("--w", `${beside ? card : W - pad * 2}px`);
  s.setProperty("--y", `${beside ? H - (cy + hy * 0.95) + 4 : tall ? cy + hy * (1 + drop) + UNDER : cy + hy + 26}px`);
}

// ── 小標籤、選單 ──
const hud = (() => {
  const $ = (s) => document.querySelector(s);
  const nav = $(".menu"), el = $(".tag"), [title, kind, line] = ["title", "kind", "line"].map((k) => el.querySelector(".tag__" + k));
  // 標籤的字先載好，走到那一格才不會換一次字型
  document.fonts?.load('400 17px "Noto Serif TC"', SHOW.map((r) => r.title + (r.line || "")).join("")).then(() => hud.wrap()).catch(() => {});
  const link = el.querySelector(".tag__link"), more = el.querySelector(".tag__more"), noise = $(".noise"), ticks = $(".ticks");
  let shown = "", seen = -1;
  ticks.innerHTML = "<i></i>".repeat(N);
  [...MENU.filter(([g]) => g === "work" || g === "about"), ["contact", "Contact"]].forEach(([group, text]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = text; b.dataset.group = group;
    b.addEventListener("click", () => group === "contact" ? contact() : jump(SHOW.findIndex((r) => r.group === group || r.also === group), group));
    nav.append(b);
  });
  $(".brand").addEventListener("click", () => jump(0, ""));
  link.addEventListener("click", (e) => {     // 一般點擊跟點畫面一樣推近；要開新分頁的照瀏覽器原本的做法
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); open();
  });
  more.addEventListener("click", read);
  [title, kind, line].forEach((x) => x.addEventListener("click", read));
  noise.addEventListener("click", () => noise.setAttribute("aria-pressed", String(sfx.toggle())));
  return {
    show(i, group) {
      const r = SHOW[i], key = i + group;
      if (key === shown) return;
      shown = key;
      document.body.dataset.room = r.id;
      title.textContent = r.title.replace("Bamboo Fox", "Bamboo\u00a0Fox");
      kind.textContent = r.year ? `${r.label}, ${r.year.replace(/\s*–\s*/, "\u00a0\u2060–\u2060\u00a0")}` : r.label;
      // 以逗號、頓號為單位斷行，不把詞切開
      // 標點另外包起來：斷成兩行時收掉，排成一行才留著；句尾不放句號
      line.replaceChildren(...(r.line || "").replace(/。$/, "").split(/(?<=[，、])/).map((s) => {
        const part = document.createElement("span"), mark = /[，、]$/.test(s);
        part.append(mark ? s.slice(0, -1) : s);
        if (mark) part.append(Object.assign(document.createElement("i"), { textContent: s.slice(-1) }));
        return part;
      }));
      line.hidden = !r.line;
      this.wrap();
      link.hidden = !r.href || !r.enter; more.hidden = !r.read; el.classList.toggle("can-read", !!r.read);
      if (r.href) { link.href = r.href; link.textContent = r.link; }
      nav.querySelectorAll("button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.group === (group || r.group)));
      [...ticks.children].forEach((t, j) => t.classList.toggle("is-on", j === i));
    },
    // 一行放不下、自己斷成兩行的時候，也照有斷行的樣子排
    wrap() {
      line.classList.remove("is-split");
      line.classList.toggle("is-split", new Set([...line.children].map((s) => s.offsetTop)).size > 1);
    },
    fade(v) {
      if (Math.abs(v - seen) < 0.002) return;
      seen = v;
      el.style.opacity = v > 0.001 ? 1 : 0;       // 一行接一行，從糊到清楚，跟投影機對焦是同一個動作
      [...el.children].forEach((x, j) => x.style.setProperty("--a", smooth(j * 0.13, 0.56 + j * 0.13, v).toFixed(3)));
      el.classList.toggle("is-sharp", v > 0.99);
      el.classList.toggle("is-off", v < 0.02); el.classList.toggle("is-idle", v < 0.4);
    },
  };
})();
addEventListener("resize", () => requestAnimationFrame(() => hud.wrap()));

// ── 操作 ──
let wheel = 0, wheelAt = 0, down = null, lastX = null;
space.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (reader.on) return reader.scroll(e.deltaY);
  const t = performance.now();
  if (t - wheelAt > 200) wheel = 0;
  wheelAt = t;
  if (t - lastInput < 1700) return;
  wheel += e.deltaY + e.deltaX;
  if (Math.abs(wheel) > 40) { move(Math.sign(wheel)); wheel = 0; }
}, { passive: false });
// 往下捲：還沒對上就先帶過去，已經對上才換下一件
function move(d) {
  if (solved || auto || !here()) return step(d);
  auto = true;
  lastInput = performance.now() - 250;
}
const reader = createReader({
  tag: document.querySelector(".tag"),
  onOpen() { tag = 0; hud.fade(0); look.tx = look.ty = 0; point.on = false; },
  onClose() { lastInput = performance.now(); if (via === "contact") via = ""; },
  onNext: () => (SHOW[mod(target)].id === "about" ? contact() : visit(Math.round(target) + 1, true)),
  onEnter() { reader.close({ back: false, quick: true }); open(); },
});
function contact() {
  if (reader.on === "contact") return;
  if (reader.on) reader.close({ back: false, quick: true });
  jump(0, "contact"); wanted = CONTACT;
}
function read() { if (solved && here() && !zoomTo) reader.open(SHOW[mod(target)]); }
function open() {
  const r = SHOW[mod(target)];
  if (!here()) return;
  if (reader.on) return reader.close();
  if (!solved) { auto = true; return; }
  if (r.read && !r.enter) return read();
  if (!r.href) return step(1);
  if (zoomTo) return;
  zoomTo = 1;
  point.on = false;
  document.body.classList.toggle("is-leaving", /^https/.test(r.href));   // 產品一打開都是夜晚，先收暗再接過去
  look.tx = look.ty = 0;
  setTimeout(() => { if (zoomTo === 1) location.href = r.href; }, calm.matches ? 0 : 1050);
}
addEventListener("crate", (e) => { parked = e.detail; }); addEventListener("resize", () => { sized = performance.now(); });
space.addEventListener("pointerdown", (e) => {
  down = { x: e.clientX, y: e.clientY, px: e.clientX, far: 0, pal: touches(e.clientX, e.clientY) };
  space.setPointerCapture(e.pointerId);
});
space.addEventListener("pointermove", (e) => {
  // 滑鼠在幻燈片的哪裡（-1 到 1）：從投影機的位置看過去
  const feel = e.pointerType !== "mouse" && !!down && solved && here() && !zoomTo && !reader.on && !calm.matches && ["enigma", "about", "bside"].includes(SHOW[mod(target)].id);
  if (e.pointerType === "mouse" || feel) { ray.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2, 0.5).applyMatrix4(camera.projectionMatrixInverse); point.over = [-ray.x / ray.z / TAN.x, (-ray.y / ray.z - RISE) / TAN.y]; }
  const mouse = e.pointerType === "mouse", lead = pal.out && solved && here() && !zoomTo;
  if (lead && (mouse || (down && down.far > 6))) Object.assign(point, { x: e.clientX, y: e.clientY, on: true, t: performance.now() });
  if (down) {
    const dx = e.clientX - down.px;
    down.px = e.clientX;
    down.far = Math.max(down.far, Math.hypot(e.clientX - down.x, e.clientY - down.y)); down.feel = feel && down.far > 6;
    // 滑鼠往右＝人往右走；手指則像推著展場轉
    if (down.far > 6 && Math.abs(e.clientX - down.x) > Math.abs(e.clientY - down.y) && !(lead && !mouse) && !feel) walk(mouse ? (dx / W) * 2 : (-dx / W) * 2.4);
  } else if (mouse) {
    if (lastX !== null && !solved) walk(((e.clientX - lastX) / W) * 2);
    // About 的滑鼠是太陽：視角只跟著偏一點點，石膏的縫才不會切過臉
    if (solved) { const k = { about: 0.25, bside: 0.4 }[SHOW[mod(target)].id] || 1; look.tx = ((e.clientX / W) * 2 - 1) * k; look.ty = ((e.clientY / H) * 2 - 1) * k; }
  }
  lastX = mouse ? e.clientX : null;
});
space.addEventListener("pointerup", (e) => {
  if (!down) return;
  if (e.pointerType !== "mouse") point.over = null;
  const dx = e.clientX - down.x, dy = e.clientY - down.y, far = down.far, hi = down.pal;
  down = null;
  if (far < 8 && hi && !reader.on) pal.hello();             // 點到 MELU 是打招呼，點其他地方才是進去
  else if (far < 8) open();
  else if (!reader.on && e.pointerType !== "mouse" && Math.abs(dy) > 46 && Math.abs(dy) > Math.abs(dx)) move(dy < 0 ? 1 : -1);
});
space.addEventListener("pointercancel", (e) => { down = null; if (e.pointerType !== "mouse") point.over = null; });
space.addEventListener("pointerleave", (e) => { lastX = null; point.over = null; if (e.pointerType === "mouse") point.on = false; look.tx = look.ty = 0; });
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || reader.on) return;
  if (["ArrowDown", "ArrowRight", "PageDown"].includes(e.key)) visit(Math.round(target) + 1, true);
  else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) visit(Math.round(target) - 1, true);
  else if (e.key === "Enter" && document.activeElement === space) open();
  else return;
  e.preventDefault();
});
addEventListener("pageshow", (e) => { if (e.persisted) { zoom = zoomTo = 0; document.body.classList.remove("is-leaving"); } });
addEventListener("resize", layout);
// 上一頁、下一頁：網址換到哪一件，人就走到哪一件
addEventListener("popstate", () => { if (reader.on) return; const id = location.hash.slice(1).split("/")[0]; if (id === "contact") return contact(); const i = Math.max(0, SHOW.findIndex((r) => r.id === id)); if (i !== mod(target)) jump(i, ""); });

window.__lab = {
  pal, lives, sfx,
  // 只給拍圖檢查用：n 第幾件、y 站的角度
  set(n, y = 0) { held = true; pos = n; target = Math.round(n); yaw = goal = y; speed = 0; solved = !y; lit = 1; dim = y ? 0 : 1; settle = zoom = look.x = look.y = 0; tag = y ? 0 : 1; grow = plans[plan].full; samples = calmN = 0; },
  wake(t, x = null, hello = 0) {              // x：滑鼠指著石膏上的哪裡；hello：最後幾秒前點了 MELU
    if (SHOW[mod(target)].id === "melu") {
      pal.reset(); render(performance.now());
      for (let s = 0; s < t; s += 1 / 60) { if (hello && Math.abs(s - (t - hello)) < 1 / 120) pal.hello(); pal.step(1 / 60, { aim: x, gaze: x == null ? null : { x, y: 1.6 }, still: 0, playing: false }); }
      const p = own.palLamp.value, d = EYE.z - p.z;
      lives.melu.follow(pal.out, [(p.x - EYE.x) / d / TAN.x, ((p.y - EYE.y) / d - RISE) / TAN.y], pal.duck);
    }
    liveOf(mod(target))?.set(t); samples = calmN = 0; },
  grow(g) { grow = g; pose(plans[plan], g); samples = calmN = 0; },
  get spot() { const c = onScreen(pal.center); return [c.x * W, (1 - c.y) * H, c.r * H]; },
  get state() { return { 格: SHOW[mod(target)].id, 角度: +yaw.toFixed(2), 對上: solved, 自動: auto, 標籤: +tag.toFixed(1), 放大: +zoom.toFixed(1), 精細: +(crisp ? 1 : film ? Math.min(fine, 0.86) : fine).toFixed(2), 疊圖: calmN, 小機器人: pal.out ? pal.state : null, 落片: +shared.drop.value.toFixed(2), 短片: [lives.enigma.pick, +lives.enigma.at.toFixed(3)], 醒: +(liveOf(mod(target))?.wake ?? 0).toFixed(1) }; },
  cost(n = 30, light = 60) {
    const gl = renderer.getContext(), px = new Uint8Array(4), a = [];
    renderer.setRenderTarget(null);
    for (let i = 0; i < n; i++) { const s = performance.now(); samples = light; calmN = 0; render(s); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - s); }
    return +a.sort((x, y) => x - y)[n >> 1].toFixed(1);
  },
};

// 從作品頁按上一頁回來，直接站在剛剛那一件前面
const [spot, wantRead] = location.hash.slice(1).split("/"), back = SHOW.findIndex((r) => r.id === spot), named = spot === "contact";
if (named) { solved = true; lit = dim = 1; }
else if (back > 0) { pos = target = back; solved = true; lit = dim = 1; }
else { goal = yaw = calm.matches ? 0 : start(1); solved = calm.matches; }

layout();
if (back < 1 && !named && !calm.matches) goal = yaw = start(1);
Promise.all([document.fonts.load("400 200px Newsreader", "Hong-Qi Lu"), ...slides.map((s) => s.ready)]).then(() => {
  slides.forEach((s) => { draw(s); if (!s.r.live) renderer.initTexture(s.t); });
  warm();
  before = performance.now();
  document.body.classList.add("is-ready");
  renderer.setAnimationLoop(render);
  if (back > 0) reader.warm(SHOW[back]);
  if (named || (back > 0 && wantRead)) { reading = 1; if (named) via = "contact"; hud.show(named ? 0 : back, via); reader.open(named ? CONTACT : SHOW[back], { push: false, instant: true }); }
});

// ── 展場的聲音，預設關 ──
// 幻燈機的機構聲、對上時的一聲落定、很小的風扇聲，全部經過同一個房間的殘響
// 真實錄音：guyburns〈Slide projector #2〉，Elmo Omnigraphic 253AF，CC0
// https://freesound.org/people/guyburns/sounds/551486/
// 剪成一個檔，打開聲音才載入：[開始秒數, 長度]
const REEL = {
  fan: [0.35, 7], on: [10.94, 3], off: [14.09, 2.2],
  change: [[7.7, 0.93], [8.78, 0.93], [9.86, 0.93]],
};
function createRoomSound() {
  let ctx, out, gear, hum, reel, start, turn = 0, on = false, step = false;
  const setup = () => {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const rate = ctx.sampleRate, ir = ctx.createBuffer(2, rate * 1.9, rate);
    for (let c = 0; c < 2; c++) {        // 空的展間：殘響約 1.6 秒，高頻先消失
      const d = ir.getChannelData(c); let low = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / rate, w = Math.random() * 2 - 1, k = Math.exp(-t * 2.2) * 0.9;
        low += (w - low) * Math.max(k, 0.06);
        d[i] = low * Math.exp(-t * 4.1) * (t < 0.012 ? t / 0.012 : 1);
      }
    }
    const room = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain(), master = ctx.createGain();
    room.buffer = ir; wet.gain.value = 0.55; dry.gain.value = 0.6; master.gain.value = 0.8;
    out = ctx.createGain();
    out.connect(dry).connect(master); out.connect(room).connect(wet).connect(master); master.connect(ctx.destination);
    // 機器的聲音：一點直接聽到，一點從房間繞回來
    gear = ctx.createGain(); hum = ctx.createGain(); hum.gain.value = 0;
    const far = ctx.createGain(); far.gain.value = 0.35;
    hum.connect(gear); gear.connect(master); gear.connect(far).connect(room);
    fetch("exhibit/snd/projector.mp3").then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((d) => new Promise((yes, no) => ctx.decodeAudioData(d, yes, no)))
      .then((b) => {
        reel = b;
        const s = ctx.createBufferSource();
        s.buffer = b; s.loop = true; s.loopStart = REEL.fan[0]; s.loopEnd = REEL.fan[0] + REEL.fan[1];
        s.connect(hum); s.start(0, REEL.fan[0]);
        if (on) power(true);
      }).catch(() => {});                // 載不到就安靜，其他操作不受影響
  };
  const FAN = 1.5;
  const play = ([from, len], at, vol, to) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = reel; g.gain.value = vol; s.connect(g).connect(to); s.start(at, from, len);
    return g.gain;
  };
  // 開機：喀一聲，風扇轉起來，再接到循環；關機：喀一聲，慢慢停下
  const power = (up) => {
    const t = ctx.currentTime + 0.02, g = hum.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    if (start) { start.cancelScheduledValues(t); start.setTargetAtTime(0, t, 0.02); start = null; }
    if (up) {
      start = play(REEL.on, t, FAN, gear);
      g.linearRampToValueAtTime(0, t + 0.05); g.setValueAtTime(0, t + 2.3); g.linearRampToValueAtTime(FAN, t + 3);
    } else {
      start = play(REEL.off, t, FAN, gear);
      g.linearRampToValueAtTime(0, t + 0.06);
    }
  };
  const click = (at, freq, len, vol, q = 1.4, to = out) => {
    const n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    s.connect(f).connect(g).connect(to); s.start(at);
  };
  const body = (at, freq, len, vol, drop = 0.7, to = out) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(freq * drop, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(to); o.start(at); o.stop(at + len + 0.02);
  };
  const pan = (x) => { const p = ctx.createStereoPanner(); p.pan.value = clamp(x, -1, 1) * 0.6; p.connect(out); setTimeout(() => p.disconnect(), 3500); return p; };
  const note = (at, freq, len, vol, to, type = "sine", rise = 0.012, fall = 1) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, at); if (fall !== 1) o.frequency.exponentialRampToValueAtTime(freq * fall, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + rise); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(to); o.start(at); o.stop(at + len + 0.05);
  };
  // 摩擦聲：紙和筆尖。grit 是一秒幾次的顆粒感，才不會像吹氣
  const rub = (at, len, f0, f1, vol, q, to, peak, grit) => {
    const n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let g0 = 1, g1 = 1;
    for (let i = 0; i < n; i++) {
      const u = i / n, e = u < peak ? u / peak : (1 - u) / (1 - peak);
      if (grit && i % Math.max(1, Math.floor(ctx.sampleRate / grit)) === 0) g1 = 0.45 + Math.random() * 0.55;
      g0 += (g1 - g0) * 0.004; d[i] = (Math.random() * 2 - 1) * e * e * (3 - 2 * e) * g0;
    }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.value = vol;
    s.connect(f).connect(g).connect(to); s.start(at);
  };
  let city = null, airNow = 0;
  const cityHum = () => {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
    [[55, 0.022], [55.3, 0.022], [110.2, 0.011], [164.8, 0.004]].forEach(([f, v]) => { const o = ctx.createOscillator(), k = ctx.createGain(); o.frequency.value = f; k.gain.value = v; o.connect(k).connect(g); o.start(); });
    const n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let low = 0;
    for (let i = 0; i < n; i++) { low = (low + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = low * 3.5 * Math.min(1, i / 4000, (n - i) / 4000); }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), k = ctx.createGain();
    s.buffer = b; s.loop = true; f.type = "lowpass"; f.frequency.value = 320; k.gain.value = 0.05; s.connect(f).connect(k).connect(g); s.start();
    return g;
  };
  document.addEventListener("visibilitychange", () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
  return {
    toggle() {
      if (!ctx) setup();
      ctx.resume(); on = !on;
      if (!on && city) { city.gain.setTargetAtTime(0, ctx.currentTime, 0.1); airNow = 0; }
      if (reel) power(on);
      return on;
    },
    // 拉出舊片、新片落到定位：真的機器一次約一秒，三次錄音輪流用
    slide() {
      if (!on || !reel) return;
      play(REEL.change[turn++ % 3], ctx.currentTime + 0.01, 0.5, out);
    },
    // MELU 走在石膏上：很輕的金屬腳、跳起、落地，揮手時像電台的提示音。聲音跟著它左右移動
    pal(name, force, x) {
      if (!on || ctx.state !== "running") return;
      const t = ctx.currentTime + 0.012, to = ctx.createStereoPanner(), r = 0.94 + Math.random() * 0.12;
      to.pan.value = clamp(x, -1, 1) * 0.7; to.connect(out);
      if (name === "step") {
        step = !step;
        click(t, (step ? 1750 : 2050) * r, 0.024, 0.24 * force, 1.4, to); body(t, (step ? 235 : 265) * r, 0.06, 0.085 * force, 0.62, to);
      } else if (name === "hop") {
        click(t, 1300 * r, 0.02, 0.1 * force, 1.2, to); body(t, 210 * r, 0.16, 0.05 * force, 1.9, to);
      } else if (name === "land") {
        click(t, 640, 0.05, 0.4 * force, 0.8, to); click(t + 0.018, 1900 * r, 0.022, 0.16 * force, 1.4, to); body(t, 150 * r, 0.17, 0.25 * force, 0.6, to);
      } else if (name === "hello") {
        body(t + 0.05, 783.99, 0.3, 0.06, 0.999, to); body(t + 0.17, 1174.66, 0.5, 0.05, 0.999, to);
      } else if (name === "born") {
        [392, 587.33, 783.99, 1174.66].forEach((f, i) => body(t + i * 0.075, f, 0.55, 0.042, 0.999, to));
      }
      setTimeout(() => to.disconnect(), 1500);
    },
    // Tata 的城市：音高和做法照產品裡的 app/lib/hum.ts，點進去之後是同一座城市
    tata(name, force, x) {
      if (!on || ctx.state !== "running") return;
      const t = ctx.currentTime + 0.012, to = pan(x);
      if (name === "floor") note(t, 1560 * (0.72 + 0.28 * force), 0.06, 0.04 + 0.016 * force, to, "triangle", 0.006);
      else if (name === "settle") { note(t + 0.02, 440, 0.3, 0.085, to); note(t + 0.11, 660, 0.42, 0.07, to); note(t + 0.02, 110, 0.2, 0.12, to); }
      else if (name === "greet") { const f = 392 + (force % 8) * 49.5; note(t, f, 0.09, 0.038, to, "triangle", 0.01); note(t + 0.07, f * 1.25, 0.14, 0.03, to, "triangle", 0.01); }
      else if (name === "star") { note(t, 1318, 0.9, 0.03, to, "sine", 0.05, 0.5); note(t + 0.03, 1977, 0.7, 0.014, to, "sine", 0.05, 0.5); }
    },
    // 城市的低鳴：慢慢進來，離開就慢慢退掉
    air(v) {
      if (!on || !ctx || Math.abs(v - airNow) < 0.02 && (v || !airNow)) return;
      airNow = v; if (!city) city = cityHum();
      city.gain.setTargetAtTime(v, ctx.currentTime, 0.35);
    },
    // 竹林：竹節敲擊、風、竹印的鈴聲
    enigma(name, force, x) {
      if (!on || ctx.state !== "running") return;
      const t = ctx.currentTime + 0.012, to = pan(x), r = 0.95 + Math.random() * 0.1, knock = (at, f, v) => { body(at, f, 0.09, v, 0.93, to); click(at, f * 3.1, 0.012, v * 1.1, 2.2, to); };
      if (name === "gem") note(t, 392, 0.9, 0.04, to, "sine", 0.12);
      else if (name === "seal") { rub(t, 1.1, 500, 1900, 0.09, 0.7, to, 0.7, 9); [523, 784, 1047, 1568].forEach((f, i) => note(t + 0.25 + i * 0.16, f, 0.9, 0.042 - i * 0.006, to, "sine", 0.01)); }
      else if (name === "wake") { rub(t, 0.7, 700, 1500, 0.1, 0.5, to, 0.5, 14); knock(t + 0.5, 420 * r, 0.09); }
      else if (name === "heart") { body(t, 58, 0.2, 0.26 * force, 0.72, to); body(t + 0.22, 50, 0.24, 0.17 * force, 0.72, to); }
      else if (name === "glint") { note(t, 2350, 1.1, 0.022 * force, to, "sine", 0.03, 1.12); note(t + 0.05, 3520, 0.8, 0.012 * force, to, "sine", 0.05, 1.05); rub(t, 0.6, 3800, 6200, 0.04, 2, to, 0.6, 0); }
      else if (name === "drop") { note(t, 880, 0.12, 0.09 * force, to, "sine", 0.004, 1.9); note(t + 0.1, 1320, 0.9, 0.035 * force, to, "sine", 0.01); note(t + 0.34, 990, 0.9, 0.018 * force, to, "sine", 0.01); }
      else if (name === "come") { body(t + 0.35, 74, 0.34, 0.2 * force, 0.7, to); rub(t, 0.9, 260, 520, 0.12 * force, 0.8, to, 0.6, 10); knock(t + 0.62, 310 * r, 0.1); knock(t + 0.75, 262 * r, 0.07); }
      else if (name === "slash") rub(t, 0.34, 900, 4600, 0.2 * force, 1, to, 0.45, 0);
      else if (name === "block") { knock(t, 610 * r, 0.13); knock(t + 0.05, 820 * r, 0.08); note(t, 1175, 0.6, 0.045, to, "sine", 0.004); }
      else if (name === "throw") rub(t, 0.42, 420, 1700, 0.15, 0.9, to, 0.85, 0);
      else if (name === "hit") { body(t, 96, 0.3, 0.15 * Math.min(force, 1.2), 0.5, to); knock(t + 0.03, 480 * r, 0.09); knock(t + 0.12, 360 * r, 0.07); knock(t + 0.2, 560 * r, 0.05); rub(t + 0.08, 1.2, 3200, 1500, 0.11 * force, 0.5, to, 0.15, 26); note(t + 0.02, 784, 0.7, 0.04, to, "sine", 0.005); }
      else if (name === "ask") { note(t, 440, 0.4, 0.045, to, "triangle", 0.01); note(t + 0.15, 587, 0.5, 0.04, to, "triangle", 0.01); }
      else if (name === "turn") knock(t, force ? 640 : 460, 0.13);
      else if (name === "chosen") (force ? [392, 494, 659] : [330, 392, 466]).forEach((f, i) => note(t + i * 0.09, f, 0.7, 0.045, to, "triangle", 0.012));
      else if (name === "dawn") { rub(t, 2.4, 900, 2200, 0.07, 0.4, to, 0.6, 12); [392, 494, 587, 784, 988].forEach((f, i) => note(t + i * 0.22, f, 1.7, 0.036, to, "sine", 0.06)); }
    },
    // 竹狐：對話框彈出來、打字、劃掉、改對
    fox(name, force, x) {
      if (!on || ctx.state !== "running") return;
      const t = ctx.currentTime + 0.012, to = pan(x), r = 0.94 + Math.random() * 0.12;
      if (name === "wake") { note(t, 294, 0.34, 0.05, to, "sine", 0.05, 1.34); note(t + 0.16, 440, 0.3, 0.035, to, "sine", 0.03, 1.12); }
      else if (name === "pop") { note(t, 250 + 70 * force, 0.15, 0.12 * force, to, "sine", 0.008, 1.9); click(t, 1300, 0.02, 0.09 * force, 0.9, to); }
      else if (name === "key") { click(t, 1900 * r, 0.014, 0.2 * force, 1.2, to); body(t, 230 * r, 0.05, 0.05 * force, 0.8, to); }
      else if (name === "strike") { rub(t, 0.3, 1500 * r, 2700 * r, 0.2 * force, 1.1, to, 0.2, 50); note(t + 0.04, 220, 0.3, 0.06 * force, to, "triangle", 0.012, 0.79); }
      else if (name === "fix") { note(t, 392, 0.22, 0.06, to, "triangle", 0.008); note(t + 0.1, 587, 0.36, 0.055, to, "triangle", 0.008); }
      else if (name === "drop") { rub(t, 0.34, 2400, 1100, 0.12, 0.6, to, 0.3, 24); body(t + 0.3, 120, 0.12, 0.1, 0.7, to); }
      else if (name === "check") { note(t, [523, 587, 659][force], 0.26, 0.055, to, "triangle", 0.006); click(t, 2600, 0.012, 0.1, 1.1, to); }
      else if (name === "slot") { click(t, 1000 * r, 0.03, 0.2, 0.8, to); body(t, 150 * r, 0.07, 0.08, 0.75, to); }
      else if (name === "glad") { note(t, 587, 0.18, 0.06, to, "sine", 0.012, 1.1); note(t + 0.13, 784, 0.18, 0.055, to, "sine", 0.012, 1.08); note(t + 0.27, 988, 0.42, 0.05, to, "sine", 0.012); }
    },
    // About 的路口：白線在柏油上滑過、對齊、太陽出來、影子轉動
    about(name, force, x) {
      if (!on || ctx.state !== "running") return;
      const t = ctx.currentTime + 0.012, to = pan(x), r = 0.94 + Math.random() * 0.12;
      if (name === "slide") rub(t, 1.7, 300 * r, 620 * r, 0.15 * force, 0.6, to, 0.45, 42);
      else if (name === "set") { body(t, 82 * r, 0.24, 0.17 * force, 0.68, to); click(t, 620 * r, 0.05, 0.22 * force, 0.7, to); click(t + 0.014, 2500 * r, 0.03, 0.07 * force, 0.9, to); }
      else if (name === "sun") { rub(t, 3.2, 420, 1500, 0.045, 0.4, to, 0.55, 0); [196, 293.66, 392, 493.88].forEach((f, i) => note(t + 0.2 + i * 0.34, f, 2.6, 0.034 - i * 0.004, to, "sine", 0.5)); }
      else if (name === "tick") note(t, 1174.66 * r, 0.12, 0.012, to, "triangle", 0.004);
    },
    // B面：封套翻面、紅星甩出去、停好
    bside(name, force, x) {
      if (!on || ctx.state !== "running") return;
      const t = ctx.currentTime + 0.012, to = pan(x), r = 0.9 + Math.random() * 0.2;
      if (name === "flip") { rub(t, 0.16, 700 * r, 1700 * r, 0.10 * force, 0.7, to, 0.4, 0); click(t + 0.17, 760 * r, 0.035, 0.17 * force, 0.8, to); body(t + 0.17, 136 * r, 0.07, 0.08 * force, 0.75, to); }
      else if (name === "whoosh") rub(t, 0.46, 900, 4200, 0.13, 0.9, to, 0.6, 0);
      else if (name === "land") { note(t, 1318.5, 0.9, 0.03, to, "sine", 0.004); note(t + 0.05, 1975.5, 1.1, 0.018, to, "sine", 0.006); click(t, 1800, 0.014, 0.09, 1.1, to); }
    },
    // KKday 的桌面：紙滑過、放下、螢光筆、原子筆
    kkday(name, force, x) {
      if (!on || ctx.state !== "running") return;
      const t = ctx.currentTime + 0.012, to = pan(x), r = 0.92 + Math.random() * 0.16;
      if (name === "glide") rub(t, 0.85, 1500 * r, 2600 * r, 0.15 * force, 0.5, to, 0.35, 26);
      else if (name === "place") { click(t, 900 * r, 0.05, 0.3 * force, 0.7, to); click(t + 0.012, 3200 * r, 0.03, 0.12 * force, 0.8, to); body(t, 118 * r, 0.1, 0.13 * force, 0.7, to); }
      else if (name === "mark") { click(t, 1500 * r, 0.018, 0.1, 1.1, to); rub(t + 0.01, force, 2300 * r, 3100 * r, 0.17, 1.6, to, 0.1, 60); }
      else if (name === "pen") { rub(t, 0.05 + 0.05 * Math.random(), 4200 * r, 3300 * r, 0.16 * force, 1.3, to, 0.25, 0); click(t, 2400 * r, 0.008, 0.1 * force, 1, to); }
      else if (name === "rustle") rub(t, 0.24, 2600 * r, 4200 * r, 0.12, 0.6, to, 0.3, 34);
    },
    lock() {
      if (!on) return;
      const t = ctx.currentTime + 0.02;
      click(t, 1100, 0.012, 0.07, 1.2); body(t, 92, 0.3, 0.13, 0.8); body(t, 187, 0.16, 0.05, 0.9);
    },
  };
}
