// Tata 說明裡換新的圖：舊檔名 → 新檔、替代文字、圖說；text 是跟著改的句子。
// 圖和事實都由 Tata 那邊給（2026-12-29，本機最新存檔 1d8b73d）；含還沒公開的功能，只放本機，上線前要先問。
const cap = (a, b) => `<strong>${a}</strong><span>${b}</span>`;
export const TATA = {
  art: {
    "tata-lineup.png": { src: "people.webp?v=3", alt: "城裡的人：琥珀色的你，以及站長、園丁、信使、天文學家、麵包師、修船師、守燈人、詩人、裁縫、檔案員、觀星者、鄰居十二種職業的居民，還有貓咪與小狗" },
    "tata-journey-01.webp": { src: "open-1.webp?v=3", alt: "一封封蠟的信浮在空地上，琥珀色的你站在今晚的地基旁" },
    "tata-journey-03.webp": { src: "open-2.webp?v=3", alt: "鏡頭掃過整座示範城市", cap: cap("降臨", "鏡頭掃過整座城市，最後停在你身邊。") },
    "tata-journey-05.webp": { src: "open-3.webp?v=3", alt: "居民 Ash 在街上喊「嘿，這邊！」，朝你走過來" },
    "tata-journey-06.webp": { src: "open-4.webp?v=3", alt: "左下角的星星亮起，Ash 請你點一下", cap: cap("星星邀請", "「看到左下那顆星星了嗎？點一下。」教學由 Ash 自然地說出口，不在畫面上堆疊額外的操作說明。") },
    "tata-journey-07.webp": { src: "open-5.webp?v=3", alt: "羅盤打開，Ash 正在介紹上方的背包", cap: cap("羅盤課", "Ash 帶你認識羅盤：上方是背包，筆記本就在裡面；左側是檔案庫、右側是鏡子、下方是補給站，中間是名冊。") },
    "tata-journey-08.webp": { src: "open-6.webp?v=3", alt: "Ash 問你要不要現在開始寫，有兩個回答可以選" },
    "tata-objects-street.png": { src: "street.webp?v=2", alt: "街邊小物二十八款：長椅、郵筒、花圃、貓石像、路牌、望遠鏡等手繪像素小物", cap: cap("街邊小物 ×28", "每天上架三款，午夜換一批。買了就擺在城裡——花瓦特必須看得見。") },
    "tata-objects-stamps.png": { src: "stamps42.webp", narrow: "stamps42-m.webp", alt: "印章四十二款：心情、天氣、貓狗、吃的、用的和交通，像素圖蓋在一張紙上", cap: cap("印章 ×42", "筆記本裡的小儀式；連中文輸入法打出的全形冒號都要能觸發。") },
    "tata-architecture-4x.webp": { src: "arch-wide.webp?v=2", narrow: "arch-m.webp?v=3", alt: "架構圖（像素風）：你寫的每晚一頁先經過站長把守的寫入守衛，四座橋同一套規則：草稿先落地、先讀原檔比對、覆寫前存影子備份、就地寫入、寫後讀回驗證；缺欄位一律拒寫，讀不到必須拋錯。再走四條棧道去它住的島：瀏覽器內建儲存、電腦上自選的資料夾、Obsidian 資料夾、iPhone 檔案 App。沒有伺服器，每一座棧道的另一端都還是你自己的裝置。" },
    "tata-shot-01-city.webp": { src: "city-phone.webp?v=3", alt: "手機畫面：夜裡的城市，有旋轉木馬、火箭、電車和熱氣球" },
    "tata-shot-02-notebook.webp": { src: "notebook-phone.webp?v=3", alt: "手機畫面：筆記本，今天這一頁蓋了月亮、飯和貓的印章", cap: cap("筆記本", "上方是今天的資訊，下面只留給寫字；它會告訴你「再 N 字多一層樓」。") },
    "tata-shot-03-depot.webp": { src: "depot-phone.webp?v=3", alt: "手機畫面：補給站，有瓦特餘額、今晚的委託和今日限定" },
    "tata-shot-04-mirror.webp": { src: "mirror-phone.webp?v=3", alt: "手機畫面：鏡子，像試衣間一樣換衣服、帽子和頭髮" },
  },
  // 「開發第十天」那段事故不放在展場（使用者決定）；裡面屬於設計的內容接在架構圖下面
  cut: ["開發第十天"],
  arch: "<p>守衛最重要的一條是<strong>讀不到就不准寫</strong>。所有存檔都走這五步，遇到衝突就問使用者，不自己猜；這套規則另外有自動測試守著。</p>"
    + "<p>同一頁也可能在 Tata 和 Obsidian 兩邊都被改過，在電腦上共用同一份筆記的人才會遇到。兩邊都只是往後加字，Tata 會把兩段都留下；同一段字被改成兩種樣子，它就停下來問你：保留我的、用對方的，還是兩個都留。日記裡，<strong>錯合併比衝突更傷</strong>。</p>",
  text: [["；原始碼公開。", "。"]],
};
