/* =========================================================================
   NOW // 待录清单模块 Recording List (recording_list_module.js)
   - 颗粒度：单曲为最小原子 + 可选「待录列表/合集」分组（单曲与列表双兼容）
   - 视图：
     01. 待录列表 (LISTS-01)：按歌单/专辑分组 + 零散单曲灵感池 + 实时总时长与推荐介质
     02. 全部单曲 (TRACKS-02)：全量单曲检索、音源就绪度筛选、内联快改与多选打包
     03. 已成盘归档 (ARCHIVE-03)：已排轨/已录制曲目追溯，点击 REC-xxx 直达录音工坊
   - 联动：一键整组或勾选多首送入「录音工坊」新建企划（自动按时长推荐介质并平衡 A/B 面）
           或追加到已有企划；支持从「实体音乐库」选 CD 入待录（自动标为馆藏CD已有）
   - 持久化：合入 DB.recording_list，自动支持 localStorage / 快照回滚 / GitHub Gist 云同步
   - 严格遵循 Cyberpunk 2077 Tactical HUD 规范：0px/2px 锐角、45°闭合斜切、无彩色表情符号
   ========================================================================= */

(function () {
  const RL_SOURCE_STATUSES = [
    "待找无损",
    "缺音源",
    "无损就绪",
    "馆藏CD已有",
    "流媒体直录"
  ];

  const RL_PRIORITIES = [
    "P0-优先",
    "P1-必录",
    "P2-备选"
  ];

  const RL_STATUSES = [
    "待录制",
    "已排轨",
    "已录制"
  ];

  const RL_WORK_TYPES = [
    "",
    "番剧",
    "动画电影",
    "日剧",
    "韩剧",
    "电影",
    "欧美/其他剧",
    "游戏",
    "广告/综艺",
    "非影视"
  ];

  const RL_WORK_ROLES = [
    "",
    "主题曲",
    "片头 OP",
    "片尾 ED",
    "插曲",
    "OST 配乐",
    "名场面"
  ];

  const RL_MEDIA_OPTS = [
    { id: "", label: "媒介不限" },
    { id: "CAS-C46", label: "磁带 C46 (46m)" },
    { id: "CAS-C60", label: "磁带 C60 (60m)" },
    { id: "CAS-C90", label: "磁带 C90 (90m)" },
    { id: "MD-74", label: "MD 74min" },
    { id: "MD-80", label: "MD 80min" },
    { id: "HIMD-1G", label: "Hi-MD 1GB (94m)" },
    { id: "DAT-60", label: "DAT 60min" },
    { id: "DAT-90", label: "DAT 90min" },
    { id: "DAT-120", label: "DAT 120min" },
    { id: "CDR-80", label: "CD-R 80min" },
    { id: "MC-60", label: "迷你磁带 MC-60" },
    { id: "NT-90", label: "NT 邮票带 90m" },
    { id: "HI8-PCM", label: "Hi-8 广播带 60m" }
  ];

  const RL_ICO = {
    list: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M3 4h10M3 8h7M3 12h5"/><circle cx="12.5" cy="11.5" r="2"/><path d="M12.5 9.5V6.5l2 .6"/></svg>',
    tracks: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>',
    archive: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M2 4h12v2.5H2zM3 6.5v6.5h10V6.5M6.5 9.5h3"/></svg>',
    plus: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg>',
    paste: '<svg class="hud-ico" viewBox="0 0 16 16"><rect x="4" y="3.5" width="9" height="10.5"/><path d="M6.5 2h4v2.5h-4zM6.5 7.5h4M6.5 10h4"/></svg>',
    disc: '<svg class="hud-ico" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2"/><path d="M8 2v2M14 8h-2"/></svg>',
    send: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M2.5 8h10M9 4.5L12.5 8 9 11.5"/></svg>',
    dl: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 2v8M5 7l3 3 3-3M2.5 11.5v2h11v-2"/></svg>'
  };

  let rlSubTab = "lists"; // lists | tracks | archive
  let rlGroupBy = "list"; // list | work
  let rlFilters = {
    search: "",
    sourceStatus: "",
    priority: "",
    media: "",
    listName: "",
    workType: ""
  };
  let rlSelectedIds = new Set();
  let rlEditingId = "";
  let rlCdPickListName = "";
  let rlCdPickQuery = "";

  function rlEsc(s) {
    if (typeof esc === "function") return esc(s);
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function rlFmtDur(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function rlParseDur(str) {
    const raw = String(str || "").trim();
    if (!raw) return 240;
    if (/^\d+$/.test(raw)) return Number(raw);
    const m = raw.match(/^(\d{1,3})\s*[:：.]\s*(\d{1,2})$/);
    if (m) return Number(m[1]) * 60 + Math.min(59, Number(m[2]));
    return 240;
  }

  function suggestMediaForSec(totalSec, preferredMedia) {
    if (preferredMedia) {
      const hit = RL_MEDIA_OPTS.find(x => x.id === preferredMedia);
      if (hit) return { id: hit.id, label: hit.label };
    }
    const mins = Math.ceil((Number(totalSec) || 0) / 60);
    if (mins <= 44) return { id: "CAS-C46", label: "建议 C46 / C60" };
    if (mins <= 58) return { id: "CAS-C60", label: "建议 C60 / DAT-60" };
    if (mins <= 72) return { id: "MD-74", label: "建议 MD-74 / C90" };
    if (mins <= 88) return { id: "CAS-C90", label: "建议 C90 / MD-80 / DAT-90" };
    return { id: "HIMD-1G", label: "建议 Hi-MD / DAT-120 或拆盘" };
  }

  function ensureRecordingList() {
    if (typeof DB === "undefined" || !DB) return [];
    if (!Array.isArray(DB.recording_list)) {
      DB.recording_list = [];
    }
    return DB.recording_list;
  }

  window.getRecordingList = ensureRecordingList;

  function getDistinctListNames(list) {
    const set = new Set();
    (list || []).forEach(it => {
      const n = String(it.list_name || "").trim();
      if (n) set.add(n);
    });
    return Array.from(set);
  }

  function getDistinctWorkNames(list) {
    const set = new Set();
    (list || []).forEach(it => {
      const n = String(it.source_work || "").trim();
      if (n && !/^馆藏CD\s+/i.test(n)) set.add(n);
    });
    return Array.from(set);
  }

  function workTypeBadgeCls(wt) {
    if (wt === "电影") return "b-purple";
    if (wt === "番剧" || wt === "动画电影" || wt === "动画") return "b-cyan";
    if (wt === "日剧" || wt === "韩剧" || wt === "欧美/其他剧" || wt === "美剧" || wt === "英剧" || wt === "国产剧") return "b-magenta";
    if (wt === "游戏") return "b-green";
    return "b-amber";
  }

  function formatWorkTag(it) {
    const wt = String(it.work_type || "").trim();
    const sw = String(it.source_work || "").trim();
    const wr = String(it.work_role || "").trim();
    if (!wt && !wr) return "";
    const parts = [];
    if (wt && wt !== "非影视") parts.push(wt);
    if (sw && !/^馆藏CD\s+/i.test(sw)) parts.push(sw);
    if (wr) parts.push(wr);
    return parts.join(" · ");
  }

  function inferWorkMetaFromText(text) {
    const raw = String(text || "").trim();
    if (!raw) return { work_type: "", work_name: "", work_role: "" };
    let workType = "";
    let workRole = "";

    if (/Original\s+Game\s+Soundtrack|游戏原声|\bGame\s+OST\b/i.test(raw)) {
      workType = "游戏";
    } else if (/TV\s*Animation|Anime|アニメ|动画|劇場版|剧场版|Ghibli|新海诚|吉卜力/i.test(raw)) {
      workType = "动画";
    } else if (/K-?Drama|韩剧|韓劇|드라마/i.test(raw)) {
      workType = "韩剧";
    } else if (/J-?Drama|日剧|日劇|ドラマ/i.test(raw)) {
      workType = "日剧";
    } else if (/美剧|美劇|TV\s+Series|Netflix\s+Series|HBO/i.test(raw)) {
      workType = "美剧";
    } else if (/Original\s+Motion\s+Picture|Motion\s+Picture|Film\s+Score|电影原声|電影原聲|Movie\s+Soundtrack/i.test(raw)) {
      workType = "电影";
    }

    if (/\bOP\b|Opening\s+Theme|片头曲|片頭曲/i.test(raw)) workRole = "片头 OP";
    else if (/\bED\b|Ending\s+Theme|片尾曲|片尾/i.test(raw)) workRole = "片尾 ED";
    else if (/Theme\s+Song|主题曲|主題曲/i.test(raw)) workRole = "主题曲";
    else if (/Insert\s+Song|插曲/i.test(raw)) workRole = "插曲";
    else if (/Original.*Soundtrack|\bOST\b|Soundtrack|原声带|原聲帶|原声/i.test(raw)) workRole = "OST 配乐";

    let workName = "";
    const fromM = raw.match(/(?:From\s+["“「『]|《)([^"”」』》]+)["”」』》]/i);
    if (fromM && fromM[1]) {
      workName = fromM[1].trim();
    } else if (workType || workRole) {
      workName = raw
        .replace(/\s*[\(\[（【][^)\]）】]*(?:Soundtrack|OST|Motion\s+Picture|Original|Animation|Theme|原声|电视剧|电影|动画)[^)\]）】]*[\)\]）】]/gi, "")
        .replace(/\s*[-—–]\s*(?:Original\s+(?:Motion\s+Picture\s+|Game\s+)?Soundtrack|OST|电视剧原声带|电影原声带|动画原声).*$/i, "")
        .replace(/\s+(?:Original\s+(?:Motion\s+Picture\s+|Game\s+)?Soundtrack|\bOST\b|电视剧原声带|电影原声带).*$/i, "")
        .trim();
    }
    return { work_type: workType, work_name: workName, work_role: workRole };
  }

  function nextRlId(list) {
    let maxN = 0;
    (list || []).forEach(it => {
      const m = String(it.id || "").match(/^RL-(\d+)$/i);
      if (m) maxN = Math.max(maxN, parseInt(m[1], 10));
    });
    return "RL-" + String(maxN + 1).padStart(3, "0");
  }

  function sourceBadgeCls(st) {
    if (st === "无损就绪" || st === "馆藏CD已有") return "b-green";
    if (st === "流媒体直录") return "b-cyan";
    if (st === "缺音源") return "b-magenta";
    return "b-amber";
  }

  function priorityBadgeCls(p) {
    if (p === "P0-优先") return "b-magenta";
    if (p === "P1-必录") return "b-purple";
    return "";
  }

  function statusBadgeCls(st) {
    if (st === "已录制") return "b-green";
    if (st === "已排轨") return "b-cyan";
    return "b-amber";
  }

  function injectRecordingListStyles() {
    if (document.getElementById("rlHudStyles")) return;
    const st = document.createElement("style");
    st.id = "rlHudStyles";
    st.textContent = `
      .rl-quick-add {
        position: relative; isolation: isolate;
        background: var(--border); clip-path: var(--chamfer-sm);
        padding: 10px 12px; margin-bottom: 12px;
      }
      .rl-quick-add::before {
        content: ""; position: absolute; inset: 1px; z-index: -1;
        background: linear-gradient(var(--cyan), var(--cyan)) 0 0 / 48px 2px no-repeat, var(--chassis);
        clip-path: var(--chamfer-sm-in); pointer-events: none;
      }
      .rl-qa-hd {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        margin-bottom: 7px; font-family: var(--font-mono); font-size: 10.5px; color: var(--cyan);
      }
      .rl-qa-grid {
        display: grid;
        grid-template-columns: 1.5fr 1fr 1.15fr 1fr 74px 115px auto;
        gap: 6px; align-items: center;
      }
      .rl-qa-grid input, .rl-qa-grid select {
        height: 32px; padding: 0 8px; font-size: 12px; border-radius: 0;
        background: #0D0B14; border: 1px solid var(--border); color: var(--ink);
      }
      .rl-qa-grid input:focus, .rl-qa-grid select:focus { border-color: var(--cyan); }

      .rl-sel-bar {
        position: relative; isolation: isolate;
        background: var(--yellow); clip-path: var(--chamfer-sm);
        padding: 9px 12px; margin-bottom: 12px;
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
      }
      .rl-sel-bar::before {
        content: ""; position: absolute; inset: 1px; z-index: -1;
        background: linear-gradient(var(--yellow), var(--yellow)) 0 0 / 54px 2px no-repeat, #18141f;
        clip-path: var(--chamfer-sm-in); pointer-events: none;
      }

      .rl-groups-stack { display: flex; flex-direction: column; gap: 13px; }
      .rl-group-card {
        --g-frame: var(--border); --g-accent: var(--cyan);
        position: relative; isolation: isolate;
        background: var(--g-frame); clip-path: var(--chamfer);
        padding: 13px 15px; display: flex; flex-direction: column; gap: 9px;
      }
      .rl-group-card::before {
        content: ""; position: absolute; inset: 1px; z-index: -1;
        background: linear-gradient(var(--g-accent), var(--g-accent)) 0 0 / 54px 2px no-repeat, var(--chassis);
        clip-path: var(--chamfer-in); pointer-events: none;
      }
      .rl-group-card.is-inbox { --g-accent: var(--amber); }
      .rl-group-hd {
        display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px 12px;
        padding-bottom: 8px; border-bottom: 1px solid var(--border-soft);
      }
      .rl-group-title {
        font-family: var(--font-display); font-size: 15px; font-weight: 700; color: var(--ink);
        display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap;
      }
      .rl-group-meta {
        font-family: var(--font-mono); font-size: 11px; color: var(--muted);
        display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 2px;
      }
      .rl-group-acts { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

      .rl-track-rows { display: flex; flex-direction: column; gap: 5px; }
      .rl-track-item {
        display: flex; align-items: center; gap: 8px;
        background: rgba(11, 10, 16, 0.82);
        border: 1px solid var(--border-soft); border-left: 2px solid var(--cyan);
        padding: 6px 9px; transition: border-color 0.13s, background 0.13s;
      }
      .rl-track-item:hover { border-color: rgba(0, 240, 255, 0.55); background: var(--elevated); }
      .rl-track-item.is-selected { border-color: var(--yellow); border-left-color: var(--yellow); background: rgba(252, 238, 10, 0.07); }
      .rl-track-item.is-done { opacity: 0.62; border-left-color: var(--green); }
      .rl-track-main { flex: 1; min-width: 0; cursor: pointer; }
      .rl-track-title {
        font-size: 13px; font-weight: 700; color: var(--ink);
        display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
      }
      .rl-track-sub {
        font-family: var(--font-mono); font-size: 10.5px; color: var(--muted);
        margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .rl-track-right {
        display: flex; align-items: center; gap: 6px; flex-shrink: 0; flex-wrap: wrap;
      }
      .rl-dur-tag {
        font-family: var(--font-mono); font-size: 11.5px; font-weight: 700; color: var(--yellow);
        min-width: 42px; text-align: right;
      }
      .rl-inline-sel {
        height: 24px; padding: 0 20px 0 6px; width: auto; min-width: 86px;
        font-family: var(--font-mono); font-size: 10.5px; font-weight: 600;
        background: #0D0B14; border: 1px solid var(--border); color: var(--ink); border-radius: 0;
        -webkit-appearance: none; appearance: none; cursor: pointer;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 16 16' fill='none' stroke='%238E869E' stroke-width='2'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E");
        background-repeat: no-repeat; background-position: right 5px center;
      }
      .rl-inline-sel:focus { border-color: var(--cyan); }
      .rl-inline-sel.s-ok { border-color: rgba(42, 245, 152, 0.45); color: var(--green); }
      .rl-inline-sel.s-miss { border-color: rgba(255, 59, 78, 0.5); color: var(--crimson); }
      .rl-inline-sel.s-wait { border-color: rgba(255, 184, 0, 0.45); color: var(--amber); }
      .rl-inline-sel.s-stream { border-color: rgba(0, 240, 255, 0.45); color: var(--cyan); }

      .rl-empty-hero {
        background: var(--chassis); border: 1px dashed var(--border);
        padding: 28px 18px; text-align: center;
        display: flex; flex-direction: column; align-items: center; gap: 10px;
      }

      @media (max-width: 1100px) {
        .rl-qa-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .rl-qa-grid > button { grid-column: 1 / -1; }
      }
      @media (max-width: 768px) {
        #view-reclist .jp-subnav-bar { display: contents !important; }
        #view-reclist .jp-subtabs {
          position: sticky !important; top: var(--hud-h, 80px) !important; z-index: 40;
          background: var(--void); padding: 6px 0 !important; margin-bottom: 6px !important;
          border-bottom: 1px solid rgba(0, 240, 255, 0.16);
          display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 4px !important;
          width: 100% !important;
        }
        #view-reclist .jp-subtab {
          min-height: 32px !important; padding: 4px 2px !important; font-size: 10.5px !important;
          justify-content: center !important; border: 1px solid var(--border) !important;
          background: #0D0B14 !important; margin-bottom: 0 !important;
        }
        #view-reclist .jp-subtab.active {
          border-color: var(--cyan) !important; background: rgba(0, 240, 255, 0.1) !important; color: var(--cyan) !important;
        }
        #view-reclist .jp-subtab .hud-code,
        #view-reclist .jp-subtab .hud-ico { display: none !important; }
        #view-reclist .mob-compact-bar { margin-bottom: 8px; }
        #view-reclist:not(.mob-drawer-open) .jp-nav-actions,
        #view-reclist:not(.mob-drawer-open) .filters { display: none !important; }
        #view-reclist .jp-nav-actions {
          display: flex !important; flex-wrap: wrap !important; width: 100% !important;
          margin-left: 0 !important; margin-bottom: 8px !important; gap: 6px !important;
        }
        #view-reclist .jp-nav-actions .hk-lbl { display: inline !important; font-size: 11.5px !important; }
        #view-reclist .jp-nav-actions .jp-keycap-btn,
        #view-reclist .jp-nav-actions .jp-primary-btn {
          flex: 1 1 calc(50% - 6px) !important; min-height: 36px !important; height: auto !important;
          padding: 6px 8px !important; justify-content: center !important; font-size: 12px !important;
        }
        .rl-qa-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 6px; }
        .rl-qa-grid > input:first-child { grid-column: 1 / -1; }
        .rl-track-item { flex-wrap: wrap; align-items: flex-start; padding: 8px; }
        .rl-track-right { width: 100%; justify-content: space-between; padding-top: 5px; border-top: 1px dashed rgba(255, 255, 255, 0.08); }
      }
    `;
    document.head.appendChild(st);
  }

  function getFilteredItems(list, mode) {
    const q = (rlFilters.search || "").trim().toLowerCase();
    return list.filter(it => {
      if (mode === "archive") {
        if (it.status === "待录制") return false;
      } else {
        if (it.status !== "待录制") return false;
      }
      if (rlFilters.sourceStatus && it.source_status !== rlFilters.sourceStatus) return false;
      if (rlFilters.priority && it.priority !== rlFilters.priority) return false;
      if (rlFilters.media && (it.target_media || "") !== rlFilters.media) return false;
      if (rlFilters.workType) {
        const wt = String(it.work_type || "").trim();
        if (rlFilters.workType === "__MEDIA_ONLY__") {
          if (!wt || wt === "非影视") return false;
        } else if (wt !== rlFilters.workType) {
          return false;
        }
      }
      if (rlFilters.listName) {
        if (rlFilters.listName === "__UNGROUPED__" && (it.list_name || "").trim()) return false;
        if (rlFilters.listName !== "__UNGROUPED__" && (it.list_name || "").trim() !== rlFilters.listName) return false;
      }
      if (q) {
        const hay = `${it.id} ${it.title} ${it.artist} ${it.work_type || ""} ${it.source_work} ${it.work_role || ""} ${it.list_name} ${it.mood_tags} ${it.notes} ${it.cd_id} ${it.linked_rec_id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderSubNav(list) {
    const pending = list.filter(x => x.status === "待录制");
    const archived = list.filter(x => x.status !== "待录制");
    const listNames = getDistinctListNames(pending);
    return `
      <div class="jp-subnav-bar">
        <div class="jp-subtabs">
          <button class="jp-subtab ${rlSubTab === "lists" ? "active" : ""}" onclick="switchRlSubTab('lists')">${RL_ICO.list}待录列表 <span class="cnt">${listNames.length}</span><span class="hud-code">// LISTS-01</span></button>
          <button class="jp-subtab ${rlSubTab === "tracks" ? "active" : ""}" onclick="switchRlSubTab('tracks')">${RL_ICO.tracks}全部待录单曲 <span class="cnt">${pending.length}</span><span class="hud-code">// TRACKS-02</span></button>
          <button class="jp-subtab ${rlSubTab === "archive" ? "active" : ""}" onclick="switchRlSubTab('archive')">${RL_ICO.archive}已排轨 / 已录制 <span class="cnt">${archived.length}</span><span class="hud-code">// ARCHIVE-03</span></button>
        </div>
        <div class="mob-compact-bar">
          <button type="button" class="btn mob-drawer-toggle" onclick="toggleMobDrawer('view-reclist', this, '筛选 / 工具')">筛选 / 工具 ▾</button>
          <button type="button" class="btn btn-primary mob-primary-cta" onclick="rlOpenBatchPasteModal('')">＋ 批量粘贴歌单</button>
        </div>
        <div class="jp-nav-actions">
          <button class="jp-keycap-btn is-cyan" onclick="rlOpenCdPickerModal('')" title="从实体音乐库挑选 CD 加入待录清单（自动标记馆藏CD已有）"><span class="hk-cap">${RL_ICO.disc}</span><span class="hk-lbl">馆藏 CD 选曲</span></button>
          <button class="jp-keycap-btn" onclick="rlOpenBatchPasteModal('')" title="粘贴多行歌单文本，一键批量生成待录列表"><span class="hk-cap">${RL_ICO.paste}</span><span class="hk-lbl">批量粘贴歌单</span></button>
          <button class="jp-keycap-btn" onclick="rlExportCsv()" title="导出待录清单 CSV"><span class="hk-cap">${RL_ICO.dl}</span><span class="hk-lbl">Export CSV</span></button>
          <button class="jp-primary-btn" onclick="rlOpenEditModal('')">${RL_ICO.plus}录入待录歌曲</button>
        </div>
      </div>
    `;
  }

  function renderQuickAddBar(list) {
    const names = getDistinctListNames(list);
    const works = getDistinctWorkNames(list);
    return `
      <div class="rl-quick-add">
        <div class="rl-qa-hd">
          <span>QUICK_CAPTURE // 随手速记单曲或加入待录列表（可顺手选影视类型与作品名，留空「所属列表」= 零散单曲灵感池）</span>
          <span style="color:var(--muted);">按 Enter 立即入池</span>
        </div>
        <div class="rl-qa-grid" style="grid-template-columns:1.4fr 0.95fr 1fr 86px 1fr 70px 104px auto;" onkeydown="if(event.key==='Enter'){event.preventDefault();rlQuickAddSubmit();}">
          <input id="rlQaTitle" placeholder="歌曲名 *（如：First Love）">
          <input id="rlQaArtist" placeholder="歌手 / 乐队">
          <input id="rlQaList" list="rlListNameSuggestions" placeholder="所属列表（选填）">
          <select id="rlQaWorkType" title="影视类型（选填）">
            <option value="">影视类型</option>
            ${RL_WORK_TYPES.filter(Boolean).map(w => `<option value="${rlEsc(w)}">${rlEsc(w)}</option>`).join("")}
          </select>
          <input id="rlQaWork" list="rlWorkNameSuggestions" placeholder="影视/专辑出处（如：星际牛仔）">
          <input id="rlQaDur" value="04:00" placeholder="04:00" title="时长 MM:SS">
          <select id="rlQaSource" title="音源就绪状态">
            ${RL_SOURCE_STATUSES.map(s => `<option value="${rlEsc(s)}">${rlEsc(s)}</option>`).join("")}
          </select>
          <button type="button" class="btn btn-sm btn-cyan" onclick="rlQuickAddSubmit()">+ 速记</button>
        </div>
        <datalist id="rlListNameSuggestions">
          ${names.map(n => `<option value="${rlEsc(n)}"></option>`).join("")}
        </datalist>
        <datalist id="rlWorkNameSuggestions">
          ${works.map(w => `<option value="${rlEsc(w)}"></option>`).join("")}
        </datalist>
      </div>
    `;
  }

  function renderFilterBar(list, filtered) {
    const names = getDistinctListNames(list);
    const totalSec = filtered.reduce((acc, x) => acc + (Number(x.dur_sec) || 0), 0);
    const readyCnt = filtered.filter(x => x.source_status === "无损就绪" || x.source_status === "馆藏CD已有").length;
    return `
      <div class="hud-sticky-toolbar">
        <div class="filters">
          <div class="search-wrap">
            <input type="search" id="rlSearchInp" value="${rlEsc(rlFilters.search)}" placeholder="搜索歌名、艺人、列表名、影视作品名、OP/ED、备注..." oninput="rlOnFilter('search', this.value)">
          </div>
          <select onchange="rlOnFilter('workType', this.value)">
            <option value="">全部影视类型</option>
            <option value="__MEDIA_ONLY__" ${rlFilters.workType === "__MEDIA_ONLY__" ? "selected" : ""}>仅看影视/动画/游戏关联</option>
            ${RL_WORK_TYPES.filter(Boolean).map(w => `<option value="${rlEsc(w)}" ${rlFilters.workType === w ? "selected" : ""}>类型：${rlEsc(w)}</option>`).join("")}
          </select>
          <select onchange="rlOnFilter('listName', this.value)">
            <option value="">全部列表 / 单曲</option>
            <option value="__UNGROUPED__" ${rlFilters.listName === "__UNGROUPED__" ? "selected" : ""}>仅看零散单曲池</option>
            ${names.map(n => `<option value="${rlEsc(n)}" ${rlFilters.listName === n ? "selected" : ""}>列表：${rlEsc(n)}</option>`).join("")}
          </select>
          <select onchange="rlOnFilter('sourceStatus', this.value)">
            <option value="">全部音源状态</option>
            ${RL_SOURCE_STATUSES.map(s => `<option value="${rlEsc(s)}" ${rlFilters.sourceStatus === s ? "selected" : ""}>${rlEsc(s)}</option>`).join("")}
          </select>
          <select onchange="rlOnFilter('priority', this.value)">
            <option value="">全部优先级</option>
            ${RL_PRIORITIES.map(p => `<option value="${rlEsc(p)}" ${rlFilters.priority === p ? "selected" : ""}>${rlEsc(p)}</option>`).join("")}
          </select>
          <select onchange="rlOnFilter('media', this.value)">
            <option value="">全部意向媒介</option>
            ${RL_MEDIA_OPTS.filter(m => m.id).map(m => `<option value="${rlEsc(m.id)}" ${rlFilters.media === m.id ? "selected" : ""}>${rlEsc(m.label)}</option>`).join("")}
          </select>
          <button type="button" class="btn" onclick="rlResetFilters()">重置</button>
        </div>
        <div class="result-meta">
          <div>当前显示：<b>${filtered.length}</b> 首 · 合计 <b style="color:var(--yellow);">${rlFmtDur(totalSec)}</b> · 音源就绪 <b style="color:var(--green);">${readyCnt}/${filtered.length}</b></div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${rlSubTab === "lists" ? `
              <div class="view-toggle" style="display:inline-flex;">
                <button type="button" class="vt-btn ${rlGroupBy === "list" ? "active" : ""}" onclick="rlSetGroupBy('list')">按待录列表分组</button>
                <button type="button" class="vt-btn ${rlGroupBy === "work" ? "active" : ""}" onclick="rlSetGroupBy('work')">按影视作品聚合</button>
              </div>
            ` : ""}
            ${filtered.length ? `<button type="button" class="btn btn-sm" onclick="rlToggleSelectVisible()">全选 / 取消当前 ${filtered.length} 首</button>` : ""}
          </div>
        </div>
      </div>
    `;
  }

  function renderSelectionBar(list) {
    const selected = list.filter(it => rlSelectedIds.has(it.id));
    if (!selected.length) return "";
    const totalSec = selected.reduce((s, x) => s + (Number(x.dur_sec) || 0), 0);
    const sug = suggestMediaForSec(totalSec, "");
    return `
      <div class="rl-sel-bar">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-family:var(--font-mono);font-size:12px;">
          <span style="color:var(--yellow);font-weight:700;">SELECTED // 已选 ${selected.length} 首</span>
          <span>合计 <b style="color:var(--ink);">${rlFmtDur(totalSec)}</b></span>
          <span class="badge b-cyan">${rlEsc(sug.label)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-primary" onclick="rlSendSelectedToNewSession()">${RL_ICO.send}送入录音工坊 · 新建企划</button>
          <button type="button" class="btn btn-sm btn-cyan" onclick="rlSendSelectedToExistingSession()">追加到已有企划</button>
          <button type="button" class="btn btn-sm" onclick="rlBatchAssignWork()">标影视作品</button>
          <button type="button" class="btn btn-sm" onclick="rlBatchAssignList()">归入列表</button>
          <button type="button" class="btn btn-sm" onclick="rlBatchMarkStatus('已录制')">标已录制</button>
          <button type="button" class="btn btn-sm btn-danger" onclick="rlBatchDeleteSelected()">删除</button>
          <button type="button" class="btn btn-sm" onclick="rlClearSelection()">清空</button>
        </div>
      </div>
    `;
  }

  function srcSelCls(st) {
    if (st === "无损就绪" || st === "馆藏CD已有") return "s-ok";
    if (st === "缺音源") return "s-miss";
    if (st === "流媒体直录") return "s-stream";
    return "s-wait";
  }

  function renderTrackRowHtml(it, idx) {
    const checked = rlSelectedIds.has(it.id);
    const isDone = it.status !== "待录制";
    const workTag = formatWorkTag(it);
    const trackCover = it.cover_url || "";
    return `
      <div class="rl-track-item ${checked ? "is-selected" : ""} ${isDone ? "is-done" : ""}">
        <input type="checkbox" class="jp-wh-cb" ${checked ? "checked" : ""} onchange="rlToggleSelect('${rlEsc(it.id)}', this.checked)">
        <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--muted);width:22px;flex-shrink:0;">${String(idx + 1).padStart(2, "0")}</span>
        ${trackCover ? `<img src="${rlEsc(trackCover)}" alt="cover" style="width:30px;height:30px;object-fit:cover;border:1px solid rgba(0,240,255,0.35);flex-shrink:0;" onerror="this.style.display='none'">` : ""}
        <div class="rl-track-main" onclick="rlOpenEditModal('${rlEsc(it.id)}')">
          <div class="rl-track-title">
            <span>${rlEsc(it.title)}</span>
            ${workTag ? `<span class="badge ${workTypeBadgeCls(it.work_type)}">${rlEsc(workTag)}</span>` : ""}
            ${it.priority && it.priority !== "P2-备选" ? `<span class="badge ${priorityBadgeCls(it.priority)}">${rlEsc(it.priority)}</span>` : ""}
            ${it.target_media ? `<span class="badge">${rlEsc(it.target_media)}</span>` : ""}
            ${it.cd_id ? `<span class="badge b-cyan">${rlEsc(it.cd_id)}</span>` : ""}
            ${it.linked_rec_id ? `<span class="badge b-green" onclick="event.stopPropagation();rlJumpToSession('${rlEsc(it.linked_rec_id)}')" title="点击跳转至录音工坊查看此企划">${rlEsc(it.linked_rec_id)} ↗</span>` : ""}
          </div>
          <div class="rl-track-sub">
            ${rlEsc(it.artist || "未知艺人")}${!workTag && it.source_work ? ` · [${rlEsc(it.source_work)}]` : ""}${rlGroupBy === "work" && it.list_name ? ` · 列表：${rlEsc(it.list_name)}` : ""}${it.mood_tags ? ` · ${rlEsc(it.mood_tags)}` : ""}${it.notes ? ` · ${rlEsc(it.notes)}` : ""}
          </div>
        </div>
        <div class="rl-track-right">
          ${typeof window.mwRenderStreamActions === "function" ? window.mwRenderStreamActions(it) : ""}
          <select class="rl-inline-sel ${srcSelCls(it.source_status)}" onchange="rlQuickChangeField('${rlEsc(it.id)}', 'source_status', this.value)" title="快速切换音源就绪状态">
            ${RL_SOURCE_STATUSES.map(s => `<option value="${rlEsc(s)}" ${it.source_status === s ? "selected" : ""}>${rlEsc(s)}</option>`).join("")}
          </select>
          <span class="rl-dur-tag">${rlFmtDur(it.dur_sec)}</span>
          ${it.status === "待录制"
            ? `<button type="button" class="rec-mini-btn" onclick="rlSendIdsToExistingSession(['${rlEsc(it.id)}'])" title="追加到已有录制企划">入轨</button>`
            : `<button type="button" class="rec-mini-btn" onclick="rlQuickChangeField('${rlEsc(it.id)}', 'status', '待录制')" title="重新放回待录清单">重录</button>`
          }
          <button type="button" class="rec-mini-btn" onclick="rlOpenEditModal('${rlEsc(it.id)}')">改</button>
          <button type="button" class="rec-mini-btn del" onclick="rlDeleteItem('${rlEsc(it.id)}')">✕</button>
        </div>
      </div>
    `;
  }

  function renderWorkGroupedView(filtered) {
    const workMap = new Map();
    const unlinked = [];
    filtered.forEach(it => {
      const wt = String(it.work_type || "").trim();
      const sw = String(it.source_work || "").trim();
      if (!sw || /^馆藏CD\s+/i.test(sw) || wt === "非影视") {
        if (wt && wt !== "非影视") {
          const key = `[${wt}] 未命名作品`;
          if (!workMap.has(key)) workMap.set(key, { type: wt, name: "未命名作品", items: [] });
          workMap.get(key).items.push(it);
        } else {
          unlinked.push(it);
        }
      } else {
        const key = `${wt || "影视/出处"}::${sw}`;
        if (!workMap.has(key)) workMap.set(key, { type: wt || "出处", name: sw, items: [] });
        workMap.get(key).items.push(it);
      }
    });

    const cards = [];
    workMap.forEach((grp, key) => {
      const items = grp.items;
      const totalSec = items.reduce((s, x) => s + (Number(x.dur_sec) || 0), 0);
      const readyCnt = items.filter(x => x.source_status === "无损就绪" || x.source_status === "馆藏CD已有").length;
      const sug = suggestMediaForSec(totalSec, "");
      const allSelected = items.every(x => rlSelectedIds.has(x.id));
      cards.push(`
        <div class="rl-group-card">
          <div class="rl-group-hd">
            <div>
              <div class="rl-group-title">
                <input type="checkbox" class="jp-wh-cb" ${allSelected ? "checked" : ""} onchange="rlToggleSelectWorkGroup('${rlEsc(grp.name).replace(/'/g, "\\'")}', this.checked)" title="全选此作品曲目">
                <span class="badge ${workTypeBadgeCls(grp.type)}">${rlEsc(grp.type)}</span>
                <span>${rlEsc(grp.name)}</span>
                <span class="badge b-cyan">${items.length} 首 · ${rlFmtDur(totalSec)}</span>
                <span class="badge b-purple">${rlEsc(sug.label)}</span>
              </div>
              <div class="rl-group-meta">
                <span>音源就绪 <b style="color:${readyCnt === items.length ? "var(--green)" : "var(--amber)"};">${readyCnt}/${items.length}</b></span>
                <span>·</span>
                <span>跨歌单按影视作品聚合</span>
              </div>
            </div>
            <div class="rl-group-acts">
              <button type="button" class="btn btn-sm btn-cyan" onclick="rlSendWorkGroupToStudio('${rlEsc(grp.name).replace(/'/g, "\\'")}', '${rlEsc(grp.type).replace(/'/g, "\\'")}')">${RL_ICO.send}按作品送去排轨</button>
            </div>
          </div>
          <div class="rl-track-rows">
            ${items.map((it, idx) => renderTrackRowHtml(it, idx)).join("")}
          </div>
        </div>
      `);
    });

    if (unlinked.length) {
      const totalSec = unlinked.reduce((s, x) => s + (Number(x.dur_sec) || 0), 0);
      cards.push(`
        <div class="rl-group-card is-inbox">
          <div class="rl-group-hd">
            <div>
              <div class="rl-group-title">
                <span style="color:var(--amber);">未关联影视作品 // NON-MEDIA</span>
                <span class="badge b-amber">${unlinked.length} 首 · ${rlFmtDur(totalSec)}</span>
              </div>
              <div class="rl-group-meta"><span>普通单曲或尚未标注电影 / 剧集 / 动画出处的曲目 · 勾选后点「标影视作品」可批量关联</span></div>
            </div>
          </div>
          <div class="rl-track-rows">
            ${unlinked.map((it, idx) => renderTrackRowHtml(it, idx)).join("")}
          </div>
        </div>
      `);
    }

    return `<div class="rl-groups-stack">${cards.join("")}</div>`;
  }

  function renderListsView(filtered) {
    if (!filtered.length) {
      return `
        <div class="rl-empty-hero">
          <div style="font-family:var(--font-display);font-size:15px;font-weight:700;color:var(--ink);">RECORDING_LIST // 待录清单为空</div>
          <div style="font-size:12.5px;color:var(--muted);max-width:520px;line-height:1.6;">
            平时听歌、看动漫或日剧想到要录进实体介质的曲目，可以直接在上方速记单曲；也可以粘贴整份歌单、分享链接或 Roon 导出文件，攒够时长一键送进「录音工坊」排轨。
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;">
            <button type="button" class="btn btn-sm btn-primary" onclick="rlOpenBatchPasteModal('')">+ 批量粘贴一份歌单</button>
            <button type="button" class="btn btn-sm btn-cyan" onclick="rlOpenCdPickerModal('')">+ 从馆藏 CD 库选曲</button>
          </div>
        </div>
      `;
    }

    if (rlGroupBy === "work") return renderWorkGroupedView(filtered);

    const groupMap = new Map();
    const ungrouped = [];
    filtered.forEach(it => {
      const gn = String(it.list_name || "").trim();
      if (!gn) {
        ungrouped.push(it);
      } else {
        if (!groupMap.has(gn)) groupMap.set(gn, []);
        groupMap.get(gn).push(it);
      }
    });

    const cards = [];
    groupMap.forEach((items, name) => {
      const totalSec = items.reduce((s, x) => s + (Number(x.dur_sec) || 0), 0);
      const readyCnt = items.filter(x => x.source_status === "无损就绪" || x.source_status === "馆藏CD已有").length;
      const prefMedia = items.find(x => x.target_media)?.target_media || "";
      const sug = suggestMediaForSec(totalSec, prefMedia);
      const allSelected = items.every(x => rlSelectedIds.has(x.id));
      cards.push(`
        <div class="rl-group-card">
          <div class="rl-group-hd">
            <div>
              <div class="rl-group-title">
                <input type="checkbox" class="jp-wh-cb" ${allSelected ? "checked" : ""} onchange="rlToggleSelectGroup('${rlEsc(name).replace(/'/g, "\\'")}', this.checked)" title="全选此列表">
                <span>${rlEsc(name)}</span>
                <span class="badge b-cyan">${items.length} 首 · ${rlFmtDur(totalSec)}</span>
                <span class="badge b-purple">${rlEsc(sug.label)}</span>
              </div>
              <div class="rl-group-meta">
                <span>音源就绪 <b style="color:${readyCnt === items.length ? "var(--green)" : "var(--amber)"};">${readyCnt}/${items.length}</b></span>
                <span>·</span>
                <span>按 A/B 双面约 ${rlFmtDur(Math.ceil(totalSec / 2))} / 面</span>
              </div>
            </div>
            <div class="rl-group-acts">
              <button type="button" class="btn btn-sm" onclick="rlRenameGroup('${rlEsc(name).replace(/'/g, "\\'")}')">重命名</button>
              <button type="button" class="btn btn-sm" onclick="rlOpenBatchPasteModal('${rlEsc(name).replace(/'/g, "\\'")}')">+ 粘贴加歌</button>
              <button type="button" class="btn btn-sm btn-cyan" onclick="rlSendGroupToStudio('${rlEsc(name).replace(/'/g, "\\'")}')">${RL_ICO.send}整组送去排轨</button>
            </div>
          </div>
          <div class="rl-track-rows">
            ${items.map((it, idx) => renderTrackRowHtml(it, idx)).join("")}
          </div>
        </div>
      `);
    });

    if (ungrouped.length) {
      const totalSec = ungrouped.reduce((s, x) => s + (Number(x.dur_sec) || 0), 0);
      const allSelected = ungrouped.every(x => rlSelectedIds.has(x.id));
      cards.push(`
        <div class="rl-group-card is-inbox">
          <div class="rl-group-hd">
            <div>
              <div class="rl-group-title">
                <input type="checkbox" class="jp-wh-cb" ${allSelected ? "checked" : ""} onchange="rlToggleSelectGroup('__UNGROUPED__', this.checked)" title="全选零散单曲池">
                <span style="color:var(--amber);">零散单曲灵感池 // UNGROUPED</span>
                <span class="badge b-amber">${ungrouped.length} 首 · ${rlFmtDur(totalSec)}</span>
              </div>
              <div class="rl-group-meta"><span>尚未归入具体歌单的灵感单曲 · 勾选任意几首即可打包归类或直接送进录音工坊</span></div>
            </div>
            <div class="rl-group-acts">
              <button type="button" class="btn btn-sm" onclick="rlOpenCdPickerModal('')">+ 馆藏 CD 选曲</button>
            </div>
          </div>
          <div class="rl-track-rows">
            ${ungrouped.map((it, idx) => renderTrackRowHtml(it, idx)).join("")}
          </div>
        </div>
      `);
    }

    return `<div class="rl-groups-stack">${cards.join("")}</div>`;
  }

  function renderFlatTableView(filtered, isArchive) {
    if (!filtered.length) {
      return `<div class="st-empty" style="padding:36px 12px;">${isArchive ? "暂无已排轨或已录制的归档记录" : "当前筛选条件下没有匹配的待录歌曲"}</div>`;
    }
    return `
      <div class="table-wrap">
        <table class="data-table mobile-card-table">
          <thead>
            <tr>
              <th style="width:32px;">选</th>
              <th>歌曲 / 艺人 / 影视出处</th>
              <th>所属列表</th>
              <th>时长</th>
              <th>音源状态</th>
              <th>意向媒介</th>
              <th>优先级</th>
              <th>状态 / 关联企划</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(it => {
              const checked = rlSelectedIds.has(it.id);
              const workTag = formatWorkTag(it);
              return `
                <tr class="${checked ? "row-selected" : ""}" onclick="rlOpenEditModal('${rlEsc(it.id)}')">
                  <td onclick="event.stopPropagation()">
                    <input type="checkbox" class="jp-wh-cb" ${checked ? "checked" : ""} onchange="rlToggleSelect('${rlEsc(it.id)}', this.checked)">
                  </td>
                  <td class="col-model mct-full" data-label="歌曲 / 艺人">
                    <div style="display:flex;align-items:center;gap:8px;">
                      ${it.cover_url ? `<img src="${rlEsc(it.cover_url)}" alt="cover" style="width:30px;height:30px;object-fit:cover;border:1px solid rgba(0,240,255,0.35);flex-shrink:0;" onerror="this.style.display='none'">` : ""}
                      <div>
                        <div class="t-model-main">${rlEsc(it.title)} ${workTag ? `<span class="badge ${workTypeBadgeCls(it.work_type)}">${rlEsc(workTag)}</span>` : ""}</div>
                        <div class="t-model-sub">${rlEsc(it.artist || "未知艺人")}${!workTag && it.source_work ? ` · ${rlEsc(it.source_work)}` : ""}${it.cd_id ? ` · ${rlEsc(it.cd_id)}` : ""}</div>
                      </div>
                    </div>
                  </td>
                  <td data-label="所属列表">${it.list_name ? `<span class="badge b-cyan">${rlEsc(it.list_name)}</span>` : `<span style="color:var(--muted);">零散单曲</span>`}</td>
                  <td data-label="时长" style="font-family:var(--font-mono);color:var(--yellow);font-weight:700;">${rlFmtDur(it.dur_sec)}</td>
                  <td data-label="音源状态" onclick="event.stopPropagation()">
                    <select class="rl-inline-sel ${srcSelCls(it.source_status)}" onchange="rlQuickChangeField('${rlEsc(it.id)}', 'source_status', this.value)">
                      ${RL_SOURCE_STATUSES.map(s => `<option value="${rlEsc(s)}" ${it.source_status === s ? "selected" : ""}>${rlEsc(s)}</option>`).join("")}
                    </select>
                  </td>
                  <td data-label="意向媒介" style="font-family:var(--font-mono);font-size:11px;">${rlEsc(it.target_media || "不限")}</td>
                  <td data-label="优先级"><span class="badge ${priorityBadgeCls(it.priority)}">${rlEsc(it.priority || "P1-必录")}</span></td>
                  <td data-label="状态 / 企划" onclick="event.stopPropagation()">
                    <span class="badge ${statusBadgeCls(it.status)}">${rlEsc(it.status)}</span>
                    ${it.linked_rec_id ? `<button type="button" class="rec-mini-btn" style="margin-left:4px;color:var(--cyan);" onclick="rlJumpToSession('${rlEsc(it.linked_rec_id)}')">${rlEsc(it.linked_rec_id)} ↗</button>` : ""}
                  </td>
                  <td class="mct-actions" onclick="event.stopPropagation()">
                    <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
                      ${typeof window.mwRenderStreamActions === "function" ? window.mwRenderStreamActions(it) : ""}
                      ${it.status === "待录制"
                        ? `<button type="button" class="btn btn-sm btn-cyan" onclick="rlSendIdsToExistingSession(['${rlEsc(it.id)}'])">入轨</button>`
                        : `<button type="button" class="btn btn-sm" onclick="rlQuickChangeField('${rlEsc(it.id)}', 'status', '待录制')">重录</button>`
                      }
                      <button type="button" class="btn btn-sm" onclick="rlOpenEditModal('${rlEsc(it.id)}')">编辑</button>
                      <button type="button" class="btn btn-sm btn-danger" onclick="rlDeleteItem('${rlEsc(it.id)}')">✕</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  /* ==================== MODALS: EDIT / BATCH PASTE / CD PICKER ==================== */

  function ensureEditModal() {
    if (document.getElementById("rlEditModal")) return;
    const el = document.createElement("div");
    el.id = "rlEditModal";
    el.className = "modal-backdrop";
    el.innerHTML = `
      <div class="modal" style="max-width:640px;width:95%;">
        <div class="modal-header">
          <h2 id="rlEditModalTitle">录入待录歌曲</h2>
          <button class="btn btn-sm" onclick="closeRlEditModal()">✕</button>
        </div>
        <div class="form-grid">
          <div class="form-group full"><label>歌曲名称 *</label><input id="rlFTitle" placeholder="如：Plastic Love / Tank!"></div>
          <div class="form-group"><label>艺人 / 歌手</label><input id="rlFArtist" placeholder="如：竹内玛莉亚 / Seatbelts"></div>
          <div class="form-group"><label>所属待录列表（留空 = 零散单曲池）</label><input id="rlFListName" list="rlListNameSuggestions" placeholder="如：深夜东京电台 Vol.2"></div>
          <div class="form-group"><label>影视类型（电影/日剧/韩剧/美剧/动画）</label>
            <select id="rlFWorkType">
              <option value="">不关联 / 留空</option>
              ${RL_WORK_TYPES.filter(Boolean).map(w => `<option value="${rlEsc(w)}">${rlEsc(w)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group"><label>影视作品 / 专辑出处</label><input id="rlFWork" list="rlWorkNameSuggestions" placeholder="如：星际牛仔 / 悠长假期 / 鬼怪"></div>
          <div class="form-group"><label>曲目角色（OP / ED / 插曲 / OST）</label>
            <select id="rlFWorkRole">
              <option value="">留空</option>
              ${RL_WORK_ROLES.filter(Boolean).map(r => `<option value="${rlEsc(r)}">${rlEsc(r)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group"><label>曲目时长 (MM:SS)</label><input id="rlFDur" value="04:00" placeholder="04:18"></div>
          <div class="form-group"><label>音源就绪状态</label>
            <select id="rlFSource">${RL_SOURCE_STATUSES.map(s => `<option value="${rlEsc(s)}">${rlEsc(s)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>意向物理媒介</label>
            <select id="rlFMedia">${RL_MEDIA_OPTS.map(m => `<option value="${rlEsc(m.id)}">${rlEsc(m.label)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>优先级</label>
            <select id="rlFPriority">${RL_PRIORITIES.map(p => `<option value="${rlEsc(p)}">${rlEsc(p)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>当前状态</label>
            <select id="rlFStatus">${RL_STATUSES.map(s => `<option value="${rlEsc(s)}">${rlEsc(s)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>关联馆藏 CD 编号（选填）</label><input id="rlFCdId" placeholder="如：CD-012"></div>
          <div class="form-group"><label>情绪 / 曲风标签</label><input id="rlFMood" placeholder="如：深夜, 蓝调, City Pop"></div>
          <div class="form-group full">
            <label>单曲 / 专辑独立封面 URL（每首歌独立存储，不与其他曲目混用）</label>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <input id="rlFCoverUrl" style="flex:1;min-width:200px;" placeholder="https://... 或点击右侧自动检索单曲封面">
              <button type="button" class="btn btn-sm btn-yellow" onclick="rlSearchCoverInModal()">自动检索单曲封面</button>
            </div>
            <div id="rlCoverPicker" style="display:none;margin-top:6px;"></div>
          </div>
          <div class="form-group full">
            <label>流媒体直达链接（留空时点击按钮将自动按歌名+歌手跳转对应平台搜索）</label>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
              <input id="rlFAppleUrl" placeholder="Apple Music 链接 (https://music.apple.com/...)">
              <input id="rlFYtmUrl" placeholder="YouTube Music 链接 (https://music.youtube.com/...)">
              <input id="rlFSpotifyUrl" placeholder="Spotify 链接 (https://open.spotify.com/...)">
            </div>
          </div>
          <div class="form-group full"><label>备注（名场面 / 版本要求 / 音源路径）</label><textarea id="rlFNotes" rows="2"></textarea></div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-danger" id="rlBtnDel" onclick="rlDeleteEditingItem()">删除</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn" onclick="closeRlEditModal()">取消</button>
            <button type="button" class="btn btn-primary" onclick="rlSaveEditModal()">保存</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(el);
  }

  let rlBpLinkCache = null; // { platform, platform_label, kind, list_name, target_track_id, tracks, mode: 'track'|'album', url }
  let rlBpImportedMeta = new Map(); // lineKey -> { source_work, notes }

  function getRlMusicWorkerUrl() {
    try {
      const a = (localStorage.getItem("NOW_SPEC_WORKER_URL") || "").trim();
      if (a) return a.replace(/\/+$/, "");
      const b = (localStorage.getItem("NOW_JP_CF_TRACK_URL") || "").trim();
      if (b) return b.replace(/\/+$/, "");
    } catch (_) {}
    if (typeof DB !== "undefined" && DB && DB.jp_cf_track_url) {
      return String(DB.jp_cf_track_url).trim().replace(/\/+$/, "");
    }
    return "";
  }

  function detectMusicPlatformUrl(text) {
    const first = String(text || "").trim().split(/\r?\n/).map(s => s.trim()).find(Boolean) || "";
    if (!/^https?:\/\//i.test(first)) return null;
    try {
      const u = new URL(first);
      const h = u.hostname.toLowerCase();
      if (/(?:music|itunes)\.apple\.com$/i.test(h)) return { platform: "apple_music", label: "Apple Music", url: first };
      if (/spotify\.com$/i.test(h)) return { platform: "spotify", label: "Spotify", url: first };
      if (/(?:youtube\.com|youtu\.be)$/i.test(h)) return { platform: "youtube_music", label: "YouTube Music", url: first };
    } catch (_) {}
    return null;
  }

  function ensureBatchPasteModal() {
    if (document.getElementById("rlBatchPasteModal")) return;
    const el = document.createElement("div");
    el.id = "rlBatchPasteModal";
    el.className = "modal-backdrop";
    el.innerHTML = `
      <div class="modal" style="max-width:680px;width:95%;">
        <div class="modal-header">
          <h2>BATCH_PASTE // 批量导入待录列表（链接 / Roon 文件 / 文本）</h2>
          <button class="btn btn-sm" onclick="closeRlBatchPasteModal()">✕</button>
        </div>
        <div style="background:rgba(0,240,255,0.05);border:1px solid rgba(0,240,255,0.28);padding:9px 10px;margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;font-family:var(--font-mono);font-size:10.5px;color:var(--cyan);">
            <span>LINK_OR_FILE // 粘贴 Apple Music / YouTube Music / Spotify 分享链接，或导入 Roon / M3U 文件</span>
            <button type="button" class="rec-mini-btn" style="white-space:nowrap;flex-shrink:0;" onclick="if(typeof configureSpecWorkerUrl==='function')configureSpecWorkerUrl()" title="配置或查看 Cloudflare Worker 地址">Worker 设置</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <input id="rlBpLinkInp" placeholder="粘贴 Apple Music / YouTube Music / Spotify 专辑或歌单链接..." style="flex:1;min-width:220px;height:32px;padding:0 8px;font-size:12px;" onkeydown="if(event.key==='Enter'){event.preventDefault();rlParseMusicLinkFromModal();}">
            <button type="button" class="btn btn-sm btn-cyan" id="rlBpParseBtn" onclick="rlParseMusicLinkFromModal()">解析链接</button>
            <label class="btn btn-sm" style="cursor:pointer;margin:0;white-space:nowrap;" title="支持 Roon 导出的 Soundiiz CSV、M3U/M3U8、Apple Music 导出的 TXT">
              导入文件 (.csv/.m3u/.txt)
              <input type="file" id="rlBpFileInp" accept=".csv,.m3u,.m3u8,.txt" style="display:none;" onchange="rlHandlePlaylistFile(this.files && this.files[0]);this.value='';">
            </label>
          </div>
          <div id="rlBpLinkStatus" style="margin-top:6px;font-family:var(--font-mono);font-size:11px;color:var(--muted);display:none;"></div>
          <div id="rlBpModeSwitch" style="margin-top:6px;display:none;gap:6px;flex-wrap:wrap;align-items:center;"></div>
        </div>
        <div class="form-grid">
          <div class="form-group full">
            <label>归入待录列表名称（留空则进入「零散单曲灵感池」）</label>
            <input id="rlBpListName" list="rlListNameSuggestions" placeholder="如：90s 日剧雨夜精选 / Cowboy Bebop OST 整专" oninput="rlRenderBpQuickLists()">
            <div id="rlBpQuickLists" style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;"></div>
          </div>
          <div class="form-group full">
            <label>统一关联影视作品（选填 · 解析 OST 链接会自动猜测，也可手动选填整批打标）</label>
            <div style="display:grid;grid-template-columns:110px 1fr 110px;gap:6px;">
              <select id="rlBpWorkType">
                <option value="">影视类型</option>
                ${RL_WORK_TYPES.filter(Boolean).map(w => `<option value="${rlEsc(w)}">${rlEsc(w)}</option>`).join("")}
              </select>
              <input id="rlBpWorkName" list="rlWorkNameSuggestions" placeholder="作品标准名（如：悠长假期 / 鬼怪 / 星际牛仔）">
              <select id="rlBpWorkRole">
                <option value="">曲目角色</option>
                ${RL_WORK_ROLES.filter(Boolean).map(r => `<option value="${rlEsc(r)}">${rlEsc(r)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="form-group"><label>默认音源状态</label>
            <select id="rlBpSource">${RL_SOURCE_STATUSES.map(s => `<option value="${rlEsc(s)}">${rlEsc(s)}</option>`).join("")}</select>
          </div>
          <div class="form-group"><label>默认意向媒介</label>
            <select id="rlBpMedia">${RL_MEDIA_OPTS.map(m => `<option value="${rlEsc(m.id)}">${rlEsc(m.label)}</option>`).join("")}</select>
          </div>
          <div class="form-group full" id="rlBpDropZone" ondragover="event.preventDefault();this.style.outline='1px dashed var(--cyan)';" ondragleave="this.style.outline='';" ondrop="event.preventDefault();this.style.outline='';rlHandlePlaylistFile(event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]);">
            <label>歌单曲目预览 / 手动粘贴区（可直接把 Roon 导出的 .csv/.m3u 拖入此处，或粘贴链接/文本）</label>
            <textarea id="rlBpText" rows="7" placeholder="示例：
1. Tank! - Seatbelts 03:30
2. Plastic Love - 竹内玛莉亚 04:53
3. Stay With Me - 松原美纪
4. First Love / 宇多田光 (04:18)
（也可直接粘贴 Apple Music / YouTube Music / Spotify 链接，会自动识别）" oninput="rlUpdateBatchPastePreview()"></textarea>
          </div>
        </div>
        <div id="rlBpPreview" style="margin-top:8px;font-family:var(--font-mono);font-size:11px;color:var(--cyan);">等待粘贴歌单文本、分享链接或拖入文件...</div>
        <div class="modal-footer">
          <button type="button" class="btn" onclick="closeRlBatchPasteModal()">取消</button>
          <button type="button" class="btn btn-primary" onclick="rlConfirmBatchPaste()">批量导入待录清单</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
  }

  function ensureRlCdPickerModal() {
    if (document.getElementById("rlCdPickerModal")) return;
    const el = document.createElement("div");
    el.id = "rlCdPickerModal";
    el.className = "modal-backdrop";
    el.innerHTML = `
      <div class="modal" style="max-width:680px;width:95%;">
        <div class="modal-header">
          <h2>CD_LIBRARY_PICK // 从实体音乐库选曲加入待录清单</h2>
          <button class="btn btn-sm" onclick="closeRlCdPickerModal()">✕</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1.2fr;gap:8px;margin-bottom:10px;">
          <input id="rlCdListTarget" list="rlListNameSuggestions" placeholder="归入列表名（留空=零散单曲池）">
          <input type="search" id="rlCdSearchInp" placeholder="搜索艺人、专辑名、风格、唱片编号..." oninput="rlRenderCdPickerList(this.value)">
        </div>
        <div id="rlCdPickList" style="max-height:380px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;"></div>
        <div class="modal-footer">
          <span style="font-size:11px;color:var(--muted);">从馆藏 CD 选入的曲目将自动标记为「馆藏CD已有」并关联 CD 编号</span>
          <button type="button" class="btn" onclick="closeRlCdPickerModal()">关闭</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
  }

  function parseTrackLine(rawLine) {
    let line = String(rawLine || "").trim();
    if (!line) return null;
    // 去掉行首序号如 "01. " / "1、" / "1) " / "- "
    line = line.replace(/^\s*(?:\d{1,3}[\.\)、\)]\s*|[-•*]\s*)/, "").trim();
    if (!line) return null;

    // 提取末尾或括号中的时长 MM:SS
    let durSec = 240;
    const durMatch = line.match(/(?:[\[\(（]\s*)?(\d{1,2}[:：]\d{2})(?:\s*[\]\)）])?\s*$/);
    if (durMatch) {
      durSec = rlParseDur(durMatch[1]);
      line = line.slice(0, durMatch.index).trim();
    }

    // 拆分 歌名 - 艺人 或 歌名 / 艺人
    let title = line;
    let artist = "";
    const sepMatch = line.match(/\s+[-—–/|]\s+/);
    if (sepMatch) {
      title = line.slice(0, sepMatch.index).trim();
      artist = line.slice(sepMatch.index + sepMatch[0].length).trim();
    }
    if (!title) return null;
    return { title, artist, dur_sec: durSec };
  }

  /* ==================== BRIDGE TO RECORDING STUDIO ==================== */

  function pushTracksToNewSession(items, suggestedTitle) {
    if (!items || !items.length) return;
    const sessions = typeof window.getRecordingSessions === "function"
      ? window.getRecordingSessions()
      : (Array.isArray(DB.recording_sessions) ? DB.recording_sessions : (DB.recording_sessions = []));

    const totalSec = items.reduce((s, x) => s + (Number(x.dur_sec) || 240), 0);
    const prefMedia = items.find(x => x.target_media)?.target_media || "";
    const mediaSpec = suggestMediaForSec(totalSec, prefMedia);
    const mediaId = mediaSpec.id || "CAS-C60";
    const isTwoSided = mediaId.startsWith("CAS-") || mediaId.startsWith("MC-");
    const halfLimit = mediaId === "CAS-C46" ? 23 * 60 : mediaId === "CAS-C90" ? 45 * 60 : 30 * 60;

    let accA = 0;
    const tracks = items.map(it => {
      const d = Number(it.dur_sec) || 240;
      let side = "A";
      if (isTwoSided) {
        if (accA + d <= halfLimit || accA === 0) {
          side = "A";
          accA += d;
        } else {
          side = "B";
        }
      }
      return {
        side,
        title: it.title,
        artist: it.artist || "",
        source_work: formatWorkTag(it) || it.source_work || (it.cd_id ? `馆藏CD ${it.cd_id}` : ""),
        dur_sec: d,
        cd_id: it.cd_id || ""
      };
    });

    let maxNum = 0;
    sessions.forEach(s => {
      const m = String(s.id || "").match(/^REC-(\d+)$/i);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    const newId = "REC-" + String(maxNum + 1).padStart(3, "0");
    const listTitle = suggestedTitle || items.find(x => x.list_name)?.list_name || `${items[0].title} 等 ${items.length} 首精选`;
    const hasMediaWork = items.some(x => x.work_type && x.work_type !== "非影视");

    const newSess = {
      id: newId,
      title: listTitle,
      creator: "NOW 主理人",
      memory_type: hasMediaWork ? "影视/动漫主题" : "个人深夜歌单",
      ip_source: Array.from(new Set(items.map(x => formatWorkTag(x) || x.source_work).filter(Boolean))).slice(0, 4).join(" / "),
      genre: "Anime OST",
      mood_tags: Array.from(new Set(items.flatMap(x => String(x.mood_tags || "").split(/[,，、]+/)).map(s => s.trim()).filter(Boolean))).slice(0, 4).join(", "),
      memory_story: "",
      media_id: mediaId,
      media_sub: isTwoSided ? "Type II 铬带 (CrO2)" : "",
      nr_mode: isTwoSided ? "Dolby Off" : "",
      blank_media_model: "",
      rec_level_note: "",
      status: "策划排轨中",
      is_public_recipe: true,
      recorder_sku: "",
      recorder_label: "",
      source_sku: "",
      source_label: "",
      chain_id: "",
      chain_label: "",
      digital_fmt: "未备份",
      digital_ref: "",
      likes: 0,
      clones: 0,
      backups: 0,
      created_at: new Date().toISOString().slice(0, 10),
      _updated_at: Date.now(),
      tracks
    };

    sessions.unshift(newSess);
    items.forEach(it => {
      it.status = "已排轨";
      it.linked_rec_id = newId;
      it._updated_at = Date.now();
      rlSelectedIds.delete(it.id);
    });

    if (typeof persistDB === "function") {
      persistDB(`已将 ${items.length} 首曲目送入录音工坊，生成企划 ${newId}`);
    } else {
      renderRecordingListModule();
    }
    if (typeof switchTab === "function") switchTab("recording");
    if (typeof window.recOpenInStudio === "function") window.recOpenInStudio(newId);
  }

  /* ==================== PUBLIC RENDER & ACTIONS ==================== */

  window.renderRecordingListModule = function renderRecordingListModule() {
    injectRecordingListStyles();
    const list = ensureRecordingList();
    const pendingCnt = list.filter(x => x.status === "待录制").length;
    const cntEl = document.getElementById("cntRecList");
    if (cntEl) cntEl.textContent = pendingCnt;

    const root = document.getElementById("view-reclist");
    if (!root) return;

    const filtered = getFilteredItems(list, rlSubTab === "archive" ? "archive" : "active");
    let body = "";
    if (rlSubTab === "lists") body = renderListsView(filtered);
    else if (rlSubTab === "tracks") body = renderFlatTableView(filtered, false);
    else body = renderFlatTableView(filtered, true);

    root.innerHTML =
      renderSubNav(list) +
      (rlSubTab !== "archive" ? renderQuickAddBar(list) : "") +
      renderFilterBar(list, filtered) +
      renderSelectionBar(list) +
      body;
  };

  window.switchRlSubTab = function (tab) {
    rlSubTab = tab;
    renderRecordingListModule();
  };

  window.rlSetGroupBy = function (mode) {
    rlGroupBy = mode === "work" ? "work" : "list";
    renderRecordingListModule();
  };

  window.rlOnFilter = function (key, val) {
    rlFilters[key] = val;
    renderRecordingListModule();
    if (key === "search") {
      const inp = document.getElementById("rlSearchInp");
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  };

  window.rlResetFilters = function () {
    rlFilters = { search: "", sourceStatus: "", priority: "", media: "", listName: "", workType: "" };
    renderRecordingListModule();
  };

  window.rlQuickAddSubmit = function () {
    const titleEl = document.getElementById("rlQaTitle");
    const title = (titleEl && titleEl.value || "").trim();
    if (!title) {
      if (typeof showToast === "function") showToast("请先填写歌曲名称", "warn");
      if (titleEl) titleEl.focus();
      return;
    }
    const list = ensureRecordingList();
    const rawWork = (document.getElementById("rlQaWork")?.value || "").trim();
    const rawWt = document.getElementById("rlQaWorkType")?.value || "";
    const inferred = !rawWt && rawWork ? inferWorkMetaFromText(rawWork) : { work_type: "", work_role: "" };
    const item = {
      id: nextRlId(list),
      title,
      artist: (document.getElementById("rlQaArtist")?.value || "").trim(),
      list_name: (document.getElementById("rlQaList")?.value || "").trim(),
      work_type: rawWt || inferred.work_type || "",
      source_work: rawWork,
      work_role: inferred.work_role || "",
      dur_sec: rlParseDur(document.getElementById("rlQaDur")?.value || "04:00"),
      source_status: document.getElementById("rlQaSource")?.value || "待找无损",
      target_media: "",
      priority: "P1-必录",
      status: "待录制",
      cd_id: "",
      linked_rec_id: "",
      mood_tags: "",
      notes: "",
      created_at: new Date().toISOString().slice(0, 10),
      _updated_at: Date.now()
    };
    list.unshift(item);
    if (typeof persistDB === "function") persistDB(`已速记待录歌曲：${item.title}`);
    else renderRecordingListModule();
    setTimeout(() => {
      const t = document.getElementById("rlQaTitle");
      if (t) t.focus();
    }, 30);
  };

  window.rlToggleSelect = function (id, checked) {
    if (checked) rlSelectedIds.add(id);
    else rlSelectedIds.delete(id);
    renderRecordingListModule();
  };

  window.rlToggleSelectGroup = function (groupName, checked) {
    const list = ensureRecordingList();
    const filtered = getFilteredItems(list, rlSubTab === "archive" ? "archive" : "active");
    filtered.forEach(it => {
      const gn = String(it.list_name || "").trim();
      const hit = groupName === "__UNGROUPED__" ? !gn : gn === groupName;
      if (hit) {
        if (checked) rlSelectedIds.add(it.id);
        else rlSelectedIds.delete(it.id);
      }
    });
    renderRecordingListModule();
  };

  window.rlToggleSelectVisible = function () {
    const list = ensureRecordingList();
    const filtered = getFilteredItems(list, rlSubTab === "archive" ? "archive" : "active");
    const allSel = filtered.length > 0 && filtered.every(it => rlSelectedIds.has(it.id));
    filtered.forEach(it => {
      if (allSel) rlSelectedIds.delete(it.id);
      else rlSelectedIds.add(it.id);
    });
    renderRecordingListModule();
  };

  window.rlClearSelection = function () {
    rlSelectedIds.clear();
    renderRecordingListModule();
  };

  window.rlQuickChangeField = function (id, field, val) {
    const it = ensureRecordingList().find(x => x.id === id);
    if (!it) return;
    it[field] = val;
    if (field === "status" && val === "待录制") it.linked_rec_id = "";
    it._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`已更新 ${it.title}`);
    else renderRecordingListModule();
  };

  window.rlOpenEditModal = function (id) {
    ensureEditModal();
    const list = ensureRecordingList();
    rlEditingId = id || "";
    const it = id ? list.find(x => x.id === id) : null;
    document.getElementById("rlEditModalTitle").textContent = it ? `编辑待录歌曲 // ${it.id}` : "录入待录歌曲";
    document.getElementById("rlFTitle").value = it ? it.title : "";
    document.getElementById("rlFArtist").value = it ? (it.artist || "") : "";
    document.getElementById("rlFWorkType").value = it ? (it.work_type || "") : "";
    document.getElementById("rlFWork").value = it ? (it.source_work || "") : "";
    document.getElementById("rlFWorkRole").value = it ? (it.work_role || "") : "";
    document.getElementById("rlFListName").value = it ? (it.list_name || "") : "";
    document.getElementById("rlFDur").value = it ? rlFmtDur(it.dur_sec) : "04:00";
    document.getElementById("rlFSource").value = it ? (it.source_status || "待找无损") : "待找无损";
    document.getElementById("rlFMedia").value = it ? (it.target_media || "") : "";
    document.getElementById("rlFPriority").value = it ? (it.priority || "P1-必录") : "P1-必录";
    document.getElementById("rlFStatus").value = it ? (it.status || "待录制") : "待录制";
    document.getElementById("rlFCdId").value = it ? (it.cd_id || "") : "";
    document.getElementById("rlFMood").value = it ? (it.mood_tags || "") : "";
    const covInp = document.getElementById("rlFCoverUrl");
    if (covInp) covInp.value = it ? (it.cover_url || "") : "";
    const amInp = document.getElementById("rlFAppleUrl");
    if (amInp) amInp.value = it ? (it.apple_music_url || "") : "";
    const ytmInp = document.getElementById("rlFYtmUrl");
    if (ytmInp) ytmInp.value = it ? (it.youtube_music_url || "") : "";
    const spInp = document.getElementById("rlFSpotifyUrl");
    if (spInp) spInp.value = it ? (it.spotify_url || "") : "";
    const covPicker = document.getElementById("rlCoverPicker");
    if (covPicker) { covPicker.style.display = "none"; covPicker.innerHTML = ""; }
    document.getElementById("rlFNotes").value = it ? (it.notes || "") : "";
    document.getElementById("rlBtnDel").style.display = it ? "inline-flex" : "none";
    document.getElementById("rlEditModal").classList.add("open");
  };

  window.rlSearchCoverInModal = async function () {
    const title = (document.getElementById("rlFTitle")?.value || "").trim();
    const artist = (document.getElementById("rlFArtist")?.value || "").trim();
    const wt = document.getElementById("rlFWorkType")?.value || "";
    const sw = (document.getElementById("rlFWork")?.value || "").trim();
    if (!title) {
      if (typeof showToast === "function") showToast("请先填写歌曲名称", "warn");
      return;
    }
    const picker = document.getElementById("rlCoverPicker");
    if (!picker) return;
    if (typeof window.mwSearchTrackArtCandidates !== "function") {
      if (typeof showToast === "function") showToast("封面检索模块未加载", "warn");
      return;
    }
    picker.style.display = "block";
    picker.innerHTML = `<div style="font-size:11.5px;color:var(--cyan);padding:6px;">正在检索《${rlEsc(title)}》单曲封面...</div>`;
    const list = await window.mwSearchTrackArtCandidates(title, artist, wt, sw);
    if (!list || !list.length) {
      picker.innerHTML = `<div style="font-size:11.5px;color:var(--muted);padding:6px;">未找到匹配单曲封面，请尝试简化歌名或手动粘贴图片链接。</div>`;
      return;
    }
    picker.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px;padding:6px;background:rgba(0,240,255,0.04);border:1px solid rgba(0,240,255,0.2);">
        ${list.slice(0, 6).map(opt => `
          <div onclick="rlPickCoverInModal('${rlEsc(opt.url)}','${rlEsc(opt.appleMusicUrl || "")}')" style="border:1px solid rgba(255,255,255,0.16);background:#050910;padding:4px;cursor:pointer;display:flex;flex-direction:column;gap:3px;">
            <img src="${rlEsc(opt.url)}" style="width:100%;height:84px;object-fit:cover;display:block;">
            <span title="${rlEsc(opt.label)}" style="font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${rlEsc(opt.label)}</span>
          </div>
        `).join("")}
      </div>
    `;
  };

  window.rlPickCoverInModal = function (url, amUrl) {
    const inp = document.getElementById("rlFCoverUrl");
    if (inp) inp.value = url;
    const amInp = document.getElementById("rlFAppleUrl");
    if (amInp && amUrl && !amInp.value.trim()) amInp.value = amUrl;
    const picker = document.getElementById("rlCoverPicker");
    if (picker) picker.style.display = "none";
    if (typeof showToast === "function") showToast("已选用单曲封面，点击保存生效");
  };

  window.closeRlEditModal = function () {
    const el = document.getElementById("rlEditModal");
    if (el) el.classList.remove("open");
  };

  window.rlSaveEditModal = function () {
    const title = (document.getElementById("rlFTitle")?.value || "").trim();
    if (!title) {
      if (typeof showToast === "function") showToast("请填写歌曲名称", "warn");
      return;
    }
    const list = ensureRecordingList();
    const coverUrl = (document.getElementById("rlFCoverUrl")?.value || "").trim();
    const payload = {
      title,
      artist: (document.getElementById("rlFArtist")?.value || "").trim(),
      work_type: document.getElementById("rlFWorkType")?.value || "",
      source_work: (document.getElementById("rlFWork")?.value || "").trim(),
      work_role: document.getElementById("rlFWorkRole")?.value || "",
      list_name: (document.getElementById("rlFListName")?.value || "").trim(),
      dur_sec: rlParseDur(document.getElementById("rlFDur")?.value || "04:00"),
      source_status: document.getElementById("rlFSource")?.value || "待找无损",
      target_media: document.getElementById("rlFMedia")?.value || "",
      priority: document.getElementById("rlFPriority")?.value || "P1-必录",
      status: document.getElementById("rlFStatus")?.value || "待录制",
      cd_id: (document.getElementById("rlFCdId")?.value || "").trim(),
      mood_tags: (document.getElementById("rlFMood")?.value || "").trim(),
      cover_url: coverUrl,
      cover_source: coverUrl ? "manual" : "",
      apple_music_url: (document.getElementById("rlFAppleUrl")?.value || "").trim(),
      apple_music_source: (document.getElementById("rlFAppleUrl")?.value || "").trim() ? "manual" : "",
      youtube_music_url: (document.getElementById("rlFYtmUrl")?.value || "").trim(),
      spotify_url: (document.getElementById("rlFSpotifyUrl")?.value || "").trim(),
      notes: (document.getElementById("rlFNotes")?.value || "").trim(),
      _updated_at: Date.now()
    };
    const idx = rlEditingId ? list.findIndex(x => x.id === rlEditingId) : -1;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...payload };
    } else {
      list.unshift({
        id: nextRlId(list),
        linked_rec_id: "",
        created_at: new Date().toISOString().slice(0, 10),
        ...payload
      });
    }
    closeRlEditModal();
    if (typeof persistDB === "function") persistDB(`已保存待录歌曲：${title}`);
    else renderRecordingListModule();
  };

  window.rlDeleteEditingItem = async function () {
    if (!rlEditingId) return;
    await rlDeleteItem(rlEditingId);
    closeRlEditModal();
  };

  window.rlDeleteItem = async function (id) {
    const list = ensureRecordingList();
    const idx = list.findIndex(x => x.id === id);
    if (idx < 0) return;
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "DELETE_TRACK // 删除待录歌曲", message: `确定删除「${list[idx].title}」？`, confirmText: "确认删除", danger: true })
      : true;
    if (!ok) return;
    const removed = list.splice(idx, 1)[0];
    rlSelectedIds.delete(id);
    if (typeof persistDB === "function") persistDB(`已删除待录歌曲：${removed.title}`);
    else renderRecordingListModule();
  };

  window.rlBatchDeleteSelected = async function () {
    const list = ensureRecordingList();
    const targets = list.filter(x => rlSelectedIds.has(x.id));
    if (!targets.length) return;
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "BATCH_DELETE // 批量删除", message: `确定删除已勾选的 ${targets.length} 首待录歌曲？`, confirmText: "确认删除", danger: true })
      : true;
    if (!ok) return;
    DB.recording_list = list.filter(x => !rlSelectedIds.has(x.id));
    rlSelectedIds.clear();
    if (typeof persistDB === "function") persistDB(`已批量删除 ${targets.length} 首待录歌曲`);
    else renderRecordingListModule();
  };

  window.rlBatchMarkStatus = function (newStatus) {
    const list = ensureRecordingList();
    let cnt = 0;
    list.forEach(it => {
      if (rlSelectedIds.has(it.id)) {
        it.status = newStatus;
        it._updated_at = Date.now();
        cnt++;
      }
    });
    rlSelectedIds.clear();
    if (cnt && typeof persistDB === "function") persistDB(`已将 ${cnt} 首歌曲标记为：${newStatus}`);
    else renderRecordingListModule();
  };

  window.rlToggleSelectWorkGroup = function (workName, checked) {
    const list = ensureRecordingList();
    const filtered = getFilteredItems(list, rlSubTab === "archive" ? "archive" : "active");
    filtered.forEach(it => {
      if ((it.source_work || "").trim() === workName) {
        if (checked) rlSelectedIds.add(it.id);
        else rlSelectedIds.delete(it.id);
      }
    });
    renderRecordingListModule();
  };

  window.rlSendWorkGroupToStudio = function (workName, workType) {
    const list = ensureRecordingList();
    const items = list.filter(x => x.status === "待录制" && (x.source_work || "").trim() === workName);
    if (!items.length) {
      if (typeof showToast === "function") showToast("该作品下暂无待录制曲目", "warn");
      return;
    }
    const title = workType && workType !== "出处" ? `【${workType}】${workName} 精选` : `${workName} 精选`;
    pushTracksToNewSession(items, title);
  };

  window.rlBatchAssignWork = async function () {
    const list = ensureRecordingList();
    const targets = list.filter(x => rlSelectedIds.has(x.id));
    if (!targets.length) return;
    const res = typeof uiFormSheet === "function"
      ? await uiFormSheet({
          title: `LINK_MEDIA_WORK // 为 ${targets.length} 首曲目批量关联影视作品`,
          confirmText: "保存关联",
          fields: [
            {
              name: "work_type",
              label: "影视类型",
              type: "select",
              value: targets[0].work_type || "日剧",
              options: RL_WORK_TYPES.map(w => ({ value: w, label: w || "留空 / 清除类型" }))
            },
            {
              name: "source_work",
              label: "影视作品标准名（如：悠长假期 / 鬼怪 / 星际牛仔）",
              type: "text",
              value: targets[0].source_work || "",
              placeholder: "留空则保留各自原出处"
            },
            {
              name: "work_role",
              label: "曲目角色（选填）",
              type: "select",
              value: targets[0].work_role || "",
              options: RL_WORK_ROLES.map(r => ({ value: r, label: r || "不统一修改" }))
            }
          ]
        })
      : null;
    if (!res) return;
    targets.forEach(it => {
      it.work_type = res.work_type || "";
      if (res.source_work && res.source_work.trim()) it.source_work = res.source_work.trim();
      if (res.work_role) it.work_role = res.work_role;
      it._updated_at = Date.now();
    });
    rlSelectedIds.clear();
    if (typeof persistDB === "function") persistDB(`已为 ${targets.length} 首曲目关联影视作品${res.source_work ? `：${res.source_work}` : ""}`);
    else renderRecordingListModule();
  };

  window.rlBatchAssignList = async function () {
    const list = ensureRecordingList();
    const targets = list.filter(x => rlSelectedIds.has(x.id));
    if (!targets.length) return;
    const newName = typeof uiPrompt === "function"
      ? await uiPrompt({
          title: "ASSIGN_LIST // 归入待录列表",
          message: `将已选 ${targets.length} 首歌曲归入同一个待录列表（留空则移回零散单曲灵感池）：`,
          placeholder: "如：90s 日剧雨夜精选",
          confirmText: "确认归入"
        })
      : null;
    if (newName === null) return;
    const clean = newName.trim();
    targets.forEach(it => {
      it.list_name = clean;
      it._updated_at = Date.now();
    });
    rlSelectedIds.clear();
    if (typeof persistDB === "function") persistDB(clean ? `已将 ${targets.length} 首归入列表「${clean}」` : `已将 ${targets.length} 首移回零散单曲池`);
    else renderRecordingListModule();
  };

  window.rlRenameGroup = async function (oldName) {
    const newName = typeof uiPrompt === "function"
      ? await uiPrompt({
          title: "RENAME_LIST // 重命名待录列表",
          message: `原列表名：${oldName}`,
          defaultValue: oldName,
          required: true,
          confirmText: "保存名称"
        })
      : null;
    if (!newName || newName.trim() === oldName) return;
    const clean = newName.trim();
    const list = ensureRecordingList();
    list.forEach(it => {
      if ((it.list_name || "").trim() === oldName) {
        it.list_name = clean;
        it._updated_at = Date.now();
      }
    });
    if (typeof persistDB === "function") persistDB(`已将列表「${oldName}」重命名为「${clean}」`);
    else renderRecordingListModule();
  };

  let rlBpBatchKind = ""; // single | ep | album | playlist | ""

  function cleanReleaseTitle(raw) {
    return String(raw || "")
      .replace(/\s*[-—–]\s*(?:Single|EP)\b.*$/i, "")
      .replace(/\s*[\(\[（【]\s*(?:Single|EP)\s*[\)\]）】]\s*$/i, "")
      .trim();
  }

  function cleanTrackTitle(raw) {
    return String(raw || "")
      .replace(/\s*[\(\[（【]\s*(?:Official\s+(?:Music\s+)?(?:Video|Audio)|Lyric\s+Video|Audio|Visualizer|MV)\s*[\)\]）】]\s*$/i, "")
      .trim();
  }

  function rlTrackKey(title, artist) {
    const t = String(title || "").toLowerCase().replace(/[\s\-_'".,!?()（）【】\[\]]+/g, "");
    const a = String(artist || "").toLowerCase().replace(/[\s\-_'".,!?()（）【】\[\]]+/g, "");
    return `${t}::${a}`;
  }

  function getExistingTrackKeySet() {
    const set = new Set();
    ensureRecordingList().forEach(it => {
      const t = String(it.title || "").toLowerCase().replace(/[\s\-_'".,!?()（）【】\[\]]+/g, "");
      if (!t) return;
      set.add(rlTrackKey(it.title, it.artist));
      set.add(`${t}::`);
    });
    return set;
  }

  function matchPhysicalCdForTrack(title, artist, sourceWork) {
    const cds = (typeof window.getMusicLibraryList === "function") ? window.getMusicLibraryList() : ((typeof DB !== "undefined" && DB && DB.music_library) || []);
    if (!cds.length) return null;
    const norm = s => String(s || "").toLowerCase().replace(/[\s\-_'".,!?()（）【】\[\]]+/g, "");
    const nWork = norm(cleanReleaseTitle(sourceWork));
    const nArt = norm(artist);
    const nTitle = norm(title);
    for (const cd of cds) {
      const cAlb = norm(cd.album);
      const cArt = norm(cd.artist);
      if (!cAlb) continue;
      const albHit = (nWork && nWork.length >= 3 && (cAlb.includes(nWork) || nWork.includes(cAlb))) ||
                     (nTitle && nTitle.length >= 4 && cAlb === nTitle);
      if (!albHit) continue;
      if (!nArt || !cArt || cArt.includes(nArt) || nArt.includes(cArt)) return cd;
    }
    return null;
  }

  function classifyImportedBatch(tracks, rawListName, kindHint) {
    const cnt = Array.isArray(tracks) ? tracks.length : 0;
    const totalSec = (tracks || []).reduce((s, x) => s + (Number(x.dur_sec) || 240), 0);
    const rawName = String(rawListName || "").trim();
    const cleanName = cleanReleaseTitle(rawName);
    const isExplicitSingle = /\s*[-—–]\s*Single\b|[\(\[（【]\s*Single\s*[\)\]）】]/i.test(rawName);
    const isExplicitEp = /\s*[-—–]\s*EP\b|[\(\[（【]\s*EP\s*[\)\]）】]/i.test(rawName);

    if (kindHint === "playlist") {
      return {
        type: "playlist",
        badge: "歌单 PLAYLIST",
        defaultListName: cleanName || rawName,
        shouldAutoFillList: Boolean(cleanName || rawName)
      };
    }
    if (kindHint === "track" || (cnt <= 2 && !isExplicitEp) || (isExplicitSingle && cnt <= 3)) {
      return {
        type: "single",
        badge: "单曲 SINGLE",
        defaultListName: "",
        shouldAutoFillList: false,
        cleanReleaseName: cleanName
      };
    }
    if (isExplicitEp || (cnt >= 3 && cnt <= 6 && totalSec <= 28 * 60)) {
      return {
        type: "ep",
        badge: "迷你专 EP",
        defaultListName: cleanName || rawName,
        shouldAutoFillList: Boolean(cleanName || rawName),
        cleanReleaseName: cleanName
      };
    }
    return {
      type: "album",
      badge: "整张专辑 ALBUM",
      defaultListName: cleanName || rawName,
      shouldAutoFillList: Boolean(cleanName || rawName),
      cleanReleaseName: cleanName
    };
  }

  function formatSmartMediaAdvice(count, totalSec, kindType, preferredMedia) {
    if (preferredMedia) {
      const hit = RL_MEDIA_OPTS.find(x => x.id === preferredMedia);
      if (hit) return hit.label;
    }
    const mins = Math.ceil((Number(totalSec) || 0) / 60);
    if (kindType === "single" || count <= 2) {
      return `单曲 ${rlFmtDur(totalSec)} · 建议归入已有歌单或攒够 ~45m 再成盘`;
    }
    if (kindType === "ep" || (count <= 6 && mins <= 28)) {
      return `EP ${rlFmtDur(totalSec)} · 约占 C46/C60 单面 (A 面)，可搭配另一张 EP 拼双面`;
    }
    if (mins > 90) {
      const c90Cnt = Math.ceil(mins / 88);
      const mdCnt = Math.ceil(mins / 74);
      return `超单盘容量 · 约需 ${c90Cnt} 盘 C90 或 ${mdCnt} 张 MD-74（导入后可勾选分段排轨）`;
    }
    return suggestMediaForSec(totalSec, "").label;
  }

  window.rlRenderBpQuickLists = function () {
    const box = document.getElementById("rlBpQuickLists");
    if (!box) return;
    const curVal = (document.getElementById("rlBpListName")?.value || "").trim();
    const pending = ensureRecordingList().filter(x => x.status === "待录制");
    const names = getDistinctListNames(pending).slice(0, 6);
    const chip = (val, label) => {
      const act = curVal === val;
      return `<button type="button" class="rec-mini-btn" style="padding:2px 7px;${act ? "border-color:var(--cyan);color:var(--cyan);background:rgba(0,240,255,0.12);" : ""}" onclick="rlPickBpQuickList('${rlEsc(val).replace(/'/g, "\\'")}')">${rlEsc(label)}</button>`;
    };
    const parts = [chip("", "零散单曲池（留空）")];
    names.forEach(n => parts.push(chip(n, `+ ${n}`)));
    box.innerHTML = parts.join("");
  };

  window.rlPickBpQuickList = function (name) {
    const inp = document.getElementById("rlBpListName");
    if (inp) inp.value = name || "";
    rlRenderBpQuickLists();
  };

  function setRlBpLinkStatus(msg, color) {
    const el = document.getElementById("rlBpLinkStatus");
    if (!el) return;
    if (!msg) { el.style.display = "none"; el.textContent = ""; return; }
    el.style.display = "block";
    el.style.color = color || "var(--cyan)";
    el.textContent = msg;
  }

  function applyParsedTracksToModal(tracks, opts) {
    rlBpImportedMeta = new Map();
    const cls = classifyImportedBatch(tracks, (opts && opts.listName) || "", (opts && opts.kindHint) || "");
    rlBpBatchKind = cls.type;
    let cdHitCount = 0;
    const cdMatchedIds = new Set();

    const lines = tracks.map((t, i) => {
      const title = cleanTrackTitle(t.title || "");
      const artist = String(t.artist || "").trim();
      const sourceWork = cleanReleaseTitle(t.source_work || cls.cleanReleaseName || (opts && opts.listName) || "");
      const cd = matchPhysicalCdForTrack(title, artist, sourceWork);
      if (cd) { cdHitCount++; cdMatchedIds.add(cd.id); }
      const dur = rlFmtDur(t.dur_sec || 240);
      const line = artist ? `${i + 1}. ${title} - ${artist} ${dur}` : `${i + 1}. ${title} ${dur}`;
      rlBpImportedMeta.set(`${title}__${artist}`.toLowerCase(), {
        source_work: sourceWork,
        notes: t.notes || "",
        cd_id: cd ? cd.id : "",
        override_source_status: cd ? "馆藏CD已有" : ""
      });
      return line;
    });

    const txtEl = document.getElementById("rlBpText");
    if (txtEl) txtEl.value = lines.join("\n");

    const listInp = document.getElementById("rlBpListName");
    if (listInp) {
      if (opts && opts.forceListName !== undefined) {
        listInp.value = opts.forceListName;
      } else if (cls.shouldAutoFillList && !listInp.value.trim()) {
        listInp.value = cls.defaultListName;
      } else if (!cls.shouldAutoFillList && opts && opts.clearIfSingle) {
        listInp.value = "";
      }
    }

    const srcSel = document.getElementById("rlBpSource");
    if (srcSel) {
      if (cdHitCount === tracks.length && tracks.length > 0) {
        srcSel.value = "馆藏CD已有";
      } else if (opts && opts.sourceStatus && RL_SOURCE_STATUSES.includes(opts.sourceStatus)) {
        srcSel.value = opts.sourceStatus;
      }
    }

    // 自动猜测 OST / 影视原声带关联
    const hintText = [
      (opts && opts.listName) || "",
      (tracks[0] && tracks[0].source_work) || "",
      (tracks[0] && tracks[0].title) || ""
    ].filter(Boolean).join(" ");
    const inferredWork = inferWorkMetaFromText(hintText);
    const wtSel = document.getElementById("rlBpWorkType");
    const wnInp = document.getElementById("rlBpWorkName");
    const wrSel = document.getElementById("rlBpWorkRole");
    if (inferredWork.work_type && wtSel && !wtSel.value) wtSel.value = inferredWork.work_type;
    if (inferredWork.work_name && wnInp && !wnInp.value.trim()) wnInp.value = inferredWork.work_name;
    if (inferredWork.work_role && wrSel && !wrSel.value) wrSel.value = inferredWork.work_role;

    rlRenderBpQuickLists();
    rlUpdateBatchPastePreview();
    return { cls, cdHitCount, cdIds: Array.from(cdMatchedIds) };
  }

  function renderRlBpModeSwitch() {
    const box = document.getElementById("rlBpModeSwitch");
    if (!box) return;
    const c = rlBpLinkCache;
    if (!c || c.kind !== "album_with_track" || !c.target_track_id || !Array.isArray(c.tracks) || c.tracks.length <= 1) {
      box.style.display = "none";
      box.innerHTML = "";
      return;
    }
    box.style.display = "flex";
    box.innerHTML = `
      <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--amber);">检测到专辑内单曲链接：</span>
      <button type="button" class="btn btn-sm ${c.mode === "track" ? "btn-cyan" : ""}" onclick="rlSwitchAppleMusicMode('track')">仅导入此单曲 (1 首)</button>
      <button type="button" class="btn btn-sm ${c.mode === "album" ? "btn-cyan" : ""}" onclick="rlSwitchAppleMusicMode('album')">导入整张专辑 (${c.tracks.length} 首)</button>
    `;
  }

  window.rlSwitchAppleMusicMode = function (mode) {
    if (!rlBpLinkCache || !Array.isArray(rlBpLinkCache.tracks)) return;
    rlBpLinkCache.mode = mode;
    if (mode === "track") {
      const hit = rlBpLinkCache.tracks.find(t => String(t.id) === String(rlBpLinkCache.target_track_id)) || rlBpLinkCache.tracks[0];
      applyParsedTracksToModal(hit ? [hit] : [], {
        listName: rlBpLinkCache.list_name || "",
        kindHint: "track",
        sourceStatus: rlBpLinkCache.default_source_status,
        clearIfSingle: true
      });
    } else {
      const cleanName = cleanReleaseTitle(rlBpLinkCache.list_name || "");
      applyParsedTracksToModal(rlBpLinkCache.tracks, {
        listName: rlBpLinkCache.list_name || "",
        kindHint: "album",
        sourceStatus: rlBpLinkCache.default_source_status,
        forceListName: cleanName
      });
    }
    renderRlBpModeSwitch();
  };

  window.rlParseMusicLinkFromModal = async function (overrideUrl) {
    const inp = document.getElementById("rlBpLinkInp");
    const raw = (overrideUrl || (inp && inp.value) || "").trim();
    const detected = detectMusicPlatformUrl(raw);
    if (!detected) {
      setRlBpLinkStatus("请粘贴有效的 Apple Music / YouTube Music / Spotify 分享链接", "var(--amber)");
      return;
    }
    if (inp && inp.value.trim() !== detected.url) inp.value = detected.url;
    const workerBase = getRlMusicWorkerUrl();
    if (!workerBase) {
      setRlBpLinkStatus("尚未配置 Cloudflare Worker 地址：请点右上角「Worker 设置」填入你的 Worker 域名，并确认已部署 /api/music-parse", "var(--amber)");
      return;
    }
    const btn = document.getElementById("rlBpParseBtn");
    if (btn) { btn.disabled = true; btn.textContent = "解析中..."; }
    setRlBpLinkStatus(`正在通过 Worker 解析 ${detected.label} 链接...`, "var(--cyan)");
    try {
      const headers = {};
      try {
        const sec = (localStorage.getItem("NOW_JP_CF_TRACK_SECRET") || "").trim();
        if (sec) headers["X-Worker-Secret"] = sec;
      } catch (_) {}
      const endpoint = `${workerBase}/api/music-parse?url=${encodeURIComponent(detected.url)}`;
      const res = await fetch(endpoint, { headers });
      if (res.status === 404) {
        setRlBpLinkStatus("当前 Worker 尚未部署 /api/music-parse 接口（返回 404），请将最新 Worker 代码粘贴部署到 Cloudflare", "var(--amber)");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !Array.isArray(data.tracks) || !data.tracks.length) {
        setRlBpLinkStatus(data.error || `解析失败（HTTP ${res.status}）`, "var(--crimson)");
        return;
      }
      rlBpLinkCache = {
        ...data,
        url: detected.url,
        mode: (data.kind === "album_with_track" && data.target_track_id && data.tracks.length > 1) ? "track" : "album"
      };
      const tracksWithNote = data.tracks.map(t => ({
        ...t,
        notes: detected.url
      }));
      rlBpLinkCache.tracks = tracksWithNote;

      let applied;
      if (rlBpLinkCache.mode === "track") {
        const hit = tracksWithNote.find(t => String(t.id) === String(data.target_track_id)) || tracksWithNote[0];
        applied = applyParsedTracksToModal(hit ? [hit] : [], {
          listName: data.list_name || "",
          kindHint: "track",
          sourceStatus: data.default_source_status,
          clearIfSingle: true
        });
      } else {
        applied = applyParsedTracksToModal(tracksWithNote, {
          listName: data.list_name || "",
          kindHint: data.kind || "",
          sourceStatus: data.default_source_status,
          clearIfSingle: true
        });
      }
      renderRlBpModeSwitch();
      const cdNote = applied.cdHitCount ? ` · 命中馆藏 ${applied.cdIds.slice(0, 2).join(",")}（已标馆藏CD已有）` : "";
      const routeHint = applied.cls.type === "single" ? " · 默认入「零散单曲池」（可在下方一键选已有列表）" : "";
      setRlBpLinkStatus(
        `[${applied.cls.badge}] ${data.platform_label || detected.label}${data.list_name ? `「${cleanReleaseTitle(data.list_name)}」` : ""} · 共 ${data.tracks.length} 首${data.note ? `（${data.note}）` : ""}${routeHint}${cdNote}`,
        "var(--green)"
      );
    } catch (err) {
      setRlBpLinkStatus("解析请求失败：" + (err && err.message ? err.message : String(err)), "var(--crimson)");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "解析链接"; }
    }
  };

  function parseCsvRows(text) {
    const rows = [];
    let row = [], cell = "", inQuotes = false;
    const s = String(text || "").replace(/^\uFEFF/, "");
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cell += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ",") { row.push(cell.trim()); cell = ""; }
        else if (ch === "\n" || ch === "\r") {
          if (ch === "\r" && s[i + 1] === "\n") i++;
          row.push(cell.trim());
          if (row.some(Boolean)) rows.push(row);
          row = []; cell = "";
        } else cell += ch;
      }
    }
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  function parseImportedPlaylistFile(filename, content) {
    const ext = (filename.split(".").pop() || "").toLowerCase();
    const baseName = filename.replace(/\.[^.]+$/, "").trim();
    const tracks = [];
    let inferredSource = "无损就绪";

    if (ext === "m3u" || ext === "m3u8" || /^#EXTM3U/i.test(content.trim())) {
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i].trim();
        if (l.startsWith("#EXTINF:")) {
          const m = l.match(/^#EXTINF:\s*(-?\d+)\s*,\s*(.+)$/);
          if (m) {
            const sec = Math.max(0, parseInt(m[1], 10)) || 240;
            const raw = m[2].trim();
            const sep = raw.match(/\s+[-—–]\s+/);
            const artist = sep ? raw.slice(0, sep.index).trim() : "";
            const title = sep ? raw.slice(sep.index + sep[0].length).trim() : raw;
            if (title) tracks.push({ title, artist, source_work: baseName, dur_sec: sec });
          }
        }
      }
      return { tracks, listName: baseName, sourceStatus: "无损就绪", formatLabel: "M3U 播放列表" };
    }

    const firstLine = (content.split(/\r?\n/)[0] || "");
    if (firstLine.includes("\t")) {
      const lines = content.split(/\r?\n/).filter(l => l.trim());
      const headers = lines[0].split("\t").map(h => h.trim().toLowerCase());
      const iTitle = headers.findIndex(h => /^(name|title|名称|歌曲|曲名)$/.test(h));
      const iArtist = headers.findIndex(h => /^(artist|艺人|歌手|表演者)$/.test(h));
      const iAlbum = headers.findIndex(h => /^(album|专辑)$/.test(h));
      const iTime = headers.findIndex(h => /^(time|duration|时长|时间)$/.test(h));
      if (iTitle >= 0) {
        for (let r = 1; r < lines.length; r++) {
          const cols = lines[r].split("\t");
          const title = (cols[iTitle] || "").trim();
          if (!title) continue;
          const artist = iArtist >= 0 ? (cols[iArtist] || "").trim() : "";
          const album = iAlbum >= 0 ? (cols[iAlbum] || "").trim() : baseName;
          const durRaw = iTime >= 0 ? (cols[iTime] || "").trim() : "";
          const durSec = durRaw ? rlParseDur(durRaw) : 240;
          tracks.push({ title, artist, source_work: album, dur_sec: durSec });
        }
        return { tracks, listName: baseName, sourceStatus: "流媒体直录", formatLabel: "Apple Music 导出 TXT" };
      }
    }

    if (ext === "csv" || firstLine.includes(",")) {
      const rows = parseCsvRows(content);
      if (rows.length >= 2) {
        const hdr = rows[0].map(h => h.toLowerCase().replace(/[^a-z0-9_\u4e00-\u9fa5]/g, ""));
        const findCol = (rxs) => hdr.findIndex(h => rxs.some(rx => rx.test(h)));
        const iTitle = findCol([/^(title|track|trackname|song|name|歌曲|歌名|曲名)$/]);
        const iArtist = findCol([/^(artist|artistname|artists|艺人|歌手)$/]);
        const iAlbum = findCol([/^(album|albumname|专辑|出处)$/]);
        const iDurMs = findCol([/^(durationms|trackdurationms|lengthms)$/]);
        const iDur = findCol([/^(duration|time|length|时长)$/]);
        const isExportify = hdr.includes("trackuri") || hdr.includes("spotifyid");
        if (isExportify) inferredSource = "待找无损";
        if (iTitle >= 0) {
          for (let r = 1; r < rows.length; r++) {
            const cols = rows[r];
            const title = (cols[iTitle] || "").trim();
            if (!title) continue;
            const artist = iArtist >= 0 ? (cols[iArtist] || "").trim() : "";
            const album = iAlbum >= 0 ? (cols[iAlbum] || "").trim() : baseName;
            let durSec = 240;
            if (iDurMs >= 0 && cols[iDurMs]) durSec = Math.round(Number(cols[iDurMs]) / 1000) || 240;
            else if (iDur >= 0 && cols[iDur]) durSec = rlParseDur(cols[iDur]);
            tracks.push({ title, artist, source_work: album, dur_sec: durSec });
          }
          return {
            tracks,
            listName: baseName,
            sourceStatus: inferredSource,
            formatLabel: isExportify ? "Spotify CSV" : "Roon / Soundiiz CSV"
          };
        }
      }
    }

    const fallback = content.split(/\r?\n/).map(parseTrackLine).filter(Boolean);
    return { tracks: fallback, listName: baseName, sourceStatus: "待找无损", formatLabel: "纯文本歌单" };
  }

  window.rlHandlePlaylistFile = function (file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      const res = parseImportedPlaylistFile(file.name || "导入歌单", content);
      if (!res.tracks.length) {
        setRlBpLinkStatus(`文件「${file.name}」未解析出有效曲目`, "var(--crimson)");
        return;
      }
      rlBpLinkCache = null;
      renderRlBpModeSwitch();
      const applied = applyParsedTracksToModal(res.tracks, {
        listName: res.listName,
        kindHint: res.tracks.length > 2 ? "playlist" : "track",
        sourceStatus: res.sourceStatus
      });
      const cdNote = applied.cdHitCount ? ` · 命中馆藏 ${applied.cdHitCount} 首` : "";
      setRlBpLinkStatus(
        `[${applied.cls.badge}] 已读取 ${res.formatLabel}「${file.name}」：共 ${res.tracks.length} 首 · 音源「${res.sourceStatus}」${cdNote}`,
        "var(--green)"
      );
    };
    reader.readAsText(file, "UTF-8");
  };

  window.rlOpenBatchPasteModal = function (prefillList) {
    ensureBatchPasteModal();
    rlBpLinkCache = null;
    rlBpBatchKind = "";
    rlBpImportedMeta = new Map();
    document.getElementById("rlBpListName").value = prefillList || "";
    document.getElementById("rlBpText").value = "";
    const linkInp = document.getElementById("rlBpLinkInp");
    if (linkInp) linkInp.value = "";
    const wtSel = document.getElementById("rlBpWorkType");
    if (wtSel) wtSel.value = "";
    const wnInp = document.getElementById("rlBpWorkName");
    if (wnInp) wnInp.value = "";
    const wrSel = document.getElementById("rlBpWorkRole");
    if (wrSel) wrSel.value = "";
    setRlBpLinkStatus("", "");
    renderRlBpModeSwitch();
    rlRenderBpQuickLists();
    document.getElementById("rlBpPreview").textContent = "等待粘贴歌单文本、分享链接或拖入文件...";
    document.getElementById("rlBatchPasteModal").classList.add("open");
  };

  window.closeRlBatchPasteModal = function () {
    const el = document.getElementById("rlBatchPasteModal");
    if (el) el.classList.remove("open");
  };

  window.rlUpdateBatchPastePreview = function () {
    const raw = document.getElementById("rlBpText")?.value || "";
    const prev = document.getElementById("rlBpPreview");
    if (!prev) return;
    const detected = detectMusicPlatformUrl(raw);
    if (detected && raw.trim().split(/\r?\n/).filter(Boolean).length === 1) {
      prev.innerHTML = `检测到 <b>${rlEsc(detected.label)}</b> 分享链接 · <button type="button" class="rec-mini-btn" style="color:var(--cyan);" onclick="rlParseMusicLinkFromModal('${rlEsc(detected.url).replace(/'/g, "\\'")}')">立即解析曲目 ↗</button>`;
      return;
    }
    const parsed = raw.split(/\r?\n/).map(parseTrackLine).filter(Boolean);
    if (!parsed.length) {
      prev.textContent = "等待粘贴歌单文本、分享链接或拖入文件...";
      return;
    }
    const existingKeys = getExistingTrackKeySet();
    let dupCnt = 0;
    parsed.forEach(p => {
      if (existingKeys.has(rlTrackKey(p.title, p.artist))) dupCnt++;
    });
    const sec = parsed.reduce((s, x) => s + x.dur_sec, 0);
    const advice = formatSmartMediaAdvice(parsed.length, sec, rlBpBatchKind, document.getElementById("rlBpMedia")?.value || "");
    const dupHtml = dupCnt ? ` · <span style="color:var(--amber);">发现 ${dupCnt} 首已在待录清单（导入时自动跳过）</span>` : "";
    prev.innerHTML = `已解析 <b>${parsed.length}</b> 首 · 合计 ${rlFmtDur(sec)} · ${rlEsc(advice)}${dupHtml}`;
  };

  window.rlConfirmBatchPaste = function () {
    const raw = document.getElementById("rlBpText")?.value || "";
    const detected = detectMusicPlatformUrl(raw);
    if (detected && raw.trim().split(/\r?\n/).filter(Boolean).length === 1) {
      rlParseMusicLinkFromModal(detected.url);
      return;
    }
    const parsed = raw.split(/\r?\n/).map(parseTrackLine).filter(Boolean);
    if (!parsed.length) {
      if (typeof showToast === "function") showToast("未解析到有效歌曲行", "warn");
      return;
    }
    const list = ensureRecordingList();
    const existingKeys = getExistingTrackKeySet();
    const listName = (document.getElementById("rlBpListName")?.value || "").trim();
    const srcStatus = document.getElementById("rlBpSource")?.value || "待找无损";
    const media = document.getElementById("rlBpMedia")?.value || "";
    const batchWorkType = document.getElementById("rlBpWorkType")?.value || "";
    const batchWorkName = (document.getElementById("rlBpWorkName")?.value || "").trim();
    const batchWorkRole = document.getElementById("rlBpWorkRole")?.value || "";
    const today = new Date().toISOString().slice(0, 10);
    const now = Date.now();

    let added = 0;
    let skipped = 0;
    parsed.forEach((p, i) => {
      const k = rlTrackKey(p.title, p.artist);
      if (existingKeys.has(k)) {
        skipped++;
        return;
      }
      existingKeys.add(k);
      const meta = rlBpImportedMeta.get(`${p.title}__${p.artist}`.toLowerCase()) || {};
      const finalWorkName = batchWorkName || meta.source_work || "";
      const cdHit = meta.cd_id ? null : matchPhysicalCdForTrack(p.title, p.artist, finalWorkName || listName);
      const finalCdId = meta.cd_id || (cdHit ? cdHit.id : "");
      const finalSource = meta.override_source_status || (cdHit ? "馆藏CD已有" : srcStatus);
      list.push({
        id: nextRlId(list),
        title: p.title,
        artist: p.artist,
        work_type: batchWorkType,
        source_work: finalWorkName,
        work_role: batchWorkRole,
        list_name: listName,
        dur_sec: p.dur_sec,
        source_status: finalSource,
        target_media: media,
        priority: "P1-必录",
        status: "待录制",
        cd_id: finalCdId,
        linked_rec_id: "",
        mood_tags: "",
        notes: meta.notes || "",
        created_at: today,
        _updated_at: now + i
      });
      added++;
    });

    closeRlBatchPasteModal();
    if (added === 0) {
      if (typeof showToast === "function") showToast(`这 ${skipped} 首曲目均已在待录清单中，已自动跳过重复`, "warn");
      return;
    }
    const msg = `已导入 ${added} 首待录曲目${listName ? ` ->「${listName}」` : " ->「零散单曲灵感池」"}${skipped ? `（跳过 ${skipped} 首重复）` : ""}`;
    if (typeof persistDB === "function") persistDB(msg);
    else renderRecordingListModule();
  };

  window.rlOpenCdPickerModal = function (prefillList) {
    ensureRlCdPickerModal();
    rlCdPickListName = prefillList || "";
    rlCdPickQuery = "";
    const targetInp = document.getElementById("rlCdListTarget");
    if (targetInp) targetInp.value = rlCdPickListName;
    const searchInp = document.getElementById("rlCdSearchInp");
    if (searchInp) searchInp.value = "";
    rlRenderCdPickerList("");
    document.getElementById("rlCdPickerModal").classList.add("open");
  };

  window.closeRlCdPickerModal = function () {
    const el = document.getElementById("rlCdPickerModal");
    if (el) el.classList.remove("open");
  };

  window.rlRenderCdPickerList = function (q) {
    rlCdPickQuery = String(q || "").trim().toLowerCase();
    const box = document.getElementById("rlCdPickList");
    if (!box) return;
    const cds = (typeof window.getMusicLibraryList === "function") ? window.getMusicLibraryList() : ((DB && DB.music_library) || []);
    const matched = cds.filter(cd => {
      if (!rlCdPickQuery) return true;
      return `${cd.id} ${cd.artist} ${cd.album} ${cd.genre} ${cd.cat_no}`.toLowerCase().includes(rlCdPickQuery);
    }).slice(0, 45);
    if (!matched.length) {
      box.innerHTML = `<div class="st-empty">未在实体音乐库中找到匹配的 CD</div>`;
      return;
    }
    box.innerHTML = matched.map(cd => `
      <div class="rec-track-row">
        <span class="t-sku" style="width:62px;">${rlEsc(cd.id)}</span>
        <div class="rec-track-main">
          <div class="rec-track-title">${rlEsc(cd.album)}</div>
          <div class="rec-track-sub">${rlEsc(cd.artist)} · ${rlEsc(cd.genre || "")} · ${rlEsc(cd.cat_no || "")}</div>
        </div>
        <button type="button" class="btn btn-sm btn-cyan" onclick="rlAddFromCd('${rlEsc(cd.id)}')">+ 加入待录</button>
      </div>
    `).join("");
  };

  window.rlAddFromCd = function (cdId) {
    const cds = (typeof window.getMusicLibraryList === "function") ? window.getMusicLibraryList() : ((DB && DB.music_library) || []);
    const cd = cds.find(c => c.id === cdId);
    if (!cd) return;
    const list = ensureRecordingList();
    const targetList = (document.getElementById("rlCdListTarget")?.value || "").trim();
    list.unshift({
      id: nextRlId(list),
      title: cd.album,
      artist: cd.artist || "",
      source_work: `馆藏CD ${cd.id}`,
      list_name: targetList,
      dur_sec: 255,
      source_status: "馆藏CD已有",
      target_media: "",
      priority: "P1-必录",
      status: "待录制",
      cd_id: cd.id,
      linked_rec_id: "",
      mood_tags: cd.genre || "",
      notes: cd.cat_no ? `编号 ${cd.cat_no}` : "",
      created_at: new Date().toISOString().slice(0, 10),
      _updated_at: Date.now()
    });
    if (typeof persistDB === "function") persistDB(`已将馆藏 CD《${cd.album}》加入待录清单`);
    else renderRecordingListModule();
  };

  window.rlSendGroupToStudio = function (groupName) {
    const list = ensureRecordingList();
    const items = list.filter(x => x.status === "待录制" && (x.list_name || "").trim() === groupName);
    if (!items.length) {
      if (typeof showToast === "function") showToast("此列表暂无待录制曲目", "warn");
      return;
    }
    pushTracksToNewSession(items, groupName);
  };

  window.rlSendSelectedToNewSession = function () {
    const list = ensureRecordingList();
    const items = list.filter(x => rlSelectedIds.has(x.id));
    if (!items.length) return;
    pushTracksToNewSession(items, "");
  };

  window.rlSendSelectedToExistingSession = function () {
    const ids = Array.from(rlSelectedIds);
    if (!ids.length) return;
    rlSendIdsToExistingSession(ids);
  };

  window.rlSendIdsToExistingSession = async function (ids) {
    const list = ensureRecordingList();
    const items = list.filter(x => ids.includes(x.id));
    if (!items.length) return;
    const sessions = typeof window.getRecordingSessions === "function"
      ? window.getRecordingSessions()
      : ((DB && DB.recording_sessions) || []);
    if (!sessions.length) {
      pushTracksToNewSession(items, "");
      return;
    }
    const res = typeof uiFormSheet === "function"
      ? await uiFormSheet({
          title: `SEND_TO_STUDIO // 将 ${items.length} 首追加到已有企划`,
          confirmText: "追加并前往录音工坊",
          fields: [
            {
              name: "rec_id",
              label: "目标录制企划",
              type: "select",
              value: sessions[0].id,
              options: sessions.map(s => ({ value: s.id, label: `${s.id} · ${s.title} (${s.media_id})` }))
            },
            {
              name: "side",
              label: "目标轨道面（双面磁带生效）",
              type: "select",
              value: "A",
              options: [{ value: "A", label: "A 面 (SIDE A)" }, { value: "B", label: "B 面 (SIDE B)" }]
            }
          ]
        })
      : null;
    if (!res || !res.rec_id) return;
    const sess = sessions.find(s => s.id === res.rec_id);
    if (!sess) return;
    if (!Array.isArray(sess.tracks)) sess.tracks = [];
    items.forEach(it => {
      sess.tracks.push({
        side: res.side || "A",
        title: it.title,
        artist: it.artist || "",
        source_work: it.source_work || (it.cd_id ? `馆藏CD ${it.cd_id}` : ""),
        dur_sec: Number(it.dur_sec) || 240,
        cd_id: it.cd_id || ""
      });
      it.status = "已排轨";
      it.linked_rec_id = sess.id;
      it._updated_at = Date.now();
      rlSelectedIds.delete(it.id);
    });
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`已将 ${items.length} 首曲目追加到 ${sess.id}`);
    else renderRecordingListModule();
    if (typeof switchTab === "function") switchTab("recording");
    if (typeof window.recOpenInStudio === "function") window.recOpenInStudio(sess.id);
  };

  window.rlJumpToSession = function (recId) {
    if (!recId) return;
    if (typeof switchTab === "function") switchTab("recording");
    if (typeof window.recOpenInStudio === "function") window.recOpenInStudio(recId);
  };

  window.rlExportCsv = function () {
    const list = ensureRecordingList();
    const cols = [
      ["ID", "id"], ["歌曲名", "title"], ["艺人", "artist"], ["所属列表", "list_name"],
      ["影视类型", "work_type"], ["影视作品/出处", "source_work"], ["曲目角色", "work_role"],
      ["时长(秒)", "dur_sec"], ["音源状态", "source_status"],
      ["意向媒介", "target_media"], ["优先级", "priority"], ["状态", "status"],
      ["关联企划", "linked_rec_id"], ["馆藏CD", "cd_id"], ["情绪标签", "mood_tags"], ["备注", "notes"]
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
    a.download = `NOW_待录清单_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    if (typeof showToast === "function") showToast(`已导出 ${list.length} 首待录清单 CSV`);
  };
})();
