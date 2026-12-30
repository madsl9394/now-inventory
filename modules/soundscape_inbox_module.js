/* ============================================================================
 * NOW_看板 // SOUNDSCAPE CO-CREATION INBOX MODULE (声画馆共创审稿箱)
 * ----------------------------------------------------------------------------
 * - 接收来自「NOW 声画馆」前台的三类回流：
 *   1) 声音记忆投稿 -> 自动写入 DB.media_works + DB.recording_list
 *   2) 录制单预约   -> 自动创建录音工坊工单 DB.recording_sessions (REC-xxx)
 *   3) ✦ 音源点亮   -> 同步平台可达性 / 版权到期标记 / 实体守护人至 DB.recording_list
 * ============================================================================ */
(function () {
  "use strict";

  const LS_URL_KEY = "now_soundscape_worker_url";
  const LS_SEC_KEY = "now_soundscape_worker_secret";

  let inboxItems = [];
  let inboxLoading = false;
  let inboxStatusMsg = "";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getCfg() {
    try {
      return {
        url: (localStorage.getItem(LS_URL_KEY) || "").trim().replace(/\/+$/, ""),
        secret: (localStorage.getItem(LS_SEC_KEY) || "").trim()
      };
    } catch (e) {
      return { url: "", secret: "" };
    }
  }

  function injectStylesAndTrigger() {
    if (!document.getElementById("ssInboxStyles")) {
      const st = document.createElement("style");
      st.id = "ssInboxStyles";
      st.textContent = `
        .ss-fab {
          display: none !important;
          position: fixed;
          right: 18px;
          bottom: 18px;
          z-index: 9800;
          padding: 8px 14px;
          font-family: var(--font-hud, monospace);
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.6px;
          background: rgba(11, 17, 28, 0.94);
          border: 1px solid var(--yellow, #fcee0a);
          color: var(--yellow, #fcee0a);
          box-shadow: 0 4px 18px rgba(0, 0, 0, 0.5);
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .ss-fab:hover { background: rgba(252, 238, 10, 0.16); transform: translateY(-1px); }
        .ss-modal-bg {
          position: fixed;
          inset: 0;
          z-index: 9960;
          background: rgba(3, 7, 14, 0.84);
          backdrop-filter: blur(5px);
          display: none;
          align-items: center;
          justify-content: center;
          padding: 18px;
        }
        .ss-modal-bg.open { display: flex; }
        .ss-modal {
          width: min(880px, 100%);
          max-height: 88vh;
          overflow-y: auto;
          background: #0b111c;
          border: 1px solid var(--cyan, #00f0ff);
          box-shadow: 0 0 30px rgba(0, 240, 255, 0.16);
          padding: 18px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .ss-cfg-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; padding: 10px; background: rgba(0,0,0,0.35); border: 1px solid var(--border, rgba(255,255,255,0.12)); }
        .ss-inp { flex: 1; min-width: 180px; padding: 6px 9px; background: rgba(0,0,0,0.5); border: 1px solid var(--border, rgba(255,255,255,0.15)); color: var(--text, #eee); font-size: 12px; }
        .ss-card { padding: 12px 14px; background: rgba(255,255,255,0.025); border: 1px solid var(--border, rgba(255,255,255,0.12)); display: flex; flex-direction: column; gap: 6px; }
        .ss-card.is-order { border-left: 3px solid var(--yellow, #fcee0a); }
        .ss-card.is-memory { border-left: 3px solid var(--cyan, #00f0ff); }
        .ss-card.is-lit { border-left: 3px solid #f59e0b; background: rgba(245, 158, 11, 0.05); }
        .ss-badge { font-family: var(--font-hud, monospace); font-size: 10px; padding: 2px 6px; border: 1px solid var(--cyan, #00f0ff); color: var(--cyan, #00f0ff); }
        .ss-badge.y { border-color: var(--yellow, #fcee0a); color: var(--yellow, #fcee0a); }
        .ss-badge.lit { border-color: #f59e0b; color: #fbbf24; }
        .ss-badge.ok { border-color: #5bffb8; color: #5bffb8; }
      `;
      document.head.appendChild(st);
    }

    if (!document.getElementById("ssInboxFab")) {
      const btn = document.createElement("button");
      btn.id = "ssInboxFab";
      btn.type = "button";
      btn.className = "ss-fab";
      btn.textContent = "声画馆审稿箱";
      btn.addEventListener("click", window.ssOpenInbox);
      document.body.appendChild(btn);
    }

    if (!document.getElementById("ssInboxModal")) {
      const bg = document.createElement("div");
      bg.id = "ssInboxModal";
      bg.className = "ss-modal-bg";
      bg.addEventListener("click", function (e) {
        if (e.target === bg) window.ssCloseInbox();
      });
      bg.innerHTML = `<div class="ss-modal" id="ssInboxBody"></div>`;
      document.body.appendChild(bg);
    }
  }

  function renderInbox() {
    const body = document.getElementById("ssInboxBody");
    if (!body) return;
    const cfg = getCfg();
    const pendingCnt = inboxItems.filter((x) => x.status === "pending" || !x.status || String(x.status).includes("待")).length;

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid var(--border);padding-bottom:10px;flex-wrap:wrap;">
        <div>
          <div style="font-family:var(--font-hud);font-size:15px;font-weight:700;color:var(--cyan);">SOUNDSCAPE_INBOX // 声画馆共创审稿箱 (${pendingCnt} 待审)</div>
          <div style="font-size:11.5px;color:var(--text-dim);margin-top:2px;">接收记忆投稿、定制录制预约与「✦ 音源点亮」情报；通过后自动写入主库，下次构建即同步上线</div>
        </div>
        <button type="button" class="btn btn-sm" onclick="ssCloseInbox()">ESC 关闭</button>
      </div>

      <div class="ss-cfg-row">
        <input id="ssWorkerUrlInp" class="ss-inp" value="${esc(cfg.url)}" placeholder="填入已部署的 Cloudflare Worker 地址">
        <input id="ssWorkerSecInp" class="ss-inp" type="password" value="${esc(cfg.secret)}" placeholder="WORKER_SECRET 密钥（仅存本机）" style="max-width:200px;">
        <button type="button" class="btn btn-sm btn-cyan" onclick="ssSaveCfgAndFetch()">保存并拉取云端</button>
        <button type="button" class="btn btn-sm btn-yellow" onclick="ssLoadLocalQueue()">读取本机前台队列</button>
      </div>

      ${inboxStatusMsg ? `<div style="font-family:var(--font-hud);font-size:11.5px;color:var(--yellow);">${esc(inboxStatusMsg)}</div>` : ""}

      ${inboxLoading ? `<div style="padding:24px;text-align:center;color:var(--cyan);font-family:var(--font-hud);">LOADING INBOX...</div>` : (
        inboxItems.length ? inboxItems.map((it) => {
          const isOrder = it.kind === "reel_order";
          const isLit = it.kind === "illuminate";
          const isDone = it.status === "approved";
          const cardCls = isOrder ? "is-order" : (isLit ? "is-lit" : "is-memory");
          const badgeCls = isOrder ? "y" : (isLit ? "lit" : "");
          const litLabel = it.signalType === "expired" ? "⚠ 版权到期报告" : (it.signalType === "lit_physical" ? "✦ 实体持有守护" : "✦ 点亮可听平台");
          const badgeTxt = isOrder ? "录制单预约" : (isLit ? litLabel : "声音记忆投稿");
          const approveTxt = isOrder ? "导入录音工坊" : (isLit ? "确认点亮并写入曲库" : "通过并写入作品库");
          return `
            <div class="ss-card ${cardCls}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="ss-badge ${badgeCls}">${badgeTxt}</span>
                  <strong style="font-size:14px;color:var(--text);">${esc(it.workTitle || "")}</strong>
                  ${it.workType ? `<span style="font-size:11.5px;color:var(--text-dim);">${esc(it.workType)}</span>` : ""}
                </div>
                <span class="ss-badge ${isDone ? "ok" : ""}">${esc(it.status || "pending")}</span>
              </div>
              ${isLit
                ? `<div style="font-family:var(--font-hud);font-size:12px;color:#fbbf24;">曲目：${esc(it.track || "")} · 平台/介质：${esc(it.platform || "")}${it.url ? ` · <a href="${esc(it.url)}" target="_blank" rel="noopener" style="text-decoration:underline;color:var(--cyan);">核验链接 ↗</a>` : ""}</div>`
                : (it.track
                    ? `<div style="font-family:var(--font-hud);font-size:12px;color:var(--cyan);">推荐曲目：${esc(it.track)} · 载体：${esc(it.media || "磁带")}</div>`
                    : `<div style="font-family:var(--font-hud);font-size:12px;color:var(--yellow);">目标载体：${esc(it.media || "磁带")} · 共 ${(it.tracks || []).length} 首曲目</div>`)}
              ${it.memory ? `<div style="font-size:12.5px;color:var(--text);line-height:1.55;">${esc(it.memory)}</div>` : ""}
              ${isOrder && Array.isArray(it.tracks) && it.tracks.length ? `<div style="font-size:11.5px;color:var(--text-dim);font-family:var(--font-hud);">${it.tracks.map((t, i) => `${i + 1}. [${t.side || "A"}] ${t.title} — ${t.artist}`).join(" / ")}</div>` : ""}
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px;flex-wrap:wrap;">
                <span style="font-family:var(--font-hud);font-size:10.5px;color:var(--text-dim);">BY ${esc(it.by || "匿名")} · ${esc((it.created_at || "").slice(0, 16).replace("T", " "))}</span>
                <div style="display:flex;gap:6px;">
                  ${!isDone ? `<button type="button" class="btn btn-sm btn-yellow" onclick="ssApproveItem('${esc(it.id)}')">${approveTxt}</button>` : ""}
                  <button type="button" class="btn btn-sm" style="border-color:#ff3b5c;color:#ff6b81;" onclick="ssDeleteItem('${esc(it.id)}')">删除</button>
                </div>
              </div>
            </div>
          `;
        }).join("") : `<div style="padding:32px;text-align:center;color:var(--text-dim);border:1px dashed var(--border);">暂无待审记录。点击「保存并拉取云端」或「读取本机前台队列」查看。</div>`
      )}
    `;
  }

  window.ssOpenInbox = function () {
    injectStylesAndTrigger();
    document.getElementById("ssInboxModal").classList.add("open");
    const cfg = getCfg();
    if (cfg.url) window.ssFetchRemoteInbox();
    else window.ssLoadLocalQueue();
  };

  window.ssCloseInbox = function () {
    const el = document.getElementById("ssInboxModal");
    if (el) el.classList.remove("open");
  };

  window.ssSaveCfgAndFetch = function () {
    const url = (document.getElementById("ssWorkerUrlInp")?.value || "").trim().replace(/\/+$/, "");
    const sec = (document.getElementById("ssWorkerSecInp")?.value || "").trim();
    try {
      localStorage.setItem(LS_URL_KEY, url);
      localStorage.setItem(LS_SEC_KEY, sec);
    } catch (e) {}
    window.ssFetchRemoteInbox();
  };

  window.ssFetchRemoteInbox = async function () {
    const cfg = getCfg();
    if (!cfg.url) {
      inboxStatusMsg = "请先填写 Cloudflare Worker 地址，或点「读取本机前台队列」进行本地联调。";
      renderInbox();
      return;
    }
    inboxLoading = true;
    inboxStatusMsg = "";
    renderInbox();
    try {
      const resp = await fetch(`${cfg.url}/api/soundscape/inbox`, {
        headers: cfg.secret ? { "X-Worker-Secret": cfg.secret } : {}
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) throw new Error(data.error || ("HTTP " + resp.status));
      inboxItems = Array.isArray(data.items) ? data.items : [];
      inboxStatusMsg = `已同步云端待审箱（共 ${inboxItems.length} 条）`;
    } catch (err) {
      inboxStatusMsg = "云端拉取失败：" + String(err.message || err);
    } finally {
      inboxLoading = false;
      renderInbox();
    }
  };

  window.ssLoadLocalQueue = function () {
    try {
      const raw = localStorage.getItem("now_sound_queue");
      const arr = raw ? JSON.parse(raw) : [];
      inboxItems = Array.isArray(arr) ? arr.map((x) => ({
        ...x,
        kind: x.kind || "memory",
        _local: true
      })) : [];
      inboxStatusMsg = `已读取本机前台本地队列（${inboxItems.length} 条）`;
    } catch (e) {
      inboxItems = [];
      inboxStatusMsg = "读取本机队列失败";
    }
    renderInbox();
  };

  window.ssApproveItem = async function (id) {
    const item = inboxItems.find((x) => x.id === id);
    if (!item || typeof DB === "undefined") return;

    if (item.kind === "reel_order") {
      if (!Array.isArray(DB.recording_sessions)) DB.recording_sessions = [];
      let maxN = 0;
      DB.recording_sessions.forEach((s) => {
        const m = String(s.id || "").match(/^REC-(\d+)$/i);
        if (m) maxN = Math.max(maxN, parseInt(m[1], 10));
      });
      const newId = "REC-" + String(maxN + 1).padStart(3, "0");
      DB.recording_sessions.unshift({
        id: newId,
        title: `${item.workTitle || "前台预约录制单"} · ${item.by || "访客"}`,
        status: "选曲规划中",
        media_type: String(item.media || "").includes("MD") ? "MD" : (String(item.media || "").includes("DAT") ? "DAT" : "Cassette"),
        media_spec: item.media || "磁带 60min",
        notes: `来自 NOW 声画馆前台预约（${item.by || "匿名"}）：${item.memory || ""}`,
        tracks: (item.tracks || []).map((t, idx) => ({
          side: t.side || "A",
          track_no: idx + 1,
          title: t.title || "",
          artist: t.artist || "",
          duration: t.dur_sec ? `${String(Math.floor(t.dur_sec / 60)).padStart(2, "0")}:${String(t.dur_sec % 60).padStart(2, "0")}` : "03:30",
          source: t.workTitle || ""
        })),
        created_at: new Date().toISOString().slice(0, 10)
      });
      if (typeof saveDB === "function") saveDB();
      if (typeof showToast === "function") showToast(`已导入录音工坊 (${newId})`);
    } else if (item.kind === "illuminate") {
      if (!Array.isArray(DB.recording_list)) DB.recording_list = [];
      const trackKey = String(item.track || "").split(/[—-]/)[0].trim().toLowerCase();
      let hit = DB.recording_list.find((t) => String(t.title || "").trim().toLowerCase() === trackKey);
      const noteLine = `[✦ ${item.signalType === "expired" ? "下架报告" : (item.signalType === "lit_physical" ? "实体守护" : "点亮")}: ${item.platform || ""}${item.url ? " " + item.url : ""} BY ${item.by || "匿名"}]`;
      if (hit) {
        hit.notes = ((hit.notes || "") + " " + noteLine).trim();
        if (item.signalType === "lit_physical") hit.source_status = "实体CD/外部无损";
        if (item.signalType === "lit_platform" && item.platform === "Apple Music" && item.url) hit.apple_music_url = item.url;
      } else {
        DB.recording_list.unshift({
          id: "RL-LIT-" + String(Date.now()).slice(-4),
          title: String(item.track || "").split(/[—-]/)[0].trim() || item.track,
          artist: (String(item.track || "").split(/[—-]/)[1] || "").trim() || "群星",
          dur_sec: 220,
          source_work: item.workTitle || "",
          work_role: "点亮音源",
          source_status: item.signalType === "lit_physical" ? "实体CD/外部无损" : "待找无损",
          target_media: "磁带 Cassette",
          notes: noteLine
        });
      }
      if (typeof saveDB === "function") saveDB();
      if (typeof showToast === "function") showToast(`已记录「✦ 音源点亮」情报至曲库`);
    } else {
      if (!Array.isArray(DB.media_works)) DB.media_works = [];
      if (!Array.isArray(DB.recording_list)) DB.recording_list = [];
      const newWorkId = "WRK-U" + String(Date.now()).slice(-4);
      DB.media_works.unshift({
        id: newWorkId,
        title: item.workTitle,
        alt_titles: "",
        work_type: item.workType || "电影",
        curated_status: "策展中",
        year: "",
        region: "",
        director: `前台共创推荐 · ${item.by || "匿名"}`,
        memory_note: `${item.memory}（BY ${item.by || "匿名"}）`,
        scenes: "",
        updated_at: new Date().toISOString().slice(0, 10)
      });
      if (item.track) {
        const parts = String(item.track).split(/[·\/—-]+/).map((s) => s.trim());
        DB.recording_list.unshift({
          id: "RL-U" + String(Date.now()).slice(-4),
          title: parts[0] || item.track,
          artist: parts[1] || "待补歌手",
          dur_sec: 220,
          work_type: item.workType || "电影",
          source_work: item.workTitle,
          work_role: "同好推荐",
          target_media: item.media || "磁带 Cassette"
        });
      }
      if (typeof saveDB === "function") saveDB();
      if (typeof window.renderMediaWorksModule === "function") window.renderMediaWorksModule();
      if (typeof showToast === "function") showToast(`已将《${item.workTitle}》写入影视作品库与待录清单`);
    }

    item.status = "approved";
    if (!item._local) {
      const cfg = getCfg();
      if (cfg.url) {
        try {
          await fetch(`${cfg.url}/api/soundscape/review`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(cfg.secret ? { "X-Worker-Secret": cfg.secret } : {}) },
            body: JSON.stringify({ id, action: "approve" })
          });
        } catch (e) {}
      }
    } else {
      try { localStorage.setItem("now_sound_queue", JSON.stringify(inboxItems)); } catch (e) {}
    }
    renderInbox();
  };

  window.ssDeleteItem = async function (id) {
    const item = inboxItems.find((x) => x.id === id);
    inboxItems = inboxItems.filter((x) => x.id !== id);
    if (item && !item._local) {
      const cfg = getCfg();
      if (cfg.url) {
        try {
          await fetch(`${cfg.url}/api/soundscape/review`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(cfg.secret ? { "X-Worker-Secret": cfg.secret } : {}) },
            body: JSON.stringify({ id, action: "delete" })
          });
        } catch (e) {}
      }
    } else {
      try { localStorage.setItem("now_sound_queue", JSON.stringify(inboxItems)); } catch (e) {}
    }
    renderInbox();
  };

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.getElementById("ssInboxModal")?.classList.contains("open")) {
      window.ssCloseInbox();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectStylesAndTrigger);
  } else {
    injectStylesAndTrigger();
  }
})();
