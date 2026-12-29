// 作品旁的說明牌：點一下，在原地放大成可以往下讀的說明文。
// 內容直接讀正式作品頁的原文，不另外抄一份；那邊改字，這裡就跟著改。
import { TATA } from "./tata/fresh.js?v=15";
import { trim } from "./trim.js?v=9";
import { foxCharts } from "./fox/charts.js?v=13";
import { kkdayTimeline } from "./kkday-timeline.js?v=4";
const el = (tag, cls = "", text = "") => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
const KEEP = "section.at-glance, section.case-section, section.about-thinking, section.about-practice, section.about-background, section.about-resume-cta, .contact-list__items";
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const UP = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M10 17V3.5M4.5 9L10 3.5L15.5 9" stroke="currentColor" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3.5 3.5l13 13M16.5 3.5l-13 13" stroke="currentColor" stroke-width="1.2" fill="none" stroke-linecap="round"/></svg>';

export function createReader({ tag, onOpen, onClose, onNext, onEnter }) {
  const root = el("section", "read"), page = el("article", "read__page"), head = el("header", "read__head"), body = el("div", "read__body"), foot = el("footer", "read__foot");
  const shut = el("button", "read__shut"); shut.type = "button"; shut.innerHTML = CROSS; shut.setAttribute("aria-label", "關閉說明"); shut.hidden = true;
  const up = el("button", "read__up"); up.type = "button"; up.innerHTML = UP; up.setAttribute("aria-label", "回到最上面"); up.title = "回到最上面";
  root.tabIndex = -1; root.hidden = true; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "false");
  page.append(head, body, foot); root.append(page); document.body.append(root, shut, up);
  let room = null, moving = null, fading = null, from = null, pushed = false;

  // ── 取原文 ──
  const cache = new Map(), base = (u) => new URL(u, location.href);
  const load = (urls) => {
    const key = urls.join();
    if (!cache.has(key)) cache.set(key, Promise.all(urls.map((u) => fetch(u, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((t) => parts(t, base(u), /project-tata/.test(u))))).then((a) => a.flat()).catch((e) => { cache.delete(key); throw e; }));
    return cache.get(key);
  };
  // Tata：正式作品頁還是舊圖，這裡換成現在的畫面和說明（名單在 tata/fresh.js）
  function refresh(doc) {
    doc.querySelector(".tata-cta__btn--ghost")?.remove();       // Source on GitHub 不放
    for (const img of doc.querySelectorAll("img")) {
      const n = TATA.art[(img.getAttribute("src") || "").split("/").pop().split("?")[0]]; if (!n) continue;
      const cap = img.closest("figure")?.querySelector("figcaption");
      img.setAttribute("src", new URL(`./tata/${(innerWidth < 700 && n.narrow) || n.src}`, import.meta.url).href); if (n.alt) img.alt = n.alt;       // narrow：手機用的直式版
      if (cap && n.cap) cap.innerHTML = n.cap;
    }
    // 事故那段整段拿掉，守衛的規則接到架構圖下面
    doc.querySelector(".tata-arch")?.insertAdjacentHTML("afterend", TATA.arch);
    for (const h of doc.querySelectorAll("section h2")) if (TATA.cut.some((c) => h.textContent.includes(c))) h.closest("section").remove();
    for (const x of doc.querySelectorAll("p, h2, h3, figcaption, span")) for (const [a, b] of TATA.text) if (x.innerHTML.includes(a)) x.innerHTML = x.innerHTML.replace(a, b);
  }
  // 換行時「·」「+」留在上一行行尾；破折號畫成一整條，不靠字型（英文字型的橫線較短，兩個會斷開）
  function tidy(s) {
    const walk = s.ownerDocument.createTreeWalker(s, NodeFilter.SHOW_TEXT), all = [];
    while (walk.nextNode()) if (!walk.currentNode.parentElement.closest("script, style, svg")) all.push(walk.currentNode);
    for (const t of all) {
      if (/\s[·+]\s/.test(t.data)) t.data = t.data.replace(/\s+([·+])(?=\s)/g, "\u00a0$1").replace(/(\w)-(?=\w)/g, "$1-\u2060");       // AI-Native 不從連字號拆開
      for (let n = t, i; (i = n.data.indexOf("——")) >= 0;) { const d = n.splitText(i); n = d.splitText(2); const x = s.ownerDocument.createElement("x-dash"); d.replaceWith(x); x.append(d); }
    }
  }
  function parts(text, url, fresh) {
    const doc = new DOMParser().parseFromString(text, "text/html");
    if (fresh) refresh(doc);
    if (/bamboofox-chatbot/.test(url)) foxCharts(doc);
    if (/project-kkday/.test(url)) kkdayTimeline(doc);
    trim(doc, url);
    return [...doc.querySelectorAll(KEEP)].map((s) => {
      s.querySelectorAll("script, style, .skip-link").forEach((x) => x.remove());
      for (const x of [s, ...s.querySelectorAll("*")]) {
        x.removeAttribute("style"); x.removeAttribute("id");
        for (const a of ["src", "href", "poster"]) if (x.getAttribute(a) && !x.getAttribute(a).startsWith("#")) x.setAttribute(a, new URL(x.getAttribute(a), url).href);
        x.removeAttribute("srcset");
        if (x.tagName === "A") { x.target = "_blank"; x.rel = "noopener"; }
        if (x.tagName === "IMG") { x.loading = "lazy"; x.decoding = "async"; }
        if (x.tagName === "IFRAME") x.loading = "lazy";
        if (x.tagName === "VIDEO") { x.preload = "none"; x.removeAttribute("autoplay"); }
      }
      tidy(s);
      return s.outerHTML;
    });
  }

  // ── 排進牆上 ──
  const seen = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("on"); seen.unobserve(e.target); } }), { root, rootMargin: "0px 0px -8% 0px" });
  async function fill(r) {
    body.replaceChildren(); foot.replaceChildren();
    let html; try { html = await load(r.read); } catch { html = null; }
    if (room !== r) return;
    if (!html) { const p = el("p", "read__lost", "說明文現在讀不到，"), a = el("a", "", "直接看作品頁"); a.href = r.read[0]; p.append(a); body.append(p); return; }
    body.innerHTML = html.join("");
    const line = (r.line || "").replace(/。$/, "");
    body.querySelectorAll("h2").forEach((h) => { if (h.textContent.trim() === line) h.remove(); });          // 上面已經有同一句了
    body.querySelectorAll("section, section > .wrap > *, .contact-list__items").forEach((x) => { if (x.matches("section")) return; x.classList.add("rise"); if (body.firstElementChild.contains(x)) requestAnimationFrame(() => requestAnimationFrame(() => x.classList.add("on"))); else seen.observe(x); });
    body.querySelectorAll("figure img, .character-card img").forEach((x) => { const b = x; b.tabIndex = 0; b.setAttribute("role", "button"); b.setAttribute("aria-label", `放大圖片：${x.alt || ""}`); });
    const box = body.querySelector("[data-crate]"); if (box) import("./crate.js?v=7").then((m) => { if (box.isConnected) m.crate(box, root); });
    if (r.only) return;
    const go = el("p", "read__go");
    if (r.enter && ![...body.querySelectorAll("a")].some((x) => x.host.replace(/^www\./, "") === new URL(r.href).host.replace(/^www\./, ""))) { const a = el("a", "", r.link); a.href = r.href; a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); onEnter(); }); go.append(a); }
    const n = el("button", "", r.id === "about" ? "Contact" : "看下一件"); n.type = "button"; n.addEventListener("click", onNext); go.append(n); foot.append(go);
  }

  // ── 放大、收回：從說明牌原本的位置長出來 ──
  const place = () => { const a = tag.querySelector(".tag__title").getBoundingClientRect(), b = head.firstElementChild.getBoundingClientRect(), fs = (x) => parseFloat(getComputedStyle(x).fontSize);
    const x = document.body.classList.contains("is-below") ? a.left + a.width / 2 - b.left - b.width / 2 : a.left - b.left;      // 直式：兩邊都置中，沿著中線放大
    return `translate(${x.toFixed(1)}px, ${(a.top - b.top).toFixed(1)}px) scale(${(fs(tag.querySelector(".tag__title")) / fs(head.firstElementChild)).toFixed(4)})`; };
  const ease = "cubic-bezier(.22, .8, .24, 1)";
  function open(r, { push = true, instant = false } = {}) {
    if (room || !r?.read) return false;
    room = r; from = document.activeElement;
    head.replaceChildren(el("h1", "", r.only ? r.title : tag.querySelector(".tag__title").textContent), el("p", "read__kind", r.only ? r.kind : tag.querySelector(".tag__kind").textContent), el("p", "read__line", (r.line || "").replace(/。$/, "")));
    root.setAttribute("aria-label", r.only ? r.title : `${r.title} 的說明`);
    root.hidden = shut.hidden = false; root.scrollTop = 0; veil();
    moving?.cancel(); fading?.cancel();
    // 一行放不下，就在標點的地方斷開，標點收掉
    const l = head.lastElementChild; if (l.offsetHeight > parseFloat(getComputedStyle(l).lineHeight) * 1.5 && /[，、]/.test(l.textContent)) l.replaceChildren(...l.textContent.split(/[，、]/).flatMap((t, i) => (i ? [el("br"), t] : [t])));
    if (!calm.matches && !instant) moving = head.animate([{ transform: place(), opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: "none", opacity: 1 }], { duration: 1100, easing: ease });
    document.body.classList.add("is-reading"); onOpen();
    fill(r);
    pushed = push; if (push) history.pushState({ read: r.id }, "", r.url || `#${r.id}/read`);
    root.focus({ preventScroll: true });
    return true;
  }
  function close({ back = true, quick = false } = {}) {
    if (!room) return;
    const r = room; room = null; look.close(true);
    document.body.classList.remove("is-reading"); shut.hidden = true;
    const done = () => { if (!room) { root.hidden = true; body.replaceChildren(); foot.replaceChildren(); } };
    moving?.cancel();
    if (calm.matches) done();
    else if (quick) { fading = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: "ease-out", fill: "forwards" }); fading.onfinish = () => { done(); fading.cancel(); }; }      // 往下一件走：字跟著淡掉，不會一下子不見
    else if (root.scrollTop < innerHeight * 0.5) { moving = head.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: 0.45 }, { transform: place(), opacity: 0 }], { duration: 620, easing: "cubic-bezier(.5, 0, .2, 1)", fill: "forwards" }); moving.onfinish = () => { done(); moving?.cancel(); }; }
    else setTimeout(done, 420);
    if (!back && pushed) history.replaceState(null, "", r.back || "#" + r.id);
    if (back) { if (pushed) history.back(); else history.replaceState(null, "", r.back || "#" + r.id); }
    pushed = false; onClose(quick);
    if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true });
  }
  addEventListener("popstate", () => { if (room && !location.hash.endsWith("/read") && location.hash !== room.url) { pushed = false; close({ back: false }); } });
  shut.addEventListener("click", () => close());
  // 直式：文字往上捲，作品就慢慢暗下去，讓字好讀
  const veil = () => { document.body.style.setProperty("--deep", Math.min(1, root.scrollTop / (innerHeight * 0.3)).toFixed(3)); document.body.classList.toggle("is-far", root.scrollTop > innerHeight); };
  up.addEventListener("click", () => { root.focus({ preventScroll: true }); root.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" }); });
  root.addEventListener("scroll", veil, { passive: true });
  // 停在最底、再往下滑一次，就走到下一件。滑下來的餘勁不算：要停過，手勢從底部重新開始才算
  const atEnd = () => root.scrollTop + root.clientHeight >= root.scrollHeight - 3, onward = () => { if (room && atEnd()) foot.querySelector("button")?.click(); };
  let sum = 0, last = 0, fresh = false, finger = null;
  function push(d) {
    const t = performance.now(), gap = t - last; last = t;
    if (d <= 0 || !atEnd()) { sum = 0; fresh = false; return; }
    if (gap > 180) fresh = true; if (gap > 1200) sum = 0;
    if (fresh && (sum += d) > 150) { sum = 0; fresh = false; onward(); }
  }
  root.addEventListener("wheel", (e) => { if (!e.ctrlKey) push(e.deltaY); }, { passive: true });
  root.addEventListener("touchstart", (e) => { finger = e.touches.length === 1 && atEnd() ? e.touches[0].clientY : null; }, { passive: true });
  root.addEventListener("touchend", (e) => { if (finger !== null && !e.touches.length && finger - e.changedTouches[0].clientY > 80) onward(); finger = null; }, { passive: true });
  root.addEventListener("click", (e) => {
    const img = e.target.closest("figure img, .character-card img"); if (img) return look.open(img);
    if (e.target === root || e.target === page) { const b = body.getBoundingClientRect(), h = head.getBoundingClientRect(); if (e.clientY < h.top || e.clientX < b.left - 24) close(); }       // 點作品那一側也能收回
  });
  addEventListener("keydown", (e) => {
    if (!room) return;
    if (e.key === "Escape") { e.preventDefault(); look.on ? look.close() : close(); }
    else if (e.key === "Enter" && e.target.matches?.(".read img")) look.open(e.target);
  });

  // ── 圖片點一下放大 ──
  const look = (() => {
    const box = el("div", "look"), hold = el("div", "look__hold"), big = el("img"), x = el("button", "read__shut look__shut"); x.type = "button"; x.innerHTML = CROSS; x.setAttribute("aria-label", "關閉圖片");
    box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "放大的圖片"); hold.append(big); box.append(hold, x); document.body.append(box);
    let src = null, run = null;
    const start = () => { const a = src.getBoundingClientRect(), b = big.getBoundingClientRect(); return `translate(${(a.left + a.width / 2 - b.left - b.width / 2).toFixed(1)}px, ${(a.top + a.height / 2 - b.top - b.height / 2).toFixed(1)}px) scale(${(a.width / b.width).toFixed(4)})`; };
    const api = {
      on: false,
      open(img) {
        if (!img.naturalWidth) return;
        src = img; api.on = true; big.src = img.currentSrc || img.src; const cased = img.matches(".melu-phones img, .mobile-screen img"); big.classList.toggle("is-cased", cased); big.alt = img.alt; box.hidden = false;
        const as = img.naturalWidth / img.naturalHeight, w = innerWidth, h = innerHeight, m = w < 700 ? 16 : 64, long = w < 700 && as > 1.25;       // 手機看橫的圖：放到讀得清楚，左右滑著看
        const tall = as < 0.4 && w < 700;       // 很長的直式圖：用滿寬，上下滑著看
        const s = tall ? { h: (w - m * 2) / as } : long ? { h: Math.min(h * 0.62, (w * 2.4) / as) } : { h: Math.min(h - m * 2 - (w < 700 ? 56 : 0), (w - m * 2) / as) };
        box.classList.toggle("is-tall", !!tall); hold.scrollTop = 0;
        hold.style.paddingTop = tall ? "64px" : !long && w < 700 && (h - s.h) / 2 < 72 ? "56px" : "";       // 手機上直的圖：上面留一列給叉叉
        big.style.height = s.h + "px"; big.style.width = s.h * as + "px"; big.style.setProperty("--case", (s.h * as * 0.028).toFixed(1) + "px"); hold.scrollLeft = 0;
        run?.cancel(); if (!calm.matches) { box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 }); run = big.animate([{ transform: start() }, { transform: "none" }], { duration: 620, easing: ease }); }
        x.focus({ preventScroll: true });
      },
      close(now) {
        if (!api.on) return; api.on = false;
        const end = () => { if (!api.on) box.hidden = true; };
        if (now || calm.matches) return end();
        run = big.animate([{ transform: "none" }, { transform: start() }], { duration: 420, easing: "cubic-bezier(.5, 0, .2, 1)", fill: "forwards" }); const f = box.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 440 }); f.onfinish = () => { end(); run?.cancel(); };
        src?.focus?.({ preventScroll: true });
      },
    };
    let at = 0; const now = () => hold.scrollLeft + hold.scrollTop; box.addEventListener("pointerdown", () => { at = now(); });
    box.addEventListener("click", () => { if (Math.abs(now() - at) < 6) api.close(); });
    return api;
  })();

  return { open, close, warm: (r) => { if (r?.read) load(r.read).catch(() => {}); }, scroll: (d) => { root.scrollTop += d; push(d); }, get on() { return room ? room.id : ""; } };
}
