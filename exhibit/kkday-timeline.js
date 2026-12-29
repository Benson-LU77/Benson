// KKday 的專案時程，改成直接排在牆上的暗色版。名稱和日期照抄 assets/kkday/kkday-project-timeline.svg，位置用真正的日期算（原圖的月份線是大概位置）。
const day = (m, d) => (Date.UTC(2026, m - 1, d) - Date.UTC(2026, 2, 1)) / 864e5, SPAN = day(6, 10);      // 3/1 到 6/10
const STEPS = [
  ["Interaction Map", [3, 11], [3, 25], "Mar 11–25"],
  ["User Research", [4, 3], [4, 29], "Apr 3–29"],
  ["Comparative Analysis", [4, 22], [5, 6], "Apr 22–May 6"],
  ["Survey", [4, 22], [5, 13], "Apr 22–May 13"],
  ["Heuristic Evaluation", [5, 7], [5, 20], "May 7–20"],
  ["Usability Testing", [5, 7], [6, 3], "May 7–Jun 3"],
];
const MONTHS = [["Mar", 3], ["Apr", 4], ["May", 5], ["Jun", 6]];

export function kkdayTimeline(doc) {
  const pct = (n) => `${(n / SPAN * 100).toFixed(2)}%`;
  const img = doc.querySelector('img[src*="kkday-project-timeline"]'), f = img?.closest("figure");
  if (!f) return console.warn("KKday 時程圖找不到");
  // read.js 會拿掉 style 屬性，所以位置都寫在 SVG 的百分比屬性裡
  const grid = MONTHS.slice(1).map(([, m]) => `<line x1="${pct(day(m, 1))}" x2="${pct(day(m, 1))}" y1="0" y2="100%"></line>`).join("");
  const row = ([name, a, b, date], i) => {
    const x = day(...a), w = day(...b) + 1 - x, end = x + w, late = end > SPAN * 0.7;       // 日期緊跟在線的旁邊；太靠右的放左邊
    return `<li><div class="gt-name"><small><span>Milestone </span>${i + 1}</small>${name}</div><svg class="gt-track" role="img" aria-label="${date}">${grid}<g><text x="${pct(late ? x : end)}" y="29" dx="${late ? -10 : 10}" text-anchor="${late ? "end" : "start"}">${date}</text><rect x="${pct(x)}" y="21" width="${pct(w)}" height="6" rx="3"></rect></g></svg></li>`;
  };
  f.classList.add("fx", "gt"); img.remove();
  f.insertAdjacentHTML("afterbegin", `<div class="gt-head"><span>Milestones 1–6 · 2026</span><svg class="gt-months" aria-hidden="true">${MONTHS.map(([n, m]) => `<text x="${pct(day(m, 1))}" y="14">${n}</text>`).join("")}</svg></div><ol>${STEPS.map(row).join("")}</ol>`);
}
