/* ============================================================================
 * NOW Music Bookstore - Standalone Albums Library Module (albums_module.js)
 * ----------------------------------------------------------------------------
 * - 1:1 Square Record Wall unifying:
 *   1) OST Albums aggregated from DB.media_works + DB.recording_list
 *   2) Physical Albums aggregated from DB.music_library / EMBEDDED_MUSIC_LIBRARY
 *   3) Standalone Curated Albums stored in DB.albums
 * - 4-Way Linkage:
 *   Albums <-> Media Works (view-works)
 *   Albums <-> Person Dossier & Auto Portrait (mwOpenPersonModal)
 *   Albums <-> Physical Music Library (view-music) & Recording List (view-reclist)
 *   Albums <-> Recording Studio (view-recording, one-click A/B side tape plan)
 * ============================================================================ */
(function () {
  "use strict";

  let albSourceFilter = "ALL"; // ALL | ost | physical | dual | custom
  let albMoodFilter = "ALL";
  let albDecadeFilter = "ALL";
  let albArtistFilter = "ALL";
  let albQuery = "";
  let albSortBy = "default"; // default | tracks | year_desc | year_asc | title
  let albDrawerOpen = false;
  let albViewMode = "grid"; // grid | list
  let albCoverPickerState = { open: false, key: "", loading: false, query: "", pool: [], page: 0 };
  let albDetailKey = "";
  let albEditingId = "";

  function albEsc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function albJsArg(s) {
    return albEsc(String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'"));
  }

  function albNorm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[《》「」『』【】()（）\[\]'".,:;!?·\-_/\\]+/g, "")
      .replace(/\s+/g, "")
      .trim();
  }

  function ensureCustomAlbums() {
    if (typeof DB === "undefined" || !DB) return [];
    if (!Array.isArray(DB.albums)) DB.albums = [];
    return DB.albums;
  }

  function ensureAlbumOverrides() {
    if (typeof DB === "undefined" || !DB) return {};
    if (!DB.album_overrides || typeof DB.album_overrides !== "object" || Array.isArray(DB.album_overrides)) {
      DB.album_overrides = {};
    }
    return DB.album_overrides;
  }

  function albSave(toastMsg) {
    if (typeof saveDB === "function") saveDB();
    if (toastMsg && typeof showToast === "function") showToast(toastMsg);
    if (typeof window.renderAlbumsModule === "function") window.renderAlbumsModule();
  }

  function getMoodSystem() {
    if (typeof window.mwGetMoodSystem === "function") {
      return window.mwGetMoodSystem();
    }
    return { groups: [], rules: [], getWorkMoods: function () { return []; } };
  }

  function getPersonPhoto(name) {
    if (typeof window.mwGetPersonPhotoPublic === "function") {
      return window.mwGetPersonPhotoPublic(name) || "";
    }
    if (typeof DB !== "undefined" && DB && DB.person_profiles && DB.person_profiles[name]) {
      return DB.person_profiles[name].photo_url || "";
    }
    return "";
  }

  function getDecade(year) {
    const m = String(year || "").match(/(\d{4})/);
    if (!m) return "";
    const y = parseInt(m[1], 10);
    if (y >= 2020) return "20s新作";
    if (y >= 2010) return "10s";
    if (y >= 2000) return "00s";
    if (y >= 1990) return "90s";
    if (y >= 1980) return "80s";
    return "更早";
  }

  function getPhysicalMusicList() {
    if (typeof window.getMusicLibraryList === "function") {
      return window.getMusicLibraryList() || [];
    }
    if (typeof DB !== "undefined" && DB && Array.isArray(DB.music_library) && DB.music_library.length) {
      return DB.music_library;
    }
    if (typeof window.EMBEDDED_MUSIC_LIBRARY !== "undefined" && window.EMBEDDED_MUSIC_LIBRARY && Array.isArray(window.EMBEDDED_MUSIC_LIBRARY.cds)) {
      return window.EMBEDDED_MUSIC_LIBRARY.cds;
    }
    return [];
  }

  function buildUnifiedAlbums() {
    const works = (typeof window.mwGetUnifiedWorksSnapshot === "function") ? window.mwGetUnifiedWorksSnapshot() : [];
    const physList = getPhysicalMusicList();
    const customList = ensureCustomAlbums();
    const overrides = ensureAlbumOverrides();
    const moodSys = getMoodSystem();
    const recSessions = (typeof DB !== "undefined" && DB && Array.isArray(DB.recording_sessions)) ? DB.recording_sessions : [];

    const albums = [];
    const usedPhysIds = new Set();

    // 1. Custom curated standalone albums (top priority)
    customList.forEach((a) => {
      if (!a || !a.title) return;
      const key = a.id || ("ALB-C-" + albNorm(a.title));
      const artists = String(a.artist || "").split(/[,，、/&]+/).map((s) => s.trim()).filter(Boolean);
      const tracks = Array.isArray(a.tracks) ? a.tracks : [];
      const moods = Array.isArray(a.mood_tags) ? a.mood_tags : [];
      const matchedPhys = physList.filter((cd) => {
        const hay = albNorm(`${cd.album || cd.title || ""} ${cd.artist || ""}`);
        const tNorm = albNorm(a.title);
        return tNorm.length >= 2 && hay.includes(tNorm);
      });
      matchedPhys.forEach((cd) => { if (cd.id) usedPhysIds.add(cd.id); });
      albums.push({
        _key: key,
        id: a.id || key,
        title: a.title,
        subtitle: a.subtitle || "",
        artists,
        artistText: artists.join(" / ") || a.artist || "群星 / VA",
        year: a.year || "",
        decade: getDecade(a.year),
        cover_url: a.cover_url || "",
        sourceType: "custom",
        format: a.format || "独立策展",
        moods,
        notes: a.notes || "",
        workKey: a.work_key || "",
        workTitle: a.work_title || "",
        workType: "",
        tracks,
        physicalMatches: matchedPhys,
        hasPhysical: matchedPhys.length > 0,
        sessionMatches: recSessions.filter((s) => albNorm(`${s.title || ""} ${s.ip_source || ""}`).includes(albNorm(a.title))),
        _rawCustom: a
      });
    });

    // 2. OST albums aggregated from Media Works
    works.forEach((w) => {
      if (!w) return;
      const tracks = Array.isArray(w._reclist) ? w._reclist : [];
      const hasCover = Boolean(w.album_cover_url && w.album_cover_url.trim());
      if (!hasCover && tracks.length === 0) return;

      const key = "ALB-OST-" + w._key;
      const ov = overrides[key] || {};
      const matchedPhys = Array.isArray(w._music) ? w._music.slice() : [];
      if (!matchedPhys.length) {
        const wNorm = albNorm(w.title);
        physList.forEach((cd) => {
          const hay = albNorm(`${cd.album || cd.title || ""} ${cd.source_work || ""} ${cd.notes || ""}`);
          if (wNorm.length >= 2 && hay.includes(wNorm)) matchedPhys.push(cd);
        });
      }
      matchedPhys.forEach((cd) => { if (cd.id) usedPhysIds.add(cd.id); });

      const artists = Array.isArray(w._singers) && w._singers.length
        ? w._singers.slice()
        : (w.director ? [w.director] : []);
      const moods = moodSys.getWorkMoods ? moodSys.getWorkMoods(w) : [];

      albums.push({
        _key: key,
        id: key,
        title: ov.title || `《${w.title}》原声带 OST`,
        subtitle: w.alt_titles || "",
        artists,
        artistText: artists.slice(0, 3).join(" / ") || "Original Soundtrack",
        year: w.year || "",
        decade: getDecade(w.year),
        cover_url: ov.cover_url || w.album_cover_url || w.poster_url || "",
        sourceType: "ost",
        format: w.work_type ? `${w.work_type} OST` : "影视原声",
        moods,
        notes: ov.notes || w.memory_note || "",
        workKey: w._key,
        workTitle: w.title,
        workType: w.work_type || "",
        tracks,
        physicalMatches: matchedPhys,
        hasPhysical: matchedPhys.length > 0,
        sessionMatches: Array.isArray(w._sessions) ? w._sessions : []
      });
    });

    // 3. Standalone Physical Albums from Music Library (not already linked to an OST)
    physList.forEach((cd, idx) => {
      if (!cd) return;
      if (cd.id && usedPhysIds.has(cd.id)) return;
      const title = String(cd.album || cd.title || cd.name || "").trim();
      if (!title) return;
      const key = "ALB-PHY-" + (cd.id || idx);
      const ov = overrides[key] || {};
      const artists = String(cd.artist || "").split(/[,，、/&]+/).map((s) => s.trim()).filter(Boolean);
      const pseudoWork = {
        title,
        alt_titles: cd.source_work || "",
        director: cd.artist || "",
        memory_note: `${cd.genre || ""} ${cd.notes || ""} ${cd.format || "CD"} 实体唱片`,
        physical_video: cd.format || "CD",
        year: cd.year || ""
      };
      const moods = moodSys.getWorkMoods ? moodSys.getWorkMoods(pseudoWork) : [];

      albums.push({
        _key: key,
        id: cd.id || key,
        title: ov.title || title,
        subtitle: cd.edition || cd.catalog_no || "",
        artists,
        artistText: artists.join(" / ") || cd.artist || "未知艺人",
        year: String(cd.year || ""),
        decade: getDecade(cd.year),
        cover_url: ov.cover_url || cd.cover_url || cd.artwork_url || "",
        sourceType: "physical",
        format: cd.format || "实体 CD",
        moods,
        notes: ov.notes || cd.notes || "",
        workKey: "",
        workTitle: cd.source_work || "",
        workType: "",
        tracks: [],
        physicalMatches: [cd],
        hasPhysical: true,
        sessionMatches: recSessions.filter((s) => albNorm(`${s.title || ""} ${s.ip_source || ""}`).includes(albNorm(title))),
        _rawPhysical: cd
      });
    });

    return albums;
  }

  function injectAlbumStyles() {
    if (document.getElementById("albModuleStyles")) return;
    const st = document.createElement("style");
    st.id = "albModuleStyles";
    st.textContent = `
      .alb-shell { display:flex; flex-direction:column; gap:14px; }
      .alb-kpi-grid { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px; }
      .alb-kpi { background:rgba(12,18,28,0.82); border:1px solid var(--border); border-left:3px solid var(--cyan); padding:10px 12px; }
      .alb-kpi.y { border-left-color:var(--yellow); }
      .alb-kpi.m { border-left-color:#ff2a6d; }
      .alb-kpi-k { font-family:var(--font-hud); font-size:10px; color:var(--text-dim); letter-spacing:0.8px; }
      .alb-kpi-v { font-family:var(--font-hud); font-size:22px; font-weight:700; color:var(--text); line-height:1.2; margin:2px 0; }
      .alb-kpi-sub { font-size:11px; color:var(--text-dim); }
      .alb-toolbar { display:flex; flex-direction:column; gap:10px; padding:12px; background:rgba(10,15,24,0.85); border:1px solid var(--border); }
      .alb-bar-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
      .alb-search { flex:1; min-width:200px; padding:7px 10px; background:rgba(0,0,0,0.45); border:1px solid var(--border); color:var(--text); font-size:12.5px; }
      .alb-search:focus { outline:none; border-color:var(--cyan); }
      .alb-select { padding:6px 9px; background:rgba(0,0,0,0.45); border:1px solid var(--border); color:var(--text); font-size:12px; }
      .alb-chip { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; font-size:11.5px; background:rgba(255,255,255,0.03); border:1px solid var(--border); color:var(--text-dim); cursor:pointer; transition:all 0.12s; }
      .alb-chip:hover { border-color:var(--cyan); color:var(--text); }
      .alb-chip.active { background:rgba(0,240,255,0.14); border-color:var(--cyan); color:var(--cyan); font-weight:600; }
      .alb-chip.active-y { background:rgba(252,238,10,0.14); border-color:var(--yellow); color:var(--yellow); font-weight:600; }
      .alb-chip-cnt { font-family:var(--font-hud); font-size:10px; opacity:0.75; }
      .alb-chip.g-rx { border-left:2px solid rgba(0,240,255,0.5); }
      .alb-chip.g-issue { border-left:2px solid rgba(255,42,109,0.55); }
      .alb-chip.g-slice { border-left:2px solid rgba(252,238,10,0.5); }
      .alb-drawer { display:flex; flex-direction:column; gap:10px; padding-top:10px; border-top:1px dashed rgba(255,255,255,0.12); }
      .alb-facet-row { display:flex; align-items:flex-start; gap:10px; }
      .alb-facet-lbl { font-family:var(--font-hud); font-size:10.5px; color:var(--text-dim); min-width:64px; padding-top:5px; letter-spacing:0.5px; }
      .alb-chip-wrap { display:flex; flex-wrap:wrap; gap:6px; flex:1; }
      .alb-grid { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:14px; }
      .alb-card { background:rgba(12,18,28,0.85); border:1px solid var(--border); display:flex; flex-direction:column; overflow:hidden; transition:all 0.16s; position:relative; }
      .alb-card:hover { border-color:var(--cyan); transform:translateY(-2px); box-shadow:0 6px 20px rgba(0,240,255,0.12); }
      .alb-cover-wrap { position:relative; width:100%; aspect-ratio:1/1; background:#090d14; overflow:hidden; cursor:pointer; }
      .alb-cover-wrap img { width:100%; height:100%; object-fit:cover; display:block; transition:transform 0.25s; }
      .alb-card:hover .alb-cover-wrap img { transform:scale(1.03); }
      .alb-cover-ph { width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:12px; text-align:center; background:linear-gradient(135deg, rgba(0,240,255,0.09), rgba(255,42,109,0.08)); color:var(--text-dim); font-family:var(--font-hud); font-size:12px; gap:6px; }
      .alb-cover-top { position:absolute; top:6px; left:6px; right:6px; display:flex; justify-content:space-between; gap:4px; pointer-events:none; }
      .alb-badge { padding:2px 6px; font-family:var(--font-hud); font-size:9.5px; font-weight:700; letter-spacing:0.4px; background:rgba(5,9,15,0.84); border:1px solid rgba(0,240,255,0.5); color:var(--cyan); }
      .alb-badge.phy { border-color:rgba(252,238,10,0.65); color:var(--yellow); }
      .alb-badge.dual { border-color:rgba(255,42,109,0.75); color:#ff7aa2; }
      .alb-badge.custom { border-color:rgba(0,255,157,0.65); color:#5bffb8; }
      .alb-cover-bot { position:absolute; left:0; right:0; bottom:0; padding:18px 8px 6px; background:linear-gradient(transparent, rgba(4,8,14,0.92)); display:flex; justify-content:space-between; align-items:flex-end; font-family:var(--font-hud); font-size:10px; color:rgba(255,255,255,0.88); pointer-events:none; }
      .alb-body { padding:9px 10px 10px; display:flex; flex-direction:column; gap:5px; flex:1; }
      .alb-title { font-size:13px; font-weight:700; color:var(--text); line-height:1.3; cursor:pointer; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
      .alb-title:hover { color:var(--cyan); }
      .alb-people { display:flex; flex-wrap:wrap; gap:4px; margin-top:auto; padding-top:2px; }
      .alb-ptag { padding:1px 6px; font-size:10.5px; background:rgba(0,240,255,0.06); border:1px solid rgba(0,240,255,0.28); color:#9ef6ff; cursor:pointer; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .alb-ptag:hover { background:rgba(0,240,255,0.18); border-color:var(--cyan); color:#fff; }
      .alb-work-link { font-size:10.5px; font-family:var(--font-hud); color:var(--yellow); background:none; border:none; padding:0; cursor:pointer; text-align:left; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .alb-work-link:hover { text-decoration:underline; }
      .alb-modal-bg { position:fixed; inset:0; background:rgba(3,7,14,0.82); backdrop-filter:blur(4px); z-index:9950; display:none; align-items:center; justify-content:center; padding:18px; }
      .alb-modal-bg.open { display:flex; }
      .alb-modal { width:min(920px, 100%); max-height:90vh; overflow-y:auto; background:#0b111c; border:1px solid var(--cyan); box-shadow:0 0 32px rgba(0,240,255,0.18); padding:18px; display:flex; flex-direction:column; gap:14px; }
      .alb-det-top { display:flex; gap:18px; flex-wrap:wrap; }
      .alb-det-cover { width:210px; height:210px; flex-shrink:0; background:#070b12; border:1px solid var(--border); overflow:hidden; position:relative; }
      .alb-det-cover img { width:100%; height:100%; object-fit:cover; display:block; }
      .alb-det-info { flex:1; min-width:240px; display:flex; flex-direction:column; gap:9px; }
      .alb-track-list { display:flex; flex-direction:column; gap:6px; }
      .alb-track-row { display:flex; align-items:center; gap:10px; padding:7px 10px; background:rgba(255,255,255,0.025); border:1px solid rgba(255,255,255,0.07); }
      .alb-track-no { font-family:var(--font-hud); font-size:11px; color:var(--text-dim); width:24px; text-align:center; flex-shrink:0; }
      .alb-track-main { flex:1; min-width:0; }
      .alb-track-title { font-size:13px; font-weight:600; color:var(--text); }
      .alb-track-sub { font-size:11px; color:var(--text-dim); display:flex; flex-wrap:wrap; gap:8px; margin-top:2px; align-items:center; }
      .alb-form-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; }
      .alb-field { display:flex; flex-direction:column; gap:4px; }
      .alb-field.full { grid-column:1 / -1; }
      .alb-field label { font-size:11.5px; color:var(--text-dim); font-family:var(--font-hud); }
      .alb-field input, .alb-field textarea, .alb-field select { padding:7px 9px; background:rgba(0,0,0,0.45); border:1px solid var(--border); color:var(--text); font-size:12.5px; }
      @media (max-width:1180px) { .alb-grid { grid-template-columns:repeat(4, minmax(0, 1fr)); } }
      @media (max-width:900px) { .alb-grid { grid-template-columns:repeat(3, minmax(0, 1fr)); } .alb-kpi-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); } }
      @media (max-width:600px) { .alb-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; } .alb-det-cover { width:140px; height:140px; } .alb-form-grid { grid-template-columns:1fr; } }
    `;
    document.head.appendChild(st);
  }

  function ensureAlbumModals() {
    if (!document.getElementById("albDetailModal")) {
      const d = document.createElement("div");
      d.id = "albDetailModal";
      d.className = "alb-modal-bg";
      d.onclick = function (e) { if (e.target === d) window.albCloseDetail(); };
      d.innerHTML = `<div class="alb-modal" id="albDetailBody"></div>`;
      document.body.appendChild(d);
    }
    if (!document.getElementById("albEditModal")) {
      const m = document.createElement("div");
      m.id = "albEditModal";
      m.className = "alb-modal-bg";
      m.onclick = function (e) { if (e.target === m) window.albCloseEdit(); };
      const moodSys = getMoodSystem();
      m.innerHTML = `
        <div class="alb-modal">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid var(--border);padding-bottom:10px;">
            <div style="font-family:var(--font-hud);font-size:15px;font-weight:700;color:var(--cyan);" id="albEditTitle">NEW_ALBUM // 新增独立策展专辑</div>
            <button type="button" class="btn btn-sm" onclick="albCloseEdit()">ESC 关闭</button>
          </div>
          <div class="alb-form-grid">
            <div class="alb-field">
              <label>专辑名称 *</label>
              <input id="albFTitle" placeholder="如：FOR YOU / HELP EVER HURT NEVER / Soulboy">
            </div>
            <div class="alb-field">
              <label>歌手 / 乐队（多人用顿号分隔）</label>
              <input id="albFArtist" placeholder="如：山下达郎 / 藤井风 / 方大同">
            </div>
            <div class="alb-field">
              <label>发行年份</label>
              <input id="albFYear" placeholder="如：1982">
            </div>
            <div class="alb-field">
              <label>推荐载体 / 类型</label>
              <input id="albFFormat" placeholder="如：LP 黑胶 / CD / 磁带企划 / MD">
            </div>
            <div class="alb-field full">
              <label>方形专辑封面 URL（1:1）</label>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <input id="albFCover" style="flex:1;min-width:200px;" placeholder="https://... 或点击右侧自动联网抓取封面与曲目">
                <button type="button" class="btn btn-sm btn-yellow" onclick="albAutoFetchItunesInModal()">联网抓封面 + 曲目 (iTunes)</button>
              </div>
            </div>
            <div class="alb-field full">
              <label>当代策展标签（可点击多选）</label>
              <input type="hidden" id="albFMoods" value="">
              <div id="albFMoodsPicker" style="display:flex;flex-wrap:wrap;gap:6px;padding:8px;background:rgba(0,0,0,0.3);border:1px solid var(--border);">
                ${(moodSys.rules || []).map((r) => {
                  const g = (moodSys.groups || []).find((x) => x.id === r.group);
                  return `<button type="button" class="alb-chip ${g ? g.cls : ""}" data-mood="${albEsc(r.key)}" onclick="albToggleEditMood(this)">${albEsc(r.key)}</button>`;
                }).join("")}
              </div>
            </div>
            <div class="alb-field full">
              <label>书店策展短评</label>
              <textarea id="albFNotes" rows="2" placeholder="记录这张专辑的听感、适配机器或适合的书店时段..."></textarea>
            </div>
            <div class="alb-field full">
              <label>曲目表（每行一首：曲名 | 歌手 | 时长，可由 iTunes 自动填充）</label>
              <textarea id="albFTracks" rows="5" placeholder="SPARKLE | 山下达郎 | 04:13&#10;MUSIC BOOK | 山下达郎 | 05:08"></textarea>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:8px;border-top:1px solid var(--border);">
            <button type="button" id="albBtnDelete" class="btn btn-sm" style="display:none;border-color:#ff3b5c;color:#ff3b5c;" onclick="albDeleteCustom()">删除此专辑</button>
            <div style="display:flex;gap:8px;margin-left:auto;">
              <button type="button" class="btn btn-sm" onclick="albCloseEdit()">取消</button>
              <button type="button" class="btn btn-sm btn-yellow" onclick="albSubmitEdit()">保存专辑</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(m);
    }
  }

  window.renderAlbumsModule = function () {
    injectAlbumStyles();
    ensureAlbumModals();
    const root = document.getElementById("view-albums");
    const albums = buildUnifiedAlbums();

    const cntEl = document.getElementById("cntAlbums");
    if (cntEl) cntEl.textContent = String(albums.length);
    if (!root) return;

    const totalOst = albums.filter((a) => a.sourceType === "ost").length;
    const totalPhy = albums.filter((a) => a.hasPhysical).length;
    const totalDual = albums.filter((a) => a.sourceType === "ost" && a.hasPhysical).length;
    const totalCustom = albums.filter((a) => a.sourceType === "custom").length;

    const moodCounts = {};
    const decadeCounts = {};
    const artistCounts = {};
    albums.forEach((a) => {
      (a.moods || []).forEach((m) => { moodCounts[m] = (moodCounts[m] || 0) + 1; });
      if (a.decade) decadeCounts[a.decade] = (decadeCounts[a.decade] || 0) + 1;
      (a.artists || []).forEach((ar) => { artistCounts[ar] = (artistCounts[ar] || 0) + 1; });
    });

    const topArtists = Object.entries(artistCounts).sort((a, b) => b[1] - a[1]).slice(0, 24);
    const q = albQuery.trim().toLowerCase();

    const filtered = albums.filter((a) => {
      if (albSourceFilter === "ost" && a.sourceType !== "ost") return false;
      if (albSourceFilter === "physical" && !a.hasPhysical) return false;
      if (albSourceFilter === "dual" && !(a.sourceType === "ost" && a.hasPhysical)) return false;
      if (albSourceFilter === "custom" && a.sourceType !== "custom") return false;
      if (albMoodFilter !== "ALL" && !(a.moods || []).includes(albMoodFilter)) return false;
      if (albDecadeFilter !== "ALL" && a.decade !== albDecadeFilter) return false;
      if (albArtistFilter !== "ALL" && !(a.artists || []).includes(albArtistFilter)) return false;
      if (q) {
        const tBlob = (a.tracks || []).map((t) => `${t.title || ""} ${t.artist || ""}`).join(" ");
        const hay = `${a.title} ${a.subtitle} ${a.artistText} ${a.workTitle} ${a.format} ${a.notes} ${(a.moods || []).join(" ")} ${tBlob}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (albSortBy === "tracks") {
      filtered.sort((a, b) => (b.tracks.length || 0) - (a.tracks.length || 0));
    } else if (albSortBy === "year_desc") {
      filtered.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
    } else if (albSortBy === "year_asc") {
      filtered.sort((a, b) => (parseInt(a.year, 10) || 9999) - (parseInt(b.year, 10) || 9999));
    } else if (albSortBy === "title") {
      filtered.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "zh-Hans-CN"));
    }

    const moodSys = getMoodSystem();
    const DECADE_ORDER = ["80s", "90s", "00s", "10s", "20s新作", "更早"];
    const activeCount = [albSourceFilter !== "ALL", albMoodFilter !== "ALL", albDecadeFilter !== "ALL", albArtistFilter !== "ALL", !!q].filter(Boolean).length;

    root.innerHTML = `
      <div class="alb-shell">
        <div class="alb-kpi-grid">
          <div class="alb-kpi">
            <div class="alb-kpi-k">ALBUMS // 专辑总档</div>
            <div class="alb-kpi-v">${albums.length}</div>
            <div class="alb-kpi-sub">三源汇聚 · 1:1 唱片封面墙</div>
          </div>
          <div class="alb-kpi y">
            <div class="alb-kpi-k">OST // 影视原声专辑</div>
            <div class="alb-kpi-v">${totalOst}</div>
            <div class="alb-kpi-sub">含 OST×实体双持 ${totalDual} 张</div>
          </div>
          <div class="alb-kpi m">
            <div class="alb-kpi-k">PHYSICAL // 实体馆藏</div>
            <div class="alb-kpi-v">${totalPhy}</div>
            <div class="alb-kpi-sub">已联动实体音乐库 CD/LP/MD</div>
          </div>
          <div class="alb-kpi">
            <div class="alb-kpi-k">CUSTOM // 独立策展</div>
            <div class="alb-kpi-v">${totalCustom}</div>
            <div class="alb-kpi-sub">非影视纯音乐专辑与自建企划</div>
          </div>
        </div>

        <div class="alb-toolbar">
          <div class="alb-bar-row">
            <input id="albSearchInp" class="alb-search" type="text" value="${albEsc(albQuery)}" oninput="albOnSearch(this)" placeholder="搜索专辑名、歌手/乐队、关联影视、曲目或载体...">
            <select class="alb-select" onchange="albSetSort(this.value)">
              <option value="default" ${albSortBy === "default" ? "selected" : ""}>排序：策展默认</option>
              <option value="tracks" ${albSortBy === "tracks" ? "selected" : ""}>排序：曲目数 ↓</option>
              <option value="year_desc" ${albSortBy === "year_desc" ? "selected" : ""}>排序：年份最新</option>
              <option value="year_asc" ${albSortBy === "year_asc" ? "selected" : ""}>排序：年份最早</option>
              <option value="title" ${albSortBy === "title" ? "selected" : ""}>排序：专辑名 A-Z</option>
            </select>
            <div style="display:inline-flex;gap:4px;">
              <button type="button" class="btn btn-sm ${albViewMode === "grid" ? "btn-cyan" : ""}" onclick="albSetView('grid')">封面墙</button>
              <button type="button" class="btn btn-sm ${albViewMode === "list" ? "btn-cyan" : ""}" onclick="albSetView('list')">清单列表</button>
            </div>
            <button type="button" class="btn btn-sm ${albDrawerOpen ? "btn-cyan" : ""}" onclick="albToggleDrawer()">${albDrawerOpen ? "收起主题/歌手筛选" : "当代主题 & 歌手筛选"}</button>
            <button type="button" class="btn btn-sm btn-yellow" onclick="albOpenEdit()">+ 新增独立专辑</button>
          </div>

          <div class="alb-bar-row">
            <button type="button" class="alb-chip ${albSourceFilter === "ALL" ? "active" : ""}" onclick="albSetSource('ALL')">全部专辑 <span class="alb-chip-cnt">${albums.length}</span></button>
            <button type="button" class="alb-chip ${albSourceFilter === "ost" ? "active" : ""}" onclick="albSetSource('ost')">影视原声 OST <span class="alb-chip-cnt">${totalOst}</span></button>
            <button type="button" class="alb-chip ${albSourceFilter === "physical" ? "active-y" : ""}" onclick="albSetSource('physical')">实体馆藏 <span class="alb-chip-cnt">${totalPhy}</span></button>
            <button type="button" class="alb-chip ${albSourceFilter === "dual" ? "active" : ""}" onclick="albSetSource('dual')">OST × 实体双持 <span class="alb-chip-cnt">${totalDual}</span></button>
            <button type="button" class="alb-chip ${albSourceFilter === "custom" ? "active" : ""}" onclick="albSetSource('custom')">独立策展 <span class="alb-chip-cnt">${totalCustom}</span></button>
            ${activeCount > 0 ? `<button type="button" class="alb-chip" style="margin-left:auto;border-color:#ff3b5c;color:#ff6b81;" onclick="albResetFilters()">重置筛选 (${activeCount})</button>` : ""}
          </div>

          ${albDrawerOpen ? `
            <div class="alb-drawer">
              ${(moodSys.groups || []).map((g) => {
                const rules = (moodSys.rules || []).filter((r) => r.group === g.id && ((moodCounts[r.key] || 0) > 0 || albMoodFilter === r.key));
                if (!rules.length) return "";
                return `
                  <div class="alb-facet-row">
                    <span class="alb-facet-lbl">${albEsc(g.label)}</span>
                    <div class="alb-chip-wrap">
                      ${rules.map((r) => `<button type="button" class="alb-chip ${g.cls} ${albMoodFilter === r.key ? "active-y" : ""}" onclick="albSetMood('${albJsArg(r.key)}')">${albEsc(r.key)} <span class="alb-chip-cnt">${moodCounts[r.key] || 0}</span></button>`).join("")}
                    </div>
                  </div>`;
              }).join("")}
              <div class="alb-facet-row">
                <span class="alb-facet-lbl">年代切片</span>
                <div class="alb-chip-wrap">
                  ${DECADE_ORDER.filter((d) => decadeCounts[d] || albDecadeFilter === d).map((d) => `<button type="button" class="alb-chip ${albDecadeFilter === d ? "active-y" : ""}" onclick="albSetDecade('${d}')">${d} <span class="alb-chip-cnt">${decadeCounts[d] || 0}</span></button>`).join("")}
                </div>
              </div>
              ${topArtists.length ? `
                <div class="alb-facet-row">
                  <span class="alb-facet-lbl">高频艺人</span>
                  <div class="alb-chip-wrap">
                    ${topArtists.map(([name, cnt]) => {
                      const ava = getPersonPhoto(name);
                      return `<button type="button" class="alb-chip ${albArtistFilter === name ? "active" : ""}" onclick="albSetArtist('${albJsArg(name)}')">${ava ? `<img class="mw-chip-ava" src="${albEsc(ava)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'">` : ""}${albEsc(name)} <span class="alb-chip-cnt">${cnt}</span></button>`;
                    }).join("")}
                  </div>
                </div>
              ` : ""}
            </div>
          ` : ""}
        </div>

        <div style="font-family:var(--font-hud);font-size:11px;color:var(--text-dim);display:flex;justify-content:space-between;align-items:center;">
          <span>SHOWING // ${filtered.length} / ${albums.length} ALBUMS</span>
          <span>点击专辑封面查看详情 · 点击艺人名直达人物档案</span>
        </div>

        ${filtered.length ? (albViewMode === "list" ? `
          <div style="overflow-x:auto;">
            <table class="ppl-list-table" style="width:100%;border-collapse:collapse;background:rgba(12,18,28,0.84);border:1px solid var(--border);">
              <thead>
                <tr>
                  <th style="width:48px;">封面</th>
                  <th>专辑名称</th>
                  <th>歌手 / 乐队</th>
                  <th style="width:100px;">类型 / 载体</th>
                  <th style="width:68px;">年份</th>
                  <th style="width:64px;">曲目</th>
                  <th style="width:180px;">联动操作</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((a) => `
                  <tr>
                    <td>${a.cover_url ? `<img src="${albEsc(a.cover_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" style="width:36px;height:36px;object-fit:cover;border:1px solid var(--border);display:block;" onerror="this.style.display='none'">` : `<span style="display:inline-flex;width:36px;height:36px;align-items:center;justify-content:center;border:1px solid var(--border);font-size:10px;color:var(--cyan);">DISC</span>`}</td>
                    <td><button type="button" style="background:none;border:none;color:var(--text);font-weight:700;cursor:pointer;padding:0;text-align:left;" onclick="albOpenDetail('${albJsArg(a._key)}')">${albEsc(a.title)}</button></td>
                    <td>${(a.artists || []).slice(0, 2).map((ar) => `<button type="button" class="alb-ptag" onclick="albOpenArtistDossier('${albJsArg(ar)}')">${albEsc(ar)}</button>`).join(" ")}</td>
                    <td style="font-family:var(--font-hud);font-size:11px;color:var(--cyan);">${albEsc(a.format)}</td>
                    <td style="font-family:var(--font-hud);font-size:11px;">${albEsc(a.year || "-")}</td>
                    <td style="font-family:var(--font-hud);font-size:11px;">${a.tracks.length}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm btn-cyan" style="padding:2px 7px;font-size:10.5px;" onclick="albOpenDetail('${albJsArg(a._key)}')">详情</button>
                        ${a.workKey ? `<button type="button" class="btn btn-sm" style="padding:2px 7px;font-size:10.5px;border-color:var(--yellow);color:var(--yellow);" onclick="albJumpToWork('${albJsArg(a.workKey)}')">影视</button>` : ""}
                        ${a.tracks.length ? `<button type="button" class="btn btn-sm" style="padding:2px 7px;font-size:10.5px;" onclick="albSendToStudio('${albJsArg(a._key)}')">排轨</button>` : ""}
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="alb-grid">
            ${filtered.map((a) => {
              const badgeHtml = a.sourceType === "custom"
                ? `<span class="alb-badge custom">独立策展</span>`
                : (a.sourceType === "ost" && a.hasPhysical
                  ? `<span class="alb-badge dual">OST × 实体</span>`
                  : (a.sourceType === "physical"
                    ? `<span class="alb-badge phy">${albEsc(a.format)}</span>`
                    : `<span class="alb-badge">OST</span>`));
              return `
                <div class="alb-card">
                  <div class="alb-cover-wrap" onclick="albOpenDetail('${albJsArg(a._key)}')">
                    ${a.cover_url
                      ? `<img src="${albEsc(a.cover_url)}" alt="${albEsc(a.title)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'">`
                      : `<div class="alb-cover-ph"><span style="font-size:18px;color:var(--cyan);">DISC</span><span>${albEsc(a.title)}</span></div>`
                    }
                    <div class="alb-cover-top">
                      ${badgeHtml}
                      ${a.year ? `<span class="alb-badge" style="border-color:rgba(255,255,255,0.22);color:#ddd;">${albEsc(a.year)}</span>` : ""}
                    </div>
                    <div class="alb-cover-bot">
                      <span>${albEsc(a.format)}</span>
                      <span>${a.tracks.length ? `${a.tracks.length} 首` : (a.hasPhysical ? "实体在库" : "")}</span>
                    </div>
                  </div>
                  <div class="alb-body">
                    <div class="alb-title" onclick="albOpenDetail('${albJsArg(a._key)}')" title="${albEsc(a.title)}">${albEsc(a.title)}</div>
                    ${a.workKey ? `<button type="button" class="alb-work-link" onclick="albJumpToWork('${albJsArg(a.workKey)}')" title="跳转至影视作品库">FILM // ${albEsc(a.workTitle)} →</button>` : ""}
                    <div class="alb-people">
                      ${(a.artists || []).slice(0, 2).map((ar) => `<button type="button" class="alb-ptag" onclick="albOpenArtistDossier('${albJsArg(ar)}')">${albEsc(ar)}</button>`).join("")}
                    </div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `) : `<div style="padding:40px;text-align:center;color:var(--text-dim);border:1px dashed var(--border);">暂无匹配的专辑，试试清空筛选或点击「+ 新增独立专辑」。</div>`}
      </div>
    `;
  };

  function renderAlbumDetail() {
    const body = document.getElementById("albDetailBody");
    if (!body || !albDetailKey) return;
    const albums = buildUnifiedAlbums();
    const a = albums.find((x) => x._key === albDetailKey);
    if (!a) { window.albCloseDetail(); return; }

    const moodSys = getMoodSystem();
    const safeKey = albJsArg(a._key);

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid var(--border);padding-bottom:10px;flex-wrap:wrap;">
        <div style="font-family:var(--font-hud);font-size:14px;font-weight:700;color:var(--cyan);">ALBUM_DOSSIER // ${albEsc(a.title)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${a.tracks.length ? `<button type="button" class="btn btn-sm btn-yellow" onclick="albSendToStudio('${safeKey}')">整张送去录音工坊排轨</button>` : ""}
          ${a.sourceType === "custom" ? `<button type="button" class="btn btn-sm btn-cyan" onclick="albOpenEdit('${albJsArg(a.id)}')">编辑专辑</button>` : `<button type="button" class="btn btn-sm" onclick="albFetchSingleCover('${safeKey}')">联网搜/换封面</button>`}
          <button type="button" class="btn btn-sm" onclick="albCloseDetail()">ESC 关闭</button>
        </div>
      </div>

      ${(albCoverPickerState.open && albCoverPickerState.key === a._key) ? `
        <div style="padding:10px;background:rgba(0,0,0,0.35);border:1px solid rgba(0,240,255,0.4);">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
            <input id="albCoverQ" class="alb-search" style="padding:5px 8px;" value="${albEsc(albCoverPickerState.query)}" placeholder="输入专辑名/原名搜索多版封面..." onkeydown="if(event.key==='Enter')albSearchCoverPool('${safeKey}')">
            <button type="button" class="btn btn-sm btn-cyan" onclick="albSearchCoverPool('${safeKey}')">${albCoverPickerState.loading ? "检索中..." : "搜封面"}</button>
            <button type="button" class="btn btn-sm btn-yellow" onclick="albNextCoverBatch('${safeKey}')">换一换 (${(albCoverPickerState.page || 0) + 1})</button>
            <button type="button" class="btn btn-sm" onclick="albCloseCoverPicker()">收起</button>
          </div>
          ${albCoverPickerState.loading
            ? `<div style="font-family:var(--font-hud);font-size:11px;color:var(--cyan);">QUERYING ITUNES (JP / US / KR)...</div>`
            : (albCoverPickerState.pool.length
              ? `<div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(96px, 1fr));gap:8px;">${albCoverPickerState.pool.slice((albCoverPickerState.page || 0) * 6, (albCoverPickerState.page || 0) * 6 + 6).map((c) => `
                  <button type="button" style="background:rgba(255,255,255,0.03);border:1px solid var(--border);padding:4px;cursor:pointer;text-align:left;" onclick="albPickCover('${safeKey}','${albJsArg(c.url)}')">
                    <img src="${albEsc(c.url)}" alt="" style="width:100%;aspect-ratio:1/1;object-fit:cover;display:block;" referrerpolicy="no-referrer">
                    <div style="font-size:9.5px;color:var(--text-dim);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${albEsc(c.label)}</div>
                  </button>`).join("")}</div>`
              : `<div style="font-size:11.5px;color:var(--text-dim);">未找到封面，可尝试输入英文或日文原名。</div>`
            )
          }
        </div>
      ` : ""}

      <div class="alb-det-top">
        <div class="alb-det-cover">
          ${a.cover_url
            ? `<img src="${albEsc(a.cover_url)}" alt="${albEsc(a.title)}" referrerpolicy="no-referrer" onerror="this.style.display='none'">`
            : `<div class="alb-cover-ph"><span style="font-size:20px;color:var(--cyan);">DISC</span><span>暂无封面</span></div>`
          }
        </div>
        <div class="alb-det-info">
          <div style="font-size:20px;font-weight:700;color:var(--text);">${albEsc(a.title)}</div>
          ${a.subtitle ? `<div style="font-size:12px;color:var(--text-dim);">${albEsc(a.subtitle)}</div>` : ""}
          <div style="display:flex;flex-wrap:wrap;gap:8px;font-family:var(--font-hud);font-size:11.5px;color:var(--cyan);">
            <span>格式：${albEsc(a.format)}</span>
            ${a.year ? `<span>年份：${albEsc(a.year)}</span>` : ""}
            <span>曲目：${a.tracks.length} 首</span>
            ${a.hasPhysical ? `<span style="color:var(--yellow);">实体馆藏：${a.physicalMatches.length} 项</span>` : `<span style="color:var(--text-dim);">实体馆藏：未入库</span>`}
          </div>

          ${(a.artists && a.artists.length) ? `
            <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
              <span style="font-family:var(--font-hud);font-size:10.5px;color:var(--text-dim);">ARTIST //</span>
              ${a.artists.map((ar) => {
                const ava = getPersonPhoto(ar);
                return `<button type="button" class="alb-ptag" style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;font-size:11.5px;" onclick="albOpenArtistDossier('${albJsArg(ar)}')">${ava ? `<img class="mw-chip-ava" src="${albEsc(ava)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none'">` : ""}${albEsc(ar)} →</button>`;
              }).join("")}
            </div>
          ` : ""}

          ${(a.moods && a.moods.length) ? `
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${a.moods.map((m) => {
                const rule = (moodSys.rules || []).find((r) => r.key === m);
                const g = rule ? (moodSys.groups || []).find((x) => x.id === rule.group) : null;
                return `<button type="button" class="alb-chip ${g ? g.cls : ""}" onclick="albApplyMoodFromDetail('${albJsArg(m)}')"># ${albEsc(m)}</button>`;
              }).join("")}
            </div>
          ` : ""}

          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:2px;">
            ${a.workKey ? `<button type="button" class="btn btn-sm btn-cyan" onclick="albJumpToWork('${albJsArg(a.workKey)}')">前往影视作品：《${albEsc(a.workTitle)}》→</button>` : ""}
            <button type="button" class="btn btn-sm" style="border-color:var(--yellow);color:var(--yellow);" onclick="albJumpToMusicLib('${albJsArg(a.workTitle || a.title)}')">${a.hasPhysical ? "去实体音乐库定位 →" : "去实体音乐库检索 →"}</button>
            <button type="button" class="btn btn-sm" onclick="albJumpToReclist('${albJsArg(a.workTitle || a.title)}')">去待录清单筛选 →</button>
          </div>

          ${a.notes ? `<div style="font-size:12.5px;line-height:1.55;color:var(--text);background:rgba(255,255,255,0.03);border-left:2px solid var(--cyan);padding:8px 10px;">${albEsc(a.notes).replace(/\n/g, "<br>")}</div>` : ""}
        </div>
      </div>

      ${a.hasPhysical ? `
        <div style="padding:10px 12px;background:rgba(252,238,10,0.05);border:1px solid rgba(252,238,10,0.28);">
          <div style="font-family:var(--font-hud);font-size:11px;color:var(--yellow);margin-bottom:6px;">PHYSICAL_SHELF // 实体音乐库馆藏匹配 (${a.physicalMatches.length})</div>
          ${a.physicalMatches.map((cd) => `<div style="font-size:12px;color:var(--text);padding:3px 0;">· <b>${albEsc(cd.album || cd.title || a.title)}</b> — ${albEsc(cd.artist || "")} [${albEsc(cd.format || "CD")}] ${cd.location ? `· 库位 ${albEsc(cd.location)}` : ""}</div>`).join("")}
        </div>
      ` : ""}

      <div>
        <div style="font-family:var(--font-hud);font-size:11.5px;color:var(--cyan);margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
          <span>TRACKLIST // 收录曲目 (${a.tracks.length})</span>
          ${a.tracks.length ? `<span style="font-size:11px;color:var(--text-dim);">点击歌手直达人物档案</span>` : ""}
        </div>
        ${a.tracks.length ? `
          <div class="alb-track-list">
            ${a.tracks.map((t, idx) => `
              <div class="alb-track-row">
                <span class="alb-track-no">${String(idx + 1).padStart(2, "0")}</span>
                <div class="alb-track-main">
                  <div class="alb-track-title">${albEsc(t.title || "")}</div>
                  <div class="alb-track-sub">
                    ${t.artist ? `<button type="button" class="alb-ptag" onclick="albOpenArtistDossier('${albJsArg(t.artist)}')">${albEsc(t.artist)}</button>` : ""}
                    ${t.work_role ? `<span>${albEsc(t.work_role)}</span>` : ""}
                    ${t.duration ? `<span>${albEsc(t.duration)}</span>` : ""}
                  </div>
                </div>
                <div>${typeof window.mwRenderStreamActions === "function" ? window.mwRenderStreamActions(t) : ""}</div>
              </div>
            `).join("")}
          </div>
        ` : `<div style="font-size:12px;color:var(--text-dim);padding:12px;border:1px dashed var(--border);">暂无明细曲目。${a.sourceType === "custom" ? "点击右上角「编辑专辑」可用 iTunes 自动抓取曲目表。" : "可在「待录清单」补充该专辑曲目后自动同步显示。"}</div>`}
      </div>
    `;
  }

  // ---- Interactive Handlers ----
  window.albOnSearch = function (inp) {
    const pos = inp ? inp.selectionStart : null;
    albQuery = inp ? inp.value : "";
    window.renderAlbumsModule();
    const next = document.getElementById("albSearchInp");
    if (next) {
      next.focus();
      if (pos !== null) try { next.setSelectionRange(pos, pos); } catch (e) {}
    }
  };
  window.albSetSource = function (v) { albSourceFilter = v || "ALL"; window.renderAlbumsModule(); };
  window.albSetSort = function (v) { albSortBy = v || "default"; window.renderAlbumsModule(); };
  window.albSetView = function (v) { albViewMode = v === "list" ? "list" : "grid"; window.renderAlbumsModule(); };
  window.albToggleDrawer = function () { albDrawerOpen = !albDrawerOpen; window.renderAlbumsModule(); };
  window.albSetMood = function (m) { albMoodFilter = (albMoodFilter === m ? "ALL" : m); window.renderAlbumsModule(); };
  window.albSetDecade = function (d) { albDecadeFilter = (albDecadeFilter === d ? "ALL" : d); window.renderAlbumsModule(); };
  window.albSetArtist = function (a) { albArtistFilter = (albArtistFilter === a ? "ALL" : a); window.renderAlbumsModule(); };
  window.albResetFilters = function () {
    albSourceFilter = "ALL"; albMoodFilter = "ALL"; albDecadeFilter = "ALL"; albArtistFilter = "ALL"; albQuery = "";
    window.renderAlbumsModule();
  };

  window.albOpenDetail = function (key) {
    ensureAlbumModals();
    albDetailKey = key;
    renderAlbumDetail();
    const el = document.getElementById("albDetailModal");
    if (el) el.classList.add("open");
  };
  window.albCloseDetail = function () {
    document.getElementById("albDetailModal")?.classList.remove("open");
  };
  window.albApplyMoodFromDetail = function (m) {
    window.albCloseDetail();
    albMoodFilter = m;
    albDrawerOpen = true;
    window.renderAlbumsModule();
  };

  // Cross-module linkage hooks
  window.albJumpToWork = function (workKey) {
    window.albCloseDetail();
    if (typeof window.mwOpenWorkFromExternal === "function") {
      window.mwOpenWorkFromExternal(workKey);
    } else if (typeof switchTab === "function") {
      switchTab("works");
      setTimeout(function () { if (typeof window.mwOpenDetail === "function") window.mwOpenDetail(workKey); }, 60);
    }
  };

  window.albOpenArtistDossier = function (artistName) {
    if (typeof window.mwOpenPersonModal === "function") {
      window.mwOpenPersonModal("singer", artistName);
    } else if (typeof showToast === "function") {
      showToast("人物档案模块未就绪");
    }
  };

  window.albJumpToMusicLib = function (kw) {
    window.albCloseDetail();
    if (typeof switchTab === "function") switchTab("music");
    setTimeout(function () {
      if (typeof window.mlJumpSearch === "function") window.mlJumpSearch(kw);
    }, 60);
  };

  window.albJumpToReclist = function (kw) {
    window.albCloseDetail();
    if (typeof switchTab === "function") switchTab("reclist");
    setTimeout(function () {
      if (typeof window.rlResetFilters === "function") window.rlResetFilters();
      if (typeof window.rlOnFilter === "function") window.rlOnFilter("search", kw);
    }, 60);
  };

  window.mwJumpToAlbumFromWork = function (workKey) {
    if (typeof window.mwCloseDetailModal === "function") window.mwCloseDetailModal();
    if (typeof switchTab === "function") switchTab("albums");
    setTimeout(function () {
      window.albOpenDetail("ALB-OST-" + workKey);
    }, 60);
  };

  window.albSendToStudio = function (key) {
    const albums = buildUnifiedAlbums();
    const a = albums.find((x) => x._key === key);
    if (!a || !a.tracks.length) {
      if (typeof showToast === "function") showToast("该专辑暂无可排轨曲目");
      return;
    }
    if (!Array.isArray(DB.recording_sessions)) DB.recording_sessions = [];
    let maxN = 0;
    DB.recording_sessions.forEach((s) => {
      const m = String(s.id || "").match(/^REC-(\d+)$/i);
      if (m) maxN = Math.max(maxN, parseInt(m[1], 10));
    });
    const newId = "REC-" + String(maxN + 1).padStart(3, "0");
    const half = Math.ceil(a.tracks.length / 2);
    const tracks = a.tracks.map((t, i) => ({
      side: i < half ? "A" : "B",
      track_no: i < half ? i + 1 : i - half + 1,
      title: t.title || "",
      artist: t.artist || a.artistText || "",
      duration: t.duration || "04:00",
      source: a.title,
      notes: t.work_role || ""
    }));
    DB.recording_sessions.unshift({
      id: newId,
      title: `${a.title} · 整专复刻母带`,
      status: "选曲规划中",
      media_type: "Cassette",
      media_spec: "90min 铬带 / MD 80min",
      recorder_device: "",
      source_device: "",
      mood_tags: [a.format, ...(a.moods || []).slice(0, 2)].filter(Boolean).join(", "),
      notes: `由专辑库「${a.title}」一键排轨生成（共 ${tracks.length} 首）`,
      tracks,
      created_at: new Date().toISOString().slice(0, 10)
    });
    albSave(`已将专辑「${a.title}」送入录音工坊 (${newId})`);
    window.albCloseDetail();
    if (typeof switchTab === "function") switchTab("recording");
  };

  // iTunes album cover & tracklist fetcher
  async function fetchItunesAlbum(term) {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=album&limit=5`;
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const data = await resp.json();
    const hit = data && Array.isArray(data.results) && data.results[0];
    if (!hit) return null;
    const cover = hit.artworkUrl100 ? hit.artworkUrl100.replace(/100x100bb/i, "600x600bb") : "";
    let tracks = [];
    if (hit.collectionId) {
      try {
        const tResp = await fetch(`https://itunes.apple.com/lookup?id=${hit.collectionId}&entity=song`);
        if (tResp.ok) {
          const tData = await tResp.json();
          tracks = (tData.results || [])
            .filter((x) => x.wrapperType === "track")
            .map((x) => {
              const sec = Math.round((x.trackTimeMillis || 0) / 1000);
              const mm = String(Math.floor(sec / 60)).padStart(2, "0");
              const ss = String(sec % 60).padStart(2, "0");
              return { title: x.trackName || "", artist: x.artistName || hit.artistName || "", duration: sec ? `${mm}:${ss}` : "" };
            });
        }
      } catch (e) {}
    }
    return {
      title: hit.collectionName || term,
      artist: hit.artistName || "",
      year: hit.releaseDate ? String(hit.releaseDate).slice(0, 4) : "",
      cover,
      tracks
    };
  }

  window.albFetchSingleCover = function (key) {
    const albums = buildUnifiedAlbums();
    const a = albums.find((x) => x._key === key);
    if (!a) return;
    albCoverPickerState = {
      open: true,
      key,
      loading: false,
      query: `${a.title.replace(/《|》|原声带|OST/g, "").trim()} ${a.artists[0] || ""}`.trim(),
      pool: [],
      page: 0
    };
    renderAlbumDetail();
    window.albSearchCoverPool(key);
  };

  window.albCloseCoverPicker = function () {
    albCoverPickerState.open = false;
    renderAlbumDetail();
  };

  window.albSearchCoverPool = async function (key) {
    const inp = document.getElementById("albCoverQ");
    const q = (inp ? inp.value : albCoverPickerState.query || "").trim();
    if (!q) return;
    albCoverPickerState.query = q;
    albCoverPickerState.loading = true;
    albCoverPickerState.page = 0;
    renderAlbumDetail();
    const pool = [];
    const seen = new Set();
    for (const country of ["jp", "us", "kr"]) {
      try {
        const resp = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=${country}&entity=album&limit=8`);
        if (!resp.ok) continue;
        const data = await resp.json();
        (data.results || []).forEach((x) => {
          if (!x || !x.artworkUrl100) return;
          const u = x.artworkUrl100.replace(/100x100bb/i, "600x600bb");
          if (seen.has(u)) return;
          seen.add(u);
          pool.push({ url: u, label: `${country.toUpperCase()} · ${x.collectionName || ""}` });
        });
      } catch (e) {}
    }
    albCoverPickerState.loading = false;
    albCoverPickerState.pool = pool;
    renderAlbumDetail();
  };

  window.albNextCoverBatch = function (key) {
    const total = albCoverPickerState.pool.length;
    if (!total) { window.albSearchCoverPool(key); return; }
    const nextPage = (albCoverPickerState.page || 0) + 1;
    albCoverPickerState.page = (nextPage * 6 < total) ? nextPage : 0;
    renderAlbumDetail();
  };

  window.albPickCover = function (key, url) {
    const ov = ensureAlbumOverrides();
    ov[key] = { ...(ov[key] || {}), cover_url: url };
    albCoverPickerState.open = false;
    albSave("已更新专辑封面");
    renderAlbumDetail();
  };

  window._albFetchSingleCoverLegacy = async function (key) {
    const albums = buildUnifiedAlbums();
    const a = albums.find((x) => x._key === key);
    if (!a) return;
    const q = prompt("输入搜索词（专辑名 + 歌手，建议英文/日文原名）：", `${a.title.replace(/《|》|原声带|OST/g, "").trim()} ${a.artists[0] || ""}`.trim());
    if (!q) return;
    try {
      const hit = await fetchItunesAlbum(q);
      if (hit && hit.cover) {
        const ov = ensureAlbumOverrides();
        ov[key] = { ...(ov[key] || {}), cover_url: hit.cover };
        albSave(`已更新「${a.title}」专辑封面`);
        renderAlbumDetail();
      } else if (typeof showToast === "function") {
        showToast("未在 iTunes 匹配到该专辑封面，可尝试英文/日文原名");
      }
    } catch (e) {
      if (typeof showToast === "function") showToast("封面检索超时，请稍后重试");
    }
  };

  window.albAutoFetchItunesInModal = async function () {
    const title = (document.getElementById("albFTitle")?.value || "").trim();
    const artist = (document.getElementById("albFArtist")?.value || "").trim();
    const q = `${title} ${artist}`.trim();
    if (!q) {
      if (typeof showToast === "function") showToast("请先输入专辑名或歌手名");
      return;
    }
    if (typeof showToast === "function") showToast("正在从 iTunes 检索专辑封面与曲目...");
    try {
      const hit = await fetchItunesAlbum(q);
      if (!hit) {
        if (typeof showToast === "function") showToast("未检索到匹配专辑");
        return;
      }
      if (!title && hit.title) document.getElementById("albFTitle").value = hit.title;
      if (!artist && hit.artist) document.getElementById("albFArtist").value = hit.artist;
      if (!document.getElementById("albFYear").value && hit.year) document.getElementById("albFYear").value = hit.year;
      if (hit.cover) document.getElementById("albFCover").value = hit.cover;
      if (hit.tracks.length && !document.getElementById("albFTracks").value.trim()) {
        document.getElementById("albFTracks").value = hit.tracks.map((t) => `${t.title} | ${t.artist} | ${t.duration}`).join("\n");
      }
      if (typeof showToast === "function") showToast(`已抓取封面与 ${hit.tracks.length} 首曲目`);
    } catch (e) {
      if (typeof showToast === "function") showToast("iTunes 检索失败，请检查网络");
    }
  };

  // Custom Album Create / Edit / Delete
  window.albToggleEditMood = function (btn) {
    if (!btn) return;
    btn.classList.toggle("active-y");
    const picker = document.getElementById("albFMoodsPicker");
    const inp = document.getElementById("albFMoods");
    if (picker && inp) {
      const arr = [];
      picker.querySelectorAll(".alb-chip.active-y").forEach((el) => {
        const k = el.getAttribute("data-mood");
        if (k) arr.push(k);
      });
      inp.value = arr.join("|");
    }
  };

  window.albOpenEdit = function (id) {
    ensureAlbumModals();
    albEditingId = id || "";
    const list = ensureCustomAlbums();
    const obj = albEditingId ? list.find((x) => x.id === albEditingId) : null;
    document.getElementById("albEditTitle").textContent = obj ? `EDIT_ALBUM // 编辑「${obj.title}」` : "NEW_ALBUM // 新增独立策展专辑";
    document.getElementById("albFTitle").value = obj ? (obj.title || "") : "";
    document.getElementById("albFArtist").value = obj ? (obj.artist || "") : "";
    document.getElementById("albFYear").value = obj ? (obj.year || "") : "";
    document.getElementById("albFFormat").value = obj ? (obj.format || "") : "LP / CD";
    document.getElementById("albFCover").value = obj ? (obj.cover_url || "") : "";
    document.getElementById("albFNotes").value = obj ? (obj.notes || "") : "";
    document.getElementById("albFTracks").value = obj && Array.isArray(obj.tracks)
      ? obj.tracks.map((t) => [t.title, t.artist, t.duration].filter(Boolean).join(" | ")).join("\n")
      : "";
    const moods = obj && Array.isArray(obj.mood_tags) ? obj.mood_tags : [];
    document.getElementById("albFMoods").value = moods.join("|");
    const picker = document.getElementById("albFMoodsPicker");
    if (picker) {
      picker.querySelectorAll(".alb-chip").forEach((btn) => {
        btn.classList.toggle("active-y", moods.includes(btn.getAttribute("data-mood")));
      });
    }
    const delBtn = document.getElementById("albBtnDelete");
    if (delBtn) delBtn.style.display = obj ? "inline-flex" : "none";
    document.getElementById("albEditModal")?.classList.add("open");
  };

  window.albCloseEdit = function () {
    document.getElementById("albEditModal")?.classList.remove("open");
  };

  window.albSubmitEdit = function () {
    const title = (document.getElementById("albFTitle")?.value || "").trim();
    if (!title) {
      if (typeof showToast === "function") showToast("请输入专辑名称");
      return;
    }
    const rawTracks = (document.getElementById("albFTracks")?.value || "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const artist = (document.getElementById("albFArtist")?.value || "").trim();
    const tracks = rawTracks.map((line) => {
      const parts = line.split("|").map((s) => s.trim());
      return { title: parts[0] || "", artist: parts[1] || artist, duration: parts[2] || "" };
    }).filter((t) => t.title);

    const payload = {
      title,
      artist,
      year: (document.getElementById("albFYear")?.value || "").trim(),
      format: (document.getElementById("albFFormat")?.value || "").trim() || "独立策展",
      cover_url: (document.getElementById("albFCover")?.value || "").trim(),
      mood_tags: (document.getElementById("albFMoods")?.value || "").split("|").map((s) => s.trim()).filter(Boolean),
      notes: (document.getElementById("albFNotes")?.value || "").trim(),
      tracks,
      updated_at: new Date().toISOString().slice(0, 10)
    };

    const list = ensureCustomAlbums();
    if (albEditingId) {
      const idx = list.findIndex((x) => x.id === albEditingId);
      if (idx >= 0) list[idx] = { ...list[idx], ...payload };
      albSave(`已更新独立专辑：${title}`);
    } else {
      let maxN = 0;
      list.forEach((x) => {
        const m = String(x.id || "").match(/^ALB-(\d+)$/i);
        if (m) maxN = Math.max(maxN, parseInt(m[1], 10));
      });
      const newId = "ALB-" + String(maxN + 1).padStart(3, "0");
      list.unshift({ id: newId, ...payload });
      albSave(`已新增独立专辑：${title}`);
    }
    window.albCloseEdit();
    if (document.getElementById("albDetailModal")?.classList.contains("open")) renderAlbumDetail();
  };

  window.albDeleteCustom = function () {
    if (!albEditingId) return;
    const list = ensureCustomAlbums();
    const idx = list.findIndex((x) => x.id === albEditingId);
    if (idx >= 0) {
      const t = list[idx].title;
      list.splice(idx, 1);
      window.albCloseEdit();
      window.albCloseDetail();
      albSave(`已删除独立专辑：${t}`);
    }
  };

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (document.getElementById("albEditModal")?.classList.contains("open")) window.albCloseEdit();
      else if (document.getElementById("albDetailModal")?.classList.contains("open")) window.albCloseDetail();
    }
  });
})();
