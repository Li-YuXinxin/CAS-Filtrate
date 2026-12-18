// 处理 OneDrive 重定向后的 Mods 路径。
// 只做路径解析，不创建、不删除任何文件。
const fs = require("fs");
const path = require("path");
const os = require("os");

let docsCache = null;

function norm(p) {
  return String(p || "").trim().replace(/[\\/]+$/, "");
}

function same(a, b) {
  return norm(a).toLowerCase() === norm(b).toLowerCase();
}

function isOneDrivePath(p) {
  const s = norm(p);
  if (/[\\/]OneDrive(?: - [^\\/]+)?[\\/]/i.test(s)) return true;
  for (const k of ["OneDrive", "OneDriveConsumer", "OneDriveCommercial", "OneDriveBusiness"]) {
    const root = norm(process.env[k] || "");
    if (root && s.toLowerCase().startsWith(root.toLowerCase() + "\\")) return true;
  }
  return false;
}

function add(list, set, p) {
  const s = norm(p);
  if (!s) return;
  const key = s.toLowerCase();
  if (set.has(key)) return;
  set.add(key);
  list.push(s);
}

function knownDocuments() {
  if (docsCache) return docsCache;
  const home = os.homedir();
  const list = [];
  const set = new Set();
  // 系统 Known Folder 才是权威：OneDrive 重定向后，它直接返回 OneDrive\Documents。
  let real = "";
  try {
    const { execFileSync } = require("child_process");
    real = String(execFileSync("powershell", [
      "-NoProfile", "-NonInteractive", "-Command",
      "[Environment]::GetFolderPath('MyDocuments')"
    ], { encoding: "utf8", windowsHide: true, timeout: 3000 }) || "").trim();
  } catch {}
  if (real) add(list, set, real);
  for (const name of ["Documents", "文档"]) {
    const p = path.join(home, name);
    try {
      if (fs.existsSync(p)) add(list, set, fs.realpathSync.native ? fs.realpathSync.native(p) : fs.realpathSync(p));
    } catch {}
  }
  try {
    for (const ent of fs.readdirSync(home, { withFileTypes: true })) {
      if (!ent.isDirectory() || !/^OneDrive(?: - .+)?$/i.test(ent.name)) continue;
      for (const name of ["Documents", "文档"]) {
        const p = path.join(home, ent.name, name);
        if (fs.existsSync(p)) add(list, set, p);
      }
    }
  } catch {}
  for (const k of ["OneDrive", "OneDriveConsumer", "OneDriveCommercial", "OneDriveBusiness"]) {
    const root = norm(process.env[k] || "");
    if (!root) continue;
    for (const name of ["Documents", "文档"]) {
      const p = path.join(root, name);
      if (fs.existsSync(p)) add(list, set, p);
    }
  }
  for (let code = 67; code <= 90; code++) {
    const drive = String.fromCharCode(code) + ":\\";
    try {
      if (!fs.existsSync(drive)) continue;
    } catch { continue; }
    for (const name of ["Documents", "文档"]) {
      const p = path.join(drive, name);
      if (fs.existsSync(p)) add(list, set, p);
    }
  }
  docsCache = list;
  return list;
}

function candidateMods() {
  const out = [];
  const set = new Set();
  for (const base of knownDocuments()) {
    for (const p of [
      path.join(base, "Electronic Arts", "The Sims 4", "Mods"),
      path.join(base, "Mods")
    ]) {
      try {
        if (fs.existsSync(p) && fs.statSync(p).isDirectory()) add(out, set, p);
      } catch {}
    }
  }
  return out;
}

function hasGameVersion(mods) {
  try {
    return fs.existsSync(path.join(path.dirname(mods), "GameVersion.txt"));
  } catch { return false; }
}

function topPackageCount(mods) {
  try {
    return fs.readdirSync(mods, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".package")).length;
  } catch { return 0; }
}

function modsMtime(mods) {
  try { return fs.statSync(mods).mtimeMs || 0; } catch { return 0; }
}

function rank(p) {
  return [hasGameVersion(p) ? 1 : 0, topPackageCount(p), modsMtime(p)];
}

function better(a, b) {
  const ra = rank(a), rb = rank(b);
  for (let i = 0; i < ra.length; i++) {
    if (ra[i] !== rb[i]) return ra[i] > rb[i];
  }
  return false;
}

function bestCandidate(exclude) {
  let best = "";
  for (const p of candidateMods()) {
    if (exclude && same(p, exclude)) continue;
    if (!best || better(p, best)) best = p;
  }
  return best;
}

function isEA(mods) {
  return /[\\/]Electronic Arts[\\/]The Sims 4[\\/]Mods$/i.test(norm(mods));
}

function resolveModsPath(chosen) {
  const oldPath = norm(chosen);
  const candidates = candidateMods();
  let actual = "";
  let redirected = false;
  let msg = "";

  if (oldPath) {
    try {
      if (fs.existsSync(oldPath) && fs.statSync(oldPath).isDirectory()) actual = oldPath;
    } catch {}
  }

  if (actual) {
    // 只在“明显是同一套 Electronic Arts\The Sims 4\Mods”时自动改指，
    // 不碰用户自己另选的备份目录。
    if (isEA(actual)) {
      const primaryBase = knownDocuments()[0] || "";
      const primaryMods = primaryBase ? path.join(primaryBase, "Electronic Arts", "The Sims 4", "Mods") : "";
      try {
        if (primaryMods && fs.existsSync(primaryMods) && fs.statSync(primaryMods).isDirectory() && !same(primaryMods, actual)) {
          actual = primaryMods;
          redirected = true;
          msg = "检测到 Mods 路径被 OneDrive 重定向，已切到系统实际使用的 Mods";
        }
      } catch {}
      if (!redirected) {
        const best = bestCandidate(actual);
        if (best) {
          const chosenVer = hasGameVersion(actual);
          const bestVer = hasGameVersion(best);
          const oneDriveChanged = isOneDrivePath(actual) !== isOneDrivePath(best);
          if ((!chosenVer && bestVer) || oneDriveChanged) {
            actual = best;
            redirected = true;
            msg = "检测到 Mods 路径被 OneDrive 重定向，已切到系统实际使用的 Mods";
          }
        }
      }
    }
  } else {
    actual = bestCandidate("");
    if (actual) msg = "已按系统 Documents 实际位置定位到 Mods";
  }

  return {
    path: actual,
    redirected,
    oldPath,
    msg,
    candidates
  };
}

module.exports = {
  resolveModsPath,
  candidateMods,
  knownDocuments,
  isOneDrivePath
};
