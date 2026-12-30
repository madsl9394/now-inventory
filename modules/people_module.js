/* ============================================================================
 * NOW Music Bookstore - Standalone People Roster Module (people_module.js)
 * ----------------------------------------------------------------------------
 * - Dedicated directory page with 5 distinct sub-entrances:
 *   ALL (全部人物) | SINGER (独立歌手) | BAND (乐队·组合) | CAST (影视主演) | DUAL (双栖艺人)
 * - Dual View Mode: Portrait Grid Wall <-> Compact Scannable List View
 * - Direct one-click "换一换" portrait cycling on every card/row
 * - Optional TMDB API Key configuration (localStorage only, never synced publicly)
 * - Deep 4-Way Linkage: People <-> Media Works <-> Albums <-> Recording Studio
 * ============================================================================ */
(function () {
  "use strict";

  let pplRoleTab = "ALL"; // ALL | singer | band | cast | dual
  let pplViewMode = "grid"; // grid | list
  let pplPhotoFilter = "ALL"; // ALL | has | missing
  let pplSortBy = "works"; // works | tracks | albums | name | photo
  let pplQuery = "";

  function pplEsc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pplJsArg(s) {
    return pplEsc(String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'"));
  }

  function injectPeopleStyles() {
    if (document.getElementById("pplModuleStyles")) return;
    const st = document.createElement("style");
    st.id = "pplModuleStyles";
    st.textContent = `
      .ppl-shell { display:flex; flex-direction:column; gap:14px; }
      .ppl-kpi-grid { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:10px; }
      .ppl-kpi { background:rgba(12,18,28,0.82); border:1px solid var(--border); border-left:3px solid var(--cyan); padding:9px 12px; cursor:pointer; transition:all 0.14s; }
      .ppl-kpi:hover { border-color:var(--cyan); background:rgba(0,240,255,0.06); }
      .ppl-kpi.is-active { background:rgba(0,240,255,0.12); border-color:var(--cyan); }
      .ppl-kpi.y { border-left-color:var(--yellow); }
      .ppl-kpi.y.is-active { background:rgba(252,238,10,0.11); border-color:var(--yellow); }
      .ppl-kpi.m { border-left-color:#ff2a6d; }
      .ppl-kpi.m.is-active { background:rgba(255,42,109,0.12); border-color:#ff2a6d; }
      .ppl-kpi.g { border-left-color:#5bffb8; }
      .ppl-kpi.g.is-active { background:rgba(91,255,184,0.11); border-color:#5bffb8; }
      .ppl-kpi-k { font-family:var(--font-hud); font-size:9.5px; color:var(--text-dim); letter-spacing:0.6px; }
      .ppl-kpi-v { font-family:var(--font-hud); font-size:21px; font-weight:700; color:var(--text); line-height:1.2; margin:2px 0; }
      .ppl-kpi-sub { font-size:10.5px; color:var(--text-dim); }
      .ppl-toolbar { display:flex; flex-direction:column; gap:10px; padding:12px; background:rgba(10,15,24,0.85); border:1px solid var(--border); }
      .ppl-bar-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
      .ppl-search { flex:1; min-width:200px; padding:7px 10px; background:rgba(0,0,0,0.45); border:1px solid var(--border); color:var(--text); font-size:12.5px; }
      .ppl-search:focus { outline:none; border-color:var(--cyan); }
      .ppl-select { padding:6px 9px; background:rgba(0,0,0,0.45); border:1px solid var(--border); color:var(--text); font-size:12px; }
      .ppl-chip { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; font-size:11.5px; background:rgba(255,255,255,0.03); border:1px solid var(--border); color:var(--text-dim); cursor:pointer; transition:all 0.12s; }
      .ppl-chip:hover { border-color:var(--cyan); color:var(--text); }
      .ppl-chip.active { background:rgba(0,240,255,0.14); border-color:var(--cyan); color:var(--cyan); font-weight:600; }
      .ppl-chip.active-y { background:rgba(252,238,10,0.14); border-color:var(--yellow); color:var(--yellow); font-weight:600; }
      .ppl-grid { display:grid; grid-template-columns:repeat(6, minmax(0, 1fr)); gap:12px; }
      .ppl-card { background:rgba(12,18,28,0.86); border:1px solid var(--border); display:flex; flex-direction:column; overflow:hidden; transition:all 0.16s; }
      .ppl-card:hover { border-color:var(--cyan); transform:translateY(-2px); box-shadow:0 6px 18px rgba(0,240,255,0.11); }
      .ppl-ava-wrap { position:relative; width:100%; aspect-ratio:1/1; background:#090d14; overflow:hidden; cursor:pointer; }
      .ppl-ava-wrap img { width:100%; height:100%; object-fit:cover; object-position:top center; display:block; transition:transform 0.25s; }
      .ppl-card:hover .ppl-ava-wrap img { transform:scale(1.03); }
      .ppl-ava-ph { width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; background:linear-gradient(135deg, rgba(0,240,255,0.08), rgba(252,238,10,0.05)); font-family:var(--font-hud); color:var(--cyan); gap:4px; }
      .ppl-ava-ph.is-cast { color:var(--yellow); }
      .ppl-ava-ph.is-band { color:#5bffb8; }
      .ppl-ava-mono { font-size:28px; font-weight:700; letter-spacing:1px; }
      .ppl-ava-top { position:absolute; top:5px; left:5px; right:5px; display:flex; justify-content:space-between; gap:4px; pointer-events:none; }
      .ppl-rbadge { padding:1px 5px; font-family:var(--font-hud); font-size:9px; font-weight:700; background:rgba(5,9,15,0.85); border:1px solid rgba(0,240,255,0.55); color:var(--cyan); }
      .ppl-rbadge.band { border-color:rgba(91,255,184,0.65); color:#5bffb8; }
      .ppl-rbadge.cast { border-color:rgba(252,238,10,0.65); color:var(--yellow); }
      .ppl-rbadge.dual { border-color:rgba(255,42,109,0.75); color:#ff7aa2; }
      .ppl-swap-btn { position:absolute; right:5px; bottom:5px; padding:2px 6px; font-family:var(--font-hud); font-size:9.5px; background:rgba(5,9,15,0.86); border:1px solid rgba(0,240,255,0.45); color:var(--cyan); cursor:pointer; z-index:2; transition:all 0.12s; }
      .ppl-swap-btn:hover { background:rgba(0,240,255,0.22); border-color:var(--cyan); color:#fff; }
      .ppl-src-tag { position:absolute; left:5px; bottom:5px; padding:1px 4px; font-family:var(--font-hud); font-size:8.5px; background:rgba(5,9,15,0.78); color:rgba(255,255,255,0.68); pointer-events:none; }
      .ppl-body { padding:8px 9px 9px; display:flex; flex-direction:column; gap:4px; flex:1; }
      .ppl-name { font-size:13px; font-weight:700; color:var(--text); cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .ppl-name:hover { color:var(--cyan); }
      .ppl-stats { font-family:var(--font-hud); font-size:10px; color:var(--text-dim); display:flex; gap:6px; flex-wrap:wrap; }
      .ppl-works-preview { font-size:10.5px; color:rgba(255,255,255,0.62); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .ppl-list-table { width:100%; border-collapse:collapse; background:rgba(12,18,28,0.84); border:1px solid var(--border); }
      .ppl-list-table th { text-align:left; padding:8px 10px; font-family:var(--font-hud); font-size:10.5px; color:var(--cyan); border-bottom:1px solid var(--border); background:rgba(0,240,255,0.04); }
      .ppl-list-table td { padding:7px 10px; border-bottom:1px solid rgba(255,255,255,0.06); font-size:12px; color:var(--text); vertical-align:middle; }
      .ppl-list-table tr:hover td { background:rgba(0,240,255,0.04); }
      .ppl-row-ava { width:34px; height:34px; object-fit:cover; object-position:top center; border:1px solid var(--border); display:inline-block; vertical-align:middle; background:#090d14; }
      .ppl-row-ava-ph { width:34px; height:34px; display:inline-flex; align-items:center; justify-content:center; border:1px solid var(--border); background:rgba(0,240,255,0.08); font-family:var(--font-hud); font-size:12px; color:var(--cyan); vertical-align:middle; }
      @media (max-width:1280px) { .ppl-grid { grid-template-columns:repeat(5, minmax(0, 1fr)); } }
      @media (max-width:980px) { .ppl-grid { grid-template-columns:repeat(4, minmax(0, 1fr)); } .ppl-kpi-grid { grid-template-columns:repeat(3, minmax(0, 1fr)); } }
      @media (max-width:640px) { .ppl-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); gap:9px; } .ppl-kpi-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); } }
    `;
    document.head.appendChild(st);
  }

  function getRoster() {
    if (typeof window.mwGetPersonRosterSnapshot === "function") {
      return window.mwGetPersonRosterSnapshot();
    }
    return [];
  }

  function hasTmdbKey() {
    try {
      return Boolean((localStorage.getItem("now_tmdb_api_key") || "").trim());
    } catch (e) { return false; }
  }

  window.renderPeopleModule = function () {
    injectPeopleStyles();
    const root = document.getElementById("view-people");
    const roster = getRoster();

    const cntEl = document.getElementById("cntPeople");
    if (cntEl) cntEl.textContent = String(roster.length);
    if (!root) return;

    const totalAll = roster.length;
    const totalSingers = roster.filter((p) => p.isSinger && !p.isBand).length;
    const totalBands = roster.filter((p) => p.isBand).length;
    const totalCast = roster.filter((p) => p.isCast).length;
    const totalDual = roster.filter((p) => p.isDual).length;
    const totalWithPhoto = roster.filter((p) => Boolean(p.photoUrl)).length;

    const q = pplQuery.trim().toLowerCase();
    const filtered = roster.filter((p) => {
      if (pplRoleTab === "singer" && !(p.isSinger && !p.isBand)) return false;
      if (pplRoleTab === "band" && !p.isBand) return false;
      if (pplRoleTab === "cast" && !p.isCast) return false;
      if (pplRoleTab === "dual" && !p.isDual) return false;
      if (pplPhotoFilter === "has" && !p.photoUrl) return false;
      if (pplPhotoFilter === "missing" && p.photoUrl) return false;
      if (q) {
        const hay = `${p.name} ${(p.topWorks || []).join(" ")} ${p.photoSource || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (pplSortBy === "tracks") {
      filtered.sort((a, b) => (b.trackCount - a.trackCount) || (b.workCount - a.workCount));
    } else if (pplSortBy === "albums") {
      filtered.sort((a, b) => (b.albumCount - a.albumCount) || (b.workCount - a.workCount));
    } else if (pplSortBy === "name") {
      filtered.sort((a, b) => String(a.name).localeCompare(String(b.name), "zh-Hans-CN"));
    } else if (pplSortBy === "photo") {
      filtered.sort((a, b) => (Number(Boolean(b.photoUrl)) - Number(Boolean(a.photoUrl))) || (b.workCount - a.workCount));
    } else {
      filtered.sort((a, b) => (b.workCount - a.workCount) || (b.trackCount - a.trackCount));
    }

    const tmdbReady = hasTmdbKey();
    const batchKind = pplRoleTab === "cast" ? "cast" : "singer";
    const batchLbl = pplRoleTab === "cast" ? "批量补全主演写真" : (pplRoleTab === "band" ? "批量补全乐队硬照" : "批量补全热门肖像");

    root.innerHTML = `
      <div class="ppl-shell">
        <div class="ppl-kpi-grid">
          <div class="ppl-kpi ${pplRoleTab === "ALL" ? "is-active" : ""}" onclick="pplSetRoleTab('ALL')">
            <div class="ppl-kpi-k">ALL_PEOPLE // 全部人物</div>
            <div class="ppl-kpi-v">${totalAll}</div>
            <div class="ppl-kpi-sub">已有肖像 ${totalWithPhoto} 位</div>
          </div>
          <div class="ppl-kpi ${pplRoleTab === "singer" ? "is-active" : ""}" onclick="pplSetRoleTab('singer')">
            <div class="ppl-kpi-k">SOLO_SINGER // 独立歌手</div>
            <div class="ppl-kpi-v">${totalSingers}</div>
            <div class="ppl-kpi-sub">歌手 · 配乐大师</div>
          </div>
          <div class="ppl-kpi g ${pplRoleTab === "band" ? "is-active" : ""}" onclick="pplSetRoleTab('band')">
            <div class="ppl-kpi-k">BAND_GROUP // 乐队·组合</div>
            <div class="ppl-kpi-v">${totalBands}</div>
            <div class="ppl-kpi-sub">摇滚乐队 · 企划组合</div>
          </div>
          <div class="ppl-kpi y ${pplRoleTab === "cast" ? "is-active" : ""}" onclick="pplSetRoleTab('cast')">
            <div class="ppl-kpi-k">LEAD_CAST // 影视主演</div>
            <div class="ppl-kpi-v">${totalCast}</div>
            <div class="ppl-kpi-sub">日剧 · 韩剧 · 电影主演</div>
          </div>
          <div class="ppl-kpi m ${pplRoleTab === "dual" ? "is-active" : ""}" onclick="pplSetRoleTab('dual')">
            <div class="ppl-kpi-k">DUAL_ROLE // 双栖艺人</div>
            <div class="ppl-kpi-v">${totalDual}</div>
            <div class="ppl-kpi-sub">演而优则唱 · 跨界</div>
          </div>
        </div>

        <div class="ppl-toolbar">
          <div class="ppl-bar-row">
            <input id="pplSearchInp" class="ppl-search" type="text" value="${pplEsc(pplQuery)}" oninput="pplOnSearch(this)" placeholder="搜索歌手、乐队、主演姓名或代表影视作品...">
            <select class="ppl-select" onchange="pplSetSort(this.value)">
              <option value="works" ${pplSortBy === "works" ? "selected" : ""}>排序：关联影视 ↓</option>
              <option value="tracks" ${pplSortBy === "tracks" ? "selected" : ""}>排序：原声曲数 ↓</option>
              <option value="albums" ${pplSortBy === "albums" ? "selected" : ""}>排序：关联专辑 ↓</option>
              <option value="photo" ${pplSortBy === "photo" ? "selected" : ""}>排序：有肖像优先</option>
              <option value="name" ${pplSortBy === "name" ? "selected" : ""}>排序：姓名 A-Z</option>
            </select>
            <div style="display:inline-flex;gap:4px;">
              <button type="button" class="btn btn-sm ${pplViewMode === "grid" ? "btn-cyan" : ""}" onclick="pplSetView('grid')">肖像墙</button>
              <button type="button" class="btn btn-sm ${pplViewMode === "list" ? "btn-cyan" : ""}" onclick="pplSetView('list')">清单列表</button>
            </div>
            <button type="button" class="btn btn-sm ${tmdbReady ? "btn-cyan" : "btn-yellow"}" onclick="mwConfigTmdbKey()" title="配置免费 TMDB API Key，主演可获 10-30 张高清电影写真">${tmdbReady ? "TMDB 高清源 ✓" : "配置 TMDB 高清源"}</button>
            <button type="button" class="btn btn-sm btn-cyan" onclick="mwBatchFetchPersonPhotos('${batchKind}')">${batchLbl}</button>
          </div>

          <div class="ppl-bar-row">
            <button type="button" class="ppl-chip ${pplRoleTab === "ALL" ? "active" : ""}" onclick="pplSetRoleTab('ALL')">全部 (${totalAll})</button>
            <button type="button" class="ppl-chip ${pplRoleTab === "singer" ? "active" : ""}" onclick="pplSetRoleTab('singer')">独立歌手 (${totalSingers})</button>
            <button type="button" class="ppl-chip ${pplRoleTab === "band" ? "active" : ""}" onclick="pplSetRoleTab('band')">乐队 · 组合 (${totalBands})</button>
            <button type="button" class="ppl-chip ${pplRoleTab === "cast" ? "active-y" : ""}" onclick="pplSetRoleTab('cast')">影视主演 (${totalCast})</button>
            <button type="button" class="ppl-chip ${pplRoleTab === "dual" ? "active" : ""}" onclick="pplSetRoleTab('dual')">双栖 (${totalDual})</button>
            <span style="width:1px;height:14px;background:var(--border);margin:0 2px;"></span>
            <button type="button" class="ppl-chip ${pplPhotoFilter === "ALL" ? "active" : ""}" onclick="pplSetPhotoFilter('ALL')">全部状态</button>
            <button type="button" class="ppl-chip ${pplPhotoFilter === "has" ? "active" : ""}" onclick="pplSetPhotoFilter('has')">已有肖像 (${totalWithPhoto})</button>
            <button type="button" class="ppl-chip ${pplPhotoFilter === "missing" ? "active-y" : ""}" onclick="pplSetPhotoFilter('missing')">待补肖像 (${totalAll - totalWithPhoto})</button>
          </div>
        </div>

        <div style="font-family:var(--font-hud);font-size:11px;color:var(--text-dim);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <span>SHOWING // ${filtered.length} / ${totalAll} PROFILES</span>
          <span>点击卡片进入完整个人档案 · 右下角「换一换」直接切换下一张高清硬照</span>
        </div>

        ${filtered.length ? (pplViewMode === "grid" ? `
          <div class="ppl-grid">
            ${filtered.slice(0, 180).map((p) => {
              const roleArg = p.isCast && !p.isSinger ? "cast" : "singer";
              const rBadge = p.isDual
                ? `<span class="ppl-rbadge dual">双栖</span>`
                : (p.isBand
                  ? `<span class="ppl-rbadge band">乐队</span>`
                  : (p.isCast
                    ? `<span class="ppl-rbadge cast">主演</span>`
                    : `<span class="ppl-rbadge">歌手</span>`));
              const phCls = p.isBand ? "is-band" : (p.isCast && !p.isSinger ? "is-cast" : "");
              const safeName = pplJsArg(p.name);
              return `
                <div class="ppl-card">
                  <div class="ppl-ava-wrap" onclick="mwOpenPersonModal('${roleArg}','${safeName}')">
                    ${p.photoUrl
                      ? `<img src="${pplEsc(p.photoUrl)}" alt="${pplEsc(p.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'">`
                      : `<div class="ppl-ava-ph ${phCls}"><span class="ppl-ava-mono">${pplEsc(p.name.slice(0, 2))}</span><span style="font-size:9.5px;opacity:0.75;">点击抓图</span></div>`
                    }
                    <div class="ppl-ava-top">
                      ${rBadge}
                    </div>
                    ${p.photoSource ? `<span class="ppl-src-tag">${pplEsc(p.photoSource)}</span>` : ""}
                    <button type="button" class="ppl-swap-btn" onclick="event.stopPropagation();mwQuickCyclePersonPhoto('${roleArg}','${safeName}',this)" title="换一张未显示过的高清硬照">换一换</button>
                  </div>
                  <div class="ppl-body">
                    <div class="ppl-name" onclick="mwOpenPersonModal('${roleArg}','${safeName}')" title="${pplEsc(p.name)}">${pplEsc(p.name)}</div>
                    <div class="ppl-stats">
                      <span>影视 ${p.workCount}</span>
                      ${p.trackCount ? `<span>原声 ${p.trackCount}</span>` : ""}
                      ${p.albumCount ? `<span>专辑 ${p.albumCount}</span>` : ""}
                    </div>
                    <div class="ppl-works-preview" title="${pplEsc((p.topWorks || []).join(' · '))}">${pplEsc((p.topWorks || []).slice(0, 2).join(" · "))}</div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
          ${filtered.length > 180 ? `<div style="text-align:center;font-size:11.5px;color:var(--text-dim);padding:8px;">当前已渲染前 180 位，输入关键词或切换「清单列表」查看全部 ${filtered.length} 位。</div>` : ""}
        ` : `
          <div style="overflow-x:auto;">
            <table class="ppl-list-table">
              <thead>
                <tr>
                  <th style="width:46px;">肖像</th>
                  <th>姓名 / 乐队</th>
                  <th style="width:86px;">身份</th>
                  <th style="width:76px;">影视</th>
                  <th style="width:76px;">原声</th>
                  <th style="width:76px;">专辑</th>
                  <th>代表作品</th>
                  <th style="width:220px;">联动操作</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((p) => {
                  const roleArg = p.isCast && !p.isSinger ? "cast" : "singer";
                  const safeName = pplJsArg(p.name);
                  const rTxt = p.isDual ? "双栖" : (p.isBand ? "乐队·组合" : (p.isCast ? "主演" : "独立歌手"));
                  return `
                    <tr>
                      <td>
                        ${p.photoUrl
                          ? `<img class="ppl-row-ava" src="${pplEsc(p.photoUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'">`
                          : `<span class="ppl-row-ava-ph">${pplEsc(p.name.slice(0, 1))}</span>`
                        }
                      </td>
                      <td>
                        <button type="button" style="background:none;border:none;color:var(--text);font-weight:700;cursor:pointer;padding:0;text-align:left;" onclick="mwOpenPersonModal('${roleArg}','${safeName}')">${pplEsc(p.name)}</button>
                      </td>
                      <td><span style="font-family:var(--font-hud);font-size:10.5px;color:var(--cyan);">${rTxt}</span></td>
                      <td style="font-family:var(--font-hud);">${p.workCount}</td>
                      <td style="font-family:var(--font-hud);">${p.trackCount}</td>
                      <td style="font-family:var(--font-hud);">${p.albumCount}</td>
                      <td style="color:var(--text-dim);max-width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${pplEsc((p.topWorks || []).slice(0, 3).join(" · "))}</td>
                      <td>
                        <div style="display:flex;gap:5px;flex-wrap:wrap;">
                          <button type="button" class="btn btn-sm btn-cyan" style="padding:2px 7px;font-size:10.5px;" onclick="mwOpenPersonModal('${roleArg}','${safeName}')">档案</button>
                          <button type="button" class="btn btn-sm" style="padding:2px 7px;font-size:10.5px;" onclick="mwQuickCyclePersonPhoto('${roleArg}','${safeName}',this)">换一换</button>
                          <button type="button" class="btn btn-sm" style="padding:2px 7px;font-size:10.5px;border-color:var(--yellow);color:var(--yellow);" onclick="pplJumpAlbums('${safeName}')">专辑</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `) : `<div style="padding:40px;text-align:center;color:var(--text-dim);border:1px dashed var(--border);">暂无匹配的人物记录。</div>`}
      </div>
    `;
  };

  window.pplSetRoleTab = function (t) { pplRoleTab = t || "ALL"; window.renderPeopleModule(); };
  window.pplSetView = function (v) { pplViewMode = v === "list" ? "list" : "grid"; window.renderPeopleModule(); };
  window.pplSetPhotoFilter = function (f) { pplPhotoFilter = f || "ALL"; window.renderPeopleModule(); };
  window.pplSetSort = function (s) { pplSortBy = s || "works"; window.renderPeopleModule(); };
  window.pplOnSearch = function (inp) {
    const pos = inp ? inp.selectionStart : null;
    pplQuery = inp ? inp.value : "";
    window.renderPeopleModule();
    const next = document.getElementById("pplSearchInp");
    if (next) {
      next.focus();
      if (pos !== null) try { next.setSelectionRange(pos, pos); } catch (e) {}
    }
  };
  window.pplJumpAlbums = function (artistName) {
    if (typeof switchTab === "function") switchTab("albums");
    setTimeout(function () {
      if (typeof window.albResetFilters === "function") window.albResetFilters();
      if (typeof window.albSetArtist === "function") window.albSetArtist(artistName);
    }, 60);
  };
})();
