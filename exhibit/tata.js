// 投影機裡那張會動的 Tata：畫法照 Tata 12/27 上線的那一版（樓、地面、天空、人物），城市的排法和作品頁一樣。
// 沒對上之前是一張靜止的幻燈片；站到對的位置，今晚那棟琥珀色的樓長出來，光往外傳，城市才醒過來。
import * as THREE from "./vendor/three.module.min.js";
import { SPRITES, INK, AMBER_INK, STONE_INK } from "./tata-sprites.js?v=70";

/* ───────────── 常數（與 Tata 原作一致的部分照抄） ───────────── */

const PPU = 10.92, PPU_TALL = 9.57; // 世界一單位畫幾格（電腦、手機直式）；夠細，人和樹才能照原尺寸一格對一格
// 牆的格子配合這個密度：一扇窗佔四格寬，線條才乾淨
const COL = (4 / (PPU * Math.SQRT1_2)).toFixed(4), PXU = (1 / (PPU * Math.SQRT1_2)).toFixed(4), PXV = (1 / (PPU * Math.cos(0.62))).toFixed(4);

const PALETTE = ["#06070a", "#0d0f13", "#171a20", "#2a2e36", "#4a4f59", "#8b9099", "#c9ccd2", "#f2f3f5"];

const CELL = 3; // 一個日曆格（世界單位）
const FLOOR_H = 0.5; // 一層樓高
const BLOCK_COLS = 7;
const BLOCK_ROWS = 6;
const STREET = 3;
const BLOCK_W = BLOCK_COLS + STREET;
const BLOCK_H = BLOCK_ROWS + STREET;
const ELEVATION = 0.62;
const YAW_HOME = Math.PI / 4;
const DAY_MS = 86400000;

// 這一頁自己的設定
const MONTHS = 4; // 顯示幾個月（幾座島）
const BLOCKS_PER_ROW = 2;
const WRITE_CHANCE = 0.74; // 示範資料：每天有寫的機率

const TEXEL = 1 / 15; // 手繪像素：一顆有多大（世界單位）

/* ───────────── 小工具（hash32、rng 照 Tata 的 layout.ts） ───────────── */

function hash32(input) {
  const s = input.normalize("NFC");
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());

function hexVec(hex) {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** 字數 → 樓高（照 Tata：對數曲線，前幾句長得快，之後越來越慢） */
const heightOf = (words) => 18 + 30 * Math.log2(words / 40 + 1);
const floorsOf = (words) => Math.max(1, Math.round(heightOf(words) / 8));

/** 日期落在月曆的哪一格（週一開頭），照 Tata 的 cellOf */
function cellOf(date) {
  const [y, m, d] = date.split("-").map(Number);
  const firstWd = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const col = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  const row = Math.floor((firstWd + d - 1) / 7);
  return { col, row: Math.min(row, BLOCK_ROWS - 1) };
}

/* ───────────── 城市資料 ───────────── */

const ARCH_LIGHTHOUSE = 10; // 久別後的第一頁
const ARCH_BRIDGE = 11; // 補寫過去的一天
const ARCH_CHAPEL = 12; // 凌晨寫下的一頁

function makeCity(now) {
  const today = new Date(now);
  const todayStr = ymd(today);
  const todayMs = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());

  const blocks = [];
  for (let i = 0; i < MONTHS; i += 1) {
    const d = new Date(today.getFullYear(), today.getMonth() - (MONTHS - 1 - i), 1);
    const row = Math.floor(i / BLOCKS_PER_ROW);
    let col = i % BLOCKS_PER_ROW;
    if (row % 2 === 1) col = BLOCKS_PER_ROW - 1 - col; // 蛇行排列
    blocks.push({
      month: d.getFullYear() + "-" + pad(d.getMonth() + 1),
      year: d.getFullYear(),
      monthNo: d.getMonth() + 1,
      days: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
      x: col * BLOCK_W * CELL,
      z: row * BLOCK_H * CELL,
    });
  }

  const lots = [];
  let lastWrittenMs = null;
  blocks.forEach((block, bi) => {
    for (let day = 1; day <= block.days; day += 1) {
      const date = block.month + "-" + pad(day);
      if (date >= todayStr) break; // 今天那一格留給訪客
      const seed = hash32(date + " Today.md");
      const r = rng(seed ^ 0x51ed270b);
      if (r() > WRITE_CHANCE) continue; // 沒寫的日子是空地
      if (bi === 1 && day >= 9 && day <= 16) continue; // 示範資料裡安排一次停筆，回來那天才會長出燈塔
      const words = Math.floor(30 + Math.pow(r(), 2.2) * 900); // 短頁多、長頁少，天際線才有高低
      const dayMs = Date.UTC(block.year, block.monthNo - 1, day);
      const gap = lastWrittenMs === null ? 0 : Math.round((dayMs - lastWrittenMs) / DAY_MS);
      lastWrittenMs = dayMs;
      const dice = r();
      let arch;
      if (gap >= 7) arch = ARCH_LIGHTHOUSE; // 與原作相同：隔七天以上再回來的第一頁
      else if (dice < 0.035) arch = ARCH_BRIDGE;
      else if (dice < 0.085) arch = ARCH_CHAPEL;
      const { col, row } = cellOf(date);
      const rand = rng(seed);
      lots.push({
        date,
        monthNo: block.monthNo,
        day,
        block: bi,
        words,
        arch,
        x: block.x + col * CELL + CELL / 2,
        z: block.z + row * CELL + CELL / 2,
        half: (CELL / 2) * (0.62 + rand() * 0.16),
        floors: floorsOf(words),
        seed,
        lit: Math.max(0.08, 1 - (todayMs - dayMs) / (30 * DAY_MS)),
      });
    }
  });

  // 今晚：訪客自己的那一棟，琥珀色
  const tBlock = blocks[blocks.length - 1];
  const tCell = cellOf(todayStr);
  const tSeed = hash32(todayStr + " Today.md");
  const tonight = {
    date: todayStr,
    monthNo: tBlock.monthNo,
    day: today.getDate(),
    block: blocks.length - 1,
    words: 0,
    x: tBlock.x + tCell.col * CELL + CELL / 2,
    z: tBlock.z + tCell.row * CELL + CELL / 2,
    half: (CELL / 2) * (0.62 + rng(tSeed)() * 0.16),
    floors: 0,
    seed: tSeed,
    lit: 1,
  };

  return { blocks, lots, tonight };
}

/** 一棟樓的量體，照 Tata 的 voxel.ts：八種原型＋三種「有故事的」原型；落地的都有街面樓層 */
function massing(lot) {
  const rand = rng(lot.seed ^ 0x9e3779b9);
  const boxes = [];
  const full = lot.half * 2 * (0.88 + rand() * 0.12);
  const totalH = lot.floors * FLOOR_H;
  const arch = lot.arch ?? (lot.floors <= 3 ? (lot.seed % 2 === 0 ? 1 : 7) : lot.seed % 8);

  const jx = () => (rand() - 0.5) * 0.08;

  if (arch === ARCH_LIGHTHOUSE) {
    const h = Math.max(totalH, 3);
    boxes.push({ x: lot.x, y: 0, z: lot.z, w: full * 0.36, h: h * 0.82, d: full * 0.36 });
    boxes.push({ x: lot.x, y: h * 0.82, z: lot.z, w: full * 0.6, h: h * 0.13, d: full * 0.6, part: "lantern" });
    boxes.push({ x: lot.x, y: h * 0.95, z: lot.z, w: full * 0.3, h: h * 0.08, d: full * 0.3 });
    return boxes;
  }
  if (arch === ARCH_BRIDGE) {
    const h = Math.max(totalH * 0.8, 1.5);
    const legW = full * 0.26;
    boxes.push({ x: lot.x - full * 0.36, y: 0, z: lot.z, w: legW, h, d: full * 0.5 });
    boxes.push({ x: lot.x + full * 0.36, y: 0, z: lot.z, w: legW, h, d: full * 0.5 });
    boxes.push({ x: lot.x, y: h, z: lot.z, w: full * 1.05, h: FLOOR_H * 0.8, d: full * 0.55 });
    return boxes;
  }
  if (arch === ARCH_CHAPEL) {
    const h = Math.max(totalH * 0.5, 1);
    boxes.push({ x: lot.x + full * 0.12, y: 0, z: lot.z, w: full * 0.72, h, d: full * 0.6 });
    boxes.push({ x: lot.x - full * 0.3, y: 0, z: lot.z, w: full * 0.26, h: totalH * 1.05, d: full * 0.26 });
    boxes.push({ x: lot.x - full * 0.3, y: totalH * 1.05, z: lot.z, w: full * 0.12, h: 0.35, d: full * 0.12 });
    return boxes;
  }

  if (arch === 1) {
    boxes.push({ x: lot.x + jx(), y: 0, z: lot.z + jx(), w: full, h: totalH, d: full * (0.72 + rand() * 0.2) });
  } else if (arch === 2 && lot.floors >= 5) {
    const gap = full * 0.16;
    const w = full * 0.4;
    const hA = totalH;
    const hB = totalH * (0.6 + rand() * 0.3);
    boxes.push({ x: lot.x - gap - w / 2, y: 0, z: lot.z + jx(), w, h: hA, d: full * 0.55 });
    boxes.push({ x: lot.x + gap + w / 2, y: 0, z: lot.z + jx(), w, h: hB, d: full * 0.55 });
  } else if (arch === 3 && lot.floors >= 5) {
    const steps = 3;
    for (let s = 0; s < steps; s += 1) {
      const w = full * (1 - s * 0.16);
      boxes.push({
        x: lot.x + (s - 1) * full * 0.18,
        y: 0,
        z: lot.z + jx(),
        w: w * 0.5,
        h: totalH * ((s + 1) / steps),
        d: full * (0.8 - s * 0.1),
      });
    }
  } else if (arch === 4 && lot.floors >= 6) {
    boxes.push({ x: lot.x + jx(), y: 0, z: lot.z + jx(), w: full * 0.62, h: totalH * 0.86, d: full * 0.62 });
    boxes.push({ x: lot.x, y: totalH * 0.86, z: lot.z, w: full * 0.4, h: totalH * 0.14, d: full * 0.4 });
    boxes.push({ x: lot.x, y: totalH, z: lot.z, w: 0.06, h: 0.5 + rand() * 0.4, d: 0.06 });
  } else if (arch === 5 && lot.floors >= 4) {
    const hA = totalH;
    const hB = totalH * (0.55 + rand() * 0.25);
    boxes.push({ x: lot.x - full * 0.2, y: 0, z: lot.z - full * 0.08, w: full * 0.55, h: hA, d: full * 0.55 });
    boxes.push({ x: lot.x + full * 0.24, y: 0, z: lot.z + full * 0.22, w: full * 0.5, h: hB, d: full * 0.42 });
  } else if (arch === 6 && lot.floors >= 4) {
    const podH = FLOOR_H * 1.4;
    const colW = full * 0.12;
    for (const cx of [-0.36, 0, 0.36]) {
      boxes.push({ x: lot.x + full * cx, y: 0, z: lot.z, w: colW, h: podH, d: full * 0.5 });
    }
    boxes.push({ x: lot.x, y: podH, z: lot.z, w: full, h: FLOOR_H * 0.5, d: full * 0.72 });
    boxes.push({ x: lot.x + jx(), y: podH + FLOOR_H * 0.5, z: lot.z, w: full * 0.82, h: Math.max(FLOOR_H, totalH - podH - FLOOR_H * 0.5), d: full * 0.62 });
  } else if (arch === 7) {
    const hA = Math.max(totalH * 0.9, FLOOR_H * 1.6);
    boxes.push({ x: lot.x - full * 0.18, y: 0, z: lot.z - full * 0.05, w: full * 0.58, h: hA, d: full * 0.6 });
    boxes.push({ x: lot.x + full * 0.3, y: 0, z: lot.z + full * 0.08, w: full * 0.38, h: hA * 0.55, d: full * 0.5 });
    boxes.push({ x: lot.x + full * 0.1, y: 0, z: lot.z + full * 0.42, w: full * 0.8, h: 0.22, d: 0.08 });
  } else {
    const tiers = lot.floors <= 6 ? 1 : lot.floors <= 14 ? 2 : 3;
    let y = 0;
    let size = full;
    let remaining = totalH;
    for (let t = 0; t < tiers; t += 1) {
      const isLast = t === tiers - 1;
      const h = isLast ? remaining : remaining * (0.45 + rand() * 0.2);
      boxes.push({
        x: lot.x + jx(),
        y,
        z: lot.z + jx(),
        w: size,
        h,
        d: size * (0.9 + rand() * 0.2),
      });
      y += h;
      remaining -= h;
      size *= 0.66 + rand() * 0.12;
    }
  }
  if (arch !== 6 && lot.floors >= 2) {
    const feet = boxes.filter((b) => b.y === 0 && b.w >= 0.5 && b.d >= 0.5 && b.h > 0.8);
    feet.forEach((base, i) => {
      boxes.push({ x: base.x, y: 0, z: base.z, w: base.w * 1.07, h: 0.62 - i * 0.02, d: base.d * 1.07, part: "street" });
    });
  } else if (lot.floors < 2) {
    for (const b of boxes) if (b.y === 0 && b.w >= 0.5 && b.d >= 0.5) b.part = "street";
  }
  if (lot.floors >= 4 && boxes.length > 0) {
    const main = boxes.reduce((a, b) => (a.h > b.h ? a : b));
    boxes.push({
      x: main.x,
      y: main.y + main.h - 0.1,
      z: main.z,
      w: main.w * 1.07,
      h: 0.12,
      d: main.d * 1.07,
      part: "cornice",
    });
  }
  if (lot.floors >= 5 && arch !== 4) {
    const r = rand();
    const topY = totalH;
    if (r < 0.28) {
      boxes.push({ x: lot.x + full * 0.2, y: topY + 0.12, z: lot.z - full * 0.15, w: 0.38, h: 0.36, d: 0.38, part: "tank" });
      boxes.push({ x: lot.x + full * 0.2, y: topY, z: lot.z - full * 0.15, w: 0.14, h: 0.12, d: 0.14 });
    } else if (r < 0.5) {
      boxes.push({ x: lot.x - full * 0.18, y: topY, z: lot.z + full * 0.12, w: 0.34, h: 0.34, d: 0.28 });
    } else if (r < 0.68) {
      boxes.push({ x: lot.x - full * 0.22, y: topY, z: lot.z + full * 0.1, w: 0.05, h: 0.55, d: 0.05 });
      boxes.push({ x: lot.x - full * 0.22, y: topY + 0.38, z: lot.z + full * 0.1, w: 0.22, h: 0.04, d: 0.04 });
    } else if (r < 0.82) {
      for (let v = 0; v < 3; v += 1) {
        boxes.push({ x: lot.x - full * 0.2 + v * full * 0.2, y: topY, z: lot.z - full * 0.2, w: 0.1, h: 0.12 + (v % 2) * 0.05, d: 0.1 });
      }
    }
  }
  return boxes;
}

/** 小東西是配件：煙囪上畫辦公室的窗子不像話 */
const PART = { wall: 0, street: 1, trim: 2, tank: 3, lantern: 4, cornice: 6, pool: 7 };
const partOf = (b) => PART[b.part || (Math.min(b.w, b.d) < 0.5 || b.h < 0.45 ? "trim" : "wall")];

/* ───────────── 地形（照 Tata 的 terrain.ts）───────────── */

const TERRAIN_RES = 2;
const T_GRASS = 1;
const T_PATH = 2;
const T_PLAZA = 3;
const T_WATER = 4;

function ihash(x, z) {
  let n = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x, z, cell) {
  const gx = x / cell;
  const gz = z / cell;
  const xi = Math.floor(gx);
  const zi = Math.floor(gz);
  const fx = gx - xi;
  const fz = gz - zi;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = ihash(xi, zi);
  const b = ihash(xi + 1, zi);
  const c = ihash(xi, zi + 1);
  const d = ihash(xi + 1, zi + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** 每一格離最近的標記格幾步（斜的也算一步） */
function stepsFrom(marked, w, h) {
  const d = new Uint16Array(w * h).fill(65000);
  const near = (i, j) => {
    if (d[j] + 1 < d[i]) d[i] = d[j] + 1;
  };
  for (let i = 0; i < d.length; i += 1) {
    if (marked(i)) d[i] = 0;
    const x = i % w;
    if (x > 0) near(i, i - 1);
    if (i < w) continue;
    near(i, i - w);
    if (x > 0) near(i, i - w - 1);
    if (x < w - 1) near(i, i - w + 1);
  }
  for (let i = d.length - 1; i >= 0; i -= 1) {
    const x = i % w;
    if (x < w - 1) near(i, i + 1);
    if (i >= w * (h - 1)) continue;
    near(i, i + w);
    if (x > 0) near(i, i + w - 1);
    if (x < w - 1) near(i, i + w + 1);
  }
  return d;
}

/** 沒有出海口的水、太窄的水縫，都變回草地 */
function fillPuddles(data, w, h, reach) {
  const wet = (i) => data[i] === T_WATER || data[i] === 0;
  const shore = stepsFrom((i) => !wet(i), w, h);
  const open = new Uint8Array(w * h);
  const queue = [];
  const flood = (i) => {
    if (open[i] || shore[i] <= reach) return;
    open[i] = 1;
    queue.push(i);
  };
  for (let x = 0; x < w; x += 1) {
    flood(x);
    flood((h - 1) * w + x);
  }
  for (let z = 0; z < h; z += 1) {
    flood(z * w);
    flood(z * w + w - 1);
  }
  while (queue.length > 0) {
    const i = queue.pop();
    const x = i % w;
    if (x > 0) flood(i - 1);
    if (x < w - 1) flood(i + 1);
    if (i >= w) flood(i - w);
    if (i < w * (h - 1)) flood(i + w);
  }
  const sea = stepsFrom((i) => open[i] === 1, w, h);
  for (let i = 0; i < data.length; i += 1) {
    if (wet(i) && sea[i] > reach) data[i] = T_GRASS;
  }
}

function terrainFor(blocks, built) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const block of blocks) {
    minX = Math.min(minX, block.x - CELL);
    maxX = Math.max(maxX, block.x + 8.5 * CELL);
    minZ = Math.min(minZ, block.z - CELL);
    maxZ = Math.max(maxZ, block.z + 7.5 * CELL);
  }
  const span = Math.max(maxX - minX, maxZ - minZ);
  const margin = Math.min(20, Math.max(6, span * 0.16));
  const padW = margin * 1.4 + 9; // 比原作留得寬，夜海的邊緣才不會被地圖邊界切成直線
  const w = Math.ceil((maxX - minX + padW * 2) * TERRAIN_RES);
  const h = Math.ceil((maxZ - minZ + padW * 2) * TERRAIN_RES);
  const originX = minX - padW;
  const originZ = minZ - padW;
  const data = new Uint8Array(w * h);

  const rects = blocks.map((bl) => ({
    x0: bl.x - 0.85 * CELL,
    x1: bl.x + 7.85 * CELL,
    z0: bl.z - 0.85 * CELL,
    z1: bl.z + 6.85 * CELL,
  }));
  const distTo = (x, z) => {
    let best = Infinity;
    for (const r of rects) {
      const dx = Math.max(r.x0 - x, 0, x - r.x1);
      const dz = Math.max(r.z0 - z, 0, z - r.z1);
      const d = Math.max(dx, dz) + Math.hypot(dx, dz) * 0.3;
      if (d < best) best = d;
    }
    return best;
  };
  const SHORE = 0.62 * CELL;
  for (let tz = 0; tz < h; tz += 1) {
    for (let tx = 0; tx < w; tx += 1) {
      const x = originX + (tx + 0.5) / TERRAIN_RES;
      const z = originZ + (tz + 0.5) / TERRAIN_RES;
      const d = distTo(x, z);
      const coast = SHORE * (0.55 + 1.15 * vnoise(x, z, 9));
      if (d < coast) {
        data[tz * w + tx] = T_GRASS;
        continue;
      }
      const sea = Math.min(margin, 3.4 * CELL) * (0.55 + 0.75 * vnoise(x + 57, z - 31, 13));
      if (d < coast + sea) data[tz * w + tx] = T_WATER;
    }
  }

  const stamp = (x0, z0, x1, z1, id) => {
    const ax = Math.max(0, Math.floor((x0 - originX) * TERRAIN_RES));
    const az = Math.max(0, Math.floor((z0 - originZ) * TERRAIN_RES));
    const bx = Math.min(w, Math.ceil((x1 - originX) * TERRAIN_RES));
    const bz = Math.min(h, Math.ceil((z1 - originZ) * TERRAIN_RES));
    for (let tz = az; tz < bz; tz += 1) {
      for (let tx = ax; tx < bx; tx += 1) data[tz * w + tx] = id;
    }
  };

  // 棧道：每個月伸向下一個月
  for (let i = 0; i + 1 < blocks.length; i += 1) {
    const a = blocks[i];
    const b = blocks[i + 1];
    const HALF = 0.32 * CELL;
    if (Math.abs(a.z - b.z) < 0.1) {
      const [w0, w1] = a.x < b.x ? [a, b] : [b, a];
      const zc = a.z + 3 * CELL;
      stamp(w0.x + 7.85 * CELL, zc - HALF, w1.x - 0.85 * CELL, zc + HALF, T_PATH);
    } else {
      const [n0, n1] = a.z < b.z ? [a, b] : [b, a];
      const xc = a.x + 3.5 * CELL;
      stamp(xc - HALF, n0.z + 6.85 * CELL, xc + HALF, n1.z - 0.85 * CELL, T_PATH);
    }
  }

  fillPuddles(data, w, h, Math.round(0.8 * TERRAIN_RES));

  for (const block of blocks) {
    stamp(block.x - CELL * 0.25, block.z - CELL * 0.25, block.x + 7.25 * CELL, block.z + 6.25 * CELL, T_PLAZA);
    // 沒寫的日子留著草地：每寫一頁，才鋪一格石板
    for (let row = 0; row < BLOCK_ROWS; row += 1) {
      for (let col = 0; col < BLOCK_COLS; col += 1) {
        const gx = block.x + col * CELL, gz = block.z + row * CELL;
        if (!built.has(gx + "," + gz)) stamp(gx + 0.5, gz + 0.5, gx + CELL - 0.5, gz + CELL - 0.5, T_GRASS);
      }
    }
    const rx0 = block.x - CELL * 0.85;
    const rx1 = block.x + 7.85 * CELL;
    const rz0 = block.z - CELL * 0.85;
    const rz1 = block.z + 6.85 * CELL;
    stamp(rx0, rz0, rx1, block.z - CELL * 0.15, T_PATH);
    stamp(rx0, block.z + 6.15 * CELL, rx1, rz1, T_PATH);
    stamp(rx0, rz0, block.x - CELL * 0.15, rz1, T_PATH);
    stamp(block.x + 7.15 * CELL, rz0, rx1, rz1, T_PATH);
  }

  return { minX: originX, minZ: originZ, w, h, worldW: w / TERRAIN_RES, worldH: h / TERRAIN_RES, data };
}

/* ───────────── 著色器 ───────────── */

const QUANT_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// 後製：城市的每一點已經挑好墨色（寫在 alpha 裡），原樣落地；沒有東西的地方在這裡畫夜空
const QUANT_FRAG = `
uniform sampler2D uScene;
uniform vec2 uRes;
varying vec2 vUv;

const int STEPS = 8;
uniform vec3 uPal[STEPS];
uniform vec3 uInk[20];
uniform vec3 uStone[10];
uniform float uSkyH;
uniform float uTime;
uniform float uMoon;
uniform float uLevel;

const float BAYER[16] = float[16](
  0.0, 8.0, 2.0, 10.0,
  12.0, 4.0, 14.0, 6.0,
  3.0, 11.0, 1.0, 9.0,
  15.0, 7.0, 13.0, 5.0
);
float bayer(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  return (BAYER[y * 4 + x] + 0.5) / 16.0 - 0.5;
}

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

vec2 skySlot(int i) {
  if (i == 0) return vec2(1.0, 4.0);
  if (i == 1) return vec2(2.0, 2.0);
  if (i == 2) return vec2(1.0, 3.0);
  if (i == 3) return vec2(0.0, 2.0);
  if (i == 4) return vec2(2.0, 3.0);
  if (i == 5) return vec2(1.0, 2.0);
  if (i == 6) return vec2(2.0, 1.0);
  if (i == 7) return vec2(0.0, 1.0);
  if (i == 8) return vec2(1.0, 1.0);
  if (i == 9) return vec2(2.0, 0.0);
  if (i == 10) return vec2(0.0, 0.0);
  return vec2(1.0, 0.0);
}

void main() {
  vec2 suv = vUv;
  vec4 src = texture2D(uScene, vUv);
  vec3 c = src.rgb;
  if (src.a < 0.94) {
    int ti = int(src.a * 32.0);
    gl_FragColor = vec4(ti >= 20 ? uStone[ti - 20] : uInk[ti], 1.0);
    return;
  }
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float ink = -1.0;
  if (lum < 0.035) {
    vec2 vp = floor(vUv * uRes);
    vec2 skyRes = uRes * (uSkyH / uRes.y);
    lum = 0.008;

    // 整片星空很慢地漂，一次一格
    vec2 sp = vp + floor(vec2(uTime * 1.1, uTime * 0.28));

    // 銀河：一條斜斜的塵帶
    vec2 gdir = normalize(vec2(0.42, 1.0));
    float gd = abs(dot(suv - vec2(0.5, 0.62), gdir));
    float gband = smoothstep(0.34, 0.0, gd);
    vec2 cell = floor((vp + gdir * uTime * 2.2) / 3.0);
    float gn = hash21(cell) * 0.6 + hash21(cell + 31.0) * 0.4;
    float shimmer = 0.88 + 0.12 * sin(uTime * 0.5 + hash21(cell + 17.0) * 6.283);
    lum += gband * gband * (0.13 + gn * 0.22) * shimmer;

    float s = hash21(sp);
    if (s > 0.994) lum = max(lum, 0.08 + 0.1 * hash21(sp + 3.0));
    if (s > 0.9982) {
      float tw = 0.7 + 0.3 * sin(uTime * (0.8 + hash21(sp + 5.0) * 1.6) + hash21(sp + 9.0) * 6.283);
      lum = max(lum, (0.22 + 0.5 * hash21(sp + 7.0)) * tw);
    }
    if (gband > 0.2 && s > 0.972) lum = max(lum, 0.16 + 0.34 * hash21(sp + 13.0));
    if (s > 0.9993 && gband > 0.15) {
      lum = 0.85 * (0.8 + 0.2 * sin(uTime * (1.2 + hash21(sp + 4.0)) + hash21(sp + 11.0) * 6.283));
    }

    // 左上：一顆有環的氣體行星，會自轉
    vec2 pd = (suv - vec2(0.16, 0.78)) * skyRes;
    float pdist = length(pd);
    float ring = abs(length(pd / vec2(1.0, 0.42)) - 9.5);
    if (ring < 1.3 && pdist > 4.6) lum = 0.5 - ring * 0.18;
    if (pdist < 5.0) {
      float lat = pd.y / 5.0;
      float halfw = sqrt(max(0.04, 25.0 - pd.y * pd.y));
      float lon = asin(clamp(pd.x / halfw, -1.0, 1.0)) + uTime * 0.22;
      float bands2 = sin(lat * 8.0 + sin(lon * 2.0) * 1.2) * 0.5 + 0.5;
      lum = 0.42 + bands2 * 0.2 - lat * 0.05;
      float spot = cos(lon + 1.4) * cos(lat * 2.6);
      if (spot > 0.82) lum -= 0.2;
      lum -= (pd.x + pd.y) * 0.013;
    }

    // 流星：約每 19 秒一顆（和聲音同一個時間點）
    float cyc = floor(uTime / 19.0);
    float ct = fract(uTime / 19.0) * 19.0;
    if (ct < 0.9) {
      vec2 a = vec2(0.15 + hash21(vec2(cyc, 1.0)) * 0.7, 0.95);
      vec2 dir2 = normalize(vec2(0.55, -1.0));
      vec2 head = a + dir2 * (ct / 0.9) * 0.5;
      vec2 rel = (suv - head) * skyRes;
      float along = dot(rel, -dir2);
      float off = abs(dot(rel, vec2(-dir2.y, dir2.x)));
      if (off < 0.8 && along > 0.0 && along < 7.0) {
        lum = max(lum, 0.8 - along * 0.11);
      }
    }

    // 星座：五顆星用點線連起來，每個星座有自己的位置
    for (int ci = 0; ci < 12; ci++) {
      if (float(ci) >= min(uLevel, 12.0)) break;
      float fi = float(ci);
      vec2 cc = (skySlot(ci) + vec2(0.32, 0.4) + vec2(hash21(vec2(fi, 41.0)), hash21(vec2(fi, 87.0))) * vec2(0.36, 0.2))
        * vec2(1.0 / 3.0, 0.1175) + vec2(0.0, 0.36);
      float unit = uRes.y / uSkyH;
      float turn = hash21(vec2(fi, 23.0)) * 6.283;
      mat2 rot = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
      vec2 home = floor(cc * uRes);
      vec2 prev = vec2(0.0);
      if (distance(vp, home) > 24.0 * unit) continue;
      for (int si = 0; si < 5; si++) {
        float fs = float(si);
        vec2 leg = vec2((fs - 2.0) * 6.5 + (hash21(vec2(fi * 7.0 + fs, 3.0)) - 0.5) * 3.0,
                        (mod(fs, 2.0) - 0.5) * 7.0 + (hash21(vec2(fs, fi * 11.0 + 5.0)) - 0.5) * 7.0);
        vec2 star = home + floor(rot * leg * unit + 0.5);
        if (si > 0) {
          vec2 ab = star - prev;
          float len = max(length(ab), 1.0);
          float run = clamp(dot(vp - prev, ab) / len, 0.0, len);
          float off5s = distance(vp - prev, ab * (run / len));
          if (off5s < 0.6 && run > 2.0 && run < len - 2.0 && mod(floor(run), 3.0) < 1.0) ink = max(ink, 5.0);
        }
        vec2 dpx = abs(vp - star);
        if (dpx.x + dpx.y < 0.5) ink = 9.0;
        else if (si == 0 && dpx.x + dpx.y < 1.5) ink = max(ink, 7.0);
        prev = star;
      }
    }

    {
      // 月亮：今晚真實的月相，有月海、一個亮的坑洞、暗下去的邊
      float R = floor(6.6 * uRes.y / uSkyH) + 0.5;
      vec2 m = (vp - floor(vec2(0.84, 0.84) * uRes)) / R;
      float md = length(m);
      if (md < 1.0) {
        float sq = sqrt(max(0.0, 1.0 - m.y * m.y));
        float term = cos(6.28318 * uMoon) * sq;
        bool litp = uMoon < 0.5 ? m.x >= term : m.x <= -term;
        bool sea = length((m - vec2(-0.3, 0.34)) / vec2(0.36, 0.3)) < 1.0
          || length((m - vec2(0.3, 0.26)) / vec2(0.24, 0.26)) < 1.0
          || length((m - vec2(0.42, -0.08)) / vec2(0.2, 0.24)) < 1.0
          || length((m - vec2(-0.5, -0.14)) / vec2(0.2, 0.34)) < 1.0;
        bool crater = length(m - vec2(-0.05, -0.62)) < 0.13;
        if (litp) ink = crater ? 9.0 : (sea || (md > 0.86 && m.x - m.y > 0.5) ? 7.0 : 8.0);
        else ink = md > 0.86 ? 4.0 : (sea ? 2.0 : 3.0);
      }
    }
  }
  if (ink > -0.5) { gl_FragColor = vec4(uStone[int(ink + 0.5)], 1.0); return; }
  float t = clamp(pow(lum, 0.6) + bayer(floor(vUv * uRes)) / float(STEPS), 0.0, 0.999);
  gl_FragColor = vec4(uPal[int(t * float(STEPS))], 1.0);
}
`;

const BUILDING_VERT = `
attribute vec3 aPos;   // 方塊底面中心
attribute vec3 aDim;   // 寬、高、深
attribute float aTint; // 每棟樓自己的灰度
attribute vec3 aInfo;  // x 亮窗比例、y 亂數、z 是樓的哪個部位
attribute float aBirth; // 光何時傳到
uniform float uCut;     // 蓋到多高：還沒蓋到的部分先壓平
uniform float uWake;
varying float vOn;
varying float vWave;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vSize;
varying float vTint;
varying vec3 vInfo;
float built(float y) { return y < uCut ? y : uCut + (y - uCut) * 0.002; }
void main() {
  float t = max(uWake - aBirth, 0.0);
  float grow = 1.0 + 0.2 * exp(-t * 3.4) * sin(t * 10.0); // 光傳到的時候輕輕彈一下
  vOn = smoothstep(0.0, 0.7, t);
  vWave = exp(-t * 2.4) * smoothstep(0.0, 0.12, t);
  float foot = built(aPos.y), y = built(aPos.y + position.y * aDim.y);
  vWorld = vec3(aPos.x + position.x * aDim.x, y, aPos.z + position.z * aDim.z);
  vSize = vec3(aDim.x, built(aPos.y + aDim.y) - foot, aDim.z);
  vLocal = vec3(position.x * aDim.x, y - foot, position.z * aDim.z);
  vNormal = normal;
  vTint = aTint;
  vInfo = aInfo;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld.x, y * grow, vWorld.z, 1.0);
}
`;

// 樓是畫的，不是打光：每一點直接從十階石頭灰裡挑一階。今晚那棟同一套畫法，換成琥珀色階
const BUILDING_FRAG = `
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vSize;
varying float vTint;
varying float vOn;
varying float vWave;
varying vec3 vInfo;
uniform float uFloorH;
uniform float uAmberOn;
uniform float uTime;

const float COL = ${COL};
const float PXU = ${PXU};  // 牆上橫的一格
const float PXV = ${PXV};  // 牆上直的一格

float hash(vec2 p) {
  p = mod(p, 512.0);
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float lamp(vec2 cell, float chance) {
  float own = hash(cell + 7.0);
  float epoch = floor(uTime / 20.0 + own * 13.0);
  return step(1.0 - chance, hash(cell + epoch * 3.0));
}

void main() {
  vec3 n = abs(vNormal);
  bool top = n.y > 0.5;
  bool side = !top && n.x > n.z;
  float part = floor(vInfo.z + 0.5);
  float rnd = vInfo.y;
  bool amber = uAmberOn > 0.5;

  float adj = amber ? 1.0 : log2(vTint / 0.845) * 4.0;
  float L = top ? 6.0 : (side ? 3.0 : 5.0);
  float glow = -1.0;

  if (part > 6.5) {
    // 路燈照在地上的一圈光
    if (!top) discard;
    float r = length(vLocal.xz) / (vSize.x * 0.5);
    float weave = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0);
    if (r > 1.0 || (r > 0.62 && weave < 0.5)) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, (20.0 + (r < 0.34 ? 6.0 : 5.0) + 0.5) / 32.0);
    return;
  }

  if (top) {
    float ex = vSize.x * 0.5 - abs(vLocal.x);
    float ez = vSize.z * 0.5 - abs(vLocal.z);
    float e = min(ex, ez);
    if ((part < 0.5 || (part > 5.5 && part < 6.5)) && min(vSize.x, vSize.z) > 0.6) {
      if (e < 0.085) L = 7.0;
      else if (e < 0.19) L = 4.0;
      else {
        float kind = floor(fract(rnd * 5.17) * 3.0);
        vec2 g = vLocal.xz + vSize.xz * 0.5;
        if (kind < 0.5) { if (fract(g.x / COL) < 0.2) L = 5.0; }
        else if (kind < 1.5) { if (hash(floor(g / 0.13) + rnd * 60.0) > 0.9) L = 5.0; }
        else {
          float leaf = hash(floor(g / 0.12) + rnd * 90.0);
          L = leaf > 0.7 ? 5.0 : (leaf > 0.3 ? 4.0 : 3.0);
        }
      }
    } else if ((part > 0.5 && part < 1.5)) L = 6.0;
    else {
      L = 6.4;
      if (min(vSize.x, vSize.z) > 1.2) {
        vec2 g = vLocal.xz + vSize.xz * 0.5;
        float along = vSize.x > vSize.z ? g.x : g.y;
        L = e < 0.085 ? 7.4 : (fract(along / 0.47) < 0.2 ? 5.0 : 6.0);
      }
    }
  } else {
    float w = side ? vSize.z : vSize.x;
    float u = (side ? vLocal.z : vLocal.x) + w * 0.5;
    float up = vLocal.y;
    float down = vSize.y - vLocal.y;
    float sideK = side ? 31.0 : 0.0;

    if (part < 0.5) {
      float style = floor(fract(rnd * 7.31) * 5.0);
      float cols = max(1.0, floor((w - 0.12) / COL));
      float c = (u - (w - cols * COL) * 0.5) / COL;
      float ci = floor(c);
      float cf = fract(c);
      bool inside = c >= 0.0 && c < cols && down > 0.2;
      float fi = floor(vWorld.y / uFloorH);
      float f = fract(vWorld.y / uFloorH);
      vec2 cell = vec2(ci + sideK + floor(rnd * 97.0), fi);
      float chance = (0.09 + vInfo.x * 0.3) * (0.7 + 0.45 * vOn);  // 光傳到以後，多亮幾扇窗
      float glass = side ? 1.0 : 2.0;
      float lit = 8.0 + step(0.45, hash(cell + 3.0));

      if (style < 0.5) {
        if (inside && cf > 0.25 && cf < 0.75) {
          if (f > 0.3 && f < 0.8) {
            L = f > 0.64 ? glass : glass + 0.6;
            if (lamp(cell, chance) > 0.5) glow = lit;
          } else if (f > 0.14 && f <= 0.3) L += 1.0;
        }
      } else if (style < 1.5) {
        float row = floor(vWorld.y / PXV / 2.0);
        float b = hash(vec2(floor(u / (PXU * 3.0) + mod(row, 2.0) * 0.5), row + rnd * 40.0));
        L -= 0.4;
        if (b > 0.8) L -= 0.8;
        if (f < 0.16) L += 1.6;
        if (inside && cf > 0.25 && cf < 0.75 && f > 0.36 && f < 0.86) {
          L = glass;
          if (lamp(cell, chance) > 0.5) glow = lit;
        }
      } else if (style < 2.5) {
        L = side ? 2.0 : 3.0;
        float slant = fract((u * 0.8 + vWorld.y * 0.42 + rnd * 9.0) * 0.36);
        if (slant < 0.2) L += 1.0;
        else if (slant > 0.27 && slant < 0.33) L += 1.0;
        if (cf < 0.25) L += 1.0;
        if (f < 0.17) L = side ? 3.0 : 5.0;
        else if (inside && cf >= 0.25 && lamp(vec2(floor(ci * 0.5) + sideK + floor(rnd * 97.0), fi), chance * 0.8) > 0.5) glow = 8.0;
      } else if (style < 3.5) {
        if (u > 0.16 && w - u > 0.16 && down > 0.2 && f > 0.3 && f < 0.8) {
          L = cf < 0.25 ? glass + 1.0 : glass;
          if (cf >= 0.25 && lamp(cell, chance) > 0.5) glow = lit;
        } else if (f > 0.8) L -= 1.0;
        else if (f < 0.16) L += 1.0;
      } else {
        float f2 = fract(vWorld.y / (uFloorH * 2.0));
        float fi2 = floor(vWorld.y / (uFloorH * 2.0));
        if (cf < 0.25) L += 1.0;
        else if (inside && f2 > 0.16 && f2 < 0.86) {
          bool arch = f2 > 0.78 && (cf < 0.5 || cf >= 0.98);
          bool bar = f2 > 0.46 && f2 < 0.54;
          L = bar || arch ? L - 1.0 : glass;
          if (!bar && !arch && lamp(vec2(cell.x, fi2), chance) > 0.5) glow = lit;
        }
        if (f2 < 0.085) L += 1.0;
      }
      if (min(u, w - u) < PXU && glow < 0.0) L = side ? 4.0 : 6.0;
      if (down > 0.12 && down < 0.2) L -= 1.5;
      if (vWorld.y < 0.1) L -= 1.5;
    } else if (part < 1.5) {
      float mid = abs(u - w * 0.5);
      bool door = !side && mid < 0.235;
      float shop = floor(fract(rnd * 3.77) * 3.0);
      bool open = fract(rnd * 11.3) > 0.35;
      L = side ? 3.0 : 5.0;
      if (up > 0.46) {
        float k = floor(u / PXU);
        if (shop < 0.5) L = mod(floor(k / 2.0), 2.0) < 0.5 ? (side ? 5.0 : 7.0) : (side ? 2.0 : 3.0);
        else if (shop < 1.5) {
          L = side ? 1.0 : 2.0;
          if (!side && up < 0.56 && mid < w * 0.32 && hash(vec2(k, rnd * 200.0)) > 0.42) glow = 8.0;
        } else if (up > 0.54) L += 1.0;
      } else if (door) {
        if (mid > 0.14) L = 6.0;
        else {
          L = 1.0;
          if (up > 0.36) glow = open ? 9.0 : -1.0;
          else if (u - w * 0.5 > 0.04 && up > 0.16 && up < 0.24) L = 6.0;
        }
        if (up < 0.07) L = 6.0;
      } else if (up > 0.13 && up < 0.42 && min(u, w - u) > 0.12) {
        float pane = fract(u / 0.47);
        if (pane > 0.2) {
          L = side ? 1.0 : 2.0;
          float bay = floor(u / 0.47) + sideK;
          if (open && hash(vec2(bay, rnd * 77.0)) > 0.35) {
            glow = up < 0.22 && hash(vec2(floor(u / PXU), rnd * 31.0)) > 0.5 ? 6.0 : 8.0;
          } else if (up > 0.34) L += 1.0;
        }
      }
      if (glow < 0.0 && !(door && up < 0.07)) {
        if (up < 0.09) L = 1.0;
        else if (min(u, w - u) < PXU) L = side ? 4.0 : 6.0;
      }
    } else if (part < 2.5 || part > 5.5) {
      if (down < 0.07) L += 1.0;
      if (vWorld.y < 0.08) L -= 1.0;
    } else if (part < 3.5) {
      if (fract(u / (PXU * 2.0)) < 0.5) L -= 1.0;
      if (fract(up / 0.2) < 0.36) L = side ? 2.0 : 3.0;
    } else if (part < 4.5) {
      glow = fract(u / COL) < 0.25 || down < 0.08 || up < 0.08 ? -1.0 : 9.0;
    } else glow = 8.0;
  }

  L = (glow > 0.0 ? glow + min(0.0, adj + 1.2) : (top ? min(L + adj, 8.0) : L + adj));
  if (!amber) L += 1.7 * vWave;  // 光經過的那一下，整棟亮一階多
  float i = clamp(floor(L + 0.5), 0.0, 9.0);
  if (amber) {
    float a = 0.0;
    if (i > 0.5) a = 1.0;
    if (i > 2.5) a = 2.0;
    if (i > 4.5) a = 3.0;
    if (i > 5.5) a = 4.0;
    if (i > 6.5) a = 8.0;
    if (i > 7.5) a = 5.0;
    if (i > 8.5) a = 6.0;
    gl_FragColor = vec4(0.0, 0.0, 0.0, (10.0 + a + 0.5) / 32.0);
    return;
  }
  gl_FragColor = vec4(0.0, 0.0, 0.0, (20.0 + i + 0.5) / 32.0);
}
`;

const GROUND_VERT = `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GROUND_FRAG = `
varying vec3 vWorld;
uniform sampler2D uMap;
uniform vec2 uMin;
uniform vec2 uInv;
uniform float uPx;     // 世界一單位有幾格
uniform float uYaw;
uniform float uTime;

float hash21(vec2 p) {
  p = mod(p, 512.0);
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float vn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float idAt(vec2 xz) { return floor(texture2D(uMap, (xz - uMin) * uInv).r * 255.0 + 0.5); }

vec2 seen(vec2 d) {
  float s = sin(uYaw);
  float c = cos(uYaw);
  return floor(vec2(d.x * c - d.y * s, -(d.x * s + d.y * c) * 0.581) * uPx + 0.5);
}
bool at(vec2 q, float x, float y) { return q.x == x && q.y == y; }

void main() {
  vec2 p = vWorld.xz;
  float id = idAt(p);
  if (id < 0.5) discard;
  float L;

  float e1 = idAt(p + vec2(0.1, 0.0));
  float e2 = idAt(p - vec2(0.1, 0.0));
  float e3 = idAt(p + vec2(0.0, 0.1));
  float e4 = idAt(p - vec2(0.0, 0.1));
  float lo = min(min(e1, e2), min(e3, e4));
  float hi = max(max(e1, e2), max(e3, e4));

  if (id < 1.5) {
    // 草地：兩階安靜的灰，長著草、小花和石頭
    float field = vn(p / 4.5) * 0.7 + vn(p / 1.3) * 0.3;
    L = field > 0.5 ? 3.4 : 2.4;
    vec2 g = floor(p / 0.85);
    float k = hash21(g + 5.0);
    if (k > 0.36) {
      vec2 q = seen(p - (g + 0.22 + 0.56 * vec2(hash21(g + 11.0), hash21(g + 23.0))) * 0.85);
      float up = 2.4;
      if (k > 0.72) {
        if (at(q, 0.0, 0.0) || at(q, 0.0, 1.0) || at(q, 0.0, 2.0) || at(q, -1.0, 0.0) || at(q, 1.0, 0.0) || at(q, -2.0, 1.0) || at(q, 2.0, 1.0)) L += up;
        if (k > 0.94) {
          if (at(q, 0.0, 3.0)) L = 9.0;
          if (at(q, -1.0, 3.0) || at(q, 1.0, 3.0) || at(q, 0.0, 4.0)) L = 7.0;
        }
      } else if (k > 0.41) {
        if (at(q, 0.0, 0.0) || at(q, 0.0, 1.0) || at(q, 1.0, 0.0)) L += up;
      } else {
        if (q.y == 1.0 && q.x > -1.5 && q.x < 1.5) L = 5.0;
        if (q.y == 0.0 && q.x > -2.5 && q.x < 1.5) L = 3.0;
        if (q.y == -1.0 && q.x > -1.5 && q.x < 2.5) L = 0.0;
      }
    }
    if (hi > 2.5 && hi < 3.5) L = 5.0;
    if (hi > 3.5) L = 5.0;
  } else if (id < 2.5) {
    // 街道：錯開的石板，淺色路緣
    float row = floor(p.y / 0.5);
    vec2 slab = vec2(floor(p.x / 1.0 + mod(row, 2.0) * 0.5), row);
    vec2 f = vec2(fract(p.x / 1.0 + mod(row, 2.0) * 0.5), fract(p.y / 0.5));
    float k = hash21(slab + 3.0);
    L = k > 0.82 ? 5.0 : 4.0;
    if (f.x < 0.07 || f.y < 0.14) L = 3.0;
    else if (k < 0.05 && hash21(floor(p / 0.12)) > 0.6) L = 3.0;
    if (lo < 1.5 || hi > 2.5) L = 6.0;
  } else if (id < 3.5) {
    // 廣場：一天一格
    vec2 day = fract(p / 3.0);
    vec2 flag = floor(p / 0.75);
    vec2 ff = fract(p / 0.75);
    L = hash21(flag + 9.0) > 0.86 ? 4.0 : 3.0;
    if (ff.x < 0.1 || ff.y < 0.1) L = 2.0;
    if (day.x < 0.03 || day.y < 0.03) L = 4.0;
  } else {
    // 夜海：短短的水痕，來了又走
    L = 1.0;
    vec2 g = floor(p / 1.6);
    float k = hash21(g + 61.0);
    vec2 q = seen(p - (g + 0.25 + 0.5 * vec2(k, hash21(g + 71.0))) * 1.6);
    float beat = fract(uTime * 0.09 + k * 5.0);
    if (k > 0.45 && beat < 0.6) {
      if (q.y == 0.0 && q.x > -4.5 && q.x < 2.5) L = 3.0;
      if (q.y == 1.0 && q.x > 0.5 && q.x < 4.5) L = 3.0;
      if (k > 0.94 && q.y == 0.0 && abs(q.x) < 1.5) L = 6.0;
    }
    if (lo < 3.5) L = 5.0;
    else if (min(min(idAt(p + vec2(0.45, 0.0)), idAt(p - vec2(0.45, 0.0))),
                 min(idAt(p + vec2(0.0, 0.45)), idAt(p - vec2(0.0, 0.45)))) < 3.5) L = 2.0;
  }
  if (lo < 0.5) L = 3.0;
  gl_FragColor = vec4(0.0, 0.0, 0.0, (20.0 + clamp(floor(L + 0.5), 0.0, 9.0) + 0.5) / 32.0);
}
`;

// 手繪像素：永遠面向鏡頭、以整數倍貼在虛擬像素格上
const SPRITE_VERT = `
attribute vec3 aAnchor; // 腳底在世界的位置
attribute vec4 aRect;   // 圖在圖集裡的位置（像素）：x, y, w, h
attribute vec3 aParam;  // 世界高度、是否左右翻、是否琥珀色
varying vec2 vUv2;
varying float vAmber;
uniform vec2 uRes;
uniform float uPxY;
uniform float uAtlas;
uniform vec3 uCamOff;
uniform float uSnap;
void main() {
  vAmber = aParam.z;
  vec4 clip = projectionMatrix * viewMatrix * vec4(aAnchor + uCamOff, 1.0);
  vec2 pix = (clip.xy / clip.w * 0.5 + 0.5) * uRes;
  float kf = aParam.x * uPxY / max(aRect.w, 1.0);
  float k = kf < 0.6 ? 1.0 / floor(1.0 / max(kf, 0.05) + 0.5) : max(1.0, floor(kf + 0.5)); // 整數倍，太遠才剛好縮一半
  vec2 corner = vec2(position.x + 0.5, position.y);
  vec2 sz = aRect.zw * k;
  vec2 p = pix + vec2((corner.x - 0.5) * sz.x, corner.y * sz.y);
  if (uSnap > 0.5) p = floor(p + 0.5);
  gl_Position = vec4((p / uRes * 2.0 - 1.0) * clip.w, clip.z, clip.w);
  float u = mix(corner.x, 1.0 - corner.x, aParam.y);
  vUv2 = (aRect.xy + vec2(u * aRect.z, (1.0 - corner.y) * aRect.w)) / uAtlas;
}
`;

const SPRITE_FRAG = `
varying vec2 vUv2;
varying float vAmber;
uniform sampler2D uTex;
void main() {
  float a = texture2D(uTex, vUv2).a;
  if (a > 0.94) discard;
  float i = floor(a * 32.0) + (vAmber > 0.5 ? 10.0 : 0.0); // 琥珀色的你：同一張圖，換第二組色階
  gl_FragColor = vec4(0.0, 0.0, 0.0, (i + 0.5) / 32.0);
}
`;

/* ───────────── 圖集 ───────────── */

function buildAtlas() {
  const SIZE = 256;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255; // 255＝透明
  const rects = {};
  let x = 1;
  let y = 1;
  let shelf = 0;
  for (const [name, rows] of Object.entries(SPRITES)) {
    const w = rows[0].length;
    const h = rows.length;
    if (x + w + 1 > SIZE) {
      x = 1;
      y += shelf + 1;
      shelf = 0;
    }
    if (y + h + 1 > SIZE) throw new Error("圖集放不下：" + name);
    for (let r = 0; r < h; r += 1) {
      for (let c = 0; c < w; c += 1) {
        const ch = rows[r][c];
        if (ch === ".") continue;
        data[((y + r) * SIZE + (x + c)) * 4 + 3] = Number(ch) * 8 + 4;
      }
    }
    rects[name] = { x, y, w, h };
    x += w + 1;
    shelf = Math.max(shelf, h);
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { tex, rects, size: SIZE };
}

/* ───────────── 主程式 ───────────── */

const NIGHT = new Date(2026, 11, 26, 21).getTime(); // 固定停在這一晚，構圖才不會隨日期改變
const WORDS = 260; // 今晚寫了多少字：決定琥珀色那棟有多高
const CLOCK = 51; // 開始的時刻，醒來約六秒後會有第一顆流星
// 新版的樓和地面在螢幕上看剛好，投到暗房的牆上會糊成一片：中間幾階調亮，最暗和最亮的不動
const LIFT = [1, 1.05, 1.22, 1.4, 1.44, 1.5, 1.52, 1.46, 1.18, 1.04];
const stoneOf = (c) => { const g = c.x * 0.3 + c.y * 0.59 + c.z * 0.11; return c.lerp(new THREE.Vector3(g, g, g), 0.62); }; // 調亮會把藍也放大，拉回中性的灰
const DOT = 2; // 一顆像素在幻燈片上佔幾格
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createTata(renderer) {
  const now = NIGHT;
  const { blocks, lots, tonight } = makeCity(now);
  const terrain = terrainFor(blocks, new Set([...lots, tonight].map((l) => l.x - CELL / 2 + "," + (l.z - CELL / 2))));
  const waveAt = (x, z) => 1.1 + Math.hypot(x - tonight.x, z - tonight.z) * 0.045; // 光傳到這裡要多久

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 900);
  const plain = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  const rt = new THREE.WebGLRenderTarget(4, 4, { ...plain, depthBuffer: true });
  const small = new THREE.WebGLRenderTarget(4, 4, { ...plain, depthBuffer: false });
  const film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const shared = { uTime: { value: CLOCK }, uWake: { value: 0 }, uFloorH: { value: FLOOR_H } };
  let yaw = YAW_HOME, ppu = 7, wake = 0, vw = 4, vh = 4;

  // 地面
  const mapTex = new THREE.DataTexture(terrain.data, terrain.w, terrain.h, THREE.RedFormat, THREE.UnsignedByteType);
  mapTex.magFilter = THREE.NearestFilter;
  mapTex.minFilter = THREE.NearestFilter;
  mapTex.generateMipmaps = false;
  mapTex.unpackAlignment = 1;
  mapTex.needsUpdate = true;
  const groundGeo = new THREE.PlaneGeometry(terrain.worldW, terrain.worldH);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.ShaderMaterial({
      vertexShader: GROUND_VERT,
      fragmentShader: GROUND_FRAG,
      uniforms: {
        uMap: { value: mapTex },
        uMin: { value: new THREE.Vector2(terrain.minX, terrain.minZ) },
        uInv: { value: new THREE.Vector2(1 / terrain.worldW, 1 / terrain.worldH) },
        uPx: { value: PPU }, uYaw: { value: YAW_HOME }, uTime: shared.uTime,
      },
    }),
  );
  ground.position.set(terrain.minX + terrain.worldW / 2, 0, terrain.minZ + terrain.worldH / 2);
  ground.frustumCulled = false;
  scene.add(ground);

  // 方塊（樓與路燈）
  function boxGeometry(capacity, dynamic) {
    const unit = new THREE.BoxGeometry(1, 1, 1);
    unit.translate(0, 0.5, 0); // 原點在底面，才能從地面往上長
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = unit.index;
    geo.setAttribute("position", unit.getAttribute("position"));
    geo.setAttribute("normal", unit.getAttribute("normal"));
    const mk = (name, size) => {
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      if (dynamic) attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, attr);
    };
    mk("aPos", 3);
    mk("aDim", 3);
    mk("aTint", 1);
    mk("aInfo", 3);
    mk("aBirth", 1);
    geo.instanceCount = 0;
    return geo;
  }

  function writeBoxes(geo, entries) {
    const aPos = geo.getAttribute("aPos");
    const aDim = geo.getAttribute("aDim");
    const aTint = geo.getAttribute("aTint");
    const aInfo = geo.getAttribute("aInfo");
    const aBirth = geo.getAttribute("aBirth");
    const n = Math.min(entries.length, aPos.count);
    for (let i = 0; i < n; i += 1) {
      const e = entries[i];
      aPos.setXYZ(i, e.box.x, e.box.y, e.box.z);
      aDim.setXYZ(i, e.box.w, e.box.h, e.box.d);
      aTint.setX(i, e.grey);
      aInfo.setXYZ(i, e.lit, e.rand, partOf(e.box));
      aBirth.setX(i, e.birth);
    }
    [aPos, aDim, aTint, aInfo, aBirth].forEach((a) => (a.needsUpdate = true));
    geo.instanceCount = n;
  }

  const greyOf = (seed) => 0.72 + ((seed >>> 8) % 100) / 400;
  const randOf = (seed) => ((seed >>> 4) % 1000) / 1000;

  const cityEntries = [];
  lots.forEach((lot) => {
    for (const box of massing(lot)) {
      cityEntries.push({ box, grey: greyOf(lot.seed), lit: lot.lit, rand: randOf(lot.seed), birth: waveAt(lot.x, lot.z) });
    }
  });
  // 路燈：每座島四個角，燈下一圈光
  const lamps = [];
  for (const block of blocks) {
    for (const lx of [block.x - CELL * 0.4, block.x + 7.4 * CELL]) for (const lz of [block.z - CELL * 0.4, block.z + 6.4 * CELL]) {
      lamps.push({ x: lx, z: lz, wire: Math.abs(Math.round(lx * 37 + lz * 91)) });
      cityEntries.push({ box: { x: lx, y: 0.004, z: lz, w: 3.4, h: 0.02, d: 3.4, part: "pool" }, grey: 0.72, lit: 0, rand: 0, birth: waveAt(lx, lz) });
    }
  }

  const buildingMat = (amber) =>
    new THREE.ShaderMaterial({
      vertexShader: BUILDING_VERT,
      fragmentShader: BUILDING_FRAG,
      uniforms: { ...shared, uCut: { value: 1e3 }, uAmberOn: { value: amber ? 1 : 0 } },
    });
  const addBoxes = (entries, amber) => {
    const geo = boxGeometry(entries.length, false);
    writeBoxes(geo, entries);
    const mesh = new THREE.Mesh(geo, buildingMat(amber));
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  addBoxes(cityEntries, false);

  // 今晚那一棟：對上之後才從空地長出來
  tonight.words = WORDS;
  tonight.floors = floorsOf(WORDS);
  const amber = addBoxes(massing(tonight).map((box) => ({ box, grey: 1, lit: 1, rand: randOf(tonight.seed), birth: 1e4 })), true);

  // 手繪像素：樹、居民、貓、琥珀色的你
  const atlas = buildAtlas();
  const SPRITE_MAX = 112;
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.translate(0, 0.5, 0);
  const spriteGeo = new THREE.InstancedBufferGeometry();
  spriteGeo.index = quad.index;
  spriteGeo.setAttribute("position", quad.getAttribute("position"));
  const sAnchor = new THREE.InstancedBufferAttribute(new Float32Array(SPRITE_MAX * 3), 3);
  const sRect = new THREE.InstancedBufferAttribute(new Float32Array(SPRITE_MAX * 4), 4);
  const sParam = new THREE.InstancedBufferAttribute(new Float32Array(SPRITE_MAX * 3), 3);
  [sAnchor, sRect, sParam].forEach((a) => a.setUsage(THREE.DynamicDrawUsage));
  spriteGeo.setAttribute("aAnchor", sAnchor);
  spriteGeo.setAttribute("aRect", sRect);
  spriteGeo.setAttribute("aParam", sParam);
  const spriteMat = new THREE.ShaderMaterial({
    vertexShader: SPRITE_VERT,
    fragmentShader: SPRITE_FRAG,
    uniforms: {
      uTex: { value: atlas.tex },
      uRes: { value: new THREE.Vector2(4, 4) },
      uPxY: { value: 7 },
      uAtlas: { value: atlas.size },
      uCamOff: { value: new THREE.Vector3() },
      uSnap: { value: 1 },
    },
    blending: THREE.NoBlending,
  });
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  spriteMesh.frustumCulled = false;
  scene.add(spriteMesh);

  let spriteCount = 0;
  function putSprite(i, name, x, z, mirror, amber) {
    const r = atlas.rects[name];
    sAnchor.setXYZ(i, x, 0, z);
    sRect.setXYZW(i, r.x, r.y, r.w, r.h);
    sParam.setXYZ(i, r.h * TEXEL, mirror ? 1 : 0, amber ? 1 : 0);
  }

  // 樹：種在沒寫的日子（空地是城裡的口袋公園）
  const trees = [], you = { x: tonight.x + CELL / 2, z: tonight.z - CELL / 2 };
  const tCol = Math.round((tonight.x - blocks[tonight.block].x - CELL / 2) / CELL);
  const tRow = Math.round((tonight.z - blocks[tonight.block].z - CELL / 2) / CELL);
  blocks.forEach((block, bi) => {
    const used = new Set();
    for (const lot of lots) {
      if (lot.block !== bi) continue;
      used.add(Math.round((lot.x - block.x - CELL / 2) / CELL) + "," + Math.round((lot.z - block.z - CELL / 2) / CELL));
    }
    if (bi === tonight.block) used.add(tCol + "," + tRow);
    const free = [];
    for (let r = 0; r < BLOCK_ROWS; r += 1) {
      for (let c = 0; c < BLOCK_COLS; c += 1) {
        if (!used.has(c + "," + r)) free.push({ cx: block.x + c * CELL + CELL / 2, cz: block.z + r * CELL + CELL / 2 });
      }
    }
    block.free = free.slice();
    const rand = rng(hash32("grove " + block.month));
    const species = ["tree_round", "tree_pine", "tree_slim"];
    for (let t = 0; t < 7 && free.length > 0 && spriteCount < SPRITE_MAX - 36; t += 1) {
      const cell = free.splice(Math.floor(rand() * free.length), 1)[0];
      const name = species[Math.floor(rand() * species.length)];
      rand();
      const tree = { i: spriteCount, name, x: cell.cx + (rand() - 0.5) * 1.2, z: cell.cz + (rand() - 0.5) * 1.2, mirror: rand() < 0.5 };
      const dx = tree.x - you.x, dz = tree.z - you.z;
      if (dx + dz > 0 && dx + dz < 6 && Math.abs(dx - dz) < 2.4) continue; // 不擋在主角前面
      trees.push(tree);
      spriteCount += 1;
    }
  });

  // 琥珀色的你：站在今晚那一格的角落（預設視角下在樓的右手邊）；另一邊坐一隻貓
  putSprite(spriteCount, "you_S_i", you.x, you.z, false, true);
  spriteCount += 1;
  const cat = spriteCount;
  spriteCount += 1;
  const lampBase = spriteCount;
  spriteCount += lamps.length;

  // 居民：沿著每座島的環島路散步
  const walkers = [];
  const walkerBase = spriteCount;
  blocks.forEach((block, bi) => {
    const rand = rng(hash32("walk " + block.month));
    for (let k = 0; k < 4; k += 1) {
      walkers.push({
        block: bi,
        dist: rand() * 200,
        speed: (0.55 + rand() * 0.5) * (rand() < 0.5 ? -1 : 1),
        who: "npc" + Math.floor(rand() * 12), // 十二位居民，各有各的衣服
      });
      rand(); // 舊版多抽一次亂數；留著，每個人的位置才不會變
    }
  });
  spriteCount += walkers.length;
  spriteGeo.instanceCount = spriteCount;

  function walkerAt(w) {
    const block = blocks[w.block];
    const x0 = block.x - CELL * 0.5;
    const x1 = block.x + CELL * 7.5;
    const z0 = block.z - CELL * 0.5;
    const z1 = block.z + CELL * 6.5;
    const lx = x1 - x0;
    const lz = z1 - z0;
    const total = 2 * (lx + lz);
    let d = ((w.dist % total) + total) % total;
    const sign = w.speed < 0 ? -1 : 1;
    if (d < lx) return { x: x0 + d, z: z0, dx: sign, dz: 0 };
    d -= lx;
    if (d < lz) return { x: x1, z: z0 + d, dx: 0, dz: sign };
    d -= lz;
    if (d < lx) return { x: x1 - d, z: z1, dx: -sign, dz: 0 };
    d -= lx;
    return { x: x0, z: z1 - d, dx: 0, dz: -sign };
  }

  // 樹被一陣一陣的風吹動、貓偶爾甩一下尾巴、路燈很久才閃一下
  function updateStreet(t) {
    for (const s of trees) putSprite(s.i, Math.sin(t * 0.9 - (s.x + s.z) * 0.22) > 0.86 && t > 0 ? s.name + "_b" : s.name, s.x, s.z, s.mirror, false);
    putSprite(cat, t > 1 && t % 3.7 < 0.35 ? "cat_S_f" : "cat_S_i", tonight.x - CELL / 2, tonight.z + CELL / 2 + 0.3, false, false);
    lamps.forEach((l, i) => putSprite(lampBase + i, (Math.floor(t * 2) * 7919 + l.wire * 104729) % 997 < 12 ? "lamp_dim" : "lamp", l.x, l.z, false, false));
  }

  const STEP = 0.42; // 換一次腳走多遠（世界單位）
  function updateWalkers(dt, t) {
    updateStreet(t);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
    walkers.forEach((w, i) => {
      w.dist += w.speed * dt;
      const p = walkerAt(w);
      const side = p.dx * rx + p.dz * rz; // 在畫面上往右走多少
      const toward = p.dx * fx + p.dz * fz; // 朝鏡頭走多少
      const step = ["a", "i", "b", "i"][Math.floor(Math.abs(w.dist) / STEP) % 4]; // 左腳、併攏、右腳、併攏：走多遠踏幾步，不會原地踏步
      let dir = "E";
      if (Math.abs(toward) > Math.abs(side) * 1.1) dir = toward > 0 ? "S" : "N";
      putSprite(walkerBase + i, w.who + "_" + dir + "_" + step, p.x, p.z, dir === "E" && side < 0, false);
    });
    sAnchor.needsUpdate = true;
    sRect.needsUpdate = true;
    sParam.needsUpdate = true;
  }

  // 壓成 8 階灰、抖色，再放大印到幻燈片上
  const flat = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
  const quant = new THREE.ShaderMaterial({
    vertexShader: QUANT_VERT, fragmentShader: QUANT_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      uScene: { value: rt.texture }, uRes: { value: new THREE.Vector2(4, 4) }, uPal: { value: PALETTE.map(hexVec) },
      uInk: { value: [...INK, ...AMBER_INK].map(hexVec) }, uStone: { value: STONE_INK.map((c, i) => stoneOf(hexVec(c).multiplyScalar(LIFT[i]))) }, uSkyH: { value: 350 }, uTime: shared.uTime,
      uMoon: { value: ((((now - NEW_MOON) / DAY_MS / 29.530588853) % 1) + 1) % 1 }, uLevel: { value: 5 },
    },
  });
  const print = new THREE.ShaderMaterial({
    vertexShader: QUANT_VERT, depthTest: false, depthWrite: false, uniforms: { t: { value: small.texture } },
    fragmentShader: `
      uniform sampler2D t; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(t, vUv).rgb; float warm = step(.1, c.r - c.b);
        c = mix(clamp((c * 1.32 - .5) * 1.1 + .5, 0., 1.), c * vec3(.94, .9, .9), warm);   // 琥珀色保持原色，不跟著調亮
        vec2 e = clamp(min(vUv, 1. - vUv) / .13, 0., 1.);        // 幻燈片四邊淡出
        c *= e.x * e.y;
        gl_FragColor = vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), 1.);
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quant);
  sheet.frustumCulled = false;
  flat.add(sheet);

  const sinE = Math.sin(ELEVATION), cosE = Math.cos(ELEVATION);
  const focus = { x: (blocks[0].x + blocks[1].x + 7 * CELL) / 2, z: (blocks[0].z + blocks[2].z + 6 * CELL) / 2 };

  function draw() {
    shared.uWake.value = wake;
    shared.uTime.value = CLOCK + wake;
    // 樓一層一層往上疊，不是平滑拉高
    const up = 1 - (1 - Math.min(1, Math.max(0, (wake - 0.25) / 1.9))) ** 2.2;
    amber.visible = up > 0;
    amber.material.uniforms.uCut.value = up < 1 ? Math.ceil(up * tonight.floors) * FLOOR_H : 1e3;
    yaw = YAW_HOME + 0.085 * Math.sin((wake - 4) * 0.2) * ease(4, 10, wake); // 醒了之後很慢地左右轉；線變細了，轉太多會閃
    ground.material.uniforms.uYaw.value = yaw;
    updateWalkers(0, wake);
    const fx = Math.sin(yaw) * cosE, fz = Math.cos(yaw) * cosE, lift = 2.85;
    camera.left = -vw / ppu / 2; camera.right = vw / ppu / 2;
    camera.top = vh / ppu / 2 + lift; camera.bottom = -vh / ppu / 2 + lift;
    camera.position.set(focus.x + fx * 400, sinE * 400, focus.z + fz * 400);
    camera.lookAt(focus.x, 0, focus.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    spriteMat.uniforms.uCamOff.value.set(fx, sinE, fz).multiplyScalar(0.35);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
    sheet.material = quant; renderer.setRenderTarget(small); renderer.render(flat, eye);
    sheet.material = print; renderer.setRenderTarget(film); renderer.render(flat, eye);
    renderer.setRenderTarget(null);
  }

  // ── 聲音的時間點 ──
  const at = new THREE.Vector3(), across = (x, y, z) => at.set(x, y, z).project(camera).x;
  let on = null, floors = 0, hail = 4.4, who = 0;
  function listen(was) {
    const up = 1 - (1 - Math.min(1, Math.max(0, (wake - 0.25) / 1.9))) ** 2.2, f = Math.ceil(up * tonight.floors), here = across(tonight.x, 2, tonight.z);
    if (f > floors) on("floor", f / tonight.floors, here);
    if (f > floors && f === tonight.floors) on("settle", 1, here);
    floors = f;
    if (Math.floor((CLOCK + wake) / 19) > Math.floor((CLOCK + was) / 19)) on("star", 1, hashStar(Math.floor((CLOCK + wake) / 19)));
    if (wake > hail) {                             // 散步的人偶爾打聲招呼：每個人有自己的音高
      for (let i = 0; i < walkers.length; i += 1) {
        who = (who + 5) % walkers.length; const p = walkerAt(walkers[who]), x = across(p.x, 0.6, p.z);
        if (Math.abs(x) < 0.8 && Math.abs(at.y) < 0.8) { on("greet", who, x); break; }
      }
      hail = wake + 2.6 + ((who * 37) % 10) * 0.32;
    }
  }
  const hashStar = (c) => { const v = Math.sin(c * 127.1 + 311.7) * 43758.5453; return (0.15 + (v - Math.floor(v)) * 0.7) * 2 - 1; };   // 和畫面上那顆流星同一個位置

  return {
    texture: film.texture,
    set on(f) { on = f; },
    get wake() { return wake; },
    // 直式的手機放大一點，兩側的街角留在淡出的邊緣
    fit(tall) {
      vw = tall ? 540 : 960; vh = tall ? 675 : 600; ppu = tall ? PPU_TALL : PPU;
      rt.setSize(vw, vh); small.setSize(vw, vh); film.setSize(vw * DOT, vh * DOT);
      quant.uniforms.uRes.value.set(vw, vh); spriteMat.uniforms.uRes.value.set(vw, vh); spriteMat.uniforms.uPxY.value = ground.material.uniforms.uPx.value = ppu;
      draw();
    },
    step(dt) { const was = wake; wake += dt; updateWalkers(dt * ease(1.4, 3, wake), wake); draw(); if (on) listen(was); },
    set(t) { if (t === wake) return; wake = t; floors = 0; hail = t + 4.4; draw(); },
  };
}
