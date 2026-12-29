// 首頁共用：每一格的內容、右上角選單、聲音

const A = "assets/";

// pos：圖片裁切時的重點位置（電腦 / 手機）
// frame：下一個框放在哪裡 [左, 上, 大小]，都是佔畫面的比例（電腦 / 手機）
// tone：文字顏色。dark = 深色底配淺字
export const ROOMS = [
  {
    id: "home", group: "home", tone: "light",
    img: "exhibit/img/wall.webp", pos: ["50% 50%", "46% 50%"],
    frame: [[0.35, 0.19, 0.42], [0.24, 0.17, 0.52]],
    label: "UX Research & AI Experience Design",
    title: "Hong-Qi Lu",
  },
  {
    id: "tata", group: "work", tone: "dark",
    img: A + "tata/tata-journey-03.webp", pos: ["50% 40%", "52% 50%"],
    frame: [[0.55, 0.17, 0.32], [0.3, 0.2, 0.44]],
    label: "Local-first product",
    title: "Tata",
    line: "一座用日記長成的像素城市。",
    href: "project-tata.html", link: "看作品",
  },
  {
    id: "melu", group: "work", tone: "dark",
    img: A + "melu/melu-first-signal-poster.jpg", pos: ["50% 50%", "72% 50%"],
    frame: [[0.07, 0.13, 0.3], [0.1, 0.12, 0.42]],
    label: "AI music companion",
    title: "MELU",
    line: "會陪你聊天、放歌的森林電台。",
    href: "project-melu.html", link: "看作品",
  },
  {
    id: "kkday", group: "work", tone: "dark",
    img: A + "kkday/kkday-user-research-affinity-mapping.jpg", pos: ["50% 34%", "40% 40%"],
    frame: [[0.52, 0.2, 0.34], [0.28, 0.18, 0.46]],
    label: "User research",
    title: "KKday",
    line: "從訪談到測試，找出使用者的決策痛點。",
    href: "project-kkday.html", link: "看作品",
  },
  {
    id: "chatbot", group: "work", tone: "light",
    img: "exhibit/img/fox.webp", pos: ["72% 40%", "82% 50%"], bg: "#e7eae9",
    // 手機：圖只佔中間一段，角色才放得進來 [上, 高]
    band: [0.17, 0.58],
    frame: [[0.09, 0.17, 0.4], [0.06, 0.115, 0.34]],
    label: "Conversational AI",
    title: "Bamboo Fox Chatbot",
    line: "五個版本迭代測試，把失誤變成對話規則。",
    href: "project-bamboofox-chatbot.html", link: "看作品",
  },
  {
    id: "enigma", group: "work", tone: "dark",
    img: "exhibit/img/forest.webp", pos: ["40% 50%", "21% 50%"],
    frame: [[0.56, 0.18, 0.34], [0.58, 0.105, 0.35]],
    label: "Interactive narrative",
    title: "The Enigma of Bamboo Fox",
    line: "把校園吉祥物變成一場冒險。",
    href: "project-enigma.html", link: "看作品",
  },
  {
    id: "music", group: "music", tone: "dark",
    img: "exhibit/img/wall.webp", pos: ["50% 50%", "46% 50%"],
    frame: [[0.36, 0.2, 0.34], [0.2, 0.2, 0.46]],
    label: "Music",
    title: "森林裡的電台",
    line: "按下播放，唱片才會轉。",
    sound: true,
  },
  {
    id: "play", group: "play", tone: "dark",
    img: "exhibit/img/city.webp", pos: ["50% 50%", "50% 50%"],
    frame: [[0.58, 0.16, 0.3], [0.31, 0.14, 0.42]],
    label: "Play",
    title: "走進城市",
    line: "可以轉、可以放大，也可以寫一行字蓋一棟樓。",
    href: "project-tata.html", link: "玩玩看",
  },
  {
    id: "about", group: "about", tone: "dark",
    img: "exhibit/img/me.webp", pos: ["50% 44%", "84% 50%"],
    frame: [[0.655, 0.17, 0.29], [0.56, 0.115, 0.37]],
    label: "Based in Taiwan",
    title: "I translate observations into structure.",
    line: "從定義問題開始，找到產品該走的方向。",
    href: "about.html", link: "認識我",
  },
];

export const MENU = [
  ["work", "Work"],
  ["music", "Music"],
  ["play", "Play"],
  ["about", "About"],
];

// ── 聲音 ──────────────────────────────────────────
// 即時合成的環境音：四個和弦慢慢輪流，加上很輕的風聲。沒有用任何現成歌曲
const CHORDS = [
  [146.83, 220.0, 261.63, 329.63],
  [98.0, 196.0, 246.94, 293.66],
  [130.81, 196.0, 246.94, 329.63],
  [110.0, 164.81, 261.63, 329.63],
];

export function createSound() {
  let ctx, out, timer, step = 0, on = false;

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createGain();
    out.gain.value = 0;
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 1100;
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = 0.62;
    const back = ctx.createGain();
    back.gain.value = 0.42;
    low.connect(out);
    low.connect(delay);
    delay.connect(back);
    back.connect(delay);
    delay.connect(out);
    out.connect(ctx.destination);
    build.bus = low;

    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.985 + (Math.random() * 2 - 1) * 0.015;
      d[i] = last * Math.min(1, i / 8000, (len - i) / 8000);
    }
    const wind = ctx.createBufferSource();
    wind.buffer = buf;
    wind.loop = true;
    const wg = ctx.createGain();
    wg.gain.value = 0.5;
    wind.connect(wg).connect(low);
    wind.start();
  }

  function tone(freq, at, dur, vol, type) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = Math.random() * 8 - 4;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + dur * 0.4);
    g.gain.linearRampToValueAtTime(0, at + dur);
    o.connect(g).connect(build.bus);
    o.start(at);
    o.stop(at + dur + 0.1);
  }

  function next() {
    const t = ctx.currentTime + 0.05;
    const chord = CHORDS[step++ % CHORDS.length];
    chord.forEach((f, i) => tone(f, t + i * 0.12, 8.5, i ? 0.05 : 0.09, i ? "triangle" : "sine"));
    for (let i = 0; i < 3; i++) {
      const f = chord[1 + Math.floor(Math.random() * 3)] * 2;
      tone(f, t + 1 + i * 1.6 + Math.random(), 1.8, 0.022, "sine");
    }
  }

  return {
    get on() { return on; },
    toggle() {
      if (!ctx) build();
      on = !on;
      ctx.resume();
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(on ? 0.8 : 0, t + (on ? 1.2 : 0.5));
      clearInterval(timer);
      if (on) {
        next();
        timer = setInterval(next, 6400);
      }
      return on;
    },
  };
}

// ── 畫面上的字：名稱、選單、說明 ──────────────────────
// onJump(第幾格)：按選單或上下一格時呼叫
export function createHud({ onJump, sound }) {
  const $ = (s) => document.querySelector(s);
  const nav = $(".menu");
  const cap = $(".caption");
  let shown = -1;

  MENU.forEach(([group, text]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.dataset.group = group;
    b.addEventListener("click", () => onJump(ROOMS.findIndex((r) => r.group === group)));
    nav.append(b);
  });
  $(".brand").addEventListener("click", () => onJump(0));

  const label = cap.querySelector(".caption__label");
  const title = cap.querySelector(".caption__title");
  const line = cap.querySelector(".caption__line");
  const link = cap.querySelector(".caption__link");
  const play = cap.querySelector(".caption__play");

  play.addEventListener("click", () => {
    const on = sound.toggle();
    document.body.classList.toggle("is-playing", on);
    play.textContent = on ? "停止" : "播放";
    play.setAttribute("aria-pressed", String(on));
  });

  return {
    show(i) {
      if (i === shown) return;
      shown = i;
      const r = ROOMS[i];
      document.body.dataset.tone = r.tone;
      document.body.dataset.room = r.id;
      label.textContent = r.label;
      title.textContent = r.title;
      line.textContent = r.line || "";
      line.hidden = !r.line;
      link.hidden = !r.href;
      if (r.href) {
        link.href = r.href;
        link.firstElementChild.textContent = r.link;
      }
      play.hidden = !r.sound;
      nav.querySelectorAll("button").forEach((b) =>
        b.toggleAttribute("aria-current", b.dataset.group === r.group));
    },
    // 0 = 看不到，1 = 完全顯示
    fade(v) {
      cap.style.opacity = v;
      cap.style.transform = `translateY(${(1 - v) * 10}px)`;
      cap.classList.toggle("is-off", v < 0.5);
    },
  };
}
