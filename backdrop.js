// 首頁的精細背景
// 用著色器即時畫出「絲光／水光」般的細緻明暗，加上以螢幕實際像素計算的細顆粒，
// 避免大面積漸層出現色階斷層。
//
// 分兩段畫，省顯示卡運算：
//   1. 光影：流動的明暗很柔和，用低解析度算就夠（運算量最重的部分）
//   2. 合成：用螢幕原生解析度把光影放大，再疊上打光、暗角與細顆粒（很輕）
//
// 成功啟用時會在 <html> 加上 has-fine-backdrop，style.css 依此隱藏原本的
// #siteWaterCanvas，water-hero.js 也會停止繪製它。
// 瀏覽器不支援 WebGL、或只能用軟體模擬時什麼都不做，頁面維持原本的背景。
//
// 必須放在 water-hero.js 之前載入。
(() => {
  const root = document.documentElement;
  const layer = document.querySelector(".site-water-layer");
  if (!layer) return;

  // 光影那一段最多算這麼多個像素；再大的螢幕也不會更耗效能
  const FIELD_PIXELS = 600000;

  const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

  const HASH = `
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`;

  // 第一段：流動的光影（低解析度）。輸出 r = 明暗、g = 光紋
  const FIELD_FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uScroll;
${HASH}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y; // 以畫面高度為單位、置中
  float t = uTime * 0.035;

  // 往下捲動時整片光影緩慢上移，游標只帶一點點視差
  vec2 q = p * 1.15 + vec2(0.0, uScroll * 1.5) + uPointer * 0.05;

  // 用雜訊扭曲座標，得到像液體或絲綢的流動皺褶
  vec2 w = vec2(
    fbm(q + vec2(t, -t * 0.7)),
    fbm(q + vec2(4.7 - t * 0.6, 1.9 + t))
  );
  float f = fbm(q + 1.9 * w);

  // 細緻的光紋：在明暗交界處出現的細亮線，像水面的焦散
  float ridge = 1.0 - abs(2.0 * fbm(q * 1.7 + 2.4 * w + 7.0) - 1.0);

  gl_FragColor = vec4(f, ridge, 0.0, 1.0);
}
`;

  // 第二段：合成（原生解析度）
  const FINAL_FRAG = `
precision highp float;
uniform vec2 uRes;
uniform sampler2D uField;
${HASH}
void main() {
  vec2 field = texture2D(uField, gl_FragCoord.xy / uRes).rg;
  float tone = smoothstep(0.26, 0.74, field.r);
  float crease = pow(field.g, 5.0);

  vec3 lo = vec3(0.845, 0.841, 0.825);
  vec3 hi = vec3(0.968, 0.965, 0.950);
  vec3 col = mix(lo, hi, tone);
  col += crease * 0.03;

  // 攝影棚式的光：上方中央一池柔光，往角落緩緩變暗
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 lp = p - vec2(0.0, 0.2);
  col += exp(-dot(lp, lp) * 1.7) * 0.04;
  col *= 1.0 - 0.15 * smoothstep(0.35, 1.15, length(p * vec2(0.8, 1.0)));

  // 以螢幕實際像素計算的細顆粒（靜態，像紙的紋理）
  float g = hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 71.3) - 1.0;
  col += g * 0.018;

  gl_FragColor = vec4(col, 1.0);
}
`;

  const canvas = document.createElement("canvas");
  canvas.id = "siteBackdrop";

  try {
    init();
  } catch (err) {
    // 不支援 WebGL 或著色器失敗：安靜退場，頁面維持原本的背景
    canvas.remove();
    console.warn("[backdrop] 已停用，使用原本的背景：", err);
  }

  function init() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      powerPreference: "low-power",
      failIfMajorPerformanceCaveat: true, // 只能用軟體模擬時寧可不用，改走原本的背景
    });
    if (!gl) throw new Error("WebGL 無法使用");

    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) || "著色器編譯失敗");
      }
      return shader;
    }

    function build(fragSource) {
      const program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragSource));
      gl.bindAttribLocation(program, 0, "aPos");
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || "著色器連結失敗");
      }
      return program;
    }

    const fieldProgram = build(FIELD_FRAG);
    const finalProgram = build(FINAL_FRAG);
    const fieldU = {
      res: gl.getUniformLocation(fieldProgram, "uRes"),
      time: gl.getUniformLocation(fieldProgram, "uTime"),
      pointer: gl.getUniformLocation(fieldProgram, "uPointer"),
      scroll: gl.getUniformLocation(fieldProgram, "uScroll"),
    };
    const finalU = {
      res: gl.getUniformLocation(finalProgram, "uRes"),
      field: gl.getUniformLocation(finalProgram, "uField"),
    };

    // 一個蓋滿畫面的大三角形，兩段共用
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // 第一段畫到這張貼圖上，第二段再把它放大
    const fieldTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fieldBuffer = gl.createFramebuffer();
    let fieldW = 0;
    let fieldH = 0;

    function resize() {
      // 手機的 GPU 比較弱，解析度上限壓低一點；背景本來就柔和，看不出差別
      const dpr = Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.5 : 2);
      const w = Math.max(1, Math.round(window.innerWidth * dpr));
      const h = Math.max(1, Math.round(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const scale = Math.min(0.5, Math.sqrt(FIELD_PIXELS / (w * h)));
      const fw = Math.max(2, Math.round(w * scale));
      const fh = Math.max(2, Math.round(h * scale));
      if (fw !== fieldW || fh !== fieldH) {
        fieldW = fw;
        fieldH = fh;
        gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fieldBuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fieldTexture, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error("無法建立離屏畫布");
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    }

    const state = { px: 0, py: 0, tpx: 0, tpy: 0, scroll: 0, tscroll: 0 };

    function readScroll() {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      state.tscroll = Math.max(0, Math.min(1, window.scrollY / max));
    }

    let raf = 0;
    let lost = false;
    let startedAt = null;
    let lastDrawAt = -1000;

    function draw(now) {
      raf = 0;
      if (lost) return;
      if (startedAt === null) startedAt = now;
      // 光影流動得很慢，每秒畫約 30 次就夠，GPU 負擔減半
      if (now - lastDrawAt < 30) {
        raf = requestAnimationFrame(draw); // 太快就等下一幀再畫，不會漏掉更新
        return;
      }
      lastDrawAt = now;
      state.px += (state.tpx - state.px) * 0.04;
      state.py += (state.tpy - state.py) * 0.04;
      state.scroll += (state.tscroll - state.scroll) * 0.06;

      // 第一段：光影 → 低解析度貼圖
      gl.bindFramebuffer(gl.FRAMEBUFFER, fieldBuffer);
      gl.viewport(0, 0, fieldW, fieldH);
      gl.useProgram(fieldProgram);
      gl.uniform2f(fieldU.res, fieldW, fieldH);
      gl.uniform1f(fieldU.time, reduceMotion ? 0 : (now - startedAt) / 1000);
      gl.uniform2f(fieldU.pointer, state.px, -state.py);
      gl.uniform1f(fieldU.scroll, state.scroll);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 第二段：合成 → 畫面
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(finalProgram);
      gl.uniform2f(finalU.res, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
      gl.uniform1i(finalU.field, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (!reduceMotion && !document.hidden) raf = requestAnimationFrame(draw);
    }

    function kick() {
      if (!raf && !lost) raf = requestAnimationFrame(draw);
    }

    // 使用者開了「減少動態效果」時，背景完全靜止：不跟游標、也不跟捲動
    if (!reduceMotion) {
      if (!coarsePointer) {
        window.addEventListener("pointermove", (e) => {
          state.tpx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
          state.tpy = e.clientY / Math.max(1, window.innerHeight) - 0.5;
        }, { passive: true });
      }
      window.addEventListener("scroll", () => { readScroll(); kick(); }, { passive: true });
    }
    window.addEventListener("resize", () => {
      if (lost) return;
      resize();
      kick();
    }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });

    // 顯示卡資源被系統收回時（少見），把背景交還給原本的 2D 版本
    canvas.addEventListener("webglcontextlost", () => {
      lost = true;
      canvas.remove();
      root.classList.remove("has-fine-backdrop");
      window.dispatchEvent(new CustomEvent("backdrop:fallback"));
    });

    resize(); // 這裡失敗會直接丟出錯誤，還沒動到頁面
    layer.appendChild(canvas);
    root.classList.add("has-fine-backdrop");

    readScroll();
    state.scroll = state.tscroll;
    kick();
  }
})();
