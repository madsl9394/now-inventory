/* =========================================================================
   NOW // Recording 录音室 & 记忆音乐书店模块 (recording_studio_module.js)
   阶段一 MVP：
   - 01. 录音室编曲台 (DECK-01)：多媒介规格(磁带 C46/60/90、DAT、MD/Hi-MD、CD-R、Hi-8)
         + A/B 面双轨时长预算排轨器 + 一键从实体音乐库选曲 + 实机设备/AV链路绑定 + 数码双轨备份登记
   - 02. 记忆音乐书店 (SHOP-02)：记忆实体卡片库、筛选、点赞(LIKE)、复刻同款配方(CLONE)、导出配方 JSON
   - 03. 封面与标签工坊 (PRINT-03)：可打印磁带 J-Card / MD 贴纸 / DAT 脊标（含内嵌二维码与排轨单）
   - 04. 实体音乐大数据 (DATA-04)：媒介热度、曲风/影视OST热度、书店 TOP 榜与实机出场率统计
   - 持久化：合入 DB.recording_sessions，自动支持 localStorage / 快照回滚 / GitHub Gist 云同步
   - 严格遵循 Cyberpunk 2077 Tactical HUD 规范：0px/2px 锐角、45°闭合斜切、无彩色表情符号
   ========================================================================= */

(function () {
  const REC_MEDIA_SPECS = [
    { id: "CAS-C46", group: "磁带 Cassette", label: "磁带 C46 (23+23 min)", sides: 2, sideSec: 23 * 60, totalSec: 46 * 60, subOpts: ["Type I 铁带 (Normal)", "Type II 铬带 (CrO2)", "Type IV 金属带 (Metal)"], nrOpts: ["Dolby Off", "Dolby B", "Dolby C", "Dolby S", "Aurex ADRES"] },
    { id: "CAS-C60", group: "磁带 Cassette", label: "磁带 C60 (30+30 min)", sides: 2, sideSec: 30 * 60, totalSec: 60 * 60, subOpts: ["Type I 铁带 (Normal)", "Type II 铬带 (CrO2)", "Type IV 金属带 (Metal)"], nrOpts: ["Dolby Off", "Dolby B", "Dolby C", "Dolby S", "Aurex ADRES"] },
    { id: "CAS-C90", group: "磁带 Cassette", label: "磁带 C90 (45+45 min)", sides: 2, sideSec: 45 * 60, totalSec: 90 * 60, subOpts: ["Type I 铁带 (Normal)", "Type II 铬带 (CrO2)", "Type IV 金属带 (Metal)"], nrOpts: ["Dolby Off", "Dolby B", "Dolby C", "Dolby S", "Aurex ADRES"] },
    { id: "MD-74", group: "MD 碟片", label: "MD 74min (SP 标准)", sides: 1, sideSec: 74 * 60, totalSec: 74 * 60, subOpts: ["SP 292kbps (ATRAC)", "LP2 132kbps (148m)", "LP4 66kbps (296m)"], nrOpts: ["Optical 光纤直录", "Coaxial 同轴直录", "Analog 模拟调音", "NetMD USB"] },
    { id: "MD-80", group: "MD 碟片", label: "MD 80min (SP 标准)", sides: 1, sideSec: 80 * 60, totalSec: 80 * 60, subOpts: ["SP 292kbps (ATRAC)", "LP2 132kbps (160m)", "LP4 66kbps (320m)"], nrOpts: ["Optical 光纤直录", "Coaxial 同轴直录", "Analog 模拟调音", "NetMD USB"] },
    { id: "HIMD-1G", group: "Hi-MD", label: "Hi-MD 1GB (PCM 无损)", sides: 1, sideSec: 94 * 60, totalSec: 94 * 60, subOpts: ["Linear PCM 16bit/44.1kHz", "Hi-SP 256kbps", "Hi-LP 64kbps"], nrOpts: ["Optical 光纤直录", "Analog 模拟直录", "SonicStage / Web MiniDisc"] },
    { id: "DAT-60", group: "DAT 磁带", label: "DAT 60min (数字母带)", sides: 1, sideSec: 60 * 60, totalSec: 60 * 60, subOpts: ["48kHz / 16-bit (标准)", "44.1kHz / 16-bit (CD对录)", "48kHz / 24-bit HR", "96kHz / 16-bit (双倍速)"], nrOpts: ["AES/EBU 专业数字", "Coaxial 同轴", "Optical 光纤", "Analog ADC 模拟味"] },
    { id: "DAT-90", group: "DAT 磁带", label: "DAT 90min (数字母带)", sides: 1, sideSec: 90 * 60, totalSec: 90 * 60, subOpts: ["48kHz / 16-bit (标准)", "44.1kHz / 16-bit (CD对录)", "48kHz / 24-bit HR"], nrOpts: ["AES/EBU 专业数字", "Coaxial 同轴", "Optical 光纤", "Analog ADC 模拟味"] },
    { id: "DAT-120", group: "DAT 磁带", label: "DAT 120min (长时母带)", sides: 1, sideSec: 120 * 60, totalSec: 120 * 60, subOpts: ["48kHz / 16-bit (标准)", "32kHz LP (240min)"], nrOpts: ["AES/EBU 专业数字", "Coaxial 同轴", "Optical 光纤", "Analog ADC 模拟味"] },
    { id: "NT-90", group: "NT 超级迷你带", label: "NT 超级迷你磁带 (90min)", sides: 1, sideSec: 90 * 60, totalSec: 90 * 60, subOpts: ["NT 12-bit 非线性数字 (32kHz)", "NT 邮票带语音/氛围"], nrOpts: ["Analog 线路直录", "内置/外接立体声麦"] },
    { id: "MC-60", group: "迷你磁带 Micro", label: "迷你磁带 MC-60 (30+30 min)", sides: 2, sideSec: 30 * 60, totalSec: 60 * 60, subOpts: ["2.4 cm/s 标准音乐速", "1.2 cm/s 慢速 Lo-Fi"], nrOpts: ["Analog 模拟直录 (Lo-Fi)", "内置麦/环境录音"] },
    { id: "CDR-80", group: "CD-R 刻录盘", label: "CD-R 80min (红皮书音频)", sides: 1, sideSec: 80 * 60, totalSec: 80 * 60, subOpts: ["Audio CD-R 4x 慢速刻录", "黑胶底面 Audio CD-R"], nrOpts: ["无损 WAV 刻录", "台式 CD 刻录机直录"] },
    { id: "HI8-PCM", group: "Hi-8 专业音频带", label: "Hi-8 DTRS / PCM (60min)", sides: 1, sideSec: 60 * 60, totalSec: 60 * 60, subOpts: ["DA-98HR 24-bit / 96kHz", "DA-98HR 24-bit / 192kHz", "EV-BS3000 模拟 Hi-Fi"], nrOpts: ["AES/EBU 8ch", "Analog 平衡模拟直录"] }
  ];

  const REC_DEFAULT_PRESETS = [
    {
      id: "PRE-CAS-1",
      name: "录制磁带-1",
      tag: "C60 铬带模拟",
      media_id: "CAS-C60",
      media_sub: "Type II 铬带 (CrO2)",
      nr_mode: "Dolby Off",
      recorder_sku: "CAS-DK-002",
      recorder_label: "AIWA / EXCELIA XK-009",
      source_sku: "AMP-DAC-001",
      source_label: "Luxman 力士 DA-100",
      chain_label: "Luxman DA-100 -> AIWA XK-009 模拟旗舰直录",
      blank_media_model: "TDK SA-60 / Sony UX-S 60",
      rec_level_note: "Peak +2dB · Bias -1格 · 模拟暖调",
      digital_fmt: "WAV 24bit/48kHz (私密母带)"
    },
    {
      id: "PRE-CAS-2",
      name: "录制磁带-2",
      tag: "C90 金属数字直入",
      media_id: "CAS-C90",
      media_sub: "Type IV 金属带 (Metal)",
      nr_mode: "Dolby C",
      recorder_sku: "CAS-DK-003",
      recorder_label: "AIWA XK-S9000",
      source_sku: "CD-PL-001",
      source_label: "Sony CDP-MS1",
      chain_label: "Sony CDP-MS1 -> AIWA XK-S9000 Digital 数字直入",
      blank_media_model: "Sony Metal Master / Maxell MX-S 90",
      rec_level_note: "Digital Direct 数字直入 · Peak +4dB",
      digital_fmt: "WAV 24bit/48kHz (私密母带)"
    },
    {
      id: "PRE-DAT-24",
      name: "录制24BIT DAT磁带1",
      tag: "24-bit HR 母带",
      media_id: "DAT-90",
      media_sub: "48kHz / 24-bit HR",
      nr_mode: "AES/EBU 专业数字",
      recorder_sku: "DAT-PRO-002",
      recorder_label: "TASCAM DA-45HR",
      source_sku: "AMP-DAC-002",
      source_label: "Fostex HP-A8",
      chain_label: "Fostex HP-A8 -> TASCAM DA-45HR (24-bit HR)",
      blank_media_model: "Sony PDP-90C / TDK DA-RXG 90",
      rec_level_note: "48kHz 24-bit HR · 动态余量 -3dB",
      digital_fmt: "WAV 24bit/48kHz (私密母带)"
    },
    {
      id: "PRE-DAT-16",
      name: "录制16BITDAT磁带",
      tag: "16-bit 4磁头监录",
      media_id: "DAT-60",
      media_sub: "48kHz / 16-bit (标准)",
      nr_mode: "Coaxial 同轴",
      recorder_sku: "DAT-PRO-001",
      recorder_label: "Sony PCM-2700A",
      source_sku: "CD-PL-001",
      source_label: "Sony CDP-MS1",
      chain_label: "Sony CDP-MS1 -> Sony PCM-2700A 4磁头实时监录",
      blank_media_model: "Sony DT-60RA / Maxell DM60",
      rec_level_note: "16-bit 48kHz · 4磁头实时监录",
      digital_fmt: "FLAC 16bit/44.1kHz (私密母带)"
    },
    {
      id: "PRE-MD-ES",
      name: "ES-MD",
      tag: "ES 高端光纤",
      media_id: "MD-74",
      media_sub: "SP 292kbps (ATRAC)",
      nr_mode: "Optical 光纤直录",
      recorder_sku: "MD-DK-003",
      recorder_label: "Sony MDS-JA555ES",
      source_sku: "CD-PL-001",
      source_label: "Sony CDP-MS1",
      chain_label: "Sony CDP-MS1 -> Sony MDS-JA555ES 光纤直录",
      blank_media_model: "Sony ES 74min / Sony Neige 74",
      rec_level_note: "ATRAC Type-R · Optical Sync 0dB",
      digital_fmt: "FLAC 16bit/44.1kHz (私密母带)"
    },
    {
      id: "PRE-MD-NET",
      name: "NETMD",
      tag: "USB 高速直写",
      media_id: "MD-80",
      media_sub: "SP 292kbps (ATRAC)",
      nr_mode: "NetMD USB",
      recorder_sku: "MD-NET-002",
      recorder_label: "Sony LAM-X1",
      source_sku: "AMP-DAC-003",
      source_label: "Chord Mojo",
      chain_label: "Web MiniDisc Pro USB -> Sony LAM-X1 高速写入",
      blank_media_model: "Sony Color 80min / TDK Fine 80",
      rec_level_note: "Web MiniDisc Pro USB 直写 · SP模式",
      digital_fmt: "FLAC 16bit/44.1kHz (私密母带)"
    },
    {
      id: "PRE-MD-HI",
      name: "Hi-MD",
      tag: "1GB 线性 PCM",
      media_id: "HIMD-1G",
      media_sub: "Linear PCM 16bit/44.1kHz",
      nr_mode: "SonicStage / Web MiniDisc",
      recorder_sku: "MD-WM-001",
      recorder_label: "Sony MZ-RH1",
      source_sku: "AMP-DAC-003",
      source_label: "Chord Mojo",
      chain_label: "Chord Mojo / USB -> Sony MZ-RH1 Hi-MD 无损直录",
      blank_media_model: "Sony HMD1G 1GB 空白碟",
      rec_level_note: "Linear PCM 16bit/44.1kHz 无损直录",
      digital_fmt: "FLAC 16bit/44.1kHz (私密母带)"
    },
    {
      id: "PRE-NT-MINI",
      name: "NT（超级迷你）磁带",
      tag: "Scoopman 邮票带",
      media_id: "NT-90",
      media_sub: "NT 12-bit 非线性数字 (32kHz)",
      nr_mode: "Analog 线路直录",
      recorder_sku: "",
      recorder_label: "Sony Scoopman NT-1 / NT-2",
      source_sku: "AMP-DAC-003",
      source_label: "Chord Mojo",
      chain_label: "Chord Mojo -> Sony Scoopman NT 邮票带直录",
      blank_media_model: "Sony NTC-90 / NTC-60 邮票数字带",
      rec_level_note: "32kHz 12-bit 非追踪数字 · 便携采样",
      digital_fmt: "MP3 320kbps (便携试听)"
    },
    {
      id: "PRE-MICRO-CAS",
      name: "迷你磁带",
      tag: "Micro Lo-Fi 双面",
      media_id: "MC-60",
      media_sub: "2.4 cm/s 标准音乐速",
      nr_mode: "Analog 模拟直录 (Lo-Fi)",
      recorder_sku: "CAS-MC-001",
      recorder_label: "Sony M-1PD",
      source_sku: "AMP-DAC-003",
      source_label: "Chord Mojo",
      chain_label: "Chord Mojo -> Sony M-1PD 迷你磁带 Lo-Fi 直录",
      blank_media_model: "Sony MC-60 / TDK D-MC60",
      rec_level_note: "2.4cm/s 复古暖糊 Lo-Fi 质感",
      digital_fmt: "MP3 320kbps (便携试听)"
    },
    {
      id: "PRE-HI8-PRO",
      name: "Tascam Hi-8多轨广播级",
      tag: "192kHz 广播母带",
      media_id: "HI8-PCM",
      media_sub: "DA-98HR 24-bit / 192kHz",
      nr_mode: "AES/EBU 8ch",
      recorder_sku: "DAT-PRO-006",
      recorder_label: "TASCAM DA-98HR",
      source_sku: "AMP-PWR-001",
      source_label: "TASCAM IF-AE8HR",
      chain_label: "TASCAM IF-AE8HR (AES/EBU 8ch) -> TASCAM DA-98HR",
      blank_media_model: "Sony HMPX-60 / DTRS E6 HMEX",
      rec_level_note: "192kHz / 24-bit 广播级母带 · 物理带宽天花板",
      digital_fmt: "WAV 24bit/48kHz (私密母带)"
    }
  ];

  const REC_MEMORY_TYPES = [
    "动漫 OST / 插曲",
    "电影原声 / 配乐",
    "日剧 / 剧集回忆",
    "个人深夜歌单",
    "实体 CD 精选转录",
    "现场 Live / 绝版翻录",
    "城市环境音 / 语音寄语"
  ];

  const REC_GENRES = [
    "Anime OST", "Film Score", "City Pop", "J-Rock / J-Pop",
    "Jazz / Fusion", "Blues / Classic Rock", "Lo-Fi / Ambient", "Synthwave / 赛博"
  ];

  const REC_STATUS_OPTS = [
    "策划排轨中",
    "实机转录中",
    "贴标封装中",
    "待取件",
    "已完成母带",
    "已上架书店",
    "已交付"
  ];

  const REC_DEFAULT_BLANKS = [
    { id: "BLK-001", name: "TDK SA-60 / Sony UX-S 60", media_id: "CAS-C60", media_sub: "Type II 铬带 (CrO2)", qty: 12, min_qty: 5, unit_cost: 38, unit_price: 98, location: "耗材抽屉 A1", notes: "录制磁带-1 常用主力铬带" },
    { id: "BLK-002", name: "Sony Metal Master / Maxell MX-S 90", media_id: "CAS-C90", media_sub: "Type IV 金属带 (Metal)", qty: 4, min_qty: 3, unit_cost: 165, unit_price: 298, location: "防潮箱 A2", notes: "录制磁带-2 高端金属带" },
    { id: "BLK-003", name: "Sony PDP-90C / TDK DA-RXG 90", media_id: "DAT-90", media_sub: "48kHz / 24-bit HR", qty: 8, min_qty: 4, unit_cost: 68, unit_price: 168, location: "耗材抽屉 B1", notes: "24-bit HR DAT 专业带" },
    { id: "BLK-004", name: "Sony DT-60RA / Maxell DM60", media_id: "DAT-60", media_sub: "48kHz / 16-bit (标准)", qty: 6, min_qty: 3, unit_cost: 45, unit_price: 128, location: "耗材抽屉 B1", notes: "16-bit DAT 经典标准带" },
    { id: "BLK-005", name: "Sony ES 74min / Sony Neige 74", media_id: "MD-74", media_sub: "SP 292kbps (ATRAC)", qty: 15, min_qty: 5, unit_cost: 22, unit_price: 88, location: "耗材抽屉 C1", notes: "ES-MD 门店高频空白碟" },
    { id: "BLK-006", name: "Sony Color 80min / TDK Fine 80", media_id: "MD-80", media_sub: "SP 292kbps (ATRAC)", qty: 10, min_qty: 4, unit_cost: 20, unit_price: 78, location: "耗材抽屉 C1", notes: "NetMD 高速写入常用" },
    { id: "BLK-007", name: "Sony HMD1G 1GB 空白碟", media_id: "HIMD-1G", media_sub: "Linear PCM 16bit/44.1kHz", qty: 3, min_qty: 2, unit_cost: 220, unit_price: 398, location: "防潮箱 C2", notes: "稀缺 1GB Hi-MD 空白碟" },
    { id: "BLK-008", name: "Sony NTC-90 / NTC-60 邮票数字带", media_id: "NT-90", media_sub: "NT 12-bit 非线性数字 (32kHz)", qty: 2, min_qty: 2, unit_cost: 135, unit_price: 268, location: "防潮箱 D1", notes: "Scoopman NT 超级迷你带" },
    { id: "BLK-009", name: "Sony MC-60 / TDK D-MC60 迷你磁带", media_id: "MC-60", media_sub: "2.4 cm/s 标准音乐速", qty: 8, min_qty: 3, unit_cost: 28, unit_price: 88, location: "耗材抽屉 D2", notes: "Micro-Cassette Lo-Fi 专用" },
    { id: "BLK-010", name: "Sony HMPX-60 / DTRS E6 HMEX", media_id: "HI8-PCM", media_sub: "DA-98HR 24-bit / 192kHz", qty: 4, min_qty: 2, unit_cost: 95, unit_price: 248, location: "专业柜 E1", notes: "Tascam DA-98HR 广播级专用带" }
  ];

  const REC_DIGITAL_FMTS = [
    "未备份",
    "WAV 24bit/48kHz (私密母带)",
    "FLAC 16bit/44.1kHz (私密母带)",
    "MP3 320kbps (便携试听)",
    "仅公开歌单配方 (无版权原曲)"
  ];

  const REC_ICO = {
    rec: '<svg class="hud-ico" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2.2" fill="currentColor"/></svg>',
    tape: '<svg class="hud-ico" viewBox="0 0 16 16"><rect x="1.5" y="3.5" width="13" height="9"/><circle cx="5.2" cy="8" r="1.5"/><circle cx="10.8" cy="8" r="1.5"/><path d="M5.2 9.5h5.6M3.5 12.5l1-2h7l1 2"/></svg>',
    box: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M2 5l6-3 6 3v6l-6 3-6-3V5z"/><path d="M2 5l6 3 6-3M8 8v6"/></svg>',
    book: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M2.5 3h4.5a1.5 1.5 0 011.5 1.5V13a1 1 0 00-1-1H2.5V3zM13.5 3H9a1.5 1.5 0 00-1.5 1.5V13a1 1 0 011-1h5V3z"/></svg>',
    print: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M4 5V2.5h8V5M4 11H2.5V6h11v5H12M4.5 9h7v4.5h-7z"/></svg>',
    chart: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M2.5 13.5h11M4 11V7M8 11V3.5M12 11V5.5"/></svg>',
    plus: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg>',
    heart: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 13.2S2.5 9.6 2.5 5.8A3 3 0 018 4a3 3 0 015.5 1.8c0 3.8-5.5 7.4-5.5 7.4z"/></svg>',
    copy: '<svg class="hud-ico" viewBox="0 0 16 16"><rect x="5" y="5" width="8.5" height="8.5"/><path d="M11 5V2.5H2.5V11H5"/></svg>',
    dl: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M8 2v8M5 7l3 3 3-3M2.5 11.5v2h11v-2"/></svg>',
    link: '<svg class="hud-ico" viewBox="0 0 16 16"><path d="M6.5 9.5l3-3M5 7.5L3.5 9a2.5 2.5 0 003.5 3.5L8.5 11M11 8.5L12.5 7A2.5 2.5 0 009 3.5L7.5 5"/></svg>'
  };

  const DEFAULT_SESSIONS_SEED = [
    {
      id: "REC-001",
      title: "深夜东京电台 · 90s 动漫与城市律动",
      creator: "NOW 主理人",
      memory_type: "动漫 OST / 插曲",
      ip_source: "Cowboy Bebop / 攻壳机动队 / City Pop",
      genre: "Anime OST",
      mood_tags: "深夜独处, 模拟暖声, 霓虹雨夜",
      memory_story: "把 90 年代最喜欢的动画插曲和山下达郎式的城市律动录进一盘 C60 铬带。A 面是星际牛仔的爵士开场，翻面 B 面直接切入雨夜氛围。",
      media_id: "CAS-C60",
      media_sub: "Type II 铬带 (CrO2)",
      nr_mode: "Dolby Off",
      blank_media_model: "TDK SA-60 / Sony UX-S 60",
      rec_level_note: "Peak +2dB · Bias -1格 · 模拟暖调",
      status: "已上架书店",
      is_public_recipe: true,
      recorder_sku: "CAS-DK-002",
      recorder_label: "AIWA / EXCELIA XK-009",
      source_sku: "CD-PL-001",
      source_label: "Sony CDP-MS1",
      chain_id: "",
      chain_label: "CD/DAC -> AIWA XK-009 模拟直录",
      digital_fmt: "WAV 24bit/48kHz (私密母带)",
      digital_ref: "LOCAL://Master_Archive/REC-001_TokyoMidnight.wav",
      likes: 18,
      clones: 7,
      backups: 5,
      created_at: "2026-12-03",
      _updated_at: 1796340000000,
      tracks: [
        { side: "A", title: "Tank!", artist: "Seatbelts", source_work: "Cowboy Bebop", dur_sec: 210, cd_id: "" },
        { side: "A", title: "Space Lion", artist: "Seatbelts", source_work: "Cowboy Bebop", dur_sec: 430, cd_id: "" },
        { side: "A", title: "Inner Universe", artist: "Origa / 菅野洋子", source_work: "攻壳机动队 SAC", dur_sec: 295, cd_id: "" },
        { side: "A", title: "Plastic Love", artist: "竹内玛莉亚", source_work: "Variety (1984)", dur_sec: 293, cd_id: "" },
        { side: "B", title: "The Real Folk Blues", artist: "山根麻衣", source_work: "Cowboy Bebop ED", dur_sec: 376, cd_id: "" },
        { side: "B", title: "Blue", artist: "山根麻衣", source_work: "Cowboy Bebop", dur_sec: 304, cd_id: "" },
        { side: "B", title: "Stay With Me", artist: "松原美纪", source_work: "Pocket Park", dur_sec: 312, cd_id: "" }
      ]
    },
    {
      id: "REC-002",
      title: "余命十年与胶片雨夜 · 电影插曲精选",
      creator: "记忆书店样板",
      memory_type: "电影原声 / 配乐",
      ip_source: "余命十年 / 情书 / 花束般的恋爱",
      genre: "Film Score",
      mood_tags: "胶片感, 治愈, 通勤随身听",
      memory_story: "配合便携 MD 随身听出门散步用的 74 分钟精选碟，收录几部最打动人的日本电影原声与片尾曲，光纤直录保留通透人声。",
      media_id: "MD-74",
      media_sub: "SP 292kbps (ATRAC)",
      nr_mode: "Optical 光纤直录",
      blank_media_model: "Sony Neige 74min / TDK Fine 74",
      rec_level_note: "Digital Sync 同步录音 · 0dB",
      status: "已完成母带",
      is_public_recipe: true,
      recorder_sku: "MD-PRO-002",
      recorder_label: "TASCAM MD-901R",
      source_sku: "AMP-DAC-003",
      source_label: "Chord Mojo",
      chain_id: "",
      chain_label: "光纤直录 -> TASCAM MD-901R -> Sony MZ-RH1 试听",
      digital_fmt: "FLAC 16bit/44.1kHz (私密母带)",
      digital_ref: "LOCAL://Master_Archive/REC-002_FilmRain.flac",
      likes: 12,
      clones: 4,
      backups: 3,
      created_at: "2026-12-03",
      _updated_at: 1796340100000,
      tracks: [
        { side: "A", title: "うるうびと (闰人)", artist: "RADWIMPS", source_work: "余命十年", dur_sec: 342, cd_id: "" },
        { side: "A", title: "A Winter Story", artist: "Remedios", source_work: "情书 Love Letter", dur_sec: 205, cd_id: "" },
        { side: "A", title: "勿忘", artist: "Awesome City Club", source_work: "花束般的恋爱", dur_sec: 251, cd_id: "" },
        { side: "A", title: "Merry Christmas Mr. Lawrence", artist: "坂本龙一", source_work: "圣诞快乐劳伦斯先生", dur_sec: 285, cd_id: "" }
      ]
    },
    {
      id: "REC-003",
      title: "大动态母带试音 · 蓝调吉他与日摇现场",
      creator: "NOW 录音室",
      memory_type: "实体 CD 精选转录",
      ip_source: "馆藏 T1/T2 实体 CD 精选",
      genre: "Blues / Classic Rock",
      mood_tags: "高动态, 试音母带, 实体馆藏",
      memory_story: "从 NOW 实体 CD 馆藏挑出高动态现场曲目，用 24-bit 专业 DAT 录制一份门店试听母带，测试大动态人声与电吉他瞬态。",
      media_id: "DAT-90",
      media_sub: "48kHz / 24-bit HR",
      nr_mode: "AES/EBU 专业数字",
      blank_media_model: "Sony PDP-90C 专业 DAT 带",
      rec_level_note: "48kHz 24-bit HR · 留足 -3dB 动态余量",
      status: "策划排轨中",
      is_public_recipe: true,
      recorder_sku: "DAT-PRO-002",
      recorder_label: "TASCAM DA-45HR",
      source_sku: "MD-PRO-004",
      source_label: "TASCAM MD-CD1 MKIII",
      chain_id: "",
      chain_label: "AES/EBU 数字直录 -> TASCAM DA-45HR",
      digital_fmt: "仅公开歌单配方 (无版权原曲)",
      digital_ref: "",
      likes: 9,
      clones: 3,
      backups: 2,
      created_at: "2026-12-03",
      _updated_at: 1796340200000,
      tracks: [
        { side: "A", title: "Guitar Shop", artist: "Jeff Beck", source_work: "馆藏 CD 精选", dur_sec: 303, cd_id: "" },
        { side: "A", title: "Little Wing (Live)", artist: "Jimi Hendrix", source_work: "馆藏 CD 精选", dur_sec: 245, cd_id: "" },
        { side: "A", title: "My Favorite Things", artist: "John Coltrane", source_work: "馆藏 CD 精选", dur_sec: 821, cd_id: "" }
      ]
    }
  ];

  let recSubTab = "studio"; // studio | bookstore | jcard | analytics
  let recActiveId = "";
  let recShopFilters = { search: "", mediaGroup: "", memoryType: "", genre: "", sort: "hot_desc" };
  let recCdPickSide = "A";
  let recCdPickQuery = "";

  function rEsc(s) {
    if (typeof esc === "function") return esc(s);
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function getMediaSpec(mediaId) {
    return REC_MEDIA_SPECS.find(m => m.id === mediaId) || REC_MEDIA_SPECS[1];
  }

  function fmtDur(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function parseDurToSec(str) {
    const raw = String(str || "").trim();
    if (!raw) return 240;
    if (/^\d+$/.test(raw)) return Number(raw);
    const m = raw.match(/^(\d{1,3})\s*[:：.]\s*(\d{1,2})$/);
    if (m) return Number(m[1]) * 60 + Math.min(59, Number(m[2]));
    return 240;
  }

  function ensureRecordingSessions() {
    if (typeof DB === "undefined" || !DB) return [];
    if (!Array.isArray(DB.recording_sessions)) {
      DB.recording_sessions = JSON.parse(JSON.stringify(DEFAULT_SESSIONS_SEED));
    } else if (DB.recording_sessions.length === 0 && !DB._rec_seeded_once) {
      DB.recording_sessions = JSON.parse(JSON.stringify(DEFAULT_SESSIONS_SEED));
      DB._rec_seeded_once = true;
    }
    if (!recActiveId && DB.recording_sessions.length) {
      recActiveId = DB.recording_sessions[0].id;
    }
    return DB.recording_sessions;
  }

  window.getRecordingSessions = ensureRecordingSessions;

  let recOpsFilter = { blankGroup: "", onlyLow: false, orderStatus: "" };
  let recBlankEditId = "";

  function ensureRecordingPresets() {
    if (typeof DB === "undefined" || !DB) return [];
    if (!Array.isArray(DB.recording_presets)) {
      DB.recording_presets = JSON.parse(JSON.stringify(REC_DEFAULT_PRESETS));
      DB._rec_presets_seeded_once = true;
    } else if (DB.recording_presets.length === 0 && !DB._rec_presets_seeded_once) {
      DB.recording_presets = JSON.parse(JSON.stringify(REC_DEFAULT_PRESETS));
      DB._rec_presets_seeded_once = true;
    }
    return DB.recording_presets;
  }

  function getAllRecordingPresets() {
    return ensureRecordingPresets();
  }

  function ensureRecordingBlanks() {
    if (typeof DB === "undefined" || !DB) return [];
    if (!Array.isArray(DB.recording_blanks)) {
      DB.recording_blanks = JSON.parse(JSON.stringify(REC_DEFAULT_BLANKS));
      DB._rec_blanks_seeded_once = true;
    } else if (DB.recording_blanks.length === 0 && !DB._rec_blanks_seeded_once) {
      DB.recording_blanks = JSON.parse(JSON.stringify(REC_DEFAULT_BLANKS));
      DB._rec_blanks_seeded_once = true;
    }
    return DB.recording_blanks;
  }

  function findMatchingBlankForMedia(mediaId) {
    const blanks = ensureRecordingBlanks();
    return blanks.find(b => b.media_id === mediaId) || null;
  }

  function getDefaultDeckThreshold(sku, label) {
    const s = `${sku || ""} ${label || ""}`;
    if (/MD-|MDS|MZ-|LAM-/i.test(s)) return 1200;
    return 600;
  }

  function ensureDeckUsage() {
    if (typeof DB === "undefined" || !DB) return {};
    if (!DB.recording_deck_usage || typeof DB.recording_deck_usage !== "object" || Array.isArray(DB.recording_deck_usage)) {
      DB.recording_deck_usage = {};
    }
    const map = DB.recording_deck_usage;
    if (Object.keys(map).length === 0) {
      const presets = ensureRecordingPresets();
      presets.forEach(p => {
        const key = (p.recorder_sku || p.recorder_label || "").trim();
        if (!key || map[key]) return;
        map[key] = {
          key,
          sku: p.recorder_sku || "",
          label: p.recorder_label || key,
          total_sessions: 0,
          total_minutes: 0,
          sessions_since_clean: 0,
          minutes_since_clean: 0,
          threshold_min: getDefaultDeckThreshold(p.recorder_sku, p.recorder_label),
          last_cleaned_at: "",
          last_used_at: ""
        };
      });
    }
    return map;
  }

  function getDeckUsageList() {
    const map = ensureDeckUsage();
    return Object.values(map).sort((a, b) => {
      const ra = (a.minutes_since_clean || 0) / Math.max(1, a.threshold_min || 600);
      const rb = (b.minutes_since_clean || 0) / Math.max(1, b.threshold_min || 600);
      return rb - ra || (b.total_minutes || 0) - (a.total_minutes || 0);
    });
  }

  function getActiveSession() {
    const list = ensureRecordingSessions();
    let s = list.find(x => x.id === recActiveId);
    if (!s && list.length) {
      s = list[0];
      recActiveId = s.id;
    }
    return s || null;
  }

  function calcSessionTiming(sess) {
    const spec = getMediaSpec(sess.media_id);
    const tracks = Array.isArray(sess.tracks) ? sess.tracks : [];
    const aTracks = spec.sides === 2 ? tracks.filter(t => (t.side || "A") === "A") : tracks;
    const bTracks = spec.sides === 2 ? tracks.filter(t => t.side === "B") : [];
    const aSec = aTracks.reduce((acc, t) => acc + (Number(t.dur_sec) || 0), 0);
    const bSec = bTracks.reduce((acc, t) => acc + (Number(t.dur_sec) || 0), 0);
    const totalSec = aSec + bSec;
    return {
      spec,
      aTracks,
      bTracks,
      aSec,
      bSec,
      totalSec,
      aPct: Math.min(100, Math.round((aSec / Math.max(1, spec.sideSec)) * 100)),
      bPct: spec.sides === 2 ? Math.min(100, Math.round((bSec / Math.max(1, spec.sideSec)) * 100)) : 0,
      aOver: aSec > spec.sideSec,
      bOver: spec.sides === 2 && bSec > spec.sideSec,
      totalOver: totalSec > spec.totalSec
    };
  }

  function getInventoryRecorders() {
    const inv = (typeof DB !== "undefined" && DB && Array.isArray(DB.inventory)) ? DB.inventory : [];
    return inv.filter(it => {
      const cat = String(it.cat || "");
      const sub = String(it.sub || "");
      const strat = String(it.strategy || "");
      return /磁带|MD|DAT|CD|黑胶/i.test(cat) || /卡座|专业机|录音|播放机|DAC/i.test(sub) || strat === "录音区/试听主力";
    });
  }

  function injectRecordingStudioStyles() {
    if (document.getElementById("recHudStyles")) return;
    const st = document.createElement("style");
    st.id = "recHudStyles";
    st.textContent = `
      .rec-kpi-grid {
        display: grid; grid-template-columns: repeat(6, 1fr); gap: 7px; margin-bottom: 10px;
      }
      @media (max-width: 1280px) { .rec-kpi-grid { grid-template-columns: repeat(3, 1fr); } }

      .rec-studio-layout {
        display: grid; grid-template-columns: 240px minmax(0, 1fr) 340px; gap: 12px; align-items: start;
      }
      @media (max-width: 1280px) { .rec-studio-layout { grid-template-columns: 220px minmax(0, 1fr); } }
      @media (max-width: 1024px) { .rec-studio-layout { grid-template-columns: 1fr; } }

      .rec-panel {
        --r-frame: var(--border);
        position: relative; isolation: isolate;
        background: var(--r-frame); clip-path: var(--chamfer);
        padding: 13px 14px; display: flex; flex-direction: column; gap: 10px;
      }
      .rec-panel::before {
        content: ""; position: absolute; inset: 1px; z-index: -1;
        background: linear-gradient(var(--r-accent, var(--cyan)), var(--r-accent, var(--cyan))) 0 0 / 44px 2px no-repeat, var(--chassis);
        clip-path: var(--chamfer-in); pointer-events: none;
      }
      .rec-panel.is-yellow { --r-frame: rgba(252, 238, 10, 0.55); --r-accent: var(--yellow); }
      .rec-panel.is-crimson { --r-accent: var(--crimson); }

      .rec-sec-hd {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        padding-bottom: 7px; border-bottom: 1px solid var(--border);
        font-family: var(--font-display); font-size: 13.5px; font-weight: 700; color: var(--ink);
      }
      .rec-sec-code { font-family: var(--font-mono); font-size: 10px; color: var(--cyan); letter-spacing: 0.06em; }

      .rec-sess-list { display: flex; flex-direction: column; gap: 6px; max-height: 68vh; overflow-y: auto; }
      .rec-sess-item {
        background: rgba(11, 10, 16, 0.8); border: 1px solid var(--border); border-left: 3px solid var(--border);
        padding: 8px 9px; cursor: pointer; transition: border-color 0.14s, background 0.14s;
      }
      .rec-sess-item:hover { border-color: var(--cyan); background: var(--elevated); }
      .rec-sess-item.active { border-color: var(--cyan); border-left-color: var(--yellow); background: rgba(0, 240, 255, 0.08); }
      .rec-sess-id { font-family: var(--font-mono); font-size: 10px; color: var(--cyan); display: flex; justify-content: space-between; }
      .rec-sess-title { font-size: 12.5px; font-weight: 700; color: var(--ink); margin-top: 2px; line-height: 1.3; }
      .rec-sess-meta { font-family: var(--font-mono); font-size: 10px; color: var(--muted); margin-top: 4px; }

      .rec-media-chips { display: flex; flex-wrap: wrap; gap: 5px; }
      .rec-media-chip {
        border: 1px solid var(--border); background: #0D0B14; color: var(--muted);
        padding: 5px 9px; font-family: var(--font-mono); font-size: 11px; font-weight: 600;
        cursor: pointer; border-radius: 0; transition: border-color 0.13s, color 0.13s, background 0.13s;
      }
      .rec-media-chip:hover { border-color: var(--cyan); color: var(--ink); }
      .rec-media-chip.active { border-color: var(--yellow); color: #0B0A10; background: var(--yellow); font-weight: 700; }

      .rec-preset-box {
        background: rgba(11, 10, 16, 0.78); border: 1px solid var(--border); border-left: 2px solid var(--cyan);
        padding: 8px 9px; display: flex; flex-direction: column; gap: 7px;
      }
      .rec-preset-hd {
        display: flex; justify-content: space-between; align-items: center; gap: 6px;
        font-family: var(--font-mono); font-size: 10px; color: var(--cyan); letter-spacing: 0.05em;
      }
      .rec-preset-chips {
        display: grid; grid-template-columns: 1fr 1fr; gap: 5px;
      }
      .rec-preset-chip {
        position: relative; text-align: left;
        border: 1px solid var(--border); background: #0D0B14; color: var(--ink);
        padding: 5px 7px; cursor: pointer; border-radius: 0;
        display: flex; flex-direction: column; gap: 1px;
        transition: border-color 0.13s, background 0.13s;
      }
      .rec-preset-chip:hover { border-color: var(--cyan); background: var(--elevated); }
      .rec-preset-chip.active {
        border-color: var(--yellow); background: rgba(252, 238, 10, 0.12);
      }
      .rec-preset-chip .p-name {
        font-size: 11px; font-weight: 700; color: var(--ink); line-height: 1.25;
        padding-right: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .rec-preset-chip.active .p-name { color: var(--yellow); }
      .rec-preset-chip .p-tag {
        font-family: var(--font-mono); font-size: 9.5px; color: var(--muted);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .rec-preset-chip .p-del {
        position: absolute; top: 3px; right: 4px;
        font-family: var(--font-mono); font-size: 10px; color: var(--muted);
        padding: 0 3px; line-height: 1.2;
      }
      .rec-preset-chip .p-del:hover { color: var(--crimson); }

      .rec-sides-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .rec-sides-grid.single { grid-template-columns: 1fr; }

      .rec-side-box {
        background: rgba(11, 10, 16, 0.72); border: 1px solid var(--border); padding: 10px;
        display: flex; flex-direction: column; gap: 8px;
      }
      .rec-side-hd {
        display: flex; justify-content: space-between; align-items: center; gap: 6px;
        font-family: var(--font-mono); font-size: 11px; font-weight: 700; color: var(--cyan);
      }
      .rec-meter-track {
        height: 6px; background: #09080E; border: 1px solid var(--border); overflow: hidden;
      }
      .rec-meter-fill { height: 100%; background: var(--cyan); transition: width 0.2s ease; }
      .rec-meter-fill.warn { background: var(--amber); }
      .rec-meter-fill.over { background: var(--crimson); }

      .rec-track-list { display: flex; flex-direction: column; gap: 5px; }
      .rec-track-row {
        display: flex; align-items: center; gap: 7px;
        background: var(--chassis); border: 1px solid var(--border-soft); border-left: 2px solid var(--cyan);
        padding: 6px 8px;
      }
      .rec-track-num { font-family: var(--font-mono); font-size: 10.5px; color: var(--muted); width: 20px; flex-shrink: 0; }
      .rec-track-main { flex: 1; min-width: 0; }
      .rec-track-title { font-size: 12.5px; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .rec-track-sub { font-family: var(--font-mono); font-size: 10.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .rec-track-dur { font-family: var(--font-mono); font-size: 11px; color: var(--yellow); font-weight: 700; flex-shrink: 0; }
      .rec-track-acts { display: flex; gap: 3px; flex-shrink: 0; }
      .rec-mini-btn {
        border: 1px solid var(--border); background: #0D0B14; color: var(--muted);
        padding: 2px 6px; font-family: var(--font-mono); font-size: 10px; cursor: pointer; border-radius: 0;
      }
      .rec-mini-btn:hover { border-color: var(--cyan); color: var(--cyan); }
      .rec-mini-btn.del:hover { border-color: var(--crimson); color: var(--crimson); }

      .rec-add-track-bar {
        display: grid; grid-template-columns: 1.4fr 1fr 1fr 72px auto; gap: 6px; align-items: center;
      }

      .rec-form-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .rec-field label {
        display: block; font-family: var(--font-mono); font-size: 10px; color: var(--muted); margin-bottom: 3px;
      }
      .rec-field input, .rec-field select, .rec-field textarea {
        font-size: 12px; padding: 6px 8px; border-radius: 0;
      }

      /* Bookstore Cards */
      .rec-shop-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 13px; }
      .rec-mem-card {
        --c-frame: var(--border); --c-fill: var(--chassis);
        position: relative; isolation: isolate;
        background: var(--c-frame); clip-path: var(--chamfer);
        padding: 15px; display: flex; flex-direction: column; gap: 9px;
        transition: background 0.14s ease;
      }
      .rec-mem-card::before {
        content: ""; position: absolute; inset: 1px; z-index: -1;
        background: linear-gradient(var(--m-bar, var(--cyan)), var(--m-bar, var(--cyan))) 0 0 / 52px 2px no-repeat, var(--c-fill);
        clip-path: var(--chamfer-in); pointer-events: none;
      }
      .rec-mem-card:hover { --c-frame: var(--cyan); --c-fill: var(--elevated); }
      .rec-mem-card.m-cas { --m-bar: var(--yellow); }
      .rec-mem-card.m-md { --m-bar: var(--cyan); }
      .rec-mem-card.m-dat { --m-bar: var(--crimson); }
      .rec-mem-card.m-other { --m-bar: var(--green); }
      .rec-story-quote {
        font-size: 12px; color: #dcd6e8; line-height: 1.55;
        background: rgba(11, 10, 16, 0.65); padding: 8px 10px;
        border-left: 2px solid var(--m-bar, var(--cyan));
      }
      .rec-card-foot {
        display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;
        margin-top: auto; padding-top: 8px; border-top: 1px solid var(--border-soft);
      }

      /* Printable J-Card & MD Label Studio */
      .rec-jcard-sheet {
        background: #FFFFFF; color: #0B0A10; border: 2px solid #111;
        display: grid; grid-template-columns: 1.15fr 72px 1.25fr;
        max-width: 820px; margin: 0 auto; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
      }
      @media (max-width: 768px) { .rec-jcard-sheet { grid-template-columns: 1fr; } }
      .rec-jcard-front {
        background: #0B0A10; color: #F2F4F8; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; gap: 12px;
        border-right: 2px dashed #444;
      }
      .rec-jcard-spine {
        background: #FCEE0A; color: #0B0A10; padding: 12px 6px;
        display: flex; flex-direction: column; align-items: center; justify-content: space-between;
        border-right: 2px dashed #444; font-family: var(--font-mono); font-weight: 700;
      }
      .rec-jcard-spine-txt {
        writing-mode: vertical-rl; text-orientation: mixed; font-size: 13px; letter-spacing: 0.08em;
      }
      .rec-jcard-back { padding: 16px; display: flex; flex-direction: column; gap: 8px; background: #FAFAFC; color: #111; }
      .rec-jcard-tracks { font-family: var(--font-mono); font-size: 11px; line-height: 1.55; }

      /* ===== STAGE 3: 1:1 MULTI-MEDIA PRINT STUDIO & THEMES ===== */
      .rec-print-stage {
        background: #181620; border: 1px dashed var(--border); padding: 18px;
        display: flex; flex-direction: column; align-items: center; gap: 18px; overflow-x: auto;
      }
      .rec-print-canvas {
        display: flex; flex-direction: column; align-items: center; gap: 16px;
        -webkit-print-color-adjust: exact; print-color-adjust: exact;
      }
      .rec-p-dim-lbl {
        font-family: var(--font-mono); font-size: 10px; color: #8E869E; letter-spacing: 0.05em;
        margin-bottom: 4px; text-align: center;
      }
      .rec-p-jcard {
        display: grid; grid-template-columns: 65mm 13mm 26mm; width: 104mm; min-height: 101.6mm;
        border: 0.35mm solid #222; box-sizing: border-box; overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
      }
      .rec-p-jcard-front { padding: 4mm; display: flex; flex-direction: column; justify-content: space-between; border-right: 0.35mm dashed #666; overflow: hidden; }
      .rec-p-jcard-spine { padding: 3mm 1mm; display: flex; flex-direction: column; align-items: center; justify-content: space-between; border-right: 0.35mm dashed #666; font-family: var(--font-mono); font-weight: 700; }
      .rec-p-jcard-back { padding: 3mm; display: flex; flex-direction: column; gap: 2mm; overflow: hidden; }
      .rec-p-cover-img { width: 100%; height: 38mm; object-fit: cover; display: block; margin-bottom: 2.5mm; border: 0.3mm solid rgba(255,255,255,0.2); }
      .rec-p-shells { display: flex; flex-wrap: wrap; gap: 6mm; justify-content: center; }
      .rec-p-cas-shell {
        width: 88mm; height: 42mm; border: 0.35mm solid #222; box-sizing: border-box;
        padding: 2.5mm 3.5mm; display: flex; flex-direction: column; justify-content: space-between; position: relative;
      }
      .rec-p-cas-window {
        width: 44mm; height: 13mm; border: 0.3mm dashed #888; margin: 0 auto;
        display: flex; align-items: center; justify-content: center; font-family: var(--font-mono); font-size: 7pt; opacity: 0.55;
      }
      .rec-p-md-wrap { display: flex; flex-wrap: wrap; gap: 8mm; align-items: flex-start; justify-content: center; }
      .rec-p-md-insert { width: 68mm; height: 68mm; border: 0.35mm solid #222; padding: 3.5mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
      .rec-p-md-face { width: 38mm; height: 53mm; border: 0.35mm solid #222; padding: 2.5mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
      .rec-p-md-spine { width: 58mm; height: 5.5mm; border: 0.35mm solid #222; padding: 0 2mm; box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; font-family: var(--font-mono); font-size: 7pt; font-weight: 700; }
      .rec-p-dat-insert { display: grid; grid-template-columns: 74mm 10.5mm 54mm; width: 138.5mm; min-height: 54mm; border: 0.35mm solid #222; box-sizing: border-box; }
      .rec-p-dat-face { width: 50mm; height: 34mm; border: 0.35mm solid #222; padding: 2.5mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; }
      .rec-p-cdr-sheet { display: grid; grid-template-columns: 120mm 120mm; width: 240mm; max-width: 100%; border: 0.35mm solid #222; box-sizing: border-box; }
      .rec-p-cdr-panel { min-height: 120mm; padding: 6mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; }
      .rec-p-mini-card { width: 62mm; min-height: 44mm; border: 0.35mm solid #222; padding: 3mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; }

      /* Print Themes */
      .rec-pt-cyber { --pt-bg: #0B0A10; --pt-ink: #F2F4F8; --pt-acc: #FCEE0A; --pt-sub: #00F0FF; --pt-spine-bg: #FCEE0A; --pt-spine-ink: #0B0A10; --pt-back-bg: #FAFAFC; --pt-back-ink: #111111; --pt-muted: #9A92A8; }
      .rec-pt-film { --pt-bg: #F7F4EC; --pt-ink: #18181B; --pt-acc: #D93829; --pt-sub: #475569; --pt-spine-bg: #18181B; --pt-spine-ink: #F7F4EC; --pt-back-bg: #FFFFFF; --pt-back-ink: #18181B; --pt-muted: #64748B; }
      .rec-pt-kraft { --pt-bg: #DFCFAF; --pt-ink: #2B2118; --pt-acc: #8B2E1E; --pt-sub: #5C4734; --pt-spine-bg: #2B2118; --pt-spine-ink: #EFE4CE; --pt-back-bg: #EFE4CE; --pt-back-ink: #2B2118; --pt-muted: #6B5642; }

      @media print {
        .rec-p-dim-lbl { display: none !important; }
        .rec-print-canvas { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      }

      /* ===== STAGE 4: OFFLINE IPAD KIOSK MODE ===== */
      body.now-kiosk-mode .hud-header,
      body.now-kiosk-mode .hud-sidebar,
      body.now-kiosk-mode .view:not(#view-recording) { display: none !important; }
      body.now-kiosk-mode .shell { max-width: 100%; min-height: 100dvh; }
      body.now-kiosk-mode .container { padding: 14px 18px 28px; max-width: 1360px; margin: 0 auto; }
      body.now-kiosk-mode #view-recording { display: block !important; }
      .kiosk-topbar {
        display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;
        padding: 14px 18px; margin-bottom: 14px;
        background: var(--chassis); border: 1px solid var(--border); border-left: 4px solid var(--yellow);
      }
      .kiosk-brand-title { font-family: var(--font-display); font-size: 20px; font-weight: 800; color: var(--yellow); letter-spacing: 0.06em; }
      .kiosk-brand-sub { font-size: 12.5px; color: var(--muted); margin-top: 2px; }
      .kiosk-steps { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
      .kiosk-step-btn {
        flex: 1; min-width: 180px; text-align: left;
        background: var(--chassis); border: 1px solid var(--border); color: var(--muted);
        padding: 12px 14px; cursor: pointer; border-radius: 0;
        font-family: var(--font-display); font-size: 14px; font-weight: 700;
        transition: border-color 0.14s, background 0.14s, color 0.14s;
      }
      .kiosk-step-btn:hover { border-color: var(--cyan); color: var(--ink); }
      .kiosk-step-btn.active { border-color: var(--yellow); background: rgba(252, 238, 10, 0.1); color: var(--yellow); }
      .kiosk-preset-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
      .kiosk-preset-card {
        background: var(--chassis); border: 1px solid var(--border); border-top: 2px solid var(--cyan);
        padding: 14px; cursor: pointer; display: flex; flex-direction: column; gap: 7px;
        transition: border-color 0.14s, background 0.14s;
      }
      .kiosk-preset-card:hover { border-color: var(--cyan); background: var(--elevated); }
      .kiosk-preset-card.selected { border-color: var(--yellow); border-top-color: var(--yellow); background: rgba(252, 238, 10, 0.09); }
      .kiosk-ticket-box {
        max-width: 560px; margin: 24px auto; background: var(--chassis); border: 2px solid var(--yellow);
        padding: 24px; text-align: center; display: flex; flex-direction: column; gap: 12px;
      }

      @media screen and (max-width: 768px) {
        /* 0. 彻底防右侧裁切：所有网格轨道用 minmax(0, 1fr)，所有子容器 min-width:0 + max-width:100% */
        #view-recording,
        #view-recording > *,
        #view-recording .rec-studio-layout,
        #view-recording .rec-studio-layout > *,
        #view-recording .rec-sides-grid > *,
        #view-recording .rec-panel,
        #view-recording .rec-field,
        #view-recording .rec-mem-card,
        #view-recording .rec-shop-card {
          min-width: 0 !important;
          max-width: 100% !important;
          box-sizing: border-box !important;
        }
        #view-recording .rec-studio-layout,
        #view-recording .rec-sides-grid,
        #view-recording .rec-form-2 {
          grid-template-columns: minmax(0, 1fr) !important;
        }
        #view-recording input,
        #view-recording select,
        #view-recording textarea {
          max-width: 100% !important;
          min-width: 0 !important;
          box-sizing: border-box !important;
        }
        #view-recording .rec-field input,
        #view-recording .rec-field select,
        #view-recording .rec-field textarea,
        #view-recording .rec-add-track-bar input,
        #view-recording .rec-add-track-bar select {
          width: 100% !important;
        }
        #view-recording .rec-panel-head,
        #view-recording .rec-track-row {
          flex-wrap: wrap !important;
          max-width: 100% !important;
        }

        /* 1. 筛选/媒体芯片：取消强制横向滚动，改为竖版自然换行（KPI与子标签已由主样式统一接管） */
        .rec-media-chips, .rec-preset-chips, .kiosk-steps {
          display: flex !important;
          flex-wrap: wrap !important;
          overflow-x: visible !important;
          gap: 5px;
        }
        .rec-media-chip, .rec-preset-chip, .kiosk-step-btn {
          flex: 0 1 auto;
          white-space: normal;
          padding: 5px 8px;
          font-size: 11px;
        }
        .rec-panel { padding: 9px 10px; margin-bottom: 8px; }
        .rec-mem-card { padding: 8px 9px; gap: 6px; }

        /* 2. 录音室编曲台：添加音轨栏 & 预设管理弹窗竖版单列 */
        .rec-add-track-bar { grid-template-columns: minmax(0, 1fr) !important; gap: 6px; padding: 8px; }
        #recPresetManagerBody { grid-template-columns: minmax(0, 1fr) !important; gap: 10px !important; }

        /* 3. 耗材与工单 (ops) & 实体音乐大数据 (analytics)：内联双栏强制竖版单列 */
        #view-recording [style*="minmax(320px"],
        #view-recording [style*="minmax(300px"],
        #view-recording [style*="grid-template-columns:280px"],
        #view-recording [style*="grid-template-columns: 280px"] {
          grid-template-columns: minmax(0, 1fr) !important;
          gap: 10px !important;
        }

        /* 4. 记忆音乐书店 (bookstore)：340px 卡片改为竖版全宽单列 */
        .rec-shop-grid { grid-template-columns: minmax(0, 1fr) !important; gap: 10px; }

        /* 5. J-Card / 封面工坊 (jcard)：打印预览区竖版自适应，不再撑出横向滚动 */
        #view-recording select[style*="min-width:220px"] {
          width: 100% !important;
          min-width: 0 !important;
        }
        .rec-print-stage {
          overflow-x: hidden !important;
          align-items: stretch !important;
          gap: 12px;
        }
        .rec-p-jcard,
        .rec-p-dat-insert,
        .rec-p-cdr-sheet {
          width: 100% !important;
          max-width: 100% !important;
          grid-template-columns: minmax(0, 1fr) !important;
          min-height: auto !important;
        }
        .rec-p-shell,
        .rec-p-md-insert,
        .rec-p-md-face,
        .rec-p-md-spine,
        .rec-p-dat-face,
        .rec-p-mini-card {
          max-width: 100% !important;
          margin-left: auto;
          margin-right: auto;
        }

        /* 6. Kiosk 门店自助点歌模式 */
        .kiosk-topbar { padding: 8px 10px; gap: 6px; flex-wrap: wrap; }
        .kiosk-preset-grid { grid-template-columns: minmax(0, 1fr) !important; gap: 8px; }
        .kiosk-preset-card { padding: 10px; }
        .kiosk-ticket-box { margin: 12px auto; padding: 14px; }
        .kiosk-step-btn { min-width: 0 !important; }
      }
    `;
    document.head.appendChild(st);
  }

  function computeRecordingMetrics(list) {
    const total = list.length;
    const ready = list.filter(x => x.status === "已完成母带" || x.status === "已上架书店" || x.status === "已交付").length;
    const pendingOrders = list.filter(x => x.status !== "已交付" && x.status !== "已上架书店").length;
    const publicCnt = list.filter(x => x.is_public_recipe).length;
    const totalTracks = list.reduce((s, x) => s + (Array.isArray(x.tracks) ? x.tracks.length : 0), 0);
    const totalLikes = list.reduce((s, x) => s + (Number(x.likes) || 0), 0);
    const totalClones = list.reduce((s, x) => s + (Number(x.clones) || 0), 0);
    const blanks = ensureRecordingBlanks();
    const totalBlankQty = blanks.reduce((s, b) => s + (Number(b.qty) || 0), 0);
    const lowBlanks = blanks.filter(b => (Number(b.qty) || 0) <= (Number(b.min_qty) || 0)).length;
    const decks = getDeckUsageList();
    const maintDueDecks = decks.filter(d => (Number(d.minutes_since_clean) || 0) >= (Number(d.threshold_min) || 600)).length;
    return { total, ready, pendingOrders, publicCnt, totalTracks, totalLikes, totalClones, totalBlankQty, lowBlanks, maintDueDecks, blankTypes: blanks.length };
  }

  function renderKpis(m) {
    return `
      <div class="rec-kpi-grid">
        <div class="jp-kpi-card ${recSubTab === "studio" ? "is-active" : ""}" onclick="switchRecSubTab('studio')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">01</span><span class="jp-kpi-label">录制企划总计</span></span>
            <span class="jp-kpi-val">${m.total}</span>
          </div>
          <div class="jp-kpi-foot"><span class="jp-kpi-sub">已成母带 ${m.ready} 盘 · 排轨 ${m.totalTracks} 首</span></div>
        </div>

        <div class="jp-kpi-card ${recSubTab === "ops" ? "is-active" : ""} ${m.lowBlanks > 0 ? "is-alert" : ""}" onclick="switchRecSubTab('ops')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">02</span><span class="jp-kpi-label">空白介质库存</span></span>
            <span class="jp-kpi-val">${m.totalBlankQty}</span>
          </div>
          <div class="jp-kpi-foot"><span class="jp-kpi-sub">${m.blankTypes} 种规格 · ${m.lowBlanks > 0 ? `低库存预警 ${m.lowBlanks} 种` : "库存健康"}</span></div>
        </div>

        <div class="jp-kpi-card ${m.maintDueDecks > 0 ? "is-warn" : ""}" onclick="switchRecSubTab('ops')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">03</span><span class="jp-kpi-label">进行中工单</span></span>
            <span class="jp-kpi-val">${m.pendingOrders}</span>
          </div>
          <div class="jp-kpi-foot"><span class="jp-kpi-sub">${m.maintDueDecks > 0 ? `需保养机台 ${m.maintDueDecks} 台` : "实机磁头工时正常"}</span></div>
        </div>

        <div class="jp-kpi-card ${recSubTab === "bookstore" ? "is-active" : ""}" onclick="switchRecSubTab('bookstore')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">04</span><span class="jp-kpi-label">记忆书店上架</span></span>
            <span class="jp-kpi-val">${m.publicCnt}</span>
          </div>
          <div class="jp-kpi-foot"><span class="jp-kpi-sub">公开记忆配方 · 支持复用同款</span></div>
        </div>

        <div class="jp-kpi-card" onclick="switchRecSubTab('analytics')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">05</span><span class="jp-kpi-label">累计点赞热度</span></span>
            <span class="jp-kpi-val">${m.totalLikes}</span>
          </div>
          <div class="jp-kpi-foot"><span class="jp-kpi-sub">实体音乐大数据权重核心</span></div>
        </div>

        <div class="jp-kpi-card" onclick="switchRecSubTab('analytics')">
          <div class="jp-kpi-head">
            <span class="jp-kpi-title-group"><span class="jp-kpi-idx">06</span><span class="jp-kpi-label">配方复刻次数</span></span>
            <span class="jp-kpi-val">${m.totalClones}</span>
          </div>
          <div class="jp-kpi-foot"><span class="jp-kpi-sub">同款歌单转录需求指标</span></div>
        </div>
      </div>
    `;
  }

  function renderSubNav(m) {
    return `
      <div class="jp-subnav-bar">
        <div class="jp-subtabs">
          <button class="jp-subtab ${recSubTab === "studio" ? "active" : ""}" onclick="switchRecSubTab('studio')">${REC_ICO.tape}录音室编曲台 <span class="cnt">${m.total}</span><span class="hud-code">// DECK-01</span></button>
          <button class="jp-subtab ${recSubTab === "ops" ? "active" : ""}" onclick="switchRecSubTab('ops')">${REC_ICO.box}耗材与工单 <span class="cnt" style="${m.lowBlanks > 0 ? "color:var(--crimson);" : ""}">${m.pendingOrders}${m.lowBlanks > 0 ? `/${m.lowBlanks}!` : ""}</span><span class="hud-code">// OPS-02</span></button>
          <button class="jp-subtab ${recSubTab === "bookstore" ? "active" : ""}" onclick="switchRecSubTab('bookstore')">${REC_ICO.book}记忆音乐书店 <span class="cnt">${m.publicCnt}</span><span class="hud-code">// SHOP-03</span></button>
          <button class="jp-subtab ${recSubTab === "jcard" ? "active" : ""}" onclick="switchRecSubTab('jcard')">${REC_ICO.print}J-Card / 封面工坊 <span class="hud-code">// PRINT-04</span></button>
          <button class="jp-subtab ${recSubTab === "analytics" ? "active" : ""}" onclick="switchRecSubTab('analytics')">${REC_ICO.chart}实体音乐大数据 <span class="hud-code">// DATA-05</span></button>
        </div>
        <div class="mob-compact-bar">
          <button type="button" class="btn mob-drawer-toggle" onclick="toggleMobDrawer('view-recording', this, '更多工具')">更多工具 ▾</button>
          <button type="button" class="btn btn-primary mob-primary-cta" onclick="recCreateNewSession()">＋ 新建录制企划</button>
        </div>
        <div class="jp-nav-actions">
          <button class="jp-keycap-btn is-cyan" onclick="recEnterKioskMode()" title="切换至门店 iPad 访客前台点录模式（自动隐藏进货成本与后台）"><span class="hk-cap">${REC_ICO.rec}</span><span class="hk-lbl">门店前台模式</span></button>
          <button class="jp-keycap-btn" onclick="recImportRecipePrompt()" title="导入朋友分享的记忆歌单配方 JSON"><span class="hk-cap">${REC_ICO.link}</span><span class="hk-lbl">导入配方</span></button>
          <button class="jp-keycap-btn" onclick="recExportActiveRecipe()" title="导出当前企划的记忆配方 JSON 备份或分享"><span class="hk-cap">${REC_ICO.dl}</span><span class="hk-lbl">备份配方</span></button>
          <button class="jp-primary-btn" onclick="recCreateNewSession()">${REC_ICO.plus}新建录制企划</button>
        </div>
      </div>
    `;
  }

  function renderTrackSideBox(sess, side, tracks, usedSec, limitSec, isTwoSide) {
    const pct = Math.min(100, Math.round((usedSec / Math.max(1, limitSec)) * 100));
    const over = usedSec > limitSec;
    const remain = limitSec - usedSec;
    const fillCls = over ? "over" : pct >= 88 ? "warn" : "";
    const titleLbl = isTwoSide ? `SIDE ${side} // ${side === "A" ? "A面排轨" : "B面排轨"}` : "PROGRAM // 单面连续排轨";

    return `
      <div class="rec-side-box">
        <div class="rec-side-hd">
          <span>${titleLbl} (${tracks.length} 首)</span>
          <span style="color:${over ? "var(--crimson)" : remain < 120 ? "var(--amber)" : "var(--green)"};">
            ${fmtDur(usedSec)} / ${fmtDur(limitSec)} ${over ? `· 超出 +${fmtDur(-remain)}` : `· 余 ${fmtDur(remain)}`}
          </span>
        </div>
        <div class="rec-meter-track"><div class="rec-meter-fill ${fillCls}" style="width:${pct}%"></div></div>
        <div class="rec-track-list">
          ${tracks.length ? tracks.map((t, idx) => {
            const globalIdx = sess.tracks.indexOf(t);
            return `
              <div class="rec-track-row">
                <span class="rec-track-num">${String(idx + 1).padStart(2, "0")}</span>
                <div class="rec-track-main">
                  <div class="rec-track-title">${rEsc(t.title)}</div>
                  <div class="rec-track-sub">${rEsc(t.artist || "未知艺人")}${t.source_work ? ` · [${rEsc(t.source_work)}]` : ""}${t.cd_id ? ` · ${rEsc(t.cd_id)}` : ""}</div>
                </div>
                <span class="rec-track-dur">${fmtDur(t.dur_sec)}</span>
                <div class="rec-track-acts">
                  ${isTwoSide ? `<button type="button" class="rec-mini-btn" onclick="recFlipTrackSide(${globalIdx})" title="切换至另一面">${side === "A" ? "→B" : "→A"}</button>` : ""}
                  <button type="button" class="rec-mini-btn" onclick="recMoveTrack(${globalIdx}, -1)" title="上移">↑</button>
                  <button type="button" class="rec-mini-btn" onclick="recMoveTrack(${globalIdx}, 1)" title="下移">↓</button>
                  <button type="button" class="rec-mini-btn del" onclick="recRemoveTrack(${globalIdx})" title="移除">✕</button>
                </div>
              </div>
            `;
          }).join("") : `<div class="st-empty" style="padding:14px 8px;">暂无曲目 · 在下方手动录入或从实体 CD 库一键导入</div>`}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
          <button type="button" class="btn btn-sm btn-cyan" onclick="recOpenCdPicker('${side}')">+ 从馆藏 CD 库挑歌</button>
        </div>
      </div>
    `;
  }

  function renderStudioView(list) {
    const sess = getActiveSession();
    if (!sess) {
      return `<div class="st-empty" style="padding:40px;">暂无录制企划，点击右上角「新建录制企划」开启你的第一盘实体记忆。</div>`;
    }
    const tm = calcSessionTiming(sess);
    const recorders = getInventoryRecorders();
    const chains = (typeof DB !== "undefined" && DB && Array.isArray(DB.audio_chains)) ? DB.audio_chains : [];

    return `
      <div class="rec-studio-layout">
        <!-- LEFT: SESSION LIST -->
        <div class="rec-panel">
          <div class="rec-sec-hd"><span>企划队列 (${list.length})</span><span class="rec-sec-code">QUEUE</span></div>
          <div class="rec-sess-list">
            ${list.map(it => {
              const t = calcSessionTiming(it);
              return `
                <div class="rec-sess-item ${it.id === sess.id ? "active" : ""}" onclick="recSelectSession('${rEsc(it.id)}')">
                  <div class="rec-sess-id"><span>${rEsc(it.id)}</span><span>${rEsc(t.spec.id)}</span></div>
                  <div class="rec-sess-title">${rEsc(it.title)}</div>
                  <div class="rec-sess-meta">${rEsc(it.status)} · ${it.tracks.length}首 · ${fmtDur(t.totalSec)} · 赞${it.likes || 0}</div>
                </div>
              `;
            }).join("")}
          </div>
          <button class="btn btn-sm btn-cyan" onclick="recCreateNewSession()">+ 新建一盘空白企划</button>
        </div>

        <!-- CENTER: MEDIA + METADATA + A/B SIDE SEQUENCER -->
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div class="rec-panel">
            <div class="rec-sec-hd">
              <span>01 // 选择物理音乐媒介与记忆主题</span>
              <span class="rec-sec-code">${rEsc(sess.id)} · ${rEsc(tm.spec.group)}</span>
            </div>

            <div class="rec-field" style="margin-bottom:8px;">
              <label>物理音乐媒介类型 (${REC_MEDIA_SPECS.length} 种)</label>
              <select class="rec-media-select" onchange="recChangeMedia(this.value)" style="width:100%;font-weight:700;color:var(--yellow);border-color:rgba(252,238,10,0.45);">
                ${REC_MEDIA_SPECS.map(m => `
                  <option value="${rEsc(m.id)}" ${sess.media_id === m.id ? "selected" : ""}>${rEsc(m.label)} · ${rEsc(m.group)}</option>
                `).join("")}
              </select>
            </div>

            <div class="rec-form-2">
              <div class="rec-field">
                <label>企划 / 磁带标题</label>
                <input value="${rEsc(sess.title)}" onchange="recUpdateField('title', this.value)">
              </div>
              <div class="rec-field">
                <label>关联动漫 / 电影 / 剧集 OST 或灵感来源</label>
                <input value="${rEsc(sess.ip_source || "")}" placeholder="如：新世纪福音战士 / 花束般的恋爱 / 90s日剧" onchange="recUpdateField('ip_source', this.value)">
              </div>
              <div class="rec-field">
                <label>记忆场景类型</label>
                <select onchange="recUpdateField('memory_type', this.value)">
                  ${REC_MEMORY_TYPES.map(t => `<option value="${rEsc(t)}" ${sess.memory_type === t ? "selected" : ""}>${rEsc(t)}</option>`).join("")}
                </select>
              </div>
              <div class="rec-field">
                <label>核心曲风 (用于实体音乐大数据聚合)</label>
                <select onchange="recUpdateField('genre', this.value)">
                  ${REC_GENRES.map(g => `<option value="${rEsc(g)}" ${sess.genre === g ? "selected" : ""}>${rEsc(g)}</option>`).join("")}
                </select>
              </div>
              <div class="rec-field">
                <label>制作人 / 留名</label>
                <input value="${rEsc(sess.creator || "")}" placeholder="如：NOW 主理人 / 某位来访朋友" onchange="recUpdateField('creator', this.value)">
              </div>
              <div class="rec-field">
                <label>情绪与氛围标签 (逗号分隔)</label>
                <input value="${rEsc(sess.mood_tags || "")}" placeholder="如：深夜独处, 胶片感, 模拟暖声" onchange="recUpdateField('mood_tags', this.value)">
              </div>
            </div>

            <div class="rec-field">
              <label>记忆故事 / 录制寄语（将同步印在 J-Card 封面与记忆音乐书店卡片上）</label>
              <textarea rows="2" placeholder="写下为什么想把这些歌录进实体介质..." onchange="recUpdateField('memory_story', this.value)">${rEsc(sess.memory_story || "")}</textarea>
            </div>
          </div>

          <div class="rec-panel">
            <div class="rec-sec-hd">
              <span>02 // ${tm.spec.sides === 2 ? "A / B 面双轨排曲与磁带时长核算" : "单面连续排轨与容量核算"}</span>
              <span class="rec-sec-code" style="color:${tm.totalOver ? "var(--crimson)" : "var(--green)"};">
                TOTAL ${fmtDur(tm.totalSec)} / ${fmtDur(tm.spec.totalSec)}
              </span>
            </div>

            <div class="rec-sides-grid ${tm.spec.sides === 1 ? "single" : ""}">
              ${renderTrackSideBox(sess, "A", tm.aTracks, tm.aSec, tm.spec.sideSec, tm.spec.sides === 2)}
              ${tm.spec.sides === 2 ? renderTrackSideBox(sess, "B", tm.bTracks, tm.bSec, tm.spec.sideSec, true) : ""}
            </div>

            <div style="border-top:1px dashed var(--border);padding-top:9px;">
              <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--muted);margin-bottom:6px;">ADD_TRACK // 添加想录制的歌曲 / OST 插曲</div>
              <div class="rec-add-track-bar">
                <input id="recNewTrTitle" placeholder="歌曲名 (如：First Love)">
                <input id="recNewTrArtist" placeholder="艺人 (如：宇多田光)">
                <input id="recNewTrWork" placeholder="动漫/电影/剧集 OST">
                <input id="recNewTrDur" placeholder="04:18" value="04:00">
                <div style="display:flex;gap:5px;">
                  ${tm.spec.sides === 2 ? `
                    <select id="recNewTrSide" style="width:62px;padding:6px 4px;">
                      <option value="A">A面</option>
                      <option value="B">B面</option>
                    </select>
                  ` : `<input type="hidden" id="recNewTrSide" value="A">`}
                  <button type="button" class="btn btn-sm btn-primary" onclick="recAddManualTrack()">+ 入轨</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- RIGHT: HARDWARE CHAIN + DUAL-TRACK BACKUP -->
        <div class="rec-panel is-yellow">
          <div class="rec-sec-hd">
            <span style="color:var(--yellow);">03 // 实机链路 & 双轨备份</span>
            <span class="rec-sec-code">SIGNAL_BUS</span>
          </div>

          ${(() => {
            const presets = getAllRecordingPresets();
            return `
              <div class="rec-preset-box">
                <div class="rec-preset-hd">
                  <span>PRESET_RECIPES // 预设配方 (${presets.length})</span>
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="rec-mini-btn" onclick="recOpenPresetManager()" title="新增、编辑、排序、删除或恢复默认配方">管理</button>
                    <button type="button" class="rec-mini-btn" onclick="recSaveCurrentAsPreset()" title="将当前媒介、设备与校准参数存为新配方">+ 存为配方</button>
                  </div>
                </div>
                <select onchange="if(this.value)recApplyPreset(this.value)" style="font-size:11.5px;padding:5px 7px;border-radius:0;">
                  <option value="">-- 下拉一键套用预设录制配方 --</option>
                  ${presets.map(p => `<option value="${rEsc(p.id)}" ${sess.preset_id === p.id ? "selected" : ""}>${rEsc(p.name)} · ${rEsc(p.tag || p.media_id)}</option>`).join("")}
                </select>
                <div class="rec-preset-chips">
                  ${presets.length ? presets.map(p => `
                    <button type="button" class="rec-preset-chip ${sess.preset_id === p.id ? "active" : ""}" onclick="recApplyPreset('${rEsc(p.id)}')" title="${rEsc(p.chain_label || p.name)}">
                      <span class="p-name">${rEsc(p.name)}</span>
                      <span class="p-tag">${rEsc(p.tag || p.media_id)}</span>
                      <span class="p-del" onclick="recDeleteCustomPreset('${rEsc(p.id)}', event)" title="删除此配方">✕</span>
                    </button>
                  `).join("") : `<div style="grid-column:1/-1;font-size:11px;color:var(--muted);padding:6px 2px;">暂无预设配方，点击「管理」新增或恢复默认 10 套配方。</div>`}
                </div>
              </div>
            `;
          })()}

          <div class="rec-field">
            <label>录制状态</label>
            <select onchange="recUpdateField('status', this.value)">
              ${REC_STATUS_OPTS.map(s => `<option value="${rEsc(s)}" ${sess.status === s ? "selected" : ""}>${rEsc(s)}</option>`).join("")}
            </select>
          </div>

          <div class="rec-field">
            <label>媒介子规格 / 磁带配方</label>
            <select onchange="recUpdateField('media_sub', this.value)">
              ${tm.spec.subOpts.map(o => `<option value="${rEsc(o)}" ${sess.media_sub === o ? "selected" : ""}>${rEsc(o)}</option>`).join("")}
            </select>
          </div>

          <div class="rec-field">
            <label>录放模式 / 降噪或数字接口</label>
            <select onchange="recUpdateField('nr_mode', this.value)">
              ${tm.spec.nrOpts.map(o => `<option value="${rEsc(o)}" ${sess.nr_mode === o ? "selected" : ""}>${rEsc(o)}</option>`).join("")}
            </select>
          </div>

          <div class="rec-field">
            <label>绑定主力录音设备 (联动 GEAR VAULT)</label>
            <select onchange="recBindRecorderSku(this.value)">
              <option value="">-- 从库存选择录音机 --</option>
              ${recorders.map(d => `<option value="${rEsc(d.sku)}" ${sess.recorder_sku === d.sku ? "selected" : ""}>[${rEsc(d.sku)}] ${rEsc(d.brand)} ${rEsc(d.model)} (${rEsc(d.cat)})</option>`).join("")}
            </select>
          </div>

          <div class="rec-field">
            <label>绑定音源 / 解码设备 (联动 GEAR VAULT)</label>
            <select onchange="recBindSourceSku(this.value)">
              <option value="">-- 从库存选择音源/DAC --</option>
              ${recorders.map(d => `<option value="${rEsc(d.sku)}" ${sess.source_sku === d.sku ? "selected" : ""}>[${rEsc(d.sku)}] ${rEsc(d.brand)} ${rEsc(d.model)}</option>`).join("")}
            </select>
          </div>

          ${chains.length ? `
            <div class="rec-field">
              <label>一键引用 AV SETUP 音频方案</label>
              <select onchange="recBindAvChain(this.value)">
                <option value="">-- 可选：绑定已有 AV 链路方案 --</option>
                ${chains.map(c => `<option value="${rEsc(c.cid)}" ${sess.chain_id === c.cid ? "selected" : ""}>[${rEsc(c.cid)}] ${rEsc(c.name || c.title || "未命名方案")}</option>`).join("")}
              </select>
            </div>
          ` : ""}

          <div class="rec-field">
            <label>完整信号链路记录</label>
            <input value="${rEsc(sess.chain_label || "")}" placeholder="如：CDP-MS1 -> DA-100 -> AIWA XK-009" onchange="recUpdateField('chain_label', this.value)">
          </div>

          <div class="rec-field">
            <label>空白实体介质型号与录音校准参数</label>
            <input value="${rEsc(sess.blank_media_model || "")}" placeholder="如：TDK MA-XG 60 / Sony Neige 74" onchange="recUpdateField('blank_media_model', this.value)" style="margin-bottom:5px;">
            <input value="${rEsc(sess.rec_level_note || "")}" placeholder="如：Peak +2dB / Bias -1 / 48kHz 24bit" onchange="recUpdateField('rec_level_note', this.value)">
          </div>

          ${(() => {
            const blanks = ensureRecordingBlanks();
            const boundBlank = blanks.find(b => b.id === sess.blank_id) || findMatchingBlankForMedia(sess.media_id);
            const activeBlankId = sess.blank_id || (boundBlank ? boundBlank.id : "");
            const fee = Number(sess.order_fee) || 0;
            const cost = Number(sess.blank_cost_snapshot != null ? sess.blank_cost_snapshot : (boundBlank ? boundBlank.unit_cost : 0));
            const margin = fee > 0 ? fee - cost : null;
            return `
              <div style="border-top:1px dashed var(--border);padding-top:9px;display:flex;flex-direction:column;gap:7px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--yellow);">OFFLINE_ORDER // 门店工单与耗材扣减</span>
                  <button type="button" class="rec-mini-btn" onclick="switchRecSubTab('ops')">耗材库 →</button>
                </div>
                <div class="rec-field">
                  <label>扣减空白介质库存 (联动 OPS-02)</label>
                  <select onchange="recUpdateField('blank_id', this.value)">
                    <option value="">-- 不绑定空白介质库存 --</option>
                    ${blanks.map(b => `<option value="${rEsc(b.id)}" ${activeBlankId === b.id ? "selected" : ""}>[${rEsc(b.id)}] ${rEsc(b.name)} (余 ${b.qty} · ¥${b.unit_cost})</option>`).join("")}
                  </select>
                </div>
                <div class="rec-form-2">
                  <div class="rec-field"><label>客人称呼 / 委托人</label><input value="${rEsc(sess.order_customer || "")}" placeholder="如：小林 / 自录样板" onchange="recUpdateField('order_customer', this.value)"></div>
                  <div class="rec-field"><label>联系方式 / 取件码</label><input value="${rEsc(sess.order_contact || "")}" placeholder="如：微信/手机/取件号" onchange="recUpdateField('order_contact', this.value)"></div>
                  <div class="rec-field"><label>预计取件日期</label><input type="date" value="${rEsc(sess.order_due_date || "")}" onchange="recUpdateField('order_due_date', this.value)"></div>
                  <div class="rec-field"><label>收费 / 定金 (¥)</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;"><input type="number" min="0" value="${sess.order_fee || ""}" placeholder="应收" onchange="recUpdateField('order_fee', Number(this.value)||0)"><input type="number" min="0" value="${sess.order_deposit || ""}" placeholder="定金" onchange="recUpdateField('order_deposit', Number(this.value)||0)"></div></div>
                </div>
                ${sess.blank_deducted ? `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;background:rgba(42,245,152,0.1);border:1px solid rgba(42,245,152,0.4);padding:6px 8px;font-family:var(--font-mono);font-size:10.5px;color:var(--green);">
                    <span>已扣减 1 盘 (成本 ¥${cost}${margin !== null ? ` · 毛利 ¥${margin}` : ""}) · 已计入机时</span>
                    <button type="button" class="rec-mini-btn" onclick="recUndoConsume('${rEsc(sess.id)}')">撤销</button>
                  </div>
                ` : `
                  <button type="button" class="btn btn-sm btn-primary" onclick="recCompleteAndConsume('${rEsc(sess.id)}', '${rEsc(activeBlankId)}')" style="width:100%;">完成实机录制 · 扣减 1 盘耗材 &amp; 计入机时</button>
                `}
              </div>
            `;
          })()}

          <div style="border-top:1px dashed var(--border);padding-top:9px;display:flex;flex-direction:column;gap:7px;">
            <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--cyan);">DUAL_TRACK // 数码双轨备份与书店公开</div>
            <div class="rec-field">
              <label>数码备份档规格 (私密母带 vs 公开配方)</label>
              <select onchange="recUpdateField('digital_fmt', this.value)">
                ${REC_DIGITAL_FMTS.map(f => `<option value="${rEsc(f)}" ${sess.digital_fmt === f ? "selected" : ""}>${rEsc(f)}</option>`).join("")}
              </select>
            </div>
            <div class="rec-field">
              <label>私密母带备份路径 / 云端提取码</label>
              <input value="${rEsc(sess.digital_ref || "")}" placeholder="如：R2://... 或 本地归档路径 / 提取码" onchange="recUpdateField('digital_ref', this.value)">
            </div>
            <label style="display:flex;align-items:center;gap:7px;font-size:12px;color:var(--ink);cursor:pointer;">
              <input type="checkbox" style="width:auto;" ${sess.is_public_recipe ? "checked" : ""} onchange="recUpdateField('is_public_recipe', this.checked)">
              上架至「记忆音乐书店」（公开配方供点赞与复刻）
            </label>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px;">
            <button type="button" class="btn btn-sm btn-cyan" onclick="switchRecSubTab('jcard')">生成 J-Card 封面</button>
            <button type="button" class="btn btn-sm" onclick="recCloneSession('${rEsc(sess.id)}')">复刻此配方</button>
            <button type="button" class="btn btn-sm" onclick="recExportActiveRecipe()">导出配方 JSON</button>
            <button type="button" class="btn btn-sm btn-danger" onclick="recDeleteSession('${rEsc(sess.id)}')">删除企划</button>
          </div>
        </div>
      </div>
    `;
  }

  function mediaBarCls(mediaId) {
    const id = String(mediaId || "");
    if (id.startsWith("CAS") || id.startsWith("MC")) return "m-cas";
    if (id.includes("MD")) return "m-md";
    if (id.startsWith("DAT") || id.startsWith("HI8")) return "m-dat";
    return "m-other";
  }

  function renderBookstoreView(list) {
    const q = (recShopFilters.search || "").trim().toLowerCase();
    let rows = list.filter(it => {
      const spec = getMediaSpec(it.media_id);
      if (recShopFilters.mediaGroup && spec.group !== recShopFilters.mediaGroup) return false;
      if (recShopFilters.memoryType && it.memory_type !== recShopFilters.memoryType) return false;
      if (recShopFilters.genre && it.genre !== recShopFilters.genre) return false;
      if (q) {
        const trackStr = (it.tracks || []).map(t => `${t.title} ${t.artist} ${t.source_work}`).join(" ");
        const hay = `${it.id} ${it.title} ${it.creator} ${it.ip_source} ${it.genre} ${it.mood_tags} ${it.memory_story} ${it.recorder_label} ${trackStr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (recShopFilters.sort === "hot_desc") {
      rows.sort((a, b) => ((b.likes || 0) + (b.clones || 0) * 2) - ((a.likes || 0) + (a.clones || 0) * 2));
    } else if (recShopFilters.sort === "likes_desc") {
      rows.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    } else if (recShopFilters.sort === "clones_desc") {
      rows.sort((a, b) => (b.clones || 0) - (a.clones || 0));
    } else {
      rows.sort((a, b) => (b._updated_at || 0) - (a._updated_at || 0));
    }

    const groups = Array.from(new Set(REC_MEDIA_SPECS.map(m => m.group)));
    return `
      <div class="hud-sticky-toolbar">
        <div class="filters">
          <div class="search-wrap">
            <input type="search" id="recShopSearch" value="${rEsc(recShopFilters.search)}" placeholder="搜索歌名、动漫/电影 OST、记忆故事、设备..." oninput="recOnShopFilter('search', this.value)">
          </div>
          <select onchange="recOnShopFilter('mediaGroup', this.value)">
            <option value="">全部实体媒介</option>
            ${groups.map(g => `<option value="${rEsc(g)}" ${recShopFilters.mediaGroup === g ? "selected" : ""}>${rEsc(g)}</option>`).join("")}
          </select>
          <select onchange="recOnShopFilter('memoryType', this.value)">
            <option value="">全部记忆类型</option>
            ${REC_MEMORY_TYPES.map(t => `<option value="${rEsc(t)}" ${recShopFilters.memoryType === t ? "selected" : ""}>${rEsc(t)}</option>`).join("")}
          </select>
          <select onchange="recOnShopFilter('genre', this.value)">
            <option value="">全部曲风</option>
            ${REC_GENRES.map(g => `<option value="${rEsc(g)}" ${recShopFilters.genre === g ? "selected" : ""}>${rEsc(g)}</option>`).join("")}
          </select>
          <select onchange="recOnShopFilter('sort', this.value)">
            <option value="hot_desc" ${recShopFilters.sort === "hot_desc" ? "selected" : ""}>排序: 综合热度 (赞+复刻)</option>
            <option value="likes_desc" ${recShopFilters.sort === "likes_desc" ? "selected" : ""}>排序: 点赞最多</option>
            <option value="clones_desc" ${recShopFilters.sort === "clones_desc" ? "selected" : ""}>排序: 复刻最多</option>
            <option value="new_desc" ${recShopFilters.sort === "new_desc" ? "selected" : ""}>排序: 最新更新</option>
          </select>
          <button class="btn" onclick="recResetShopFilters()">重置</button>
        </div>
        <div class="result-meta">
          <div>记忆音乐书店馆藏：<b>${rows.length}</b> 份实体记忆配方 · 点击「点赞」与「复刻同款」实时沉淀实体音乐大数据</div>
          <div style="color:var(--cyan);">双轨合规模式：公开共享歌单配方与设备参数 · 私密交付完整数码母带</div>
        </div>
      </div>

      ${rows.length ? `
        <div class="rec-shop-grid">
          ${rows.map(it => {
            const tm = calcSessionTiming(it);
            const previewTracks = (it.tracks || []).slice(0, 4);
            return `
              <div class="rec-mem-card ${mediaBarCls(it.media_id)}">
                <div class="item-head">
                  <div style="min-width:0;flex:1;">
                    <div class="sku-tag">${rEsc(it.id)} · ${rEsc(tm.spec.label)}</div>
                    <div class="item-title" style="cursor:pointer;" onclick="recOpenInStudio('${rEsc(it.id)}')">${rEsc(it.title)}</div>
                    <div class="item-sub">${rEsc(it.creator || "匿名")} · ${rEsc(it.ip_source || it.memory_type)}</div>
                  </div>
                  <span class="badge ${it.status === "已上架书店" ? "b-green" : it.status === "已完成母带" ? "b-cyan" : "b-amber"}">${rEsc(it.status)}</span>
                </div>

                <div class="badges">
                  <span class="badge b-purple">${rEsc(it.genre)}</span>
                  <span class="badge">${rEsc(it.memory_type)}</span>
                  <span class="badge">${(it.tracks || []).length}首 · ${fmtDur(tm.totalSec)}</span>
                  ${it.recorder_label ? `<span class="badge b-cyan">${rEsc(it.recorder_label)}</span>` : ""}
                </div>

                ${it.memory_story ? `<div class="rec-story-quote">${rEsc(it.memory_story)}</div>` : ""}

                <div style="font-family:var(--font-mono);font-size:11px;color:var(--muted);line-height:1.55;">
                  ${previewTracks.map((t, i) => `<div>${tm.spec.sides === 2 ? `[${t.side || "A"}]` : ""} ${String(i + 1).padStart(2, "0")}. <span style="color:var(--ink);">${rEsc(t.title)}</span> - ${rEsc(t.artist || "")} <span style="float:right;">${fmtDur(t.dur_sec)}</span></div>`).join("")}
                  ${(it.tracks || []).length > 4 ? `<div style="color:var(--cyan);">... 其余 ${it.tracks.length - 4} 首曲目</div>` : ""}
                </div>

                <div class="rec-card-foot">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm" onclick="recLikeSession('${rEsc(it.id)}')">${REC_ICO.heart}赞 ${it.likes || 0}</button>
                    <button type="button" class="btn btn-sm btn-cyan" onclick="recCloneSession('${rEsc(it.id)}')">${REC_ICO.copy}复刻同款 (${it.clones || 0})</button>
                  </div>
                  <div style="display:flex;gap:5px;">
                    <button type="button" class="btn btn-sm" onclick="recOpenJCard('${rEsc(it.id)}')">封面</button>
                    <button type="button" class="btn btn-sm" onclick="recOpenInStudio('${rEsc(it.id)}')">进录音室</button>
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : `<div class="st-empty" style="padding:36px;">暂无匹配的记忆配方，尝试调整筛选条件或去录音室新建一份。</div>`}
    `;
  }

  function detectPrintTemplate(mediaId) {
    const id = String(mediaId || "");
    if (id.startsWith("CAS")) return "cassette";
    if (id.includes("MD")) return "md";
    if (id.startsWith("DAT")) return "dat";
    if (id.startsWith("CDR")) return "cdr";
    return "mini";
  }

  function renderJCardView(list) {
    const sess = getActiveSession();
    if (!sess) return `<div class="st-empty">请先创建一个录制企划。</div>`;
    const tm = calcSessionTiming(sess);
    const tpl = sess.print_template || detectPrintTemplate(sess.media_id);
    const theme = sess.print_theme || "cyber";
    const qrPayload = `NOW:MEMORY:${sess.id}|${tm.spec.id}|${sess.title}`;
    const qrSvgSm = typeof window.generateQrSvg === "function" ? window.generateQrSvg(qrPayload, 56) : "";
    const qrSvgMd = typeof window.generateQrSvg === "function" ? window.generateQrSvg(qrPayload, 72) : "";
    const coverHtml = sess.cover_img ? `<img class="rec-p-cover-img" src="${rEsc(sess.cover_img)}" alt="cover">` : "";
    const aListHtml = tm.aTracks.map((t, i) => `<div style="display:flex;justify-content:space-between;gap:4px;"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${String(i + 1).padStart(2, "0")}. ${rEsc(t.title)}</span><span style="flex-shrink:0;">${fmtDur(t.dur_sec)}</span></div>`).join("") || "<div>(空)</div>";
    const bListHtml = tm.bTracks.map((t, i) => `<div style="display:flex;justify-content:space-between;gap:4px;"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${String(i + 1).padStart(2, "0")}. ${rEsc(t.title)}</span><span style="flex-shrink:0;">${fmtDur(t.dur_sec)}</span></div>`).join("") || "<div>(空)</div>";

    let sheetHtml = "";
    if (tpl === "cassette") {
      sheetHtml = `
        <div>
          <div class="rec-p-dim-lbl">1:1 CASSETTE J-CARD // 104mm × 101.6mm（正面 65mm · 书脊 13mm · 折页 26mm · 虚线折痕）</div>
          <div class="rec-p-jcard rec-pt-${theme}">
            <div class="rec-p-jcard-front" style="background:var(--pt-bg);color:var(--pt-ink);">
              <div>
                <div style="font-family:var(--font-mono);font-size:7pt;color:var(--pt-sub);letter-spacing:0.08em;">NOW // MEMORY MUSIC BOOKSTORE</div>
                ${coverHtml}
                <div style="font-size:13pt;font-weight:800;line-height:1.2;color:var(--pt-acc);margin-top:2mm;">${rEsc(sess.title)}</div>
                <div style="font-family:var(--font-mono);font-size:7.5pt;color:var(--pt-muted);margin-top:1.5mm;">${rEsc(sess.ip_source || sess.memory_type)}</div>
              </div>
              <div style="font-size:7.5pt;line-height:1.45;border-left:1.5px solid var(--pt-acc);padding-left:2mm;margin:2mm 0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;">${rEsc(sess.memory_story || "实体记忆留存 · 模拟与数字双轨归档")}</div>
              <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:2mm;">
                <div style="font-family:var(--font-mono);font-size:6.5pt;color:var(--pt-muted);line-height:1.4;">
                  <div>${rEsc(sess.id)} · ${rEsc(tm.spec.id)}</div>
                  <div>${rEsc(sess.recorder_label || "NOW Studio")}</div>
                  <div>${rEsc(sess.creator || "NOW")} · ${rEsc(sess.created_at || "")}</div>
                </div>
                <div style="background:#FFF;padding:1.5px;line-height:0;">${qrSvgSm}</div>
              </div>
            </div>
            <div class="rec-p-jcard-spine" style="background:var(--pt-spine-bg);color:var(--pt-spine-ink);">
              <div style="font-size:6.5pt;">${rEsc(sess.id)}</div>
              <div class="rec-jcard-spine-txt" style="font-size:8.5pt;">${rEsc(sess.title)}</div>
              <div style="font-size:6.5pt;">${rEsc(tm.spec.id)}</div>
            </div>
            <div class="rec-p-jcard-back" style="background:var(--pt-back-bg);color:var(--pt-back-ink);">
              <div style="font-size:7pt;font-weight:800;border-bottom:1px solid currentColor;padding-bottom:1mm;">TRACKLIST · ${fmtDur(tm.totalSec)}</div>
              <div style="font-family:var(--font-mono);font-size:6pt;line-height:1.45;">
                <div style="font-weight:700;">SIDE A (${fmtDur(tm.aSec)})</div>
                ${aListHtml}
                <div style="font-weight:700;margin-top:2mm;border-top:0.3mm dashed #999;padding-top:1mm;">SIDE B (${fmtDur(tm.bSec)})</div>
                ${bListHtml}
              </div>
              <div style="margin-top:auto;font-family:var(--font-mono);font-size:5.5pt;opacity:0.75;border-top:0.3mm solid #999;padding-top:1mm;">
                <div>${rEsc(sess.media_sub || "")} · ${rEsc(sess.nr_mode || "")}</div>
                <div>${rEsc(sess.rec_level_note || "")}</div>
              </div>
            </div>
          </div>
        </div>
        <div>
          <div class="rec-p-dim-lbl">1:1 CASSETTE SHELL LABELS // 88mm × 42mm（A面 / B面 磁带壳体贴纸）</div>
          <div class="rec-p-shells rec-pt-${theme}">
            ${["A", "B"].map(sd => {
              const sideTracks = sd === "A" ? tm.aTracks : tm.bTracks;
              const sideSec = sd === "A" ? tm.aSec : tm.bSec;
              return `
                <div class="rec-p-cas-shell" style="background:var(--pt-bg);color:var(--pt-ink);">
                  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:0.4mm solid var(--pt-acc);padding-bottom:1mm;">
                    <span style="font-size:9pt;font-weight:800;color:var(--pt-acc);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:62mm;">${rEsc(sess.title)}</span>
                    <span style="font-family:var(--font-mono);font-size:8pt;font-weight:800;background:var(--pt-spine-bg);color:var(--pt-spine-ink);padding:0 2mm;">SIDE ${sd}</span>
                  </div>
                  <div class="rec-p-cas-window">REEL WINDOW CUTOUT</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;font-family:var(--font-mono);font-size:6.5pt;color:var(--pt-muted);">
                    <span>${rEsc(sess.id)} · ${rEsc(tm.spec.id)} · ${sideTracks.length} TRACKS (${fmtDur(sideSec)})</span>
                    <span>${rEsc(sess.media_sub || "")}</span>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    } else if (tpl === "md") {
      sheetHtml = `
        <div>
          <div class="rec-p-dim-lbl">1:1 MD / Hi-MD 套装 // 盒面 68×68mm · 碟面贴纸 38×53mm · 盒脊贴纸 58×5.5mm</div>
          <div class="rec-p-md-wrap rec-pt-${theme}">
            <div class="rec-p-md-insert" style="background:var(--pt-bg);color:var(--pt-ink);">
              <div>
                <div style="font-family:var(--font-mono);font-size:6.5pt;color:var(--pt-sub);">NOW // MINI DISC ARCHIVE</div>
                ${sess.cover_img ? `<img style="width:100%;height:26mm;object-fit:cover;display:block;margin:1.5mm 0;" src="${rEsc(sess.cover_img)}" alt="cover">` : ""}
                <div style="font-size:11.5pt;font-weight:800;color:var(--pt-acc);line-height:1.2;">${rEsc(sess.title)}</div>
                <div style="font-family:var(--font-mono);font-size:6.5pt;color:var(--pt-muted);margin-top:1mm;">${rEsc(sess.ip_source || sess.memory_type)}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:2mm;">
                <div style="font-family:var(--font-mono);font-size:6pt;color:var(--pt-muted);">
                  <div>${rEsc(sess.id)} · ${rEsc(tm.spec.id)}</div>
                  <div>${rEsc(sess.recorder_label || "NOW Studio")}</div>
                  <div>TOTAL ${fmtDur(tm.totalSec)} · ${tm.aTracks.length}首</div>
                </div>
                <div style="background:#FFF;padding:1.5px;line-height:0;">${qrSvgSm}</div>
              </div>
            </div>
            <div class="rec-p-md-face" style="background:var(--pt-back-bg);color:var(--pt-back-ink);">
              <div style="border-bottom:0.5mm solid var(--pt-acc);padding-bottom:1mm;">
                <div style="font-size:8pt;font-weight:800;line-height:1.2;">${rEsc(sess.title)}</div>
                <div style="font-family:var(--font-mono);font-size:6pt;opacity:0.7;">${rEsc(tm.spec.id)} · ${rEsc(sess.media_sub || "")}</div>
              </div>
              <div style="font-family:var(--font-mono);font-size:5.8pt;line-height:1.4;overflow:hidden;">${aListHtml}</div>
              <div style="font-family:var(--font-mono);font-size:5.5pt;opacity:0.7;display:flex;justify-content:space-between;">
                <span>${rEsc(sess.id)}</span><span>${fmtDur(tm.totalSec)}</span>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:3mm;">
              <div class="rec-p-md-spine" style="background:var(--pt-spine-bg);color:var(--pt-spine-ink);"><span>${rEsc(sess.id)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:34mm;">${rEsc(sess.title)}</span><span>${rEsc(tm.spec.id)}</span></div>
              <div class="rec-p-md-spine" style="background:var(--pt-bg);color:var(--pt-acc);"><span>NOW</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:34mm;">${rEsc(sess.title)}</span><span>${fmtDur(tm.totalSec)}</span></div>
            </div>
          </div>
        </div>
      `;
    } else if (tpl === "dat") {
      sheetHtml = `
        <div>
          <div class="rec-p-dim-lbl">1:1 DAT 盒面 J-Card (74+10.5+54mm × 54mm) &amp; 壳体顶标 (50×34mm)</div>
          <div class="rec-p-dat-insert rec-pt-${theme}">
            <div style="padding:3mm;background:var(--pt-bg);color:var(--pt-ink);display:flex;flex-direction:column;justify-content:space-between;border-right:0.35mm dashed #666;">
              <div>
                <div style="font-family:var(--font-mono);font-size:6.5pt;color:var(--pt-sub);">NOW // DIGITAL AUDIO TAPE</div>
                <div style="font-size:11pt;font-weight:800;color:var(--pt-acc);margin-top:1.5mm;line-height:1.2;">${rEsc(sess.title)}</div>
                <div style="font-family:var(--font-mono);font-size:6.5pt;color:var(--pt-muted);margin-top:1mm;">${rEsc(sess.media_sub || "")} · ${rEsc(sess.nr_mode || "")}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:flex-end;">
                <div style="font-family:var(--font-mono);font-size:6pt;color:var(--pt-muted);"><div>${rEsc(sess.recorder_label || "DAT Master")}</div><div>${rEsc(sess.rec_level_note || "")}</div></div>
                <div style="background:#FFF;padding:1px;line-height:0;">${qrSvgSm}</div>
              </div>
            </div>
            <div style="background:var(--pt-spine-bg);color:var(--pt-spine-ink);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:2mm 1mm;border-right:0.35mm dashed #666;font-family:var(--font-mono);font-weight:700;">
              <span style="font-size:6pt;">DAT</span>
              <span class="rec-jcard-spine-txt" style="font-size:7pt;">${rEsc(sess.title)}</span>
              <span style="font-size:5.5pt;">${rEsc(sess.id)}</span>
            </div>
            <div style="padding:2.5mm;background:var(--pt-back-bg);color:var(--pt-back-ink);font-family:var(--font-mono);font-size:6pt;display:flex;flex-direction:column;">
              <div style="font-weight:800;border-bottom:0.4mm solid currentColor;margin-bottom:1.5mm;">PROGRAM (${fmtDur(tm.totalSec)})</div>
              ${aListHtml}
            </div>
          </div>
        </div>
        <div class="rec-pt-${theme}">
          <div class="rec-p-dat-face" style="background:var(--pt-bg);color:var(--pt-ink);">
            <div style="font-size:8pt;font-weight:800;color:var(--pt-acc);">${rEsc(sess.title)}</div>
            <div style="font-family:var(--font-mono);font-size:6pt;color:var(--pt-muted);">${rEsc(sess.id)} · ${rEsc(tm.spec.id)} · ${rEsc(sess.media_sub || "")}</div>
            <div style="font-family:var(--font-mono);font-size:6pt;color:var(--pt-sub);">${rEsc(sess.recorder_label || "NOW Studio")} · ${fmtDur(tm.totalSec)}</div>
          </div>
        </div>
      `;
    } else if (tpl === "cdr") {
      sheetHtml = `
        <div>
          <div class="rec-p-dim-lbl">1:1 AUDIO CD-R 方形封套 // 正面 120×120mm + 背面排轨 120×120mm</div>
          <div class="rec-p-cdr-sheet rec-pt-${theme}">
            <div class="rec-p-cdr-panel" style="background:var(--pt-bg);color:var(--pt-ink);border-right:0.35mm dashed #666;">
              <div>
                <div style="font-family:var(--font-mono);font-size:8pt;color:var(--pt-sub);">NOW // AUDIO CD-R EDITION</div>
                ${sess.cover_img ? `<img style="width:100%;height:56mm;object-fit:cover;display:block;margin:3mm 0;" src="${rEsc(sess.cover_img)}" alt="cover">` : ""}
                <div style="font-size:16pt;font-weight:800;color:var(--pt-acc);margin-top:3mm;line-height:1.25;">${rEsc(sess.title)}</div>
                <div style="font-family:var(--font-mono);font-size:8.5pt;color:var(--pt-muted);margin-top:2mm;">${rEsc(sess.ip_source || sess.memory_type)}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:flex-end;">
                <div style="font-family:var(--font-mono);font-size:7.5pt;color:var(--pt-muted);">${rEsc(sess.id)} · ${rEsc(sess.creator || "NOW")} · ${rEsc(sess.created_at || "")}</div>
                <div style="background:#FFF;padding:2px;line-height:0;">${qrSvgMd}</div>
              </div>
            </div>
            <div class="rec-p-cdr-panel" style="background:var(--pt-back-bg);color:var(--pt-back-ink);">
              <div>
                <div style="font-weight:800;font-size:10pt;border-bottom:1px solid currentColor;padding-bottom:2mm;margin-bottom:3mm;">TRACKLIST // TOTAL ${fmtDur(tm.totalSec)}</div>
                <div style="font-family:var(--font-mono);font-size:8pt;line-height:1.65;">${aListHtml}</div>
              </div>
              <div style="font-family:var(--font-mono);font-size:7pt;opacity:0.75;border-top:0.3mm solid #999;padding-top:2mm;">
                <div>${rEsc(sess.memory_story || "")}</div>
                <div style="margin-top:1.5mm;">CHAIN: ${rEsc(sess.chain_label || sess.recorder_label || "-")}</div>
              </div>
            </div>
          </div>
        </div>
      `;
    } else {
      sheetHtml = `
        <div>
          <div class="rec-p-dim-lbl">1:1 特种介质标签 (${rEsc(tm.spec.label)}) // 盒卡 62×44mm + 壳体标贴</div>
          <div class="rec-p-md-wrap rec-pt-${theme}">
            <div class="rec-p-mini-card" style="background:var(--pt-bg);color:var(--pt-ink);">
              <div>
                <div style="font-family:var(--font-mono);font-size:6.5pt;color:var(--pt-sub);">NOW // ${rEsc(tm.spec.id)}</div>
                <div style="font-size:10.5pt;font-weight:800;color:var(--pt-acc);margin-top:1.5mm;">${rEsc(sess.title)}</div>
                <div style="font-family:var(--font-mono);font-size:6.5pt;color:var(--pt-muted);margin-top:1mm;">${rEsc(sess.media_sub || "")} · ${rEsc(sess.nr_mode || "")}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:2mm;">
                <div style="font-family:var(--font-mono);font-size:6pt;color:var(--pt-muted);"><div>${rEsc(sess.recorder_label || "NOW Studio")}</div><div>${rEsc(sess.id)} · ${fmtDur(tm.totalSec)}</div></div>
                <div style="background:#FFF;padding:1.5px;line-height:0;">${qrSvgSm}</div>
              </div>
            </div>
            <div class="rec-p-mini-card" style="background:var(--pt-back-bg);color:var(--pt-back-ink);">
              <div style="font-family:var(--font-mono);font-size:6.5pt;font-weight:800;border-bottom:0.4mm solid currentColor;padding-bottom:1mm;">TRACKLIST</div>
              <div style="font-family:var(--font-mono);font-size:6pt;line-height:1.45;margin-top:1.5mm;">${aListHtml}${tm.spec.sides === 2 ? `<div style="font-weight:700;margin-top:1.5mm;">SIDE B</div>${bListHtml}` : ""}</div>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="rec-panel" style="margin-bottom:14px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);">企划：</span>
            <select style="width:auto;min-width:220px;" onchange="recSelectSession(this.value)">
              ${list.map(x => `<option value="${rEsc(x.id)}" ${x.id === sess.id ? "selected" : ""}>${rEsc(x.id)} · ${rEsc(x.title)} (${rEsc(x.media_id)})</option>`).join("")}
            </select>
            <select style="width:auto;" onchange="recUpdateField('print_template', this.value)" title="切换 1:1 物理尺寸印刷模板">
              <option value="cassette" ${tpl === "cassette" ? "selected" : ""}>模板: 磁带 J-Card + A/B壳标 (1:1mm)</option>
              <option value="md" ${tpl === "md" ? "selected" : ""}>模板: MD / Hi-MD 盒面+碟面+盒脊</option>
              <option value="dat" ${tpl === "dat" ? "selected" : ""}>模板: DAT 盒卡 + 壳体顶标</option>
              <option value="cdr" ${tpl === "cdr" ? "selected" : ""}>模板: CD-R 120mm 方形双面封套</option>
              <option value="mini" ${tpl === "mini" ? "selected" : ""}>模板: NT / 迷你磁带 / Hi-8 特种标</option>
            </select>
            <select style="width:auto;" onchange="recUpdateField('print_theme', this.value)" title="切换印刷视觉风格">
              <option value="cyber" ${theme === "cyber" ? "selected" : ""}>风格: 赛博 HUD 黑黄</option>
              <option value="film" ${theme === "film" ? "selected" : ""}>风格: 日系胶片象牙白</option>
              <option value="kraft" ${theme === "kraft" ? "selected" : ""}>风格: 牛皮纸书店复古</option>
            </select>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <label class="btn btn-sm" style="cursor:pointer;">+ 上传封面图<input type="file" accept="image/*" style="display:none;" onchange="recUploadCoverImage(event)"></label>
            ${sess.cover_img ? `<button type="button" class="btn btn-sm btn-danger" onclick="recUpdateField('cover_img', '')">清除封面</button>` : ""}
            <button type="button" class="btn btn-sm btn-primary" onclick="recPrintJCard()">1:1 打印 / 存为 PDF</button>
          </div>
        </div>
      </div>

      <div class="rec-print-stage">
        <div id="recJCardPrintRoot" class="rec-print-canvas">${sheetHtml}</div>
      </div>
    `;
  }

  function renderAnalyticsView(list) {
    const mediaMap = new Map();
    const genreMap = new Map();
    const deckMap = new Map();

    list.forEach(it => {
      const spec = getMediaSpec(it.media_id);
      const hot = (Number(it.likes) || 0) + (Number(it.clones) || 0) * 2 + (Number(it.backups) || 0);
      const mCur = mediaMap.get(spec.group) || { label: spec.group, cnt: 0, hot: 0 };
      mCur.cnt += 1; mCur.hot += hot;
      mediaMap.set(spec.group, mCur);

      const gKey = it.genre || "未分类";
      const gCur = genreMap.get(gKey) || { label: gKey, cnt: 0, hot: 0 };
      gCur.cnt += 1; gCur.hot += hot;
      genreMap.set(gKey, gCur);

      const dKey = it.recorder_label || "未绑定设备";
      const dCur = deckMap.get(dKey) || { label: dKey, cnt: 0 };
      dCur.cnt += 1;
      deckMap.set(dKey, dCur);
    });

    const mediaStats = Array.from(mediaMap.values()).sort((a, b) => b.cnt - a.cnt || b.hot - a.hot);
    const maxMedia = Math.max(1, ...mediaStats.map(x => x.cnt));
    const genreStats = Array.from(genreMap.values()).sort((a, b) => b.hot - a.hot || b.cnt - a.cnt);
    const maxGenre = Math.max(1, ...genreStats.map(x => x.hot || x.cnt));
    const topSessions = [...list].sort((a, b) => ((b.likes || 0) + (b.clones || 0) * 2) - ((a.likes || 0) + (a.clones || 0) * 2)).slice(0, 6);
    const maxTopHot = Math.max(1, ...topSessions.map(x => (x.likes || 0) + (x.clones || 0) * 2));
    const deckStats = Array.from(deckMap.values()).sort((a, b) => b.cnt - a.cnt).slice(0, 5);

    return `
      <div class="ml-analytics-grid">
        <div class="panel p-yellow">
          <div>
            <div class="panel-head">
              <h3 class="panel-title"><i></i><span>SEC.01 // 实体音乐媒介热度</span></h3>
              <span class="panel-tag">${list.length} RELEASES</span>
            </div>
            ${mediaStats.map((s, i) => `
              <div class="bar-row" onclick="recJumpShopFilter('mediaGroup', '${rEsc(s.label)}')">
                <div class="bar-meta">
                  <span class="bar-name"><span class="bar-idx">0${i + 1}</span>${rEsc(s.label)}</span>
                  <span class="bar-num">${s.cnt} 盘 · 热度 ${s.hot}</span>
                </div>
                <div class="bar-track"><div class="bar-fill ${i === 0 ? "c-yellow" : i === 1 ? "" : "c-green"}" style="width:${Math.max(8, Math.round((s.cnt / maxMedia) * 100))}%"></div></div>
              </div>
            `).join("")}
          </div>
          <div class="panel-foot"><span>MEDIA DEMAND</span><span style="color:var(--yellow);">反哺空白带采购</span></div>
        </div>

        <div class="panel p-cyan">
          <div>
            <div class="panel-head">
              <h3 class="panel-title"><i></i><span>SEC.02 // 曲风与 OST 需求分布</span></h3>
              <span class="panel-tag">BIG DATA</span>
            </div>
            ${genreStats.map((s, i) => `
              <div class="bar-row" onclick="recJumpShopFilter('genre', '${rEsc(s.label)}')">
                <div class="bar-meta">
                  <span class="bar-name"><span class="bar-idx">0${i + 1}</span>${rEsc(s.label)}</span>
                  <span class="bar-num">${s.cnt} 份 · 热度 ${s.hot}</span>
                </div>
                <div class="bar-track"><div class="bar-fill ${i === 0 ? "" : i === 1 ? "c-yellow" : "c-green"}" style="width:${Math.max(8, Math.round(((s.hot || s.cnt) / maxGenre) * 100))}%"></div></div>
              </div>
            `).join("")}
          </div>
          <div class="panel-foot"><span>GENRE / OST HEAT</span><span style="color:var(--cyan);">书店主题选品参考</span></div>
        </div>

        <div class="panel p-crimson">
          <div>
            <div class="panel-head">
              <h3 class="panel-title"><i></i><span>SEC.03 // 热门记忆 TOP & 实机出场率</span></h3>
              <span class="panel-tag">TOP RANK</span>
            </div>
            ${topSessions.map((s, i) => {
              const score = (s.likes || 0) + (s.clones || 0) * 2;
              return `
                <div class="bar-row" onclick="recOpenInStudio('${rEsc(s.id)}')">
                  <div class="bar-meta">
                    <span class="bar-name"><span class="bar-idx">0${i + 1}</span>${rEsc(s.title)}</span>
                    <span class="bar-num">赞${s.likes || 0} · 复刻${s.clones || 0}</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill ${i < 2 ? "c-crimson" : "c-yellow"}" style="width:${Math.max(8, Math.round((score / maxTopHot) * 100))}%"></div></div>
                </div>
              `;
            }).join("")}
            <div style="margin-top:12px;padding-top:9px;border-top:1px dashed var(--border);font-family:var(--font-mono);font-size:11px;color:var(--muted);">
              <div style="color:var(--cyan);margin-bottom:5px;">TOP RECORDING DECKS // 实机出场率</div>
              ${deckStats.map(d => `<div style="display:flex;justify-content:space-between;margin-bottom:3px;"><span>${rEsc(d.label)}</span><span style="color:var(--ink);">${d.cnt} 盘</span></div>`).join("")}
            </div>
          </div>
          <div class="panel-foot"><span>POPULAR MEMORIES</span><span style="color:var(--crimson);">CLICK TO EDIT</span></div>
        </div>
      </div>
    `;
  }

  /* ==================== STAGE 2: OPS VIEW (ORDERS + BLANKS + DECK MAINT) ==================== */

  function renderOpsView(list) {
    const blanks = ensureRecordingBlanks();
    const decks = getDeckUsageList();
    const groups = Array.from(new Set(REC_MEDIA_SPECS.map(m => m.group)));

    const filteredOrders = list.filter(s => !recOpsFilter.orderStatus || s.status === recOpsFilter.orderStatus);
    const filteredBlanks = blanks.filter(b => {
      const spec = getMediaSpec(b.media_id);
      if (recOpsFilter.blankGroup && spec.group !== recOpsFilter.blankGroup) return false;
      if (recOpsFilter.onlyLow && (Number(b.qty) || 0) > (Number(b.min_qty) || 0)) return false;
      return true;
    });

    const totalBlankVal = blanks.reduce((acc, b) => acc + (Number(b.qty) || 0) * (Number(b.unit_cost) || 0), 0);
    const totalOrderFee = list.reduce((acc, s) => acc + (Number(s.order_fee) || 0), 0);
    const totalOrderCost = list.reduce((acc, s) => acc + (s.blank_deducted ? (Number(s.blank_cost_snapshot) || 0) : 0), 0);

    return `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <!-- SEC 01: OFFLINE RECORDING ORDERS -->
        <div class="rec-panel is-yellow">
          <div class="rec-sec-hd">
            <span style="color:var(--yellow);">01 // 门店录制工单与交付流 (${filteredOrders.length}/${list.length})</span>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="rec-sec-code">应收 ¥${totalOrderFee} · 已耗材成本 ¥${totalOrderCost}</span>
              <select style="width:auto;font-size:11px;padding:3px 7px;border-radius:0;" onchange="recSetOpsFilter('orderStatus', this.value)">
                <option value="">全部工单状态</option>
                ${REC_STATUS_OPTS.map(st => `<option value="${rEsc(st)}" ${recOpsFilter.orderStatus === st ? "selected" : ""}>${rEsc(st)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table mobile-card-table">
              <thead>
                <tr>
                  <th>工单 / 企划</th>
                  <th>客人 / 取件码</th>
                  <th>媒介 &amp; 录制设备</th>
                  <th>预计取件</th>
                  <th>收费 / 耗材</th>
                  <th>当前状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${filteredOrders.length ? filteredOrders.map(s => {
                  const tm = calcSessionTiming(s);
                  const badgeCls = (s.status === "已交付" || s.status === "已上架书店") ? "b-green" : (s.status === "待取件" || s.status === "已完成母带") ? "b-cyan" : s.status === "实机转录中" ? "b-purple" : "b-amber";
                  return `
                    <tr onclick="recOpenInStudio('${rEsc(s.id)}')">
                      <td class="col-model mct-full" data-label="工单 / 企划">
                        <span class="t-sku">${rEsc(s.id)}</span>
                        <div class="t-model-main">${rEsc(s.title)}</div>
                        <div class="t-model-sub">${(s.tracks || []).length}首 · ${fmtDur(tm.totalSec)}</div>
                      </td>
                      <td data-label="客人 / 取件码">
                        <div class="t-model-main">${rEsc(s.order_customer || s.creator || "自录/店用")}</div>
                        <div class="t-model-sub">${rEsc(s.order_contact || "-")}</div>
                      </td>
                      <td data-label="媒介 & 录制设备">
                        <div class="t-model-main">${rEsc(tm.spec.id)} · ${rEsc(s.media_sub || "")}</div>
                        <div class="t-model-sub">${rEsc(s.recorder_label || "未绑定录音机")}</div>
                      </td>
                      <td data-label="预计取件" style="font-family:var(--font-mono);font-size:11.5px;">${rEsc(s.order_due_date || "-")}</td>
                      <td data-label="收费 / 耗材" style="font-family:var(--font-mono);font-size:11.5px;">
                        <div>${s.order_fee ? `¥${s.order_fee}` : "-"}${s.order_deposit ? ` <span style="color:var(--muted);">(定¥${s.order_deposit})</span>` : ""}</div>
                        <div style="font-size:10.5px;color:${s.blank_deducted ? "var(--green)" : "var(--muted)"};">${s.blank_deducted ? `已扣1盘 · ¥${s.blank_cost_snapshot || 0}` : "未扣耗材"}</div>
                      </td>
                      <td data-label="当前状态"><span class="badge ${badgeCls}">${rEsc(s.status)}</span></td>
                      <td class="mct-actions" onclick="event.stopPropagation()">
                        <div style="display:flex;gap:4px;">
                          <button type="button" class="btn btn-sm btn-cyan" onclick="recAdvanceOrderStatus('${rEsc(s.id)}')" title="推进到下一个交付状态">推进 →</button>
                          <button type="button" class="btn btn-sm" onclick="recOpenJCard('${rEsc(s.id)}')">封面</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("") : `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px;">当前筛选下暂无录制工单</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <!-- SEC 02 & 03: BLANK MEDIA VAULT + DECK MAINTENANCE -->
        <div style="display:grid;grid-template-columns:minmax(0, 1.45fr) minmax(320px, 1fr);gap:14px;align-items:start;">
          <!-- BLANK MEDIA VAULT -->
          <div class="rec-panel">
            <div class="rec-sec-hd">
              <span>02 // 空白实体介质库存池 (${filteredBlanks.length} 种 · 货值 ¥${totalBlankVal})</span>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <select style="width:auto;font-size:11px;padding:3px 6px;border-radius:0;" onchange="recSetOpsFilter('blankGroup', this.value)">
                  <option value="">全部媒介</option>
                  ${groups.map(g => `<option value="${rEsc(g)}" ${recOpsFilter.blankGroup === g ? "selected" : ""}>${rEsc(g)}</option>`).join("")}
                </select>
                <button type="button" class="rec-mini-btn ${recOpsFilter.onlyLow ? "del" : ""}" style="${recOpsFilter.onlyLow ? "border-color:var(--crimson);color:var(--crimson);" : ""}" onclick="recSetOpsFilter('onlyLow', ${!recOpsFilter.onlyLow})">仅看预警</button>
                <button type="button" class="btn btn-sm btn-cyan" onclick="recOpenBlankModal('')">+ 新增耗材</button>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${filteredBlanks.length ? filteredBlanks.map(b => {
                const qty = Number(b.qty) || 0;
                const minQty = Number(b.min_qty) || 0;
                const isOut = qty <= 0;
                const isLow = qty <= minQty;
                return `
                  <div class="rec-track-row" style="border-left-color:${isOut ? "var(--crimson)" : isLow ? "var(--amber)" : "var(--cyan)"};">
                    <div style="width:62px;flex-shrink:0;">
                      <div class="t-sku">${rEsc(b.id)}</div>
                      <div style="font-family:var(--font-mono);font-size:9.5px;color:var(--muted);">${rEsc(b.media_id)}</div>
                    </div>
                    <div class="rec-track-main">
                      <div class="rec-track-title">${rEsc(b.name)} ${isOut ? `<span class="badge b-magenta">缺货</span>` : isLow ? `<span class="badge b-amber">低库存</span>` : ""}</div>
                      <div class="rec-track-sub">${rEsc(b.media_sub || "")} · 成本 ¥${b.unit_cost || 0} / 建议价 ¥${b.unit_price || 0} · ${rEsc(b.location || "未定位")}</div>
                    </div>
                    <div style="font-family:var(--font-hud);font-size:20px;font-weight:700;min-width:44px;text-align:right;color:${isOut ? "var(--crimson)" : isLow ? "var(--amber)" : "var(--green)"};">${qty}<span style="font-family:var(--font-mono);font-size:9.5px;color:var(--muted);margin-left:2px;">/${minQty}</span></div>
                    <div class="rec-track-acts">
                      <button type="button" class="rec-mini-btn" onclick="recAdjustBlankQty('${rEsc(b.id)}', -1)" title="消耗 1 盘">-1</button>
                      <button type="button" class="rec-mini-btn" onclick="recAdjustBlankQty('${rEsc(b.id)}', 1)" title="入库 1 盘">+1</button>
                      <button type="button" class="rec-mini-btn" onclick="recRestockBlank('${rEsc(b.id)}')" title="批量补货入库">补货</button>
                      <button type="button" class="rec-mini-btn" onclick="recOpenBlankModal('${rEsc(b.id)}')" title="编辑">改</button>
                      <button type="button" class="rec-mini-btn del" onclick="recDeleteBlank('${rEsc(b.id)}')" title="删除">✕</button>
                    </div>
                  </div>
                `;
              }).join("") : `<div class="st-empty" style="padding:20px;">暂无匹配的空白介质库存</div>`}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-family:var(--font-mono);font-size:10.5px;color:var(--muted);padding-top:4px;border-top:1px solid var(--border-soft);">
              <span>完成实机录制时将自动扣减对应耗材</span>
              <button type="button" class="rec-mini-btn" onclick="recRestoreDefaultBlanks()">补回默认 10 种耗材</button>
            </div>
          </div>

          <!-- DECK USAGE & HEAD MAINTENANCE -->
          <div class="rec-panel is-crimson">
            <div class="rec-sec-hd">
              <span>03 // 录音机工时与磁头保养监控</span>
              <span class="rec-sec-code">HEAD_LIFE</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;max-height:540px;overflow-y:auto;">
              ${decks.map(d => {
                const cur = Number(d.minutes_since_clean) || 0;
                const lim = Math.max(60, Number(d.threshold_min) || 600);
                const pct = Math.min(100, Math.round((cur / lim) * 100));
                const due = cur >= lim;
                const warn = !due && pct >= 75;
                return `
                  <div style="background:rgba(11,10,16,0.75);border:1px solid ${due ? "var(--crimson)" : "var(--border)"};padding:9px 10px;display:flex;flex-direction:column;gap:6px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <div style="min-width:0;">
                        <div style="font-size:12.5px;font-weight:700;color:var(--ink);">${rEsc(d.label)}</div>
                        <div style="font-family:var(--font-mono);font-size:10px;color:var(--muted);">${d.sku ? `[${rEsc(d.sku)}] · ` : ""}累计 ${d.total_sessions || 0} 盘 / ${d.total_minutes || 0}m · 上次保养: ${rEsc(d.last_cleaned_at || "未记录")}</div>
                      </div>
                      <span class="badge ${due ? "b-magenta" : warn ? "b-amber" : "b-green"}">${due ? "建议清洁消磁" : warn ? "临近保养" : "状态良好"}</span>
                    </div>
                    <div class="rec-meter-track"><div class="rec-meter-fill ${due ? "over" : warn ? "warn" : ""}" style="width:${pct}%"></div></div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-family:var(--font-mono);font-size:10.5px;">
                      <span style="color:${due ? "var(--crimson)" : "var(--muted)"};">距上次保养 ${cur} / ${lim} min (${pct}%)</span>
                      <div style="display:flex;gap:4px;">
                        <button type="button" class="rec-mini-btn" onclick="recEditDeckThreshold('${rEsc(d.key)}')" title="设置保养工时阈值">阈值</button>
                        <button type="button" class="rec-mini-btn" onclick="recMarkDeckCleaned('${rEsc(d.key)}')" title="完成磁头清洁/消磁并归零计数">已清洁归零</button>
                        <button type="button" class="rec-mini-btn del" onclick="recDispatchMaintTicket('${rEsc(d.key)}')" title="派发保养工单至维修工作台">派工单</button>
                      </div>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function ensureBlankModal() {
    if (document.getElementById("recBlankModal")) return;
    const el = document.createElement("div");
    el.id = "recBlankModal";
    el.className = "modal-backdrop";
    el.onclick = e => { if (e.target === el) closeRecBlankModal(); };
    el.innerHTML = `
      <div class="modal" style="max-width:560px;width:95%;">
        <div class="modal-header">
          <h2 id="recBlankModalTitle">新增 / 编辑空白实体介质</h2>
          <button class="btn btn-sm" onclick="closeRecBlankModal()">✕</button>
        </div>
        <div class="rec-form-2">
          <div class="rec-field" style="grid-column:1/-1;"><label>空白介质品牌与型号 *</label><input id="blkName" placeholder="如：TDK SA-60 / Sony PDP-90C"></div>
          <div class="rec-field">
            <label>对应物理媒介规格</label>
            <select id="blkMediaId">${REC_MEDIA_SPECS.map(m => `<option value="${rEsc(m.id)}">${rEsc(m.label)}</option>`).join("")}</select>
          </div>
          <div class="rec-field"><label>子规格 / 配方说明</label><input id="blkSub" placeholder="如：Type II 铬带 / 24-bit HR"></div>
          <div class="rec-field"><label>当前库存数量 (盘/张)</label><input type="number" min="0" id="blkQty" value="5"></div>
          <div class="rec-field"><label>低库存预警阈值</label><input type="number" min="0" id="blkMinQty" value="3"></div>
          <div class="rec-field"><label>采购单盘成本 (¥)</label><input type="number" min="0" id="blkCost" value="35"></div>
          <div class="rec-field"><label>门店建议录制收费 (¥)</label><input type="number" min="0" id="blkPrice" value="98"></div>
          <div class="rec-field" style="grid-column:1/-1;"><label>存放库位 / 抽屉编号</label><input id="blkLoc" placeholder="如：耗材抽屉 A1 / 防潮箱 B2"></div>
          <div class="rec-field" style="grid-column:1/-1;"><label>备注</label><input id="blkNotes" placeholder="如：适合日摇/动漫OST模拟直录"></div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" onclick="closeRecBlankModal()">取消</button>
          <button type="button" class="btn btn-primary" onclick="recSaveBlankModal()">保存耗材</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
  }

  /* ==================== CD LIBRARY PICKER MODAL ==================== */

  function ensureCdPickerModal() {
    if (document.getElementById("recCdPickerModal")) return;
    const el = document.createElement("div");
    el.id = "recCdPickerModal";
    el.className = "modal-backdrop";
    el.onclick = e => { if (e.target === el) closeRecCdPicker(); };
    el.innerHTML = `
      <div class="modal" style="max-width:680px;width:95%;">
        <div class="modal-header">
          <h2 id="recCdPickTitle">从实体 CD 馆藏库选曲入轨</h2>
          <button class="btn btn-sm" onclick="closeRecCdPicker()">✕</button>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <input type="search" id="recCdPickInp" placeholder="搜索艺人、专辑名、风格、唱片编号..." oninput="recRenderCdPickerList(this.value)">
        </div>
        <div id="recCdPickList" style="max-height:380px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;"></div>
        <div class="modal-footer">
          <span style="font-size:11px;color:var(--muted);">点击任意 CD 将默认添加一首 04:00 曲目到当前面（可在排轨台改歌名与精确时长）</span>
          <button class="btn" onclick="closeRecCdPicker()">关闭</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
  }

  window.recOpenCdPicker = function (side) {
    ensureCdPickerModal();
    recCdPickSide = side || "A";
    recCdPickQuery = "";
    const inp = document.getElementById("recCdPickInp");
    if (inp) inp.value = "";
    const title = document.getElementById("recCdPickTitle");
    if (title) title.textContent = `从实体 CD 馆藏库选曲 -> 加入 ${recCdPickSide} 面`;
    recRenderCdPickerList("");
    document.getElementById("recCdPickerModal").classList.add("open");
  };

  window.closeRecCdPicker = function () {
    const el = document.getElementById("recCdPickerModal");
    if (el) el.classList.remove("open");
  };

  window.recRenderCdPickerList = function (q) {
    recCdPickQuery = String(q || "").trim().toLowerCase();
    const box = document.getElementById("recCdPickList");
    if (!box) return;
    const cds = (typeof window.getMusicLibraryList === "function") ? window.getMusicLibraryList() : ((DB && DB.music_library) || []);
    const matched = cds.filter(cd => {
      if (!recCdPickQuery) return true;
      return `${cd.id} ${cd.artist} ${cd.album} ${cd.genre} ${cd.cat_no}`.toLowerCase().includes(recCdPickQuery);
    }).slice(0, 40);

    if (!matched.length) {
      box.innerHTML = `<div class="st-empty">未在实体音乐库中找到匹配的 CD</div>`;
      return;
    }
    box.innerHTML = matched.map(cd => `
      <div class="rec-track-row">
        <span class="t-sku" style="width:62px;">${rEsc(cd.id)}</span>
        <div class="rec-track-main">
          <div class="rec-track-title">${rEsc(cd.album)}</div>
          <div class="rec-track-sub">${rEsc(cd.artist)} · ${rEsc(cd.genre || "")} · ${rEsc(cd.cat_no || "")}</div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0;">
          <button type="button" class="btn btn-sm btn-primary" onclick="recQuickAddCdTrack('${rEsc(cd.id)}')" title="一键加入并保持选曲面板打开，方便连续多选">+ 速加</button>
          <button type="button" class="btn btn-sm btn-cyan" onclick="recAddTrackFromCd('${rEsc(cd.id)}')" title="自定义曲名与时长后加入">改名入轨</button>
        </div>
      </div>
    `).join("");
  };

  window.recQuickAddCdTrack = function (cdId) {
    const sess = getActiveSession();
    const cds = (typeof window.getMusicLibraryList === "function") ? window.getMusicLibraryList() : ((DB && DB.music_library) || []);
    const cd = cds.find(c => c.id === cdId);
    if (!sess || !cd) return;
    sess.tracks.push({
      side: recCdPickSide,
      title: cd.album,
      artist: cd.artist || "",
      source_work: `馆藏CD ${cd.id}`,
      dur_sec: parseDurToSec("04:15"),
      cd_id: cd.id
    });
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`已速加《${cd.album}》到 ${recCdPickSide} 面（可继续连选）`);
    else renderRecordingStudioModule();
  };

  window.recAddTrackFromCd = async function (cdId) {
    const sess = getActiveSession();
    const cds = (typeof window.getMusicLibraryList === "function") ? window.getMusicLibraryList() : ((DB && DB.music_library) || []);
    const cd = cds.find(c => c.id === cdId);
    if (!sess || !cd) return;
    const res = typeof uiFormSheet === "function"
      ? await uiFormSheet({
          title: `ADD_TRACK // 从馆藏 ${cd.id} 入轨`,
          subtitle: `目标面：${recCdPickSide} 面 · 专辑《${cd.album}》`,
          confirmText: "加入轨道",
          fields: [
            { name: "title", label: "曲目名称", type: "text", value: cd.album, required: true },
            { name: "dur", label: "曲目时长 (MM:SS)", type: "text", value: "04:15", placeholder: "04:15" }
          ]
        })
      : null;
    if (!res) return;
    sess.tracks.push({
      side: recCdPickSide,
      title: res.title || cd.album,
      artist: cd.artist || "",
      source_work: `馆藏CD ${cd.id}`,
      dur_sec: parseDurToSec(res.dur || "04:15"),
      cd_id: cd.id
    });
    sess._updated_at = Date.now();
    closeRecCdPicker();
    if (typeof persistDB === "function") persistDB(`已从馆藏 ${cd.id} 添加曲目到 ${sess.id}`);
    else renderRecordingStudioModule();
  };

  /* ==================== ACTIONS ==================== */

  window.renderRecordingStudioModule = function renderRecordingStudioModule() {
    injectRecordingStudioStyles();
    const list = ensureRecordingSessions();
    const cntEl = document.getElementById("cntRec");
    if (cntEl) cntEl.textContent = list.length;

    const root = document.getElementById("view-recording");
    if (!root) return;

    if (isKioskMode()) {
      document.body.classList.add("now-kiosk-mode");
      root.innerHTML = renderKioskApp(list);
      return;
    }
    document.body.classList.remove("now-kiosk-mode");

    const m = computeRecordingMetrics(list);
    let body = "";
    if (recSubTab === "studio") body = renderStudioView(list);
    else if (recSubTab === "ops") body = renderOpsView(list);
    else if (recSubTab === "bookstore") body = renderBookstoreView(list);
    else if (recSubTab === "jcard") body = renderJCardView(list);
    else if (recSubTab === "analytics") body = renderAnalyticsView(list);

    root.innerHTML = renderKpis(m) + renderSubNav(m) + body;
  };

  window.switchRecSubTab = function (tab) {
    recSubTab = tab;
    renderRecordingStudioModule();
  };

  window.recSelectSession = function (id) {
    recActiveId = id;
    renderRecordingStudioModule();
  };

  window.recOpenInStudio = function (id) {
    recActiveId = id;
    recSubTab = "studio";
    renderRecordingStudioModule();
  };

  window.recOpenJCard = function (id) {
    recActiveId = id;
    recSubTab = "jcard";
    renderRecordingStudioModule();
  };

  window.recCreateNewSession = function () {
    const list = ensureRecordingSessions();
    const nextIdx = list.length + 1;
    const newId = "REC-" + String(nextIdx).padStart(3, "0");
    const newSess = {
      id: newId,
      title: `未命名记忆磁带 #${nextIdx}`,
      creator: "NOW 主理人",
      memory_type: REC_MEMORY_TYPES[0],
      ip_source: "",
      genre: REC_GENRES[0],
      mood_tags: "",
      memory_story: "",
      media_id: "CAS-C60",
      media_sub: "Type II 铬带 (CrO2)",
      nr_mode: "Dolby Off",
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
      tracks: []
    };
    list.unshift(newSess);
    recActiveId = newId;
    recSubTab = "studio";
    if (typeof persistDB === "function") persistDB(`已新建录制企划 ${newId}`);
    else renderRecordingStudioModule();
  };

  window.recUpdateField = function (field, val) {
    const sess = getActiveSession();
    if (!sess) return;
    sess[field] = val;
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`更新录制企划 ${sess.id}`);
    else renderRecordingStudioModule();
  };

  window.recChangeMedia = function (mediaId) {
    const sess = getActiveSession();
    if (!sess) return;
    const spec = getMediaSpec(mediaId);
    sess.media_id = spec.id;
    sess.media_sub = spec.subOpts[0] || "";
    sess.nr_mode = spec.nrOpts[0] || "";
    sess.preset_id = "";
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 切换媒介为 ${spec.label}`);
    else renderRecordingStudioModule();
  };

  window.recApplyPreset = function (presetId) {
    const sess = getActiveSession();
    if (!sess) return;
    const preset = getAllRecordingPresets().find(p => p.id === presetId);
    if (!preset) return;
    const spec = getMediaSpec(preset.media_id);
    sess.preset_id = preset.id;
    sess.media_id = spec.id;
    sess.media_sub = preset.media_sub || spec.subOpts[0] || "";
    sess.nr_mode = preset.nr_mode || spec.nrOpts[0] || "";
    sess.recorder_sku = preset.recorder_sku || "";
    sess.recorder_label = preset.recorder_label || "";
    sess.source_sku = preset.source_sku || "";
    sess.source_label = preset.source_label || "";
    sess.chain_label = preset.chain_label || "";
    sess.blank_media_model = preset.blank_media_model || "";
    sess.rec_level_note = preset.rec_level_note || "";
    if (preset.digital_fmt) sess.digital_fmt = preset.digital_fmt;
    const matchedBlank = findMatchingBlankForMedia(spec.id);
    if (matchedBlank) {
      sess.blank_id = matchedBlank.id;
      if (!sess.order_fee && matchedBlank.unit_price) sess.order_fee = matchedBlank.unit_price;
    }
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 已套用预设配方：${preset.name}`);
    else renderRecordingStudioModule();
  };

  /* ==================== STAGE 2 ACTIONS: CONSUME, ORDERS, BLANKS, DECK MAINT ==================== */

  window.recCompleteAndConsume = async function (sessId, blankId) {
    const list = ensureRecordingSessions();
    const sess = list.find(x => x.id === sessId);
    if (!sess || sess.blank_deducted) return;
    const blanks = ensureRecordingBlanks();
    const targetBlankId = blankId || sess.blank_id || "";
    const blank = blanks.find(b => b.id === targetBlankId);
    if (blank) {
      if ((Number(blank.qty) || 0) <= 0) {
        const ok = typeof uiConfirm === "function"
          ? await uiConfirm({ title: "ZERO_STOCK // 耗材库存为 0", message: `空白介质「${blank.name}」当前库存为 0，仍要继续标记完成并记录 0 库存？`, confirmText: "继续完成" })
          : false;
        if (!ok) return;
      }
      blank.qty = Math.max(0, (Number(blank.qty) || 0) - 1);
      blank._updated_at = Date.now();
      sess.blank_id = blank.id;
      sess.blank_cost_snapshot = Number(blank.unit_cost) || 0;
    } else {
      sess.blank_cost_snapshot = 0;
    }
    sess.blank_deducted = true;
    if (sess.status === "策划排轨中" || sess.status === "实机转录中") {
      sess.status = "贴标封装中";
    }
    const tm = calcSessionTiming(sess);
    const recMins = Math.max(10, Math.round((tm.totalSec || tm.spec.totalSec || 3600) / 60));
    const deckKey = (sess.recorder_sku || sess.recorder_label || "").trim();
    if (deckKey) {
      const map = ensureDeckUsage();
      if (!map[deckKey]) {
        map[deckKey] = {
          key: deckKey,
          sku: sess.recorder_sku || "",
          label: sess.recorder_label || deckKey,
          total_sessions: 0,
          total_minutes: 0,
          sessions_since_clean: 0,
          minutes_since_clean: 0,
          threshold_min: getDefaultDeckThreshold(sess.recorder_sku, sess.recorder_label),
          last_cleaned_at: "",
          last_used_at: ""
        };
      }
      map[deckKey].total_sessions = (Number(map[deckKey].total_sessions) || 0) + 1;
      map[deckKey].total_minutes = (Number(map[deckKey].total_minutes) || 0) + recMins;
      map[deckKey].sessions_since_clean = (Number(map[deckKey].sessions_since_clean) || 0) + 1;
      map[deckKey].minutes_since_clean = (Number(map[deckKey].minutes_since_clean) || 0) + recMins;
      map[deckKey].last_used_at = new Date().toISOString().slice(0, 10);
      sess._consumed_deck_key = deckKey;
      sess._consumed_deck_mins = recMins;
    }
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 实机录制完成：${blank ? `已扣减 ${blank.name} 1盘` : "未扣耗材"} · 机时 +${recMins}m`);
    else renderRecordingStudioModule();
  };

  window.recUndoConsume = async function (sessId) {
    const list = ensureRecordingSessions();
    const sess = list.find(x => x.id === sessId);
    if (!sess || !sess.blank_deducted) return;
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "UNDO_CONSUME // 撤销耗材扣减", message: `撤销 ${sess.id} 的耗材扣减与机时统计？`, confirmText: "确认撤销", danger: true })
      : false;
    if (!ok) return;
    if (sess.blank_id) {
      const blank = ensureRecordingBlanks().find(b => b.id === sess.blank_id);
      if (blank) {
        blank.qty = (Number(blank.qty) || 0) + 1;
        blank._updated_at = Date.now();
      }
    }
    if (sess._consumed_deck_key) {
      const map = ensureDeckUsage();
      const d = map[sess._consumed_deck_key];
      const mins = Number(sess._consumed_deck_mins) || 0;
      if (d) {
        d.total_sessions = Math.max(0, (Number(d.total_sessions) || 0) - 1);
        d.total_minutes = Math.max(0, (Number(d.total_minutes) || 0) - mins);
        d.sessions_since_clean = Math.max(0, (Number(d.sessions_since_clean) || 0) - 1);
        d.minutes_since_clean = Math.max(0, (Number(d.minutes_since_clean) || 0) - mins);
      }
    }
    sess.blank_deducted = false;
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`已撤销 ${sess.id} 的耗材扣减与机时记录`);
    else renderRecordingStudioModule();
  };

  window.recAdvanceOrderStatus = function (sessId) {
    const flow = ["策划排轨中", "实机转录中", "贴标封装中", "待取件", "已交付"];
    const sess = ensureRecordingSessions().find(x => x.id === sessId);
    if (!sess) return;
    const idx = flow.indexOf(sess.status);
    const next = idx >= 0 && idx < flow.length - 1 ? flow[idx + 1] : flow[0];
    sess.status = next;
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 状态已推进至：${next}`);
    else renderRecordingStudioModule();
  };

  window.recSetOpsFilter = function (k, v) {
    recOpsFilter[k] = v;
    renderRecordingStudioModule();
  };

  window.recAdjustBlankQty = function (blankId, delta) {
    const b = ensureRecordingBlanks().find(x => x.id === blankId);
    if (!b) return;
    b.qty = Math.max(0, (Number(b.qty) || 0) + delta);
    b._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${b.name} 库存调整为 ${b.qty}`);
    else renderRecordingStudioModule();
  };

  window.recRestockBlank = async function (blankId) {
    const b = ensureRecordingBlanks().find(x => x.id === blankId);
    if (!b) return;
    const addStr = typeof uiPrompt === "function"
      ? await uiPrompt({
          title: "RESTOCK // 空白介质补货入库",
          message: `介质：${b.name}（当前库存 ${b.qty}）`,
          label: "新增入库数量",
          inputType: "number",
          defaultValue: "10",
          required: true,
          confirmText: "确认入库"
        })
      : null;
    if (addStr === null) return;
    const n = parseInt(addStr, 10);
    if (!n || n <= 0) { if (typeof showToast === "function") showToast("请输入大于 0 的数量", "warn"); return; }
    b.qty = (Number(b.qty) || 0) + n;
    b._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${b.name} 补货 +${n}，当前库存 ${b.qty}`);
    else renderRecordingStudioModule();
  };

  window.recOpenBlankModal = function (blankId) {
    ensureBlankModal();
    recBlankEditId = blankId || "";
    const b = ensureRecordingBlanks().find(x => x.id === blankId);
    document.getElementById("recBlankModalTitle").textContent = b ? `编辑空白介质 (${b.id})` : "新增空白实体介质";
    document.getElementById("blkName").value = b ? b.name : "";
    document.getElementById("blkMediaId").value = b ? b.media_id : "CAS-C60";
    document.getElementById("blkSub").value = b ? (b.media_sub || "") : "";
    document.getElementById("blkQty").value = b ? (b.qty || 0) : 5;
    document.getElementById("blkMinQty").value = b ? (b.min_qty || 0) : 3;
    document.getElementById("blkCost").value = b ? (b.unit_cost || 0) : 35;
    document.getElementById("blkPrice").value = b ? (b.unit_price || 0) : 98;
    document.getElementById("blkLoc").value = b ? (b.location || "") : "";
    document.getElementById("blkNotes").value = b ? (b.notes || "") : "";
    document.getElementById("recBlankModal").classList.add("open");
  };

  window.closeRecBlankModal = function () {
    const el = document.getElementById("recBlankModal");
    if (el) el.classList.remove("open");
  };

  window.recSaveBlankModal = function () {
    const name = (document.getElementById("blkName").value || "").trim();
    if (!name) { if (typeof showToast === "function") showToast("请填写空白介质品牌与型号", "warn"); return; }
    const list = ensureRecordingBlanks();
    const payload = {
      name,
      media_id: document.getElementById("blkMediaId").value || "CAS-C60",
      media_sub: (document.getElementById("blkSub").value || "").trim(),
      qty: Math.max(0, Number(document.getElementById("blkQty").value) || 0),
      min_qty: Math.max(0, Number(document.getElementById("blkMinQty").value) || 0),
      unit_cost: Math.max(0, Number(document.getElementById("blkCost").value) || 0),
      unit_price: Math.max(0, Number(document.getElementById("blkPrice").value) || 0),
      location: (document.getElementById("blkLoc").value || "").trim(),
      notes: (document.getElementById("blkNotes").value || "").trim(),
      _updated_at: Date.now()
    };
    const idx = recBlankEditId ? list.findIndex(x => x.id === recBlankEditId) : -1;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...payload };
    } else {
      const newId = "BLK-" + String(list.length + 1).padStart(3, "0");
      list.push({ id: newId, ...payload });
    }
    closeRecBlankModal();
    if (typeof persistDB === "function") persistDB(`已保存空白介质：${name}`);
    else renderRecordingStudioModule();
  };

  window.recDeleteBlank = async function (blankId) {
    const list = ensureRecordingBlanks();
    const idx = list.findIndex(x => x.id === blankId);
    if (idx < 0) return;
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "DELETE_BLANK // 删除空白介质", message: `确定删除空白介质「${list[idx].name}」？`, confirmText: "确认删除", danger: true })
      : false;
    if (!ok) return;
    const removed = list.splice(idx, 1)[0];
    if (typeof persistDB === "function") persistDB(`已删除空白介质：${removed.name}`);
    else renderRecordingStudioModule();
  };

  window.recRestoreDefaultBlanks = function () {
    const list = ensureRecordingBlanks();
    const existingIds = new Set(list.map(x => x.id));
    let added = 0;
    REC_DEFAULT_BLANKS.forEach(def => {
      if (!existingIds.has(def.id)) {
        list.push(JSON.parse(JSON.stringify(def)));
        added++;
      }
    });
    if (added === 0) {
      if (typeof showToast === "function") showToast("默认 10 种空白介质均已在库中");
      return;
    }
    if (typeof persistDB === "function") persistDB(`已补回 ${added} 种默认空白介质`);
    else renderRecordingStudioModule();
  };

  window.recMarkDeckCleaned = async function (key) {
    const map = ensureDeckUsage();
    const d = map[key];
    if (!d) return;
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "DECK_CLEANED // 磁头保养归零", message: `确认已完成「${d.label}」的磁头清洁 / 消磁保养，并将保养计时归零？`, confirmText: "确认归零" })
      : false;
    if (!ok) return;
    d.minutes_since_clean = 0;
    d.sessions_since_clean = 0;
    d.last_cleaned_at = new Date().toISOString().slice(0, 10);
    if (typeof persistDB === "function") persistDB(`已记录「${d.label}」磁头保养并归零工时`);
    else renderRecordingStudioModule();
  };

  window.recEditDeckThreshold = async function (key) {
    const map = ensureDeckUsage();
    const d = map[key];
    if (!d) return;
    const val = typeof uiPrompt === "function"
      ? await uiPrompt({
          title: "CLEAN_THRESHOLD // 设置磁头保养阈值",
          message: `设备：${d.label}（默认 600 分钟 = 10 小时）`,
          label: "提醒阈值（分钟，不少于 60）",
          inputType: "number",
          defaultValue: String(d.threshold_min || 600),
          required: true,
          confirmText: "保存阈值"
        })
      : null;
    if (val === null) return;
    const n = parseInt(val, 10);
    if (!n || n < 60) { if (typeof showToast === "function") showToast("阈值需不少于 60 分钟", "warn"); return; }
    d.threshold_min = n;
    if (typeof persistDB === "function") persistDB(`已更新「${d.label}」保养阈值为 ${n} 分钟`);
    else renderRecordingStudioModule();
  };

  window.recDispatchMaintTicket = function (key) {
    const map = ensureDeckUsage();
    const d = map[key];
    if (!d || typeof DB === "undefined") return;
    if (!Array.isArray(DB.repair_tickets)) DB.repair_tickets = [];
    const tid = "REP-" + String(DB.repair_tickets.length + 1).padStart(3, "0");
    DB.repair_tickets.unshift({
      tid,
      priority: "P1-中优",
      category: "录音室保养",
      model: d.label,
      issue: `录音室累计运行 ${d.minutes_since_clean || 0} 分钟 / ${d.sessions_since_clean || 0} 盘（阈值 ${d.threshold_min || 600} 分钟）`,
      action: "清洁磁头与导带轮、消磁并校验录音电平",
      owner: "自理",
      tools: "无水乙醇 / 消磁器 / 棉签",
      status: "待处理"
    });
    if (typeof persistDB === "function") persistDB(`已向维修工作台派发保养工单 ${tid}（${d.label}）`);
    else renderRecordingStudioModule();
  };

  window.recSaveCurrentAsPreset = async function () {
    const sess = getActiveSession();
    if (!sess) return;
    const defaultName = `${sess.media_id} · ${sess.recorder_label || "自定义配方"}`;
    const res = typeof uiFormSheet === "function"
      ? await uiFormSheet({
          title: "SAVE_PRESET // 保存为自定义录制配方",
          subtitle: "将当前右侧链路与媒介参数保存为可复用配方",
          confirmText: "保存配方",
          fields: [
            { name: "name", label: "配方名称", type: "text", value: defaultName, required: true },
            { name: "tag", label: "简短副标题（选填）", type: "text", value: sess.media_sub || sess.media_id || "", placeholder: "如：金属带 / 光纤直录 / 24bit" }
          ]
        })
      : null;
    if (!res || !res.name) return;
    const list = ensureRecordingPresets();
    const newId = "PRE-USR-" + Date.now().toString(36).toUpperCase();
    const item = {
      id: newId,
      name: res.name,
      tag: res.tag || sess.media_id || "",
      media_id: sess.media_id,
      media_sub: sess.media_sub || "",
      nr_mode: sess.nr_mode || "",
      recorder_sku: sess.recorder_sku || "",
      recorder_label: sess.recorder_label || "",
      source_sku: sess.source_sku || "",
      source_label: sess.source_label || "",
      chain_label: sess.chain_label || "",
      blank_media_model: sess.blank_media_model || "",
      rec_level_note: sess.rec_level_note || "",
      digital_fmt: sess.digital_fmt || "未备份",
      _updated_at: Date.now()
    };
    list.push(item);
    sess.preset_id = newId;
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`已保存自定义录制配方：${item.name}`);
    else renderRecordingStudioModule();
  };

  window.recDeleteCustomPreset = async function (presetId, evt) {
    if (evt) { evt.stopPropagation(); evt.preventDefault(); }
    const list = ensureRecordingPresets();
    const idx = list.findIndex(p => p.id === presetId);
    if (idx < 0) return;
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "DELETE_PRESET // 删除预设配方", message: `确定删除预设配方「${list[idx].name}」？（可在「管理」中随时恢复默认配方）`, confirmText: "确认删除", danger: true })
      : false;
    if (!ok) return;
    const removed = list.splice(idx, 1)[0];
    const sess = getActiveSession();
    if (sess && sess.preset_id === presetId) sess.preset_id = "";
    if (recPmEditId === presetId) recPmEditId = "";
    if (typeof persistDB === "function") persistDB(`已删除录制配方：${removed.name}`);
    else renderRecordingStudioModule();
    if (document.getElementById("recPresetManagerModal")?.classList.contains("open")) recRenderPresetManager();
  };

  /* ==================== PRESET MANAGER MODAL ==================== */
  let recPmEditId = "";

  function ensurePresetManagerModal() {
    if (document.getElementById("recPresetManagerModal")) return;
    const el = document.createElement("div");
    el.id = "recPresetManagerModal";
    el.className = "modal-backdrop";
    el.onclick = e => { if (e.target === el) closeRecPresetManager(); };
    el.innerHTML = `
      <div class="modal" style="max-width:860px;width:96%;">
        <div class="modal-header">
          <h2>PRESET_MANAGER // 录制配方管理器（新增 · 编辑 · 排序 · 删除）</h2>
          <button class="btn btn-sm" onclick="closeRecPresetManager()">✕</button>
        </div>
        <div id="recPresetManagerBody" style="display:grid;grid-template-columns:280px minmax(0,1fr);gap:14px;align-items:start;"></div>
        <div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-cyan" onclick="recPmStartNew()">+ 新建空白配方</button>
            <button type="button" class="btn btn-sm" onclick="recPmFillFromSession()">从当前录音室填入</button>
            <button type="button" class="btn btn-sm" onclick="recPmRestoreDefaults()">恢复默认 10 套配方</button>
          </div>
          <button type="button" class="btn" onclick="closeRecPresetManager()">关闭</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
  }

  window.recOpenPresetManager = function (presetId) {
    ensurePresetManagerModal();
    const list = ensureRecordingPresets();
    recPmEditId = presetId || (list[0] ? list[0].id : "");
    recRenderPresetManager();
    document.getElementById("recPresetManagerModal").classList.add("open");
  };

  window.closeRecPresetManager = function () {
    const el = document.getElementById("recPresetManagerModal");
    if (el) el.classList.remove("open");
  };

  function recRenderPresetManager(draftOverride) {
    const body = document.getElementById("recPresetManagerBody");
    if (!body) return;
    const list = ensureRecordingPresets();
    const recorders = getInventoryRecorders();
    const editing = draftOverride || list.find(p => p.id === recPmEditId) || {
      id: "",
      name: "",
      tag: "",
      media_id: "CAS-C60",
      media_sub: "Type II 铬带 (CrO2)",
      nr_mode: "Dolby Off",
      recorder_sku: "",
      recorder_label: "",
      source_sku: "",
      source_label: "",
      chain_label: "",
      blank_media_model: "",
      rec_level_note: "",
      digital_fmt: "WAV 24bit/48kHz (私密母带)"
    };
    const spec = getMediaSpec(editing.media_id);
    const subOpts = spec.subOpts.includes(editing.media_sub) ? spec.subOpts : [editing.media_sub, ...spec.subOpts].filter(Boolean);
    const nrOpts = spec.nrOpts.includes(editing.nr_mode) ? spec.nrOpts : [editing.nr_mode, ...spec.nrOpts].filter(Boolean);

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;max-height:460px;overflow-y:auto;padding-right:4px;">
        <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--cyan);">配方列表 (${list.length}) · 点击编辑</div>
        ${list.length ? list.map((p, idx) => `
          <div class="rec-sess-item ${p.id === recPmEditId ? "active" : ""}" onclick="recPmSelect('${rEsc(p.id)}')" style="padding:7px 8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
              <strong style="font-size:12px;color:${p.id === recPmEditId ? "var(--yellow)" : "var(--ink)"};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${rEsc(p.name)}</strong>
              <div style="display:flex;gap:3px;flex-shrink:0;">
                <button type="button" class="rec-mini-btn" onclick="recPmMove(${idx}, -1, event)" title="上移">↑</button>
                <button type="button" class="rec-mini-btn" onclick="recPmMove(${idx}, 1, event)" title="下移">↓</button>
                <button type="button" class="rec-mini-btn del" onclick="recDeleteCustomPreset('${rEsc(p.id)}', event)" title="删除">✕</button>
              </div>
            </div>
            <div style="font-family:var(--font-mono);font-size:10px;color:var(--muted);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${rEsc(p.media_id)} · ${rEsc(p.tag || p.recorder_label || "-")}</div>
          </div>
        `).join("") : `<div class="st-empty" style="padding:18px 8px;">暂无配方，请新建或点击下方「恢复默认 10 套配方」。</div>`}
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;background:rgba(11,10,16,0.65);border:1px solid var(--border);padding:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-soft);padding-bottom:6px;">
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--yellow);">${editing.id ? `EDIT // 编辑配方 (${rEsc(editing.id)})` : "NEW // 新建录制配方"}</span>
          ${editing.id ? `<button type="button" class="rec-mini-btn" onclick="recPmDuplicate('${rEsc(editing.id)}')">复制一份</button>` : ""}
        </div>
        <div class="rec-form-2">
          <div class="rec-field"><label>配方名称 *</label><input id="pmName" value="${rEsc(editing.name || "")}" placeholder="如：录制磁带-3 / 深夜金属带"></div>
          <div class="rec-field"><label>副标题 / 简短标签</label><input id="pmTag" value="${rEsc(editing.tag || "")}" placeholder="如：C90 金属带 / 24-bit HR"></div>
          <div class="rec-field">
            <label>物理媒介规格</label>
            <select id="pmMediaId" onchange="recPmOnMediaChange(this.value)">
              ${REC_MEDIA_SPECS.map(m => `<option value="${rEsc(m.id)}" ${editing.media_id === m.id ? "selected" : ""}>${rEsc(m.label)}</option>`).join("")}
            </select>
          </div>
          <div class="rec-field">
            <label>媒介子规格</label>
            <select id="pmMediaSub">
              ${subOpts.map(o => `<option value="${rEsc(o)}" ${editing.media_sub === o ? "selected" : ""}>${rEsc(o)}</option>`).join("")}
            </select>
          </div>
          <div class="rec-field">
            <label>录放模式 / 降噪或数字接口</label>
            <select id="pmNrMode">
              ${nrOpts.map(o => `<option value="${rEsc(o)}" ${editing.nr_mode === o ? "selected" : ""}>${rEsc(o)}</option>`).join("")}
            </select>
          </div>
          <div class="rec-field">
            <label>数码备份档规格</label>
            <select id="pmDigitalFmt">
              ${REC_DIGITAL_FMTS.map(f => `<option value="${rEsc(f)}" ${editing.digital_fmt === f ? "selected" : ""}>${rEsc(f)}</option>`).join("")}
            </select>
          </div>
          <div class="rec-field">
            <label>绑定主力录音设备 (GEAR VAULT)</label>
            <select id="pmRecSku" onchange="recPmSyncDevLabel('pmRecSku','pmRecLabel')">
              <option value="">-- 无 / 手动填型号 --</option>
              ${recorders.map(d => `<option value="${rEsc(d.sku)}" ${editing.recorder_sku === d.sku ? "selected" : ""}>[${rEsc(d.sku)}] ${rEsc(d.brand)} ${rEsc(d.model)}</option>`).join("")}
            </select>
          </div>
          <div class="rec-field"><label>录音机显示名 (可手动覆盖)</label><input id="pmRecLabel" value="${rEsc(editing.recorder_label || "")}" placeholder="如：AIWA XK-009 / Scoopman NT"></div>
          <div class="rec-field">
            <label>绑定音源 / 解码设备 (GEAR VAULT)</label>
            <select id="pmSrcSku" onchange="recPmSyncDevLabel('pmSrcSku','pmSrcLabel')">
              <option value="">-- 无 / 手动填型号 --</option>
              ${recorders.map(d => `<option value="${rEsc(d.sku)}" ${editing.source_sku === d.sku ? "selected" : ""}>[${rEsc(d.sku)}] ${rEsc(d.brand)} ${rEsc(d.model)}</option>`).join("")}
            </select>
          </div>
          <div class="rec-field"><label>音源显示名</label><input id="pmSrcLabel" value="${rEsc(editing.source_label || "")}" placeholder="如：Sony CDP-MS1 / Chord Mojo"></div>
        </div>
        <div class="rec-field"><label>完整信号链路说明</label><input id="pmChain" value="${rEsc(editing.chain_label || "")}" placeholder="如：Luxman DA-100 -> AIWA XK-009 模拟直录"></div>
        <div class="rec-form-2">
          <div class="rec-field"><label>空白实体介质型号</label><input id="pmBlank" value="${rEsc(editing.blank_media_model || "")}" placeholder="如：TDK SA-60 / Sony PDP-90C"></div>
          <div class="rec-field"><label>录音校准参数</label><input id="pmCal" value="${rEsc(editing.rec_level_note || "")}" placeholder="如：Peak +2dB · Bias -1格"></div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:4px;">
          <button type="button" class="btn btn-sm btn-cyan" onclick="recPmSave(true)">保存并套用到当前企划</button>
          <button type="button" class="btn btn-sm btn-primary" onclick="recPmSave(false)">保存配方</button>
        </div>
      </div>
    `;
  }

  function recPmReadForm() {
    return {
      id: recPmEditId || "",
      name: (document.getElementById("pmName")?.value || "").trim(),
      tag: (document.getElementById("pmTag")?.value || "").trim(),
      media_id: document.getElementById("pmMediaId")?.value || "CAS-C60",
      media_sub: document.getElementById("pmMediaSub")?.value || "",
      nr_mode: document.getElementById("pmNrMode")?.value || "",
      digital_fmt: document.getElementById("pmDigitalFmt")?.value || "未备份",
      recorder_sku: document.getElementById("pmRecSku")?.value || "",
      recorder_label: (document.getElementById("pmRecLabel")?.value || "").trim(),
      source_sku: document.getElementById("pmSrcSku")?.value || "",
      source_label: (document.getElementById("pmSrcLabel")?.value || "").trim(),
      chain_label: (document.getElementById("pmChain")?.value || "").trim(),
      blank_media_model: (document.getElementById("pmBlank")?.value || "").trim(),
      rec_level_note: (document.getElementById("pmCal")?.value || "").trim()
    };
  }

  window.recPmSelect = function (id) {
    recPmEditId = id;
    recRenderPresetManager();
  };

  window.recPmStartNew = function () {
    recPmEditId = "";
    recRenderPresetManager({
      id: "",
      name: "",
      tag: "",
      media_id: "CAS-C60",
      media_sub: "Type II 铬带 (CrO2)",
      nr_mode: "Dolby Off",
      recorder_sku: "",
      recorder_label: "",
      source_sku: "",
      source_label: "",
      chain_label: "",
      blank_media_model: "",
      rec_level_note: "",
      digital_fmt: "WAV 24bit/48kHz (私密母带)"
    });
  };

  window.recPmFillFromSession = function () {
    const sess = getActiveSession();
    if (!sess) return;
    recPmEditId = "";
    recRenderPresetManager({
      id: "",
      name: `${sess.media_id} · ${sess.recorder_label || "自定义配方"}`,
      tag: sess.media_sub || sess.media_id,
      media_id: sess.media_id,
      media_sub: sess.media_sub || "",
      nr_mode: sess.nr_mode || "",
      recorder_sku: sess.recorder_sku || "",
      recorder_label: sess.recorder_label || "",
      source_sku: sess.source_sku || "",
      source_label: sess.source_label || "",
      chain_label: sess.chain_label || "",
      blank_media_model: sess.blank_media_model || "",
      rec_level_note: sess.rec_level_note || "",
      digital_fmt: sess.digital_fmt || "未备份"
    });
  };

  window.recPmOnMediaChange = function (mediaId) {
    const draft = recPmReadForm();
    const spec = getMediaSpec(mediaId);
    draft.media_id = spec.id;
    draft.media_sub = spec.subOpts[0] || "";
    draft.nr_mode = spec.nrOpts[0] || "";
    recRenderPresetManager(draft);
  };

  window.recPmSyncDevLabel = function (skuId, lblId) {
    const sku = document.getElementById(skuId)?.value || "";
    const lbl = document.getElementById(lblId);
    if (!sku || !lbl) return;
    const dev = (DB.inventory || []).find(x => x.sku === sku);
    if (dev) lbl.value = `${dev.brand} ${dev.model}`.trim();
  };

  window.recPmSave = function (alsoApply) {
    const data = recPmReadForm();
    if (!data.name) {
      if (typeof showToast === "function") showToast("请填写配方名称", "warn");
      return;
    }
    if (!data.tag) data.tag = data.media_id;
    const list = ensureRecordingPresets();
    const idx = data.id ? list.findIndex(p => p.id === data.id) : -1;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...data, _updated_at: Date.now() };
      recPmEditId = list[idx].id;
    } else {
      const newId = "PRE-USR-" + Date.now().toString(36).toUpperCase();
      list.push({ ...data, id: newId, _updated_at: Date.now() });
      recPmEditId = newId;
    }
    if (alsoApply) {
      recApplyPreset(recPmEditId);
      closeRecPresetManager();
      return;
    }
    if (typeof persistDB === "function") persistDB(`已保存录制配方：${data.name}`);
    else renderRecordingStudioModule();
    recRenderPresetManager();
  };

  window.recPmDuplicate = function (id) {
    const list = ensureRecordingPresets();
    const orig = list.find(p => p.id === id);
    if (!orig) return;
    const newId = "PRE-USR-" + Date.now().toString(36).toUpperCase();
    const copy = { ...JSON.parse(JSON.stringify(orig)), id: newId, name: `${orig.name} (副本)`, _updated_at: Date.now() };
    list.push(copy);
    recPmEditId = newId;
    if (typeof persistDB === "function") persistDB(`已复制配方：${copy.name}`);
    else renderRecordingStudioModule();
    recRenderPresetManager();
  };

  window.recPmMove = function (idx, delta, evt) {
    if (evt) { evt.stopPropagation(); evt.preventDefault(); }
    const list = ensureRecordingPresets();
    const target = idx + delta;
    if (target < 0 || target >= list.length) return;
    const tmp = list[idx];
    list[idx] = list[target];
    list[target] = tmp;
    if (typeof persistDB === "function") persistDB("已调整预设配方顺序");
    else renderRecordingStudioModule();
    recRenderPresetManager();
  };

  window.recPmRestoreDefaults = async function () {
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "RESTORE_PRESETS // 恢复默认配方", message: "恢复默认 10 套配方？（不会删除你新建的自定义配方，仅补回或重置默认 10 套）", confirmText: "确认恢复" })
      : false;
    if (!ok) return;
    const list = ensureRecordingPresets();
    const defaultIds = new Set(REC_DEFAULT_PRESETS.map(p => p.id));
    const customs = list.filter(p => !defaultIds.has(p.id));
    DB.recording_presets = [...JSON.parse(JSON.stringify(REC_DEFAULT_PRESETS)), ...customs];
    DB._rec_presets_seeded_once = true;
    recPmEditId = DB.recording_presets[0]?.id || "";
    if (typeof persistDB === "function") persistDB("已恢复默认 10 套录制配方");
    else renderRecordingStudioModule();
    recRenderPresetManager();
  };

  window.recBindRecorderSku = function (sku) {
    const sess = getActiveSession();
    if (!sess) return;
    sess.recorder_sku = sku;
    const dev = (DB.inventory || []).find(x => x.sku === sku);
    sess.recorder_label = dev ? `${dev.brand} ${dev.model}`.trim() : "";
    if (sess.source_label && sess.recorder_label) {
      sess.chain_label = `${sess.source_label} -> ${sess.recorder_label}`;
    } else if (sess.recorder_label) {
      sess.chain_label = sess.recorder_label;
    }
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 绑定录音机 ${sess.recorder_label}`);
    else renderRecordingStudioModule();
  };

  window.recBindSourceSku = function (sku) {
    const sess = getActiveSession();
    if (!sess) return;
    sess.source_sku = sku;
    const dev = (DB.inventory || []).find(x => x.sku === sku);
    sess.source_label = dev ? `${dev.brand} ${dev.model}`.trim() : "";
    if (sess.source_label && sess.recorder_label) {
      sess.chain_label = `${sess.source_label} -> ${sess.recorder_label}`;
    }
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 绑定音源 ${sess.source_label}`);
    else renderRecordingStudioModule();
  };

  window.recBindAvChain = function (cid) {
    const sess = getActiveSession();
    if (!sess) return;
    sess.chain_id = cid;
    const ch = (DB.audio_chains || []).find(c => c.cid === cid);
    if (ch) {
      sess.chain_label = ch.signal_chain || ch.name || ch.title || cid;
    }
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 绑定 AV 方案 ${cid}`);
    else renderRecordingStudioModule();
  };

  window.recAddManualTrack = function () {
    const sess = getActiveSession();
    if (!sess) return;
    const title = (document.getElementById("recNewTrTitle").value || "").trim();
    const artist = (document.getElementById("recNewTrArtist").value || "").trim();
    const work = (document.getElementById("recNewTrWork").value || "").trim();
    const durStr = (document.getElementById("recNewTrDur").value || "04:00").trim();
    const sideEl = document.getElementById("recNewTrSide");
    const side = sideEl ? sideEl.value : "A";
    if (!title) {
      if (typeof showToast === "function") showToast("请至少填写歌曲名称", "warn");
      return;
    }
    sess.tracks.push({
      side,
      title,
      artist,
      source_work: work,
      dur_sec: parseDurToSec(durStr),
      cd_id: ""
    });
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 新增排轨: ${title}`);
    else renderRecordingStudioModule();
  };

  window.recRemoveTrack = function (idx) {
    const sess = getActiveSession();
    if (!sess || !Array.isArray(sess.tracks)) return;
    sess.tracks.splice(idx, 1);
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 移除曲目`);
    else renderRecordingStudioModule();
  };

  window.recFlipTrackSide = function (idx) {
    const sess = getActiveSession();
    if (!sess || !sess.tracks[idx]) return;
    sess.tracks[idx].side = sess.tracks[idx].side === "B" ? "A" : "B";
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 切换曲目 A/B 面`);
    else renderRecordingStudioModule();
  };

  window.recMoveTrack = function (idx, delta) {
    const sess = getActiveSession();
    if (!sess || !Array.isArray(sess.tracks)) return;
    const target = idx + delta;
    if (target < 0 || target >= sess.tracks.length) return;
    const tmp = sess.tracks[idx];
    sess.tracks[idx] = sess.tracks[target];
    sess.tracks[target] = tmp;
    sess._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`${sess.id} 调整曲目顺序`);
    else renderRecordingStudioModule();
  };

  window.recLikeSession = function (id) {
    const list = ensureRecordingSessions();
    const it = list.find(x => x.id === id);
    if (!it) return;
    it.likes = (Number(it.likes) || 0) + 1;
    it._updated_at = Date.now();
    if (typeof persistDB === "function") persistDB(`已点赞 ${it.title} (+1)`);
    else renderRecordingStudioModule();
  };

  window.recCloneSession = function (id) {
    const list = ensureRecordingSessions();
    const orig = list.find(x => x.id === id);
    if (!orig) return;
    orig.clones = (Number(orig.clones) || 0) + 1;
    const newId = "REC-" + String(list.length + 1).padStart(3, "0");
    const copy = JSON.parse(JSON.stringify(orig));
    copy.id = newId;
    copy.title = `${orig.title} (复刻版)`;
    copy.status = "策划排轨中";
    copy.likes = 0;
    copy.clones = 0;
    copy.backups = 0;
    copy.created_at = new Date().toISOString().slice(0, 10);
    copy._updated_at = Date.now();
    list.unshift(copy);
    recActiveId = newId;
    recSubTab = "studio";
    if (typeof persistDB === "function") persistDB(`已复刻同款配方 -> ${newId}`);
    else renderRecordingStudioModule();
  };

  window.recDeleteSession = async function (id) {
    const list = ensureRecordingSessions();
    const idx = list.findIndex(x => x.id === id);
    if (idx < 0) return;
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({ title: "DELETE_SESSION // 删除录制企划", message: `确定删除录制企划 ${id} 《${list[idx].title}》？`, confirmText: "确认删除", danger: true })
      : false;
    if (!ok) return;
    list.splice(idx, 1);
    recActiveId = list.length ? list[0].id : "";
    if (typeof persistDB === "function") persistDB(`已删除录制企划 ${id}`);
    else renderRecordingStudioModule();
  };

  window.recExportActiveRecipe = function () {
    const sess = getActiveSession();
    if (!sess) return;
    sess.backups = (Number(sess.backups) || 0) + 1;
    const payload = {
      schema: "NOW_MEMORY_RECIPE_V1",
      exported_at: new Date().toISOString(),
      recipe: {
        ...sess,
        digital_ref: "" // 公开分享配方自动剥离私密本地路径
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sess.id}_${sess.media_id}_记忆歌单配方.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (typeof persistDB === "function") persistDB(`已导出记忆配方 ${sess.id}（已自动脱敏私密路径）`);
  };

  window.recImportRecipePrompt = async function () {
    const raw = typeof uiPrompt === "function"
      ? await uiPrompt({
          title: "IMPORT_RECIPE // 导入记忆配方 JSON",
          message: "粘贴朋友分享的 NOW_MEMORY_RECIPE_V1 JSON 内容，一键导入录音室：",
          placeholder: '{ "schema": "NOW_MEMORY_RECIPE_V1", ... }',
          multiline: true,
          pasteable: true,
          required: true,
          confirmText: "导入配方"
        })
      : null;
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const rec = parsed.recipe || parsed;
      if (!rec || !rec.title) throw new Error("格式无效：缺少企划标题");
      const list = ensureRecordingSessions();
      const newId = "REC-" + String(list.length + 1).padStart(3, "0");
      rec.id = newId;
      rec.status = "策划排轨中";
      rec.created_at = new Date().toISOString().slice(0, 10);
      rec._updated_at = Date.now();
      if (!Array.isArray(rec.tracks)) rec.tracks = [];
      list.unshift(rec);
      recActiveId = newId;
      recSubTab = "studio";
      if (typeof persistDB === "function") persistDB(`已导入外部记忆配方 -> ${newId}`);
      else renderRecordingStudioModule();
    } catch (e) {
      if (typeof showToast === "function") showToast("导入配方失败：" + e.message, "error");
    }
  };

  window.recUploadCoverImage = function (evt) {
    const file = evt && evt.target && evt.target.files && evt.target.files[0];
    if (evt && evt.target) evt.target.value = "";
    const sess = getActiveSession();
    if (!file || !sess) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxEdge = 480;
        let w = img.width, h = img.height;
        if (Math.max(w, h) > maxEdge) {
          const r = maxEdge / Math.max(w, h);
          w = Math.round(w * r); h = Math.round(h * r);
        }
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        cv.getContext("2d").drawImage(img, 0, 0, w, h);
        sess.cover_img = cv.toDataURL("image/jpeg", 0.78);
        sess._updated_at = Date.now();
        if (typeof persistDB === "function") persistDB(`${sess.id} 已上传封面图`);
        else renderRecordingStudioModule();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  window.recPrintJCard = function () {
    const node = document.getElementById("recJCardPrintRoot");
    if (!node) return;
    let sheet = document.getElementById("nowPrintSheet");
    if (!sheet) {
      sheet = document.createElement("div");
      sheet.id = "nowPrintSheet";
      document.body.appendChild(sheet);
    }
    sheet.className = "";
    sheet.innerHTML = `<div style="padding:6mm;">${node.outerHTML}</div>`;
    setTimeout(() => window.print(), 60);
  };

  /* ==================== STAGE 4: OFFLINE IPAD KIOSK MODE ==================== */
  const KIOSK_PIN_KEY = "NOW_KIOSK_PIN_V1";
  const KIOSK_ACTIVE_KEY = "NOW_KIOSK_ACTIVE_V1";
  let kioskStep = "wall"; // wall | preset | order | done
  let kioskLastTicket = null;
  let kioskDraft = null;

  function isKioskMode() {
    try { return sessionStorage.getItem(KIOSK_ACTIVE_KEY) === "1"; } catch (e) { return false; }
  }

  function getKioskPin() {
    try { return localStorage.getItem(KIOSK_PIN_KEY) || "0000"; } catch (e) { return "0000"; }
  }

  function initKioskDraft(basePresetId) {
    const presets = getAllRecordingPresets();
    const p = presets.find(x => x.id === basePresetId) || presets[0] || {};
    const blank = findMatchingBlankForMedia(p.media_id || "CAS-C60");
    kioskDraft = {
      preset_id: p.id || "",
      preset_name: p.name || "自定义媒介",
      media_id: p.media_id || "CAS-C60",
      media_sub: p.media_sub || "",
      nr_mode: p.nr_mode || "",
      recorder_sku: p.recorder_sku || "",
      recorder_label: p.recorder_label || "",
      source_sku: p.source_sku || "",
      source_label: p.source_label || "",
      chain_label: p.chain_label || "",
      blank_media_model: p.blank_media_model || "",
      rec_level_note: p.rec_level_note || "",
      digital_fmt: p.digital_fmt || "FLAC 16bit/44.1kHz (私密母带)",
      blank_id: blank ? blank.id : "",
      order_fee: blank ? (Number(blank.unit_price) || 98) : 98,
      title: "",
      ip_source: "",
      memory_type: REC_MEMORY_TYPES[0],
      genre: REC_GENRES[0],
      memory_story: "",
      order_customer: "",
      order_contact: "",
      is_public_recipe: true,
      tracks: []
    };
  }

  window.recEnterKioskMode = async function () {
    const curPin = getKioskPin();
    const ok = typeof uiConfirm === "function"
      ? await uiConfirm({
          title: "KIOSK_MODE // 切换门店访客前台模式",
          message: `• 自动隐藏库存成本、进货价、日本包裹与维修后台\n• 客人可自助逛记忆书店墙、选媒介配方、排歌单并提交录制单\n• 退出前台模式需输入主理人 PIN 码（当前：${curPin}）`,
          confirmText: "进入前台模式"
        })
      : false;
    if (!ok) return;
    try { sessionStorage.setItem(KIOSK_ACTIVE_KEY, "1"); } catch (e) {}
    kioskStep = "wall";
    kioskLastTicket = null;
    if (!kioskDraft) initKioskDraft();
    if (typeof switchTab === "function") switchTab("recording");
    renderRecordingStudioModule();
  };

  window.recExitKioskMode = async function () {
    const pin = typeof uiPrompt === "function"
      ? await uiPrompt({
          title: "EXIT_KIOSK // 退出门店前台模式",
          message: "请输入主理人 PIN 码（默认 0000）：",
          inputType: "password",
          placeholder: "4 位 PIN 码",
          required: true,
          confirmText: "解锁后台"
        })
      : null;
    if (pin === null) return;
    if (pin.trim() !== getKioskPin()) {
      if (typeof showToast === "function") showToast("PIN 码不正确", "error");
      return;
    }
    try { sessionStorage.removeItem(KIOSK_ACTIVE_KEY); } catch (e) {}
    document.body.classList.remove("now-kiosk-mode");
    renderRecordingStudioModule();
    if (typeof showToast === "function") showToast("已切回主理人后台控制台");
  };

  window.recChangeKioskPin = async function () {
    const res = typeof uiFormSheet === "function"
      ? await uiFormSheet({
          title: "CHANGE_PIN // 修改主理人退出 PIN 码",
          confirmText: "更新 PIN 码",
          fields: [
            { name: "cur", label: "当前 PIN 码（默认 0000）", type: "password", required: true, placeholder: "输入当前 PIN 码" },
            { name: "next", label: "新的 4 位主理人 PIN 码", type: "password", required: true, placeholder: "输入新 PIN 码" }
          ]
        })
      : null;
    if (!res) return;
    if (res.cur !== getKioskPin()) {
      if (typeof showToast === "function") showToast("当前 PIN 码不正确", "error");
      return;
    }
    try { localStorage.setItem(KIOSK_PIN_KEY, res.next); } catch (e) {}
    if (typeof showToast === "function") showToast("主理人退出 PIN 码已更新", "ok");
  };

  function renderKioskApp(list) {
    if (!kioskDraft) initKioskDraft();
    const presets = getAllRecordingPresets();
    const publicList = list.filter(x => x.is_public_recipe !== false);
    const tm = calcSessionTiming(kioskDraft);

    let content = "";
    if (kioskStep === "done" && kioskLastTicket) {
      const qrSvg = typeof window.generateQrSvg === "function" ? window.generateQrSvg(`NOW:ORDER:${kioskLastTicket.id}|${kioskLastTicket.customer}`, 110) : "";
      content = `
        <div class="kiosk-ticket-box">
          <div style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);letter-spacing:0.12em;">ORDER_CONFIRMED // 录制单已送达录音室</div>
          <div style="font-family:var(--font-hud);font-size:44px;font-weight:800;color:var(--yellow);line-height:1;">${rEsc(kioskLastTicket.id)}</div>
          <div style="font-size:16px;font-weight:700;color:var(--ink);">《${rEsc(kioskLastTicket.title)}》</div>
          <div style="font-family:var(--font-mono);font-size:12px;color:var(--muted);">
            委托人：${rEsc(kioskLastTicket.customer)} · 媒介：${rEsc(kioskLastTicket.mediaLabel)} · ${kioskLastTicket.trackCount} 首 (${fmtDur(kioskLastTicket.totalSec)})
          </div>
          <div style="display:flex;justify-content:center;margin:6px 0;"><div style="background:#FFF;padding:6px;line-height:0;">${qrSvg}</div></div>
          <div style="font-size:13px;color:var(--ink);">请拍照保存取件编号，交给吧台主理人确认实机排期与付款（参考价 ¥${kioskLastTicket.fee}）。</div>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:6px;">
            <button type="button" class="btn btn-cyan" onclick="kioskGoStep('wall')">返回记忆书店墙</button>
            <button type="button" class="btn btn-primary" onclick="kioskStartFresh()">再录一盘新记忆</button>
          </div>
        </div>
      `;
    } else if (kioskStep === "wall") {
      content = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <div style="font-size:13.5px;color:var(--muted);">看看大家都在这里把哪些动漫、电影与深夜歌单录成了实体——喜欢就点个赞，或直接「复刻同款」改成你的专属版本。</div>
          <button type="button" class="btn btn-primary" onclick="kioskGoStep('preset')">从零开始挑媒介录制 →</button>
        </div>
        <div class="rec-shop-grid">
          ${publicList.map(it => {
            const t = calcSessionTiming(it);
            return `
              <div class="rec-mem-card ${mediaBarCls(it.media_id)}">
                <div class="item-head">
                  <div style="min-width:0;flex:1;">
                    <div class="sku-tag">${rEsc(t.spec.label)}</div>
                    <div class="item-title">${rEsc(it.title)}</div>
                    <div class="item-sub">BY ${rEsc(it.creator || "书店访客")} · ${rEsc(it.ip_source || it.memory_type)}</div>
                  </div>
                  <span class="badge b-purple">${rEsc(it.genre)}</span>
                </div>
                ${it.memory_story ? `<div class="rec-story-quote">${rEsc(it.memory_story)}</div>` : ""}
                <div style="font-family:var(--font-mono);font-size:11px;color:var(--muted);line-height:1.55;">
                  ${(it.tracks || []).slice(0, 4).map((tr, i) => `<div>${String(i + 1).padStart(2, "0")}. <span style="color:var(--ink);">${rEsc(tr.title)}</span> - ${rEsc(tr.artist || "")}</div>`).join("")}
                </div>
                <div class="rec-card-foot">
                  <button type="button" class="btn btn-sm" onclick="recLikeSession('${rEsc(it.id)}')">${REC_ICO.heart}赞 ${it.likes || 0}</button>
                  <button type="button" class="btn btn-sm btn-cyan" onclick="kioskCloneToOrder('${rEsc(it.id)}')">${REC_ICO.copy}复刻同款去排歌单</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;
    } else if (kioskStep === "preset") {
      content = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <div style="font-size:13.5px;color:var(--muted);">第一步：选一种你想玩的实体音乐媒介与实机风味配方，点选后进入排歌单。</div>
          <button type="button" class="btn btn-primary" onclick="kioskGoStep('order')">下一步：排歌单与留名 →</button>
        </div>
        <div class="kiosk-preset-grid">
          ${presets.map(p => {
            const spec = getMediaSpec(p.media_id);
            const blank = findMatchingBlankForMedia(p.media_id);
            const price = blank ? (Number(blank.unit_price) || 98) : 98;
            const inStock = !blank || (Number(blank.qty) || 0) > 0;
            const isSel = kioskDraft.preset_id === p.id;
            return `
              <div class="kiosk-preset-card ${isSel ? "selected" : ""}" onclick="kioskSelectPreset('${rEsc(p.id)}')">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--cyan);">${rEsc(spec.group)}</span>
                  <span style="font-family:var(--font-hud);font-size:20px;font-weight:700;color:var(--yellow);">¥${price}</span>
                </div>
                <div style="font-size:15px;font-weight:800;color:var(--ink);">${rEsc(p.name)}</div>
                <div style="font-family:var(--font-mono);font-size:11px;color:var(--muted);">${rEsc(p.tag || spec.label)} · ${spec.sides === 2 ? `A/B双面 ${Math.round(spec.totalSec/60)}分钟` : `单面 ${Math.round(spec.totalSec/60)}分钟`}</div>
                <div style="font-size:11.5px;color:#CFC8DC;margin-top:2px;">${rEsc(p.chain_label || p.recorder_label || "")}</div>
                <div style="margin-top:auto;padding-top:6px;display:flex;justify-content:space-between;align-items:center;font-family:var(--font-mono);font-size:10.5px;">
                  <span style="color:${inStock ? "var(--green)" : "var(--crimson)"};">${inStock ? "门店现货可录" : "今日介质暂缺"}</span>
                  <span style="color:${isSel ? "var(--yellow)" : "var(--cyan)"};">${isSel ? "已选中 ✓" : "选择此配方 →"}</span>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;
    } else if (kioskStep === "order") {
      content = `
        <div style="display:grid;grid-template-columns:minmax(0,1.35fr) minmax(300px,1fr);gap:14px;align-items:start;">
          <div class="rec-panel">
            <div class="rec-sec-hd">
              <span>编排你的实体歌单 (${rEsc(kioskDraft.preset_name)} · ${rEsc(tm.spec.label)})</span>
              <span class="rec-sec-code" style="color:${tm.totalOver ? "var(--crimson)" : "var(--green)"};">${fmtDur(tm.totalSec)} / ${fmtDur(tm.spec.totalSec)}</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${kioskDraft.tracks.length ? kioskDraft.tracks.map((tr, idx) => `
                <div class="rec-track-row">
                  <span class="rec-track-num">${tm.spec.sides === 2 ? `[${tr.side || "A"}]` : String(idx + 1).padStart(2, "0")}</span>
                  <div class="rec-track-main">
                    <div class="rec-track-title">${rEsc(tr.title)}</div>
                    <div class="rec-track-sub">${rEsc(tr.artist || "未知艺人")}${tr.source_work ? ` · ${rEsc(tr.source_work)}` : ""}</div>
                  </div>
                  <span class="rec-track-dur">${fmtDur(tr.dur_sec)}</span>
                  <button type="button" class="rec-mini-btn del" onclick="kioskRemoveTrack(${idx})">✕</button>
                </div>
              `).join("") : `<div class="st-empty" style="padding:20px;">还没有加入歌曲，在下方输入你想录制的歌名或动漫/电影 OST</div>`}
            </div>
            <div style="border-top:1px dashed var(--border);padding-top:10px;">
              <div class="rec-add-track-bar">
                <input id="kTrTitle" placeholder="歌曲名 (如：First Love)">
                <input id="kTrArtist" placeholder="歌手 / 乐队">
                <input id="kTrWork" placeholder="动漫 / 电影 / 剧集">
                <input id="kTrDur" placeholder="04:00" value="04:00">
                <div style="display:flex;gap:4px;">
                  ${tm.spec.sides === 2 ? `<select id="kTrSide" style="width:58px;padding:6px 4px;"><option value="A">A面</option><option value="B">B面</option></select>` : `<input type="hidden" id="kTrSide" value="A">`}
                  <button type="button" class="btn btn-sm btn-cyan" onclick="kioskAddTrack()">+ 加入</button>
                </div>
              </div>
            </div>
          </div>

          <div class="rec-panel is-yellow">
            <div class="rec-sec-hd"><span style="color:var(--yellow);">填写你的记忆卡片与取件信息</span><span class="rec-sec-code">¥${kioskDraft.order_fee}</span></div>
            <div class="rec-field"><label>给这盘实体音乐起个名字 *</label><input id="kTitle" value="${rEsc(kioskDraft.title)}" placeholder="如：2026 冬夜回家的最后一班车" onchange="kioskSetField('title', this.value)"></div>
            <div class="rec-form-2">
              <div class="rec-field"><label>你的称呼 / 留名 *</label><input id="kCustomer" value="${rEsc(kioskDraft.order_customer)}" placeholder="将印在封面上" onchange="kioskSetField('order_customer', this.value)"></div>
              <div class="rec-field"><label>联系方式 (微信/手机后4位)</label><input id="kContact" value="${rEsc(kioskDraft.order_contact)}" placeholder="方便通知取件" onchange="kioskSetField('order_contact', this.value)"></div>
            </div>
            <div class="rec-form-2">
              <div class="rec-field"><label>关联动漫 / 电影 / 剧集</label><input value="${rEsc(kioskDraft.ip_source)}" placeholder="可选" onchange="kioskSetField('ip_source', this.value)"></div>
              <div class="rec-field"><label>主要曲风</label><select onchange="kioskSetField('genre', this.value)">${REC_GENRES.map(g => `<option value="${rEsc(g)}" ${kioskDraft.genre === g ? "selected" : ""}>${rEsc(g)}</option>`).join("")}</select></div>
            </div>
            <div class="rec-field"><label>写一句属于这盘带子的记忆寄语（将印在实体封面上）</label><textarea rows="3" placeholder="写给未来的自己，或送给某个人..." onchange="kioskSetField('memory_story', this.value)">${rEsc(kioskDraft.memory_story)}</textarea></div>
            <label style="display:flex;align-items:center;gap:7px;font-size:12px;color:var(--ink);cursor:pointer;">
              <input type="checkbox" style="width:auto;" ${kioskDraft.is_public_recipe ? "checked" : ""} onchange="kioskSetField('is_public_recipe', this.checked)">
              愿意把这份歌单配方展示在「记忆音乐书店」墙上，供其他客人点赞和复刻
            </label>
            <button type="button" class="btn btn-primary" style="width:100%;min-height:42px;font-size:14px;" onclick="kioskSubmitOrder()">提交我的实体录制单 (参考价 ¥${kioskDraft.order_fee})</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="kiosk-topbar">
        <div>
          <div class="kiosk-brand-title">NOW // 记忆音乐书店 · 实体录音自助台</div>
          <div class="kiosk-brand-sub">挑一盘实体媒介，把你最难忘的动漫、电影与私人歌单录进真实物理载体</div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" class="btn btn-sm" onclick="recChangeKioskPin()" title="修改主理人退出 PIN 码">PIN</button>
          <button type="button" class="btn btn-sm btn-danger" onclick="recExitKioskMode()">主理人退出</button>
        </div>
      </div>
      ${kioskStep !== "done" ? `
        <div class="kiosk-steps">
          <button type="button" class="kiosk-step-btn ${kioskStep === "wall" ? "active" : ""}" onclick="kioskGoStep('wall')">01 // 逛记忆音乐书店墙 (${publicList.length})</button>
          <button type="button" class="kiosk-step-btn ${kioskStep === "preset" ? "active" : ""}" onclick="kioskGoStep('preset')">02 // 选物理媒介与录制配方</button>
          <button type="button" class="kiosk-step-btn ${kioskStep === "order" ? "active" : ""}" onclick="kioskGoStep('order')">03 // 排歌单 &amp; 提交录制单 (${kioskDraft.tracks.length}首)</button>
        </div>
      ` : ""}
      ${content}
    `;
  }

  window.kioskGoStep = function (step) {
    kioskStep = step;
    renderRecordingStudioModule();
  };

  window.kioskStartFresh = function () {
    initKioskDraft();
    kioskLastTicket = null;
    kioskStep = "preset";
    renderRecordingStudioModule();
  };

  window.kioskSelectPreset = function (presetId) {
    const prevTracks = kioskDraft ? kioskDraft.tracks : [];
    const prevTitle = kioskDraft ? kioskDraft.title : "";
    const prevCust = kioskDraft ? kioskDraft.order_customer : "";
    const prevStory = kioskDraft ? kioskDraft.memory_story : "";
    initKioskDraft(presetId);
    kioskDraft.tracks = prevTracks;
    kioskDraft.title = prevTitle;
    kioskDraft.order_customer = prevCust;
    kioskDraft.memory_story = prevStory;
    kioskStep = "order";
    renderRecordingStudioModule();
  };

  window.kioskCloneToOrder = function (sessId) {
    const orig = ensureRecordingSessions().find(x => x.id === sessId);
    if (!orig) return;
    orig.clones = (Number(orig.clones) || 0) + 1;
    initKioskDraft(orig.preset_id);
    kioskDraft.media_id = orig.media_id;
    kioskDraft.media_sub = orig.media_sub || "";
    kioskDraft.nr_mode = orig.nr_mode || "";
    kioskDraft.title = `${orig.title} · 我的版本`;
    kioskDraft.ip_source = orig.ip_source || "";
    kioskDraft.genre = orig.genre || REC_GENRES[0];
    kioskDraft.tracks = JSON.parse(JSON.stringify(orig.tracks || []));
    kioskStep = "order";
    if (typeof persistDB === "function") persistDB(`访客复刻配方：${orig.title}`);
    else renderRecordingStudioModule();
  };

  window.kioskSetField = function (k, v) {
    if (!kioskDraft) initKioskDraft();
    kioskDraft[k] = v;
  };

  window.kioskAddTrack = function () {
    if (!kioskDraft) initKioskDraft();
    const title = (document.getElementById("kTrTitle")?.value || "").trim();
    if (!title) { if (typeof showToast === "function") showToast("请输入歌曲名称", "warn"); return; }
    const artist = (document.getElementById("kTrArtist")?.value || "").trim();
    const work = (document.getElementById("kTrWork")?.value || "").trim();
    const durStr = (document.getElementById("kTrDur")?.value || "04:00").trim();
    const side = document.getElementById("kTrSide")?.value || "A";
    kioskDraft.tracks.push({ side, title, artist, source_work: work, dur_sec: parseDurToSec(durStr), cd_id: "" });
    renderRecordingStudioModule();
  };

  window.kioskRemoveTrack = function (idx) {
    if (!kioskDraft) return;
    kioskDraft.tracks.splice(idx, 1);
    renderRecordingStudioModule();
  };

  window.kioskSubmitOrder = function () {
    if (!kioskDraft) return;
    const title = (document.getElementById("kTitle")?.value || kioskDraft.title || "").trim();
    const customer = (document.getElementById("kCustomer")?.value || kioskDraft.order_customer || "").trim();
    const contact = (document.getElementById("kContact")?.value || kioskDraft.order_contact || "").trim();
    if (!title) { if (typeof showToast === "function") showToast("请给这盘实体音乐起个名字", "warn"); return; }
    if (!customer) { if (typeof showToast === "function") showToast("请填写你的称呼或留名", "warn"); return; }
    const list = ensureRecordingSessions();
    const newId = "REC-" + String(list.length + 1).padStart(3, "0");
    const tm = calcSessionTiming(kioskDraft);
    const newSess = {
      id: newId,
      title,
      creator: customer,
      order_customer: customer,
      order_contact: contact,
      order_due_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      order_fee: Number(kioskDraft.order_fee) || 98,
      order_deposit: 0,
      blank_id: kioskDraft.blank_id || "",
      blank_deducted: false,
      preset_id: kioskDraft.preset_id || "",
      memory_type: kioskDraft.memory_type || REC_MEMORY_TYPES[0],
      ip_source: kioskDraft.ip_source || "",
      genre: kioskDraft.genre || REC_GENRES[0],
      mood_tags: "门店自助点录",
      memory_story: kioskDraft.memory_story || "",
      media_id: kioskDraft.media_id,
      media_sub: kioskDraft.media_sub,
      nr_mode: kioskDraft.nr_mode,
      blank_media_model: kioskDraft.blank_media_model,
      rec_level_note: kioskDraft.rec_level_note,
      status: "策划排轨中",
      is_public_recipe: !!kioskDraft.is_public_recipe,
      recorder_sku: kioskDraft.recorder_sku,
      recorder_label: kioskDraft.recorder_label,
      source_sku: kioskDraft.source_sku,
      source_label: kioskDraft.source_label,
      chain_id: "",
      chain_label: kioskDraft.chain_label,
      digital_fmt: kioskDraft.digital_fmt,
      digital_ref: "",
      likes: 0,
      clones: 0,
      backups: 0,
      created_at: new Date().toISOString().slice(0, 10),
      _updated_at: Date.now(),
      tracks: JSON.parse(JSON.stringify(kioskDraft.tracks || []))
    };
    list.unshift(newSess);
    recActiveId = newId;
    kioskLastTicket = {
      id: newId,
      title,
      customer,
      mediaLabel: tm.spec.label,
      trackCount: newSess.tracks.length,
      totalSec: tm.totalSec,
      fee: newSess.order_fee
    };
    kioskStep = "done";
    if (typeof persistDB === "function") persistDB(`门店前台新工单 ${newId}（${customer}）`);
    else renderRecordingStudioModule();
  };

  window.recOnShopFilter = function (k, v) {
    recShopFilters[k] = v;
    renderRecordingStudioModule();
    if (k === "search") {
      const inp = document.getElementById("recShopSearch");
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  };

  window.recResetShopFilters = function () {
    recShopFilters = { search: "", mediaGroup: "", memoryType: "", genre: "", sort: "hot_desc" };
    renderRecordingStudioModule();
  };

  window.recJumpShopFilter = function (field, val) {
    recSubTab = "bookstore";
    recShopFilters = { search: "", mediaGroup: "", memoryType: "", genre: "", sort: "hot_desc" };
    recShopFilters[field] = val;
    renderRecordingStudioModule();
  };
})();
