const fs = require("fs");
const path = require("path");

const RESERVED = /[,:#]/;
const BAD_NAME = /[\/\\:*?"<>|]/;

function safeRoots(roots) {
  return (Array.isArray(roots) ? roots : [])
    .map((v) => String(v || "").trim())
    .filter((v) => v && fs.existsSync(v) && fs.statSync(v).isDirectory());
}

function suggestName(oldName) {
  const name = String(oldName || "")
    .replace(/[,:#]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/g, "")
    .trim();
  return name || "未命名";
}

function isInside(root, dir) {
  const r = path.resolve(root).toLowerCase();
  const d = path.resolve(dir).toLowerCase();
  return d.startsWith(r + path.sep.toLowerCase());
}

function collect(roots) {
  const items = [];
  const seen = new Set();
  const walk = (dir, root, depth) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (!ent.isDirectory() || ent.isSymbolicLink()) continue;
      const full = path.join(dir, ent.name);
      if (seen.has(full.toLowerCase())) continue;
      seen.add(full.toLowerCase());
      if (RESERVED.test(ent.name)) {
        const suggested = suggestName(ent.name);
        items.push({
          dir: full,
          root,
          rel: path.relative(root, full),
          oldName: ent.name,
          newName: suggested,
          depth,
          conflict: suggested !== ent.name && fs.existsSync(path.join(dir, suggested)),
        });
      }
      walk(full, root, depth + 1);
    }
  };
  for (const root of roots) walk(root, root, 1);

  const group = new Map();
  for (const item of items) {
    const key = path.dirname(item.dir).toLowerCase() + "\u0000" + item.newName.toLowerCase();
    group.set(key, (group.get(key) || 0) + 1);
  }
  for (const item of items) {
    const key = path.dirname(item.dir).toLowerCase() + "\u0000" + item.newName.toLowerCase();
    item.duplicate = item.newName !== item.oldName && group.get(key) > 1;
  }
  return items.sort((a, b) => a.dir.localeCompare(b.dir, "zh-CN"));
}

function preview(roots) {
  const clean = safeRoots(roots);
  if (!clean.length) return { ok: false, msg: "没有可检查的扫描根目录", items: [] };
  const items = collect(clean);
  return { ok: true, roots: clean, items };
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function apply(items, roots) {
  const clean = safeRoots(roots);
  if (!clean.length) return { ok: false, msg: "没有可修正的扫描根目录", renamed: [], skipped: [], errors: [] };
  const input = Array.isArray(items) ? items : [];
  const ordered = input.slice().sort((a, b) => String(b.dir || "").length - String(a.dir || "").length);
  const renamed = [];
  const skipped = [];
  const errors = [];
  const logLines = [
    "CAS 主标签筛选 · 符号修正日志",
    "============================================================",
    `修正时间：${new Date().toLocaleString("zh-CN", { hour12: false })}`,
    `扫描根：${clean.join(" | ")}`,
    "",
  ];

  for (const item of ordered) {
    const dir = String((item && item.dir) || "");
    const oldName = String((item && item.oldName) || "");
    const newName = String((item && item.newName) || "").trim();
    if (!dir || !oldName || !newName) {
      skipped.push({ dir, oldName, newName, reason: "参数不完整" });
      continue;
    }
    if (!clean.some((root) => isInside(root, dir))) {
      skipped.push({ dir, oldName, newName, reason: "不在扫描根内" });
      continue;
    }
    if (path.basename(dir) !== oldName) {
      skipped.push({ dir, oldName, newName, reason: "文件夹名已变化" });
      continue;
    }
    if (!newName || BAD_NAME.test(newName) || newName === "." || newName === "..") {
      skipped.push({ dir, oldName, newName, reason: "新名称含非法符号或为空" });
      continue;
    }
    const parent = path.dirname(dir);
    const target = path.join(parent, newName);
    if (target === dir) {
      skipped.push({ dir, oldName, newName, reason: "新旧名称相同" });
      continue;
    }
    if (fs.existsSync(target)) {
      skipped.push({ dir, oldName, newName, reason: "目标文件夹已存在，未覆盖" });
      continue;
    }
    try {
      fs.renameSync(dir, target);
      renamed.push({ oldDir: dir, newDir: target, oldName, newName });
      logLines.push(`[成功] ${dir}  ->  ${target}`);
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      errors.push({ dir, oldName, newName, reason: msg });
      logLines.push(`[失败] ${dir}  ->  ${target}  ${msg}`);
    }
  }

  for (const skip of skipped) logLines.push(`[跳过] ${skip.dir}  ${skip.reason}`);
  for (const err of errors) logLines.push(`[错误] ${err.dir}  ${err.reason}`);
  let log = "";
  try {
    const logDir = path.join(path.dirname(__dirname), "输出");
    fs.mkdirSync(logDir, { recursive: true });
    log = path.join(logDir, `符号修正_${stamp()}.txt`);
    fs.writeFileSync(log, logLines.join("\r\n") + "\r\n", "utf8");
  } catch {
    log = "";
  }
  return {
    ok: true,
    total: input.length,
    renamed,
    skipped,
    errors,
    log,
    msg: `已改名 ${renamed.length} 个，跳过 ${skipped.length} 个，失败 ${errors.length} 个`,
  };
}

module.exports = { preview, apply };
