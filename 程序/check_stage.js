const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function firstRaw(file) {
  const b = fs.readFileSync(file);
  let idx = b.readUInt32LE(64);
  if (idx === 0xffffffff) idx = b.readUInt32LE(68);
  const flags = b.readUInt32LE(idx); idx += 4;
  const sizes = {};
  for (let i = 0; i < 3; i++) if (flags & (1 << i)) { sizes[i] = b.readUInt32LE(idx); idx += 4; }
  const f = []; let p = idx;
  for (let j = 0; j < 8; j++) {
    if (j in sizes) f[j] = sizes[j];
    else { f[j] = b.readUInt32LE(p); p += 4; }
  }
  const [kind, group, high, low, off, size, rawSize, compFlags] = f;
  const comp = compFlags & 0xffff;
  let raw = b.slice(off, off + (comp === 0xffff ? rawSize : (size & 0x7fffffff)));
  if (comp === 23106) raw = zlib.inflateSync(raw);
  return raw;
}

function countPanelRows(file, maxId) {
  const s = firstRaw(file).toString("latin1");
  const ids = new Set();
  const re = /TINISIMS:([0-9,]+)/g;
  let m;
  while ((m = re.exec(s))) for (const n of m[1].split(",")) if (n !== "" && (maxId == null || Number(n) <= maxId)) ids.add(Number(n));
  return ids;
}

function readManifest(dir) {
  const file = path.join(dir, "panel_manifest.json");
  if (!fs.existsSync(file)) return null;
  try {
    const m = JSON.parse(fs.readFileSync(file, "utf8"));
    const ids = Array.isArray(m && m.rowIds) ? m.rowIds.map(Number).filter(n => Number.isInteger(n) && n >= 0) : [];
    if (!ids.length) return null;
    return { ids: new Set(ids), count: ids.length, file };
  } catch {
    return null;
  }
}

function countDataRows(file) {
  const b = firstRaw(file);
  const idxs = new Set();
  let pos = 0;
  while ((pos = b.indexOf("TSOW", pos)) >= 0) {
    const after = b.slice(pos + 4, pos + 8).toString("latin1");
    if (/^\d{3}:/.test(after)) {
      const v = b.slice(pos + 8, pos + 11).toString("latin1").replace(/[^0-9-]/g, "");
      const n = Number(v);
      if (n >= 0) idxs.add(n);
    }
    pos += 4;
  }
  return idxs;
}

const dir = process.argv[2];
if (!dir) { console.log("用法：check_stage.js <待写入目录>"); process.exit(2); }
const panelFile = path.join(dir, "0000_CAS_CC分组面板.package");
const dataFile = path.join(dir, "0000_CAS_CC分组数据.package");
if (!fs.existsSync(panelFile) || !fs.existsSync(dataFile)) {
  console.log("❌ 面板包或数据包缺失，停止写入 Mods");
  process.exit(1);
}
const manifest = readManifest(dir);
const data = countDataRows(dataFile);
const maxRow = data.size ? Math.max(...data) : -1;
const panelActual = countPanelRows(panelFile, maxRow);
const panelExpected = manifest ? manifest.ids : panelActual;
const missingInData = [...panelActual].filter(x => !data.has(x));
const missingInPackage = [...panelExpected].filter(x => !panelActual.has(x));
const missingInPanel = [...data].filter(x => !panelActual.has(x));
const result = {
  panelRowIds: panelActual.size,
  panelExpectedRowIds: panelExpected.size,
  panelMin: panelActual.size ? Math.min(...panelActual) : -1,
  panelMax: panelActual.size ? Math.max(...panelActual) : -1,
  dataRowIds: data.size,
  dataMin: data.size ? Math.min(...data) : -1,
  dataMax: data.size ? Math.max(...data) : -1,
  panelSource: manifest ? "manifest" : "package",
  missingInPanel: missingInPanel.slice(0, 20),
  missingInData: missingInData.slice(0, 20),
  missingInPackage: missingInPackage.slice(0, 20)
};
fs.writeFileSync(path.join(dir, "check_result.json"), JSON.stringify(result, null, 2), "utf8");
const extra = data.size - panelActual.size;
console.log(`   面板可点标签 ${panelActual.size} / 数据行 ${data.size}${extra > 0 ? `（多 ${extra} 个父级/深层行，正常，不挡写入）` : ""}（面板来源：${manifest ? "生成清单" : "包内文本"}）`);
if (missingInData.length || missingInPackage.length) {
  console.log(`❌ 面板与数据不一致：面板标签在数据里缺 ${missingInData.length} 个，生成清单在面板里缺 ${missingInPackage.length} 个`);
  console.log("   已停止写入 Mods，旧包没有改动。");
  process.exit(1);
}
if (missingInPanel.length) console.log(`   · 数据里有 ${missingInPanel.length} 行没有对应面板标签（父级/深层行，正常，不挡写入）`);
console.log("   ✅ 面板标签都能在数据里找到，可以写入 Mods");
