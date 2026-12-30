// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: green; icon-glyph: clock;
// 作者：奇妙的和谐
// BariStore 到期小组件 · 单版：只报最早到期
// 数据由快捷指令把 `baristore expiry --json` 的结果传进来保存；
// 小组件只读本地保存的到期时间，不联网、不跑命令。
// 只有点中间数字才跳快捷指令一键续签，其余区域点按无反应，防误触；
// 快捷指令名默认「自动续签」，可在小组件参数里改名覆盖（旧参数「全部刷新」自动改走「自动续签」）。
// 倒计时规则：不足 24 小时显示时分，≥1 天显示天数（四舍五入，与 BariStore 页面一致）。

const DATA_FILE = "baristore-expiry.json";
const DEFAULT_TAP_SHORTCUT = "自动续签";
const WEEK_SECONDS = 7 * 86400;

function managers() {
  const list = [];
  try { list.push(FileManager.iCloud()); } catch (e) {}
  try { list.push(FileManager.local()); } catch (e) {}
  return list;
}

function parseApps(input) {
  if (!input) return null;
  let value = input;
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return null;
    const start = text.indexOf("[");
    const end = text.lastIndexOf("]");
    if (start < 0 || end <= start) return null;
    try { value = JSON.parse(text.slice(start, end + 1)); } catch (e) { return null; }
  }
  if (value && !Array.isArray(value) && Array.isArray(value.apps)) value = value.apps;
  if (!Array.isArray(value)) return null;
  const apps = value
    .filter(a => a && Number(a.expires) > 0)
    .map(a => ({
      name: String(a.name || a.bundle_id || "App"),
      bundle_id: String(a.bundle_id || ""),
      device: String(a.device || ""),
      expires: Number(a.expires)
    }))
    .sort((a, b) => a.expires - b.expires);
  return apps;
}

function saveApps(apps) {
  const payload = JSON.stringify({ syncedAt: Date.now(), apps: apps });
  let saved = false;
  for (const fm of managers()) {
    try {
      fm.writeString(fm.joinPath(fm.documentsDirectory(), DATA_FILE), payload);
      saved = true;
    } catch (e) {}
  }
  return saved;
}

async function loadData() {
  let best = null;
  for (const fm of managers()) {
    try {
      const path = fm.joinPath(fm.documentsDirectory(), DATA_FILE);
      if (!fm.fileExists(path)) continue;
      try { await fm.downloadFileFromiCloud(path); } catch (e) {}
      const parsed = JSON.parse(fm.readString(path));
      const apps = parseApps(parsed);
      if (!apps) continue;
      const syncedAt = Number(parsed.syncedAt) || 0;
      if (!best || syncedAt > best.syncedAt) best = { syncedAt: syncedAt, apps: apps };
    } catch (e) {}
  }
  return best;
}

function secondsLeft(expires) {
  return expires - Math.floor(Date.now() / 1000);
}

function pad2(n) {
  return (n < 10 ? "0" : "") + n;
}

// 不足 24 小时：18时24分；≥1 天：天数四舍五入，与 BariStore 页面一致
function fmtShort(expires) {
  const s = secondsLeft(expires);
  if (s <= 0) return "已到期";
  if (s < 86400) return Math.floor(s / 3600) + ":" + pad2(Math.floor((s % 3600) / 60));
  return Math.round(s / 86400) + "天";
}

function fmtFull(expires) {
  const s = secondsLeft(expires);
  if (s <= 0) return "已到期";
  if (s < 86400) return Math.floor(s / 3600) + "小时" + pad2(Math.floor((s % 3600) / 60)) + "分";
  return Math.round(s / 86400) + "天";
}

function addText(parent, text, size, color, bold) {
  const t = parent.addText(text);
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.65;
  return t;
}

function buildWidget(data) {
  const family = config.widgetFamily || "small";
  const w = new ListWidget();
  const rawTapName = String(args.widgetParameter || "").trim();
  const tapName = (!rawTapName || rawTapName === "全部刷新") ? DEFAULT_TAP_SHORTCUT : rawTapName;
  const refreshURL = "shortcuts://run-shortcut?name=" + encodeURIComponent(tapName);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  const apps = data ? data.apps : [];
  const first = apps[0];

  if (family === "accessoryInline") {
    w.addAccessoryWidgetBackground = false;
    addText(w, first ? "BariStore 还剩 " + fmtFull(first.expires) : "BariStore 未同步", 12, Color.white(), false);
    return w;
  }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    if (!first) addText(w, "未同步", 11, Color.white(), true).centerAlignText();
    else if (secondsLeft(first.expires) < 86400 && secondsLeft(first.expires) > 0) {
      addText(w, fmtShort(first.expires), 13, Color.white(), true).centerAlignText();
      addText(w, "后到期", 9, Color.white(), false).centerAlignText();
    } else addText(w, fmtShort(first.expires), 20, Color.white(), true).centerAlignText();
    return w;
  }
  if (family === "accessoryRectangular") {
    w.addAccessoryWidgetBackground = true;
    if (!first) {
      addText(w, "BariStore 未同步", 13, Color.white(), true);
      addText(w, "运行同步快捷指令", 11, Color.white(), false);
    } else {
      addText(w, first.name, 13, Color.white(), true);
      addText(w, "还剩 " + fmtFull(first.expires), 15, Color.white(), true);
    }
    return w;
  }

  const dyn = (lh, la, dh, da) => Color.dynamic(new Color(lh, la), new Color(dh, da));
  const C = {
    grad: [dyn("#EEF3EE", 1, "#1C1E20", 1), dyn("#EEF3EE", 1, "#1C1E20", 1), dyn("#EEF3EE", 1, "#1C1E20", 1), dyn("#EEF3EE", 1, "#1C1E20", 1)],
    text: dyn("#14202B", 1, "#F5F6F8", 1),
    invText: dyn("#FFFFFF", 1, "#101216", 1),
    sub: dyn("#14202B", 0.55, "#F5F6F8", 0.56),
    chip: dyn("#FFFFFF", 0.55, "#FFFFFF", 0.11),
    edge: dyn("#FFFFFF", 0.75, "#FFFFFF", 0.38),
    btnBg: dyn("#FFFFFF", 0.75, "#FFFFFF", 0.13),
    fill: dyn("#14202B", 0.88, "#F5F6F8", 0.88)
  };
  const gradient = new LinearGradient();
  gradient.colors = C.grad;
  gradient.locations = [0, 0.45, 0.78, 1];
  gradient.startPoint = new Point(0, 0);
  gradient.endPoint = new Point(1, 1);
  w.backgroundGradient = gradient;

  const small = family === "small";
  const large = family === "large" || family === "extraLarge";
  w.setPadding(small || large ? 12 : 0, small || large ? 12 : 0, small || large ? 12 : 0, small || large ? 12 : 0);

  function addRefreshButton(parent, withLabel, darkBtn) {
    const btn = parent.addStack();
    btn.url = refreshURL;
    btn.backgroundColor = darkBtn ? dyn("#14202B",1,"#F5F6F8",1) : C.btnBg;
    btn.borderWidth = 1;
    btn.borderColor = C.edge;
    btn.cornerRadius = 99;
    btn.centerAlignContent();
    let sym = null;
    try { sym = SFSymbol.named("arrow.clockwise"); } catch (e) {}
    function addRefreshIcon(size) {
      if (sym) {
        sym.applyFont(Font.boldSystemFont(size));
        const img = btn.addImage(sym.image);
        img.imageSize = new Size(size, size);
        img.tintColor = darkBtn ? C.invText : C.text;
      } else addText(btn, "↻", size + 1, darkBtn ? C.invText : C.text, true);
    }
    if (false) {
      btn.setPadding(3, 10, 3, 10);
      addRefreshIcon(12);
      btn.addSpacer(4);
      addText(btn, "刷新", 13, darkBtn ? C.invText : C.text, true);
    } else {
      btn.size = new Size(26, 26);
      btn.addSpacer();
      addRefreshIcon(14);
      btn.addSpacer();
    }
    return btn;
  }

  if (!first) {
    w.addSpacer();
    addText(w, "还没同步", 18, C.text, true).centerAlignText();
    w.addSpacer(3);
    addText(w, "先运行一次 BariStore到期同步", 12, C.sub, false).centerAlignText();
    w.addSpacer(10);
    const btnRow = w.addStack();
    btnRow.addSpacer(); addRefreshButton(btnRow, true, true); btnRow.addSpacer();
    w.addSpacer();
    return w;
  }

  const s = secondsLeft(first.expires);
  const ratio = s >= 6.5 * 86400 ? 1 : Math.max(0, Math.min(1, s / WEEK_SECONDS));
  const rest = Math.max(0, apps.length - 1);
  const within1d = apps.filter(a => secondsLeft(a.expires) > 0 && secondsLeft(a.expires) < 86400).length;
  // 状态圆点：绿 >1天，黄 ≤1天，红 <1天/已到期
  const dotColor = s <= 0 || s < 86400 ? new Color("#FF453A") : s <= 2 * 86400 ? new Color("#FFD60A") : new Color("#30D158");
  function addDot(parent, size) {
    const d = parent.addStack();
    d.size = new Size(size, size);
    d.cornerRadius = size / 2;
    d.backgroundColor = dotColor;
    return d;
  }
  // 下次自动续签：周一/周四 05:50
  function nextRefresh() {
    const now = new Date();
    for (let i = 0; i < 8; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 5, 50, 0);
      if ((d.getDay() === 1 || d.getDay() === 4) && d > now)
        return (d.getDay() === 1 ? "周一" : "周四") + " 05:50";
    }
    return "周一 05:50";
  }
  function addBar(parent, width) {
    const row = parent.addStack();
    row.centerAlignContent();
    row.addSpacer();
    const track = row.addStack();
    track.size = new Size(width, 6);
    track.backgroundColor = C.chip;
    track.cornerRadius = 3;
    if (ratio > 0) {
      const fill = track.addStack();
      fill.size = new Size(Math.max(6, Math.round(width * ratio)), 6);
      fill.backgroundColor = C.fill;
      fill.cornerRadius = 3;
    }
    row.addSpacer();
  }
  function infoRow(parent, label, value, dot) {
    const row = parent.addStack();
    row.centerAlignContent();
    addText(row, label, 12, C.sub, false);
    row.addSpacer();
    if (dot) addDot(row, 10);
    else addText(row, value, 12, C.text, true);
  }

  const darkMode = false;
  const mBg = "#EAF4EC";
  const mText = dyn("#1E2B24", 1, "#FFFFFF", 1);
  const mSub = dyn("#1E2B24", 0.55, "#FFFFFF", 0.62);
  const mLine = dyn("#1E2B24", 0.18, "#FFFFFF", 0.35);
  function ringImage() {
    const dc = new DrawContext();
    dc.size = new Size(384, 384);
    dc.opaque = false;
    dc.respectScreenScale = true;
    const cx = 192, cy = 192, rr = 178;
    const isDark = Device.isUsingDarkAppearance();
    dc.setFillColor(isDark ? new Color("#FFFFFF", 0.12) : new Color("#16301F", 0.10));
    for (let k = 0; k < 180; k++) {
      const a = k / 180 * Math.PI * 2;
      dc.fillEllipse(new Rect(cx + (rr - 17) * Math.cos(a) - 17, cy + (rr - 17) * Math.sin(a) - 17, 34, 34));
    }
    if (ratio > 0) {
      const steps = Math.max(2, Math.round(ratio * 180));
      for (let k = 0; k <= steps; k++) {
        const t0 = ratio * k / steps;
        const a = -Math.PI / 2 + t0 * Math.PI * 2;
        const base = s > 2 * 86400 ? [46,204,64] : s > 86400 ? [255,204,0] : s > 0 ? [255,149,0] : [255,59,48];
        const mix = s >= 6.5 * 86400 ? 1 : 0.68 + 0.32 * t0;
        const rgb = base.map(v => Math.round(Math.min(255, v * mix + (s >= 6.5 * 86400 ? 0 : 28 * t0))));
        dc.setFillColor(new Color("#" + rgb.map(v => v.toString(16).padStart(2, "0")).join(""), 1));
        const midR = rr - 17;
        dc.fillEllipse(new Rect(cx + midR * Math.cos(a) - 17, cy + midR * Math.sin(a) - 17, 34, 34));
      }
    }
    return dc.getImage();
  }
  function ringStack(parent, size) {
    const st = parent.addStack();
    st.size = new Size(size, size);
    st.backgroundImage = ringImage();
    st.layoutVertically();
    function noop(parent, w, h) {
      const b = parent.addStack();
      b.size = new Size(w, h);
      try { b.setAction("", { id: "noop" }); } catch (e) {}
      return b;
    }
    const midH = Math.round(size * 0.44);
    const topH = Math.round((size - midH) / 2);
    const numW = Math.round(size * (s < 86400 && s > 0 ? 0.8 : 0.36));
    const sideW = Math.round((size - numW) / 2);
    noop(st, size, topH);
    const midRow = st.addStack();
    noop(midRow, sideW, midH);
    const numBox = midRow.addStack();
    numBox.size = new Size(numW, midH);
    numBox.url = refreshURL;
    numBox.centerAlignContent();
    numBox.addSpacer();
    addText(numBox, s < 86400 && s > 0 ? fmtShort(first.expires) : String(Math.max(0, Math.round(s / 86400))), Math.round(size * (s < 86400 && s > 0 ? 0.28 : 0.50)), mText, true);
    numBox.addSpacer();
    noop(midRow, size - sideW - numW, midH);
    const botBox = noop(st, size, size - topH - midH);
    botBox.addSpacer();
    addText(botBox, s <= 0 ? "已到期" : s < 86400 ? "后到期" : "剩余天数", Math.round(size * 0.08), mSub, false);
    botBox.addSpacer();
    return st;
  }
  function refreshPill(parent) {
    const row = parent.addStack();
    row.addSpacer();
    const rbtn = row.addStack();
    rbtn.url = refreshURL;
    rbtn.backgroundColor = dyn("#2ECC40", 1, "#2ECC40", 1);
    rbtn.cornerRadius = 99;
    rbtn.centerAlignContent();
    rbtn.setPadding(7, 7, 7, 7);
    let rsym = null;
    try { rsym = SFSymbol.named("arrow.clockwise"); } catch (e) {}
    if (rsym) {
      rsym.applyFont(Font.boldSystemFont(12));
      const rimg = rbtn.addImage(rsym.image);
      rimg.imageSize = new Size(16, 16);
      rimg.tintColor = dyn("#FFFFFF", 1, "#FFFFFF", 1);
    }
    row.addSpacer();
  }
  function infoBlock(parent, width) {
    function centered(text, size, color, bold) {
      const row = parent.addStack();
      row.addSpacer();
      addText(row, text, size, color, bold);
      row.addSpacer();
    }
    centered("最早到期", 12, mSub, true);
    parent.addSpacer(4);
    centered(first.name, 17, mText, true);
    parent.addSpacer(8);
    const lineRow = parent.addStack();
    lineRow.addSpacer();
    const line = lineRow.addStack();
    line.size = new Size(Math.min(width, 130), 1);
    line.backgroundColor = mLine;
    lineRow.addSpacer();
    parent.addSpacer(20);
    centered("下次续签", 12, mSub, true);
    parent.addSpacer(2);
    centered(nextRefresh(), 18, mText, true);
  }
  w.setPadding(0, 0, 0, 0);
  const tray = w.addStack();
  tray.backgroundColor = new Color("#000000", 0);
  tray.centerAlignContent();
  if (small) {
    tray.layoutVertically();
    tray.setPadding(10, 8, 10, 8);
    const ringRow = tray.addStack();
    ringRow.addSpacer();
    ringStack(ringRow, 104);
    ringRow.addSpacer();
  } else if (large) {
    tray.layoutVertically();
    tray.setPadding(16, 20, 16, 20);
    const ringRow = tray.addStack();
    ringRow.addSpacer();
    ringStack(ringRow, 170);
    ringRow.addSpacer();
    tray.addSpacer(14);
    infoBlock(tray, 300);
  } else {
    tray.setPadding(0, 0, 0, 0);
    function card() {
      const c = tray.addStack();
      c.size = new Size(178, 170);
      c.layoutVertically();
      c.backgroundColor = dyn("#FFFFFF", 0, "#FFFFFF", 0);
      c.borderWidth = 0;
      c.borderColor = dyn("#FFFFFF", 0.85, "#FFFFFF", 0.38);
      c.cornerRadius = 0;
      return c;
    }
    const left = card();
    left.setPadding(0, 0, 0, 0);
    function noopBox(parent, w, h) {
      const b = parent.addStack();
      b.size = new Size(w, h);
      try { b.setAction("", { id: "noop" }); } catch (e) {}
      return b;
    }
    noopBox(left, 178, 21);
    const ringRow = left.addStack();
    noopBox(ringRow, 25, 128);
    ringStack(ringRow, 128);
    noopBox(ringRow, 25, 128);
    noopBox(left, 178, 21);
    tray.addSpacer(3);
    const divWrap = tray.addStack();
    divWrap.size = new Size(1, 170);
    divWrap.layoutVertically();
    divWrap.addSpacer(20);
    const divLine = divWrap.addStack();
    divLine.size = new Size(1, 130);
    divLine.backgroundColor = dyn("#1E2B24", 0.25, "#FFFFFF", 0.6);
    divWrap.addSpacer(20);
    tray.addSpacer(3);
    const right = card();
    try { right.setAction("", { id: "noop" }); } catch (e) {}
    right.setPadding(14, 14, 14, 14);
    right.addSpacer();
    function rCenter(text, size, color, bold) {
      const row = right.addStack();
      row.addSpacer(17);
      addText(row, text, size, color, bold);
      row.addSpacer();
    }
    rCenter("最早到期", 12, mSub, true);
    right.addSpacer(6);
    const nameRow = right.addStack();
    nameRow.centerAlignContent();
    const dot = nameRow.addStack();
    dot.size = new Size(10, 10);
    dot.cornerRadius = 5;
    dot.backgroundColor = new Color(s > 2 * 86400 ? "#2ECC40" : s > 86400 ? "#FFCC00" : "#FF9500", 1);
    nameRow.addSpacer(7);
    addText(nameRow, first.name, 17, mText, true);
    nameRow.addSpacer();
    right.addSpacer(12);
    const lineRow = right.addStack();
    lineRow.addSpacer(17);
    const line = lineRow.addStack();
    line.size = new Size(112, 1);
    line.backgroundColor = mLine;
    lineRow.addSpacer();
    right.addSpacer(12);
    rCenter("下次续签", 12, mSub, true);
    right.addSpacer(4);
    rCenter(nextRefresh(), 20, mText, true);
    right.addSpacer();
  }
  return w;
}
const inputApps = parseApps(args.shortcutParameter) ||
  parseApps(args.plainTexts && args.plainTexts.length ? args.plainTexts[0] : null);

if (inputApps) {
  const saved = saveApps(inputApps);
  Script.setShortcutOutput(saved ? "BariStore 到期已同步，共 " + inputApps.length + " 个 App" : "同步失败");
} else {
  const data = await loadData();
  const widget = buildWidget(data);
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    Script.setWidget(widget);
  } else {
    await widget.presentMedium();
  }
}

Script.complete();
