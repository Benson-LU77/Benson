// 展場說明的精簡名單（使用者同意：四件一次精簡，只改展場）。正式作品頁不動，刪掉這裡的某一條，原文就回來。
// 每一段用左上的小標（case-label）找。drop：整段不放；cut：段內拿掉的元素；say：[原句開頭, 換成的短句]，短句空白＝整句拿掉；swap：整塊換成一段字；add：[接在哪個元素後面, 補的一段]。
// move：[從哪段, 哪個元素, 搬到哪段最後]；after：[哪段, 搬到哪段後面]，照順序一條一條搬。
// 短句只從原文縮，不加新的事實。
const TRIM = {
  "project-melu": {
    drop: ["Design Decisions", "Testing & Iteration", "Next Steps"],
    after: [["Conversational Design", "Character & Worldbuilding"]],
    in: {
      "Project Overview": { say: [
        ["MELU 是一個森林電台風格", "使用者透過與外星播音員「梅露」對話，把當下的心情換成一段貼近此刻狀態的音樂訊號：先被聽見、被理解，再收到那段適合此刻的旋律。"],
        ["這是我個人獨立開發的專案", ""],
        ["這是一個個人規模", "這是我個人獨立開發、已上線並持續演進的產品。從角色設計、美術方向，到對話腳本與技術整合，都由我一手包辦。"],
      ] },
      "Why MELU": { say: [["我想做的，是在按下播放之前", "我想做的，是在按下播放之前，先有一個被理解、被陪伴的片刻，而不只是一則演算法推薦。"]] },
      "Design Challenge": { say: [
        ["MELU 不是醫療產品", "MELU 不是醫療產品，也刻意避免把自己定位為「音樂治療」。這條界線既是倫理考量，也是設計挑戰：對話要溫暖同理，但不做出承諾，也不誘導情緒回答；角色要具體、可記憶，但不蓋過體驗；生成的內容要始終待在可信的範圍裡。"],
        ["這三道題最後收斂", ""],
      ] },
      "Concept": { say: [
        ["這個框架把", "這個框架把「被 AI 回應」轉化為「接收到一段為你調頻的訊號」，多了一層溫柔的距離感與儀式感。MELU = Melo（旋律）+ Lux（光）。"],
        ["世界觀，影像化", ""],
        ["MELU — The First Signal", "<strong>MELU — The First Signal</strong><span>43 秒起源短片。我寫好分鏡後用 AI 影像工具分段生成，再讓每段接續前一段的最後一格以維持連戲，最後手動剪接。</span>"],
      ] },
      "Character & Worldbuilding": { say: [["這個區別很重要", "她會觀察、會安靜、有自己的節奏，而不是隨時待命、過度殷勤的助理。「陪伴而非治療」這條界線，也因此自然成立。"]] },
      "Experience": { cut: [".interaction-loop"], say: [
        ["首頁是一個沉浸式的森林電台場景", "點下「接收訊號」，會觸發一段連接儀式（CONNECTING TO MELU FM 77.7 → SIGNAL STABLE → MELU ON AIR），像在調頻電台，而不是單純導覽網頁。"],
        ["首頁是一個沉浸式的森林場景", "首頁是一座沉浸式的森林，不直接落在功能介面上。"],
        ["與梅露聊聊當下狀態", "對話和播放器放在同一頁。"],
        ["先聊心情，再收到歌", "出現危機語句時，求助資源優先。"],
        ["實際操作，是這樣六步", ""],
      ] },
      "Features": { say: [
        ["黑膠與唱臂放針儀式", "親手把唱針放下，音樂才響起。"],
        ["現在播放／接下來", "可拖曳排序、隨機、立即播放或排到下一首。"],
        ["先接住情緒、再自然承接", "夜間的對話畫面。"],
        ["輕量的心情簽到時間軸", "輕量的心情簽到時間軸，綁定 email 後可以跨裝置找回。"],
        ["先存在自己的裝置，再備份到雲端", "雲端出狀況時，本機的紀錄還在；兩台裝置都改過，就合併兩邊。"],
      ] },
      "Visual System": { cut: [".melu-note", "figcaption span"], say: [["夜間模式以分層的深色森林", "夜間是深色森林與月光冷調，點綴薄荷般的「訊號綠」；日間是淡藍天空與暖奶油色的晨光，被設計成「另一個時刻」，而不是把夜晚調亮。兩種模式的文字對比都通過無障礙標準（WCAG AA）。"]] },
      "Conversational Design": { say: [
        ["MELU 的對話設計遵循", "不用暗示性的問題誘導使用者的情緒回答，也不越界成為治療或診斷角色。"],
        ["同一個梅露，有兩種說話溫度", "同一個梅露，有兩種說話溫度。「溫柔傾聽」先接住你，慢慢聽你說；「毒舌損友」會中英夾雜、直接吐槽你，但每次都站在你這邊，發現你真的低落時，也會收起玩笑。"],
        ["但無論切到哪一個頻率", "但無論切到哪一個頻率，安全守則完全不變：<strong>語氣是使用者可以調的，安全不是</strong>。"],
        ["安全網做了三層", "安全網做了三層：伺服器偵測到危機語句時，不會把訊息交給模型，直接回覆求助資源；客戶端關鍵詞獨立把關，就算連線出錯也會顯示；角色設定則要求梅露停止推薦、優先給求助資源。浮現的是台灣在地的求助專線。"],
      ] },
      "Under the Hood": { add: [['.melu-diagram:has(img[src*="music-pipeline"])', "<p>「新歌」也不讓 AI 憑印象說：伺服器會提供今天日期和發行日，一年內才算新。</p>"]], cut: [".melu-diagram figcaption", ".limitation-list", ".melu-techstack"], say: [
        ["畫面、後端、資料與部署", "畫面、後端、資料與部署都由我一個人完成。訊息先送到 MELU 的伺服器，檢查過才交給 Claude；音樂由瀏覽器直接向 Apple Music 播放，個人紀錄則備份到 Supabase。"],
        ["能不能播出聲音", "授權後可以聽完整首歌；沒授權時退成三十秒試聽；連試聽都沒有的舊曲目，介面會直說「暫時沒有音源」並自動跳下一首，不假裝能播。"],
      ] },
      "Mobile & Launch": { say: [
        ["多數人聽音樂是在手機上", "手機版不是把桌機縮小，而是重新排過：聊天貼在畫面底部，讓拇指最容易搆到的位置留給最常用的動作；播放佇列從底部滑上來，可以半開，也可以拖到全開。"],
        ["手機版首頁", "加到主畫面後沒有瀏覽器外框。"],
        ["迷你播放列置頂", "單手就能完成從聊天到播放的整段流程。"],
      ] },
      "Reflection": { say: [
        ["從「能跑的原型」", "從「能跑的原型」到「有人真的在用的產品」，中間隔的不是更多功能，而是一堆我原本沒想到的問題。這些都不是在 Figma 裡看得出來的，只有把它當真的產品用，問題才會自己浮出來。"],
        ["也因為這樣", "讓 AI 可信，靠的不是把提示詞寫得更漂亮，而是從架構上拿掉它出錯的空間；讓產品有陪伴感，靠的也不是加更多動畫，而是知道哪裡該留白。"],
      ] },
    },
  },

  "project-tata": {
    drop: ["Product Rules"],
    in: {
      "Project Overview": { say: [
        ["這是我第二個從概念", ""],
        ["這是一個人規模", "這是一個人規模、已上線並持續演進的產品。我負責產品概念、世界觀與角色、遊戲機制、UX 文案和像素美術方向，也拍板並驗收每一次架構決策。"],
      ] },
      "Reflection": { say: [["做 MELU 時我學到", "使用者的字只在他的裝置上，App 自己就是最後一道防線。"],
        ["另一件事是關於克制", "另一件事是關於克制。三個顏色、不放說明文——每一次減法，產品的輪廓就清楚一點。三週半從第一行程式到送審，靠的不是做得多，而是很早就知道什麼不做。"]] },
    },
  },

  "project-kkday": {
    drop: ["Outcome"],
    after: [["Research Framework", "Project Overview"]],
    in: {
      "Project Overview": { say: [
        ["本專案為課程團隊研究", "本專案為課程團隊研究，聚焦於 KKday 網頁版的旅遊商品搜尋、比較與預訂流程，分析資訊呈現、篩選邏輯、價格判斷與平台信任如何影響旅客的決策過程。"],
        ["團隊依序進行使用者訪談", ""],
      ] },
      "Project Timeline": { say: [["研究依序從使用者情境理解", "每一階段的結果，都作為下一階段研究範圍與任務設計的依據。"]] },
      "Research Framework": { cut: ["article p", ".research-methods-label", ".role-state-grid"], say: [["本研究以兩項核心問題", ""]] },
      "Interaction Map": { say: [["在進行後續評估前", "團隊先整理從首頁到付款前確認的主要路徑，辨識重要接觸點、決策節點與可能中斷的位置。"]] },
      "User Research": { cut: [".affinity-mapping-content"], say: [["團隊招募近期曾使用", "團隊招募近期曾使用線上旅遊平台的參與者，進行半結構式訪談與操作觀察。"]] },
      "Comparative Analysis": { say: [["團隊以 KKday 的核心購買流程", "團隊以 KKday 的核心購買流程為基礎，比較旅遊電商、旅行社、旅遊內容平台與售票系統。"]] },
      "Survey": { say: [["問卷以近一年曾使用", "問卷以近一年曾使用 KKday 的旅遊消費者為對象，蒐集旅遊個性、平台使用經驗與介面評價，並以 Pearson 相關分析檢視彼此的關係。"]] },
      "Heuristic Evaluation": { cut: [".evaluation-paths"] },
      "Usability Testing": { cut: [".test-process"], swap: [".limitation-list", '<div class="contribution-note"><p class="meta-label">Usability Test Findings</p><p>3／5 位無法立即辨識愛心圖示代表收藏，4／5 位遇到預算難以設定、返回後條件消失等問題；「同訂購人」也不會即時帶入旅客資料。</p></div>'], say: [
        ["Usability Test Findings", ""],
        ["團隊以主持式易用性測試", "團隊以主持式易用性測試搭配 Think-Aloud Protocol，觀察初次使用 KKday 的參與者完成五個任務：搜尋並收藏日本 eSIM、挑選符合預算的大阪活動、完成一日遊付款前流程、尋找取消訂單入口，以及選擇符合需求的機場接送。"],
        ["測試過程透過 OBS", ""],
        ["Task Scenarios", ""],
        ["正式測試前，團隊先進行", "正式測試前，團隊先進行一輪 Pilot Test 並調整任務，避免任務設定本身影響正式測試結果。"],
        ["五位正式參與者的平均", "五位正式參與者的平均 SUS 分數為 65.5，略低於常用參考基準 68。功能可見性、篩選控制、搜尋一致性與旅客資料處理，仍會降低初次使用者的整體易用性感受。"],
      ] },
      "Integrated Findings": { say: [
        ["團隊交叉比較", "團隊交叉比較 Heuristic Evaluation、Usability Testing 與前期使用者研究結果，整理出七項介面問題。"],
        ["使用者勾選篩選條件後", "勾選後頁面立即更新並跳回頂端，必須反覆返回下方篩選區。"],
        ["使用者進入購物車後", "無法直接調整日期、人數或方案，必須回到商品頁重新選擇。"],
        ["使用者點擊確認付款前", "缺少集中呈現金額、付款方式、取消政策與預訂資訊的確認層。"],
        ["使用者從不同搜尋入口", "不同入口的呈現邏輯、結果數量與可用篩選器並不一致。"],
        ["商品頁雖提供完整資訊", "商品標題同時包含多個地點、景點與行程關鍵字，不容易辨識主要出發地與核心行程。"],
        ["使用者在付款流程返回", "返回上一頁後，先前填寫的資料或付款選擇未被完整保留，必須重新輸入。"],
        ["首頁熱門城市的圖片", "城市圖片看起來像可點擊的卡片，實際上必須點擊特定文字或標籤才能進入。"],
      ] },
      "Design Recommendations": { say: [
        ["改善建議聚焦於", ""],
        ["將篩選操作集中於", "將篩選集中在穩定的面板，讓使用者連續設定多個條件，並以結果數回饋取代整頁跳動。"],
        ["在購物車商品卡片中", "在商品卡片中直接調整日期、人數、方案與旅客類型。"],
        ["在付款前集中呈現", "集中呈現金額、付款方式、取消政策與預訂資訊，並可返回修改。"],
        ["相似搜尋入口應維持", "維持一致的結果頁架構，並清楚標示搜尋範圍、分類與套用條件。"],
        ["將主要出發地、核心景點", "將主要出發地、核心景點與方案差異提前。"],
      ] },
      "Limitations": { swap: [".limitation-list", "<p>正式易用性測試僅納入 5 位參與者，且多數為年輕使用者與學生族群，不宜直接外推至所有 KKday 使用者。研究無法取得 KKday 內部數據，改善建議也尚未透過新版 Prototype 驗證；評估反映的是研究期間的網頁版。</p>"] },
      "Reflection": { say: [
        ["這是我第一次在團隊專案", "這是我第一次在團隊專案中完整參與涵蓋多種研究方法的 UX Research 流程。最大的挑戰不只是找出問題，而是與團隊共同判斷不同方法所發現的問題，是否指向相同的使用者需求與介面阻力。"],
        ["團隊先透過 Heuristic", ""],
        ["若專案持續發展", "若專案持續發展，我會建議團隊將主要改善方向製作成可操作 Prototype，進行下一輪測試。"],
      ] },
    },
  },

  "project-bamboofox-chatbot": {
    drop: ["Solution Summary", "Representative Iterations"],
    move: [["Representative Iterations", ".iteration-overview", "Prompt Evolution"]],
    after: [["Persona & Customer Journey", "Project Overview"], ["Limitations", "Refined Interaction"]],
    in: {
      "Project Overview": { say: [["研究聚焦於資訊取得", "透過使用者測試與五輪 Prompt 迭代，逐步調整 Chatbot 的知識來源、語氣設定與對話邏輯。"]] },
      "Experience Strategy": { cut: [".strategy-tags"] },
      "Research Setup": { cut: [".research-flow"] },
      "Persona & Customer Journey": { say: [
        ["透過訪談與操作觀察", "透過訪談與操作觀察，整理主動型與被動型球迷在參與動機、資訊搜尋、賽事關注與行動意願上的差異。"],
        ["主動搜尋賽事資訊", "主動搜尋賽事資訊，具有較高的現場參與與分享意願。"],
        ["對賽事具基本認知", "較少主動搜尋資訊，需要更清楚的背景說明與參與引導。"],
        ["依認知、興趣、考慮", "依認知、興趣、考慮、行動與分享五個階段整理。"],
      ] },
      "Prompt Evolution": { cut: [".issue-response-table"] },
      "Representative Iterations": { say: [
        ["五輪 Prompt 迭代的整體評估", "各項對話品質指標在五個版本中的變化。"],
      ] },
      "Results": { cut: [".results-grid > div:last-child li:nth-child(n+3)"], say: [["五個測試版本的 CUQ", ""]] },
      "Refined Interaction": { say: [
        ["測試後的介面透過", "測試後的介面透過明確入口選擇、預設問題與開場介紹，降低開始互動時的不確定感。"],
        ["先讓使用者選擇內容範圍", "先讓使用者選擇內容範圍。"],
        ["以預設問題呈現", "以預設問題呈現可詢問的內容。"],
        ["角色自我介紹說明", "角色自我介紹，說明服務範圍與下一步。"],
      ] },
      "Mobile App": { say: [
        ["除了對話邏輯與 Prompt", "團隊也將 Chatbot 設計為手機 App 形式，並以小工具形式整合於 NYCU AR Map 中上線。"],
        ["這組介面呈現了", ""],
        ["以竹狐角色、賽事識別", "以竹狐角色與開始對話按鈕建立明確入口。"],
        ["透過預設問題、輸入欄", "透過預設問題，降低首次提問的不確定感。"],
        ["將賽事資訊、官方連結", "整合賽事資訊、官方連結與問題回報。"],
      ] },
      "Limitations": { say: [
        ["測試階段發現", "部分問題屬於前端與系統層限制，無法單靠 Prompt 改善，包括 Loading feedback、Enter 送出、對話記憶與訊息滑動。"],
        ["這些問題最終在", "這些問題最終在 NYCU AR Map 的 App 版本中，透過介面與系統層的開發一併處理。"],
      ] },
      "Reflection": { say: [["Prompt 可以改善內容", ""]] },
    },
  },

  "project-enigma": {
    drop: ["Outcome", "Development Process"],
    after: [["Interaction Framework", "Experience Concept"], ["Battle Progression", "Character System"]],
    in: {
      "Project Overview": { say: [["專案透過世界觀建立", ""]] },
      "Design Challenge": { say: [["因此，專案不只替竹狐", ""]] },
      "Experience Concept": { say: [["玩家在現實校園中", "玩家依照 AR 導航前往指定點位，並透過竹印進入由互動對話所構成的「語者之域」。"]] },
      "Narrative World": { say: [["玩家在土地公的引導下", "玩家在土地公的引導下尋找石鏡、月石與珍珠，解除封印並面對外在敵人與內在陰影。"]] },
      "Character System": { say: [["每個角色不只負責", "每個角色不只負責推動情節，也對應竹狐成長過程中的不同命題。"]] },
      "Prototype Experience": { cut: ["figcaption span"], say: [["Prototype 先處理", "Prototype 先處理玩家最需要理解的三件事：這是什麼故事、如何開始，以及 AR 與互動敘事如何配合。"]] },
      "Battle Progression": { cut: ["figcaption p"], say: [["戰鬥並非只用來", ""]] },
      "Limitations": { cut: [".limitation-list"] },
      "Reflection": { say: [["未來若持續發展", "未來若持續發展，我會優先縮短單次任務長度，並將進度、地點與操作提示整合至同一介面。"]] },
      "Project Video": { say: [["影片呈現《竹狐未解之謎》", ""]] },
    },
  },
};

const flat = (x) => x.textContent.replace(/\s+/g, " ").trim();

export function trim(doc, url) {
  const plan = TRIM[(String(url).match(/project-[a-z-]+/) || [])[0]]; if (!plan) return;
  const miss = [], secs = [...doc.querySelectorAll("section")].map((s) => [s.querySelector(".case-label") ? flat(s.querySelector(".case-label")) : "", s]);
  const find = (name) => { const s = secs.find(([n]) => n === name); if (!s) miss.push(name); return s?.[1]; };
  for (const [name, r] of Object.entries(plan.in)) {
    const s = find(name); if (!s) continue;
    for (const c of r.cut || []) { const l = s.querySelectorAll(c); if (!l.length) miss.push(`${name}｜${c}`); l.forEach((x) => x.remove()); }
    for (const [c, h] of r.add || []) { const x = s.querySelector(c); if (x) x.insertAdjacentHTML("afterend", h); else miss.push(`${name}｜${c}`); }
    if (r.swap) { const x = s.querySelector(r.swap[0]); if (x) x.outerHTML = r.swap[1]; else miss.push(`${name}｜${r.swap[0]}`); }
    for (const [a, b] of r.say || []) {
      const x = [...s.querySelectorAll("p, figcaption, figcaption span")].find((e) => !e.dataset.said && flat(e).startsWith(a));
      if (!x) { miss.push(`${name}｜${a}`); continue; }
      if (b) { x.innerHTML = b; x.dataset.said = 1; } else x.remove();
    }
  }
  for (const [a, c, b] of plan.move || []) { const x = find(a)?.querySelector(c), to = find(b)?.querySelector(".wrap"); if (x && to) to.append(x); else miss.push(`${a}｜${c}`); }
  for (const [a, b] of plan.after || []) { const x = find(a), y = find(b); if (x && y) y.after(x); }
  for (const d of plan.drop || []) find(d)?.remove();
  if (miss.length) console.warn("精簡名單找不到：", miss.join("、"));       // 正式頁改過字，名單要跟著更新
}
