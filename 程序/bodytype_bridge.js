// S4S 桥接：读取 CASPart 官方部位（BodyType），映射到中文大类
// 流程：遍历扫描根目录所有 package -> 收集 CASPart 字节到临时 bin+index ->
//       调 s4s_parse.ps1（反射本机 S4Studio.dll 解析）-> 返回 inst -> 大类
"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const zlib = require("zlib");
const crypto = require("crypto");
const { execFileSync, spawn } = require("child_process");
const { categoryOf } = require("./bodytype_map");

const CAS_PART = 55242443; // 0x034AEECB
const MAX_PAYLOAD = 2 * 1024 * 1024;

// 部位识别缓存：inst -> BodyType 数值。同一部件的部位固定，跨次扫描复用，只反射新部件。
// 每套扫描目录各用一份缓存文件，来回切目录不会互相清空。
const BT_CACHE_DIR = path.join(__dirname, "输出");
const BT_CACHE_FILE = process.env.CAS_BT_CACHE || path.join(BT_CACHE_DIR, ".bodytype_cache.json");
let btCache = null;
let btSig = ""; // 包指纹：任何包增删/改数值都会变，变了就整表作废
let btCacheFile = BT_CACHE_FILE;

function cacheFileFor(rootDirs) {
  if (process.env.CAS_BT_CACHE) return process.env.CAS_BT_CACHE;
  try {
    const key = crypto.createHash("md5")
      .update(rootDirs.map(r => path.resolve(String(r)).toLowerCase()).sort().join("\n"))
      .digest("hex").slice(0, 10);
    return path.join(BT_CACHE_DIR, ".bodytype_cache_" + key + ".json");
  } catch { return BT_CACHE_FILE; }
}

function loadBtCache(file) {
  const f = file || btCacheFile;
  try {
    if (fs.existsSync(f)) {
      const o = JSON.parse(fs.readFileSync(f, "utf8"));
      if (o && o.map && typeof o.map === "object" && Object.keys(o.map).length) {
        btSig = String(o.sig || "");
        return o.map;
      }
      if (o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length) {
        btSig = "";
        return o;
      }
    }
  } catch {}
  // 换了一套扫描根目录时，当前缓存文件可能是新建的；
  // 把同目录里已有的部位缓存并进来，按 inst 复用，避免重新识别整库。
  try {
    const files = fs.readdirSync(BT_CACHE_DIR)
      .filter(n => /^\.bodytype_cache.*\.json$/i.test(n))
      .map(n => { const p = path.join(BT_CACHE_DIR, n); let t = 0; try { t = fs.statSync(p).mtimeMs; } catch {}; return { p, t }; })
      .sort((a, b) => a.t - b.t);
    const merged = {}; let sig = "";
    for (const x of files) {
      try {
        const o = JSON.parse(fs.readFileSync(x.p, "utf8"));
        const m = o && o.map && typeof o.map === "object" ? o.map : (o && typeof o === "object" && !Array.isArray(o) ? o : null);
        if (!m) continue;
        if (!sig && o && o.sig) sig = String(o.sig);
        Object.assign(merged, m);
      } catch {}
    }
    if (Object.keys(merged).length) { btSig = sig; return merged; }
  } catch {}
  return {};
}
function pkgSignature(rootDirs) {
  try {
    const pkgs = collectPackages(rootDirs).sort();
    const h = crypto.createHash("md5");
    for (const f of pkgs) {
      try { const st = fs.statSync(f); h.update(f + "|" + st.size + "|" + Math.round(st.mtimeMs) + "\n"); } catch {}
    }
    return h.digest("hex");
  } catch { return ""; }
}

function saveBtCache(file) {
  const f = file || btCacheFile;
  try {
    fs.mkdirSync(BT_CACHE_DIR, { recursive: true });
    fs.writeFileSync(f, JSON.stringify({ sig: btSig, map: btCache }), "utf8");
  } catch {}
}

function parseEntries(buf) {
  const u32 = s => buf.readUInt32LE(s);
  const count = u32(36);
  let idx = Number(buf.readBigUInt64LE(64));
  if (!idx) idx = u32(40);
  const flags = u32(idx); idx += 4;
  const fixed = {};
  for (let i = 0; i < 3; i++) if (flags & (1 << i)) { fixed[i] = u32(idx); idx += 4; }
  const out = [];
  for (let i = 0; i < count; i++) {
    const g = []; let h = idx;
    for (let k = 0; k < 8; k++) {
      if (k in fixed) g[k] = fixed[k]; else { g[k] = u32(h); h += 4; }
    }
    idx = h;
    // 0 kind,1 group,2 hi,3 lo,4 offset,5 size,6 size2,7 comp
    const [kind, group, hi, lo, off, size, size2, comp] = g;
    const ctype = comp & 0xFFFF;
    const sz = ctype === 0xFFFF ? size2 : (size & 0x7FFFFFFF);
    let raw = null;
    if (sz && sz <= MAX_PAYLOAD) {
      const bufSlice = buf.slice(off, off + sz);
      if (ctype === 23106) { try { raw = zlib.inflateSync(bufSlice); } catch { raw = null; } }
      else raw = bufSlice;
    }
    out.push({ kind, hi, lo, raw });
  }
  return out;
}

function collectPackages(rootDirs, acc = []) {
  for (const root of rootDirs) {
    let entries;
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const p = path.join(root, e.name);
      if (e.isDirectory()) {
        if (/^(备份|backup|bak|旧版|old|_backup)$/i.test(e.name)) continue;
        collectPackages([p], acc);
      } else if (/\.package$/i.test(e.name)) acc.push(p);
    }
  }
  return acc;
}

// S4S dll 路径记忆：找到一次就记住，之后直接复用，避免每次全盘搜
const S4S_PATH_FILE = path.join(BT_CACHE_DIR, ".s4s_dll_path.txt");
function readSavedDllPath() {
  try {
    const p = fs.readFileSync(S4S_PATH_FILE, "utf8").trim();
    if (p && fs.existsSync(p) && /S4Studio\.dll$/i.test(p)) return p;
  } catch {}
  return null;
}
function saveDllPath(p) {
  try { fs.mkdirSync(BT_CACHE_DIR, { recursive: true }); fs.writeFileSync(S4S_PATH_FILE, p, "utf8"); } catch {}
}

// Node 侧探测 S4Studio.dll（Node 读 UTF-8 中文路径正常）
function findS4SDll() {
  if (process.env.S4S_DLL && fs.existsSync(process.env.S4S_DLL)) return process.env.S4S_DLL;

  // 0. 上次找到并记住的路径
  const saved = readSavedDllPath();
  if (saved) return saved;

  const roots = [];
  const push = p => { try { if (fs.existsSync(p)) roots.push(p); } catch {} };
  // 常见安装位置优先，避免一上来就全盘遍历
  push(path.join(os.homedir(), "Desktop"));
  push(path.join(os.homedir(), "Documents"));
  push(path.join(os.homedir(), "Downloads"));
  for (const drv of ["C:", "D:", "E:", "F:"]) {
    push(path.join(drv, "Program Files", "Sims 4 Studio"));
    push(path.join(drv, "Program Files (x86)", "Sims 4 Studio"));
    push(path.join(drv, "Program Files", "Sims4Studio"));
    push(path.join(drv, "Sims 4 Studio"));
    push(path.join(drv, "模拟人生4"));
    push(path.join(drv, "模拟人生4", "工具类"));
    push(path.join(drv, "The Sims 4"));
  }
  // 环境变量指定盘根再兜底（默认整盘慢搜放最后）
  if (process.env.S4S_SEARCH_DRIVE) push(process.env.S4S_SEARCH_DRIVE);

  const walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isFile() && e.name === "S4Studio.dll") return p;
    }
    if (depth <= 0) return null;
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const hit = walk(path.join(dir, e.name), depth - 1);
      if (hit) return hit;
    }
    return null;
  };

  for (const r of roots) {
    const hit = walk(r, 4);
    if (hit) { saveDllPath(hit); return hit; }
  }
  return null;
}

// 从用户选中的程序（Sims4Studio.exe / S4Studio.exe）或 dll 定位实际解析库 dll
function resolveDllFromChoice(choice) {
  try {
    if (!choice || !fs.existsSync(choice)) return null; const st = fs.statSync(choice);
    if (st.isDirectory()) { const dir = choice, dlls = fs.readdirSync(dir).filter(n => /\.dll$/i.test(n)), prefer = dlls.find(n => /^S4Studio\.dll$/i.test(n)), any = dlls.find(n => /S4Studio.*\.dll$/i.test(n)); const p = prefer ? path.join(dir, prefer) : any ? path.join(dir, any) : null; if (p) saveDllPath(p); return p; }
    const ext = path.extname(choice).toLowerCase();
    if (ext === ".dll") { saveDllPath(choice); return choice; }
    if (ext === ".exe") {
      const dir = path.dirname(choice);
      const dlls = fs.readdirSync(dir).filter(n => /\.dll$/i.test(n));
      const prefer = dlls.find(n => /^S4Studio\.dll$/i.test(n));
      if (prefer) { const p = path.join(dir, prefer); saveDllPath(p); return p; }
      const any = dlls.find(n => /S4Studio.*\.dll$/i.test(n));
      if (any) { const p = path.join(dir, any); saveDllPath(p); return p; }
    }
  } catch {}
  return null;
}

// 探测本机 S4S dll 是否可用
function s4sAvailable() {
  return !!findS4SDll();
}

// 定位 pwsh 7（.NET 6 程序集无法被 Windows PowerShell 5.1 加载）
function findPwsh() {
  // 1. 工具自带的便携 PowerShell 7（随工具打包，他人电脑无需另装）
  const bundled = path.join(__dirname, "..", "运行环境", "pwsh", "pwsh.exe");
  if (fs.existsSync(bundled)) return bundled;
  // 2. 环境变量指定
  if (process.env.PWSH_PATH && fs.existsSync(process.env.PWSH_PATH)) return process.env.PWSH_PATH;
  const cands = [
    "C:\\Program Files\\PowerShell\\7\\pwsh.exe",
    "C:\\Program Files\\PowerShell\\7-preview\\pwsh.exe"
  ];
  for (const c of cands) if (fs.existsSync(c)) return c;
  // 3. Doubao sandbox 运行时 bases 下的 pwsh
  try {
    const base = path.join(os.homedir(), "AppData", "Local", "Doubao", "User Data", "sandbox_runtime", "bases");
    if (fs.existsSync(base)) {
      for (const d of fs.readdirSync(base)) {
        const p = path.join(base, d, "pwsh", "pwsh.exe");
        if (fs.existsSync(p)) return p;
      }
    }
  } catch {}
  return "pwsh"; // 回退 PATH
}

// 老版 S4S 基于 .NET Framework，内置 pwsh 7 可能加载失败；退回系统自带 PowerShell 5.1
function findWindowsPowerShell() {
  const p = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  return fs.existsSync(p) ? p : null;
}

// 调 PowerShell 反射库逐件解析，边跑边把进度透传成 @@PROG（异步，才能实时看进度）
function runReflect(pwsh, ps1, binPath, indexPath, resultPath, dll, total) {
  return new Promise(function (resolve) {
    const args = [
      "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", ps1,
      "-BinPath", binPath, "-IndexPath", indexPath, "-ResultPath", resultPath, "-DllPath", dll
    ];
    let ch;
    try { ch = spawn(pwsh, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true }); }
    catch (e) { resolve({ code: -1, out: "", err: String(e && e.message) }); return }

    let out = "", err = "", buf = "", lastPct = -1;
    const done = (code, note) => {
      clearTimeout(timer);
      try { ch.stdout && ch.stdout.removeAllListeners(); } catch {}
      resolve({ code: code, out: out, err: err, note: note || "" });
    };
    const timer = setTimeout(function () { try { ch.kill() } catch {} }, 1800000);

    ch.stdout.setEncoding("utf8");
    ch.stdout.on("data", function (d) {
      out += d;
      buf += d;
      const rows = buf.split(/\r?\n/); buf = rows.pop();
      for (const row of rows) {
        const m = /^PROG\s+(\d+)\/(\d+)$/.exec(row.trim());
        if (!m) continue;
        const i = Number(m[1]), n = Number(m[2]) || total || 1;
        const pct = Math.max(0, Math.min(100, Math.round(i / n * 100)));
        if (pct === lastPct) continue;
        lastPct = pct;
        console.log("@@PROG scan " + (74 + Math.round(pct / 100 * 15)) + " 正在识别部位 " + i + "/" + n);
      }
    });
    ch.stderr.setEncoding("utf8");
    ch.stderr.on("data", function (d) { err += d });
    ch.on("error", function (e) { done(-1, String(e && e.message)) });
    ch.on("close", function (code) { done(typeof code === "number" ? code : -1) });
  });
}

function reflectWorkerCount(total) {
  const env = parseInt(process.env.CAS_REFLECT_WORKERS || "0", 10);
  if (env > 0) return Math.max(1, Math.min(8, env));
  const min = parseInt(process.env.CAS_REFLECT_MIN || "30000", 10);
  if (!total || total < min) return 1;
  const cpu = Math.max(1, (os.cpus() || []).length || 4);
  return Math.max(1, Math.min(4, cpu));
}

// 4 路并行反射：把 index/bin 按字节均衡切片，各跑一个 PowerShell，最后合并 result JSON。
// 单个进程的 S4S 反射是冷启动瓶颈；多进程能明显缩短第一次识别时间。
function runReflectParallel(pwsh, ps1, binPath, indexPath, resultPath, dll, total) {
  return new Promise(function (resolve) {
    let items = [];
    let bin = null;
    try { items = JSON.parse(fs.readFileSync(indexPath, "utf8")); } catch (e) {
      resolve({ code: -1, out: "", err: "读取反射索引失败：" + (e && e.message), note: "" });
      return;
    }
    if (!Array.isArray(items) || !items.length) { resolve({ code: -2, out: "", err: "没有待反射部件", note: "" }); return; }
    const want = reflectWorkerCount(total || items.length);
    if (want <= 1) { resolve({ code: -2, out: "", err: "单进程模式", note: "" }); return; }
    try { bin = fs.readFileSync(binPath); } catch (e) {
      resolve({ code: -1, out: "", err: "读取反射 bin 失败：" + (e && e.message), note: "" });
      return;
    }
    const buckets = Array.from({ length: want }, () => ({ items: [], bytes: 0 }));
    for (const it of items) {
      let b = buckets[0];
      for (const x of buckets) if (x.bytes < b.bytes) b = x;
      b.items.push(it); b.bytes += it.len || 0;
    }
    const jobs = [];
    const tmp = path.dirname(resultPath);
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (!b.items.length) continue;
      const chunkBin = path.join(tmp, "reflect_" + i + ".bin");
      const chunkIndex = path.join(tmp, "reflect_" + i + ".json");
      const chunkResult = path.join(tmp, "reflect_" + i + ".result.json");
      const out = Buffer.allocUnsafe(b.bytes);
      const arr = [];
      let off = 0;
      for (const it of b.items) {
        const len = it.len || 0;
        if (it.off < 0 || it.off + len > bin.length) {
          resolve({ code: -1, out: "", err: "反射切片越界：" + it.inst, note: "" });
          return;
        }
        bin.copy(out, off, it.off, it.off + len);
        arr.push({ inst: it.inst, off, len, file: it.file });
        off += len;
      }
      fs.writeFileSync(chunkBin, out);
      fs.writeFileSync(chunkIndex, JSON.stringify(arr));
      jobs.push({ i, bin: chunkBin, index: chunkIndex, result: chunkResult, code: null, out: "", err: "", done: 0, n: arr.length });
    }
    if (!jobs.length) { resolve({ code: -2, out: "", err: "没有切片", note: "" }); return; }
    console.log("   · 部位反射并行：" + items.length + " 件，" + jobs.length + " 路");
    let left = jobs.length, settled = false;
    let done = 0, lastPct = -1, stderr = "";
    const finish = function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const bad = jobs.filter(function (j) { return j.code !== 0; });
      if (bad.length) {
        resolve({ code: -1, out: jobs.map(function (j) { return j.out; }).join("\n"), err: stderr || ("并行反射失败：" + bad.length + " 路退出异常"), note: "" });
        return;
      }
      const merged = {};
      try {
        for (const j of jobs) {
          const o = JSON.parse(fs.readFileSync(j.result, "utf8"));
          for (const k of Object.keys(o)) merged[k] = o[k];
        }
        fs.writeFileSync(resultPath, JSON.stringify(merged), "utf8");
      } catch (e) {
        resolve({ code: -1, out: jobs.map(function (j) { return j.out; }).join("\n"), err: "合并反射结果失败：" + (e && e.message), note: "" });
        return;
      }
      let ok = 0, fail = 0, sec = 0, ver = "";
      for (const j of jobs) {
        const m = /OK=(\d+)\s+FAIL=(\d+)/.exec(j.out || "");
        if (m) { ok += Number(m[1]); fail += Number(m[2]); }
        const s = /SEC=([\d.]+)/.exec(j.out || "");
        if (s) sec += Number(s[1]) || 0;
        if (!ver) { const v = /S4S_VER=([^\r\n]*)/.exec(j.out || ""); if (v) ver = v[1].trim(); }
      }
      resolve({ code: 0, out: ("S4S_VER=" + ver + "\nOK=" + ok + " FAIL=" + fail + " SEC=" + sec.toFixed(2) + "\n" + jobs.map(function (j) { return j.out; }).join("\n")), err: stderr, note: "" });
    };
    const timer = setTimeout(function () {
      try { for (const j of jobs) if (j.proc) j.proc.kill(); } catch {}
      resolve({ code: -1, out: "", err: "并行反射超过 30 分钟，已终止", note: "" });
    }, 1800000);
    jobs.forEach(function (j) {
      let proc;
      try {
        proc = spawn(pwsh, ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", ps1, "-BinPath", j.bin, "-IndexPath", j.index, "-ResultPath", j.result, "-DllPath", dll], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
      } catch (e) {
        j.code = -1; j.err = String(e && e.message); left--; if (left <= 0) finish(); return;
      }
      j.proc = proc;
      let buf = "";
      proc.stdout.setEncoding("utf8");
      proc.stdout.on("data", function (d) {
        j.out += d; buf += d;
        const rows = buf.split(/\r?\n/); buf = rows.pop();
        for (const row of rows) {
          const m = /^PROG\s+(\d+)\/(\d+)$/.exec(row.trim());
          if (!m) continue;
          j.done = Number(m[1]) || 0;
          done = 0;
          for (const x of jobs) done += x.done || 0;
          const pct = Math.max(0, Math.min(100, Math.round(done / Math.max(1, items.length) * 100)));
          if (pct !== lastPct) { lastPct = pct; console.log("@@PROG scan " + (74 + Math.round(pct / 100 * 15)) + " 正在识别部位 " + done + "/" + items.length); }
        }
      });
      proc.stderr.setEncoding("utf8");
      proc.stderr.on("data", function (d) { j.err += d; stderr += d; });
      proc.on("error", function (e) { j.err = String(e && e.message); });
      proc.on("close", function (code) { j.code = typeof code === "number" ? code : -1; left--; if (left <= 0) finish(); });
    });
  });
}

async function runReflectSmart(pwsh, ps1, binPath, indexPath, resultPath, dll, total) {
  const n = reflectWorkerCount(total || 0);
  if (n <= 1) return runReflect(pwsh, ps1, binPath, indexPath, resultPath, dll, total);
  let r;
  try { r = await runReflectParallel(pwsh, ps1, binPath, indexPath, resultPath, dll, total); }
  catch (e) { r = { code: -1, out: "", err: String(e && e.message), note: "" }; }
  if (r.code === 0) return r;
  if (String(r.out || "").includes("S4S_LOAD_FAIL")) return r;
  console.log("   · 并行反射失败，回退单进程：" + String(r.err || r.out || "").replace(/\s+/g, " ").slice(0, 160));
  return runReflect(pwsh, ps1, binPath, indexPath, resultPath, dll, total);
}

/**
 * 扫描根目录，返回 { inst: 大类中文 } 映射；桥接不可用时返回空对象 + fallback 标记。
 * @param {string[]} rootDirs
 * @returns {{ map: Object, fallback: boolean, total: number, ok: number }}
 */
async function resolveBodyTypes(rootDirs, preInsts, pkgOf) {
  btCacheFile = cacheFileFor(rootDirs);
  btCache = loadBtCache(btCacheFile);
  { const _sig = pkgSignature(rootDirs);
    if (_sig) {
      if (btSig && _sig !== btSig) console.log("   · CC 包有改动：沿用已有部位缓存，只补新部件");
      btSig = _sig;
    } }
  let reflected = 0;
  let usedLegacy = false;
  let s4sVer = "";
  let s4sSec = 0; // 本次真正送反射的件数（区别于"缓存里本来就有"的命中数）
  let hit0 = 0;      // 进来时缓存已命中多少件，全程不变，用于对外汇报
  let scopePkgs = null;
  // 快速路径：扫描阶段已收集全部 inst，若它们都已缓存，直接返回，不重读任何包
  if (preInsts && typeof preInsts.forEach === "function") {
    let _t = 0, _c = 0; const _miss = [];
    preInsts.forEach(function (inst) { _t++; if (btCache[inst] !== undefined) _c++; else _miss.push(inst); });
    hit0 = _c;
    if (_t > 0 && _miss.length === 0) {
      const _m = {};
      preInsts.forEach(function (inst) { const _bt = btCache[inst]; if (_bt !== undefined) _m[inst] = categoryOf(_bt); });
      return { map: _m, fallback: false, total: _t, ok: Object.keys(_m).length, cached: _c, reflected: 0, legacy: false, version: "", sec: 0 };
    }
    // 只读未缓存部件所在的包，不把全部包重读一遍
    if (_t > 0 && pkgOf && typeof pkgOf.get === "function") {
      const _pk = new Set(); let _found = true;
      for (const m of _miss) { const p = pkgOf.get(m); if (p) _pk.add(p); else { _found = false; break; } }
      if (_found && _pk.size) scopePkgs = [..._pk];
    }
  }
  const packages = scopePkgs || collectPackages(rootDirs);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cas_bodytype_"));
  const binPath = path.join(tmpDir, "all_casp.bin");
  const indexPath = path.join(tmpDir, "index.json");
  const resultPath = path.join(tmpDir, "result.json");

  try {
  // 注意：这里不能再 loadBtCache() 覆盖内存表，否则刚判定作废的旧缓存会被重新读回来
  const index = [];
  const seen = new Set(); // 按 inst 去重：同一件 CC 被重复安装多份时只解析一次
  const allInsts = [];
  const seenIdx = new Set();
  let total = 0;
  let cached = 0;

  // 多线程并行读包：一次读包把 CASPart raw 拼成 bin，比串行快数倍
  let _parOk = false;
  try {
    const jobFile = path.join(tmpDir, "pkgs.json");
    fs.writeFileSync(jobFile, JSON.stringify(packages), "utf8");
    execFileSync(process.execPath, [path.join(__dirname, "bodytype_reader.js"), jobFile, tmpDir, binPath, indexPath], { stdio: "inherit", env: process.env });
    _parOk = true;
  } catch (e) {
    console.log("   · 部位读包并行失败，回退单线程：" + (e && e.message));
  }

  if (_parOk) {
    let meta = { insts: [], items: [] };
    try { meta = JSON.parse(fs.readFileSync(path.join(tmpDir, "meta.json"), "utf8")); } catch {}
    for (const inst of meta.insts) {
      if (seen.has(inst)) continue;
      seen.add(inst); allInsts.push(inst); total++;
      if (btCache[inst] !== undefined) cached++;
    }
    for (const it of meta.items) {
      if (seenIdx.has(it.inst)) continue;
      seenIdx.add(it.inst);
      if (btCache[it.inst] === undefined) index.push(it);
    }
    fs.writeFileSync(indexPath, JSON.stringify(index), "utf8");
  } else {
    let off = 0;
    const binFd = fs.openSync(binPath, "w");
    for (const pkg of packages) {
      let buf;
      try { buf = fs.readFileSync(pkg); } catch { continue; }
      let entries;
      try { entries = parseEntries(buf); } catch { continue; }
      for (const e of entries) {
        if (e.kind !== CAS_PART || !e.raw || e.raw.length < 40) continue;
        const inst = (BigInt(e.hi) << 32n | BigInt(e.lo)).toString();
        if (seen.has(inst)) continue;
        seen.add(inst);
        allInsts.push(inst);
        total++;
        if (btCache[inst] !== undefined) { cached++; continue; }
        fs.writeSync(binFd, e.raw, 0, e.raw.length, off);
        index.push({ inst, off, len: e.raw.length, file: path.basename(pkg) });
        off += e.raw.length;
      }
    }
    fs.closeSync(binFd);
    fs.writeFileSync(indexPath, JSON.stringify(index), "utf8");
  }

  const map = {};
  if (total === 0) { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {} return { map, fallback: true, total: 0, ok: 0, cached: 0, reflected: 0, legacy: false, version: "", sec: 0 }; }

  const dll = findS4SDll();
  let available = !!dll;
  // 仅当存在缓存未命中的部件、且 dll 可用时才调反射
  if (index.length && dll) {
    let _hitAll = cached;
    if (preInsts && preInsts.size) { _hitAll = 0; preInsts.forEach(function (i) { if (btCache[i] !== undefined) _hitAll++ }); }
    reflected = index.length;
    console.log("@@PROG scan 72 正在识别部位（本次待识别 " + index.length + " 件，缓存已有 " + _hitAll + " 件）");
    const ps1 = path.join(__dirname, "s4s_parse.ps1");
    const pwsh = findPwsh();
    let r = await runReflectSmart(pwsh, ps1, binPath, indexPath, resultPath, dll, index.length);
    let stdout = r.out || "";
    // 内置 pwsh 7 加载不了老版 S4S（.NET Framework）时，自动换系统 PowerShell 5.1 再试一次
    if (stdout.includes("S4S_LOAD_FAIL")) {
      const legacy = findWindowsPowerShell();
      if (legacy && path.resolve(legacy).toLowerCase() !== path.resolve(pwsh).toLowerCase()) {
        console.log("   · 内置 PowerShell 7 加载 S4S 失败，改用系统 PowerShell 5.1 重试");
        usedLegacy = true;
        r = await runReflectSmart(legacy, ps1, binPath, indexPath, resultPath, dll, index.length);
        stdout = r.out || "";
      }
    }
    const _ver = /S4S_VER=([^\r\n]*)/.exec(stdout);
    if (_ver && _ver[1].trim()) s4sVer = _ver[1].trim();
    const _sec = /SEC=([\d.]+)/.exec(stdout);
    if (_sec) s4sSec = Number(_sec[1]) || 0;
    const _m = /OK=(\d+)\s+FAIL=(\d+)/.exec(stdout);
    if (_m) console.log("   ✓ S4S 解析：成功 " + _m[1] + " 件，失败 " + _m[2] + " 件" + (s4sVer ? "（S4S v" + s4sVer + "）" : "") + (s4sSec ? "，耗时 " + s4sSec + " 秒" : ""));
    if (r.code !== 0 || stdout.includes("S4S_DLL_NOT_FOUND") || stdout.includes("S4S_TYPE_NOT_FOUND") || stdout.includes("S4S_LOAD_FAIL")) {
      available = false;
    } else {
      try {
        const res = JSON.parse(fs.readFileSync(resultPath, "utf8"));
        for (const [inst, bt] of Object.entries(res)) btCache[inst] = bt;
        saveBtCache();
      } catch { available = false; }
    }
  } else if (!dll) {
    available = false;
  }

  for (const inst of allInsts) {
    const bt = btCache[inst];
    if (bt !== undefined) map[inst] = categoryOf(bt);
  }
  // 只读了部分包时，把其余已缓存部件也补进 map，保证总数与识别结果完整
  let _decl = total;
  if (preInsts && typeof preInsts.forEach === "function" && preInsts.size) {
    preInsts.forEach(function (inst) { const bt = btCache[inst]; if (bt !== undefined) map[inst] = categoryOf(bt); });
    _decl = preInsts.size;
    cached = hit0; // 只保留"进来时就命中"的数量，本次反射的另算 reflected，避免把反射结果冒充成缓存命中
  }

  return { map, fallback: !available, total: _decl, ok: Object.keys(map).length, cached, reflected, legacy: usedLegacy, version: s4sVer, sec: s4sSec };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
}

module.exports = { resolveBodyTypes, s4sAvailable, findS4SDll, resolveDllFromChoice, findPwsh, collectPackages, runReflect, runReflectParallel, runReflectSmart };
