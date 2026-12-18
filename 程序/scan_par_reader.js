// Parallel package reader: read .package files with N worker threads and dump
// [{key,size,m,i[],n}] results to a JSON file. Pure read-only, no side effects.
const fs = require("fs");
const os = require("os");
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");

const CAS_PART = 55242443;

function parsePackageIndex(buf) {
  if (buf.length < 96 || buf.toString("latin1", 0, 4) !== "DBPF") throw new Error("不是有效的 DBPF package");
  const u32 = (p) => buf.readUInt32LE(p);
  const count = u32(36);
  let idx = Number(buf.readBigUInt64LE(64)) || u32(40);
  if (idx < 96 || idx + 4 > buf.length) throw new Error("资源索引位置越界");
  const flags = u32(idx); idx += 4;
  const f = {};
  for (let p = 0; p < 3; p++) { if (flags & (1 << p)) { f[p] = u32(idx); idx += 4; } }
  const out = [];
  for (let p = 0; p < count; p++) {
    const c = []; let r = idx;
    for (let S = 0; S < 8; S++) { if (S in f) c[S] = f[S]; else { c[S] = u32(r); r += 4; } }
    idx = r;
    out.push({ kind: c[0], group: c[1], inst: (BigInt(c[2]) << 32n) | BigInt(c[3]) });
  }
  return out;
}

if (!isMainThread) {
  const jobs = workerData.jobs || [];
  const results = [];
  let cnt = 0;
  for (const j of jobs) {
    try {
      const st = fs.statSync(j.abs);
      const buf = fs.readFileSync(j.abs);
      const u = parsePackageIndex(buf);
      const p = [];
      for (const c of u) { if (c.kind === CAS_PART) p.push(c.inst.toString(10)); }
      results.push({ key: j.key, size: buf.length, m: Math.round(st.mtimeMs), i: p, n: u.length });
    } catch (e) {
      results.push({ key: j.key, err: e && e.message ? e.message : String(e) });
    }
    cnt++;
    if (cnt % 100 === 0) parentPort.postMessage({ type: "prog", n: 100 });
  }
  const rem = cnt % 100;
  if (rem) parentPort.postMessage({ type: "prog", n: rem });
  parentPort.postMessage({ type: "done", results });
} else {
  const jobFile = process.argv[2];
  const resFile = process.argv[3];
  const jobs = JSON.parse(fs.readFileSync(jobFile, "utf8"));
  const total = jobs.length;
  const cpu = Math.max(2, (os.cpus() || []).length || 4);
  const envN = parseInt(process.env.CAS_THREADS || "0", 10);
  let n = envN > 0 ? envN : Math.min(4, cpu);
  n = Math.max(1, Math.min(16, n, total));
  console.log("   · 并行预读启动：" + total + " 个包，" + n + " 线程（本机 " + cpu + " 核）");

  const results = [];
  let done = 0;
  let lastPct = -1;
  const buckets = Array.from({ length: n }, () => []);
  for (let i = 0; i < total; i++) buckets[i % n].push(jobs[i]);

  new Promise((resolve) => {
    let left = n;
    let settled = false;
    const finish = () => { if (settled) return; settled = true; resolve(); };
    buckets.forEach((bk) => {
      if (!bk.length) { left--; return; }
      const w = new Worker(__filename, { workerData: { jobs: bk } });
      w.on("message", (m) => {
        if (m.type === "prog") {
          done += m.n;
          const pct = Math.round((done / Math.max(1, total)) * 70);
          // 每约 2% 报一次，带"已读/总数"，让界面小字能看出在动而不是卡住
          if (pct !== lastPct && (lastPct < 0 || pct - lastPct >= 2 || pct >= 70)) {
            lastPct = pct;
            console.log("@@PROG scan " + pct + " 正在并行读包 " + done + "/" + total);
          }
        } else if (m.type === "done") {
          for (const r of m.results) results.push(r);
        }
      });
      w.on("error", (err) => { console.log("   · 预读线程出错：" + (err && err.message)); });
      w.on("exit", () => { left--; if (left <= 0) finish(); });
    });
    if (left <= 0) finish();
  }).then(() => {
    fs.writeFileSync(resFile, JSON.stringify(results), "utf8");
    const ok = results.filter((r) => !r.err).length;
    console.log("   · 并行预读完成：成功 " + ok + "/" + total);
  });
}
