// 竹狐說明裡的四張白底研究圖，改成直接排在牆上的暗色版。
// 字和數字照抄正式作品頁的原圖（assets/bamboofox-chatbot/*-web.svg）；折線的數值是從原圖的節點座標換回來的，不是目測。
const wb = (t) => t.replace(/_/g, "_<wbr>");
const nl = (t) => t.map((x) => `<span>${wb(x)}</span>`).join("");

// ① bamboofox-prompt-evolution：問題統整＋版本演進總表
const ISSUES = [
  ["一", "學校名稱不統一", "不同階段混用「交大／陽明交大」「清華／清大」", ["2.0 引入 global_settings.naming 規範"]],
  ["二", "回答順序錯亂", "AI 生成時清大在前，主體性不明", ["2.0 引入 global_settings.naming 規範", "4.0 execution_guard", "5.0 display_priority 條款確保主體一致"]],
  ["三", "錯誤或捏造資訊、吉祥物命名，賽程時間不完整", "知識庫外補充導致事實錯誤、敘事缺乏清楚脈絡", ["3.0 調整 retrieval 鎖定來源", "4.0 補充知識庫內容", "4.0 增加 execution_guard"]],
  ["四", "輸出格式混亂", "Markdown 與 emoji 干擾訓練", ["5.0 導入 formatting_rules 統一規範"]],
  ["五", "對話階段跳脫", "AI 回答跨 Phase 預示後文", ["5.0 新增 phase_progression_lock 限制階段遞進順序"]],
];
// 版本表只留名稱和一句說明；模組名稱在上面的問題表都有。只有 V4 的 generation 內容上面沒寫，併進說明裡
const V4 = ["加入回答檢查與階段引導。", "加入回答檢查與階段引導（每個 phase 內容概述＋phase 引導句）。"];

// ② bamboofox-conversation-progression：Heuristic evaluation，P1 到 P5
const SCORES = [
  ["Personality", [["Personality", -4, 0, 0, -1, 1]], ["Chatbot 的語氣人設表現大幅提升，成為改善幅度最高的指標之一。"]],
  ["Onboarding", [["Onboarding", -1, -1, -1, 1, 0]], ["無法透過 Prompt 設定開場白，因此表現並未提升。"]],
  ["Understanding & Answering", [["Understanding", 0, 0, 1, 1, 0], ["Answering", 0, 0, 1, 1, 1]], ["偶爾會出現無法理解語意的情形。", "雖然資訊完整度提升，但仍需在精簡度與語意準確度上平衡。"]],
  ["Navigation", [["Navigation", 1, -0.5, -2, -3, -0.5]], ["結尾固定回覆，對話過早結束、缺乏引導性。", "無法以 Enter 送出、缺少 loading feedback，屬於雛型限制，暫時無法改善。"]],
  ["Error Management", [["Error Management", 1, -1, 1, 1, 1]], ["從初期會生成錯誤資訊，到後期有成功限制。"]],
  ["Intelligence", [["Intelligence", 0, 0, -1, 0, 0]], ["錯字識別率高。", "無記憶因此會出現重複回覆的現象。"]],
];

// ③ bamboofox-usability-results：g 綠勾、r 紅勾、空白照原圖留白
const STAGES = ["Cognitive Priming", "Context Immersion", "Emotional Engagement", "Action Readiness"];
const MARKS = [["Effectiveness", "grrr"], ["Efficiency", "gggg"], ["Learnability", "rggg"], ["Error Tolerance", "  gg"]];
const NOTES = [
  ["Effectiveness", ["回答內容過長或偏題", "子任務表現不一致"]],
  ["Efficiency", ["任務完成平均時間 10–15s", "若需額外抓取資料則會延長產出資料時間"]],
  ["Learnability", ["求助次數 >1", "Chatbot 用途理解不足"]],
  ["Error Tolerance", ["錯字識別率高"]],
];

// ④ bamboofox-experience-strategy：四階段體驗流程
const GOAL = "目標：讓原本僅知梅竹賽但認同度不高的族群產生興趣與認同感，提升主動參與賽事的意願，達成「運動行銷」效果";
const STRATEGY = [
  ["認知啟動", "Awareness", "建立初步認知、喚起注意", '想了解梅竹是什麼<span class="nb">（懶人包）</span>'],
  ["情境沉浸", "Interest", "激發興趣探索", "想知道背後的有趣傳統和冷知識"],
  ["情感共鳴", "Desire", "產生情感共鳴、考慮是否要參與活動", "以今年活動特色激發想參與、想靠近活動的慾望"],
  ["行動誘發", "Action", "付諸實際行動參與梅竹", "購票、關注比賽資訊"],
];

const P = ["P1", "P2", "P3", "P4", "P5"], num = (v) => String(v).replace("-", "−");
const ticks = `<div class="fx-p" aria-hidden="true">${P.map((p) => `<span>${p}</span>`).join("")}</div>`;
function line([name, ...v]) {      // 數字只標起點、終點和最低點，其餘交給線的形狀；完整數值留在 aria-label
  const low = Math.min(...v), at = low < Math.min(v[0], v[4]) ? v.indexOf(low) : -1;
  const x = (i) => 30 + i * 60, y = (k) => 20 + (1 - k) * 8, h = Math.max(38, y(Math.min(...v)) + 21);      // 每一列同一把尺；用不到的下半截收掉
  const dots = v.map((k, i) => `<circle cx="${x(i)}" cy="${y(k)}" r="${i === 4 ? 4 : i === 0 || i === at ? 3 : 2.4}"></circle>${i === 0 || i === 4 || i === at ? `<text x="${x(i)}" y="${y(k) + (k < 0 ? 17 : -9)}" text-anchor="middle">${num(k)}</text>` : ""}`).join("");
  return `<svg viewBox="0 0 300 ${h}" role="img" aria-label="${name}：${v.map((k, i) => `${P[i]} ${num(k)}`).join("、")}"><path class="zero" d="M6 ${y(0)}H294"></path><path class="run" pathLength="1" d="M${v.map((k, i) => `${x(i)} ${y(k)}`).join("L")}"></path>${dots}</svg>`;
}
const mark = (c) => (c === " " ? "" : `<svg class="${c}" viewBox="0 0 22 22" role="img" aria-label="${c === "g" ? "綠勾" : "紅勾，違反嚴重程度最高"}"><rect x="1" y="1" width="20" height="20" rx="4"></rect><path d="M6.5 11.4l3.1 3.1 6-7"></path></svg>`);
const table = (cls, heads, rows) => `<table class="fx-table ${cls}"><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;

export function foxCharts(doc) {
  const fig = (name) => doc.querySelector(`img[src*="${name}"]`)?.closest("figure"), miss = [];
  const put = (f, html, cls) => { f.classList.add("fx", ...cls); f.querySelector("img").remove(); f.insertAdjacentHTML("afterbegin", html); };

  const a = fig("prompt-evolution"), list = doc.querySelector(".version-timeline");
  if (a && list && list.children.length === 5) {
    put(a, table("fx-issues", ["統整", "問題類別", "發生原因", "解決版本與措施"], ISSUES.map(([n, q, w, d]) => `<tr><td>${n}</td><th scope="row">${q}</th><td data-h="發生原因">${w}</td><td data-h="解決版本與措施" class="fx-code">${nl(d)}</td></tr>`)), []);
    const rows = [...list.children].map((x, i) => `<tr><td class="fx-v">${x.querySelector("span").textContent}<i>Prompt ${i + 1}.0</i></td><th scope="row">${x.querySelector("h3").innerHTML}</th><td>${i === 3 ? x.querySelector("p").innerHTML.replace(...V4) : x.querySelector("p").innerHTML}</td></tr>`);
    list.outerHTML = `<div class="fx"><table class="fx-table fx-versions"><colgroup><col><col><col></colgroup><thead><tr><th scope="colgroup" colspan="3">Prompt 版本演進總表</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  } else miss.push("版本表");

  const b = fig("conversation-progression");
  if (b) put(b, `<h3 class="fx-title">Heuristic evaluation</h3><div class="fx-head"><span>Overall Summary</span>${ticks}</div>` + SCORES.map(([h, runs, notes]) => `<div class="fx-row${h === "Personality" ? " is-best" : ""}"><div class="fx-say"><h3>${h}</h3>${notes.map((n) => `<p>${n}</p>`).join("")}</div><div class="fx-runs">${runs.map((r) => (runs.length > 1 ? `<small>${r[0]}</small>` : "") + line(r)).join("")}${ticks}</div></div>`).join(""), ["fx-scores"]);
  else miss.push("折線圖");
  if (b?.querySelector("figcaption")) b.querySelector(".fx-title").after(b.querySelector("figcaption"));      // 說明緊接標題，不放在圖的最後

  const c = fig("usability-results");
  // 左欄只放文字（觀察重點寫在它的指標下面），右邊四欄只放勾
  if (c) put(c, `<h3 class="fx-title">Usability test</h3><p class="fx-key">${mark("r").replace(/role="img" aria-label="[^"]*"/, 'aria-hidden="true"')}紅勾：違反嚴重程度最高</p>${table("fx-marks", ["觀察重點", ...STAGES.map((x) => x.replace(" ", "<br>"))], MARKS.map(([h, m]) => `<tr><th scope="row">${h}${NOTES.find((n) => n[0] === h)[1].map((x) => `<span>${x}</span>`).join("")}</th>${[...m].map((k) => `<td>${mark(k)}</td>`).join("")}</tr>`))}`, []);
  else miss.push("測試結果");

  const e = fig("experience-strategy");
  if (e) put(e, `<p class="fx-goal">${GOAL}</p>${table("fx-strategy", ["Chatbot 體驗階段", "行銷漏斗對應", "心理歷程", "使用者行為焦點"], STRATEGY.map(([zh, f, m, u], i) => `<tr><th scope="row">${STAGES[i]}<span>${zh}</span></th><td data-h="行銷漏斗對應" class="fx-code">${f}</td><td data-h="心理歷程">${m}</td><td data-h="使用者行為焦點">${u}</td></tr>`))}`, []);
  else miss.push("四階段體驗策略");
  if (miss.length) console.warn("竹狐圖表找不到：", miss.join("、"));
}
