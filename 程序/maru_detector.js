"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");
const CONFIG = path.join(__dirname, "maru_versions.json");
const CORE = { type: 0x62ecc59a, group: 0, instance: 9930779503444635141n };
const VERSION = { type: 0x62ecc59a, group: 0, instance: 16071611108540513173n };
const NAME_RE = /Dynamic[_ ]CAS[_ ]Companion|maru[_ ]DCC|DynamicCASCompanion/i;
function sha256(b) {
  return crypto.createHash("sha256").update(b).digest("hex");
}
function parseDbpf(file) {
  const b = fs.readFileSync(file);
  if (b.length < 96 || b.toString("latin1", 0, 4) !== "DBPF")
    throw new Error("文件头不是 DBPF");
  const count = b.readUInt32LE(36);
  let p = Number(b.readBigUInt64LE(64));
  if (!p || p === 0xffffffff) p = b.readUInt32LE(68);
  if (!Number.isSafeInteger(p) || p < 96 || p + 4 > b.length)
    throw new Error("DBPF 索引偏移越界");
  const flags = b.readUInt32LE(p);
  p += 4;
  const shared = {};
  for (let i = 0; i < 3; i++)
    if (flags & (1 << i)) {
      if (p + 4 > b.length) throw new Error("DBPF 共享索引字段不完整");
      shared[i] = b.readUInt32LE(p);
      p += 4;
    }
  const entries = [];
  for (let i = 0; i < count; i++) {
    const v = [];
    let q = p;
    for (let j = 0; j < 8; j++) {
      if (Object.prototype.hasOwnProperty.call(shared, j)) v[j] = shared[j];
      else {
        if (q + 4 > b.length) throw new Error("DBPF 索引记录不完整");
        v[j] = b.readUInt32LE(q);
        q += 4;
      }
    }
    p = q;
    const [type, group, hi, lo, off, size, rawSize, compFlags] = v;
    const comp = compFlags & 0xffff;
    const stored = comp === 0xffff ? rawSize : size & 0x7fffffff;
    if (off > b.length || stored > b.length - off)
      throw new Error("DBPF 资源数据越界");
    const packed = b.subarray(off, off + stored);
    let raw;
    if (comp === 0xffff || comp === 0) raw = packed;
    else if (comp === 0x5a42) raw = zlib.inflateSync(packed);
    else throw new Error("不支持的资源压缩标记 0x" + comp.toString(16));
    if (rawSize && raw.length !== rawSize)
      throw new Error("资源解压长度与索引不一致");
    entries.push({
      type,
      group,
      instance: (BigInt(hi) << 32n) | BigInt(lo),
      raw,
      rawSize: raw.length,
    });
  }
  return { entries, size: b.length };
}
function walk(dir, predicate, maxDepth = 12) {
  const out = [],
    stack = [{ dir, depth: 0 }],
    seen = new Set();
  while (stack.length) {
    const cur = stack.pop();
    let real = cur.dir;
    try {
      real = fs.realpathSync(cur.dir);
    } catch {}
    const key = real.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    let items = [];
    try {
      items = fs.readdirSync(cur.dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const it of items) {
      const full = path.join(cur.dir, it.name);
      if (it.isDirectory() && cur.depth < maxDepth) {
        if (/^(备份|backup|bak|旧版|old|_backup)$/i.test(it.name)) continue;
        stack.push({ dir: full, depth: cur.depth + 1 });
      } else if (it.isFile() && predicate(it.name, full)) out.push(full);
    }
  }
  return out;
}
function readConfig() {
  return JSON.parse(fs.readFileSync(CONFIG, "utf8"));
}
function getDataTemplatePath(versionId) {
  const name =
    versionId === "maru_v2"
      ? "模板数据_CC拾简版.package"
      : "模板数据.package";

  return path.join(__dirname, "..", "素材", name);
}
function inspectDataTemplate(versionId) {
  const file = getDataTemplatePath(versionId);
  try {
    const parsed = parseDbpf(file);
    const r = parsed.entries.find(
      (e) =>
        e.type === VERSION.type &&
        e.group === VERSION.group &&
        e.instance === VERSION.instance,
    );
    if (!r)
      return {
        ok: false,
        status: "INCOMPATIBLE",
        message:
          "模板缺少预期 GFX 数据资源 Instance " + String(VERSION.instance),
      };
    const text = r.raw.toString("latin1");
    const tsow = (text.match(/TSOW\d{3}:/g) || []).length,
      tsid = (text.match(/TSID\d{3}:/g) || []).length;
    if (tsow !== 768 || tsid !== 768)
      return {
        ok: false,
        status: "INCOMPATIBLE",
        message: "模板 TSOW/TSID 槽位数量异常：" + tsow + "/" + tsid,
      };
    return {
      ok: true,
      status: "STRUCTURE_CHECKED_GAME_TEST_PENDING",
      templateFile: file,
      resource: {
        type: "0x62ECC59A",
        group: "0x00000000",
        instance: String(VERSION.instance),
        uncompressedSize: r.raw.length,
        sha256: sha256(r.raw),
      },
      tsowSlots: tsow,
      tsidSlots: tsid,
      message:
        "数据模板资源标识和 768 组 TSOW/TSID 槽位通过静态检查；游戏内兼容性仍需分别实测。",
    };
  } catch (err) {
    return {
      ok: false,
      status: "INCOMPATIBLE",
      message: "数据模板无法读取：" + err.message,
    };
  }
}
function detectMods(modsPath) {
  const result = {
    status: "UNKNOWN_VERSION",
    modsPath: modsPath || "",
    version: null,
    package: null,
    script: null,
    corePanel: { ok: false },
    dataResource: { status: "待验证" },
    generationAllowed: false,
    issues: [],
    packages: [],
    scripts: [],
  };
  if (
    !modsPath ||
    !fs.existsSync(modsPath) ||
    !fs.statSync(modsPath).isDirectory()
  ) {
    result.issues.push({
      code: "INVALID_MODS_PATH",
      message: "Mods 路径不存在或不是文件夹",
    });
    return result;
  }
  const cfg = readConfig();
  // 只定位用户指定的 maru package，不遍历/解析 Mods 中其他 CC。
  const targetName = "maru_Dynamic_CAS_Companion.package";
  const pkgs = walk(
    modsPath,
    (name) => name.toLowerCase() === targetName.toLowerCase(),
  );
  const candidates = [];
  for (const file of pkgs) {
    let parsed;
    try {
      parsed = parseDbpf(file);
    } catch (err) {
      result.issues.push({
        code: "INVALID_PACKAGE",
        file,
        message: "指定的 maru package 无法解析：" + err.message,
      });
      continue;
    }
    const core = parsed.entries.find(
      (e) =>
        e.type === CORE.type &&
        e.group === CORE.group &&
        e.instance === CORE.instance,
    );
    const diff = parsed.entries.filter(
      (e) =>
        e.type === VERSION.type &&
        e.group === VERSION.group &&
        e.instance === VERSION.instance,
    );
    const coreOk =
      !!core && sha256(core.raw) === cfg.resourceCompatibility.corePanel.sha256;
    if (diff.length !== 1) {
      result.issues.push({
        code: "INVALID_PACKAGE",
        file,
        message: diff.length ? "版本差异资源出现重复" : "缺少版本差异资源",
      });
      candidates.push({ file, version: null, coreOk, invalid: true });
      continue;
    }
    const hash = sha256(diff[0].raw);
    const version = cfg.versions.find(
      (v) => v.package.versionResource.sha256 === hash,
    );
    candidates.push({
      file,
      version,
      coreOk,
      hash,
      rawSize: diff[0].raw.length,
      invalid: !coreOk,
    });
    result.packages.push({
      file,
      size: parsed.size,
      corePanel: {
        found: !!core,
        sha256: core ? sha256(core.raw) : null,
        matched: coreOk,
      },
      versionResource: {
        type: "0x62ECC59A",
        group: "0x00000000",
        instance: String(VERSION.instance),
        uncompressedSize: diff[0].raw.length,
        sha256: hash,
      },
      recognizedVersion: version ? version.name : null,
    });
  }
  if (candidates.length === 0) {
    if (result.issues.some((x) => x.code === "INVALID_PACKAGE")) {
      result.status = "INVALID_PACKAGE";
      return result;
    }
    result.status = "UNKNOWN_VERSION";
    result.issues.push({
      code: "MISSING_PACKAGE",
      message: "Mods 中未找到指定文件 maru_Dynamic_CAS_Companion.package",
    });
    return result;
  }
  if (candidates.length > 1) {
    const recognized = new Set(
      candidates.map((c) => (c.version ? c.version.id : "unknown")),
    );
    result.status =
      recognized.size > 1 ? "MIXED_VERSION" : "DUPLICATE_INSTALLATION";
    result.issues.push({
      code: result.status,
      files: candidates.map((c) => c.file),
      message:
        result.status === "MIXED_VERSION"
          ? "同时安装了不同版本的 maru package"
          : "Mods 中存在多份 maru package；请只保留一份",
    });
    return result;
  }
  const c = candidates[0];
  result.package = { file: c.file, versionResourceSha256: c.hash || null };
  result.corePanel = {
    ok: c.coreOk,
    resource: "0x62ECC59A/0x00000000/" + String(CORE.instance),
  };
  if (c.invalid || !c.version) {
    result.status = c.invalid ? "INVALID_PACKAGE" : "UNKNOWN_VERSION";
    result.issues.push({
      code: result.status,
      file: c.file,
      message: c.invalid
        ? "核心面板资源缺失或哈希不匹配，package 可能损坏/修改"
        : "版本差异资源 SHA-256 不属于已知版本",
    });
    return result;
  }
  result.version = { id: c.version.id, name: c.version.name };
  const scripts = walk(
    modsPath,
    (name) => /\.ts4script$/i.test(name) && NAME_RE.test(name),
  );
  result.scripts = scripts;
  if (!scripts.length) {
    result.status = "MISSING_SCRIPT";
    result.issues.push({
      code: "MISSING_SCRIPT",
      message: "未找到 maru 对应的 TS4Script",
      expected: c.version.script,
    });
    return result;
  }
  if (scripts.length > 1) {
    result.status = "DUPLICATE_INSTALLATION";
    result.issues.push({
      code: "DUPLICATE_SCRIPT",
      files: scripts,
      message: "发现多份 maru TS4Script，请清理重复文件",
    });
    return result;
  }
  const scriptFile = scripts[0],
    scriptBytes = fs.readFileSync(scriptFile),
    scriptHash = sha256(scriptBytes);
  result.script = {
    file: scriptFile,
    size: scriptBytes.length,
    sha256: scriptHash,
    ok:
      scriptBytes.length === c.version.script.size &&
      scriptHash === c.version.script.sha256,
  };
  if (!result.script.ok) {
    result.status = "SCRIPT_MISMATCH";
    result.issues.push({
      code: "SCRIPT_MISMATCH",
      file: scriptFile,
      message: "TS4Script 与已知兼容脚本指纹不匹配",
    });
    return result;
  }
  result.status = c.version.id === "maru_v1" ? "SUPPORTED_V1" : "SUPPORTED_V2";
  result.dataResource = inspectDataTemplate(c.version.id);
  if (!result.dataResource.ok) {
    result.generationAllowed = false;
    result.issues.push({
      code: "DATA_TEMPLATE_INCOMPATIBLE",
      file: getDataTemplatePath(c.version.id),
      message: result.dataResource.message,
    });
    return result;
  }
  result.generationAllowed = true;
  return result;
}
function assertSupported(modsPath) {
  const r = detectMods(modsPath);
  if (!r.generationAllowed) {
    const details = (r.issues || [])
      .map((x) => (x.file ? x.file + ": " : "") + x.message)
      .join("；");
    throw new Error(
      "maru 版本检测未通过 [" +
        r.status +
        "]：" +
        (details || "未知原因") +
        "。已阻止生成。",
    );
  }
  return r;
}
module.exports = {
  detectMods,
  assertSupported,
  parseDbpf,
  sha256,
  inspectDataTemplate,
};
if (require.main === module) {
  const mods = process.argv[2] || "";
  const result = detectMods(mods);
  process.stdout.write(JSON.stringify(result, null, 2) + "\\n");
  process.exitCode = result.generationAllowed ? 0 : 1;
}
