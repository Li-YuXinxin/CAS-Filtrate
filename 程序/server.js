const http = require("http"),
  fs = require("fs"),
  path = require("path"),
  os = require("os"),
  { spawn, spawnSync } = require("child_process"),
  { gameState } = require("./gamecheck"),
  { resolveModsPath } = require("./mods_path"),
  { findS4SDll, resolveDllFromChoice } = require("./bodytype_bridge"),
  namefix = require("./namefix"),
  APP_DIR = __dirname,
  ROOT_DIR = path.dirname(APP_DIR),
  TOOL_DIR = APP_DIR,
  UI_DIR = path.join(ROOT_DIR, "ui"),
  CFG_FILE = path.join(APP_DIR, "\u754C\u9762\u914D\u7F6E.json"),
  BACKUP_DIR = path.join(ROOT_DIR, "\u5907\u4EFD"),
  LOG_DIR = path.join(ROOT_DIR, "\u8F93\u51FA"),
  SKIP_PATTERN = /^(备份|backup|bak|旧版|old|_backup)$/i,
  APP_TAG = "cas-filter",
  PORT_FIRST = 7317,
  PORT_LAST = 7336,
  STARTED_AT = Date.now();
let activePort = 0;
function loadCfg() {
  try {
    return JSON.parse(fs.readFileSync(CFG_FILE, "utf8"));
  } catch {
    return {};
  }
}
function saveCfg(n) {
  const e = Object.assign(loadCfg(), n);
  try {
    fs.writeFileSync(CFG_FILE, JSON.stringify(e, null, 2), "utf8");
  } catch {}
  return e;
}
function cleanupOldTempDirs() {
  const ttl = 864e5,
    now = Date.now(),
    bases = [os.tmpdir(), path.join(ROOT_DIR, "\u8F93\u51FA")];
  for (const base of bases) {
    let names = [];
    try {
      names = fs.readdirSync(base);
    } catch {
      continue;
    }
    for (const name of names) {
      const isTmp = /^cas_(bodytype|panel)_[A-Za-z0-9]{6}$/.test(name),
        isStage =
          base !== os.tmpdir() &&
          /^\u5F85\u5199\u5165_[A-Za-z0-9]{6}$/.test(name);
      if (!isTmp && !isStage) continue;
      const p = path.join(base, name);
      try {
        const st = fs.statSync(p);
        st.isDirectory() &&
          now - st.mtimeMs > ttl &&
          fs.rmSync(p, {
            recursive: !0,
            force: !0,
            maxRetries: 3,
            retryDelay: 100,
          });
      } catch {}
    }
  }
}
const json = (n, e, o = 200) => {
  const s = Buffer.from(JSON.stringify(e), "utf8");
  (n.writeHead(o, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": s.length,
    "Cache-Control": "no-store",
  }),
    n.end(s));
};
function simsDocBases() {
  const n = os.homedir(),
    e = [],
    o = (s) => {
      const t = String(s || "")
        .trim()
        .replace(/[\\/]+$/, "");
      t && (e.some((r) => r.toLowerCase() === t.toLowerCase()) || e.push(t));
    };
  if (!simsDocBases.real) {
    let s = "";
    try {
      const t = spawnSync(
        "powershell",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "[Environment]::GetFolderPath('MyDocuments')",
        ],
        { encoding: "utf8", windowsHide: !0, timeout: 3e3 },
      );
      s = String((t && t.stdout) || "").trim();
    } catch {}
    simsDocBases.real = s || "-";
  }
  simsDocBases.real && simsDocBases.real !== "-" && o(simsDocBases.real);
  for (const s of [
    path.join(n, "Documents"),
    path.join(n, "\u6587\u6863"),
    path.join(n, "OneDrive", "Documents"),
    path.join(n, "OneDrive", "\u6587\u6863"),
  ])
    o(s);
  for (const s of ["C", "D", "E", "F", "G", "H"]) {
    try {
      if (!fs.existsSync(s + ":\\")) continue;
    } catch {
      continue;
    }
    for (const t of ["\u6587\u6863", "Documents"])
      (o(path.join(s + ":\\", t)), o(path.join(s + ":\\", "OneDrive", t)));
    o(s + ":\\");
  }
  return e;
}
function simsModsCandidates() {
  const n = [],
    e = new Set(),
    o = (s) => {
      try {
        if (!s || !fs.existsSync(s) || !fs.statSync(s).isDirectory()) return;
        const t = s.toLowerCase();
        if (e.has(t)) return;
        (e.add(t), n.push(s));
      } catch {}
    };
  for (const s of simsDocBases()) {
    for (const t of ["Electronic Arts", ""]) {
      const r = t ? path.join(s, t, "The Sims 4") : path.join(s, "The Sims 4");
      o(path.join(r, "Mods"));
    }
    o(path.join(s, "Mods"));
  }
  return n;
}
function detectMods() {
  const n = [];
  let e = {};
  try {
    e = loadCfg();
  } catch {}
  try {
    e.lastMods &&
      fs.existsSync(e.lastMods) &&
      fs.statSync(e.lastMods).isDirectory() &&
      n.push(e.lastMods);
  } catch {}
  for (const o of simsModsCandidates())
    n.some((s) => s.toLowerCase() === o.toLowerCase()) || n.push(o);
  return n;
}
function gameVersionOf(n) {
  try {
    const e = path.join(path.dirname(n), "GameVersion.txt");
    return (
      fs
        .readFileSync(e, "utf8")
        .replace(/\u0000/g, "")
        .trim()
        .split(/\r?\n/)[0] || ""
    ).trim();
  } catch {
    return "";
  }
}
function isDirEnt(n, e) {
  try {
    if (e.isDirectory()) return !0;
    if (e.isSymbolicLink())
      return fs.statSync(path.join(n, e.name)).isDirectory();
  } catch {}
  return !1;
}
function quickStat(n, e = 0) {
  let o = 0,
    s = 0,
    t = [];
  try {
    t = fs.readdirSync(n, { withFileTypes: !0 });
  } catch {
    return { pkgs: 0, subs: 0, err: !0 };
  }
  for (const r of t)
    if (r.isFile() && r.name.toLowerCase().endsWith(".package")) o++;
    else if (isDirEnt(n, r) && e < 3) {
      if (SKIP_PATTERN.test(r.name)) continue;
      s++;
      const i = quickStat(path.join(n, r.name), e + 1);
      o += i.pkgs;
    }
  return { pkgs: o, subs: s };
}
function linkOf(n, e) {
  try {
    if (e.isSymbolicLink()) return fs.realpathSync(path.join(n, e.name));
  } catch {}
  return null;
}
function looseCount(n) {
  try {
    return fs
      .readdirSync(n, { withFileTypes: !0 })
      .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".package"))
      .length;
  } catch {
    return 0;
  }
}
function listRoots(n) {
  const e = [];
  let o = [];
  try {
    o = fs.readdirSync(n, { withFileTypes: !0 });
  } catch (t) {
    return {
      ok: !1,
      msg: "\u8BFB\u4E0D\u5230\u8FD9\u4E2A\u6587\u4EF6\u5939\uFF1A" + t.message,
    };
  }
  for (const t of o) {
    if (!isDirEnt(n, t)) continue;
    if (SKIP_PATTERN.test(t.name)) {
      e.push({
        name: t.name,
        kind: "skip",
        tag: "\u5907\u4EFD\u5939 \xB7 \u81EA\u52A8\u8DF3\u8FC7",
      });
      continue;
    }
    const r = quickStat(path.join(n, t.name)),
      i = path.join(n, t.name);
    e.push({
      name: t.name,
      path: i,
      pkgs: r.pkgs,
      subs: r.subs,
      loose: looseCount(i),
      link: linkOf(n, t),
      tag:
        r.pkgs === 0
          ? "\u6CA1\u6709 package"
          : r.subs > 1
            ? `\u542B\u5B50\u6587\u4EF6\u5939 ${r.subs} \u9879`
            : `\u5DF2\u626B\u5230 ${r.pkgs} \u4E2A\u5305`,
      kind: r.pkgs === 0 ? "empty" : "ok",
    });
  }
  const s = o.filter(
    (t) => t.isFile() && t.name.toLowerCase().endsWith(".package"),
  ).length;
  return (
    s &&
      e.push({
        name: "(\u6839\u76EE\u5F55\u6563\u5305)",
        path: n,
        pkgs: s,
        kind: "loose",
        tag: `${s} \u4E2A\u6563\u5305`,
      }),
    e.sort((t, r) => (r.pkgs || 0) - (t.pkgs || 0)),
    { ok: !0, root: n, items: e }
  );
}
function pickFolder(n = "\u9009\u62E9\u6587\u4EF6\u5939", e = "") {
  const o = path.join(os.tmpdir(), "cas_pick_ui.ps1"),
    s = path.join(os.tmpdir(), "cas_pick_ui_out.txt");
  try {
    fs.unlinkSync(s);
  } catch {}
  const t = `
Add-Type -AssemblyName System.Windows.Forms | Out-Null
Add-Type -AssemblyName System.Drawing | Out-Null
[System.Windows.Forms.Application]::EnableVisualStyles()
# \u7528\u4E00\u4E2A\u7F6E\u9876\u7684\u9690\u5F62 owner \u7A97\u53E3\uFF0C\u4FDD\u8BC1\u9009\u62E9\u6846\u5F39\u5728\u6700\u524D\u9762\uFF08\u4E0D\u7136\u4F1A\u88AB\u754C\u9762\u7A97\u53E3\u76D6\u4F4F\uFF09
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$owner.Location = New-Object System.Drawing.Point(-4000, -4000)
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show()
try {
  $d = New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description = ${JSON.stringify(n)}
  $d.ShowNewFolderButton = $true
  ${e ? `try { if (${JSON.stringify(e)} -and (Test-Path -LiteralPath ${JSON.stringify(e)})) { $d.SelectedPath = ${JSON.stringify(e)} } } catch {}` : ""}
  if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
    [System.IO.File]::WriteAllText(${JSON.stringify(s)}, $d.SelectedPath, (New-Object System.Text.UTF8Encoding($false)))
  }
} finally {
  $owner.Close()
}
`;
  try {
    fs.writeFileSync(o, "\uFEFF" + t, "utf8");
  } catch {}
  const r = spawnSync(
    "powershell",
    ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", o],
    { windowsHide: !1, timeout: 18e4 },
  );
  try {
    const i = fs.readFileSync(s, "utf8").trim();
    if (i) return { ok: !0, path: i };
  } catch {}
  return { ok: !1, canceled: !0 };
}
function resolveS4S() {
  const cfg = loadCfg();
  const manual = String(cfg.s4sDll || "").trim();
  let appPath = "",
    dllPath = "",
    manualOk = !1;
  if (manual && fs.existsSync(manual)) {
    const dll = resolveDllFromChoice(manual);
    if (dll) {
      appPath = fs.statSync(manual).isDirectory()
        ? manual
        : path.dirname(manual);
      dllPath = dll;
      manualOk = true;
    }
  }
  let auto = "";
  if (!dllPath) {
    auto = findS4SDll();
    dllPath = auto || "";
  }
  return {
    path: dllPath,
    appPath,
    manual: manualOk,
    auto: !!auto,
    available: !!dllPath,
  };
}
function pickS4SDll(init = "") {
  const o = path.join(os.tmpdir(), "cas_pick_s4s.ps1"),
    s = path.join(os.tmpdir(), "cas_pick_s4s_out.txt");
  try {
    fs.unlinkSync(s);
  } catch {}
  const start =
    init && fs.existsSync(init)
      ? fs.statSync(init).isDirectory()
        ? init
        : path.dirname(init)
      : "";
  const t = `
Add-Type -AssemblyName System.Windows.Forms | Out-Null
Add-Type -AssemblyName System.Drawing | Out-Null
[System.Windows.Forms.Application]::EnableVisualStyles()
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$owner.Location = New-Object System.Drawing.Point(-4000, -4000)
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show()
try {
  $d = New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description = "选择 Sims4Studio 文件夹（里面含 S4Studio.dll）"
  $d.ShowNewFolderButton = $false
  # 文件夹选择不需要 FileName
  ${start ? `try { $d.SelectedPath = ${JSON.stringify(start)} } catch {}` : ""}
  if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
    [System.IO.File]::WriteAllText(${JSON.stringify(s)}, $d.SelectedPath, (New-Object System.Text.UTF8Encoding($false)))
  }
} finally {
  $owner.Close()
}
`;
  try {
    fs.writeFileSync(o, "\uFEFF" + t, "utf8");
  } catch {}
  const r = spawnSync(
    "powershell",
    ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", o],
    { windowsHide: !1, timeout: 18e4 },
  );
  try {
    const i = fs.readFileSync(s, "utf8").trim();
    if (
      i &&
      fs.existsSync(i) &&
      (fs.statSync(i).isFile() || fs.statSync(i).isDirectory())
    )
      return { ok: !0, path: i };
  } catch {}
  return { ok: !1, canceled: !0 };
}
function openInExplorer(n) {
  try {
    const p = String(n || "");
    if (p && fs.existsSync(p) && fs.statSync(p).isFile() && /\.txt$/i.test(p)) {
      try {
        const b = fs.readFileSync(p);
        if (!(b.length >= 3 && b[0] === 239 && b[1] === 187 && b[2] === 191))
          fs.writeFileSync(p, "\uFEFF" + b.toString("utf8"), "utf8");
      } catch {}
      return (
        spawn("notepad.exe", [p], { detached: !0, stdio: "ignore" }).unref(),
        !0
      );
    }
    return (
      spawn("explorer.exe", [n], { detached: !0, stdio: "ignore" }).unref(),
      !0
    );
  } catch {
    return !1;
  }
}
let scanState = {
    running: !1,
    code: null,
    startedAt: 0,
    finishedAt: 0,
    roots: [],
    mods: "",
    totalAuthors: 0,
    doneAuthors: 0,
    totalPkgs: 0,
    log: [],
    report: "",
    packs: [],
  },
  scanChild = null,
  sseClients = new Set(),
  uiSeen = !1,
  uiCloseTimer = null;
function emit(n, e) {
  const o = `event: ${n}
data: ${JSON.stringify(e)}

`;
  for (const s of sseClients)
    try {
      s.write(o);
    } catch {}
}
function classify(n) {
  if (/不含 CAS 部件|已跳过/.test(n)) return "warn";
  return /^\s*(❌|⚠|✗)/.test(n)
    ? "err"
    : /^\s*(✓|✅)/.test(n)
      ? "ok"
      : /^\s*·/.test(n)
        ? "warn"
        : /^\[\d+\/\d+\]/.test(n)
          ? "step"
          : "";
}
function pushLog(n) {
  if (typeof n === "string" && n.startsWith("@@")) {
    let m = n.match(/^@@TOTAL\s+pkgs=(\d+)/);
    if (m) {
      scanState.totalPkgs = Number(m[1]);
      return;
    }
    m = n.match(/^@@PROG\s+(scan|data|panel)\s+(\d+)\s+(.*)$/);
    if (m) {
      emit("progress", {
        phase: m[1],
        pct: Math.max(0, Math.min(100, Number(m[2]))),
        label: m[3].trim(),
        total: scanState.totalPkgs || 0,
      });
      return;
    }
    return;
  }
  const e = { t: Date.now(), text: n, cls: classify(n) };
  (scanState.log.push(e),
    scanState.log.length > 3e3 && scanState.log.splice(0, 500),
    emit("log", e));
  const rp = n.match(/\u626B\u63CF\u62A5\u544A[：:]\s*(.+)$/);
  rp && (scanState.report = rp[1].trim());
  const o = n.match(/^\[(\d+)\/(\d+)\]/);
  o &&
    ((scanState.doneAuthors = Number(o[1])),
    (scanState.totalAuthors = Number(o[2])),
    emit("progress", {
      done: Number(o[1]),
      total: Number(o[2]),
      pct: Math.round((Number(o[1]) / Number(o[2])) * 100),
    }));
  const s = n.match(/^\[(\d+)\/(\d+)\]\s*(?:【(.+?)】)?/);
  (s &&
    s[3] &&
    ((scanState.current = s[3]),
    emit("current", { name: s[3], idx: Number(s[1]), total: Number(s[2]) })),
    /整理结果、写扫描报告/.test(n) && emit("phase", { phase: "scanDone" }),
    /生成模组包并写入 Mods/.test(n) && emit("phase", { phase: "build" }));
}
function modeMapJson(n) {
  const m = {};
  try {
    const rm = (n && n.rootModes) || {};
    for (const k of Object.keys(rm)) {
      const v = String(rm[k]);
      m[path.resolve(k).toLowerCase()] = v === "2" ? "2" : "3";
    }
  } catch {}
  return JSON.stringify(m);
}
function startScan(n) {
  if (scanState.running)
    return { ok: !1, msg: "\u5DF2\u7ECF\u6709\u626B\u63CF\u5728\u8DD1" };
  const e = (n.roots || []).filter((a) => a && fs.existsSync(a));
  if (!e.length)
    return { ok: !1, msg: "\u6CA1\u6709\u9009\u4E2D\u7684\u76EE\u5F55" };
  const o = resolveModsPath(n.mods || loadCfg().lastMods || "").path || "",
    s = [path.join(TOOL_DIR, "scan.js"), "--auto"];
  (e.forEach((a) => s.push("--root=" + a)),
    o && s.push("--mods=" + o),
    (scanState = {
      running: !0,
      code: null,
      startedAt: Date.now(),
      finishedAt: 0,
      roots: e,
      mods: o,
      totalAuthors: 0,
      doneAuthors: 0,
      totalPkgs: 0,
      log: [],
      report: "",
      packs: [],
      current: "",
    }),
    emit("start", { roots: e, mods: o, at: Date.now() }));
  let t = null;
  try {
    const a = n.only || null;
    if (a) {
      const l = {};
      for (const [f, h] of Object.entries(a))
        !Array.isArray(h) ||
          !h.length ||
          (e.some(
            (p) =>
              path.resolve(p).toLowerCase() === path.resolve(f).toLowerCase(),
          ) &&
            (l[path.resolve(f).toLowerCase()] = h));
      Object.keys(l).length && (t = JSON.stringify(l));
    }
  } catch {}
  let r = null;
  try {
    const a = n.order || null;
    a &&
      Array.isArray(a.authors) &&
      a.authors.length &&
      (r = JSON.stringify({ authors: a.authors, cats: a.cats || {} }));
  } catch {}
  const i = spawn(process.execPath, s, {
    cwd: TOOL_DIR,
    windowsHide: !0,
    env: {
      ...process.env,
      ...(t ? { CAS_ONLY: t } : {}),
      ...(r ? { CAS_ORDER: r } : {}),
      CAS_MODE: String(n.mode || ""),
      CAS_FILTER: loadCfg().filterEnabled === true ? "1" : "0",
      CAS_MODE_MAP: modeMapJson(n),
      S4S_DLL: resolveS4S().path || "",
    },
  });
  scanChild = i;
  let c = "";
  const d = 1800 * 1e3;
  let m = setTimeout(() => {
    if (!(!scanState.running || scanChild !== i)) {
      pushLog(
        "\u274C \u626B\u63CF\u8D85\u65F6\uFF08\u8D85\u8FC7 30 \u5206\u949F\uFF09\uFF0C\u5DF2\u81EA\u52A8\u7ED3\u675F\u8FDB\u7A0B\uFF0C\u672C\u6B21\u4E0D\u4F1A\u7EE7\u7EED\u5199\u5165 Mods",
      );
      try {
        spawn("taskkill", ["/pid", String(i.pid), "/T", "/F"], {
          windowsHide: !0,
          stdio: "ignore",
        });
      } catch {
        try {
          i.kill("SIGKILL");
        } catch {}
      }
    }
  }, d);
  const u = (a) => {
    c += a.toString("utf8");
    const l = c.split(/\r?\n/);
    ((c = l.pop()),
      l.forEach((f) => {
        f.trim() !== "" && pushLog(f);
      }));
  };
  return (
    i.stdout.on("data", u),
    i.stderr.on("data", u),
    i.on("close", (a) => {
      (clearTimeout(m),
        c.trim() && pushLog(c),
        scanChild === i && (scanChild = null),
        (scanState.running = !1),
        (scanState.code = a));
      const l = [];
      try {
        for (const f of fs
          .readdirSync(o || "")
          .filter((h) => /CC分组/.test(h))) {
          const fp = path.join(o, f);
          try {
            fs.statSync(fp).mtimeMs >= scanState.startedAt - 1e3 && l.push(fp);
          } catch {}
        }
      } catch {}
      ((scanState.finishedAt = Date.now()), (scanState.packs = l));
      if (!scanState.report) {
        const rp = latestReport();
        try {
          rp &&
            fs.statSync(rp).mtimeMs >= scanState.startedAt - 1e3 &&
            (scanState.report = rp);
        } catch {}
      }
      emit("done", {
        code: a,
        mods: o,
        packs: l,
        report: scanState.report || "",
      });
    }),
    saveCfg({ lastRoots: e, lastMods: o }),
    { ok: !0 }
  );
}
function latestReport() {
  try {
    const n = fs
      .readdirSync(LOG_DIR)
      .filter((e) => e.startsWith("\u626B\u63CF\u62A5\u544A_"))
      .sort();
    return n.length ? path.join(LOG_DIR, n[n.length - 1]) : "";
  } catch {
    return "";
  }
}
function probeJava() {
  const n = path.join(
    ROOT_DIR,
    "\u8FD0\u884C\u73AF\u5883",
    "jre",
    "bin",
    "java.exe",
  );
  if (!fs.existsSync(n))
    return {
      ok: !1,
      level: "bad",
      detail:
        "\u7F3A \u8FD0\u884C\u73AF\u5883\\jre\\bin\\java.exe\uFF0C\u89E3\u538B\u4E0D\u5B8C\u6574",
    };
  let e;
  try {
    e = spawnSync(n, ["-version"], {
      encoding: "utf8",
      windowsHide: !0,
      timeout: 2e4,
    });
  } catch (t) {
    return {
      ok: !1,
      level: "bad",
      detail:
        "Java \u542F\u52A8\u5931\u8D25\uFF1A" +
        (t && t.message ? t.message : "\u8FDB\u7A0B\u65E0\u6CD5\u62C9\u8D77"),
    };
  }
  if (e.error || e.status !== 0)
    return {
      ok: !1,
      level: "bad",
      detail:
        "Java \u8DD1\u4E0D\u8D77\u6765\uFF08\u591A\u534A\u88AB\u6740\u6BD2\u62E6\u622A\u6216 DLL \u635F\u574F\uFF09",
    };
  const o = ((e.stderr || "") + (e.stdout || "")).trim(),
    s = o.match(/version\s+"([^"]+)"/) || o.match(/(\d+\.\d+\.\d+(?:\.\d+)?)/);
  return {
    ok: !0,
    level: "ok",
    detail:
      "OpenJDK " +
      (s ? s[1] : "\u53EF\u8FD0\u884C") +
      " \xB7 \u53EF\u8FD0\u884C",
  };
}
function probeFfdec() {
  const n = path.join(ROOT_DIR, "\u8FD0\u884C\u73AF\u5883", "ffdec"),
    e = path.join(n, "ffdec-cli.jar"),
    o = path.join(n, "lib", "ffdec_lib.jar");
  if (!fs.existsSync(e) || !fs.existsSync(o))
    return {
      ok: !1,
      level: "bad",
      detail:
        "\u7F3A ffdec-cli.jar \u6216 lib\\ffdec_lib.jar\uFF0C\u89E3\u538B\u4E0D\u5B8C\u6574",
    };
  const s = path.join(
    ROOT_DIR,
    "\u8FD0\u884C\u73AF\u5883",
    "jre",
    "bin",
    "java.exe",
  );
  if (!fs.existsSync(s))
    return {
      ok: !1,
      level: "bad",
      detail:
        "Java \u73AF\u5883\u4E0D\u53EF\u7528\uFF0Cffdec \u65E0\u6CD5\u542F\u52A8",
    };
  let t;
  try {
    t = spawnSync(s, ["-jar", "ffdec-cli.jar", "-listconfigs"], {
      cwd: n,
      encoding: "utf8",
      windowsHide: !0,
      timeout: 3e4,
      maxBuffer: 8 * 1024 * 1024,
    });
  } catch (c) {
    return {
      ok: !1,
      level: "bad",
      detail:
        "ffdec \u542F\u52A8\u5931\u8D25\uFF1A" +
        (c && c.message ? c.message : "\u8FDB\u7A0B\u65E0\u6CD5\u62C9\u8D77"),
    };
  }
  if (t.error || t.status !== 0)
    return {
      ok: !1,
      level: "bad",
      detail:
        "ffdec \u8DD1\u4E0D\u8D77\u6765\uFF08\u591A\u534A\u88AB\u6740\u6BD2\u62E6\u622A\uFF0C\u628A\u5DE5\u5177\u76EE\u5F55\u52A0\u767D\u540D\u5355\u518D\u8BD5\uFF09",
    };
  const i = ((t.stdout || "") + (t.stderr || ""))
    .trim()
    .match(/v\.?(\d+\.\d+\.\d+)/i);
  return {
    ok: !0,
    level: "ok",
    detail:
      "ffdec " +
      (i ? "v" + i[1] : "\u53EF\u8FD0\u884C") +
      " \xB7 \u53EF\u8FD0\u884C",
  };
}
function runCheck() {
  const n = [],
    e = (u, a, l, f) =>
      n.push({ name: u, ok: a, detail: l, level: f || (a ? "ok" : "bad") });
  e(
    "Node \u8FD0\u884C\u73AF\u5883",
    fs.existsSync(path.join(TOOL_DIR, "node.exe")),
    "node.exe \xB7 " + process.version,
    "ok",
  );
  const o = loadCfg(),
    _mp = resolveModsPath(o.lastMods || ""),
    s = _mp.path || detectMods()[0] || "";
  if (s) {
    const u = gameVersionOf(s);
    e(
      "OneDrive 重定向",
      !_mp.redirected,
      _mp.redirected ? _mp.msg + "：" + s : "未检测到 OneDrive 重定向",
      _mp.redirected ? "warn" : "ok",
    );
    (e("Mods \u76EE\u5F55", !0, s, "ok"),
      e(
        "\u6E38\u620F\u7248\u672C",
        !!u,
        u || "Mods \u4E0A\u4E00\u7EA7\u6CA1\u6709 GameVersion.txt",
        u ? "ok" : "warn",
      ));
    let a = !1;
    try {
      const p = path.join(s, ".cas_ui_write_test");
      (fs.writeFileSync(p, "1"), fs.unlinkSync(p), (a = !0));
    } catch {}
    e(
      "Mods \u53EF\u5199",
      a,
      a ? "\u53EF\u5199" : "\u6CA1\u6709\u5199\u5165\u6743\u9650",
      a ? "ok" : "bad",
    );
    const l = gameState();
    e(
      "\u6E38\u620F\u672A\u8FD0\u884C",
      !l.running,
      l.running
        ? "\u6E38\u620F\u6B63\u5728\u8FD0\u884C\uFF0C\u751F\u6210\u4F1A\u88AB\u62E6\u4E0B\uFF0C\u8BF7\u5148\u5173\u95ED\u6E38\u620F"
        : l.shells.length
          ? `\u53EF\u4EE5\u751F\u6210\uFF08\u5DF2\u5FFD\u7565 ${l.shells.length} \u4E2A\u6B8B\u7559\u7A7A\u58F3\uFF09`
          : "\u53EF\u4EE5\u751F\u6210",
      l.running ? "warn" : "ok",
    );
    const f = [],
      h = (p, g) => {
        if (g > 6) return;
        let S = [];
        try {
          S = fs.readdirSync(p, { withFileTypes: !0 });
        } catch {
          return;
        }
        for (const y of S) {
          const k = path.join(p, y.name);
          y.isDirectory()
            ? h(k, g + 1)
            : y.isFile() &&
              /\.package$/i.test(y.name) &&
              /Dynamic_CAS_Companion|maru_DCC|DynamicCASCompanion/i.test(
                y.name,
              ) &&
              f.push(k);
        }
      };
    (h(s, 0),
      f.length === 1
        ? e(
            "\u524D\u7F6E maru_Dynamic_CAS_Companion",
            !0,
            "已检测到：" + path.relative(s, f[0]),
            "ok",
          )
        : f.length > 1
          ? e(
              "\u524D\u7F6E maru_Dynamic_CAS_Companion",
              !0,
              "\u627E\u5230 " +
                f.length +
                " \u4EFD\uFF0C\u53EF\u80FD\u6709\u91CD\u590D\u5B89\u88C5\uFF1A" +
                f.map((p) => path.relative(s, p)).join("\uFF1B"),
              "warn",
            )
          : e(
              "\u524D\u7F6E maru_Dynamic_CAS_Companion",
              !1,
              "\u6CA1\u627E\u5230\uFF0C\u6E38\u620F\u91CC\u4E0D\u4F1A\u51FA\u73B0\u5206\u7EC4\u680F",
              "bad",
            ));
  } else
    e(
      "Mods \u76EE\u5F55",
      !1,
      "\u8FD8\u6CA1\u627E\u5230 Mods\uFF0C\u8BF7\u5148\u9009\u4E00\u6B21",
      "bad",
    );
  let _maruCheck = null;
  try {
    _maruCheck = require("./maru_detector").detectMods(s);
  } catch (_e) {
    _maruCheck = {
      status: "UNKNOWN_VERSION",
      generationAllowed: false,
      issues: [{ message: _e.message }],
    };
  }
  e(
    "maru 双版本检测",
    !!(_maruCheck && _maruCheck.generationAllowed),
    _maruCheck && _maruCheck.version
      ? _maruCheck.version.name + " · " + _maruCheck.status
      : (_maruCheck.issues || []).map((x) => x.message).join("；") || "未识别",
    _maruCheck && _maruCheck.generationAllowed ? "ok" : "bad",
  );
  const t = path.join(
    ROOT_DIR,
    "\u7D20\u6750",
    "\u6A21\u677F\u6570\u636E.package",
  );
  e(
    "\u7D20\u6750 \xB7 \u6A21\u677F\u6570\u636E",
    fs.existsSync(t),
    fs.existsSync(t)
      ? (fs.statSync(t).size / 1048576).toFixed(1) + " MB"
      : "\u7F3A\u6587\u4EF6",
    fs.existsSync(t) ? "ok" : "bad",
  );
  const q = resolveS4S();
  e(
    "S4S 部位解析库",
    q.available,
    q.available
      ? q.path + (q.manual ? "（手动指定）" : "（自动探测）")
      : "未找到 S4Studio.dll，部位识别会退回文件夹关键词分组",
    q.available ? "ok" : "warn",
  );
  const _needF = [
    [path.join(TOOL_DIR, "node.exe"), "node.exe"],
    [path.join(TOOL_DIR, "server.js"), "server.js"],
    [path.join(TOOL_DIR, "scan.js"), "scan.js"],
    [path.join(TOOL_DIR, "scan_par_reader.js"), "scan_par_reader.js"],
    [path.join(TOOL_DIR, "bodytype_bridge.js"), "bodytype_bridge.js"],
    [path.join(TOOL_DIR, "bodytype_reader.js"), "bodytype_reader.js"],
    [path.join(TOOL_DIR, "bodytype_map.js"), "bodytype_map.js"],
    [path.join(TOOL_DIR, "build_data.js"), "build_data.js"],
    [path.join(TOOL_DIR, "build_panel.js"), "build_panel.js"],
    [path.join(TOOL_DIR, "s4s_parse.ps1"), "s4s_parse.ps1"],
    [path.join(TOOL_DIR, "gamecheck.js"), "gamecheck.js"],
    [path.join(UI_DIR, "index.html"), "ui/index.html"],
    [path.join(UI_DIR, "app.js"), "ui/app.js"],
  ];
  const _missF = _needF.filter((x) => !fs.existsSync(x[0])).map((x) => x[1]);
  e(
    "程序文件完整",
    !_missF.length,
    _missF.length
      ? "缺少：" +
          _missF.join("、") +
          "（缺预读脚本会退回单线程，扫描会明显变慢）"
      : _needF.length + " 个关键文件都在",
    "",
  );
  const _pwB = path.join(ROOT_DIR, "运行环境", "pwsh", "pwsh.exe");
  e(
    "内置 PowerShell 7",
    fs.existsSync(_pwB),
    fs.existsSync(_pwB)
      ? "随工具自带，他人电脑无需另装"
      : "没找到内置 pwsh：部位识别会先用系统里的 pwsh，找不到就退回文件夹分组",
    fs.existsSync(_pwB) ? "ok" : "warn",
  );
  const _wvD = [
    path.join(
      process.env["ProgramFiles(x86)"] || "",
      "Microsoft",
      "EdgeWebView",
      "Application",
    ),
    path.join(
      process.env["ProgramFiles"] || "",
      "Microsoft",
      "EdgeWebView",
      "Application",
    ),
  ];
  let _wv = "";
  for (const _d of _wvD) {
    try {
      const _v = fs.readdirSync(_d).filter((x) => /^\d+\.\d+/.test(x));
      if (_v.length) {
        _wv = _v.sort((a, b) => parseFloat(b) - parseFloat(a))[0];
        break;
      }
    } catch {}
  }
  e(
    "WebView2 运行时",
    !!_wv,
    _wv
      ? "已安装 " + _wv + "（exe 界面可直接打开）"
      : "没装：双击 CAS分组筛选.exe 会打不开，请改用 启动界面.bat，或到微软官网装 WebView2 运行时",
    _wv ? "ok" : "warn",
  );
  const r = probeJava();
  e("Java \u8FD0\u884C\u73AF\u5883", r.ok, r.detail, r.level);
  const i = probeFfdec();
  e("ffdec \u53CD\u7F16\u8BD1\u5DE5\u5177", i.ok, i.detail, i.level);
  let c = 0,
    d = 0,
    m = [];
  try {
    for (const u of fs.readdirSync(BACKUP_DIR)) {
      const a = path.join(BACKUP_DIR, u),
        l = fs.statSync(a);
      l.isFile() &&
        /\.package$/i.test(u) &&
        (c++,
        (d += l.size),
        m.push({ name: u, size: l.size, time: l.mtimeMs }));
    }
  } catch {}
  return (
    m.sort((u, a) => a.time - u.time),
    {
      items: n,
      backup: {
        count: c,
        size: d,
        files: m.map((u) => ({ name: u.name, size: u.size, time: u.time })),
        dir: BACKUP_DIR,
      },
      mods: s,
      cfg: o,
    }
  );
}
const GENERATED_PACK_NAMES = [
  "0000_CAS_CC\u5206\u7EC4\u6570\u636E.package",
  "0000_CAS_CC\u5206\u7EC4\u9762\u677F.package",
  "!!!CAS_CC\u5206\u7EC4\u9762\u677F.package",
];
function stampNow() {
  const n = new Date(),
    e = (o) => String(o).padStart(2, "0");
  return `${n.getFullYear()}${e(n.getMonth() + 1)}${e(n.getDate())}_${e(n.getHours())}${e(n.getMinutes())}${e(n.getSeconds())}`;
}
function removeGeneratedPacks(n, e) {
  const o = String(n || "").trim();
  if (!o || !fs.existsSync(o))
    return {
      ok: !1,
      msg: "Mods \u8DEF\u5F84\u4E0D\u5B58\u5728\uFF0C\u65E0\u6CD5\u6E05\u7406",
    };
  let s;
  try {
    s = fs.statSync(o);
  } catch (a) {
    return {
      ok: !1,
      msg: "Mods \u8DEF\u5F84\u8BFB\u4E0D\u5230\uFF1A" + a.message,
    };
  }
  if (!s.isDirectory())
    return { ok: !1, msg: "Mods \u8DEF\u5F84\u4E0D\u662F\u6587\u4EF6\u5939" };
  const t = path.join(BACKUP_DIR, "\u5DF2\u79FB\u9664_" + stampNow()),
    r = [],
    i = [],
    c = [];
  let d = !1;
  try {
    d = GENERATED_PACK_NAMES.some((a) => fs.existsSync(path.join(o, a)));
  } catch {}
  if (d)
    try {
      fs.mkdirSync(t, { recursive: !0 });
    } catch (a) {
      return {
        ok: !1,
        msg: "\u5EFA\u4E0D\u4E86\u5907\u4EFD\u76EE\u5F55\uFF1A" + a.message,
      };
    }
  for (const a of GENERATED_PACK_NAMES) {
    const l = path.join(o, a);
    if (!fs.existsSync(l)) {
      c.push(a);
      continue;
    }
    try {
      const f = fs.statSync(l).size,
        h = path.join(t, a);
      fs.copyFileSync(l, h);
      const p = fs.statSync(h).size;
      if (p !== f)
        throw new Error(
          "\u590D\u5236\u540E\u5927\u5C0F\u4E0D\u4E00\u81F4\uFF08" +
            f +
            " \u2192 " +
            p +
            "\uFF09",
        );
      if ((fs.unlinkSync(l), fs.existsSync(l)))
        throw new Error(
          "\u5220\u9664\u540E\u6587\u4EF6\u4ECD\u5728\uFF08\u53EF\u80FD\u88AB\u6E38\u620F\u5360\u7528\uFF0C\u8BF7\u5148\u5173\u6E38\u620F\uFF09",
        );
      r.push(a);
    } catch (f) {
      i.push(a + "\uFF1A" + f.message);
    }
  }
  let m = { tried: !1, ok: !1, msg: "" };
  if (e) {
    const a = path.dirname(o.replace(/[\\/]+$/, "")),
      l = path.join(a, "localthumbcache.package");
    if (!fs.existsSync(l))
      m = {
        tried: !0,
        ok: !0,
        msg: "localthumbcache.package \u672C\u6765\u5C31\u4E0D\u5B58\u5728",
      };
    else
      try {
        (fs.rmSync(l, { force: !0, maxRetries: 3, retryDelay: 200 }),
          (m = fs.existsSync(l)
            ? {
                tried: !0,
                ok: !1,
                msg: "localthumbcache.package \u6CA1\u5220\u6389\uFF08\u6E38\u620F\u5F00\u7740\uFF1F\u5173\u6389\u6E38\u620F\u518D\u624B\u52A8\u5220\uFF09",
              }
            : {
                tried: !0,
                ok: !0,
                msg: "\u5DF2\u5220\u9664 localthumbcache.package",
              }));
      } catch (f) {
        m = {
          tried: !0,
          ok: !1,
          msg:
            "localthumbcache.package \u5220\u9664\u5931\u8D25\uFF1A" +
            f.message,
        };
      }
  }
  try {
    fs.existsSync(t) && fs.readdirSync(t).length === 0 && fs.rmdirSync(t);
  } catch {}
  const u = [];
  return (
    r.length &&
      u.push(
        "\u5DF2\u79FB\u9664 " +
          r.length +
          " \u4E2A\u5305\uFF08\u5907\u4EFD\u5728 \u5907\u4EFD\\" +
          path.basename(t) +
          "\uFF09",
      ),
    c.length &&
      u.push(c.length + " \u4E2A\u5305\u672C\u6765\u5C31\u4E0D\u5B58\u5728"),
    i.length && u.push("\u5931\u8D25\uFF1A" + i.join("\uFF1B")),
    m.tried && u.push(m.msg),
    {
      ok: i.length === 0,
      removed: r,
      missing: c,
      failed: i,
      cache: m,
      backupDir: r.length ? t : "",
      msg: u.join("\uFF1B"),
    }
  );
}
function cleanBackup(n = 6) {
  let e = [];
  try {
    e = fs
      .readdirSync(BACKUP_DIR)
      .filter((c) => /\.package$/i.test(c))
      .map((c) => ({
        f: c,
        p: path.join(BACKUP_DIR, c),
        t: fs.statSync(path.join(BACKUP_DIR, c)).mtimeMs,
        s: fs.statSync(path.join(BACKUP_DIR, c)).size,
      }))
      .filter((c) => fs.statSync(c.p).isFile())
      .sort((c, d) => d.t - c.t);
  } catch {
    return { ok: !1, msg: "备份目录不存在" };
  }
  const t = e.slice(n);
  let r = 0,
    i = 0;
  for (const c of t)
    try {
      (fs.unlinkSync(c.p), (r += c.s), i++);
    } catch {}
  return { ok: !0, deleted: i, freed: r, kept: Math.min(n, e.length) };
}
function readBody(n) {
  return new Promise((e) => {
    let o = "";
    (n.on("data", (s) => (o += s)),
      n.on("end", () => {
        try {
          e(JSON.parse(o || "{}"));
        } catch {
          e({});
        }
      }));
  });
}
const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
  },
  server = http.createServer(async (n, e) => {
    lastActive = Date.now();
    const o = new URL(n.url, "http://127.0.0.1"),
      s = o.pathname;
    if (s === "/favicon.ico") {
      e.writeHead(204, { "Cache-Control": "max-age=86400" });
      return e.end();
    }
    if (s === "/" || s === "/index.html")
      try {
        const t = loadCfg(),
          _mp = resolveModsPath(t.lastMods || ""),
          r = _mp.path || "",
          i = {
            ccRoot: _mp.redirected
              ? r
              : (t.ccRoot && fs.existsSync(t.ccRoot) ? t.ccRoot : "") || r,
            mods: r,
            modsAuto: !1,
            modsRedirect: _mp.redirected,
            modsRedirectMsg: _mp.msg,
            modsOldPath: _mp.oldPath,
            gameVersion: r ? gameVersionOf(r) : "",
            panelMode: t.panelMode === "2" ? "2" : "3",
            selected: (t.lastSelected || []).filter((m) => fs.existsSync(m)),
            s4s: resolveS4S(),
            s4sDll: t.s4sDll || "",
            filterEnabled: t.filterEnabled === true,
            rootModes: t.rootModes || {},
            maxSlots: 768,
          };
        let c = fs.readFileSync(path.join(UI_DIR, "index.html"), "utf8");
        if (i.ccRoot && o.searchParams.get("prerender")) {
          try {
            i.list = listRoots(i.ccRoot);
          } catch {}
        }
        c = c.replace(
          "</head>",
          `<script>window.__CFG__=${JSON.stringify(i).replace(/</g, "\\u003c")};</script></head>`,
        );
        const d = Buffer.from(c, "utf8");
        return (
          e.writeHead(200, {
            "Content-Type": MIME[".html"],
            "Content-Length": d.length,
            "Cache-Control": "no-store",
          }),
          e.end(d)
        );
      } catch (t) {
        return json(
          e,
          {
            ok: !1,
            msg: "ui/index.html \u8BFB\u53D6\u5931\u8D25\uFF1A" + t.message,
          },
          500,
        );
      }
    if (/\.(js|css|png|svg|ico|woff2?|html?)$/i.test(s)) {
      const t = path.join(UI_DIR, path.normalize(s).replace(/^([/\\])+/, ""));
      if (!t.startsWith(UI_DIR)) return json(e, { ok: !1 }, 403);
      try {
        const r = fs.readFileSync(t);
        return (
          e.writeHead(200, {
            "Content-Type":
              MIME[path.extname(t).toLowerCase()] || "application/octet-stream",
            "Content-Length": r.length,
            "Cache-Control": "no-store",
          }),
          e.end(r)
        );
      } catch {
        return json(e, { ok: !1, msg: "404 " + s }, 404);
      }
    }
    if (s === "/api/maru/status") {
      const _mods =
        resolveModsPath(loadCfg().lastMods || "").path ||
        loadCfg().lastMods ||
        "";
      const _r = require("./maru_detector").detectMods(_mods);
      return json(e, { ok: !0, ..._r });
    }
    if (s === "/api/maru/detect" && n.method === "POST") {
      const _b = await readBody(n),
        _mods = String(_b.path || loadCfg().lastMods || "").trim();
      if (!_mods || !fs.existsSync(_mods) || !fs.statSync(_mods).isDirectory())
        return json(
          e,
          {
            ok: !1,
            status: "INVALID_MODS_PATH",
            issues: [{ message: "Mods 路径不存在或不是文件夹" }],
            generationAllowed: !1,
          },
          400,
        );
      saveCfg({ lastMods: _mods });
      const _r = require("./maru_detector").detectMods(_mods);
      return json(e, { ok: !0, ..._r });
    }
    if (s === "/api/config") {
      const t = loadCfg(),
        _mp = resolveModsPath(t.lastMods || ""),
        r = _mp.path || "";
      return json(e, {
        ok: !0,
        ccRoot: _mp.redirected
          ? r
          : (t.ccRoot && fs.existsSync(t.ccRoot) ? t.ccRoot : "") || r,
        mods: r,
        modsAuto: !1,
        modsRedirect: _mp.redirected,
        modsRedirectMsg: _mp.msg,
        modsOldPath: _mp.oldPath,
        gameVersion: r ? gameVersionOf(r) : "",
        panelMode: t.panelMode === "2" ? "2" : "3",
        roots: t.lastRoots || [],
        selected: t.lastSelected || [],
        s4s: resolveS4S(),
        s4sDll: t.s4sDll || "",
        filterEnabled: t.filterEnabled === true,
        maxSlots: 768,
        rootModes: t.rootModes || {},
        running: scanState.running,
      });
    }
    if (s === "/api/drives") {
      const t = [];
      for (let r = 65; r <= 90; r++) {
        const i = String.fromCharCode(r) + ":\\";
        try {
          fs.existsSync(i) && t.push(i);
        } catch {}
      }
      return json(e, { ok: !0, drives: t });
    }
    if (s === "/api/setmods" && n.method === "POST") {
      const _b = await readBody(n),
        t = String(_b.path || "").trim();
      if (!t || !fs.existsSync(t))
        return json(e, { ok: !1, msg: "路径不存在" });
      const _m = resolveModsPath(t),
        _p = _m.path || t;
      saveCfg({ lastMods: _p, ccRoot: _p });
      const r = listRoots(_p);
      return json(
        e,
        r.ok
          ? {
              ok: !0,
              path: _p,
              mods: _p,
              ccRoot: _p,
              redirected: _m.redirected,
              oldPath: t,
              msg: _m.msg,
            }
          : r,
      );
    }
    if (s === "/api/list") {
      const t = o.searchParams.get("root") || "";
      if (!t || !fs.existsSync(t))
        return json(e, { ok: !1, msg: "\u8DEF\u5F84\u4E0D\u5B58\u5728" });
      const r = listRoots(t);
      return (r.ok && saveCfg({ ccRoot: t }), json(e, r));
    }
    if (s === "/api/children") {
      const t = o.searchParams.get("path") || "";
      if (!t || !fs.existsSync(t))
        return json(e, { ok: !1, msg: "\u8DEF\u5F84\u4E0D\u5B58\u5728" });
      const r = o.searchParams.get("fast") === "1";
      let i = [];
      try {
        i = fs.readdirSync(t, { withFileTypes: !0 });
      } catch (u) {
        return json(e, {
          ok: !1,
          msg:
            "\u8BFB\u4E0D\u5230\u8FD9\u4E2A\u6587\u4EF6\u5939\uFF1A" +
            u.message,
        });
      }
      const c =
          /^(\$recycle\.bin|system volume information|recovery|perflogs|drvpath|config\.msi|msocache|windows\.old|\$windows\.~|boot|efi|intel|amd|nvidia|autorun\.inf)$/i,
        d = [];
      let m = 0;
      for (const u of i) {
        if (u.isFile()) {
          u.name.toLowerCase().endsWith(".package") && m++;
          continue;
        }
        if (!isDirEnt(t, u) || c.test(u.name)) continue;
        const a = path.join(t, u.name);
        if (SKIP_PATTERN.test(u.name)) {
          d.push({
            name: u.name,
            path: a,
            pkgs: 0,
            subs: 0,
            loose: 0,
            kind: "skip",
            tag: "\u5907\u4EFD\u5939 \xB7 \u626B\u63CF\u65F6\u8DF3\u8FC7",
            link: linkOf(t, u),
          });
          continue;
        }
        if (r) {
          let l = 0;
          try {
            l = fs.readdirSync(a).length;
          } catch {}
          d.push({
            name: u.name,
            path: a,
            pkgs: 0,
            subs: l,
            loose: 0,
            link: linkOf(t, u),
          });
        } else {
          const l = quickStat(a, 1);
          d.push({
            name: u.name,
            path: a,
            pkgs: l.pkgs,
            subs: l.subs,
            loose: looseCount(a),
            link: linkOf(t, u),
          });
        }
      }
      return (
        d.sort((u, a) => {
          const l = (a.pkgs || 0) - (u.pkgs || 0);
          return l || u.name.localeCompare(a.name, "zh");
        }),
        json(e, { ok: !0, dir: t, items: d, loose: m, fast: r })
      );
    }
    if (s === "/api/quick") {
      const t = os.homedir(),
        r = [],
        i = new Set(),
        c = (f, h) => {
          try {
            if (!h || !fs.existsSync(h) || !fs.statSync(h).isDirectory())
              return;
            const p = h.toLowerCase();
            if (i.has(p)) return;
            (i.add(p), r.push({ label: f, path: h }));
          } catch {}
        },
        d = (f) =>
          ((String(f).match(/^([A-Za-z]:)/) || [])[1] || "").toUpperCase(),
        m = simsModsCandidates();
      for (const f of m)
        c(m.length > 1 ? `Mods\uFF08${d(f)}\uFF09` : "Mods", f);
      const u = [],
        a = new Set(m.map((f) => path.dirname(f).toLowerCase()));
      for (const f of simsDocBases())
        for (const h of ["Electronic Arts", ""]) {
          const p = h
            ? path.join(f, h, "The Sims 4")
            : path.join(f, "The Sims 4");
          try {
            if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) continue;
            const g = p.toLowerCase();
            if (a.has(g)) continue;
            (a.add(g), u.push(p));
          } catch {}
        }
      for (const f of m.length ? [] : u)
        c(u.length > 1 ? `The Sims 4\uFF08${d(f)}\uFF09` : "The Sims 4", f);
      (c("\u684C\u9762", path.join(t, "Desktop")),
        c("\u4E0B\u8F7D", path.join(t, "Downloads")),
        c(
          "\u6587\u6863",
          simsDocBases().find((f) => {
            try {
              return fs.existsSync(f);
            } catch {
              return !1;
            }
          }) || "",
        ),
        c("\u7528\u6237\u76EE\u5F55", t));
      const l = m[0] || u[0] || "";
      return json(e, { ok: !0, items: r, best: l });
    }
    if (s === "/api/tree") {
      const t = o.searchParams.get("path") || "";
      if (!t || !fs.existsSync(t))
        return json(e, { ok: !1, msg: "\u8DEF\u5F84\u4E0D\u5B58\u5728" });
      let r = [];
      try {
        r = fs.readdirSync(t, { withFileTypes: !0 });
      } catch (c) {
        return json(e, {
          ok: !1,
          msg:
            "\u8BFB\u4E0D\u5230\u8FD9\u4E2A\u6587\u4EF6\u5939\uFF1A" +
            c.message,
        });
      }
      const i = [];
      for (const c of r) {
        if (!c.isDirectory() || SKIP_PATTERN.test(c.name)) continue;
        const d = path.join(t, c.name),
          m = [];
        let u = 0,
          a = 0;
        try {
          var m3 = {};
          for (const l of fs.readdirSync(d, { withFileTypes: !0 })) {
            if (l.isDirectory()) {
              if (SKIP_PATTERN.test(l.name)) continue;
              m.push(l.name);
              try {
                const kk = fs
                  .readdirSync(path.join(d, l.name), { withFileTypes: !0 })
                  .filter((z) => z.isDirectory() && !SKIP_PATTERN.test(z.name))
                  .map((z) => z.name);
                kk.length && (m3[l.name] = kk);
              } catch {}
            } else
              l.isFile() && l.name.toLowerCase().endsWith(".package") && a++;
          }
        } catch {}
        ((u = quickStat(d).pkgs),
          i.push({
            name: c.name,
            path: d,
            cats: m,
            subs3: m3,
            pkgs: u,
            loose: a,
          }));
      }
      return (
        i.sort((c, d) => d.pkgs - c.pkgs || c.name.localeCompare(d.name, "zh")),
        json(e, { ok: !0, dir: t, authors: i })
      );
    }
    if (s === "/api/pick") {
      const t = o.searchParams.get("title") || "选择文件夹",
        r = o.searchParams.get("init") || "",
        i = pickFolder(t, r);
      if (i.ok) {
        const c = o.searchParams.get("save");
        if (c === "mods") {
          const _m = resolveModsPath(i.path),
            _p = _m.path || i.path;
          i.path = _p;
          i.redirected = _m.redirected;
          i.msg = _m.msg;
          saveCfg({ lastMods: _p, ccRoot: _p });
        } else if (c === "cc") {
          saveCfg({ ccRoot: i.path });
        }
      }
      return json(e, i);
    }
    if (s === "/api/auto-mods") {
      const t = detectMods(),
        _am = resolveModsPath(t[0] || ""),
        _ap = _am.path || t[0] || "";
      _ap && saveCfg({ lastMods: _ap, ccRoot: _ap });
      return json(e, {
        ok: !!_ap,
        path: _ap,
        all: t,
        redirected: _am.redirected,
        msg: _am.msg,
      });
    }
    if (s === "/api/pick-s4s") {
      const i = pickS4SDll(loadCfg().s4sDll || "");
      if (i.ok) {
        saveCfg({ s4sDll: i.path });
        return json(e, { ok: !0, s4s: resolveS4S() });
      }
      return json(e, i);
    }
    if (s === "/api/set-s4s" && n.method === "POST") {
      const _b = await readBody(n),
        t = String(_b.path || "").trim();
      if (
        !t ||
        !fs.existsSync(t) ||
        (!fs.statSync(t).isFile() && !fs.statSync(t).isDirectory())
      )
        return json(e, { ok: !1, msg: "找不到这个文件夹，请重新选择" });
      saveCfg({ s4sDll: t });
      return json(e, { ok: !0, s4s: resolveS4S() });
    }
    if (s === "/api/clear-s4s" && n.method === "POST") {
      saveCfg({ s4sDll: "" });
      return json(e, { ok: !0, s4s: resolveS4S() });
    }
    if (s === "/api/win" && n.method === "POST") {
      const t = await readBody(n),
        r = Math.round(Number(t.w) || 0),
        i = Math.round(Number(t.h) || 0);
      return (
        r > 800 && i > 500 && saveCfg({ win: { w: r, h: i } }),
        json(e, { ok: !0 })
      );
    }
    if (s === "/api/select" && n.method === "POST") {
      const t = await readBody(n);
      return (
        saveCfg({ lastSelected: Array.isArray(t.selected) ? t.selected : [] }),
        json(e, { ok: !0 })
      );
    }
    if (s === "/api/mode" && n.method === "POST") {
      const t = await readBody(n);
      const m = String(t.mode || "") === "2" ? "2" : "3";
      saveCfg({ panelMode: m });
      return json(e, { ok: !0, mode: m });
    }
    if (s === "/api/set-root-mode" && n.method === "POST") {
      const t = await readBody(n);
      const pth = String(t.path || "");
      const m = String(t.mode || "") === "2" ? "2" : "3";
      if (!pth) return json(e, { ok: !1, msg: "没有目录" });
      const cfg = loadCfg();
      const rm = Object.assign({}, cfg.rootModes || {});
      rm[pth] = m;
      saveCfg({ rootModes: rm });
      return json(e, { ok: !0, rootModes: rm });
    }
    if (s === "/api/set-filter" && n.method === "POST") {
      const t = await readBody(n);
      const f = !!t.enabled;
      if (f && !resolveS4S().available)
        return json(
          e,
          {
            ok: !1,
            msg: "未连通 S4S，无法开启部位过滤：请先在上方选好 Sims4Studio 程序并定位到 S4Studio.dll",
          },
          { status: 409 },
        );
      saveCfg({ filterEnabled: f });
      return json(e, { ok: !0, filterEnabled: f, s4s: resolveS4S() });
    }
    if (s === "/api/scan" && n.method === "POST") {
      const t = await readBody(n);
      return json(e, startScan(t));
    }
    if (s === "/api/name-preview" && n.method === "POST") {
      if (scanState.running)
        return json(
          e,
          { ok: !1, msg: "扫描进行中，结束后再检查符号" },
          { status: 409 },
        );
      const t = await readBody(n);
      return json(e, namefix.preview(t.roots || scanState.roots || []));
    }
    if (s === "/api/name-fix" && n.method === "POST") {
      if (scanState.running)
        return json(
          e,
          { ok: !1, msg: "扫描进行中，暂不能改名" },
          { status: 409 },
        );
      const t = await readBody(n);
      return json(
        e,
        namefix.apply(t.items || [], t.roots || scanState.roots || []),
      );
    }
    if (s === "/api/scan/stop" && n.method === "POST") {
      if (!scanState.running || !scanChild)
        return json(e, {
          ok: !1,
          msg: "\u6CA1\u6709\u6B63\u5728\u8DD1\u7684\u626B\u63CF",
        });
      const t = scanChild.pid;
      try {
        spawn("taskkill", ["/pid", String(t), "/T", "/F"], {
          windowsHide: !0,
          stdio: "ignore",
        });
      } catch {
        try {
          scanChild.kill("SIGKILL");
        } catch {}
      }
      return (
        pushLog(
          "\u274C \u5DF2\u624B\u52A8\u505C\u6B62\u626B\u63CF\uFF08\u626B\u63CF\u8FDB\u7A0B\u5DF2\u7ED3\u675F\uFF0C\u672C\u6B21\u4E0D\u4F1A\u7EE7\u7EED\u5199\u5165 Mods\uFF09",
        ),
        json(e, { ok: !0, pid: t })
      );
    }
    if (s === "/api/ping")
      return json(e, {
        ok: !0,
        app: APP_TAG,
        dir: TOOL_DIR,
        pid: process.pid,
        startedAt: STARTED_AT,
        port: activePort,
      });
    if (s === "/api/game") {
      const t = gameState();
      return json(e, {
        ok: t.ok,
        running: t.running,
        live: t.live.map((r) => ({ pid: r.pid, memKb: r.memKb })),
        shells: t.shells.map((r) => ({ pid: r.pid, memKb: r.memKb })),
      });
    }
    if (s === "/api/state")
      return json(e, {
        running: scanState.running,
        code: scanState.code,
        log: scanState.log,
        total: scanState.totalAuthors,
        done: scanState.doneAuthors,
        startedAt: scanState.startedAt,
        finishedAt: scanState.finishedAt,
        roots: scanState.roots,
        mods: scanState.mods,
        report: scanState.report,
        packs: scanState.packs,
        current: scanState.current || "",
      });
    if (s === "/api/events") {
      (e.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      }),
        e.write(`: connected

`),
        sseClients.add(e),
        (uiSeen = !0),
        uiCloseTimer && (clearTimeout(uiCloseTimer), (uiCloseTimer = null)),
        n.on("close", () => {
          (sseClients.delete(e),
            !sseClients.size && uiSeen && scheduleUiClose());
        }));
      return;
    }
    if (s === "/api/backup") {
      let c = 0,
        d = 0,
        m = [];
      try {
        for (const u of fs.readdirSync(BACKUP_DIR)) {
          const a = path.join(BACKUP_DIR, u),
            l = fs.statSync(a);
          l.isFile() &&
            /\.package$/i.test(u) &&
            (c++,
            (d += l.size),
            m.push({ name: u, size: l.size, time: l.mtimeMs }));
        }
      } catch {}
      return (
        m.sort((u, a) => a.time - u.time),
        json(e, {
          ok: !0,
          backup: {
            count: c,
            size: d,
            files: m.map((u) => ({ name: u.name, size: u.size, time: u.time })),
            dir: BACKUP_DIR,
          },
        })
      );
    }
    if (s === "/api/check") return json(e, { ok: !0, ...runCheck() });
    if (s === "/api/clean" && n.method === "POST") {
      const t = await readBody(n);
      return json(e, cleanBackup(typeof t.keep == "number" ? t.keep : 6));
    }
    if (s === "/api/remove-packs" && n.method === "POST") {
      const t = await readBody(n);
      if (scanState.running)
        return json(e, {
          ok: !1,
          msg: "\u626B\u63CF\u8FD8\u5728\u8DD1\uFF0C\u7B49\u5B83\u7ED3\u675F\u518D\u6E05\u7406",
        });
      let r = "";
      try {
        r = loadCfg().lastMods || "";
      } catch {}
      return json(e, removeGeneratedPacks(t.mods || r, !!t.withCache));
    }
    if (s === "/api/report") {
      if (scanState.running)
        return json(e, { ok: !1, msg: "本次扫描还在进行，报告还没生成" });
      let t = scanState.report || "";
      if (!t && !scanState.finishedAt) t = latestReport();
      if (!t || !fs.existsSync(t))
        return json(e, {
          ok: !1,
          msg: scanState.finishedAt
            ? "本次扫描没有生成报告（可在日志里查看失败原因）"
            : "还没有扫描报告，先跑一次扫描",
        });
      try {
        if (
          scanState.startedAt &&
          fs.statSync(t).mtimeMs < scanState.startedAt - 1e3
        )
          return json(e, {
            ok: !1,
            msg: "本次扫描没有生成报告（不会打开上一次的旧报告）",
          });
      } catch {}
      let r = "";
      try {
        r = fs.readFileSync(t, "utf8");
      } catch (i) {
        return json(e, { ok: !1, msg: "报告读取失败：" + i.message });
      }
      return json(e, { ok: !0, text: r, path: t });
    }
    if (s === "/api/open") {
      const t = o.searchParams.get("path") || "";
      return json(e, { ok: openInExplorer(t) });
    }
    json(e, { ok: !1, msg: "not found" }, 404);
  });
let lastActive = Date.now();
function openBrowser(n) {
  if (!process.env.CAS_NO_BROWSER)
    try {
      const e = [
          path.join(
            process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)",
            "Microsoft\\Edge\\Application\\msedge.exe",
          ),
          path.join(
            process.env.ProgramFiles || "C:\\Program Files",
            "Microsoft\\Edge\\Application\\msedge.exe",
          ),
        ].find((t) => fs.existsSync(t)),
        o = loadCfg().win,
        s =
          o && o.w > 800 && o.h > 500
            ? `--window-size=${o.w},${o.h}`
            : "--window-size=1380,940";
      e
        ? spawn(e, [`--app=${n}`, s], { detached: !0, stdio: "ignore" }).unref()
        : spawn("cmd", ["/c", "start", "", n], {
            detached: !0,
            stdio: "ignore",
          }).unref();
    } catch {
      console.log(
        "\u6CA1\u80FD\u81EA\u52A8\u6253\u5F00\u6D4F\u89C8\u5668\uFF0C\u8BF7\u624B\u52A8\u8BBF\u95EE\uFF1A" +
          n,
      );
    }
}
function edgeAppRunning(n) {
  try {
    const e = `@(Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*--app=http://127.0.0.1:${n}/*' }).Count`,
      o = spawnSync(
        "powershell",
        ["-NoProfile", "-NonInteractive", "-Command", e],
        { encoding: "utf8", windowsHide: !0, timeout: 8e3 },
      );
    return Number(String((o && o.stdout) || "0").trim()) > 0;
  } catch {
    return !1;
  }
}
function pingPort(n, e = 250) {
  return new Promise((o) => {
    let s = !1;
    const t = (r) => {
      s || ((s = !0), o(r));
    };
    try {
      const r = http.get(
        { host: "127.0.0.1", port: n, path: "/api/ping", timeout: e },
        (i) => {
          let c = "";
          (i.setEncoding("utf8"),
            i.on("data", (d) => {
              c += d;
            }),
            i.on("end", () => {
              try {
                const d = JSON.parse(c);
                t(d && d.app === APP_TAG ? d : null);
              } catch {
                t(null);
              }
            }));
        },
      );
      (r.on("timeout", () => {
        try {
          r.destroy();
        } catch {}
        t(null);
      }),
        r.on("error", () => t(null)));
    } catch {
      t(null);
    }
  });
}
async function scanAlive() {
  const n = [];
  for (let o = PORT_FIRST; o <= PORT_LAST; o++) n.push(o);
  return (
    await Promise.all(
      n.map(async (o) => ({ port: o, info: await pingPort(o) })),
    )
  ).filter((o) => o.info);
}
async function findSelf() {
  const n = await scanAlive(),
    e = (t) =>
      String(t || "")
        .replace(/[\\/]+$/, "")
        .toLowerCase() === TOOL_DIR.replace(/[\\/]+$/, "").toLowerCase(),
    o = n.filter((t) => e(t.info.dir)).sort((t, r) => t.port - r.port),
    s = n.filter((t) => !e(t.info.dir));
  return { mine: o[0] || null, others: s };
}
function waitPortFree(n, e = 4e3) {
  const o = Date.now();
  return new Promise((s) => {
    const t = async () => {
      if (Date.now() - o > e) return s(!1);
      if (!(await pingPort(n, 200))) return s(!0);
      setTimeout(t, 200);
    };
    t();
  });
}
function killScanTree() {
  const c = scanChild;
  if (!c || !c.pid) return !1;
  scanChild = null;
  try {
    spawnSync("taskkill", ["/PID", String(c.pid), "/T", "/F"], {
      windowsHide: !0,
      stdio: "ignore",
    });
  } catch {
    try {
      c.kill("SIGKILL");
    } catch {}
  }
  return !0;
}
function shutdown(reason) {
  if (uiCloseTimer) (clearTimeout(uiCloseTimer), (uiCloseTimer = null));
  killScanTree();
  try {
    for (const c of sseClients) c.end();
  } catch {}
  (console.log(reason || "服务退出。"), process.exit(0));
}
function scheduleUiClose() {
  if (uiCloseTimer) clearTimeout(uiCloseTimer);
  uiCloseTimer = setTimeout(() => {
    if (((uiCloseTimer = null), sseClients.size)) return;
    shutdown("界面已关闭，服务退出。");
  }, 1e4);
}
(process.on("SIGINT", () => shutdown("收到 SIGINT，服务退出。")),
  process.on("SIGTERM", () => shutdown("收到 SIGTERM，服务退出。")),
  process.on("exit", killScanTree));
function parentAlive() {
  const p = process.ppid;
  if (!p || p <= 4) return !1;
  try {
    process.kill(p, 0);
    return !0;
  } catch (x) {
    return x && x.code === "EPERM" ? !0 : !1;
  }
}
async function main() {
  cleanupOldTempDirs();
  const e = process.argv.slice(2).includes("--probe"),
    o = path.join(TOOL_DIR, "server.js");
  let s = 0;
  try {
    s = fs.statSync(o).mtimeMs;
  } catch {}
  const { mine: t, others: r } = await findSelf();
  if (r.length) {
    const i = r.map((c) => `  \xB7 \u7AEF\u53E3 ${c.port}\uFF1A${c.info.dir}`)
      .join(`
`);
    (console.log(
      `\u63D0\u793A\uFF1A\u68C0\u6D4B\u5230\u53E6\u4E00\u4EFD\u5DE5\u5177\u6B63\u5728\u8FD0\u884C\uFF0C\u5B83\u5360\u7740\u7AEF\u53E3\uFF1A
` + i,
    ),
      console.log(
        "\u5982\u679C\u90A3\u662F\u65E7\u526F\u672C\uFF0C\u5148\u8FD0\u884C\u4E00\u6B21 \u5173\u95ED\u754C\u9762.bat\uFF0C\u518D\u542F\u52A8\u672C\u76EE\u5F55\u7684\u5DE5\u5177\u3002",
      ));
  }
  if (t) {
    if (!(s > 0 && t.info.startedAt && s > Number(t.info.startedAt) + 2e3)) {
      const d = `http://127.0.0.1:${t.port}/`;
      (console.log(
        "\u754C\u9762\u5DF2\u7ECF\u5728\u8FD0\u884C\uFF1A" +
          d +
          "\uFF08\u4E0D\u4F1A\u91CD\u590D\u542F\u52A8\uFF09",
      ),
        !process.env.CAS_NO_BROWSER &&
          !edgeAppRunning(t.port) &&
          openBrowser(d),
        process.exit(0));
    }
    console.log(
      "\u68C0\u6D4B\u5230 server.js \u6709\u66F4\u65B0\uFF0C\u6B63\u5728\u5173\u6389\u65E7\u7684\u670D\u52A1\u2026",
    );
    try {
      process.kill(Number(t.info.pid));
    } catch {}
    if (!(await waitPortFree(t.port, 4e3))) {
      try {
        spawnSync("taskkill", ["/PID", String(t.info.pid), "/T", "/F"], {
          windowsHide: !0,
          stdio: "ignore",
        });
      } catch {}
      await waitPortFree(t.port, 2e3);
    }
  }
  (e && process.exit(2), boot(PORT_FIRST));
}
function boot(n, e = 0) {
  (server.once("error", (o) => {
    if (o.code === "EADDRINUSE" && e < 20) return boot(n + 1, e + 1);
    (console.error("\u542F\u52A8\u5931\u8D25\uFF1A", o.message),
      process.exit(1));
  }),
    server.listen({ port: n, host: "127.0.0.1", exclusive: !0 }, () => {
      activePort = n;
      const o = `http://127.0.0.1:${n}/`;
      (console.log("CAS \u754C\u9762\u5DF2\u542F\u52A8\uFF1A" + o),
        openBrowser(o),
        setInterval(() => {
          if (!parentAlive()) shutdown("parent exited, service stop.");
          scanState.running ||
            sseClients.size > 0 ||
            (Date.now() - lastActive > 9e4 &&
              shutdown(
                "\u754C\u9762\u5DF2\u5173\u95ED\uFF0C\u670D\u52A1\u9000\u51FA\u3002",
              ));
        }, 15e3));
    }));
}
main();
