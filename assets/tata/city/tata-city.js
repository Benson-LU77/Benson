// Tata 像素城：project-tata.html 主圖的可互動版本
//
// 畫法照 Tata 原作（Tata/app/components/city3d.tsx）：
//   正交等距鏡頭 → 低解析度畫面 → 8 階灰量化＋4×4 Bayer dither → 整數倍放大。
// 城市的規則也照原作（Tata/app/lib/city/*）：
//   一天一頁、一頁一棟樓、字數決定樓高；一個月是一座島；琥珀色只留給「你」。
//
// 這一頁的城是示範資料：以今天的真實日期往回排四個月，每天有沒有寫、寫了多少字
// 都由日期算出來（固定的亂數種子），所以每次打開長得一樣，隔天會多一格。
import * as THREE from "./vendor/three.module.min.js";
import { SPRITES } from "./tata-sprites.js";

/* ───────────── 常數（與 Tata 原作一致的部分照抄） ───────────── */

const PALETTE = ["#06070a", "#0d0f13", "#171a20", "#2a2e36", "#4a4f59", "#8b9099", "#c9ccd2", "#f2f3f5"];
const AMBER = "#e8b464";
const AMBER_DIM = "#8a6c3c";
const SKY = "#05060a";

const CELL = 3; // 一個日曆格（世界單位）
const FLOOR_H = 0.5; // 一層樓高
const RULE_FLOORS = 18; // 輸入列底下「樓層尺」的格數（寫滿 600 個中文字約 17 層）
const BLOCK_COLS = 7;
const BLOCK_ROWS = 6;
const STREET = 3;
const BLOCK_W = BLOCK_COLS + STREET;
const BLOCK_H = BLOCK_ROWS + STREET;
const ELEVATION = 0.62;
const YAW_HOME = Math.PI / 4;
// 原作每 45° 停一格；正對街道的視角樓會疊成一排排，這裡只停在四個斜向的等距視角
const YAW_DETENT = Math.PI / 2;
const nearestDetent = (yaw) => Math.round((yaw - YAW_HOME) / YAW_DETENT) * YAW_DETENT + YAW_HOME;
const DAY_MS = 86400000;

// 這一頁自己的設定
const MONTHS = 4; // 顯示幾個月（幾座島）
const BLOCKS_PER_ROW = 2; // 原作一排四座，這裡排成 2×2 才放得進主圖框
const WRITE_CHANCE = 0.74; // 示範資料：每天有寫的機率
const INTRO_S = 2.4; // 進場：整座城依日期長出來的時間
const RISE_S = 0.55; // 單棟樓長出來的時間
const MIN_PPU = 5.6; // 每個世界單位至少幾個虛擬像素，低於這個就改看單一座島
const MIN_PPU_BLOCK = 5; // 只看一座島時可以再粗一點，手機上的像素才夠大顆
const MAX_PPU = 9;
const MAX_ZOOM = 3; // 雙指最多放大幾倍

const SPRITE_WORLD_H = {
  person: 1.3,
  person2: 1.3,
  person3: 1.3,
  you: 1.4,
  cat: 0.9,
  tree_round: 1.95,
  tree_pine: 1.95,
  tree_slim: 1.62,
};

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

/** 字數：照 Tata 的 countWords——中日文一字算一、英數一個詞算一 */
function countWords(text) {
  const cjk = (text.match(/[\u3040-\u30ff\u4e00-\u9fff]/g) || []).length;
  const latin = (text.match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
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
const ARCH_NOTE = {
  [ARCH_LIGHTHOUSE]: "燈塔：停筆七天以上，回來的第一頁",
  [ARCH_BRIDGE]: "拱橋：補寫的一天",
  [ARCH_CHAPEL]: "鐘樓：凌晨寫的",
};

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

/** 一棟樓的量體，照 Tata 的 voxel.ts：八種原型＋三種「有故事的」原型，全部只是方塊 */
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
    boxes.push({ x: lot.x, y: h * 0.82, z: lot.z, w: full * 0.6, h: h * 0.13, d: full * 0.6 });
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
    boxes.push({
      x: lot.x + jx(),
      y: podH + FLOOR_H * 0.5,
      z: lot.z,
      w: full * 0.82,
      h: Math.max(FLOOR_H, totalH - podH - FLOOR_H * 0.5),
      d: full * 0.62,
    });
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
      boxes.push({ x: lot.x + jx(), y, z: lot.z + jx(), w: size, h, d: size * (0.9 + rand() * 0.2) });
      y += h;
      remaining -= h;
      size *= 0.66 + rand() * 0.12;
    }
  }

  if (arch !== 6 && lot.floors >= 2 && boxes.length > 0) {
    const base = boxes[0];
    boxes.push({ x: base.x, y: 0, z: base.z, w: base.w * 1.08, h: 0.32, d: base.d * 1.08 });
  }
  if (lot.floors >= 4 && boxes.length > 0) {
    const main = boxes.reduce((a, b) => (a.h > b.h ? a : b));
    boxes.push({ x: main.x, y: main.y + main.h - 0.1, z: main.z, w: main.w * 1.07, h: 0.12, d: main.d * 1.07 });
  }
  if (lot.floors >= 5 && arch !== 4) {
    const r = rand();
    const topY = totalH;
    if (r < 0.28) {
      boxes.push({ x: lot.x + full * 0.2, y: topY + 0.12, z: lot.z - full * 0.15, w: 0.24, h: 0.3, d: 0.24 });
      boxes.push({ x: lot.x + full * 0.2, y: topY, z: lot.z - full * 0.15, w: 0.14, h: 0.12, d: 0.14 });
    } else if (r < 0.5) {
      boxes.push({ x: lot.x - full * 0.18, y: topY, z: lot.z + full * 0.12, w: 0.34, h: 0.34, d: 0.28 });
    } else if (r < 0.68) {
      boxes.push({ x: lot.x - full * 0.22, y: topY, z: lot.z + full * 0.1, w: 0.05, h: 0.55, d: 0.05 });
      boxes.push({ x: lot.x - full * 0.22, y: topY + 0.38, z: lot.z + full * 0.1, w: 0.22, h: 0.04, d: 0.04 });
    } else if (r < 0.82) {
      for (let v = 0; v < 3; v += 1) {
        boxes.push({
          x: lot.x - full * 0.2 + v * full * 0.2,
          y: topY,
          z: lot.z - full * 0.2,
          w: 0.1,
          h: 0.12 + (v % 2) * 0.05,
          d: 0.1,
        });
      }
    }
  }
  return boxes;
}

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

function terrainFor(blocks) {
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

  for (const block of blocks) {
    stamp(block.x - CELL * 0.25, block.z - CELL * 0.25, block.x + 7.25 * CELL, block.z + 6.25 * CELL, T_PLAZA);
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

const HASH_GLSL = `
float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
`;

// 後製：把連續的明暗壓成 8 階灰＋抖色；琥珀色與手繪像素另走通道；夜空在這裡畫
const QUANT_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const QUANT_FRAG = `
uniform sampler2D uScene;
uniform vec2 uRes;
uniform vec3 uPal[8];
uniform vec3 uAmber;
uniform vec3 uAmberDim;
uniform float uTime;
uniform float uMoon;   // 真實月相 0..1（0 新月、0.5 滿月）
uniform float uLevel;  // 亮起的星座數
varying vec2 vUv;
${HASH_GLSL}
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
vec3 amberStep(int i) {
  if (i <= 0) return uAmberDim;
  if (i == 1) return mix(uAmberDim, uAmber, 0.45);
  if (i == 2) return uAmber;
  return min(uAmber * 1.16, vec3(1.0));
}

void main() {
  vec4 src = texture2D(uScene, vUv);
  vec3 c = src.rgb;
  vec2 vp = floor(vUv * uRes);

  // 手繪像素：色號寫在 alpha 裡（0..7 灰、8..11 琥珀），不經量化，顏色原樣落地
  if (src.a < 0.94) {
    int ti = int(src.a * 16.0);
    gl_FragColor = vec4(ti < 8 ? uPal[ti] : amberStep(ti - 8), 1.0);
    return;
  }

  float d = bayer(vp);
  float warm = c.r - c.b;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  if (warm > 0.08) {
    // 琥珀通道：今晚那棟樓的光不被壓成灰
    float ta = clamp(lum * 1.6 + d * 0.25, 0.0, 0.999);
    gl_FragColor = vec4(amberStep(int(ta * 4.0)), 1.0);
    return;
  }

  if (lum < 0.035) {
    // 深空：以虛擬像素為單位來畫，星星才會是一格一格的
    lum = 0.008;
    vec2 sp = vp + floor(vec2(uTime * 1.1, uTime * 0.28));

    // 銀河：一條斜斜的塵帶
    vec2 gdir = normalize(vec2(0.42, 1.0));
    float gd = abs(dot(vUv - vec2(0.5, 0.62), gdir));
    float gband = smoothstep(0.34, 0.0, gd);
    vec2 cell = floor((vp + gdir * uTime * 2.2) / 3.0);
    float gn = hash21(cell) * 0.6 + hash21(cell + 31.0) * 0.4;
    float shimmer = 0.88 + 0.12 * sin(uTime * 0.5 + hash21(cell + 17.0) * 6.283);
    lum += gband * gband * (0.13 + gn * 0.22) * shimmer;

    // 星星：亮的會一階一階地閃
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

    // 左上：遠方一顆有環的氣體行星，會自轉
    vec2 pd = (vUv - vec2(0.16, 0.78)) * uRes;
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

    // 流星：約每 47 秒一顆
    float cyc = floor(uTime / 47.0);
    float ct = fract(uTime / 47.0) * 47.0;
    if (ct < 0.9) {
      vec2 a = vec2(0.15 + hash21(vec2(cyc, 1.0)) * 0.7, 0.95);
      vec2 dir2 = normalize(vec2(0.55, -1.0));
      vec2 head = a + dir2 * (ct / 0.9) * 0.5;
      vec2 rel = (vUv - head) * uRes;
      float along = dot(rel, -dir2);
      float off = abs(dot(rel, vec2(-dir2.y, dir2.x)));
      if (off < 0.8 && along > 0.0 && along < 7.0) lum = max(lum, 0.8 - along * 0.11);
    }

    // 星座：十字星芒
    for (int ci = 0; ci < 12; ci++) {
      if (float(ci) >= min(uLevel, 12.0)) break;
      float fi = float(ci);
      vec2 cc = vec2(0.05 + hash21(vec2(fi, 41.0)) * 0.9, 0.48 + hash21(vec2(fi, 87.0)) * 0.47);
      if (distance(cc, vec2(0.16, 0.78)) < 0.15) cc.x += 0.3;
      if (distance(cc, vec2(0.84, 0.84)) < 0.11) cc.y -= 0.2;
      for (int si = 0; si < 5; si++) {
        float fs = float(si);
        vec2 off4 = (vec2(hash21(vec2(fi * 7.0 + fs, 3.0)), hash21(vec2(fs, fi * 11.0 + 5.0))) - 0.5) * 0.07;
        vec2 dpx = (vUv - (cc + off4)) * uRes;
        float ax = abs(dpx.x);
        float ay = abs(dpx.y);
        if (ax < 0.9 && ay < 0.9) lum = max(lum, 0.9);
        else if ((ax < 0.55 && ay < 2.3) || (ay < 0.55 && ax < 2.3)) lum = max(lum, 0.26);
      }
    }

    // 月亮：今晚真實的月相，最後畫
    vec2 mdp = (vUv - vec2(0.84, 0.84)) * uRes;
    float mdist = length(mdp);
    if (mdist < 6.0) {
      float nx = mdp.x / 6.0;
      float ny = mdp.y / 6.0;
      float sq = sqrt(max(0.0, 1.0 - ny * ny));
      float term = cos(6.28318 * uMoon) * sq;
      bool litp = uMoon < 0.5 ? nx >= term : nx <= -term;
      float mare = hash21(floor(mdp * 0.9) + 55.0);
      lum = litp ? 0.56 + mare * 0.18 : 0.14 + mare * 0.04;
      if (mdist > 4.8) lum = litp ? lum * 0.75 : max(lum, 0.19);
    }
  }

  float t = clamp(pow(lum, 0.6) + d / 8.0, 0.0, 0.999);
  gl_FragColor = vec4(uPal[int(t * 8.0)], 1.0);
}
`;

const BUILDING_VERT = `
attribute vec3 aPos;   // 方塊底面中心
attribute vec3 aDim;   // 寬、高、深
attribute float aTint; // 每棟樓自己的灰度
attribute vec2 aInfo;  // x 亮窗比例、y 亂數
attribute vec3 aMeta;  // x 何時開始長、y 屬於哪一塊地、z 種類（2＝路燈燈頭）
uniform float uTime;
uniform float uScaleY;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vTint;
varying vec2 vInfo;
varying vec2 vMeta;
void main() {
  float t = clamp((uTime - aMeta.x) / ${RISE_S.toFixed(2)}, 0.0, 1.0);
  float u = t - 1.0;
  float grow = 1.0 + 2.2 * u * u * u + 1.2 * u * u; // 長到頂會輕輕彈一下
  vec3 p = aPos + position * aDim;
  p.y *= grow * uScaleY;
  vNormal = normal;
  vWorld = p;
  vTint = aTint;
  vInfo = aInfo;
  vMeta = aMeta.yz;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  if (t <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // 還沒輪到的先藏起來
}
`;

const BUILDING_FRAG = `
varying vec3 vNormal;
varying vec3 vWorld;
varying float vTint;
varying vec2 vInfo;
varying vec2 vMeta;
uniform float uFloorH;
uniform float uTime;
uniform float uAmberOn;
uniform float uHover;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec3 n = abs(vNormal);
  // 不打光，只分三個面：頂最亮、x 側暗、z 正面居中
  float face = n.y > 0.5 ? 0.68 : (n.x > n.z ? 0.38 : 0.58);
  bool amber = uAmberOn > 0.5;

  if (vMeta.y > 1.5) {
    // 路燈燈頭：很久才閃一下
    float fl = hash(vec2(floor(uTime * 2.0), floor(vWorld.x * 3.7) + floor(vWorld.z * 7.1)));
    float glow = (n.y > 0.5 ? 0.95 : 0.82) * (1.0 - 0.5 * step(0.982, fl));
    gl_FragColor = vec4(vec3(glow), 1.0);
    return;
  }

  vec3 base = amber
    ? vec3(0.55, 0.38, 0.16) * (n.y > 0.5 ? 1.12 : (n.x > n.z ? 0.72 : 1.0))
    : vec3(vTint, vTint, vTint * 1.04) * face;

  if (n.y > 0.5) {
    // 屋頂：一排排的瓦
    vec2 rp = floor(vWorld.xz / 0.75);
    base *= 0.9 + hash(rp) * 0.16;
    if (fract(vWorld.x / 0.75) < 0.09) base *= 0.78;
  } else {
    // 立面三種：辦公格窗、橫帶磚牆、玻璃帷幕
    float style = floor(fract(vInfo.y * 7.31) * 3.0);
    float floorIdx = floor(vWorld.y / uFloorH);
    float u = n.x > n.z ? vWorld.z : vWorld.x;
    float colIdx = floor(u * 3.0);
    float f = fract(vWorld.y / uFloorH);
    float cell = fract(u * 3.0);
    float h = hash(vec2(floorIdx + vInfo.y * 91.7, colIdx));
    float on = step(1.0 - (0.10 + vInfo.x * 0.35), h);
    vec3 warmLight = vec3(0.95, 0.70, 0.35);

    if (style < 0.5) {
      float glow = step(0.3, f) * step(f, 0.72) * step(0.25, cell) * step(cell, 0.75) * on;
      if (amber) base = mix(base, warmLight, glow);
      else base = mix(base, vec3(0.86, 0.88, 0.92) * (0.5 + 0.5 * hash(vec2(colIdx, floorIdx))), glow * 0.9);
    } else if (style < 1.5) {
      base *= 0.94;
      if (f > 0.8) base *= 1.3;
      float glow = step(0.34, f) * step(f, 0.66) * step(0.34, cell) * step(cell, 0.66) * on;
      if (amber) base = mix(base, warmLight, glow);
      else base = mix(base, vec3(0.82, 0.84, 0.9) * (0.5 + 0.5 * hash(vec2(colIdx, floorIdx))), glow * 0.9);
    } else {
      base *= 1.22;
      base *= 1.0 - 0.35 * step(0.86, fract(u * 2.0));
      float lit = step(1.0 - (0.06 + vInfo.x * 0.2), hash(vec2(floorIdx, vInfo.y * 53.7)));
      float inBand = step(0.16, f) * step(f, 0.9);
      if (amber) base = mix(base, warmLight, lit * inBand * 0.8);
      else base = mix(base, vec3(0.8, 0.83, 0.9), lit * inBand * 0.55);
    }
    base *= 1.0 - 0.12 * step(f, 0.08); // 樓層接縫
    base *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.22, vWorld.y)); // 接地陰影
  }

  // 被指到的那一棟亮一點
  if (abs(vMeta.x - uHover) < 0.5) base = amber ? base * 1.18 : base * 1.5 + 0.06;
  gl_FragColor = vec4(base, 1.0);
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
uniform vec2 uTexel;
${HASH_GLSL}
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
void main() {
  vec2 uv = (vWorld.xz - uMin) * uInv;
  float id = texture2D(uMap, uv).r * 255.0;
  if (id < 0.5) discard;
  vec2 px = floor(vWorld.xz * 2.0);
  float n = hash21(px);
  vec2 slab = floor(vWorld.xz / 1.5);
  float tone;
  if (id < 1.5) {
    // 草地：緩慢的明暗＋細碎斑點＋偶爾一朵白花
    tone = 0.14 + vn(vWorld.xz / 6.0) * 0.08 + n * 0.04;
    if (hash21(px + 17.0) > 0.995) tone = 0.5;
  } else if (id < 2.5) {
    // 街道：石板與灰縫
    tone = 0.27 + hash21(slab) * 0.09;
    vec2 f = fract(vWorld.xz / 1.5);
    if (f.x < 0.07 || f.y < 0.07) tone *= 0.55;
  } else if (id < 3.5) {
    // 廣場：一個日曆格一條縫
    tone = 0.175 + n * 0.045;
    vec2 f2 = fract(vWorld.xz / 3.0);
    if (f2.x < 0.035 || f2.y < 0.035) tone *= 0.62;
  } else {
    // 夜海
    tone = 0.05 + vn(vWorld.xz / 5.0) * 0.035;
    if (hash21(px + 41.0) > 0.9985) tone = 0.34;
  }
  float rim = min(
    min(texture2D(uMap, uv + vec2(uTexel.x, 0.0)).r, texture2D(uMap, uv - vec2(uTexel.x, 0.0)).r),
    min(texture2D(uMap, uv + vec2(0.0, uTexel.y)).r, texture2D(uMap, uv - vec2(0.0, uTexel.y)).r));
  float rimMax = max(
    max(texture2D(uMap, uv + vec2(uTexel.x, 0.0)).r, texture2D(uMap, uv - vec2(uTexel.x, 0.0)).r),
    max(texture2D(uMap, uv + vec2(0.0, uTexel.y)).r, texture2D(uMap, uv - vec2(0.0, uTexel.y)).r));
  if (rim * 255.0 < 0.5) tone = 0.04; // 貼著虛空的懸崖陰影
  if (id > 3.5 && rimMax * 255.0 > 0.5 && rimMax * 255.0 < 3.5) tone = 0.115; // 淺灘
  if (id < 3.5 && id > 0.5 && rimMax * 255.0 > 3.5) tone = max(tone, 0.2); // 水邊的沙
  gl_FragColor = vec4(vec3(tone), 1.0);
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
  float k = max(1.0, floor(aParam.x * uPxY / max(aRect.w, 1.0) + 0.5));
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
  float i = floor(a * 16.0);
  if (vAmber > 0.5 && i > 1.5) {
    // 琥珀色的你：中間的灰換成琥珀色階，外框保持深色
    i = i < 3.5 ? 8.0 : (i < 5.5 ? 9.0 : (i < 6.5 ? 10.0 : 11.0));
  }
  gl_FragColor = vec4(0.0, 0.0, 0.0, (i + 0.5) / 16.0);
}
`;

/* ───────────── 圖集 ───────────── */

function buildAtlas() {
  const SIZE = 128;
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
        data[((y + r) * SIZE + (x + c)) * 4 + 3] = Math.round(((Number(ch) + 0.5) / 16) * 255);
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

function mount(root) {
  const stage = root.querySelector("[data-tata-stage]");
  if (!stage) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches;

  const canvas = document.createElement("canvas");
  canvas.className = "tata-live__canvas";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    "Tata 像素城：每一棟樓是一天的日記，字數決定樓高。可拖曳，或按左右方向鍵轉動視角；按加號、減號縮放，放大後拖曳或按 Shift 加方向鍵移動，按 0 回到原本的視角。觸控裝置可用雙指縮放與移動。",
  );

  const injected = [];
  let renderer = null;
  let dead = false;
  let raf = 0;
  let last = 0;
  let pending = 0;
  let dirty = true;
  let visible = true;
  let cityT = reduce ? 100 : 0; // 城市自己的時間：看不到的時候不走；減少動態時直接跳到長好

  function fail(err) {
    if (dead) return;
    dead = true;
    console.warn("[tata-city] 已停用，改顯示原本的圖片：", err);
    stop();
    injected.forEach((el) => el.remove());
    root.classList.remove("is-live", "is-dragging");
    if (renderer) renderer.dispose();
  }

  /* —— 資料 —— */
  const now = Date.now();
  const city = makeCity(now);
  const { blocks, lots, tonight } = city;
  const terrain = terrainFor(blocks);

  /* —— three —— */
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: "low-power",
      failIfMajorPerformanceCaveat: true,
    });
  } catch (err) {
    fail(err);
    return;
  }
  renderer.setPixelRatio(1);
  renderer.setClearColor(new THREE.Color(SKY), 1);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 900);
  const rt = new THREE.WebGLRenderTarget(4, 4, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
  });

  const shared = {
    uTime: { value: reduce ? 1000 : 0 },
    uHover: { value: -99 },
    uFloorH: { value: FLOOR_H },
  };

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
        uTexel: { value: new THREE.Vector2(1 / terrain.w, 1 / terrain.h) },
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
    mk("aInfo", 2);
    mk("aMeta", 3);
    geo.instanceCount = 0;
    return geo;
  }

  function writeBoxes(geo, entries) {
    const aPos = geo.getAttribute("aPos");
    const aDim = geo.getAttribute("aDim");
    const aTint = geo.getAttribute("aTint");
    const aInfo = geo.getAttribute("aInfo");
    const aMeta = geo.getAttribute("aMeta");
    const n = Math.min(entries.length, aPos.count);
    for (let i = 0; i < n; i += 1) {
      const e = entries[i];
      aPos.setXYZ(i, e.box.x, e.box.y, e.box.z);
      aDim.setXYZ(i, e.box.w, e.box.h, e.box.d);
      aTint.setX(i, e.grey);
      aInfo.setXY(i, e.lit, e.rand);
      aMeta.setXYZ(i, e.birth, e.lot, e.kind);
    }
    [aPos, aDim, aTint, aInfo, aMeta].forEach((a) => (a.needsUpdate = true));
    geo.instanceCount = n;
  }

  const greyOf = (seed) => 0.72 + ((seed >>> 8) % 100) / 400;
  const randOf = (seed) => ((seed >>> 4) % 1000) / 1000;

  function boundsOf(boxes) {
    const b = new THREE.Box3();
    for (const box of boxes) {
      b.expandByPoint(new THREE.Vector3(box.x - box.w / 2, box.y, box.z - box.d / 2));
      b.expandByPoint(new THREE.Vector3(box.x + box.w / 2, box.y + box.h, box.z + box.d / 2));
    }
    return b;
  }

  const cityEntries = [];
  let topH = 4;
  lots.forEach((lot, i) => {
    const boxes = massing(lot);
    lot.index = i;
    lot.bounds = boundsOf(boxes);
    lot.topY = lot.bounds.max.y;
    topH = Math.max(topH, lot.topY);
    const birth = lots.length > 1 ? (i / (lots.length - 1)) * INTRO_S : 0;
    for (const box of boxes) {
      cityEntries.push({ box, grey: greyOf(lot.seed), lit: lot.lit, rand: randOf(lot.seed), birth, lot: i, kind: 0 });
    }
  });
  // 路燈：每座島四個角
  for (const block of blocks) {
    const corners = [
      [block.x - CELL * 0.4, block.z - CELL * 0.4],
      [block.x + 7 * CELL + CELL * 0.4, block.z - CELL * 0.4],
      [block.x - CELL * 0.4, block.z + 6 * CELL + CELL * 0.4],
      [block.x + 7 * CELL + CELL * 0.4, block.z + 6 * CELL + CELL * 0.4],
    ];
    for (const [lx, lz] of corners) {
      const part = (box, kind) =>
        cityEntries.push({ box, grey: 0.72, lit: 0, rand: 0.5, birth: -10, lot: -9, kind: kind || 0 });
      part({ x: lx, y: 0, z: lz, w: 0.16, h: 1.5, d: 0.16 });
      part({ x: lx, y: 0, z: lz, w: 0.26, h: 0.12, d: 0.26 });
      part({ x: lx, y: 1.42, z: lz, w: 0.34, h: 0.05, d: 0.34 });
      part({ x: lx, y: 1.5, z: lz, w: 0.26, h: 0.2, d: 0.26 }, 2);
      part({ x: lx, y: 0.012, z: lz, w: 0.85, h: 0.02, d: 0.85 });
    }
  }

  const buildingMat = (amber) =>
    new THREE.ShaderMaterial({
      vertexShader: BUILDING_VERT,
      fragmentShader: BUILDING_FRAG,
      uniforms: {
        uTime: shared.uTime,
        uHover: shared.uHover,
        uFloorH: shared.uFloorH,
        uScaleY: { value: 1 },
        uAmberOn: { value: amber ? 1 : 0 },
      },
    });

  const cityGeo = boxGeometry(cityEntries.length, false);
  writeBoxes(cityGeo, cityEntries);
  const cityMesh = new THREE.Mesh(cityGeo, buildingMat(false));
  cityMesh.frustumCulled = false;
  scene.add(cityMesh);

  // 今晚那一棟
  const TONIGHT_INDEX = lots.length;
  const tonightGeo = boxGeometry(24, true);
  const tonightMat = buildingMat(true);
  const tonightMesh = new THREE.Mesh(tonightGeo, tonightMat);
  tonightMesh.frustumCulled = false;
  tonightMesh.visible = false;
  scene.add(tonightMesh);
  const grow = { shown: 0, target: 0, built: 1 };

  function setTonightWords(words) {
    tonight.words = words;
    const floors = words > 0 ? floorsOf(words) : 0;
    if (floors !== tonight.floors) {
      tonight.floors = floors;
      if (floors > 0) {
        const boxes = massing(tonight);
        writeBoxes(
          tonightGeo,
          boxes.map((box) => ({
            box,
            grey: 1,
            lit: 1,
            rand: randOf(tonight.seed),
            birth: -10,
            lot: TONIGHT_INDEX,
            kind: 0,
          })),
        );
        tonight.bounds = boundsOf(boxes);
        tonight.topY = tonight.bounds.max.y;
        grow.built = floors * FLOOR_H;
      }
      grow.target = floors * FLOOR_H;
      if (reduce) grow.shown = grow.target;
    }
    renderPage(words, floors);
    flashTonight();
    invalidate();
  }

  let tipTimer = 0;
  function flashTonight() {
    clearTimeout(tipTimer);
    if (tonight.floors === 0) {
      if (picked === tonight) setPicked(null);
      return;
    }
    setPicked(tonight);
    tipTimer = setTimeout(() => {
      if (picked === tonight) setPicked(null);
    }, 2600);
  }

  // 手繪像素：樹、居民、貓、琥珀色的你
  const atlas = buildAtlas();
  const SPRITE_MAX = 96;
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
    const kind = name.startsWith("tree_") ? name.replace(/_b$/, "") : name.split("_")[0];
    sAnchor.setXYZ(i, x, 0, z);
    sRect.setXYZW(i, r.x, r.y, r.w, r.h);
    sParam.setXYZ(i, SPRITE_WORLD_H[kind] || 1.3, mirror ? 1 : 0, amber ? 1 : 0);
  }

  // 樹：種在沒寫的日子（空地是城裡的口袋公園）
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
    for (let t = 0; t < 7 && free.length > 0 && spriteCount < SPRITE_MAX - 20; t += 1) {
      const cell = free.splice(Math.floor(rand() * free.length), 1)[0];
      const name = species[Math.floor(rand() * species.length)] + (rand() < 0.5 ? "_b" : "");
      putSprite(spriteCount, name, cell.cx + (rand() - 0.5) * 1.2, cell.cz + (rand() - 0.5) * 1.2, rand() < 0.5, false);
      spriteCount += 1;
    }
  });

  // 琥珀色的你：站在今晚那一格的角落（預設視角下在樓的右手邊）；另一邊坐一隻貓
  putSprite(spriteCount, "you_S_i", tonight.x + CELL / 2, tonight.z - CELL / 2, false, true);
  spriteCount += 1;
  putSprite(spriteCount, "cat_S_i", tonight.x - CELL / 2, tonight.z + CELL / 2 + 0.3, false, false);
  spriteCount += 1;

  // 居民：沿著每座島的環島路散步
  const walkers = [];
  const walkerBase = spriteCount;
  blocks.forEach((block, bi) => {
    const rand = rng(hash32("walk " + block.month));
    for (let k = 0; k < 2; k += 1) {
      walkers.push({
        block: bi,
        dist: rand() * 200,
        speed: (0.55 + rand() * 0.5) * (rand() < 0.5 ? -1 : 1),
        who: ["person", "person2", "person3"][Math.floor(rand() * 3)],
        phase: rand() * 10,
      });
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

  function updateWalkers(dt, t) {
    const rx = Math.cos(view.yaw);
    const rz = -Math.sin(view.yaw);
    const fx = Math.sin(view.yaw);
    const fz = Math.cos(view.yaw);
    walkers.forEach((w, i) => {
      w.dist += w.speed * dt;
      const p = walkerAt(w);
      const side = p.dx * rx + p.dz * rz; // 在畫面上往右走多少
      const toward = p.dx * fx + p.dz * fz; // 朝鏡頭走多少
      const step = reduce ? "i" : Math.floor(t / 0.28 + w.phase) % 2 === 0 ? "a" : "b";
      let dir = "E";
      if (Math.abs(toward) > Math.abs(side) * 1.1) dir = toward > 0 ? "S" : "N";
      putSprite(walkerBase + i, w.who + "_" + dir + "_" + step, p.x, p.z, dir === "E" && side < 0, false);
    });
    sAnchor.needsUpdate = true;
    sRect.needsUpdate = true;
    sParam.needsUpdate = true;
  }

  // 後製
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
  const moon = ((((now - NEW_MOON) / DAY_MS / 29.530588853) % 1) + 1) % 1;
  const quantMat = new THREE.ShaderMaterial({
    vertexShader: QUANT_VERT,
    fragmentShader: QUANT_FRAG,
    uniforms: {
      uScene: { value: rt.texture },
      uRes: { value: new THREE.Vector2(4, 4) },
      uPal: { value: PALETTE.map(hexVec) },
      uAmber: { value: hexVec(AMBER) },
      uAmberDim: { value: hexVec(AMBER_DIM) },
      uTime: { value: 0 },
      uMoon: { value: moon },
      uLevel: { value: 5 },
    },
    depthTest: false,
    depthWrite: false,
  });
  const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quantMat);
  postQuad.frustumCulled = false;
  postScene.add(postQuad);

  /* —— 介面 —— */
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };

  const tip = el("div", "tata-live__tip");
  tip.hidden = true;
  tip.setAttribute("role", "status");
  const turn = el("div", "tata-live__turn");
  // 像素圖示：每個 "#" 是一格實心像素（一格畫成 2px）
  const pixelIcon = (rows) => {
    const ns = "http://www.w3.org/2000/svg";
    const w = rows[0].length;
    const h = rows.length;
    let d = "";
    rows.forEach((row, y) => {
      for (let x = 0; x < w; x += 1) if (row[x] === "#") d += "M" + x + " " + y + "h1v1h-1z";
    });
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("width", w * 2);
    svg.setAttribute("height", h * 2);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "currentColor");
    svg.append(path);
    return svg;
  };

  const turnL = el("button", "tata-live__turn-btn");
  const turnR = el("button", "tata-live__turn-btn");
  turnL.append(pixelIcon(["...#", "..#.", ".#..", "#...", ".#..", "..#.", "...#"]));
  turnR.append(pixelIcon(["#...", ".#..", "..#.", "...#", "..#.", ".#..", "#..."]));
  turnL.type = "button";
  turnR.type = "button";
  turnL.setAttribute("aria-label", "向左轉 90 度");
  turnR.setAttribute("aria-label", "向右轉 90 度");
  // 雙指動過鏡頭之後才出現：回到一開始的視角
  const homeBtn = el("button", "tata-live__turn-btn");
  homeBtn.append(pixelIcon(["##...##", "#.....#", ".......", "...#...", ".......", "#.....#", "##...##"]));
  homeBtn.type = "button";
  homeBtn.hidden = true;
  homeBtn.setAttribute("aria-label", "回到原本的視角");
  // 放大、縮小：只給滑鼠用，觸控裝置直接雙指開合
  const zoomOut = el("button", "tata-live__turn-btn tata-live__zoom-btn");
  const zoomIn = el("button", "tata-live__turn-btn tata-live__zoom-btn");
  zoomOut.append(pixelIcon([".......", ".......", ".......", "#######", ".......", ".......", "......."]));
  zoomIn.append(pixelIcon(["...#...", "...#...", "...#...", "#######", "...#...", "...#...", "...#..."]));
  zoomOut.type = "button";
  zoomIn.type = "button";
  zoomOut.setAttribute("aria-label", "縮小");
  zoomIn.setAttribute("aria-label", "放大");
  turn.append(homeBtn, zoomOut, zoomIn, turnL, turnR);
  stage.append(canvas, tip, turn);

  const page = el("form", "tata-live__page");
  page.noValidate = true;
  const label = el("label", "tata-live__label", "今晚的一頁");
  const field = el("div", "tata-live__field");
  const input = el("input", "tata-live__input");
  input.type = "text";
  input.id = "tataPageInput";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.maxLength = 600;
  input.placeholder = "寫點什麼，樓會長出來";
  input.enterKeyHint = "done";
  label.htmlFor = input.id;
  // 空白時的提示：一顆閃爍的琥珀色游標＋提示字（原生 placeholder 留給輔助工具讀）
  const ghost = el("span", "tata-live__ghost");
  ghost.setAttribute("aria-hidden", "true");
  ghost.append(el("i", "tata-live__caret"), input.placeholder);
  const clearBtn = el("button", "tata-live__clear");
  clearBtn.type = "button";
  clearBtn.hidden = true;
  clearBtn.setAttribute("aria-label", "清空");
  clearBtn.append(pixelIcon(["#.....#", ".#...#.", "..#.#..", "...#...", "..#.#..", ".#...#.", "#.....#"]));
  // 樓層尺：一格一層樓，寫到幾層就亮到幾格
  const rule = el("span", "tata-live__rule");
  rule.setAttribute("aria-hidden", "true");
  for (let i = 0; i < RULE_FLOORS; i += 1) rule.append(el("i"));
  field.append(input, ghost, clearBtn, rule);
  // 字變小之後輸入那一行只有 18px 高：整條底板的空白處都可以點來開始寫
  page.addEventListener("click", (e) => {
    if (e.target === page || e.target === field) input.focus();
  });
  const countEl = el("output", "tata-live__count");
  countEl.htmlFor = input.id;
  page.append(label, field, countEl);
  root.append(page);

  function renderPage(words, floors) {
    countEl.classList.toggle("is-empty", words === 0);
    countEl.replaceChildren(el("b", "", String(words)), " 字 · ");
    if (floors > 0) countEl.append(el("b", "", String(floors)), " 層樓");
    else countEl.append("空地");
    for (let i = 0; i < rule.children.length; i += 1) {
      rule.children[i].classList.toggle("is-on", i < floors);
    }
    clearBtn.hidden = words === 0 && input.value === "";
  }
  renderPage(0, 0);
  injected.push(canvas, tip, turn, page);

  /* —— 取景 —— */
  const sinE = Math.sin(ELEVATION);
  const cosE = Math.cos(ELEVATION);
  const SHORE_PAD = 2.4;
  const frameOf = (list) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const b of list) {
      minX = Math.min(minX, b.x - 0.85 * CELL - SHORE_PAD);
      maxX = Math.max(maxX, b.x + 7.85 * CELL + SHORE_PAD);
      minZ = Math.min(minZ, b.z - 0.85 * CELL - SHORE_PAD);
      maxZ = Math.max(maxZ, b.z + 6.85 * CELL + SHORE_PAD);
    }
    return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, r: Math.hypot(maxX - minX, maxZ - minZ) / 2 };
  };
  const wholeFrame = frameOf(blocks);
  const blockFrame = frameOf([blocks[tonight.block]]);

  const view = {
    yaw: YAW_HOME,
    target: YAW_HOME,
    vel: 0,
    settled: true,
    vw: 4,
    vh: 4,
    ppu: 7,
    base: wholeFrame, // 原本框住的範圍（整座城，或今晚那座島）
    basePpu: 7,
    focus: { x: wholeFrame.x, z: wholeFrame.z }, // 鏡頭看著的地面位置，雙指可以移動它
    zoom: 1,
    minZoom: 1,
    goal: null, // 正在滑過去的視角 { zoom, x, z }
    cssW: 1,
    cssH: 1,
  };

  const fitPpu = (frame, w, h) => Math.min(w / (2 * frame.r * 1.03), h / (2 * frame.r * sinE + topH * cosE + 4));

  // 寫下的字要安靜：城市像素是 1 CSS px 時用 12px（和標籤同一級），像素放大到 2 CSS px 的寬螢幕用 18px。
  // 觸控裝置不低於 16px，否則 iOS 聚焦時會自動把頁面放大。
  // 這套字畫在 12 格的方格上，所以優先挑「一顆字像素剛好佔整數顆螢幕像素」的大小，筆畫才不會忽粗忽細。
  function typeSize(cityPx) {
    const real = window.devicePixelRatio || 1;
    const wants = coarse ? [16, 18] : cityPx >= 2 ? [18, 12] : [12];
    const crisp = wants.find((size) => {
      const perDot = (size * real) / 12;
      return Math.abs(perDot - Math.round(perDot)) < 0.02;
    });
    return crisp || wants[0];
  }

  function fit() {
    if (dead) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const devW = rect.width * dpr;
    const devH = rect.height * dpr;
    const minK = Math.max(1, Math.round(dpr));
    const maxK = Math.max(minK, Math.round(dpr * 2.5));
    // 像素盡量大顆；整座城放不進去就改看今晚所在的那座島
    let pick = null;
    for (const frame of [wholeFrame, blockFrame]) {
      const floor = frame === wholeFrame ? MIN_PPU : MIN_PPU_BLOCK;
      for (let k = maxK; k >= minK && !pick; k -= 1) {
        const w = Math.ceil(devW / k);
        const h = Math.ceil(devH / k);
        const ppu = fitPpu(frame, w, h);
        if (ppu >= floor) pick = { frame, k, w, h, ppu };
      }
      if (pick) break;
    }
    if (!pick) {
      const w = Math.ceil(devW / minK);
      const h = Math.ceil(devH / minK);
      pick = { frame: blockFrame, k: minK, w, h, ppu: fitPpu(blockFrame, w, h) };
    }
    view.vw = pick.w;
    view.vh = pick.h;
    const moved = view.base === pick.frame && isMoved();
    view.base = pick.frame;
    view.basePpu = Math.min(pick.ppu, MAX_PPU);
    // 只看一座島時，可以縮到看見整座城
    view.minZoom = Math.min(1, fitPpu(wholeFrame, pick.w, pick.h) / view.basePpu);
    view.cssW = (pick.w * pick.k) / dpr;
    view.cssH = (pick.h * pick.k) / dpr;
    renderer.setSize(pick.w, pick.h, false);
    canvas.style.width = view.cssW + "px";
    canvas.style.height = view.cssH + "px";
    page.style.setProperty("--tata-type", typeSize(pick.k / dpr) + "px");
    rt.setSize(pick.w, pick.h);
    quantMat.uniforms.uRes.value.set(pick.w, pick.h);
    spriteMat.uniforms.uRes.value.set(pick.w, pick.h);
    if (moved) setView(view.zoom, view.focus.x, view.focus.z);
    else setView(1, pick.frame.x, pick.frame.z);
  }

  /* —— 縮放與移動 —— */
  function isMoved() {
    return Math.abs(view.zoom - 1) > 0.01 || Math.hypot(view.focus.x - view.base.x, view.focus.z - view.base.z) > 0.3;
  }

  function setView(zoom, x, z) {
    view.zoom = Math.max(view.minZoom, Math.min(MAX_ZOOM, zoom));
    view.ppu = view.basePpu * view.zoom;
    spriteMat.uniforms.uPxY.value = view.ppu;
    // 離城中心最多多遠：放得越大能走越遠；縮到看見整座城時就置中
    const homeDist = Math.hypot(view.base.x - wholeFrame.x, view.base.z - wholeFrame.z);
    const out = view.zoom >= 1 ? 1 : (view.zoom - view.minZoom) / (1 - view.minZoom);
    const reach = Math.max(wholeFrame.r - view.vw / view.ppu / 2, homeDist * out);
    const dx = x - wholeFrame.x;
    const dz = z - wholeFrame.z;
    const d = Math.hypot(dx, dz);
    const f = d > reach ? reach / d : 1;
    view.focus.x = wholeFrame.x + dx * f;
    view.focus.z = wholeFrame.z + dz * f;
    homeBtn.hidden = !isMoved();
    zoomIn.setAttribute("aria-disabled", String(view.zoom > MAX_ZOOM - 0.01));
    zoomOut.setAttribute("aria-disabled", String(view.zoom < view.minZoom + 0.01));
    invalidate();
  }

  function glideTo(zoom, x, z) {
    if (reduce) setView(zoom, x, z);
    else {
      view.goal = { zoom: Math.max(view.minZoom, Math.min(MAX_ZOOM, zoom)), x, z };
      invalidate();
    }
  }
  const goHome = () => glideTo(1, view.base.x, view.base.z);
  function zoomBy(factor) {
    const from = view.goal || { zoom: view.zoom, x: view.focus.x, z: view.focus.z };
    let zoom = from.zoom * factor;
    if (Math.abs(zoom - 1) < 0.08) zoom = 1;
    glideTo(zoom, from.x, from.z);
  }

  // 畫面上一點（相對畫布中心的 CSS px）離鏡頭焦點多遠：回傳地面上的位移
  function groundOffset(sx, sy) {
    const perPx = view.vw / view.ppu / view.cssW;
    const u = sx * perPx;
    const v = (-sy * perPx + (topH * cosE) / 2) / sinE;
    return {
      x: Math.cos(view.yaw) * u - Math.sin(view.yaw) * v,
      z: -Math.sin(view.yaw) * u - Math.cos(view.yaw) * v,
    };
  }

  function updateCamera() {
    const halfW = view.vw / view.ppu / 2;
    const halfH = view.vh / view.ppu / 2;
    const lift = (topH * cosE) / 2; // 樓往上長，所以把鏡頭中心往上抬一點
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH + lift;
    camera.bottom = -halfH + lift;
    const dist = 400;
    const fx = Math.sin(view.yaw) * cosE;
    const fz = Math.cos(view.yaw) * cosE;
    camera.position.set(view.focus.x + fx * dist, sinE * dist, view.focus.z + fz * dist);
    camera.lookAt(view.focus.x, 0, view.focus.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    spriteMat.uniforms.uCamOff.value.set(fx, sinE, fz).multiplyScalar(0.35);
    spriteMat.uniforms.uSnap.value = view.settled ? 1 : 0;
  }

  /* —— 指到哪一棟 —— */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitPoint = new THREE.Vector3();
  const tipPoint = new THREE.Vector3();
  let picked = null;

  function pickAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    let best = null;
    let bestD = Infinity;
    const test = (lot) => {
      if (!lot.bounds) return;
      if (!raycaster.ray.intersectBox(lot.bounds, hitPoint)) return;
      const d = hitPoint.distanceToSquared(raycaster.ray.origin);
      if (d < bestD) {
        bestD = d;
        best = lot;
      }
    };
    lots.forEach(test);
    if (tonight.floors > 0) test(tonight);
    return best;
  }

  function describe(lot) {
    if (lot === tonight) return "今晚 · " + tonight.words + " 字 · " + tonight.floors + " 層樓";
    const note = lot.arch ? "\n" + ARCH_NOTE[lot.arch] : "";
    return lot.monthNo + " 月 " + lot.day + " 日 · " + lot.words + " 字 · " + lot.floors + " 層樓" + note;
  }

  function setPicked(lot) {
    if (lot === picked) {
      if (lot) tip.textContent = describe(lot); // 同一棟，但字數可能變了
      return;
    }
    picked = lot;
    shared.uHover.value = lot ? (lot === tonight ? TONIGHT_INDEX : lot.index) : -99;
    tip.hidden = !lot;
    if (lot) tip.textContent = describe(lot);
    canvas.style.cursor = lot ? "pointer" : "";
    invalidate();
  }

  function placeTip() {
    if (!picked) return;
    tipPoint.set(picked.x, picked.topY || 0, picked.z).project(camera);
    const x = (tipPoint.x * 0.5 + 0.5) * view.cssW;
    const y = (1 - (tipPoint.y * 0.5 + 0.5)) * view.cssH;
    const tx = Math.round(Math.max(76, Math.min(view.cssW - 76, x)));
    const ty = Math.round(Math.max(40, y));
    tip.style.transform = "translate(" + tx + "px," + ty + "px) translate(-50%, calc(-100% - 10px))";
  }

  /* —— 轉動 —— */
  let drag = null;

  function snap() {
    const nudge = Math.max(-YAW_DETENT * 0.5, Math.min(YAW_DETENT * 0.5, view.vel * 0.14));
    view.target = nearestDetent(view.yaw + nudge);
    if (reduce) {
      view.yaw = view.target;
      view.settled = true;
    } else view.settled = false;
    invalidate();
  }

  function turnBy(steps) {
    view.target = nearestDetent(view.target) + steps * YAW_DETENT;
    if (reduce) {
      view.yaw = view.target;
      view.settled = true;
    } else view.settled = false;
    invalidate();
  }

  /* 雙指：開合縮放、一起拖就移動。做法是讓兩指中間壓住的那塊地面一直跟著手指。 */
  const touches = new Map();
  let pinch = null;

  const fromCenter = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    return { sx: clientX - rect.left - rect.width / 2, sy: clientY - rect.top - rect.height / 2 };
  };
  const groundAt = ({ sx, sy }) => {
    const off = groundOffset(sx, sy);
    return { x: view.focus.x + off.x, z: view.focus.z + off.z };
  };
  // 讓地面上的 ground 落在畫面的 at 這一點
  function holdGround(zoom, ground, at) {
    setView(zoom, view.focus.x, view.focus.z);
    const off = groundOffset(at.sx, at.sy);
    setView(view.zoom, ground.x - off.x, ground.z - off.z);
  }

  function pinchState() {
    const [a, b] = [...touches.values()];
    return {
      at: fromCenter((a.x + b.x) / 2, (a.y + b.y) / 2),
      gap: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }
  function startPinch() {
    if (drag && drag.moved) {
      view.vel = 0;
      snap(); // 轉到一半改用雙指：先讓城市自己轉到定位
    }
    drag = null;
    root.classList.remove("is-dragging");
    view.goal = null;
    setPicked(null);
    const p = pinchState();
    pinch = { gap: p.gap, zoom: view.zoom, ground: groundAt(p.at) };
  }
  function movePinch() {
    const p = pinchState();
    holdGround((pinch.zoom * p.gap) / pinch.gap, pinch.ground, p.at);
  }
  const liftTouch = (e) => {
    if (!touches.delete(e.pointerId)) return;
    if (touches.size < 2) pinch = null;
  };
  // 兩指在城上時由城市接手，不讓瀏覽器捲頁或放大整頁；單指上下滑仍然是捲頁
  const holdPage = (e) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  };
  canvas.addEventListener("touchstart", holdPage, { passive: false });
  canvas.addEventListener("touchmove", holdPage, { passive: false });

  /* 電腦：觸控板雙指開合（瀏覽器會送出帶 ctrlKey 的滾輪事件），或按住 ⌘／Ctrl 滾滾輪。
     單純滾輪不攔，頁面照常捲動。 */
  function zoomAt(zoom, clientX, clientY) {
    view.goal = null;
    setPicked(null);
    const at = fromCenter(clientX, clientY);
    holdGround(zoom, groundAt(at), at);
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = Math.max(-24, Math.min(24, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
      zoomAt(view.zoom * Math.exp(-delta * 0.01), e.clientX, e.clientY);
    },
    { passive: false },
  );
  // Safari 的縮放手勢：iPhone 上只擋掉（由上面的雙指處理），Mac 觸控板則用它的倍率
  let gestureZoom = 1;
  canvas.addEventListener("gesturestart", (e) => {
    e.preventDefault();
    gestureZoom = view.zoom;
  });
  canvas.addEventListener("gesturechange", (e) => {
    e.preventDefault();
    if (!coarse && touches.size === 0) zoomAt(gestureZoom * e.scale, e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") {
      if (e.isPrimary) touches.clear(); // 新的一輪觸控，清掉可能漏收的舊手指
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) startPinch();
      if (touches.size > 1) return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, yaw: view.yaw, moved: false, lastX: e.clientX, lastT: performance.now() };
    // 滑鼠放大之後，拖曳是移動；沒放大時整座城都在畫面裡，拖曳是轉動
    if (e.pointerType !== "touch" && view.zoom > 1.01) {
      drag.y = e.clientY;
      drag.ground = groundAt(fromCenter(e.clientX, e.clientY));
    }
    view.goal = null;
    view.vel = 0;
  });
  canvas.addEventListener("pointermove", (e) => {
    const touch = touches.get(e.pointerId);
    if (touch) {
      touch.x = e.clientX;
      touch.y = e.clientY;
      if (pinch) {
        movePinch();
        return;
      }
    }
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(drag.ground ? Math.hypot(dx, e.clientY - drag.y) : dx) > 6) {
        drag.moved = true;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) {
          /* 指標已經放開 */
        }
        root.classList.add("is-dragging");
        setPicked(null);
      }
      if (drag.moved && drag.ground) holdGround(view.zoom, drag.ground, fromCenter(e.clientX, e.clientY));
      else if (drag.moved) {
        const width = Math.max(240, view.cssW);
        const nowT = performance.now();
        const dtMs = Math.max(1, nowT - drag.lastT);
        const step = (-(e.clientX - drag.lastX) / width) * Math.PI;
        view.vel = view.vel * 0.6 + (step / (dtMs / 1000)) * 0.4;
        drag.lastX = e.clientX;
        drag.lastT = nowT;
        view.yaw = drag.yaw - (dx / width) * Math.PI;
        view.target = view.yaw;
        view.settled = false;
        invalidate();
      }
      return;
    }
    if (e.pointerType === "mouse") setPicked(pickAt(e.clientX, e.clientY));
  });
  const endDrag = (e) => {
    liftTouch(e);
    if (!drag || e.pointerId !== drag.id) return;
    const wasDrag = drag.moved;
    const wasPan = !!drag.ground;
    drag = null;
    root.classList.remove("is-dragging");
    if (wasDrag) {
      if (!wasPan) snap();
    }
    else if (e.type === "pointerup") {
      const lot = pickAt(e.clientX, e.clientY);
      setPicked(lot && lot === picked && e.pointerType !== "mouse" ? null : lot);
    }
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && !drag) setPicked(null);
  });
  canvas.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // 瀏覽器自己的快速鍵
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrow && e.shiftKey) {
      const a = groundOffset(0, 0);
      const b = groundOffset(arrow[0] * view.cssW * 0.15, arrow[1] * view.cssH * 0.15);
      const from = view.goal || { zoom: view.zoom, x: view.focus.x, z: view.focus.z };
      glideTo(from.zoom, from.x + b.x - a.x, from.z + b.z - a.z);
    } else if (e.key === "ArrowLeft") turnBy(-1);
    else if (e.key === "ArrowRight") turnBy(1);
    else if (e.key === "+" || e.key === "=") zoomBy(1.5);
    else if (e.key === "-") zoomBy(1 / 1.5);
    else if (e.key === "0") goHome();
    else return;
    e.preventDefault();
  });
  turnL.addEventListener("click", () => turnBy(-1));
  turnR.addEventListener("click", () => turnBy(1));
  zoomIn.addEventListener("click", () => zoomBy(1.5));
  zoomOut.addEventListener("click", () => zoomBy(1 / 1.5));
  homeBtn.addEventListener("click", () => {
    goHome();
    canvas.focus({ preventScroll: true }); // 按鈕會消失，焦點交還給城
  });

  /* —— 今晚的一頁 —— */
  input.addEventListener("input", () => {
    setTonightWords(countWords(input.value));
    // 鏡頭被移走、看不到今晚的樓時，自己回來
    tipPoint.set(tonight.x, 0, tonight.z).project(camera);
    if (Math.abs(tipPoint.x) > 0.85 || Math.abs(tipPoint.y) > 0.85) goHome();
  });
  page.addEventListener("submit", (e) => {
    e.preventDefault();
    input.blur();
  });
  clearBtn.addEventListener("click", () => {
    input.value = "";
    setTonightWords(0);
    input.focus();
  });

  /* —— 每一幀 —— */
  function busy() {
    return (
      !!drag ||
      !!pinch ||
      !!view.goal ||
      !view.settled ||
      Math.abs(grow.target - grow.shown) > 0.004 ||
      cityT < INTRO_S + RISE_S + 0.1
    );
  }

  function tick(nowMs) {
    raf = 0;
    if (dead) return;
    const dt = last ? Math.min(0.1, (nowMs - last) / 1000) : 0;
    last = nowMs;
    pending += dt;
    const active = busy();
    // 沒事的時候降到約 30 幀，省電
    if (!reduce && !active && pending < 1 / 31 && !dirty) {
      schedule();
      return;
    }
    const step = reduce ? 0 : pending;
    pending = 0;
    dirty = false;
    frame(step);
    if (!reduce || busy()) schedule();
  }

  function frame(step) {
    cityT += step;
    if (!reduce) shared.uTime.value = cityT;
    quantMat.uniforms.uTime.value = reduce ? 0 : cityT;

    if (!drag && !view.settled) {
      const diff = view.target - view.yaw;
      view.yaw += diff * (1 - Math.exp(-step * 10));
      if (Math.abs(diff) < 0.002) {
        view.yaw = view.target;
        view.settled = true;
      }
    }

    if (view.goal) {
      const ease = 1 - Math.exp(-step * 9);
      const { zoom, focus, goal } = view;
      const fromX = focus.x;
      const fromZ = focus.z;
      setView(zoom + (goal.zoom - zoom) * ease, fromX + (goal.x - fromX) * ease, fromZ + (goal.z - fromZ) * ease);
      if (Math.abs(goal.zoom - view.zoom) < 0.004 && Math.hypot(view.focus.x - fromX, view.focus.z - fromZ) < 0.02) {
        view.goal = null;
        setView(goal.zoom, goal.x, goal.z);
      }
    }

    if (grow.shown !== grow.target) {
      grow.shown += (grow.target - grow.shown) * (1 - Math.exp(-step * 9));
      if (Math.abs(grow.target - grow.shown) < 0.004) grow.shown = grow.target;
    }
    tonightMat.uniforms.uScaleY.value = grow.shown / grow.built;
    tonightMesh.visible = grow.shown > 0.02;

    updateWalkers(step, cityT);
    updateCamera();
    placeTip();

    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
  }

  function schedule() {
    if (!raf && visible && !dead && !document.hidden) raf = requestAnimationFrame(tick);
  }
  function invalidate() {
    dirty = true;
    schedule();
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  }

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    fail("WebGL context lost");
  });

  const ro = new ResizeObserver(fit);
  ro.observe(stage);
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) {
        last = 0;
        invalidate();
      } else stop();
    },
    { threshold: 0.02 },
  );
  io.observe(stage);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else {
      last = 0;
      invalidate();
    }
  });

  try {
    fit();
    updateCamera();
    renderer.compile(scene, camera);
    renderer.compile(postScene, postCam);
    const gl = renderer.getContext();
    if (gl.isContextLost()) throw new Error("WebGL context lost");
  } catch (err) {
    fail(err);
    return;
  }

  root.classList.add("is-live");
  invalidate();

  // 只在本機預覽時開放：方便在主控台檢查狀態
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  window.__tataCity = {
    city,
    view,
    grow,
    renderer,
    setWords: setTonightWords,
    turnBy,
    pickAt,
    // 快轉：預覽分頁在背景時動畫會被瀏覽器降速，用這個直接往前跑幾秒
    advance(seconds) {
      for (let t = 0; t < seconds; t += 1 / 30) frame(1 / 30);
      return { cityT, yaw: view.yaw, shown: grow.shown, target: grow.target };
    },
  };
}

const root = document.querySelector("[data-tata-live]");
if (root) {
  try {
    mount(root);
  } catch (err) {
    console.warn("[tata-city] 啟動失敗，保留原本的圖片：", err);
  }
}
