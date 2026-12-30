/* =========================================================================
   NOW // 实体音乐库模块 (music_library_module.js)
   - 数据源：复用 CD实体音乐库_价值评估与分类清单_全86项合集.xlsx -> music_library_data.js
   - 封面系统：内置零 CORS 依赖的 iTunes JSONP + MusicBrainz/CoverArtArchive 批量封面检索、
     单张多候选点选、本地实拍图压缩上传（专治稀缺 Bootleg）与点击灯箱大图预览
   - 持久化：自动合入 DB.music_library，随 localStorage / 快照回滚 / GitHub Gist 云同步自动生效
   - 四大视图：全量馆藏总库 / 四大主题策展 / 回血变现决策 / 价值分布看板
   - 严格遵循 Cyberpunk 2077 Tactical HUD 规范：0px/2px 锐角、45°闭合斜切、无彩色表情符号
   ========================================================================= */

(function () {
  const ML_TIERS = [
    "T1 顶级硬通货",
    "T2 稀有早期版",
    "T3 经典日版/套装",
    "T4 主流重制自听",
    "T5 常规再版"
  ];

  const ML_ACTIONS = [
    "镇箱收藏",
    "收藏+日常听",
    "日常高频听",
    "建议回血",
    "待核对封面",
    "已售出"
  ];

  const ML_NOW_RECS = ["主推展示", "常规入库", "暂不入库"];
  const ML_ORIGINS = ["日版", "美版", "欧版", "英法版", "日系地下", "欧美地下"];

  const ML_COND_GRADES = [
    { code: "M", label: "M (Disk Union: S) · 全新未拆", disc: 1.15, sleeve: 1.10 },
    { code: "NM", label: "NM (Disk Union: A) · 近全新基准", disc: 1.00, sleeve: 1.00 },
    { code: "VG+", label: "VG+ (Disk Union: B+/B) · 极佳细纹", disc: 0.80, sleeve: 0.82 },
    { code: "VG", label: "VG (Disk Union: B/B-) · 明显痕迹", disc: 0.52, sleeve: 0.55 },
    { code: "G+", label: "G+ (Disk Union: C) · 较多划痕/磨损", disc: 0.25, sleeve: 0.30 },
    { code: "G", label: "G (Disk Union: C) · 重度磨损过渡", disc: 0.15, sleeve: 0.20 },
    { code: "F/P", label: "F/P (Junk) · 跳轨/严重损毁", disc: 0.05, sleeve: 0.05 }
  ];

  const ML_OBI_LIST = ["非日版/不适用", "完整带侧标", "侧标微瑕", "无侧标"];

  const ML_THEMES = [
    "01. 爵士黄金年代",
    "02. 吉他之神与蓝调大师",
    "03. 摇滚与朋克本源",
    "04. 孤寂民谣与热带律动"
  ];

  const ML_ICO = {
    disc: '<svg class="hud-ico" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2"/><path d="M8 2v2M14 8h-2"/></svg>',
    layers: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 2L2 5.5 8 9l6-3.5L8 2z"/><path d="M2 8.5L8 12l6-3.5M2 11.5L8 15l6-3.5"/></svg>',
    spark: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 1.5l1.6 4.9L14.5 8l-4.9 1.6L8 14.5l-1.6-4.9L1.5 8l4.9-1.6z"/></svg>',
    cash: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M2 3.5h12v9H2zM5 7h6M5 9.5h4"/><circle cx="11.5" cy="9.5" r="1"/></svg>',
    chart: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M2.5 13.5h11M4 11V7M8 11V3.5M12 11V5.5"/></svg>',
    plus: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg>',
    dl: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 2v8M5 7l3 3 3-3M2.5 11.5v2h11v-2"/></svg>',
    img: '<svg class="hud-ico" viewBox="0 0 16 16"><rect x="2" y="2.5" width="12" height="11"/><circle cx="5.5" cy="6" r="1.2"/><path d="M2.5 11.5l3.2-3.2 2.4 2.4 2-2 3.4 2.8"/></svg>',
    check: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>'
  };

  let mlSubTab = "all"; // all | curated | recovery | analytics
  const mlTableSort = { key: "", dir: "" };
  window.toggleMlTableSort = function (key, defDir) {
    const d0 = defDir || "asc";
    if (mlTableSort.key !== key) { mlTableSort.key = key; mlTableSort.dir = d0; }
    else if (mlTableSort.dir === d0) { mlTableSort.dir = d0 === "asc" ? "desc" : "asc"; }
    else { mlTableSort.key = ""; mlTableSort.dir = ""; }
    if (typeof window.renderMusicLibraryModule === "function") window.renderMusicLibraryModule();
  };
  function mlSortTh(key, label, defDir) {
    const active = mlTableSort.key === key;
    const ico = active ? (mlTableSort.dir === "asc" ? "▲" : "▼") : "⇅";
    return `<th><button type="button" class="th-sort-btn ${active ? "is-active" : ""}" onclick="toggleMlTableSort('${key}','${defDir || "asc"}')" title="点击按「${label}」排序（升序 / 降序 / 恢复默认）">${label}<span class="th-sort-ico">${ico}</span></button></th>`;
  }
  function mlApplySort(arr) {
    if (!mlTableSort.key || !mlTableSort.dir) return;
    const dir = mlTableSort.dir === "asc" ? 1 : -1;
    const getters = {
      id: r => r.it.id || "",
      album: r => `${r.it.artist || ""} ${r.it.album || ""}`,
      cat_no: r => r.it.cat_no || "",
      label: r => `${r.it.origin || ""} ${r.it.label_version || ""}`,
      tier: r => r.it.tier || "",
      rating: r => r.it.rating || "",
      range: r => Number(r.it.price_low) || 0,
      avg: r => Number(r.it.price_avg) || 0,
      action: r => r.it.action || "",
      now_html: r => r.it.in_now_html ? 1 : 0,
      highlight: r => r.it.highlight || ""
    };
    const fn = getters[mlTableSort.key];
    if (!fn) return;
    arr.sort((a, b) => {
      const va = fn(a), vb = fn(b);
      const ae = va === null || va === undefined || va === "";
      const be = vb === null || vb === undefined || vb === "";
      if (ae !== be) return ae ? 1 : -1;
      if (ae && be) return 0;
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), "zh-CN", { numeric: true, sensitivity: "base" }) * dir;
    });
  }
  let mlViewMode = (function () {
    try { return localStorage.getItem("NOW_ML_VIEW_MODE") || "list"; } catch (e) { return "list"; }
  })();
  let mlFilters = {
    search: "",
    tier: "",
    action: "",
    genre: "",
    origin: "",
    nowRec: "",
    coverState: "",
    sort: "avg_desc"
  };
  let mlEditingIdx = -1;
  let mlCoverFetchState = { running: false, cancel: false, done: 0, total: 0, matched: 0, current: "" };
  let mlCalcState = { idx: -1, nmPrice: 120, disc: "NM", sleeve: "NM", packType: "jewel", obi: "非日版/不适用", missingInsert: false, rareBump: false };

  function mEsc(s) {
    if (typeof esc === "function") return esc(s);
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function fmtCny(v) {
    const n = Number(v) || 0;
    if (Math.abs(n - Math.round(n)) < 0.01) return "¥" + Math.round(n).toLocaleString("zh-CN");
    return "¥" + n.toLocaleString("zh-CN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  function inferCdOrigin(cd) {
    const lv = String((cd && cd.label_version) || "");
    const cat = String((cd && cd.cat_no) || "");
    if (/Xavel|Sylph|VGP|WKP/i.test(lv) || /^(XAVEL|SY-|VGP|WKP)/i.test(cat)) return "日系地下";
    if (/SODD|TOP \/ BB|SIRA|Scarecrow|Haze|Heart Breaker|MB \(|早期 Bootleg|独立\/电台档案/i.test(lv)) return "欧美地下";
    if (/日本|日版|东芝|Meldac|Teichiku|Solid Records|P-Vine|Sony Music Direct|Sony Music Japan|Universal Japan|Victor Japan|Warner-Pioneer/i.test(lv)) return "日版";
    if (/法版|英版|法国|Jazz in Paris/i.test(lv)) return "英法版";
    if (/美版|OJC\/Concord|Columbia \/ Legacy|Rykodisc|Bomp!|Koch|JEA Right Now/i.test(lv)) return "美版";
    if (/欧版|欧美|西德|欧洲|Gambit/i.test(lv)) return "欧版";
    return "欧版";
  }

  function ensureMusicLibraryData() {
    if (typeof DB === "undefined" || !DB) return [];
    if (!Array.isArray(DB.music_library) || DB.music_library.length === 0) {
      const seed = window.EMBEDDED_MUSIC_LIBRARY && Array.isArray(window.EMBEDDED_MUSIC_LIBRARY.cds)
        ? window.EMBEDDED_MUSIC_LIBRARY.cds
        : [];
      if (seed.length > 0) {
        DB.music_library = JSON.parse(JSON.stringify(seed));
      } else if (!Array.isArray(DB.music_library)) {
        DB.music_library = [];
      }
    }
    DB.music_library.forEach(it => { if (!it.origin) it.origin = inferCdOrigin(it); });
    return DB.music_library;
  }

  window.getMusicLibraryList = ensureMusicLibraryData;

  function injectMusicLibraryStyles() {
    if (document.getElementById("mlHudStyles")) return;
    const st = document.createElement("style");
    st.id = "mlHudStyles";
    st.textContent = `
      .ml-kpi-grid {
        display: grid; grid-template-columns: repeat(6, 1fr); gap: 7px;
        margin-bottom: 10px;
      }
      @media (max-width: 1280px) { .ml-kpi-grid { grid-template-columns: repeat(3, 1fr); } }

      .ml-tier-badge {
        display: inline-flex; align-items: center; padding: 1px 6px;
        font-family: var(--font-mono); font-size: 10px; font-weight: 700;
        border-left: 2px solid var(--muted); background: rgba(11, 10, 16, 0.72);
        color: var(--ink); white-space: nowrap;
      }
      .ml-tier-t1 { border-left-color: var(--yellow); color: var(--yellow); background: rgba(252, 238, 10, 0.09); }
      .ml-tier-t2 { border-left-color: var(--cyan); color: var(--cyan); background: rgba(0, 240, 255, 0.09); }
      .ml-tier-t3 { border-left-color: var(--purple); color: var(--purple); background: rgba(192, 132, 252, 0.1); }
      .ml-tier-t4 { border-left-color: var(--green); color: var(--green); background: rgba(42, 245, 152, 0.08); }
      .ml-tier-t5 { border-left-color: var(--muted); color: var(--muted); }
      .ml-orig-tag {
        display: inline-flex; align-items: center; padding: 0 5px; margin-right: 5px;
        font-family: var(--font-mono); font-size: 10px; font-weight: 700; line-height: 16px;
        border: 1px solid var(--border); background: rgba(11, 10, 16, 0.78);
        color: var(--muted); vertical-align: middle; white-space: nowrap;
      }
      .ml-orig-jp { border-color: rgba(255, 59, 78, 0.55); color: #ff6b78; background: rgba(255, 59, 78, 0.09); }
      .ml-orig-us { border-color: rgba(0, 240, 255, 0.48); color: var(--cyan); background: rgba(0, 240, 255, 0.08); }
      .ml-orig-eu { border-color: rgba(42, 245, 152, 0.45); color: var(--green); background: rgba(42, 245, 152, 0.08); }
      .ml-orig-ukfr { border-color: rgba(192, 132, 252, 0.5); color: var(--purple); background: rgba(192, 132, 252, 0.09); }
      .ml-orig-jpb { border-color: rgba(252, 238, 10, 0.6); color: var(--yellow); background: rgba(252, 238, 10, 0.1); }
      .ml-orig-wgb { border-color: rgba(255, 184, 0, 0.55); color: var(--amber); background: rgba(255, 184, 0, 0.09); }

      /* Album Cover Thumbnails (Sharp 0px/2px Cyberpunk Frame) */
      .ml-cover-box {
        position: relative; flex-shrink: 0; overflow: hidden;
        background: #0D0B14; border: 1px solid var(--border);
        display: flex; align-items: center; justify-content: center;
        transition: border-color 0.14s ease, transform 0.14s ease;
      }
      .ml-cover-box.t1 { border-left: 2px solid var(--yellow); }
      .ml-cover-box.t2 { border-left: 2px solid var(--cyan); }
      .ml-cover-box.t3 { border-left: 2px solid var(--purple); }
      .ml-cover-box.t4 { border-left: 2px solid var(--green); }
      .ml-cover-box img {
        width: 100%; height: 100%; object-fit: cover; display: block;
      }
      .ml-cover-box.has-img { cursor: zoom-in; }
      .ml-cover-box.has-img:hover { border-color: var(--cyan); transform: scale(1.04); }
      .ml-cover-ph {
        width: 100%; height: 100%;
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
        background: radial-gradient(circle at 50% 42%, rgba(0, 240, 255, 0.09), transparent 68%), #0D0B14;
        color: var(--muted);
      }
      .ml-cover-ph svg { width: 42%; height: 42%; stroke: currentColor; fill: none; stroke-width: 1.5; opacity: 0.72; }
      .ml-cover-ph span {
        font-family: var(--font-mono); font-size: 8.5px; letter-spacing: 0.03em;
        color: var(--muted); opacity: 0.85; max-width: 92%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }

      /* Batch Cover Fetch Progress Bar */
      .ml-fetch-bar {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
        padding: 8px 12px; margin-bottom: 10px;
        background: rgba(0, 240, 255, 0.06);
        border: 1px solid rgba(0, 240, 255, 0.35);
        border-left: 3px solid var(--cyan);
        font-family: var(--font-mono); font-size: 11.5px; color: var(--ink);
      }
      .ml-fetch-track {
        width: 100%; height: 3px; background: var(--void); margin-top: 6px; overflow: hidden;
      }
      .ml-fetch-fill {
        height: 100%; background: var(--cyan); transition: width 0.2s ease;
      }

      /* Modal Cover Picker */
      .ml-modal-cover-row {
        display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap;
        padding: 10px 12px; background: rgba(11, 10, 16, 0.65); border: 1px solid var(--border);
      }
      .ml-cand-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px;
        margin-top: 8px; width: 100%;
      }
      .ml-cand-card {
        background: var(--void); border: 1px solid var(--border); padding: 4px;
        cursor: pointer; transition: border-color 0.12s ease, transform 0.12s ease;
        display: flex; flex-direction: column; gap: 4px;
      }
      .ml-cand-card:hover { border-color: var(--cyan); transform: translateY(-1px); }
      .ml-cand-card img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; display: block; }
      .ml-cand-cap {
        font-family: var(--font-mono); font-size: 9.5px; color: var(--muted);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }

      .ml-act-sel {
        width: auto; min-width: 104px; height: 26px; padding: 0 22px 0 7px;
        font-family: var(--font-mono); font-size: 11px; font-weight: 600;
        background: #0D0B14; border: 1px solid var(--border); border-radius: 0;
        color: var(--ink); cursor: pointer;
        -webkit-appearance: none; appearance: none;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 16 16' fill='none' stroke='%238E869E' stroke-width='2'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E");
        background-repeat: no-repeat; background-position: right 6px center;
      }
      .ml-act-sel:focus { border-color: var(--cyan); }
      .ml-act-sel.act-vault { border-color: rgba(252, 238, 10, 0.55); color: var(--yellow); }
      .ml-act-sel.act-both { border-color: rgba(0, 240, 255, 0.48); color: var(--cyan); }
      .ml-act-sel.act-daily { border-color: rgba(42, 245, 152, 0.45); color: var(--green); }
      .ml-act-sel.act-sell { border-color: rgba(255, 184, 0, 0.55); color: var(--amber); }
      .ml-act-sel.act-check { border-color: rgba(255, 59, 78, 0.55); color: var(--crimson); }
      .ml-act-sel.act-sold { border-color: var(--border); color: var(--muted); opacity: 0.7; }

      .ml-price-range { font-family: var(--font-mono); font-size: 11px; color: var(--muted); }
      .ml-price-avg {
        font-family: var(--font-hud); font-size: 16px; font-weight: 700; color: var(--ink);
        letter-spacing: 0.02em;
      }
      .ml-stars { font-family: var(--font-mono); font-size: 11px; color: var(--yellow); letter-spacing: 0.5px; }

      /* Curated Showcase Theme Sections */
      .ml-theme-sec { margin-bottom: 18px; }
      .ml-theme-hd {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        padding: 7px 12px; margin-bottom: 10px;
        background: rgba(20, 17, 26, 0.88);
        border: 1px solid var(--border); border-left: 3px solid var(--cyan);
      }
      .ml-theme-hd.t-2 { border-left-color: var(--yellow); }
      .ml-theme-hd.t-3 { border-left-color: var(--crimson); }
      .ml-theme-hd.t-4 { border-left-color: var(--green); }
      .ml-theme-title {
        font-family: var(--font-display); font-size: 14px; font-weight: 700;
        color: var(--ink); letter-spacing: 0.5px;
      }
      .ml-theme-meta { font-family: var(--font-mono); font-size: 11px; color: var(--muted); }
      .ml-cur-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 12px;
      }
      .ml-cur-card {
        --c-frame: var(--border); --c-fill: var(--chassis);
        position: relative; isolation: isolate;
        background: var(--c-frame); clip-path: var(--chamfer);
        padding: 14px 15px; display: flex; flex-direction: column; gap: 8px;
        cursor: pointer; transition: background 0.14s ease;
      }
      .ml-cur-card::before {
        content: ""; position: absolute; inset: 1px; z-index: -1;
        background: var(--c-fill); clip-path: var(--chamfer-in); pointer-events: none;
      }
      .ml-cur-card:hover { --c-frame: var(--cyan); --c-fill: var(--elevated); }
      .ml-cur-blurb {
        font-size: 12.5px; color: #dcd6e8; line-height: 1.55;
        background: rgba(11, 10, 16, 0.65); padding: 8px 10px;
        border-left: 2px solid var(--cyan);
      }
      .ml-cur-scene { font-family: var(--font-mono); font-size: 11px; color: var(--amber); }

      /* Recovery Section */
      .ml-rec-banner {
        display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
        padding: 10px 14px; margin-bottom: 12px;
        background: rgba(20, 17, 26, 0.9);
        border: 1px solid var(--border); border-left: 3px solid var(--amber);
      }
      .ml-rec-subhd {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        margin: 14px 0 8px; padding-bottom: 6px; border-bottom: 1px solid var(--border);
        font-family: var(--font-display); font-size: 13.5px; font-weight: 700;
      }
      .ml-analytics-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px;
      }
      @media (max-width: 1024px) { .ml-analytics-grid { grid-template-columns: 1fr; } }

      .ml-row-sold td { opacity: 0.48; }
      .ml-row-sold:hover td { opacity: 0.92; }

      /* Condition Grading & Pricing Calculator */
      .ml-calc-panel {
        background: rgba(16, 13, 24, 0.92);
        border: 1px solid var(--border); border-left: 3px solid var(--cyan);
        padding: 12px 14px; margin-bottom: 14px;
      }
      .ml-calc-head {
        display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;
        margin-bottom: 10px; padding-bottom: 7px; border-bottom: 1px solid var(--border);
      }
      .ml-calc-grid {
        display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; align-items: end;
      }
      @media (max-width: 1024px) { .ml-calc-grid { grid-template-columns: repeat(3, 1fr); } }
      .ml-calc-field label {
        display: block; font-family: var(--font-mono); font-size: 10px; color: var(--muted);
        margin-bottom: 4px; text-transform: uppercase;
      }
      .ml-calc-field input, .ml-calc-field select {
        width: 100%; height: 30px; padding: 0 8px; font-size: 12px;
        background: #0D0B14; border: 1px solid var(--border); color: var(--ink); border-radius: 0;
      }
      .ml-calc-out {
        display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-top: 10px;
        padding-top: 10px; border-top: 1px dashed var(--border);
      }
      @media (max-width: 1024px) { .ml-calc-out { grid-template-columns: repeat(2, 1fr); } }
      .ml-calc-stat {
        background: rgba(11, 10, 16, 0.72); border: 1px solid var(--border); padding: 7px 10px;
      }
      .ml-calc-stat .k { font-family: var(--font-mono); font-size: 10px; color: var(--muted); }
      .ml-calc-stat .v { font-family: var(--font-hud); font-size: 17px; font-weight: 700; color: var(--ink); margin-top: 2px; }
      .ml-cond-pill {
        display: inline-flex; align-items: center; padding: 0 5px; margin-top: 3px;
        font-family: var(--font-mono); font-size: 10px; font-weight: 700;
        border: 1px solid var(--border); color: var(--muted); background: rgba(11, 10, 16, 0.75);
      }
      .ml-cond-pill.is-nm { border-color: rgba(42, 245, 152, 0.45); color: var(--green); }
      .ml-cond-pill.is-vgp { border-color: rgba(0, 240, 255, 0.45); color: var(--cyan); }
      .ml-cond-pill.is-vg { border-color: rgba(255, 184, 0, 0.5); color: var(--amber); }
      .ml-cond-pill.is-low { border-color: rgba(255, 59, 78, 0.5); color: var(--crimson); }
      .ml-cond-pill.is-clickable {
        cursor: pointer; transition: border-color 0.12s ease, background 0.12s ease, transform 0.12s ease;
      }
      .ml-cond-pill.is-clickable:hover {
        border-color: var(--yellow); color: var(--yellow); background: rgba(252, 238, 10, 0.12); transform: translateY(-1px);
      }
      /* Inline Condition Quick-Edit Popover */
      .ml-cond-pop {
        position: fixed; z-index: 9999; width: 310px; max-width: calc(100vw - 20px);
        background: #14111C; border: 1px solid var(--cyan);
        border-top: 2px solid var(--yellow);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.72);
        padding: 11px 12px; display: none;
      }
      .ml-cond-pop.open { display: block; }
      .ml-cond-pop-hd {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid var(--border);
        font-family: var(--font-mono); font-size: 11px; color: var(--cyan);
      }
      .ml-cond-pop-grp { margin-bottom: 8px; }
      .ml-cond-pop-lbl {
        font-family: var(--font-mono); font-size: 10px; color: var(--muted); margin-bottom: 4px;
      }
      .ml-cond-chips { display: flex; flex-wrap: wrap; gap: 4px; }
      .ml-cond-chip {
        padding: 3px 7px; font-family: var(--font-mono); font-size: 11px; font-weight: 700;
        background: #0B0A10; border: 1px solid var(--border); color: var(--muted);
        cursor: pointer; border-radius: 0;
      }
      .ml-cond-chip:hover { border-color: var(--cyan); color: var(--ink); }
      .ml-cond-chip.active { border-color: var(--yellow); color: #0B0A10; background: var(--yellow); }
      .ml-cond-pop-preview {
        font-family: var(--font-mono); font-size: 11px; color: var(--ink);
        background: rgba(0, 240, 255, 0.07); border-left: 2px solid var(--cyan);
        padding: 6px 8px; margin: 8px 0;
      }
      .ml-cond-pop-ft { display: flex; justify-content: flex-end; gap: 6px; }

      @media (max-width: 768px) {
        .ml-rec-banner { padding: 7px 9px; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
        .ml-calc-panel { padding: 9px 10px; margin-bottom: 10px; }
        .ml-calc-head { gap: 6px; flex-wrap: wrap; }
        .ml-calc-grid, .ml-calc-out { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 6px; }
        .ml-calc-stat { padding: 6px 8px; }
        .ml-cur-grid, .ml-cand-grid { grid-template-columns: minmax(0, 1fr) !important; gap: 8px; }
        .ml-cur-card, .ml-cand-card { padding: 8px 9px; }
        .ml-theme-sec { padding: 8px 9px; margin-bottom: 8px; }
        .ml-theme-hd { gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
        .ml-cover-box { width: 42px; height: 42px; }
        .ml-cond-chips { flex-wrap: nowrap; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
        .ml-cond-chips::-webkit-scrollbar { display: none; }
        .ml-cond-chip { flex: 0 0 auto; white-space: nowrap; }
        .ml-tbl-rec tbody td.ml-mct-cover { grid-column: 1 / -1; flex-direction: row !important; align-items: center; gap: 8px; border-bottom: 1px solid var(--border-soft) !important; padding-bottom: 5px !important; }
      }
    `;
    document.head.appendChild(st);
  }

  function tierCls(tier) {
    if (!tier) return "ml-tier-t5";
    if (tier.startsWith("T1")) return "ml-tier-t1";
    if (tier.startsWith("T2")) return "ml-tier-t2";
    if (tier.startsWith("T3")) return "ml-tier-t3";
    if (tier.startsWith("T4")) return "ml-tier-t4";
    return "ml-tier-t5";
  }

  function tierShort(tier) {
    if (!tier) return "t5";
    if (tier.startsWith("T1")) return "t1";
    if (tier.startsWith("T2")) return "t2";
    if (tier.startsWith("T3")) return "t3";
    if (tier.startsWith("T4")) return "t4";
    return "t5";
  }

  function originBadgeHtml(orig) {
    if (!orig) return "";
    const map = { "日版":"ml-orig-jp", "美版":"ml-orig-us", "欧版":"ml-orig-eu", "英法版":"ml-orig-ukfr", "日系地下":"ml-orig-jpb", "欧美地下":"ml-orig-wgb" };
    return `<span class="ml-orig-tag ${map[orig] || ""}">${mEsc(orig)}</span>`;
  }

  function computeCdConditionPricing({ nmPrice, disc, sleeve, packType, obi, missingInsert, rareBump }) {
    const base = Math.max(0, Number(nmPrice) || 0);
    const dObj = ML_COND_GRADES.find(g => g.code === disc) || ML_COND_GRADES[1];
    const sObj = ML_COND_GRADES.find(g => g.code === sleeve) || ML_COND_GRADES[1];
    let condMult = packType === "digipak"
      ? Math.min(dObj.disc, sObj.sleeve)
      : (dObj.disc * 0.85 + sObj.sleeve * 0.15);
    if (rareBump && (disc === "VG+" || disc === "VG")) {
      condMult = Math.min(1.0, condMult + 0.08);
    }
    let obiMult = 1.0;
    if (obi === "无侧标") obiMult = 0.80;
    else if (obi === "侧标微瑕") obiMult = 0.92;
    let totalMult = condMult * obiMult;
    if (missingInsert) totalMult = Math.min(totalMult, 0.45);
    const fair = Math.round(base * totalMult);
    const ask = Math.max(fair, Math.round((fair * 1.12) / 5) * 5 || Math.round(fair * 1.12));
    const floor = Math.round(fair * 0.88);
    const b3 = Math.round(fair * 0.90);
    const b5 = Math.round(fair * 0.85);
    return { totalMult, fair, ask, floor, b3, b5 };
  }

  function condBadgeHtml(it, idx) {
    const d = it.cond_disc || "NM";
    const s = it.cond_sleeve || "NM";
    const obi = it.obi_status || "";
    const cls = (d === "M" || d === "NM") ? "is-nm" : d === "VG+" ? "is-vgp" : d === "VG" ? "is-vg" : "is-low";
    const obiTag = obi === "无侧标" ? " · 无Obi" : obi === "完整带侧标" ? " · 带Obi" : "";
    if (typeof idx === "number" && idx >= 0) {
      return `<span class="ml-cond-pill ${cls} is-clickable" onclick="event.stopPropagation();openMlCondPopover(event, ${idx})" title="点击快速修改盘面/外装成色与日版侧标">${mEsc(d)}/${mEsc(s)}${mEsc(obiTag)}</span>`;
    }
    return `<span class="ml-cond-pill ${cls}" title="Goldmine 盘面/外装评级">${mEsc(d)}/${mEsc(s)}${mEsc(obiTag)}</span>`;
  }

  let mlCondPopState = { idx: -1, disc: "NM", sleeve: "NM", obi: "非日版/不适用" };

  function ensureMlCondPopover() {
    if (document.getElementById("mlCondPopover")) return;
    const pop = document.createElement("div");
    pop.id = "mlCondPopover";
    pop.className = "ml-cond-pop";
    pop.onclick = e => e.stopPropagation();
    document.body.appendChild(pop);
    document.addEventListener("click", () => closeMlCondPopover());
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeMlCondPopover(); });
  }

  function renderMlCondPopover() {
    const pop = document.getElementById("mlCondPopover");
    const list = ensureMusicLibraryData();
    const it = list[mlCondPopState.idx];
    if (!pop || !it) return;
    const packType = /纸盒|Digipak|Mini LP|纸套/i.test(it.packaging || "") ? "digipak" : "jewel";
    const rareBump = /^(T1|T2)/.test(it.tier || "");
    const res = computeCdConditionPricing({
      nmPrice: Number(it.price_avg) || 0,
      disc: mlCondPopState.disc,
      sleeve: mlCondPopState.sleeve,
      packType,
      obi: mlCondPopState.obi,
      missingInsert: false,
      rareBump
    });
    pop.innerHTML = `
      <div class="ml-cond-pop-hd">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${mEsc(it.id)} · ${mEsc(it.album)}</span>
        <button type="button" class="btn btn-sm" style="padding:1px 6px;" onclick="closeMlCondPopover()">✕</button>
      </div>
      <div class="ml-cond-pop-grp">
        <div class="ml-cond-pop-lbl">盘面成色 (Goldmine / Disk Union)</div>
        <div class="ml-cond-chips">
          ${ML_COND_GRADES.map(g => `<button type="button" class="ml-cond-chip ${mlCondPopState.disc === g.code ? "active" : ""}" onclick="setMlCondPopField('disc','${g.code}')">${g.code}</button>`).join("")}
        </div>
      </div>
      <div class="ml-cond-pop-grp">
        <div class="ml-cond-pop-lbl">外装 / 内页成色</div>
        <div class="ml-cond-chips">
          ${ML_COND_GRADES.map(g => `<button type="button" class="ml-cond-chip ${mlCondPopState.sleeve === g.code ? "active" : ""}" onclick="setMlCondPopField('sleeve','${g.code}')">${g.code}</button>`).join("")}
        </div>
      </div>
      <div class="ml-cond-pop-grp">
        <div class="ml-cond-pop-lbl">日版侧标 (Obi)</div>
        <div class="ml-cond-chips">
          ${ML_OBI_LIST.map(o => `<button type="button" class="ml-cond-chip ${mlCondPopState.obi === o ? "active" : ""}" onclick="setMlCondPopField('obi','${mEsc(o)}')">${mEsc(o === "非日版/不适用" ? "不适用" : o)}</button>`).join("")}
        </div>
      </div>
      <div class="ml-cond-pop-preview">
        折率 <b style="color:var(--cyan);">${Math.round(res.totalMult * 100)}%</b> · 公允 <b>${fmtCny(res.fair)}</b> · 建议挂牌 <b style="color:var(--amber);">${fmtCny(res.ask)}</b>
      </div>
      <div class="ml-cond-pop-ft">
        <button type="button" class="btn btn-sm" onclick="saveMlCondPop(false)">仅存成色</button>
        <button type="button" class="btn btn-sm btn-cyan" onclick="saveMlCondPop(true)">存成色+更新挂牌价</button>
      </div>
    `;
  }

  window.openMlCondPopover = function (ev, idx) {
    ensureMlCondPopover();
    const list = ensureMusicLibraryData();
    const it = list[idx];
    if (!it) return;
    mlCondPopState = {
      idx,
      disc: it.cond_disc || "NM",
      sleeve: it.cond_sleeve || "NM",
      obi: it.obi_status || (it.origin === "日版" ? "完整带侧标" : "非日版/不适用")
    };
    renderMlCondPopover();
    const pop = document.getElementById("mlCondPopover");
    pop.classList.add("open");
    const rect = ev.currentTarget.getBoundingClientRect();
    const pw = pop.offsetWidth || 310;
    const ph = pop.offsetHeight || 260;
    let left = rect.left;
    let top = rect.bottom + 6;
    if (left + pw > window.innerWidth - 12) left = window.innerWidth - pw - 12;
    if (left < 10) left = 10;
    if (top + ph > window.innerHeight - 12) top = Math.max(10, rect.top - ph - 6);
    pop.style.left = left + "px";
    pop.style.top = top + "px";
  };

  window.closeMlCondPopover = function () {
    const pop = document.getElementById("mlCondPopover");
    if (pop) pop.classList.remove("open");
  };

  window.setMlCondPopField = function (field, val) {
    mlCondPopState[field] = val;
    renderMlCondPopover();
  };

  window.saveMlCondPop = function (updateAsk) {
    const list = ensureMusicLibraryData();
    const it = list[mlCondPopState.idx];
    if (!it) return;
    it.cond_disc = mlCondPopState.disc;
    it.cond_sleeve = mlCondPopState.sleeve;
    it.obi_status = mlCondPopState.obi;
    let msg = `${it.id} 成色已更新为 ${it.cond_disc}/${it.cond_sleeve}`;
    if (updateAsk) {
      const packType = /纸盒|Digipak|Mini LP|纸套/i.test(it.packaging || "") ? "digipak" : "jewel";
      const rareBump = /^(T1|T2)/.test(it.tier || "");
      const res = computeCdConditionPricing({
        nmPrice: Number(it.price_avg) || 0,
        disc: it.cond_disc,
        sleeve: it.cond_sleeve,
        packType,
        obi: it.obi_status,
        missingInsert: false,
        rareBump
      });
      it.ask_price = res.ask;
      msg += `，挂牌价更新为 ¥${res.ask}`;
    }
    it._updated_at = Date.now();
    closeMlCondPopover();
    if (typeof persistDB === "function") persistDB(msg);
    else renderMusicLibraryModule();
  };

  function actionCls(act) {
    if (act === "镇箱收藏") return "act-vault";
    if (act === "收藏+日常听") return "act-both";
    if (act === "日常高频听") return "act-daily";
    if (act === "建议回血") return "act-sell";
    if (act === "待核对封面") return "act-check";
    if (act === "已售出") return "act-sold";
    return "";
  }

  function mlCoverHtml(it, size) {
    const px = size || 44;
    const tCls = tierShort(it.tier);
    const url = (it.cover_url || "").trim();
    const label = (it.cat_no && !["无编号", "脊标倒置", "常规重制版", "脊标未印编号", "无脊标(薄纸套)"].includes(it.cat_no))
      ? it.cat_no.split(" ")[0].slice(0, 10)
      : (it.id || "CD");
    const ph = `<div class="ml-cover-ph"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2"/><path d="M8 2v2M14 8h-2"/></svg>${px >= 44 ? `<span>${mEsc(label)}</span>` : ""}</div>`;
    if (!url) {
      return `<div class="ml-cover-box ${tCls}" style="width:${px}px;height:${px}px;" title="暂无封面 · 点击行编辑或点击顶部「匹配封面」">${ph}</div>`;
    }
    const safeUrl = url.replace(/'/g, "\\'");
    const cap = `${it.id || ""} ${it.artist || ""} - ${it.album || ""}`.replace(/'/g, "\\'");
    return `
      <div class="ml-cover-box ${tCls} has-img" style="width:${px}px;height:${px}px;" onclick="event.stopPropagation();if(typeof openPhotoLightbox==='function')openPhotoLightbox('${safeUrl}','${cap}')" title="点击查看大图">
        <img src="${mEsc(url)}" alt="${mEsc(it.album)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
        <div class="ml-cover-ph" style="display:none;"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2"/></svg>${px >= 44 ? `<span>${mEsc(label)}</span>` : ""}</div>
      </div>
    `;
  }

  /* ==================== COVER FETCH ENGINE (ZERO-CORS JSONP + CAA) ==================== */

  function normStr(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, " ")
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  }

  function tokenOverlap(a, b) {
    const stop = new Set(["the", "and", "of", "in", "at", "to", "a", "live", "vol", "cd", "edition", "remastered", "expanded", "complete", "sessions", "version", "deluxe", "bonus", "tracks"]);
    const ta = normStr(a).split(" ").filter(Boolean);
    const tb = normStr(b).split(" ").filter(Boolean);
    const ca = ta.filter(t => !stop.has(t));
    const cb = tb.filter(t => !stop.has(t));
    const sa = new Set(ca.length ? ca : ta);
    const sb = new Set(cb.length ? cb : tb);
    if (!sa.size || !sb.size) return 0;
    let inter = 0;
    sa.forEach(t => { if (sb.has(t)) inter++; });
    return inter / Math.max(1, Math.min(sa.size, sb.size));
  }

  function artistMatches(qArtist, rArtist) {
    const qa = normStr(qArtist);
    const ra = normStr(rArtist);
    if (!qa || !ra) return false;
    if (qa.includes(ra) || ra.includes(qa)) return true;
    const ignore = new Set(["the", "and", "band", "group", "quartet", "feat", "experience", "new", "holding", "company", "big", "brother"]);
    let toks = qa.split(" ").filter(t => t.length >= 3 && !ignore.has(t));
    if (!toks.length) toks = qa.split(" ").filter(Boolean);
    const hits = toks.filter(t => ra.includes(t)).length;
    return hits >= Math.max(1, Math.min(2, toks.length));
  }

  function jsonpRequest(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const cbName = "__mlJsonp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
      const script = document.createElement("script");
      let done = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("timeout"));
      }, timeoutMs);
      window[cbName] = (data) => {
        cleanup();
        resolve(data);
      };
      script.onerror = () => {
        cleanup();
        reject(new Error("jsonp_error"));
      };
      script.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cbName;
      document.head.appendChild(script);
    });
  }

  function isValidCatNo(catNo) {
    const s = String(catNo || "").trim();
    return s.length >= 4 && !["无编号", "脊标倒置", "常规重制版", "脊标未印编号", "无脊标(薄纸套)"].includes(s);
  }

  function getDiscogsToken() {
    try { return (localStorage.getItem("NOW_DISCOGS_TOKEN") || "").trim(); } catch (e) { return ""; }
  }

  window.mlConfigDiscogsToken = async function () {
    const cur = getDiscogsToken();
    const val = typeof uiPrompt === "function"
      ? await uiPrompt({
          title: "DISCOGS_TOKEN // 配置 Discogs 访问令牌",
          message: "用于直接按唱片编号抓取原版封面（登录 discogs.com/settings/developers 生成；留空保存则清除）：",
          defaultValue: cur,
          placeholder: "粘贴 Personal Access Token...",
          pasteable: true,
          confirmText: "保存 Token"
        })
      : null;
    if (val === null) return;
    try {
      const cleaned = val.trim();
      if (cleaned) localStorage.setItem("NOW_DISCOGS_TOKEN", cleaned);
      else localStorage.removeItem("NOW_DISCOGS_TOKEN");
    } catch (e) {}
    renderMusicLibraryModule();
    if (typeof showToast === "function") {
      showToast(val.trim() ? "Discogs Token 已保存！点「匹配封面」即可直连 Discogs 按编号抓图" : "已清除 Discogs Token");
    }
  };

  function mlBuildExternalCoverLinks(cd) {
    const artist = String((cd && cd.artist) || "").split("/")[0].replace(/feat\./ig, "").trim();
    const album = String((cd && cd.album) || "").replace(/\(.*?\)|\[.*?\]/g, " ").trim();
    const catNo = isValidCatNo(cd && cd.cat_no) ? String(cd.cat_no).trim() : "";
    const discogsQ = encodeURIComponent(catNo ? `${catNo} ${artist}` : `${artist} ${album}`);
    const googleQ = encodeURIComponent(`${artist} ${album} ${catNo} CD cover`.trim());
    const yahooQ = encodeURIComponent(catNo ? `${catNo} CD` : `${artist} ${album} CD`);
    return {
      discogs: `https://www.discogs.com/search/?q=${discogsQ}&type=release`,
      google: `https://www.google.com/search?tbm=isch&q=${googleQ}`,
      yahoo: `https://auctions.yahoo.co.jp/search/search?p=${yahooQ}`
    };
  }

  async function queryDiscogsCandidates(artist, album, catNo) {
    const token = getDiscogsToken();
    if (!token) return [];
    const cleanAlbum = String(album || "").replace(/\(.*?\)|\[.*?\]/g, " ").trim();
    const cleanArtist = String(artist || "").split("/")[0].replace(/feat\./ig, "").trim();
    const urls = [];
    if (isValidCatNo(catNo)) {
      const firstCat = String(catNo).split("/")[0].trim();
      urls.push(`https://api.discogs.com/database/search?catno=${encodeURIComponent(firstCat)}&type=release&per_page=6&token=${encodeURIComponent(token)}`);
    }
    urls.push(`https://api.discogs.com/database/search?artist=${encodeURIComponent(cleanArtist)}&release_title=${encodeURIComponent(cleanAlbum)}&type=release&per_page=6&token=${encodeURIComponent(token)}`);
    const out = [];
    const seen = new Set();
    for (const url of urls) {
      try {
        const resp = await fetch(url);
        if (resp.status === 429) { await new Promise(r => setTimeout(r, 1500)); continue; }
        if (!resp.ok) continue;
        const data = await resp.json();
        const results = Array.isArray(data.results) ? data.results : [];
        for (const item of results) {
          const img = item.cover_image || item.thumb || "";
          if (!img || img.includes("spacer.gif") || seen.has(img)) continue;
          const titleStr = item.title || "";
          if (!url.includes("catno=") && !artistMatches(artist, titleStr)) continue;
          seen.add(img);
          out.push({ score: url.includes("catno=") ? 1.0 : 0.85, url: img.replace(/^http:\/\//i, "https://"), title: titleStr || album, artist, source: "Discogs" });
        }
        if (out.length >= 4) break;
      } catch (e) {}
    }
    return out;
  }

  async function queryItunesCandidates(artist, album, country = "US", minScore = 0.45) {
    const cleanAlbum = String(album || "").replace(/\(.*?\)|\[.*?\]/g, " ").trim();
    const cleanArtist = String(artist || "").split("/")[0].replace(/feat\./ig, "").trim();
    const term = encodeURIComponent(`${cleanArtist} ${cleanAlbum}`);
    const url = `https://itunes.apple.com/search?term=${term}&entity=album&limit=8&country=${country}`;
    try {
      const data = await jsonpRequest(url, 8000);
      const results = (data && Array.isArray(data.results)) ? data.results : [];
      const scored = [];
      results.forEach(item => {
        if (!item.artworkUrl100) return;
        if (!artistMatches(artist, item.artistName || "")) return;
        let score = tokenOverlap(album, item.collectionName || "");
        const na = normStr(album), nr = normStr(item.collectionName || "");
        if (na && (na === nr || na.includes(nr) || nr.includes(na))) score = Math.max(score, 0.95);
        if (score >= minScore) {
          scored.push({ score, url: item.artworkUrl100.replace("100x100bb", "300x300bb"), title: item.collectionName || "", artist: item.artistName || "", source: `iTunes ${country}` });
        }
      });
      scored.sort((a, b) => b.score - a.score);
      return scored;
    } catch (e) { return []; }
  }

  async function queryDeezerCandidates(artist, album, minScore = 0.45) {
    const cleanAlbum = String(album || "").replace(/\(.*?\)|\[.*?\]/g, " ").trim();
    const cleanArtist = String(artist || "").split("/")[0].replace(/feat\./ig, "").trim();
    const q = encodeURIComponent(`${cleanArtist} ${cleanAlbum}`);
    const url = `https://api.deezer.com/search/album?q=${q}&limit=8&output=jsonp`;
    try {
      const data = await jsonpRequest(url, 8000);
      const results = (data && Array.isArray(data.data)) ? data.data : [];
      const scored = [];
      results.forEach(item => {
        const img = item.cover_medium || item.cover_big || item.cover;
        if (!img) return;
        const rArt = (item.artist && item.artist.name) || "";
        if (!artistMatches(artist, rArt)) return;
        let score = tokenOverlap(album, item.title || "");
        const na = normStr(album), nr = normStr(item.title || "");
        if (na && (na === nr || na.includes(nr) || nr.includes(na))) score = Math.max(score, 0.95);
        if (score >= minScore) {
          scored.push({ score, url: img.replace(/^http:\/\//i, "https://"), title: item.title || "", artist: rArt, source: "Deezer" });
        }
      });
      scored.sort((a, b) => b.score - a.score);
      return scored;
    } catch (e) { return []; }
  }

  async function fetchCaaFront(endpoint) {
    try {
      const resp = await fetch(endpoint);
      if (!resp.ok) return null;
      const caa = await resp.json();
      const front = (caa.images || []).find(im => im.front) || (caa.images || [])[0];
      if (!front) return null;
      const thumb = (front.thumbnails && (front.thumbnails["250"] || front.thumbnails.small)) || front.image;
      return thumb ? thumb.replace(/^http:\/\//i, "https://") : null;
    } catch (e) { return null; }
  }

  async function queryMusicBrainzCover(artist, album, catNo) {
    const cleanAlbum = String(album || "").replace(/\(.*?\)|\[.*?\]/g, " ").trim();
    const cleanArtist = String(artist || "").split("/")[0].replace(/feat\./ig, "").trim();
    const queries = [];
    if (isValidCatNo(catNo)) queries.push(`catno:"${catNo}"`);
    queries.push(`release:"${cleanAlbum}" AND artist:"${cleanArtist}"`);
    for (const q of queries) {
      try {
        const resp = await fetch(`https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(q)}&fmt=json&limit=5`);
        if (!resp.ok) { if (resp.status === 503) await new Promise(r => setTimeout(r, 1100)); continue; }
        const data = await resp.json();
        const rels = Array.isArray(data.releases) ? data.releases : [];
        const rgSeen = new Set();
        for (const rel of rels) {
          if (!rel.id) continue;
          const rArt = (rel["artist-credit"] || []).map(a => a.name || "").join(" ");
          if (!q.startsWith("catno:") && !(artistMatches(artist, rArt) && tokenOverlap(album, rel.title || "") >= 0.45)) continue;
          const direct = await fetchCaaFront(`https://coverartarchive.org/release/${rel.id}`);
          if (direct) return { url: direct, title: rel.title || album, artist: rArt || artist, source: "CoverArtArchive" };
          const rgId = rel["release-group"] && rel["release-group"].id;
          if (rgId && !rgSeen.has(rgId)) {
            rgSeen.add(rgId);
            const rgImg = await fetchCaaFront(`https://coverartarchive.org/release-group/${rgId}`);
            if (rgImg) return { url: rgImg, title: rel.title || album, artist: rArt || artist, source: "MusicBrainz RG" };
          }
        }
      } catch (e) {}
    }
    return null;
  }

  async function findBestCoverForCd(cd) {
    if (!cd || cd.action === "待核对封面" || (cd.album || "").includes("待核对封面")) return null;
    if (getDiscogsToken()) {
      const dg = await queryDiscogsCandidates(cd.artist, cd.album, cd.cat_no || "");
      if (dg.length) return dg[0];
    }
    for (const c of ["US", "JP", "GB"]) {
      const cands = await queryItunesCandidates(cd.artist, cd.album, c);
      if (cands.length) return cands[0];
    }
    const dz = await queryDeezerCandidates(cd.artist, cd.album);
    if (dz.length) return dz[0];
    return await queryMusicBrainzCover(cd.artist, cd.album, cd.cat_no || "");
  }

  window.mlAutoFetchAllCovers = async function (onlyMissing = true) {
    if (mlCoverFetchState.running) return;
    const list = ensureMusicLibraryData();
    const targets = list
      .map((it, idx) => ({ it, idx }))
      .filter(({ it }) => (!onlyMissing || !(it.cover_url || "").trim()) && it.action !== "待核对封面");
    if (!targets.length) {
      if (typeof showToast === "function") showToast("当前全部 CD 均已有封面（如需重抓可在编辑弹窗单独检索）");
      return;
    }

    mlCoverFetchState = { running: true, cancel: false, done: 0, total: targets.length, matched: 0, current: "" };
    renderMusicLibraryModule();

    for (const { it } of targets) {
      if (mlCoverFetchState.cancel) break;
      mlCoverFetchState.current = `${it.id} · ${it.artist} - ${it.album}`;
      updateMlFetchBanner();
      const hit = await findBestCoverForCd(it);
      mlCoverFetchState.done++;
      if (hit && hit.url) {
        it.cover_url = hit.url;
        it.cover_source = hit.source;
        it._updated_at = Date.now();
        mlCoverFetchState.matched++;
      }
      if (mlCoverFetchState.done % 6 === 0) {
        renderMusicLibraryModule();
      } else {
        updateMlFetchBanner();
      }
      await new Promise(r => setTimeout(r, getDiscogsToken() ? 1050 : 150));
    }

    const matchedCnt = mlCoverFetchState.matched;
    const wasCanceled = mlCoverFetchState.cancel;
    mlCoverFetchState.running = false;
    mlCoverFetchState.cancel = false;
    if (matchedCnt > 0 && typeof persistDB === "function") {
      persistDB(`已自动补全 ${matchedCnt} 张 CD 封面缩略图`);
    } else {
      renderMusicLibraryModule();
    }
    if (typeof showToast === "function") {
      showToast(wasCanceled
        ? `已停止检索，本轮补全 ${matchedCnt} 张封面`
        : `封面检索完成：新增匹配 ${matchedCnt} 张（稀缺地下盘可在编辑弹窗直接拍照/贴图）`);
    }
  };

  window.mlCancelCoverFetch = function () {
    mlCoverFetchState.cancel = true;
  };

  function updateMlFetchBanner() {
    const el = document.getElementById("mlFetchBannerText");
    const fill = document.getElementById("mlFetchBannerFill");
    if (el) {
      el.textContent = `SCANNING COVERS // ${mlCoverFetchState.done}/${mlCoverFetchState.total} · 已命中 ${mlCoverFetchState.matched} 张 · ${mlCoverFetchState.current}`;
    }
    if (fill && mlCoverFetchState.total > 0) {
      fill.style.width = `${Math.round((mlCoverFetchState.done / mlCoverFetchState.total) * 100)}%`;
    }
  }

  /* ==================== FILTER / METRICS / VIEWS ==================== */

  function getFilteredCds(list) {
    const q = (mlFilters.search || "").trim().toLowerCase();
    let res = list.map((it, idx) => ({ it, idx })).filter(({ it }) => {
      if (mlFilters.tier && it.tier !== mlFilters.tier) return false;
      if (mlFilters.action && it.action !== mlFilters.action) return false;
      if (mlFilters.genre && it.genre !== mlFilters.genre) return false;
      if (mlFilters.origin && it.origin !== mlFilters.origin) return false;
      if (mlFilters.nowRec && it.now_rec !== mlFilters.nowRec) return false;
      if (mlFilters.coverState === "missing" && (it.cover_url || "").trim()) return false;
      if (mlFilters.coverState === "has" && !(it.cover_url || "").trim()) return false;
      if (q) {
        const hay = [
          it.id, it.artist, it.album, it.genre, it.origin, it.label_version, it.cat_no,
          it.packaging, it.tier, it.action, it.notes, it.curation_theme,
          it.listen_keywords, it.shelf_location
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sortMode = mlFilters.sort || "avg_desc";
    res.sort((a, b) => {
      if (sortMode === "avg_desc") return (Number(b.it.price_avg) || 0) - (Number(a.it.price_avg) || 0);
      if (sortMode === "avg_asc") return (Number(a.it.price_avg) || 0) - (Number(b.it.price_avg) || 0);
      if (sortMode === "id_asc") return String(a.it.id || "").localeCompare(String(b.it.id || ""), "en", { numeric: true });
      if (sortMode === "artist_asc") return String(a.it.artist || "").localeCompare(String(b.it.artist || ""), "en");
      return 0;
    });
    return res;
  }

  function computeMetrics(list) {
    const active = list.filter(x => x.action !== "已售出");
    const sold = list.filter(x => x.action === "已售出");
    const totalDiscs = list.reduce((s, x) => s + (Number(x.discs) || 1), 0);
    const totalLow = active.reduce((s, x) => s + (Number(x.price_low) || 0), 0);
    const totalHigh = active.reduce((s, x) => s + (Number(x.price_high) || 0), 0);
    const totalAvg = active.reduce((s, x) => s + (Number(x.price_avg) || 0), 0);

    const coreList = active.filter(x => x.action === "镇箱收藏" || x.action === "收藏+日常听");
    const coreAvg = coreList.reduce((s, x) => s + (Number(x.price_avg) || 0), 0);

    const dailyList = active.filter(x => x.action === "日常高频听");
    const dailyAvg = dailyList.reduce((s, x) => s + (Number(x.price_avg) || 0), 0);

    const aRec = active.filter(x => x.recovery_class === "A类" || (x.action === "建议回血" && x.recovery_class !== "B类"));
    const bRec = active.filter(x => x.recovery_class === "B类");
    const aAsk = aRec.reduce((s, x) => s + (Number(x.ask_price) || Number(x.price_avg) || 0), 0);
    const bAsk = bRec.reduce((s, x) => s + (Number(x.ask_price) || Number(x.price_avg) || 0), 0);
    const soldTotal = sold.reduce((s, x) => s + (Number(x.sold_price) || Number(x.ask_price) || Number(x.price_avg) || 0), 0);

    const curatedCnt = list.filter(x => !!(x.curation_theme || "").trim()).length;
    const pendingCheck = active.filter(x => x.action === "待核对封面").length;
    const coverCnt = list.filter(x => !!(x.cover_url || "").trim()).length;
    const t1Cnt = active.filter(x => (x.tier || "").startsWith("T1")).length;
    const t2Cnt = active.filter(x => (x.tier || "").startsWith("T2")).length;

    return {
      total: list.length,
      activeCnt: active.length,
      soldCnt: sold.length,
      totalDiscs,
      totalLow,
      totalHigh,
      totalAvg,
      coreCnt: coreList.length,
      coreAvg,
      dailyCnt: dailyList.length,
      dailyAvg,
      aRecCnt: aRec.length,
      bRecCnt: bRec.length,
      aAsk,
      bAsk,
      abAsk: aAsk + bAsk,
      soldTotal,
      curatedCnt,
      pendingCheck,
      coverCnt,
      t1Cnt,
      t2Cnt
    };
  }

  function renderKpis(m) {
    return `
      <div class="ml-kpi-grid">
        <div class="jp-kpi-card ${mlSubTab === "all" && !mlFilters.action && !mlFilters.tier ? "is-active" : ""}" onclick="mlJumpFilter('', '')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">01</span><span class="jp-kpi-label">馆藏专辑总计</span></span>
            <span class="jp-kpi-val">${m.total}</span>
          </div>
          <div class="jp-kpi-foot">
            <span class="jp-kpi-sub">${m.totalDiscs} 张实体碟 · 封面 ${m.coverCnt}/${m.total}</span>
          </div>
        </div>

        <div class="jp-kpi-card" onclick="switchMlSubTab('analytics')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">02</span><span class="jp-kpi-label">在库市场估值</span></span>
            <span class="jp-kpi-val">${fmtCny(m.totalAvg)}</span>
          </div>
          <div class="jp-kpi-foot">
            <span class="jp-kpi-sub">区间 ${fmtCny(m.totalLow)} ~ ${fmtCny(m.totalHigh)}</span>
          </div>
        </div>

        <div class="jp-kpi-card ${mlFilters.action === "镇箱收藏" ? "is-active" : ""}" onclick="mlJumpFilter('action', '镇箱收藏')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">03</span><span class="jp-kpi-label">核心镇箱+兼听</span></span>
            <span class="jp-kpi-val">${fmtCny(m.coreAvg)}</span>
          </div>
          <div class="jp-kpi-foot">
            <span class="jp-kpi-sub">${m.coreCnt} 项 · T1:${m.t1Cnt} / T2:${m.t2Cnt}</span>
          </div>
        </div>

        <div class="jp-kpi-card ${mlFilters.action === "日常高频听" ? "is-active" : ""}" onclick="mlJumpFilter('action', '日常高频听')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">04</span><span class="jp-kpi-label">日常高频自听</span></span>
            <span class="jp-kpi-val">${m.dailyCnt}</span>
          </div>
          <div class="jp-kpi-foot">
            <span class="jp-kpi-sub">估值 ${fmtCny(m.dailyAvg)} · 随时开播</span>
          </div>
        </div>

        <div class="jp-kpi-card ${m.aRecCnt > 0 ? "is-warn" : ""} ${mlSubTab === "recovery" ? "is-active" : ""}" onclick="switchMlSubTab('recovery')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">05</span><span class="jp-kpi-label">回血潜力 (A+B)</span></span>
            <span class="jp-kpi-val">${fmtCny(m.abAsk)}</span>
          </div>
          <div class="jp-kpi-foot">
            <span class="jp-kpi-sub">A类 ${m.aRecCnt} 项 ${fmtCny(m.aAsk)}${m.soldCnt ? ` · 已售 ${fmtCny(m.soldTotal)}` : ""}</span>
          </div>
        </div>

        <div class="jp-kpi-card ${m.pendingCheck > 0 ? "is-alert" : ""} ${mlSubTab === "curated" ? "is-active" : ""}" onclick="${m.pendingCheck > 0 ? "mlJumpFilter('action', '待核对封面')" : "switchMlSubTab('curated')"}">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">06</span><span class="jp-kpi-label">策展与待核对</span></span>
            <span class="jp-kpi-val">${m.curatedCnt}</span>
          </div>
          <div class="jp-kpi-foot">
            <span class="jp-kpi-sub">4 主题策展 · 待核封面 ${m.pendingCheck} 项</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderSubNav(m) {
    const missingCovers = Math.max(0, m.total - m.coverCnt - m.pendingCheck);
    return `
      <div class="jp-subnav-bar">
        <div class="jp-subtabs">
          <button class="jp-subtab ${mlSubTab === "all" ? "active" : ""}" onclick="switchMlSubTab('all')">${ML_ICO.layers}全量馆藏总库 <span class="cnt">${m.total}</span><span class="hud-code">// LIB-01</span></button>
          <button class="jp-subtab ${mlSubTab === "curated" ? "active" : ""}" onclick="switchMlSubTab('curated')">${ML_ICO.spark}四大主题策展 <span class="cnt">${m.curatedCnt}</span><span class="hud-code">// CUR-02</span></button>
          <button class="jp-subtab ${mlSubTab === "recovery" ? "active" : ""}" onclick="switchMlSubTab('recovery')">${ML_ICO.cash}回血变现决策 <span class="cnt">${m.aRecCnt + m.bRecCnt}</span><span class="hud-code">// LIQ-03</span></button>
          <button class="jp-subtab ${mlSubTab === "analytics" ? "active" : ""}" onclick="switchMlSubTab('analytics')">${ML_ICO.chart}价值分布看板 <span class="hud-code">// VAL-04</span></button>
        </div>
        <div class="mob-compact-bar">
          <button type="button" class="btn mob-drawer-toggle" onclick="toggleMobDrawer('view-music', this, '筛选 / 工具')">筛选 / 工具 ▾</button>
          <button type="button" class="btn btn-primary mob-primary-cta" onclick="openMlModal(-1)">＋ 录入 CD</button>
        </div>
        <div class="jp-nav-actions">
          <button class="jp-keycap-btn ${getDiscogsToken() ? "is-cyan" : ""}" onclick="mlConfigDiscogsToken()" title="配置免费 Discogs Token，按唱片编号直连抓地下盘与日版封面"><span class="hk-cap">DG</span><span class="hk-lbl">${getDiscogsToken() ? "Discogs 已连" : "配 Discogs"}</span></button>
          <button class="jp-keycap-btn is-cyan" onclick="mlAutoFetchAllCovers(true)" title="自动联网从 Discogs / iTunes / Deezer / MusicBrainz 匹配缺失封面"><span class="hk-cap">${ML_ICO.img}</span><span class="hk-lbl">${mlCoverFetchState.running ? "匹配中..." : (missingCovers > 0 ? `匹配封面 [${missingCovers}]` : "重检封面")}</span></button>
          <button class="jp-keycap-btn" onclick="exportMusicLibraryCSV()"><span class="hk-cap">${ML_ICO.dl}</span><span class="hk-lbl">Export CSV</span></button>
          <button class="jp-primary-btn" onclick="openMlModal(-1)">${ML_ICO.plus}录入 CD</button>
        </div>
      </div>
      ${mlCoverFetchState.running ? `
        <div class="ml-fetch-bar">
          <div style="flex:1;min-width:220px;">
            <div id="mlFetchBannerText">SCANNING COVERS // ${mlCoverFetchState.done}/${mlCoverFetchState.total} · 已命中 ${mlCoverFetchState.matched} 张 · ${mEsc(mlCoverFetchState.current)}</div>
            <div class="ml-fetch-track"><div id="mlFetchBannerFill" class="ml-fetch-fill" style="width:${mlCoverFetchState.total ? Math.round((mlCoverFetchState.done / mlCoverFetchState.total) * 100) : 0}%"></div></div>
          </div>
          <button class="btn btn-sm btn-danger" onclick="mlCancelCoverFetch()">停止</button>
        </div>
      ` : ""}
    `;
  }

  function renderAllSubView(list) {
    const genres = Array.from(new Set(list.map(x => x.genre).filter(Boolean))).sort();
    const filtered = getFilteredCds(list);
    mlApplySort(filtered);
    const filteredDiscs = filtered.reduce((s, x) => s + (Number(x.it.discs) || 1), 0);
    const filteredAvg = filtered.reduce((s, x) => s + (Number(x.it.price_avg) || 0), 0);

    let bodyHtml = "";
    if (!filtered.length) {
      bodyHtml = `<div class="st-empty" style="padding:36px 12px;">NO MATCHING DISCS // 当前筛选条件下没有匹配的 CD 唱片</div>`;
    } else if (mlViewMode === "card" || window.innerWidth <= 768) {
      bodyHtml = `<div class="inv-grid">${filtered.map(({ it, idx }) => `
        <div class="item-card ${it.action === "已售出" ? "row-not-in-stock" : ""}" onclick="openMlModal(${idx})">
          <div class="item-head" style="align-items:center;">
            <div style="display:flex;gap:10px;align-items:center;min-width:0;flex:1;">
              ${mlCoverHtml(it, 60)}
              <div style="min-width:0;flex:1;">
                <div class="sku-tag">${mEsc(it.id)} · ${mEsc(it.cat_no || "无编号")}</div>
                <div class="item-title">${mEsc(it.album)}</div>
                <div class="item-sub">${mEsc(it.artist)} · ${mEsc(it.genre)}</div>
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div class="ml-price-avg">${fmtCny(it.price_avg)}</div>
              <div class="ml-price-range">${fmtCny(it.price_low)}-${fmtCny(it.price_high)}</div>
            </div>
          </div>
          <div class="badges">
            <span class="ml-tier-badge ${tierCls(it.tier)}">${mEsc(it.tier)}</span>
            <span class="badge">${it.discs || 1}CD</span>
            ${it.recovery_class ? `<span class="badge b-amber">${mEsc(it.recovery_class)}回血${it.ask_price ? ` ¥${it.ask_price}` : ""}</span>` : ""}
            ${it.curation_theme ? `<span class="badge b-cyan">${mEsc(it.curation_theme)}</span>` : ""}
            ${it.shelf_location ? `<span class="badge b-green">${mEsc(it.shelf_location)}</span>` : ""}
          </div>
          <div style="font-size:11.5px;color:var(--muted);">${originBadgeHtml(it.origin)}${mEsc(it.label_version)}${it.packaging ? ` · ${mEsc(it.packaging)}` : ""}</div>
          ${it.notes ? `<div class="item-note">${mEsc(it.notes)}</div>` : ""}
          <div class="item-foot" onclick="event.stopPropagation()">
            <span class="ml-stars">${mEsc(it.rating || "")}</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <select class="ml-act-sel ${actionCls(it.action)}" onchange="quickChangeMlAction(${idx}, this.value)">
                ${ML_ACTIONS.map(a => `<option value="${mEsc(a)}" ${it.action === a ? "selected" : ""}>${mEsc(a)}</option>`).join("")}
              </select>
            </div>
          </div>
        </div>
      `).join("")}</div>`;
    } else {
      bodyHtml = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>封面</th>
                ${mlSortTh("id", "ID", "asc")}
                ${mlSortTh("album", "艺人 / 专辑", "asc")}
                ${mlSortTh("cat_no", "唱片编号", "asc")}
                ${mlSortTh("label", "厂牌与版本", "asc")}
                ${mlSortTh("tier", "价值梯队", "asc")}
                ${mlSortTh("rating", "评级", "desc")}
                ${mlSortTh("range", "市场区间 (¥)", "desc")}
                ${mlSortTh("avg", "估价均值", "desc")}
                ${mlSortTh("action", "处置建议", "asc")}
                ${mlSortTh("now_html", "now.html", "desc")}
                ${mlSortTh("highlight", "核心看点", "asc")}
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(({ it, idx }) => `
                <tr class="${it.action === "已售出" ? "ml-row-sold" : ""}" onclick="openMlModal(${idx})">
                  <td style="width:54px;padding:6px 7px;">${mlCoverHtml(it, 44)}</td>
                  <td class="t-sku">${mEsc(it.id)}<div class="t-model-sub">${it.discs || 1}CD</div></td>
                  <td class="col-model">
                    <div class="t-model-main">${mEsc(it.album)}</div>
                    <div class="t-model-sub">${mEsc(it.artist)} · ${mEsc(it.genre)}</div>
                  </td>
                  <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan);white-space:nowrap;">${mEsc(it.cat_no || "无编号")}</td>
                  <td class="col-model">
                    <div style="font-size:12px;color:var(--ink);">${originBadgeHtml(it.origin)}${mEsc(it.label_version || "-")}</div>
                    ${it.packaging ? `<div class="t-model-sub">${mEsc(it.packaging)}</div>` : ""}
                  </td>
                  <td><span class="ml-tier-badge ${tierCls(it.tier)}">${mEsc(it.tier)}</span></td>
                  <td class="ml-stars">${mEsc(it.rating)}<div>${condBadgeHtml(it, idx)}</div></td>
                  <td class="ml-price-range">${it.price_low} ~ ${it.price_high}</td>
                  <td><span class="ml-price-avg">${fmtCny(it.price_avg)}</span>${it.ask_price ? `<div class="t-model-sub" style="color:var(--amber);">挂 ¥${it.ask_price}</div>` : ""}</td>
                  <td onclick="event.stopPropagation()">
                    <select class="ml-act-sel ${actionCls(it.action)}" onchange="quickChangeMlAction(${idx}, this.value)">
                      ${ML_ACTIONS.map(a => `<option value="${mEsc(a)}" ${it.action === a ? "selected" : ""}>${mEsc(a)}</option>`).join("")}
                    </select>
                  </td>
                  <td>
                    <span class="badge ${it.now_rec === "主推展示" ? "b-cyan" : it.now_rec === "暂不入库" ? "b-amber" : ""}">${mEsc(it.now_rec || "常规入库")}</span>
                    ${it.curation_theme ? `<div class="t-model-sub" style="color:var(--cyan);margin-top:2px;">${mEsc(it.curation_theme.replace(/^\d+\.\s*/, ""))}</div>` : ""}
                  </td>
                  <td class="col-note" title="${mEsc(it.notes)}">${mEsc(it.notes)}</td>
                  <td onclick="event.stopPropagation()">
                    <button class="btn btn-sm" onclick="openMlModal(${idx})">编辑</button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    const missingTotal = list.filter(x => !(x.cover_url || "").trim()).length;
    return `
      <div class="hud-sticky-toolbar">
        <div class="filters">
          <div class="search-wrap">
            <input type="search" id="mlSearch" value="${mEsc(mlFilters.search)}" placeholder="搜索艺人、专辑、唱片编号(Cat.No.)、厂牌、看点..." oninput="onMlFilterChange('search', this.value)">
          </div>
          <select id="mlTier" onchange="onMlFilterChange('tier', this.value)">
            <option value="">全部价值梯队</option>
            ${ML_TIERS.map(t => `<option value="${mEsc(t)}" ${mlFilters.tier === t ? "selected" : ""}>${mEsc(t)}</option>`).join("")}
          </select>
          <select id="mlAction" onchange="onMlFilterChange('action', this.value)">
            <option value="">全部处置建议</option>
            ${ML_ACTIONS.map(a => `<option value="${mEsc(a)}" ${mlFilters.action === a ? "selected" : ""}>${mEsc(a)}</option>`).join("")}
          </select>
          <select id="mlOrigin" onchange="onMlFilterChange('origin', this.value)">
            <option value="">全部产地/版别</option>
            ${ML_ORIGINS.map(o => `<option value="${mEsc(o)}" ${mlFilters.origin === o ? "selected" : ""}>${mEsc(o)}</option>`).join("")}
          </select>
          <select id="mlGenre" onchange="onMlFilterChange('genre', this.value)">
            <option value="">全部风格分类</option>
            ${genres.map(g => `<option value="${mEsc(g)}" ${mlFilters.genre === g ? "selected" : ""}>${mEsc(g)}</option>`).join("")}
          </select>
          <select id="mlCoverState" onchange="onMlFilterChange('coverState', this.value)">
            <option value="">全部封面状态</option>
            <option value="missing" ${mlFilters.coverState === "missing" ? "selected" : ""}>仅看缺封面 (${missingTotal})</option>
            <option value="has" ${mlFilters.coverState === "has" ? "selected" : ""}>已有封面 (${list.length - missingTotal})</option>
          </select>
          <select id="mlSort" onchange="onMlFilterChange('sort', this.value)">
            <option value="avg_desc" ${mlFilters.sort === "avg_desc" ? "selected" : ""}>排序: 估价降序</option>
            <option value="avg_asc" ${mlFilters.sort === "avg_asc" ? "selected" : ""}>排序: 估价升序</option>
            <option value="id_asc" ${mlFilters.sort === "id_asc" ? "selected" : ""}>排序: 编号顺序</option>
            <option value="artist_asc" ${mlFilters.sort === "artist_asc" ? "selected" : ""}>排序: 艺人 A-Z</option>
          </select>
          <button class="btn" onclick="resetMlFilters()">重置</button>
        </div>
        <div class="result-meta">
          <div>筛选结果：<b>${filtered.length}</b> 项专辑 / <b>${filteredDiscs}</b> 碟 · 估价均值合计 <b style="color:var(--cyan);">${fmtCny(filteredAvg)}</b>${missingTotal > 0 ? ` · <a href="javascript:void(0)" style="color:var(--amber);text-decoration:underline;" onclick="onMlFilterChange('coverState', mlFilters.coverState==='missing'?'':'missing')">${mlFilters.coverState === "missing" ? "显示全部" : `仅看缺封面 (${missingTotal})`}</a>` : ""}</div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span>稀缺地下盘点行编辑 → 一键搜 Discogs/日拍后直接 Cmd+V 贴图</span>
            <div class="view-toggle">
              <button class="vt-btn ${mlViewMode === "list" ? "active" : ""}" onclick="setMlViewMode('list')">☰ 列表视图</button>
              <button class="vt-btn ${mlViewMode === "card" ? "active" : ""}" onclick="setMlViewMode('card')">▦ 卡片视图</button>
            </div>
          </div>
        </div>
      </div>
      ${bodyHtml}
    `;
  }

  function renderCuratedSubView(list) {
    const byTheme = new Map();
    ML_THEMES.forEach(t => byTheme.set(t, []));
    list.forEach((it, idx) => {
      const th = (it.curation_theme || "").trim();
      if (!th) return;
      if (!byTheme.has(th)) byTheme.set(th, []);
      byTheme.get(th).push({ it, idx });
    });

    let html = `
      <div class="ml-rec-banner" style="border-left-color:var(--cyan);">
        <div>
          <div style="font-family:var(--font-display);font-size:14px;font-weight:700;color:var(--ink);">CURATION // 实体音乐库四大主题策展（日常听主力 + 镇箱陈列）</div>
          <div style="font-size:12px;color:var(--muted);margin-top:2px;">已同步合入 Johnny Winter 蓝调现场与 Johnny Thunders 1991 日本告别绝唱系列 · 点击任意卡片可修改封面、展陈简介与听感标签</div>
        </div>
        <button class="btn btn-sm btn-cyan" onclick="mlJumpFilter('nowRec', '主推展示')">在总库查看全部主推展示</button>
      </div>
    `;

    let secIdx = 1;
    byTheme.forEach((items, theme) => {
      if (!items.length) return;
      const themeVal = items.reduce((s, x) => s + (Number(x.it.price_avg) || 0), 0);
      html += `
        <div class="ml-theme-sec">
          <div class="ml-theme-hd t-${secIdx}">
            <span class="ml-theme-title">${mEsc(theme)}</span>
            <span class="ml-theme-meta">${items.length} 项专辑 · 估值均值 ${fmtCny(themeVal)}</span>
          </div>
          <div class="ml-cur-grid">
            ${items.map(({ it, idx }) => `
              <div class="ml-cur-card" onclick="openMlModal(${idx})">
                <div class="item-head" style="align-items:center;">
                  <div style="display:flex;gap:11px;align-items:center;min-width:0;flex:1;">
                    ${mlCoverHtml(it, 64)}
                    <div style="min-width:0;flex:1;">
                      <div class="sku-tag">${mEsc(it.id)} · ${mEsc(it.cat_no || "无编号")}</div>
                      <div class="item-title">${mEsc(it.album)}</div>
                      <div class="item-sub">${originBadgeHtml(it.origin)}${mEsc(it.artist)} · ${mEsc(it.label_version)}</div>
                    </div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div class="ml-price-avg">${fmtCny(it.price_avg)}</div>
                    <span class="ml-tier-badge ${tierCls(it.tier)}">${mEsc(it.tier.split(" ")[0])}</span>
                  </div>
                </div>
                ${it.listen_scene ? `<div class="ml-cur-scene">SCENE // ${mEsc(it.listen_scene)}</div>` : ""}
                <div class="badges">
                  <span class="badge ${it.action === "镇箱收藏" ? "b-purple" : it.action === "收藏+日常听" ? "b-cyan" : "b-green"}">${mEsc(it.action)}</span>
                  ${(it.listen_keywords || "").split(/[、,，/]+/).map(k => k.trim()).filter(Boolean).map(k => `<span class="badge">${mEsc(k)}</span>`).join("")}
                </div>
                <div class="ml-cur-blurb">${mEsc(it.curation_blurb || it.notes)}</div>
              </div>
            `).join("")}
          </div>
        </div>
      `;
      secIdx++;
    });
    return html;
  }

  function renderRecoverySubView(list, m) {
    const aItems = list.map((it, idx) => ({ it, idx }))
      .filter(({ it }) => it.action !== "已售出" && (it.recovery_class === "A类" || (it.action === "建议回血" && it.recovery_class !== "B类")));
    const bItems = list.map((it, idx) => ({ it, idx }))
      .filter(({ it }) => it.action !== "已售出" && it.recovery_class === "B类");
    const soldItems = list.map((it, idx) => ({ it, idx }))
      .filter(({ it }) => it.action === "已售出");

    const buildRecTable = (rows, emptyMsg) => {
      if (!rows.length) return `<div class="st-empty">${emptyMsg}</div>`;
      return `
        <div class="table-wrap">
          <table class="data-table mobile-card-table ml-tbl-rec">
            <thead>
              <tr>
                <th>封面</th>
                <th>ID</th>
                <th>艺人 / 专辑</th>
                <th>唱片编号</th>
                <th>厂牌与版本</th>
                <th>成色</th>
                <th>参考低价</th>
                <th>建议挂牌价</th>
                <th>推荐渠道</th>
                <th>出手难度</th>
                <th>回血 / 替代理由</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(({ it, idx }) => `
                <tr onclick="openMlModal(${idx})">
                  <td class="mct-head" style="width:48px;padding:6px 7px;">${mlCoverHtml(it, 40)}</td>
                  <td class="t-sku" data-label="ID">${mEsc(it.id)}</td>
                  <td class="col-model mct-full" data-label="艺人 / 专辑">
                    <div class="t-model-main">${mEsc(it.album)}</div>
                    <div class="t-model-sub">${mEsc(it.artist)}</div>
                  </td>
                  <td data-label="唱片编号" style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan);white-space:nowrap;">${mEsc(it.cat_no || "无编号")}</td>
                  <td class="col-model" data-label="厂牌与版本">
                    <div style="font-size:12px;color:var(--ink);">${originBadgeHtml(it.origin)}${mEsc(it.label_version || "-")}</div>
                  </td>
                  <td data-label="成色">${condBadgeHtml(it, idx)}</td>
                  <td class="ml-price-range" data-label="参考低价">${fmtCny(it.price_low)}</td>
                  <td data-label="建议挂牌价"><span class="ml-price-avg" style="color:var(--amber);">${fmtCny(it.ask_price || it.price_avg)}</span></td>
                  <td data-label="推荐渠道">${mEsc(it.sell_channel || "闲鱼")}</td>
                  <td data-label="出手难度"><span class="badge ${(it.sell_difficulty || "").includes("易") ? "b-green" : "b-amber"}">${mEsc(it.sell_difficulty || "中等")}</span></td>
                  <td class="col-note mct-full" data-label="回血 / 替代理由" style="max-width:260px;" title="${mEsc(it.sell_reason || it.notes)}">${mEsc(it.sell_reason || it.notes)}</td>
                  <td class="mct-actions" onclick="event.stopPropagation()" style="display:flex;gap:5px;">
                    <button class="btn btn-sm btn-cyan" onclick="markMlSold(${idx})">标已售</button>
                    <button class="btn btn-sm" onclick="openMlModal(${idx})">编辑</button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    };

    const recPool = [...aItems, ...bItems];
    if (mlCalcState.idx < 0 && recPool.length) {
      const first = recPool[0];
      mlCalcState.idx = first.idx;
      mlCalcState.nmPrice = Number(first.it.price_avg) || 120;
      mlCalcState.disc = first.it.cond_disc || "NM";
      mlCalcState.sleeve = first.it.cond_sleeve || "NM";
      mlCalcState.packType = /纸盒|Digipak|Mini LP|纸套/i.test(first.it.packaging || "") ? "digipak" : "jewel";
      mlCalcState.obi = first.it.obi_status || (first.it.origin === "日版" ? "完整带侧标" : "非日版/不适用");
      mlCalcState.rareBump = (first.it.tier || "").startsWith("T1") || (first.it.tier || "").startsWith("T2");
    }
    const calcRes = computeCdConditionPricing(mlCalcState);

    return `
      <div class="ml-rec-banner">
        <div>
          <div style="font-family:var(--font-display);font-size:14px;font-weight:700;color:var(--amber);">LIQUIDATION // A类零损耗优先回血 + B类高溢价备选</div>
          <div style="font-size:12px;color:var(--muted);margin-top:2px;">A类预计回血 <b style="color:var(--ink);">${fmtCny(m.aAsk)}</b>（${m.aRecCnt} 项） · B类高溢价备选 <b style="color:var(--ink);">${fmtCny(m.bAsk)}</b>（${m.bRecCnt} 项） · 合计最高回血潜力 <b style="color:var(--amber);">${fmtCny(m.abAsk)}</b>${m.soldCnt ? ` · 已变现 <b style="color:var(--green);">${fmtCny(m.soldTotal)}</b> (${m.soldCnt}项)` : ""}</div>
        </div>
      </div>

      <div class="ml-calc-panel">
        <div class="ml-calc-head">
          <div>
            <div style="font-family:var(--font-display);font-size:13.5px;font-weight:700;color:var(--cyan);">GRADING & PRICING // 二手 CD 成色折价与打折计算器（Goldmine × Disk Union）</div>
            <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">按 NM 基准价、盘面/外装短板及日版侧标自动算出公允折后价、闲鱼挂牌价（+12%刀口）与满3/5张打包阶梯折</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-cyan" onclick="mlApplyCalcToCd()">写入选中 CD 挂牌价</button>
            <button class="btn btn-sm" onclick="mlCopyCalcListingText()">复制成色评级文案</button>
          </div>
        </div>
        <div class="ml-calc-grid">
          <div class="ml-calc-field">
            <label>选择测算 CD（或自由输价）</label>
            <select onchange="mlSelectCalcCd(this.value)">
              <option value="-1">自由测算（手动输 NM 基准价）</option>
              ${list.map((it, idx) => `<option value="${idx}" ${mlCalcState.idx === idx ? "selected" : ""}>${mEsc(it.id)} · ${mEsc(it.album.slice(0, 20))} (¥${it.price_avg})</option>`).join("")}
            </select>
          </div>
          <div class="ml-calc-field">
            <label>NM 基准市场价 (¥)</label>
            <input type="number" step="5" value="${mlCalcState.nmPrice}" oninput="mlUpdateCalc('nmPrice', Number(this.value)||0)">
          </div>
          <div class="ml-calc-field">
            <label>盘面成色 (Goldmine / DU)</label>
            <select onchange="mlUpdateCalc('disc', this.value)">
              ${ML_COND_GRADES.map(g => `<option value="${g.code}" ${mlCalcState.disc === g.code ? "selected" : ""}>${mEsc(g.label)}</option>`).join("")}
            </select>
          </div>
          <div class="ml-calc-field">
            <label>外装 / 内页成色</label>
            <select onchange="mlUpdateCalc('sleeve', this.value)">
              ${ML_COND_GRADES.map(g => `<option value="${g.code}" ${mlCalcState.sleeve === g.code ? "selected" : ""}>${mEsc(g.label)}</option>`).join("")}
            </select>
          </div>
          <div class="ml-calc-field">
            <label>包装形态</label>
            <select onchange="mlUpdateCalc('packType', this.value)">
              <option value="jewel" ${mlCalcState.packType === "jewel" ? "selected" : ""}>标准塑料盒 (看盘面+内页)</option>
              <option value="digipak" ${mlCalcState.packType === "digipak" ? "selected" : ""}>纸套/Digipak (取较差项)</option>
            </select>
          </div>
          <div class="ml-calc-field">
            <label>日版侧标 (Obi)</label>
            <select onchange="mlUpdateCalc('obi', this.value)">
              ${ML_OBI_LIST.map(o => `<option value="${mEsc(o)}" ${mlCalcState.obi === o ? "selected" : ""}>${mEsc(o)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px;font-family:var(--font-mono);font-size:11px;color:var(--muted);">
          <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" ${mlCalcState.missingInsert ? "checked" : ""} onchange="mlUpdateCalc('missingInsert', this.checked)"> 缺原装歌词本 / 缺碟（封顶 45 折）</label>
          <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" ${mlCalcState.rareBump ? "checked" : ""} onchange="mlUpdateCalc('rareBump', this.checked)"> 绝版 / 地下稀缺盘（VG+/VG 抗跌 +8%）</label>
        </div>
        <div class="ml-calc-out">
          <div class="ml-calc-stat"><div class="k">成色综合折率</div><div class="v" style="color:var(--cyan);">${Math.round(calcRes.totalMult * 100)}%</div></div>
          <div class="ml-calc-stat"><div class="k">折后公允估值</div><div class="v">${fmtCny(calcRes.fair)}</div></div>
          <div class="ml-calc-stat"><div class="k">建议挂牌价 (+12%刀口)</div><div class="v" style="color:var(--amber);">${fmtCny(calcRes.ask)}</div></div>
          <div class="ml-calc-stat"><div class="k">保底快出价 (88折)</div><div class="v" style="color:var(--green);">${fmtCny(calcRes.floor)}</div></div>
          <div class="ml-calc-stat"><div class="k">打包阶梯价 (3张9折 / 5张85折)</div><div class="v" style="font-size:14px;">${fmtCny(calcRes.b3)} <span style="color:var(--muted);">/</span> ${fmtCny(calcRes.b5)}</div></div>
        </div>
      </div>

      <div class="ml-rec-subhd" style="color:var(--amber);">
        <span>A类 · 优先稳健回血（重复碟 / 曲目重叠精选 / 偏离主线，出掉零收藏损耗）</span>
        <span style="font-family:var(--font-mono);font-size:11.5px;">${aItems.length} 项 · 建议挂牌合计 ${fmtCny(m.aAsk)}</span>
      </div>
      ${buildRecTable(aItems, "当前无待售 A 类回血 CD")}

      <div class="ml-rec-subhd" style="color:var(--cyan);">
        <span>B类 · 高溢价备选（滚石 / The Who 硬通货地下盘，仅在大额回血需求时考虑）</span>
        <span style="font-family:var(--font-mono);font-size:11.5px;">${bItems.length} 项 · 建议挂牌合计 ${fmtCny(m.bAsk)}</span>
      </div>
      ${buildRecTable(bItems, "当前无 B 类备选 CD")}

      ${soldItems.length ? `
        <div class="ml-rec-subhd" style="color:var(--green);">
          <span>SOLD // 已变现归档记录</span>
          <span style="font-family:var(--font-mono);font-size:11.5px;">${soldItems.length} 项 · 累计回血 ${fmtCny(m.soldTotal)}</span>
        </div>
        <div class="table-wrap">
          <table class="data-table mobile-card-table">
            <thead><tr><th>封面</th><th>ID</th><th>艺人 / 专辑</th><th>编号</th><th>原估价均值</th><th>实际回血价</th><th>操作</th></tr></thead>
            <tbody>
              ${soldItems.map(({ it, idx }) => `
                <tr onclick="openMlModal(${idx})">
                  <td class="mct-head" style="width:48px;padding:6px 7px;">${mlCoverHtml(it, 38)}</td>
                  <td class="t-sku" data-label="ID">${mEsc(it.id)}</td>
                  <td class="col-model mct-full" data-label="艺人 / 专辑"><div class="t-model-main">${mEsc(it.album)}</div><div class="t-model-sub">${mEsc(it.artist)}</div></td>
                  <td data-label="编号">${mEsc(it.cat_no || "-")}</td>
                  <td class="ml-price-range" data-label="原估价均值">${fmtCny(it.price_avg)}</td>
                  <td data-label="实际回血价" style="font-family:var(--font-hud);font-size:16px;color:var(--green);font-weight:700;">${fmtCny(it.sold_price || it.ask_price || it.price_avg)}</td>
                  <td class="mct-actions" onclick="event.stopPropagation()"><button class="btn btn-sm" onclick="quickChangeMlAction(${idx}, '建议回血')">撤销已售</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : ""}
    `;
  }

  function renderAnalyticsSubView(list, m) {
    const active = list.filter(x => x.action !== "已售出");
    const totalVal = m.totalAvg || 1;

    const tierStats = ML_TIERS.map(t => {
      const sub = active.filter(x => x.tier === t);
      const val = sub.reduce((s, x) => s + (Number(x.price_avg) || 0), 0);
      return { label: t, count: sub.length, val, avg: sub.length ? val / sub.length : 0 };
    });
    const maxTierVal = Math.max(1, ...tierStats.map(x => x.val));

    const actStats = ML_ACTIONS.filter(a => a !== "已售出").map(a => {
      const sub = active.filter(x => x.action === a);
      const val = sub.reduce((s, x) => s + (Number(x.price_avg) || 0), 0);
      return { label: a, count: sub.length, val };
    });
    const maxActVal = Math.max(1, ...actStats.map(x => x.val));

    const artistMap = new Map();
    active.forEach(it => {
      let key = it.artist || "未知艺人";
      if (key.includes("Jimi Hendrix") || key === "Band of Gypsys") key = "Jimi Hendrix / Band of Gypsys";
      else if (key.includes("Jeff Beck") || key.includes("Beck, Bogert")) key = "Jeff Beck / BBA";
      else if (key.includes("Johnny Thunders")) key = "Johnny Thunders";
      else if (key.includes("John Coltrane")) key = "John Coltrane";
      else if (key.includes("Iggy") || key.includes("Stooges")) key = "Iggy Pop / The Stooges";
      const cur = artistMap.get(key) || { label: key, count: 0, val: 0 };
      cur.count += 1;
      cur.val += (Number(it.price_avg) || 0);
      artistMap.set(key, cur);
    });
    const topArtists = Array.from(artistMap.values()).sort((a, b) => b.val - a.val).slice(0, 8);
    const maxArtVal = Math.max(1, ...topArtists.map(x => x.val));

    return `
      <div class="ml-analytics-grid">
        <div class="panel p-yellow">
          <div>
            <div class="panel-head">
              <h3 class="panel-title"><i></i><span>SEC.01 // 价值梯队资产分布</span></h3>
              <span class="panel-tag">${fmtCny(m.totalAvg)}</span>
            </div>
            ${tierStats.map((s, i) => `
              <div class="bar-row" onclick="mlJumpFilter('tier', '${mEsc(s.label)}')">
                <div class="bar-meta">
                  <span class="bar-name"><span class="bar-idx">0${i + 1}</span>${mEsc(s.label)}</span>
                  <span class="bar-num">${s.count}项 · ${fmtCny(s.val)}</span>
                </div>
                <div class="bar-track"><div class="bar-fill ${i === 0 ? "c-yellow" : i === 1 ? "" : i === 2 ? "c-green" : i === 3 ? "c-amber" : "c-muted"}" style="width:${Math.max(4, Math.round((s.val / maxTierVal) * 100))}%"></div></div>
                <div style="font-family:var(--font-mono);font-size:10px;color:var(--muted);margin-top:2px;">均价 ${fmtCny(s.avg)} · 占总估值 ${((s.val / totalVal) * 100).toFixed(1)}%</div>
              </div>
            `).join("")}
          </div>
          <div class="panel-foot"><span>CLICK TO FILTER</span><span style="color:var(--yellow);">T1-T5 VALUE MATRIX</span></div>
        </div>

        <div class="panel p-cyan">
          <div>
            <div class="panel-head">
              <h3 class="panel-title"><i></i><span>SEC.02 // 处置策略去留分布</span></h3>
              <span class="panel-tag">${m.activeCnt} IN STOCK</span>
            </div>
            ${actStats.map((s, i) => `
              <div class="bar-row" onclick="mlJumpFilter('action', '${mEsc(s.label)}')">
                <div class="bar-meta">
                  <span class="bar-name"><span class="bar-idx">0${i + 1}</span>${mEsc(s.label)}</span>
                  <span class="bar-num">${s.count}项 · ${fmtCny(s.val)}</span>
                </div>
                <div class="bar-track"><div class="bar-fill ${s.label === "镇箱收藏" ? "c-yellow" : s.label === "收藏+日常听" ? "" : s.label === "日常高频听" ? "c-green" : s.label === "建议回血" ? "c-amber" : "c-crimson"}" style="width:${Math.max(4, Math.round((s.val / maxActVal) * 100))}%"></div></div>
                <div style="font-family:var(--font-mono);font-size:10px;color:var(--muted);margin-top:2px;">占总估值 ${((s.val / totalVal) * 100).toFixed(1)}%</div>
              </div>
            `).join("")}
          </div>
          <div class="panel-foot"><span>STRATEGY BREAKDOWN</span><span style="color:var(--cyan);">KEEP vs LIQUIDATE</span></div>
        </div>

        <div class="panel p-crimson">
          <div>
            <div class="panel-head">
              <h3 class="panel-title"><i></i><span>SEC.03 // 核心艺人资产 TOP 8</span></h3>
              <span class="panel-tag">BY VALUE</span>
            </div>
            ${topArtists.map((s, i) => `
              <div class="bar-row" onclick="mlJumpSearch('${mEsc(s.label.split(" / ")[0])}')">
                <div class="bar-meta">
                  <span class="bar-name"><span class="bar-idx">0${i + 1}</span>${mEsc(s.label)}</span>
                  <span class="bar-num">${s.count}项 · ${fmtCny(s.val)}</span>
                </div>
                <div class="bar-track"><div class="bar-fill ${i < 2 ? "c-crimson" : i < 4 ? "c-yellow" : ""}" style="width:${Math.max(4, Math.round((s.val / maxArtVal) * 100))}%"></div></div>
              </div>
            `).join("")}
          </div>
          <div class="panel-foot"><span>ARTIST CONCENTRATION</span><span style="color:var(--crimson);">CLICK TO SEARCH</span></div>
        </div>
      </div>
    `;
  }

  function ensureMlModal() {
    if (document.getElementById("mlEditModal")) return;
    const el = document.createElement("div");
    el.id = "mlEditModal";
    el.className = "modal-backdrop";
    el.onclick = e => { if (e.target === el) closeMlModal(); };
    el.innerHTML = `
      <div class="modal" style="max-width:740px;width:96%;">
        <div class="modal-header">
          <h2 id="mlModalTitle">编辑 CD 唱片</h2>
          <button class="btn btn-sm" onclick="closeMlModal()">✕</button>
        </div>
        <div class="form-grid">
          <div class="form-group full">
            <label>专辑封面缩略图（Discogs+多源检索 / 外链搜图后直接 Cmd+V 粘贴图片 / 本地选图）</label>
            <div class="ml-modal-cover-row">
              <div id="mlModalCoverPreview"></div>
              <div style="flex:1;min-width:210px;display:flex;flex-direction:column;gap:7px;">
                <input id="mlFCover" placeholder="粘贴图片链接，或复制封面图后在此弹窗直接按 Cmd+V / Ctrl+V" oninput="renderMlModalCoverPreview()">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-sm btn-cyan" onclick="mlSearchModalCoverCandidates()">多源检索候选</button>
                  <label class="btn btn-sm" style="cursor:pointer;">+ 拍照 / 本地选图<input type="file" accept="image/*" style="display:none;" onchange="handleMlModalCoverFile(event)"></label>
                  <button type="button" class="btn btn-sm" onclick="mlOpenExtCoverSearch('discogs')">Discogs 查编号</button>
                  <button type="button" class="btn btn-sm" onclick="mlOpenExtCoverSearch('google')">Google 搜封面</button>
                  <button type="button" class="btn btn-sm" onclick="mlOpenExtCoverSearch('yahoo')">日拍搜此盘</button>
                  <button type="button" class="btn btn-sm" onclick="document.getElementById('mlFCover').value='';renderMlModalCoverPreview()">清空</button>
                </div>
              </div>
              <div id="mlModalCoverCands" style="width:100%;"></div>
            </div>
          </div>
          <div class="form-group"><label>编号 ID</label><input id="mlFId" placeholder="如 CD-087"></div>
          <div class="form-group"><label>唱片编号 (Cat. No.)</label><input id="mlFCatNo" placeholder="如 25·8P-5301"></div>
          <div class="form-group"><label>艺人 / 乐队</label><input id="mlFArtist" placeholder="如 Jeff Beck"></div>
          <div class="form-group"><label>专辑名称</label><input id="mlFAlbum" placeholder="如 Guitar Shop"></div>
          <div class="form-group"><label>风格分类</label><input id="mlFGenre" placeholder="如 经典摇滚/现场"></div>
          <div class="form-group"><label>产地 / 版别</label><select id="mlFOrigin"><option value="">未标注</option>${ML_ORIGINS.map(o => `<option value="${mEsc(o)}">${mEsc(o)}</option>`).join("")}</select></div>
          <div class="form-group full"><label>厂牌与版本</label><input id="mlFLabel" placeholder="如 Epic / Sony (1989 日本初版)"></div>
          <div class="form-group"><label>包装 / 特殊属性</label><input id="mlFPack" placeholder="如 标准盒 / 纸盒带侧标"></div>
          <div class="form-group" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div><label>碟数 (CD)</label><input type="number" min="1" id="mlFDiscs" value="1"></div>
            <div><label>架位 / 箱号</label><input id="mlFShelf" placeholder="如 试听架A"></div>
          </div>
          <div class="form-group"><label>价值梯队</label>
            <select id="mlFTier">${ML_TIERS.map(t => `<option value="${mEsc(t)}">${mEsc(t)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>收藏评级</label>
            <select id="mlFRating"><option>★★★★★</option><option>★★★★☆</option><option>★★★★</option><option>★★★☆</option><option>★★★</option><option>★★☆</option><option>★★</option></select>
          </div>
          <div class="form-group"><label>市场低价 (¥)</label><input type="number" step="5" id="mlFLow" oninput="syncMlModalAvg()"></div>
          <div class="form-group"><label>市场高价 (¥)</label><input type="number" step="5" id="mlFHigh" oninput="syncMlModalAvg()"></div>
          <div class="form-group"><label>估价均值 / NM基准价 (¥)</label><input type="number" step="0.5" id="mlFAvg" oninput="syncMlModalCondPreview()"></div>
          <div class="form-group"><label>盘面成色 (Goldmine/DU)</label>
            <select id="mlFCondDisc" onchange="syncMlModalCondPreview()">${ML_COND_GRADES.map(g => `<option value="${g.code}">${mEsc(g.label)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>外装 / 内页成色</label>
            <select id="mlFCondSleeve" onchange="syncMlModalCondPreview()">${ML_COND_GRADES.map(g => `<option value="${g.code}">${mEsc(g.label)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>日版侧标 (Obi)</label>
            <select id="mlFObi" onchange="syncMlModalCondPreview()">${ML_OBI_LIST.map(o => `<option value="${mEsc(o)}">${mEsc(o)}</option>`).join("")}</select>
          </div>
          <div class="form-group full" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:rgba(11,10,16,0.68);border:1px solid var(--border);">
            <div id="mlModalCondHint" style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);">成色折算中...</div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-sm btn-cyan" onclick="applyMlModalCondToAsk()">按成色填入挂牌价</button>
              <button type="button" class="btn btn-sm" onclick="copyMlModalCondListing()">复制成色评级文案</button>
            </div>
          </div>
          <div class="form-group"><label>处置建议</label>
            <select id="mlFAction">${ML_ACTIONS.map(a => `<option value="${mEsc(a)}">${mEsc(a)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>now.html 展陈推荐</label>
            <select id="mlFNowRec">${ML_NOW_RECS.map(r => `<option value="${mEsc(r)}">${mEsc(r)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>策展主题分区 (可选)</label>
            <select id="mlFTheme"><option value="">未入选主题策展</option>${ML_THEMES.map(t => `<option value="${mEsc(t)}">${mEsc(t)}</option>`).join("")}</select>
          </div>
          <div class="form-group full"><label>核心价值与版本看点</label><textarea id="mlFNotes" rows="2"></textarea></div>
          <div class="form-group"><label>回血等级 (可选)</label>
            <select id="mlFRecCls"><option value="">非回血池</option><option value="A类">A类-优先回血</option><option value="B类">B类-高溢价备选</option></select>
          </div>
          <div class="form-group" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div><label>建议挂牌价 (¥)</label><input type="number" step="5" id="mlFAsk"></div>
            <div><label>实际售出价 (¥)</label><input type="number" step="5" id="mlFSold"></div>
          </div>
          <div class="form-group"><label>推荐播放场景 (策展)</label><input id="mlFScene" placeholder="如 深夜独处 / 咖啡午后"></div>
          <div class="form-group"><label>听感关键词 (策展)</label><input id="mlFKeywords" placeholder="如 模拟味、蓝调吉他"></div>
          <div class="form-group full"><label>now.html 策展一句话简介 (可选)</label><textarea id="mlFBlurb" rows="2"></textarea></div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-danger" id="mlBtnDel" onclick="deleteMlItem()">删除此 CD</button>
          <div style="display:flex;gap:8px;">
            <button class="btn" onclick="closeMlModal()">取消</button>
            <button class="btn btn-primary" onclick="saveMlItem()">保存修改</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(el);
  }

  window.renderMlModalCoverPreview = function () {
    const box = document.getElementById("mlModalCoverPreview");
    if (!box) return;
    const url = (document.getElementById("mlFCover").value || "").trim();
    const fake = {
      id: document.getElementById("mlFId").value,
      artist: document.getElementById("mlFArtist").value,
      album: document.getElementById("mlFAlbum").value,
      cat_no: document.getElementById("mlFCatNo").value,
      tier: document.getElementById("mlFTier").value,
      cover_url: url
    };
    box.innerHTML = mlCoverHtml(fake, 76);
  };

  async function applyMlCoverImageFile(file) {
    if (!file) return;
    try {
      let dataUrl = "";
      if (typeof compressImageFile === "function") {
        dataUrl = await compressImageFile(file);
      } else {
        dataUrl = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = reject;
          r.readAsDataURL(file);
        });
      }
      document.getElementById("mlFCover").value = dataUrl;
      renderMlModalCoverPreview();
      if (typeof showToast === "function") showToast("已压缩载入封面图，点击「保存修改」生效");
    } catch (e) {
      if (typeof showToast === "function") showToast("图片处理失败：" + e.message, "error");
    }
  }

  window.handleMlModalCoverFile = async function (event) {
    const file = event.target && event.target.files && event.target.files[0];
    event.target.value = "";
    await applyMlCoverImageFile(file);
  };

  document.addEventListener("paste", async function (e) {
    const modal = document.getElementById("mlEditModal");
    if (!modal || !modal.classList.contains("open")) return;
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          await applyMlCoverImageFile(file);
          break;
        }
      }
    }
  });

  window.mlOpenExtCoverSearch = function (site) {
    const links = mlBuildExternalCoverLinks({
      artist: document.getElementById("mlFArtist").value,
      album: document.getElementById("mlFAlbum").value,
      cat_no: document.getElementById("mlFCatNo").value
    });
    if (links[site]) window.open(links[site], "_blank", "noopener");
  };

  window.mlSearchModalCoverCandidates = async function () {
    const artist = (document.getElementById("mlFArtist").value || "").trim();
    const album = (document.getElementById("mlFAlbum").value || "").trim();
    const catNo = (document.getElementById("mlFCatNo").value || "").trim();
    const box = document.getElementById("mlModalCoverCands");
    if (!artist && !album) {
      if (typeof showToast === "function") showToast("请先填写艺人或专辑名称", "warn");
      return;
    }
    if (box) box.innerHTML = `<div style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);padding-top:6px;">SEARCHING // 正在多源检索 iTunes (US/JP/GB) + Deezer + MusicBrainz...</div>`;
    const [dg, us, jp, gb, dz] = await Promise.all([
      queryDiscogsCandidates(artist, album, catNo),
      queryItunesCandidates(artist, album, "US", 0.35),
      queryItunesCandidates(artist, album, "JP", 0.35),
      queryItunesCandidates(artist, album, "GB", 0.35),
      queryDeezerCandidates(artist, album, 0.35)
    ]);
    const seen = new Set();
    const all = [];
    [...dg, ...us, ...jp, ...gb, ...dz].forEach(c => {
      if (!seen.has(c.url)) { seen.add(c.url); all.push(c); }
    });
    if (all.length < 4) {
      const mb = await queryMusicBrainzCover(artist, album, catNo);
      if (mb && !seen.has(mb.url)) all.push(mb);
    }
    if (!box) return;
    if (!all.length) {
      box.innerHTML = `<div style="font-family:var(--font-mono);font-size:11px;color:var(--amber);padding-top:6px;">官方曲库未收录此地下私录盘 — 点上方「Discogs 查编号」或「Google 搜封面」，复制封面图后回到本弹窗直接按 <b>Cmd+V</b> 即可粘贴入库！</div>`;
      return;
    }
    box.innerHTML = `
      <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--muted);margin-top:6px;">点击下方任意候选封面即可应用：</div>
      <div class="ml-cand-grid">
        ${all.slice(0, 8).map(c => `
          <div class="ml-cand-card" onclick="document.getElementById('mlFCover').value='${c.url.replace(/'/g, "\\'")}';renderMlModalCoverPreview();">
            <img src="${mEsc(c.url)}" alt="${mEsc(c.title)}">
            <div class="ml-cand-cap" title="${mEsc(c.title)} (${mEsc(c.source)})">[${mEsc(c.source)}] ${mEsc(c.title)}</div>
          </div>
        `).join("")}
      </div>
    `;
  };

  window.renderMusicLibraryModule = function renderMusicLibraryModule() {
    injectMusicLibraryStyles();
    const list = ensureMusicLibraryData();
    const cntEl = document.getElementById("cntMusic");
    if (cntEl) cntEl.textContent = list.length;

    const root = document.getElementById("view-music");
    if (!root) return;

    const m = computeMetrics(list);
    let contentHtml = "";
    if (mlSubTab === "all") contentHtml = renderAllSubView(list);
    else if (mlSubTab === "curated") contentHtml = renderCuratedSubView(list);
    else if (mlSubTab === "recovery") contentHtml = renderRecoverySubView(list, m);
    else if (mlSubTab === "analytics") contentHtml = renderAnalyticsSubView(list, m);

    root.innerHTML = renderKpis(m) + renderSubNav(m) + contentHtml;
  };

  window.switchMlSubTab = function (tab) {
    mlSubTab = tab;
    renderMusicLibraryModule();
  };

  window.setMlViewMode = function (mode) {
    mlViewMode = mode;
    try { localStorage.setItem("NOW_ML_VIEW_MODE", mode); } catch (e) {}
    renderMusicLibraryModule();
  };

  window.onMlFilterChange = function (key, val) {
    mlFilters[key] = val;
    renderMusicLibraryModule();
    if (key === "search") {
      const inp = document.getElementById("mlSearch");
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }
  };

  window.resetMlFilters = function () {
    mlFilters = { search: "", tier: "", action: "", genre: "", origin: "", nowRec: "", coverState: "", sort: "avg_desc" };
    renderMusicLibraryModule();
  };

  window.mlJumpFilter = function (field, val) {
    mlSubTab = "all";
    mlFilters = { search: "", tier: "", action: "", genre: "", origin: "", nowRec: "", coverState: "", sort: "avg_desc" };
    if (field && val) mlFilters[field] = val;
    renderMusicLibraryModule();
  };

  window.mlJumpSearch = function (kw) {
    mlSubTab = "all";
    mlFilters = { search: kw, tier: "", action: "", genre: "", origin: "", nowRec: "", coverState: "", sort: "avg_desc" };
    renderMusicLibraryModule();
  };

  window.quickChangeMlAction = function (idx, newAction) {
    const list = ensureMusicLibraryData();
    const it = list[idx];
    if (!it) return;
    it.action = newAction;
    if (newAction === "建议回血" && !it.recovery_class) {
      it.recovery_class = "A类";
      if (!it.ask_price) it.ask_price = Math.round((Number(it.price_avg) || 0) * 1.15);
    }
    it._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`CD 去留策略更新: ${it.id} -> ${newAction}`);
    else renderMusicLibraryModule();
  };

  window.markMlSold = async function (idx) {
    const list = ensureMusicLibraryData();
    const it = list[idx];
    if (!it) return;
    const defPrice = it.ask_price || it.price_avg || "";
    const today = new Date().toISOString().slice(0, 10);
    const res = typeof uiFormSheet === "function"
      ? await uiFormSheet({
          title: `MARK_SOLD // 标记《${it.album}》已售回血`,
          subtitle: `${it.id} · ${it.artist || ""}`,
          confirmText: "确认售出",
          fields: [
            { name: "sold_price", label: "实际回血净额 (CNY ¥)", type: "number", value: String(defPrice), required: true, placeholder: "如 120" },
            { name: "sold_channel", label: "出售渠道", type: "select", value: it.sold_channel || "闲鱼", options: ["闲鱼", "门店线下", "Discogs", "发烧友群", "其他"] },
            { name: "sold_date", label: "售出日期", type: "date", value: it.sold_date || today }
          ]
        })
      : null;
    if (!res) return;
    const num = Number(res.sold_price);
    it.action = "已售出";
    it.sold_status = "已售出";
    if (Number.isFinite(num) && num >= 0) it.sold_price = num;
    if (res.sold_channel) it.sold_channel = res.sold_channel;
    if (res.sold_date) it.sold_date = res.sold_date;
    it._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`CD 已回血售出: ${it.id} (¥${it.sold_price || 0} · ${it.sold_channel || ""})`);
    else renderMusicLibraryModule();
  };

  window.mlSelectCalcCd = function (val) {
    const idx = Number(val);
    const list = ensureMusicLibraryData();
    if (idx >= 0 && list[idx]) {
      const it = list[idx];
      mlCalcState.idx = idx;
      mlCalcState.nmPrice = Number(it.price_avg) || 100;
      mlCalcState.disc = it.cond_disc || "NM";
      mlCalcState.sleeve = it.cond_sleeve || "NM";
      mlCalcState.packType = /纸盒|Digipak|Mini LP|纸套/i.test(it.packaging || "") ? "digipak" : "jewel";
      mlCalcState.obi = it.obi_status || (it.origin === "日版" ? "完整带侧标" : "非日版/不适用");
      mlCalcState.rareBump = (it.tier || "").startsWith("T1") || (it.tier || "").startsWith("T2");
    } else {
      mlCalcState.idx = -1;
    }
    renderMusicLibraryModule();
  };

  window.mlUpdateCalc = function (key, val) {
    mlCalcState[key] = val;
    renderMusicLibraryModule();
  };

  window.mlApplyCalcToCd = function () {
    const list = ensureMusicLibraryData();
    if (mlCalcState.idx < 0 || !list[mlCalcState.idx]) {
      if (typeof showToast === "function") showToast("请先在计算器左侧下拉框选择一张 CD 唱片", "warn");
      return;
    }
    const it = list[mlCalcState.idx];
    const res = computeCdConditionPricing(mlCalcState);
    it.cond_disc = mlCalcState.disc;
    it.cond_sleeve = mlCalcState.sleeve;
    it.obi_status = mlCalcState.obi;
    it.ask_price = res.ask;
    it._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`已更新 ${it.id} 成色 (${it.cond_disc}/${it.cond_sleeve}) 与建议挂牌价 ¥${res.ask}`);
    else renderMusicLibraryModule();
  };

  window.mlCopyCalcListingText = function () {
    const list = ensureMusicLibraryData();
    const it = (mlCalcState.idx >= 0 && list[mlCalcState.idx]) ? list[mlCalcState.idx] : null;
    const res = computeCdConditionPricing(mlCalcState);
    const title = it ? `${it.artist} -《${it.album}》(${it.cat_no || "无编号"} / ${it.origin || ""})` : "二手 CD 唱片";
    const txt = `${title}\n成色评级（Goldmine/Discogs）：盘面 ${mlCalcState.disc} / 外装 ${mlCalcState.sleeve}（${mlCalcState.obi}）\n包装类型：${mlCalcState.packType === "digipak" ? "纸套/Digipak" : "标准塑料盒"}${mlCalcState.missingInsert ? " · 注：缺歌词本/内页" : " · 原装内页齐全"}\n单出参考价：¥${res.ask}（满3张9折 ¥${res.b3}/张，满5张85折 ¥${res.b5}/张）`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => {
        if (typeof showToast === "function") showToast("已复制闲鱼/Discogs 成色评级文案");
      });
    } else {
      if (typeof uiPrompt === "function") uiPrompt({ title: "COPY_LISTING // 复制成色评级文案", defaultValue: txt, multiline: true, readonly: true, copyable: true, confirmText: "完成" });
    }
  };

  function getMlModalCondCalc() {
    return computeCdConditionPricing({
      nmPrice: Number(document.getElementById("mlFAvg").value) || 0,
      disc: document.getElementById("mlFCondDisc").value,
      sleeve: document.getElementById("mlFCondSleeve").value,
      packType: /纸盒|Digipak|Mini LP|纸套/i.test(document.getElementById("mlFPack").value || "") ? "digipak" : "jewel",
      obi: document.getElementById("mlFObi").value,
      missingInsert: false,
      rareBump: /^(T1|T2)/.test(document.getElementById("mlFTier").value || "")
    });
  }

  window.syncMlModalCondPreview = function () {
    const el = document.getElementById("mlModalCondHint");
    if (!el) return;
    const res = getMlModalCondCalc();
    el.textContent = `成色折率 ${Math.round(res.totalMult * 100)}% → 公允 ¥${res.fair} · 建议挂牌 ¥${res.ask} · 快出底价 ¥${res.floor}`;
  };

  window.applyMlModalCondToAsk = function () {
    const res = getMlModalCondCalc();
    document.getElementById("mlFAsk").value = res.ask;
    if (typeof showToast === "function") showToast(`已按当前成色将建议挂牌价设为 ¥${res.ask}`);
  };

  window.copyMlModalCondListing = function () {
    const res = getMlModalCondCalc();
    const txt = `${document.getElementById("mlFArtist").value} -《${document.getElementById("mlFAlbum").value}》(${document.getElementById("mlFCatNo").value || "无编号"} / ${document.getElementById("mlFOrigin").value || ""})\n成色评级（Goldmine）：盘面 ${document.getElementById("mlFCondDisc").value} / 外装 ${document.getElementById("mlFCondSleeve").value}（${document.getElementById("mlFObi").value}）\n单出建议价：¥${res.ask}（满3张9折 ¥${res.b3} / 满5张85折 ¥${res.b5}）`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => {
        if (typeof showToast === "function") showToast("已复制此 CD 成色评级文案");
      });
    } else {
      if (typeof uiPrompt === "function") uiPrompt({ title: "COPY_LISTING // 复制成色评级文案", defaultValue: txt, multiline: true, readonly: true, copyable: true, confirmText: "完成" });
    }
  };

  window.syncMlModalAvg = function () {
    const lo = Number(document.getElementById("mlFLow").value) || 0;
    const hi = Number(document.getElementById("mlFHigh").value) || 0;
    if (lo > 0 || hi > 0) {
      const avg = Math.round(((lo + hi) / 2) * 10) / 10;
      document.getElementById("mlFAvg").value = avg;
      syncMlModalCondPreview();
    }
  };

  window.openMlModal = function (idx) {
    ensureMlModal();
    const list = ensureMusicLibraryData();
    mlEditingIdx = idx;
    const isNew = idx < 0 || !list[idx];
    const nextNum = list.length + 1;
    const it = isNew ? {
      id: "CD-" + String(nextNum).padStart(3, "0"),
      artist: "", album: "", genre: "", origin: "日版", label_version: "", cat_no: "",
      discs: 1, packaging: "标准盒", tier: "T3 经典日版/套装", rating: "★★★☆",
      price_low: 80, price_high: 120, price_avg: 100,
      cond_disc: "NM", cond_sleeve: "NM", obi_status: "非日版/不适用",
      action: "日常高频听", now_rec: "常规入库", notes: "",
      recovery_class: "", ask_price: "", sold_price: "",
      curation_theme: "", listen_scene: "", listen_keywords: "", curation_blurb: "",
      shelf_location: "", cover_url: ""
    } : list[idx];

    document.getElementById("mlModalTitle").textContent = isNew ? "录入新 CD 唱片" : `编辑 CD // ${it.id}`;
    document.getElementById("mlFCover").value = it.cover_url || "";
    document.getElementById("mlModalCoverCands").innerHTML = "";
    document.getElementById("mlFId").value = it.id || "";
    document.getElementById("mlFCatNo").value = it.cat_no || "";
    document.getElementById("mlFArtist").value = it.artist || "";
    document.getElementById("mlFAlbum").value = it.album || "";
    document.getElementById("mlFGenre").value = it.genre || "";
    document.getElementById("mlFOrigin").value = it.origin || "";
    document.getElementById("mlFLabel").value = it.label_version || "";
    document.getElementById("mlFPack").value = it.packaging || "";
    document.getElementById("mlFDiscs").value = it.discs || 1;
    document.getElementById("mlFShelf").value = it.shelf_location || "";
    document.getElementById("mlFTier").value = it.tier || ML_TIERS[2];
    document.getElementById("mlFRating").value = it.rating || "★★★☆";
    document.getElementById("mlFLow").value = it.price_low != null ? it.price_low : "";
    document.getElementById("mlFHigh").value = it.price_high != null ? it.price_high : "";
    document.getElementById("mlFAvg").value = it.price_avg != null ? it.price_avg : "";
    document.getElementById("mlFCondDisc").value = it.cond_disc || "NM";
    document.getElementById("mlFCondSleeve").value = it.cond_sleeve || "NM";
    document.getElementById("mlFObi").value = it.obi_status || (it.origin === "日版" ? "完整带侧标" : "非日版/不适用");
    document.getElementById("mlFAction").value = it.action || "日常高频听";
    document.getElementById("mlFNowRec").value = it.now_rec || "常规入库";
    document.getElementById("mlFTheme").value = it.curation_theme || "";
    document.getElementById("mlFNotes").value = it.notes || "";
    document.getElementById("mlFRecCls").value = it.recovery_class || "";
    document.getElementById("mlFAsk").value = it.ask_price != null ? it.ask_price : "";
    document.getElementById("mlFSold").value = it.sold_price != null ? it.sold_price : "";
    document.getElementById("mlFScene").value = it.listen_scene || "";
    document.getElementById("mlFKeywords").value = it.listen_keywords || "";
    document.getElementById("mlFBlurb").value = it.curation_blurb || "";
    document.getElementById("mlBtnDel").style.display = isNew ? "none" : "inline-flex";
    renderMlModalCoverPreview();
    syncMlModalCondPreview();

    document.getElementById("mlEditModal").classList.add("open");
  };

  window.closeMlModal = function () {
    const el = document.getElementById("mlEditModal");
    if (el) el.classList.remove("open");
  };

  window.saveMlItem = function () {
    const list = ensureMusicLibraryData();
    const artist = document.getElementById("mlFArtist").value.trim();
    const album = document.getElementById("mlFAlbum").value.trim();
    if (!artist || !album) {
      if (typeof showToast === "function") showToast("请至少填写「艺人 / 乐队」和「专辑名称」", "warn");
      return;
    }
    const low = Number(document.getElementById("mlFLow").value) || 0;
    const high = Number(document.getElementById("mlFHigh").value) || 0;
    const avgRaw = document.getElementById("mlFAvg").value;
    const avg = avgRaw !== "" ? Number(avgRaw) : Math.round(((low + high) / 2) * 10) / 10;
    const askRaw = document.getElementById("mlFAsk").value;
    const soldRaw = document.getElementById("mlFSold").value;

    const prev = mlEditingIdx >= 0 && list[mlEditingIdx] ? list[mlEditingIdx] : {};
    const obj = {
      ...prev,
      id: document.getElementById("mlFId").value.trim() || `CD-${String(list.length + 1).padStart(3, "0")}`,
      cover_url: document.getElementById("mlFCover").value.trim(),
      cat_no: document.getElementById("mlFCatNo").value.trim(),
      artist,
      album,
      genre: document.getElementById("mlFGenre").value.trim(),
      origin: document.getElementById("mlFOrigin").value,
      label_version: document.getElementById("mlFLabel").value.trim(),
      packaging: document.getElementById("mlFPack").value.trim(),
      discs: Math.max(1, Number(document.getElementById("mlFDiscs").value) || 1),
      shelf_location: document.getElementById("mlFShelf").value.trim(),
      tier: document.getElementById("mlFTier").value,
      rating: document.getElementById("mlFRating").value,
      price_low: low,
      price_high: high,
      price_avg: avg,
      cond_disc: document.getElementById("mlFCondDisc").value,
      cond_sleeve: document.getElementById("mlFCondSleeve").value,
      obi_status: document.getElementById("mlFObi").value,
      action: document.getElementById("mlFAction").value,
      now_rec: document.getElementById("mlFNowRec").value,
      curation_theme: document.getElementById("mlFTheme").value,
      notes: document.getElementById("mlFNotes").value.trim(),
      recovery_class: document.getElementById("mlFRecCls").value,
      ask_price: askRaw !== "" ? Number(askRaw) : null,
      sold_price: soldRaw !== "" ? Number(soldRaw) : null,
      listen_scene: document.getElementById("mlFScene").value.trim(),
      listen_keywords: document.getElementById("mlFKeywords").value.trim(),
      curation_blurb: document.getElementById("mlFBlurb").value.trim(),
      _updated_at: Date.now()
    };

    if (mlEditingIdx >= 0 && list[mlEditingIdx]) {
      list[mlEditingIdx] = obj;
    } else {
      list.unshift(obj);
    }
    closeMlModal();
    if (typeof persistDB === "function") persistDB(`实体音乐库已保存: ${obj.id} ${obj.album}`);
    else renderMusicLibraryModule();
  };

  window.deleteMlItem = async function () {
    const list = ensureMusicLibraryData();
    if (mlEditingIdx < 0 || !list[mlEditingIdx]) return;
    const it = list[mlEditingIdx];
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "DELETE_CD // 删除唱片记录", message: `确定删除 ${it.id} 《${it.album}》？`, confirmText: "确认删除", danger: true })
      : false;
    if (!ok) return;
    list.splice(mlEditingIdx, 1);
    closeMlModal();
    if (typeof persistDB === "function") persistDB(`实体音乐库已删除: ${it.id}`);
    else renderMusicLibraryModule();
  };

  window.exportMusicLibraryCSV = function () {
    const list = ensureMusicLibraryData();
    const cols = [
      ["编号ID", "id"], ["艺人/乐队", "artist"], ["专辑名称", "album"], ["风格分类", "genre"],
      ["产地/版别", "origin"], ["厂牌与版本", "label_version"], ["唱片编号", "cat_no"], ["碟数", "discs"],
      ["包装属性", "packaging"], ["价值梯队", "tier"], ["收藏评级", "rating"],
      ["市场低价", "price_low"], ["市场高价", "price_high"], ["估价均值", "price_avg"],
      ["盘面成色", "cond_disc"], ["外装成色", "cond_sleeve"], ["日版侧标", "obi_status"],
      ["处置建议", "action"], ["now.html推荐", "now_rec"], ["回血等级", "recovery_class"],
      ["建议挂牌价", "ask_price"], ["实际售出价", "sold_price"], ["策展主题", "curation_theme"],
      ["架位/箱号", "shelf_location"], ["封面链接", "cover_url"], ["核心价值与看点", "notes"]
    ];
    const csvEsc = v => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [cols.map(c => csvEsc(c[0])).join(",")];
    list.forEach(it => lines.push(cols.map(c => csvEsc(it[c[1]])).join(",")));
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `NOW_实体音乐库_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    if (typeof showToast === "function") showToast(`已导出 ${list.length} 项 CD 实体音乐库 CSV`);
  };
})();
