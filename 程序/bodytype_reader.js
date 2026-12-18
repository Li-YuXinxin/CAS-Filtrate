// Parallel CASPart raw extractor for bodytype reflection.
// Reads each .package once, extracts CASPart payloads (inflate if needed),
// concatenates raw bytes into one bin file, and writes index.json + meta.json.
const fs = require("fs");
const path = require("path");
const os = require("os");
const zlib = require("zlib");
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");

const CAS_PART = 55242443;
const MAX_PAYLOAD = 2 * 1024 * 1024;

function parseEntries(buf) {
  const u32 = (s) => buf.readUInt32LE(s);
  const count = u32(36);
  let idx = Number(buf.readBigUInt64LE(64));
  if (!idx) idx = u32(40);
  const flags = u32(idx); idx += 4;
  const fixed = {};
  for (let i = 0; i < 3; i++) if (flags & (1 << i)) { fixed[i] = u32(idx); idx += 4; }
  const out = [];
  for (let i = 0; i < count; i++) {
    const g = []; let h = idx;
    for (let k = 0; k < 8; k++) { if (k in fixed) g[k] = fixed[k]; else { g[k] = u32(h); h += 4; } }
    idx = h;
    const [kind, group, hi, lo, off, size, size2, comp] = g;
    const ctype = comp & 0xFFFF;
    const sz = ctype === 0xFFFF ? size2 : (size & 0x7FFFFFFF);
    let raw = null;
    if (sz && sz <= MAX_PAYLOAD) {
      const slice = buf.slice(off, off + sz);
      if (ctype === 23106) { try { raw = zlib.inflateSync(slice); } catch { raw = null; } }
      else raw = slice;
    }
    out.push({ kind, hi, lo, raw });
  }
  return out;
}

if (!isMainThread) {
  const { jobs, partPath } = workerData;
  const fd = fs.openSync(partPath, "w");
  let off = 0; const items = []; const insts = []; let cnt = 0;
  for (const pkg of jobs) {
    let buf; try { buf = fs.readFileSync(pkg); } catch { continue; }
    let ents; try { ents = parseEntries(buf); } catch { continue; }
    for (const e of ents) {
      if (e.kind !== CAS_PART || !e.raw || e.raw.length < 40) continue;
      const inst = ((BigInt(e.hi) << 32n) | BigInt(e.lo)).toString();
      fs.writeSync(fd, e.raw, 0, e.raw.length, off);
      items.push({ inst, off, len: e.raw.length, file: path.basename(pkg) });
      insts.push(inst);
      off += e.raw.length;
    }
    cnt++;
    if (cnt % 50 === 0) parentPort.postMessage({ type: "prog", n: 50 });
  }
  fs.closeSync(fd);
  parentPort.postMessage({ type: "done", items, insts });
} else {
  const jobFile = process.argv[2];
  const tmpDir = process.argv[3];
  const binPath = process.argv[4];
  const indexPath = process.argv[5];
  const packages = JSON.parse(fs.readFileSync(jobFile, "utf8"));
  const cpu = Math.max(2, (os.cpus() || []).length || 4);
  const envN = parseInt(process.env.CAS_THREADS || "0", 10);
  let n = envN > 0 ? envN : Math.min(8, cpu);
  n = Math.max(1, Math.min(16, n, packages.length));
  console.log("   · 部位读包并行：" + packages.length + " 个包，" + n + " 线程");

  const buckets = [];
  const per = Math.ceil(packages.length / n) || 1;
  for (let i = 0; i < n; i++) buckets.push(packages.slice(i * per, (i + 1) * per));

  let hasErr = false;
  const parts = [];
  new Promise((resolve) => {
    let left = n, settled = false, prog = 0;
    const finish = () => { if (!settled) { settled = true; resolve(); } };
    buckets.forEach((bk, i) => {
      if (!bk.length) { left--; return; }
      const partPath = path.join(tmpDir, "part_" + i + ".bin");
      const w = new Worker(__filename, { workerData: { jobs: bk, partPath } });
      w.on("message", (m) => {
        if (m.type === "prog") {
          prog += m.n;
          const pct = Math.min(89, 74 + Math.round((prog / Math.max(1, packages.length)) * 14));
          console.log("@@PROG scan " + pct + " 正在并行读包…");
        } else if (m.type === "done") {
          parts.push({ i, items: m.items, insts: m.insts, partPath });
        }
      });
      w.on("error", (e) => { hasErr = true; console.log("   · 部位读包线程出错：" + (e && e.message)); });
      w.on("exit", () => { left--; if (left <= 0) finish(); });
    });
    if (left <= 0) finish();
  }).then(() => {
    if (hasErr) process.exit(1);
    parts.sort((a, b) => a.i - b.i);
    const out = fs.openSync(binPath, "w");
    let accOff = 0;
    const items = [], insts = [];
    for (const p of parts) {
      const buf = fs.readFileSync(p.partPath);
      fs.writeSync(out, buf, 0, buf.length, accOff);
      for (const it of p.items) items.push({ inst: it.inst, off: accOff + it.off, len: it.len, file: it.file });
      for (const s of p.insts) insts.push(s);
      accOff += buf.length;
      try { fs.unlinkSync(p.partPath); } catch {}
    }
    fs.closeSync(out);
    fs.writeFileSync(indexPath, JSON.stringify(items), "utf8");
    fs.writeFileSync(path.join(tmpDir, "meta.json"), JSON.stringify({ insts, items }), "utf8");
    console.log("   · 部位读包完成：" + items.length + " 个 CASPart / " + insts.length + " 条");
  });
}
