const BASE_TITLE = "CAS \u5206\u7EC4\u7B5B\u9009",
  showErr = (t) => {
    document.title = "ERR " + t;
    const e = document.getElementById("pill");
    e &&
      ((e.textContent = "\u51FA\u9519\u4E86\uFF1A" + t),
      (e.style.color = "#c0392b"),
      (e.style.borderColor = "#f0b8b8"));
  };
(window.addEventListener("error", (t) =>
  showErr(t.message || "\u811A\u672C\u9519\u8BEF"),
),
  window.addEventListener("unhandledrejection", (t) =>
    showErr((t.reason && t.reason.message) || "\u5F02\u6B65\u9519\u8BEF"),
  ));
const $ = (t) => document.getElementById(t),
  api = {
    async get(t) {
      return (await fetch(t)).json();
    },
    async post(t, e) {
      return (
        await fetch(t, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(e || {}),
        })
      ).json();
    },
  },
  state = {
    cfg: {},
    items: [],
    selected: [],
    scanning: !1,
    scanStartedAt: 0,
    scanFinished: !1,
    gameRunning: !1,
    logOpen: !1,
    open: new Set(),
    kids: {},
    tree: {},
    tFold: new Set(),
    ord: { r: {}, a: {}, c: {} },
    cur: null,
    view: [],
    lines: [],
    reportPath: "",
    nameFixes: [],
  };
let pickCb = null,
  pickCur = "",
  pickSel = "";
async function pickGo(t) {
  if (((t = (t || "").trim()), !t)) return;
  $("pickTip").textContent = "\u8BFB\u53D6\u4E2D\u2026 " + t;
  const e = await api.get("/api/children?fast=1&path=" + encodeURIComponent(t));
  if (!e.ok) {
    $("pickTip").textContent =
      e.msg || "\u8FD9\u4E2A\u8DEF\u5F84\u6253\u4E0D\u5F00";
    return;
  }
  ((pickCur = t),
    (pickSel = ""),
    ($("pickInput").value = t),
    ($("pickTip").textContent = t),
    ($("pickSearch").value = ""));
  const n = e.items || [];
  (($("pickList").innerHTML = n.length
    ? n
        .map(
          (
            s,
            c,
          ) => `<div class="dlrow" data-p="${encodeURIComponent(s.path)}" data-n="${escapeHtml(s.name)}" data-i="${c}">
        <span class="dico">${FOLDER_SVG}</span>
        <span class="dn" title="${escapeHtml(s.path)}">${escapeHtml(s.name)}</span>${linkTag(s)}
        <span class="dc">${s.pkgs ? s.pkgs + " \u5305" : s.subs ? s.subs + " \u9879" : ""}</span>
      </div>`,
        )
        .join("")
    : '<div class="dlrow" style="color:#c9b2bc;cursor:default;"><span class="dn">\u8FD9\u4E2A\u6587\u4EF6\u5939\u4E0B\u6CA1\u6709\u5B50\u6587\u4EF6\u5939\uFF08\u4E5F\u53EF\u4EE5\u76F4\u63A5\u9009\u5B83\uFF09</span></div>'),
    $("pickList")
      .querySelectorAll("[data-p]")
      .forEach((s) => {
        (s.addEventListener("click", () => {
          ($("pickList")
            .querySelectorAll(".sel")
            .forEach((c) => c.classList.remove("sel")),
            s.classList.add("sel"),
            (pickSel = decodeURIComponent(s.dataset.p)),
            ($("pickTip").textContent = "\u5DF2\u6307\u5411\uFF1A" + pickSel));
        }),
          s.addEventListener("dblclick", () =>
            pickGo(decodeURIComponent(s.dataset.p)),
          ));
      }),
    applyPickFilter(),
    renderDrives());
}
function applyPickFilter() {
  const t = ($("pickSearch").value || "").trim().toLowerCase();
  $("pickList")
    .querySelectorAll(".dlrow[data-p]")
    .forEach((e) => {
      const n = (e.dataset.n || "").toLowerCase();
      e.style.display = !t || n.includes(t) ? "" : "none";
    });
}
async function renderQuick() {
  const t = $("pickQuick");
  let e = [],
    n = "";
  try {
    if (t.dataset.done)
      ((e = JSON.parse(t.dataset.done)), (n = t.dataset.best || ""));
    else {
      const s = await api.get("/api/quick");
      ((e = s.items || []),
        (n = s.best || ""),
        (t.dataset.done = JSON.stringify(e)),
        (t.dataset.best = n));
    }
  } catch {}
  return e.length
    ? ((t.style.display = ""),
      (t.innerHTML = e
        .map(
          (s) =>
            `<span class="qchip${/^(Mods|The Sims 4)/.test(s.label) ? " mod" : ""}" data-q="${encodeURIComponent(s.path)}" title="${escapeHtml(s.path)}">${escapeHtml(s.label)}</span>`,
        )
        .join("")),
      t
        .querySelectorAll("[data-q]")
        .forEach((s) =>
          s.addEventListener("click", () =>
            pickGo(decodeURIComponent(s.dataset.q)),
          ),
        ),
      n)
    : ((t.style.display = "none"), n);
}
function renderDrives() {
  const t = $("pickDrives");
  if (!t.dataset.done) return;
  const e = JSON.parse(t.dataset.done);
  ((t.innerHTML = e
    .map(
      (n) =>
        `<span class="drv${pickCur.toUpperCase().startsWith(n.toUpperCase()) ? " on" : ""}" data-d="${encodeURIComponent(n)}">${n.replace("\\", "")}</span>`,
    )
    .join("")),
    t
      .querySelectorAll("[data-d]")
      .forEach((n) =>
        n.addEventListener("click", () =>
          pickGo(decodeURIComponent(n.dataset.d)),
        ),
      ));
}
async function openPicker(t, e, n) {
  pickCb = e;
  const s = $("pickIntro");
  (s && ((s.innerHTML = n || ""), (s.style.display = n ? "" : "none")),
    $("pickMask").classList.add("show"),
    ($("pickList").innerHTML =
      '<div class="dlrow" style="color:#c9b2bc;cursor:default;"><span class="dn">\u8BFB\u53D6\u4E2D\u2026</span></div>'),
    ($("pickTip").textContent = t || "\u8BFB\u53D6\u4E2D\u2026"));
  const c = await api.get("/api/drives");
  $("pickDrives").dataset.done = JSON.stringify(c.drives || []);
  const o = await renderQuick(),
    l = t || o || (c.drives || [])[0] || "C:\\";
  await pickGo(l);
}
function closePicker(t) {
  $("pickMask").classList.remove("show");
  const e = pickCb;
  ((pickCb = null), e && e(t));
}
function parentOf(t) {
  const e = t.replace(/[\\/]+$/, ""),
    n = Math.max(e.lastIndexOf("\\"), e.lastIndexOf("/"));
  return n <= 1 ? e.slice(0, 2) + "\\" : e.slice(0, n);
}
const ORD_KEY = "cas_ord_v1";
try {
  const t = JSON.parse(localStorage.getItem(ORD_KEY) || "{}");
  state.ord = { r: t.r || {}, a: t.a || {}, c: t.c || {} };
} catch {}
function saveOrd() {
  try {
    localStorage.setItem(ORD_KEY, JSON.stringify(state.ord));
  } catch {}
}
function ordered(t, e, n) {
  const s = state.ord[t][e] || [];
  if (!s.length) return n.slice();
  const c = new Map(s.map((o, l) => [o, l]));
  return n.slice().sort((o, l) => {
    const r = c.has(o) ? c.get(o) : 1 / 0,
      d = c.has(l) ? c.get(l) : 1 / 0;
    return r === d ? 0 : r - d;
  });
}
function siblingsOf(t, e) {
  if (t === "d") return state.view.map((n) => n.name);
  if (t === "a") {
    const n = state.view.find((s) => s.root === e);
    return n ? n.authors.map((s) => s.name) : [];
  }
  if (t === "c") {
    for (const n of state.view)
      for (const s of n.authors)
        if (s.path === e) return (s.cats || []).map((c) => c.name);
  }
  return [];
}
const LAYER = { d: "r", a: "a", c: "c" };
function reorderWithin(t, e, n, s) {
  if (n === s) return;
  const c = siblingsOf(t, e),
    o = c.indexOf(n),
    l = c.indexOf(s);
  if (o < 0 || l < 0) return;
  const r = c.slice();
  (r.splice(l, 0, r.splice(o, 1)[0]),
    (state.ord[LAYER[t]][e] = r),
    saveOrd(),
    renderPicked());
}
function moveCur(t) {
  const e = state.cur;
  if (!e) return;
  const n = siblingsOf(e.level, e.parent);
  if (n.length < 2) return;
  const s = n.indexOf(e.name),
    c = s + t;
  s < 0 ||
    c < 0 ||
    c >= n.length ||
    reorderWithin(e.level, e.parent, e.name, n[c]);
}
function syncOrdButtons() {
  const t = state.cur,
    e = !!t;
  ["btnOrdUp", "btnOrdDown", "btnOrdDel"].forEach((s) => {
    const c = $(s);
    c && (c.disabled = !e);
  });
  const n = $("ordTip");
  n &&
    (n.innerHTML = t
      ? `\u5DF2\u9009\u4E2D <b>${escapeHtml(t.name)}</b>\uFF0C\u53EF\u4E0A\u79FB / \u4E0B\u79FB / \u53D6\u6D88`
      : "\u70B9\u4E00\u884C\u9009\u4E2D\uFF0C\u518D\u7528\u4E0B\u9762\u7684\u6309\u94AE\u6216\u76F4\u63A5\u62D6\u52A8\u6539\u987A\u5E8F");
}
const FOLDER_SVG =
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#e08aa5" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 8.6a2 2 0 0 1 2-2h3.9l1.9 2h7.8a2 2 0 0 1 2 2v6.8a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2V8.6z"/></svg>';
function linkTag(t) {
  if (!t || !t.link) return "";
  const e = String(t.link),
    n = e.length > 44 ? "\u2026" + e.slice(-42) : e;
  return `<span class="lnk" title="\u94FE\u63A5\u6587\u4EF6\u5939 \xB7 \u5B9E\u9645\u5185\u5BB9\u5728\uFF1A${escapeHtml(e)}">\u2192 ${escapeHtml(n)}</span>`;
}
const X_SVG =
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#d9bcc7" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  caretSvg =
    '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="#d5aab8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
function refreshRunButton() {
  const t = $("runBtn");
  if (!t) return;
  t.textContent = state.scanning ? "返回扫描目录" : "生成筛选包";
  t.disabled = !state.scanning && !!state.gameRunning;
  t.title = state.scanning
    ? "扫描仍在继续，点击返回扫描进度页（不会重新扫描）"
    : state.gameRunning
      ? "检测到《模拟人生 4》正在运行，请先关游戏再生成筛选包"
      : "";
}
function showPage(t) {
  (document.body.classList.remove("scan-mode", "check-mode"),
    t === "scan" && document.body.classList.add("scan-mode"),
    t === "check" && document.body.classList.add("check-mode"),
    refreshRunButton());
}
function renderPill() {
  const t = state.selected.length;
  $("pill").textContent = t
    ? `\u5DF2\u9009 ${t} \u9879`
    : "\u8FD8\u6CA1\u9009\u76EE\u5F55";
}
function renderPaths() {
  const t = state.cfg.mods || state.cfg.ccRoot || "",
    redirect = !!state.cfg.modsRedirect,
    old = state.cfg.modsOldPath || "";
  (($("modsPath").textContent =
    t || "还没选 · 点右边「浏览」选一次 Mods 文件夹，之后会自动记住"),
    ($("modsTip").textContent = t
      ? redirect
        ? state.cfg.modsRedirectMsg ||
          "检测到 OneDrive 重定向，已切到系统实际使用的 Mods"
        : state.cfg.modsAuto
          ? "已自动找到"
          : "手动指定"
      : ""),
    ($("modsTip").title = redirect && old ? "原选择：" + old : ""),
    $("modsField").classList.toggle("empty", !t));
}
function renderS4S() {
  const s = state.cfg.s4s || {},
    p = s.appPath || s.path || "";
  const f = $("s4sField"),
    x = $("s4sPath"),
    tip = $("s4sTip");
  if (!f || !x) return;
  const bad = !s.available;
  f.classList.toggle("bad", bad);
  if (!s.available && !p) {
    x.textContent = "未指定 · 自动探测 Sims4Studio";
    tip.textContent = "找不到时无法按部位过滤（标签行仍会正常生成）";
    f.classList.add("empty");
    return;
  }
  x.textContent = p || "未指定 · 自动探测";
  let t = "";
  if (!s.available) {
    t = "未连通 S4S · 部位过滤不可用";
  } else if (s.manual) {
    t = "手动指定";
    if (s.appPath && s.path && s.appPath !== s.path)
      t += " · 已定位：" + s.path.split(/[\\/]/).pop();
  } else {
    t = "自动探测";
  }
  tip.textContent = t;
  f.classList.toggle("empty", !p);
}
function syncFilter() {
  var b = document.getElementById("btnFilterToggle");
  if (!b) return;
  var s = state.cfg.s4s || {};
  var f = !!(state.cfg && state.cfg.filterEnabled);
  var ok = !!s.available;
  b.textContent = "部位过滤：" + (f ? "开" : "关");
  b.classList.toggle("on", f);
  b.classList.toggle("bad", !ok);
  b.title = ok
    ? "开启后，进游戏按上衣、下装、发型、妆容等原生部位自动把不匹配的主标签置灰；关闭则所有组都能点"
    : "未连通 S4S（S4Studio.dll 未定位），部位过滤不可用：请先在上方选好 Sims4Studio 程序";
}
function bindFilter() {
  var b = document.getElementById("btnFilterToggle");
  if (!b || b.dataset.bound) return;
  b.dataset.bound = "1";
  b.addEventListener("click", function () {
    var want = !(state.cfg && state.cfg.filterEnabled);
    var s = state.cfg.s4s || {};
    if (want && !s.available) {
      alert(
        "未连通 S4S，无法开启部位过滤：请先在上方选好 Sims4Studio 程序并定位到 S4Studio.dll",
      );
      renderS4S();
      return;
    }
    api
      .post("/api/set-filter", { enabled: want })
      .then(function (r) {
        if (r && r.ok === false) {
          alert(r.msg || "无法开启部位过滤");
          return;
        }
        state.cfg.filterEnabled = want;
        if (r && r.s4s) state.cfg.s4s = r.s4s;
        renderS4S();
        syncFilter();
      })
      .catch(function () {});
  });
  syncFilter();
}
function renderList() {
  const t = $("list"),
    e = (($("searchInput") && $("searchInput").value) || "")
      .trim()
      .toLowerCase(),
    n = state.items.filter((s) => !e || s.name.toLowerCase().includes(e));
  if (!n.length) {
    t.innerHTML = `<div style="padding:26px 12px;text-align:center;color:#c9b2bc;font-size:12px;">${state.cfg.ccRoot ? (e ? "\u6CA1\u6709\u5339\u914D\u7684\u6587\u4EF6\u5939" : "\u8FD9\u4E2A\u6587\u4EF6\u5939\u91CC\u6CA1\u6709\u5B50\u6587\u4EF6\u5939") : "\u5148\u5728\u4E0A\u9762\u9009 CC \u5E93\u4F4D\u7F6E"}</div>`;
    return;
  }
  t.innerHTML = n.map((s) => rowHtml(s, 0)).join("");
}
function rowHtml(t, e) {
  const n = t.path || "",
    s = t.loose === !0 || t.kind === "loose",
    c = t.kind === "skip",
    o = String(n).toLowerCase();
  let l = !1;
  s || (l = state.selected.some((u) => u.toLowerCase() === o));
  const r = t.subs || 0,
    d = !c && r > 0 && e < 6,
    a = state.open.has(n),
    i = state.kids[n],
    hp =
      !s &&
      !c &&
      state.selected.some((u) =>
        String(u)
          .toLowerCase()
          .startsWith(o + "\\"),
      );
  a && ensureKids(n);
  const p =
    t.tag || (s ? "" : `${t.pkgs || 0}${e ? " \u5305" : " \u4E2A\u5305"}`);
  let f = `<div class="row">
    <div class="${e === 0 ? "item" : "sub"}${l ? " on" : ""}${!l && hp ? " half" : ""}${s || c ? " loose" : ""}${e ? " lv" + Math.min(e, 3) : ""}" data-path="${encodeURIComponent(n)}">
      ${d ? `<span class="expbtn${a ? " open" : ""}" data-toggle="${encodeURIComponent(n)}">${a ? "\u6536\u8D77" : "\u5C55\u5F00"}</span>` : '<span class="expbtn ghost">\u5C55\u5F00</span>'}
      <span class="box${s || e >= 2 ? " ghost" : ""}"></span>
      <span class="ico">${FOLDER_SVG}</span>
      <span class="nmwrap"><span class="name">${escapeHtml(t.name)}</span>${!s && !c && e === 0 ? '<span class="rmode ' + (rootMode(n) === "2" ? "m2" : "m3") + '" data-rmode="' + encodeURIComponent(n) + '">' + (rootMode(n) === "2" ? "二级" : "三级") + "</span>" : ""}</span>${linkTag(t)}
      ${p ? `<span class="${e ? "sub-tag" : "tag"}">${escapeHtml(p)}</span>` : ""}
    </div>`;
  return (
    a &&
      (i
        ? i.length
          ? (f += `<div class="subs">${i.map((u) => rowHtml(u, e + 1)).join("")}</div>`)
          : (f +=
              '<div class="subs"><div class="sub-tip">\u8FD9\u91CC\u9762\u6CA1\u6709\u5B50\u6587\u4EF6\u5939\uFF0C\u5305\u90FD\u76F4\u63A5\u5728\u4E0B\u9762</div></div>')
        : (f +=
            '<div class="subs"><div class="sub-tip">\u8BFB\u53D6\u4E2D\u2026</div></div>')),
    f + "</div>"
  );
}
const kidQueue = [];
let kidBusy = !1;
function pumpKids() {
  if (kidBusy || !kidQueue.length) return;
  const t = kidQueue.shift();
  ((kidBusy = !0),
    api
      .get("/api/children?path=" + encodeURIComponent(t))
      .then((e) => {
        ((state.kids[t] = e.ok ? e.items || [] : []),
          e.ok &&
            e.loose &&
            state.kids[t].push({
              name: `\uFF08\u6839\u76EE\u5F55\u6563\u5305 ${e.loose} \u4E2A \u2192 \u5F52\u5165\u300C\uFF08\u6839\u76EE\u5F55\uFF09\u300D\uFF09`,
              pkgs: e.loose,
              path: t + "\\",
              loose: !0,
            }));
      })
      .catch(() => {
        state.kids[t] = [];
      })
      .finally(() => {
        ((kidBusy = !1), renderList(), pumpKids());
      }));
}
function ensureKids(t) {
  state.kids[t] || kidQueue.includes(t) || (kidQueue.push(t), pumpKids());
}
function toggleOpen(t) {
  if (state.open.has(t)) {
    (state.open.delete(t), renderList());
    return;
  }
  (state.open.add(t), renderList(), ensureKids(t));
}
function rootMode(p) {
  var rm = (state.cfg && state.cfg.rootModes) || {};
  var v = rm[String(p || "")];
  return v === "3" || v === 3 ? "3" : "2";
}
function toggleRootMode(p) {
  var nx = rootMode(p) === "2" ? "3" : "2";
  var rm = Object.assign({}, (state.cfg && state.cfg.rootModes) || {});
  rm[p] = nx;
  state.cfg.rootModes = rm;
  renderList();
  renderPicked();
  var r = api.post("/api/set-root-mode", { path: p, mode: nx });
  if (r && r.catch) r.catch(function () {});
}
function toggle(t) {
  const p = String(t).replace(/\//g, "\\"),
    lo = p.toLowerCase();
  const it = rootOfPath(p);
  const isRoot = !!it && lo === String(it.path).toLowerCase();
  if (isRoot) {
    const on = state.selected.some(function (x) {
      return String(x).toLowerCase() === lo;
    });
    state.selected = state.selected.filter(function (x) {
      const q = String(x).toLowerCase();
      return q !== lo && !q.startsWith(lo + "\\");
    });
    if (!on) state.selected.push(p);
  } else {
    const on = state.selected.some(function (x) {
      return String(x).toLowerCase() === lo;
    });
    state.selected = state.selected.filter(function (x) {
      return String(x).toLowerCase() !== lo;
    });
    if (!on) {
      if (it)
        state.selected = state.selected.filter(function (x) {
          return String(x).toLowerCase() !== String(it.path).toLowerCase();
        });
      state.selected.push(p);
    }
  }
  (renderList(),
    renderPicked(),
    renderPill(),
    api.post("/api/select", { selected: state.selected }));
}
function pickedModel() {
  const t = (s) => String(s).replace(/\//g, "\\"),
    e = [],
    n = new Map();
  for (const s of state.selected) {
    const c = t(s).toLowerCase();
    let o = state.items.find((h) => t(h.path).toLowerCase() === c);
    if (
      (o ||
        (o = state.items
          .filter((h) => c.startsWith(t(h.path).toLowerCase() + "\\"))
          .sort((h, f) => f.path.length - h.path.length)[0]),
      !o)
    )
      continue;
    let l = n.get(o.path);
    l ||
      ((l = { root: o.path, name: o.name, whole: !1, authors: new Map() }),
      n.set(o.path, l),
      e.push(l));
    const r = t(s).slice(t(o.path).length + 1);
    if (!r) {
      l.whole = !0;
      continue;
    }
    if (l.whole) continue;
    const d = r.split("\\").filter(Boolean);
    if (d.length === 1) {
      l.authors.has(d[0]) || l.authors.set(d[0], null);
      continue;
    }
    const a = d[0],
      i = d[1];
    if (l.authors.get(a) === null && l.authors.has(a)) continue;
    l.authors.has(a) || l.authors.set(a, []);
    const p = l.authors.get(a);
    p && !p.includes(i) && p.push(i);
  }
  return e;
}
function removeSel(t) {
  const e = String(t).toLowerCase(),
    n = state.selected.length;
  ((state.selected = state.selected.filter((s) => {
    const c = s.toLowerCase();
    return !(c === e || c.startsWith(e + "\\"));
  })),
    state.selected.length !== n &&
      (renderList(),
      renderPicked(),
      renderPill(),
      api.post("/api/select", { selected: state.selected })));
}
function catRowHtml(t, e) {
  const s3 = (typeof t == "object" && t && t.sub3) || [];
  const n = typeof t == "string" ? t : t.name,
    s = typeof t == "string" ? "" : t.path,
    c = typeof t == "object" && t && t.loose ? t.loose : 0,
    o =
      state.cur &&
      state.cur.level === "c" &&
      state.cur.parent === e &&
      state.cur.name === n,
    l = "c|" + e + "|" + n;
  const M3 =
    (typeof t == "object" && t && t.mode ? String(t.mode) : "3") === "3";
  if (M3 && s3.length) {
    return s3
      .map(function (x) {
        return (
          '<div class="t-cat t-flat"><span class="t-dot"></span><span class="t-nm">' +
          escapeHtml(n + " \u00B7 " + x) +
          "</span></div>"
        );
      })
      .join("");
  }
  let row =
    '<div class="t-cat' +
    (o ? " sel" : "") +
    '" data-k="' +
    encodeURIComponent(l) +
    '" data-p="' +
    encodeURIComponent(s || e + "\\" + n) +
    '" draggable="true">';
  row +=
    '<span class="t-dot"></span><span class="t-nm">' +
    escapeHtml(n) +
    "</span>";
  if (c) {
    row += '<span class="t-loose">' + c + " \u4E2A\u6563\u5305</span>";
  }
  if (s && !c) {
    row +=
      '<span class="x" data-del="' +
      encodeURIComponent(s) +
      '" style="width:14px;height:14px;">' +
      X_SVG +
      "</span>";
  }
  row += "</div>";
  if (M3) {
    return row;
  }
  return row;
}
let dragging = null;
function withRootCat(t, e, n) {
  const s = (e || []).map((c) => c);
  return (
    n > 0 &&
      s.push({
        name: "\uFF08\u6839\u76EE\u5F55\uFF09",
        path: t + "\\\uFF08\u6839\u76EE\u5F55\uFF09",
        loose: n,
      }),
    s
  );
}
function selHas(p) {
  const s = String(p).toLowerCase().replace(/\//g, "\\");
  return (state.selected || []).some(function (x) {
    const y = String(x).toLowerCase().replace(/\//g, "\\");
    return y === s || y.indexOf(s + "\\") === 0;
  });
}
function rootOfPath(p) {
  const s = String(p).toLowerCase().replace(/\//g, "\\");
  let best = null;
  for (const it of state.items || []) {
    const r = String(it.path).toLowerCase();
    if (s === r || s.indexOf(r + "\\") === 0) {
      if (!best || r.length > String(best.path).length) best = it;
    }
  }
  return best;
}
function selRemove(p) {
  const s = String(p).toLowerCase().replace(/\//g, "\\");
  state.selected = (state.selected || []).filter(function (x) {
    return String(x).toLowerCase().replace(/\//g, "\\") !== s;
  });
}
function selAdd(p) {
  selHas(p) || state.selected.push(p);
}
function toggleGroup(p) {
  const it = rootOfPath(p);
  if (!it) return;
  const whole = (state.selected || []).some(function (x) {
    return String(x).toLowerCase() === String(it.path).toLowerCase();
  });
  if (selHas(p)) {
    if (whole) {
      const ent = (state.view || []).find(function (v) {
        return v.root === it.path;
      });
      const groups = ((ent && ent.authors) || [])
        .map(function (a) {
          return a.path;
        })
        .filter(function (x) {
          return String(x).toLowerCase() !== String(p).toLowerCase();
        });
      state.selected = (state.selected || []).filter(function (x) {
        return String(x).toLowerCase() !== String(it.path).toLowerCase();
      });
      groups.forEach(function (g) {
        selAdd(g);
      });
    } else {
      selRemove(p);
    }
  } else {
    selAdd(p);
  }
  renderList();
  renderPicked();
  renderPill();
  api.post("/api/select", { selected: state.selected });
}
document.addEventListener(
  "click",
  function (ev) {
    var el =
      ev.target && ev.target.closest ? ev.target.closest(".t-gbox") : null;
    if (!el) return;
    ev.stopPropagation();
    ev.preventDefault();
    toggleGroup(decodeURIComponent(el.getAttribute("data-g")));
  },
  true,
);
function renderPicked() {
  const t = $("picked");
  if (!state.selected.length) {
    ((state.view = []),
      (state.cur = null),
      (t.innerHTML =
        '<div style="padding:22px 10px;text-align:center;color:#c9b2bc;font-size:11.8px;">\u5DE6\u8FB9\u52FE\u4E00\u4E0B\u8981\u52A0\u5165\u7684\u5185\u5BB9<br>\u76EE\u5F55\u3001\u5206\u7EC4\u3001\u5206\u7C7B\u90FD\u53EF\u4EE5\u52FE</div>'),
      syncOrdButtons(),
      syncFoldBtn());
    return;
  }
  let n = pickedModel().map((o) => {
    let l = [];
    if (o.whole && rootMode(o.root) === "3") {
      const r = state.tree[o.root];
      if (!r)
        return (
          ensureTree(o.root),
          { root: o.root, name: o.name, whole: !0, authors: [], loading: !0 }
        );
      l = r.map((d) => {
        const a = d.path || o.root + "\\" + d.name;
        return {
          name: d.name,
          path: a,
          cats: (d.cats || []).map((i) => ({
            name: i,
            path: a + "\\" + i,
            sub3: (d.subs3 && d.subs3[i]) || [],
            mode: rootMode(o.root),
          })),
          cnt: (d.cats || []).length || null,
          tip: `\uFF08\u6CA1\u6709\u5B50\u6587\u4EF6\u5939\uFF0C${d.pkgs} \u4E2A\u5305\u76F4\u63A5\u5728\u8FD9\u4E2A\u5206\u7EC4\u4E0B\uFF09`,
        };
      });
    } else if (o.whole) {
      const r = state.tree[o.root];
      if (!r)
        return (
          ensureTree(o.root),
          { root: o.root, name: o.name, whole: !0, authors: [], loading: !0 }
        );
      l = r.map((d) => {
        const a = d.path || o.root + "\\" + d.name,
          _m = rootMode(o.root);
        return {
          name: d.name,
          path: a,
          cats: (d.cats || []).map((i) => ({
            name: i,
            path: a + "\\" + i,
            sub3: (d.subs3 && d.subs3[i]) || [],
            mode: _m,
          })),
          cnt: (d.cats || []).length || null,
          tip: "",
        };
      });
    } else
      [...o.authors.entries()].forEach(([r, d]) => {
        const a = o.root + "\\" + r;
        if (d === null) {
          state.tree[o.root] || ensureTree(o.root);
          const i = state.tree[a];
          i || ensureTree(a);
          const _m = rootMode(o.root),
            p = i
              ? i.map((h) => ({
                  name: h.name,
                  path: h.path,
                  sub3: h.cats || [],
                  mode: _m,
                }))
              : null;
          l.push({
            name: r,
            path: a,
            cats: p,
            cnt: p ? p.length : null,
            tip: "",
          });
        } else {
          const _au = (state.tree[o.root] || []).find((x) => x && x.name === r),
            _s3 = (_au && _au.subs3) || {};
          const _m = rootMode(o.root),
            i = d.map((p) => ({
              name: p,
              path: a + "\\" + p,
              sub3: _s3[p] || [],
              mode: _m,
            }));
          l.push({ name: r, path: a, cats: i, cnt: i.length, tip: "" });
        }
      });
    return {
      root: o.root,
      name: o.name,
      whole: o.whole,
      authors: l,
      loading: !1,
    };
  });
  const s = ordered(
    "r",
    "@roots",
    n.map((o) => o.name),
  );
  n = n
    .map((o) => ({ g: o, i: s.indexOf(o.name) }))
    .sort((o, l) => o.i - l.i)
    .map((o) => o.g);
  for (const o of n) {
    const l = ordered(
      "a",
      o.root,
      o.authors.map((r) => r.name),
    );
    o.authors = o.authors
      .map((r) => ({ a: r, i: l.indexOf(r.name) }))
      .sort((r, d) => r.i - d.i)
      .map((r) => r.a);
    for (const r of o.authors) {
      if (!r.cats) continue;
      const d = ordered(
        "c",
        r.path,
        r.cats.map((a) => a.name),
      );
      r.cats = r.cats
        .map((a) => ({ c: a, i: d.indexOf(a.name) }))
        .sort((a, i) => a.i - i.i)
        .map((a) => a.c);
    }
  }
  for (const o of n)
    for (const l of o.authors) {
      if (
        !l.cats ||
        l.cats.some((a) => a && a.name === "\uFF08\u6839\u76EE\u5F55\uFF09")
      )
        continue;
      const r = (state.tree[o.root] || []).find((a) => a.name === l.name),
        d = (r && r.loose) || 0;
      d > 0 &&
        l.cats.length > 0 &&
        l.cats.push({
          name: "\uFF08\u6839\u76EE\u5F55\uFF09",
          path: l.path + "\\\uFF08\u6839\u76EE\u5F55\uFF09",
          loose: d,
          mode: rootMode(o.root),
        });
    }
  for (const o of n) {
    const l = (state.items || []).find((d) => d && d.path === o.root),
      r = (l && l.loose) || 0;
    r > 0 &&
      !(o.whole && rootMode(o.root) === "2") &&
      !o.authors.some(
        (d) => d && d.name === "\uFF08\u6839\u76EE\u5F55\uFF09",
      ) &&
      o.authors.push({
        name: "\uFF08\u6839\u76EE\u5F55\uFF09",
        path: o.root + "\\\uFF08\u6839\u76EE\u5F55\uFF09",
        cats: [],
        cnt: null,
        tip: `\uFF08\u8FD9\u4E2A\u76EE\u5F55\u4E0B\u6709 ${r} \u4E2A\u6563\u5305\uFF0C\u52FE\u8FD9\u91CC\u5C31\u662F\u53EA\u6536\u8FD9\u4E9B\u6563\u5305\uFF09`,
        loose: r,
      });
  }
  state.view = n;
  const c = n
    .map((o) => {
      const l = "d:" + o.root,
        r = !state.tFold.has(l),
        d =
          state.cur &&
          state.cur.level === "d" &&
          state.cur.parent === "@roots" &&
          state.cur.name === o.name;
      let a = "";
      return (
        o.loading
          ? (a = '<div class="t-tip">\u8BFB\u53D6\u4E2D\u2026</div>')
          : o.authors.length
            ? (a = o.authors
                .map((i) => {
                  const p = "a:" + i.path,
                    h = !state.tFold.has(p),
                    f =
                      state.cur &&
                      state.cur.level === "a" &&
                      state.cur.parent === o.root &&
                      state.cur.name === i.name,
                    u = "a|" + o.root + "|" + i.name,
                    m = i.cats;
                  let g = "";
                  return (
                    m === null
                      ? (g =
                          '<div class="t-tip">\u8BFB\u53D6\u4E2D\u2026</div>')
                      : m.length
                        ? (g = m.map((k) => catRowHtml(k, i.path)).join(""))
                        : (g = `<div class="t-tip">${escapeHtml(i.tip || "")}</div>`),
                    `<div class="t-author${f ? " sel" : ""}" data-k="${encodeURIComponent(u)}" data-p="${encodeURIComponent(i.path)}" data-fold="${encodeURIComponent(p)}" draggable="true">
          <span class="t-tri${h ? " open" : ""}" data-tri="1"></span><span class="t-gbox${o.whole || selHas(i.path) ? " ck" : ""}" data-g="${encodeURIComponent(i.path)}" title="勾上=这个主标签进包，点掉=不进包"></span>
          <span class="t-nm">${escapeHtml(i.name)}</span>
          ${i.loose ? `<span class="t-cnt t-loose">${i.loose} \u4E2A\u6563\u5305</span>` : i.cnt ? `<span class="t-cnt">${i.cnt}</span>` : ""}
        </div>
        ${h ? `<div class="t-cats">${g}</div>` : ""}`
                  );
                })
                .join(""))
            : (a =
                '<div class="t-tip">\u8FD9\u4E2A\u76EE\u5F55\u4E0B\u6CA1\u6709\u5B50\u6587\u4EF6\u5939</div>'),
        `<div class="pitem2">
      <div class="prow${d ? " sel" : ""}" data-k="${encodeURIComponent("d|@roots|" + o.name)}" data-p="${encodeURIComponent(o.root)}" data-fold="${encodeURIComponent(l)}" draggable="true">
        <span class="t-tri${r ? " open" : ""}" data-tri="1"></span>
        <span class="pn" title="${escapeHtml(o.root)}">${escapeHtml(o.name)}</span>
        ${o.whole ? "" : `<span class="x" data-del="${encodeURIComponent(o.root)}" style="width:14px;height:14px;">${X_SVG}</span>`}
      </div>
      ${r ? `<div class="t-kids">${a}</div>` : ""}
    </div>`
      );
    })
    .join("");
  ((t.innerHTML = c),
    t.querySelectorAll("[data-tri]").forEach((o) => {
      o.addEventListener("click", (l) => {
        l.stopPropagation();
        const r = o.closest("[data-fold]");
        if (!r) return;
        const d = decodeURIComponent(r.dataset.fold);
        (state.tFold.has(d) ? state.tFold.delete(d) : state.tFold.add(d),
          renderPicked());
      });
    }),
    t.querySelectorAll("[data-k]").forEach((o) => {
      const l = () => decodeURIComponent(o.dataset.k).split("|");
      (o.addEventListener("click", (r) => {
        if (r.target.closest("[data-del]") || r.target.closest("[data-tri]"))
          return;
        const [d, a, i] = l();
        ((state.cur = {
          level: d,
          parent: a,
          name: i,
          path: decodeURIComponent(o.dataset.p || ""),
        }),
          renderPicked());
      }),
        o.addEventListener("dragstart", (r) => {
          const [d, a, i] = l();
          ((dragging = { level: d, parent: a, name: i }),
            o.classList.add("drag"),
            r.dataTransfer &&
              ((r.dataTransfer.effectAllowed = "move"),
              r.dataTransfer.setData("text/plain", i)));
        }),
        o.addEventListener("dragover", (r) => {
          if (!dragging) return;
          const [d, a, i] = l();
          d !== dragging.level ||
            a !== dragging.parent ||
            i === dragging.name ||
            (r.preventDefault(),
            r.dataTransfer && (r.dataTransfer.dropEffect = "move"),
            t
              .querySelectorAll(".over")
              .forEach((p) => p.classList.remove("over")),
            o.classList.add("over"));
        }),
        o.addEventListener("dragleave", () => o.classList.remove("over")),
        o.addEventListener("drop", (r) => {
          if (!dragging) return;
          r.preventDefault();
          const [d, a, i] = l();
          if (
            d !== dragging.level ||
            a !== dragging.parent ||
            i === dragging.name
          )
            return;
          const p = dragging.name;
          ((dragging = null), reorderWithin(d, a, p, i));
        }),
        o.addEventListener("dragend", () => {
          ((dragging = null),
            t
              .querySelectorAll(".drag,.over")
              .forEach((r) => r.classList.remove("drag", "over")));
        }));
    }),
    t.querySelectorAll("[data-del]").forEach((o) => {
      o.addEventListener("click", (l) => {
        (l.stopPropagation(),
          l.preventDefault(),
          (state.cur = null),
          removeSel(decodeURIComponent(o.dataset.del)));
      });
    }),
    syncOrdButtons(),
    syncFoldBtn());
}
function cancelCur() {
  const t = state.cur;
  if (!t) return;
  let e = t.path;
  (t.level === "a" &&
    state.view.find((s) => s.whole && s.root === t.parent) &&
    (e = t.parent),
    (state.cur = null),
    removeSel(e),
    renderPicked());
}
function allAuthorKeys() {
  const t = [];
  for (const e of state.view) for (const n of e.authors) t.push("a:" + n.path);
  return t;
}
function foldFirstLevel() {
  const t = allAuthorKeys();
  if (!t.length) return;
  const e = t.every((n) => state.tFold.has(n));
  for (const n of t) e ? state.tFold.delete(n) : state.tFold.add(n);
  renderPicked();
}
window.__rerenderPick = renderPicked;
function syncFoldBtn() {
  const t = $("btnOrdFold");
  if (!t) return;
  const e = allAuthorKeys();
  if (((t.style.display = e.length ? "" : "none"), !e.length)) return;
  const n = e.every((s) => state.tFold.has(s));
  ((t.textContent = n ? "\u229E \u5C55\u5F00" : "\u229F \u6536\u8D77"),
    (t.title = n
      ? "\u4E00\u952E\u5C55\u5F00\u6240\u6709\u5206\u7EC4"
      : "\u4E00\u952E\u6536\u8D77\u6240\u6709\u5206\u7EC4"));
}
const treeQueue = [];
let treeBusy = !1;
function ensureTree(t) {
  state.tree[t] !== void 0 ||
    treeQueue.indexOf(t) >= 0 ||
    (treeQueue.push(t), pumpTree());
}
function pumpTree() {
  if (treeBusy || !treeQueue.length) return;
  const t = treeQueue.shift();
  ((treeBusy = !0),
    api
      .get("/api/tree?path=" + encodeURIComponent(t))
      .then((e) => {
        state.tree[t] = e.ok ? e.authors || [] : [];
      })
      .catch(() => {
        state.tree[t] = [];
      })
      .finally(() => {
        ((treeBusy = !1), renderPicked(), pumpTree());
      }));
}
function escapeHtml(t) {
  return String(t).replace(
    /[&<>"']/g,
    (e) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        e
      ],
  );
}
async function loadList(t) {
  if (!t) return;
  const e = await api.get("/api/list?root=" + encodeURIComponent(t));
  if (!e.ok) {
    ((state.items = []), state.open.clear(), (state.kids = {}), renderList());
    return;
  }
  ((state.items = e.items || []),
    state.open.clear(),
    (state.kids = {}),
    (state.tree = {}),
    pruneSelection(),
    renderList(),
    renderPicked(),
    renderPill());
}
function pruneSelection() {
  const items = state.items || [],
    norm = (p) =>
      String(p || "")
        .toLowerCase()
        .replace(/\//g, "\\");
  state.selected = (state.selected || []).filter(function (p) {
    const q = norm(p);
    return items.some(function (it) {
      const r = norm(it.path);
      return q === r || q.indexOf(r + "\\") === 0;
    });
  });
}
const MARU_URL = "https://www.curseforge.com/sims4/mods/dynamic-cas-columns",
  maruLink = (t) =>
    ` <a href="${MARU_URL}" target="_blank" title="maru \u7684\u539F\u4F5C\u9875\u9762\uFF08CurseForge\uFF09" style="color:inherit;text-decoration:underline;text-underline-offset:2px;">${t}</a>`;
function renderPre(t) {
  const e = (t && t.items ? t.items : []).find((o) => /Companion/.test(o.name)),
    n = $("preNote");
  if (!n) return;
  if (!e) {
    n.style.display = "none";
    return;
  }
  n.style.display = "flex";
  const s = $("preText");
  if (!s) return;
  const c = escapeHtml(e.name || "\u524D\u7F6E maru_Dynamic_CAS_Companion");
  e.level === "ok"
    ? ((n.style.color = "#6fa98a"),
      (s.innerHTML =
        c + "\uFF1A" + escapeHtml(e.detail) + maruLink("\u539F\u4F5C\u9875")))
    : e.level === "warn"
      ? ((n.style.color = "#d98c6f"),
        (s.innerHTML =
          c + "\uFF1A" + escapeHtml(e.detail) + maruLink("\u539F\u4F5C\u9875")))
      : ((n.style.color = "#c0405f"),
        (s.innerHTML =
          c +
          "\uFF1A" +
          escapeHtml(
            e.detail ||
              "\u6CA1\u627E\u5230\uFF0C\u6E38\u620F\u91CC\u4E0D\u4F1A\u51FA\u73B0\u5206\u7EC4\u680F",
          ) +
          maruLink("\u53BB\u4E0B\u8F7D")));
}
async function refreshPre() {
  if (window.__CFG__ && window.__CFG__.check)
    return renderPre(window.__CFG__.check);
  const t = await api.get("/api/check");
  renderPre(t);
}
const TECH_RE = [
  /^Command Failed/i,
  /^stderr:/i,
  /\bnode\.exe\b/i,
  /\bat\s+\S+\s*\(\S*:\d+:\d+\)/,
  /Node\.js v\d+/,
  /^Error:\s/,
];
function isTechLine(t) {
  const e = String(t || "");
  return TECH_RE.some((n) => n.test(e));
}
let idleTimer = null,
  idleTick = 0;
function kickIdleWatch() {
  (clearTimeout(idleTimer),
    (idleTick = 0),
    !(!state || !state.scanning) &&
      (idleTimer = setTimeout(function t() {
        if (
          !(!state || !state.scanning) &&
          (idleTick++, (idleTimer = setTimeout(t, 2e4)), idleTick === 2)
        ) {
          const e = $("scanSub");
          e &&
            (e.textContent =
              "\u9762\u677F\u6B63\u5728\u91CD\u7F16\u8BD1\u2026\uFF08\u8FD9\u6B65\u4E00\u822C 3~10 \u79D2\uFF0C\u6700\u591A 2 \u5206\u949F\uFF0C\u8D85\u65F6\u4F1A\u81EA\u52A8\u62A5\u9519\uFF09");
        }
      }, 4e4)));
}
function logLine(t, e) {
  kickIdleWatch();
  const n = isTechLine(t);
  if ((state.lines.push({ text: t, cls: e || "", tech: n }), n)) {
    const o = $("techBox");
    if (o) {
      const l = document.createElement("div");
      ((l.textContent = t), o.appendChild(l));
      const r = $("techWrap");
      r && r.classList.add("show");
      const d = $("techHdText");
      (d &&
        (d.textContent = `\u8BE6\u7EC6\u4FE1\u606F\uFF08\u6280\u672F\u65E5\u5FD7 ${state.lines.filter((a) => a.tech).length} \u6761\uFF09`),
        (o.scrollTop = o.scrollHeight));
    }
    return;
  }
  const s = $("logBox"),
    c = document.createElement("div");
  (e && (c.className = e),
    (c.textContent = t),
    s.appendChild(c),
    (s.scrollTop = s.scrollHeight),
    (state.logOpen = !0));
}
function renderBanner(t) {
  const e = $("scanBanner");
  if (!e) return;
  const n = state.lines,
    s = (v) => n.find((b) => v.test(b.text)),
    c = n.filter((v) => v.cls === "err"),
    o = s(/面板包生成失败|筛选器包生成失败/),
    l = s(/数据包】生成完成|数据包生成完成/),
    r = s(/数据包】生成失败|数据包生成失败/),
    d = s(/没有分组|没有可用的 CAS|扫不到|勾选的目录里/),
    a = s(/跳过无 CAS|跳过无CAS/),
    i = (() => {
      const v = (a ? a.text : "").match(/(\d+)\s*个/);
      return v ? Number(v[1]) : 0;
    })(),
    p = s(/个包|package|读取/),
    h = s(/⚠ 加载顺序/);
  let f = "ok",
    u = "\u2713",
    m = "\u5168\u90E8\u5B8C\u6210",
    g = "";
  (o || r || t !== 0
    ? ((f = "bad"),
      (u = "!"),
      o && l
        ? ((m =
            "\u9762\u677F\u5305\u672A\u751F\u6210 \u2014\u2014 \u6E38\u620F\u91CC\u4E0D\u4F1A\u51FA\u73B0\u5206\u7EC4\u680F"),
          (g =
            "\u6570\u636E\u5305\u5DF2\u7ECF\u5199\u8FDB Mods\uFF0C\u4F46\u9762\u677F\u5305\u751F\u6210\u5931\u8D25\uFF0C\u6240\u4EE5\u8FDB\u6E38\u620F\u770B\u4E0D\u5230\u65B0\u6807\u7B7E\u3002"))
        : r
          ? ((m = "\u6570\u636E\u5305\u672A\u751F\u6210"),
            (g =
              "\u4E24\u4E2A\u5305\u90FD\u6CA1\u5199\u8FDB Mods\uFF0C\u8FD9\u6B21\u8FDB\u6E38\u620F\u770B\u4E0D\u5230\u53D8\u5316\u3002"))
          : ((m =
              "\u626B\u63CF\u7ED3\u675F\u4E86\uFF0C\u4F46\u6709\u5931\u8D25\u9879"),
            (g =
              "\u4E0B\u9762\u65E5\u5FD7\u91CC\u6709\u7EA2\u8272\u884C\uFF0C\u53EF\u4EE5\u70B9\u300C\u67E5\u770B\u62A5\u544A\u300D\u770B\u6280\u672F\u7EC6\u8282\u3002")),
      i && !o && !r && !l
        ? ((m = "\u9762\u677F\u5305\u672A\u751F\u6210"),
          (g = `\u5F53\u524D\u9009\u4E2D\u76EE\u5F55\u626B\u63CF\u5B8C\u6210\uFF0C\u4F46\u5176\u4E2D ${i} \u4E2A\u5305\u5747\u4E3A\u975E CAS \u5185\u5BB9\uFF08\u5BB6\u5177\u3001\u5EFA\u7B51\u3001\u62C9\u6746\u7B49\uFF09\uFF0C\u4E0D\u4F1A\u4EA7\u51FA\u5206\u7EC4\u7B5B\u9009\u6807\u7B7E\u3002`))
        : p ||
          ((m = "\u9762\u677F\u5305\u672A\u751F\u6210"),
          (g =
            "\u5728\u9009\u4E2D\u76EE\u5F55\u4E0B\u6CA1\u6709\u627E\u5230\u4EFB\u4F55\u53EF\u626B\u63CF\u7684 package \u6A21\u7EC4\u6587\u4EF6\uFF0C\u8BF7\u68C0\u67E5\u9009\u62E9\u7684\u6587\u4EF6\u5939\u8DEF\u5F84\u3002")))
    : h
      ? ((f = "warn"),
        (u = "!"),
        (m = "加载顺序需要确认"),
        (g =
          "两个 0000 包没有排在 maru 前面；如果游戏里看不到分组栏，先把它们移到 maru 前面再试。前置 maru 保持原版，不要改动。"))
      : c.length
        ? ((f = "warn"),
          (u = "!"),
          (m = `\u5B8C\u6210\uFF0C\u4F46\u6709 ${c.length} \u6761\u9519\u8BEF\u63D0\u793A`),
          (g = c[0].text.replace(/^[❌⚠️✘×\s]+/, "").slice(0, 80)))
        : ((m =
            "\u5168\u90E8\u5B8C\u6210\uFF0C\u4E24\u4E2A\u5305\u5DF2\u5199\u5165 Mods"),
          (g =
            "两个包已写入 Mods。进游戏看左侧有没有主标签；没有的话先打开自检/日志，确认前置 maru 已检测到。")),
    (function () {
      const _flt = n.find(function (v) {
        return /部位过滤\s*：/.test(v.text);
      });
      if (_flt) {
        var _ft = _flt.text
          .replace(/\s+/g, " ")
          .trim()
          .replace(/部位过滤 ?：/, "部位过滤：")
          .replace(/ · (本次反射|全用缓存).*/, "");
        g = g + " · " + _ft;
      }
    })(),
    (e.className = "banner show " + f),
    ($("bnIco").textContent = u),
    ($("bnTitle").textContent = m),
    ($("bnSub").textContent = g));
  const k = $("scanTitle");
  k &&
    (k.textContent =
      f === "ok"
        ? "\u626B\u63CF\u5B8C\u6210"
        : f === "warn"
          ? "\u626B\u63CF\u7ED3\u675F\uFF08\u6709\u63D0\u9192\uFF09"
          : "\u626B\u63CF\u7ED3\u675F\uFF08\u6CA1\u751F\u6210\u9762\u677F\u5305\uFF09");
  const w = $("scanSub");
  w &&
    (w.textContent =
      f === "ok"
        ? "两个包已经写入 Mods，进游戏确认主标签"
        : f === "warn"
          ? "\u6709\u63D0\u793A\u9879\uFF0C\u4E0D\u5F71\u54CD\u51FA\u5305"
          : "\u770B\u4E0B\u9762\u7684\u539F\u56E0\u548C\u7EA2\u8272\u90A3\u884C");
  const C = $("scanBar");
  (C &&
    (C.style.background =
      f === "ok"
        ? "linear-gradient(90deg,#9ad9bb,#5fb894)"
        : f === "warn"
          ? "linear-gradient(90deg,#f6cf9a,#eaa15e)"
          : "linear-gradient(90deg,#f6aac0,#e06385)"),
    setDocTitle(
      f === "ok"
        ? `\u2705 \u751F\u6210\u5B8C\u6210 \xB7 ${BASE_TITLE}`
        : f === "warn"
          ? `\u26A0 \u6709\u63D0\u793A \xB7 ${BASE_TITLE}`
          : `\u26A0 \u672A\u51FA\u5305 \xB7 ${BASE_TITLE}`,
    ),
    f !== "ok" &&
      showToast(f, m, g, () => {
        const v = $("scanBanner");
        v && v.scrollIntoView({ block: "center", behavior: "smooth" });
        const b = $("techWrap");
        b && b.classList.add("open");
      }));
}
function updateSlotTip() {
  const tip = $("modeTip");
  if (!tip) return;
  let used = null;
  for (let i = state.lines.length - 1; i >= 0; i--) {
    const m = String(state.lines[i].text || "").match(
      /勾选槽位\s*：\s*已用\s*(\d+)/,
    );
    if (m) {
      used = m[1];
      break;
    }
  }
  tip.textContent =
    "每个扫描根可在左边单独选 二级 / 三级" +
    (used !== null
      ? ` · 勾选槽位：${used} / ${(window.__CFG__ && window.__CFG__.maxSlots) || 768}`
      : "");
}
function setProgress(t, e) {
  const n = Math.max(0, Math.min(100, t));
  if (
    ($("scanBar") && ($("scanBar").style.width = n + "%"),
    $("scanPct") && ($("scanPct").textContent = Math.round(n) + "%"),
    $("barFill") && ($("barFill").style.width = n + "%"),
    $("pctText") &&
      ($("pctText").textContent =
        e || Math.round(n) + "% \xB7 \u6B63\u5728\u626B\u63CF"),
    state.scanning)
  ) {
    const s = Math.round(n);
    s !== titlePct &&
      ((titlePct = s),
      setDocTitle(`\u23F3 \u626B\u63CF\u4E2D ${s}% \xB7 ${BASE_TITLE}`));
  }
}
function setStage(phase, pct, label) {
  kickIdleWatch();
  const n = Math.max(0, Math.min(100, Number(pct) || 0));
  const lab = label || "";
  if (phase === "scan") {
    const sb = $("scanBar"),
      sp = $("scanPct");
    (sb && (sb.style.width = n + "%"),
      sp && (sp.textContent = Math.round(n) + "%"));
    const bb = $("buildBar"),
      bp = $("buildPct");
    (bb && (bb.style.width = "0%"), bp && (bp.textContent = "0%"));
    $("scanSub") && ($("scanSub").textContent = lab);
    $("scanTitle") &&
      ($("scanTitle").textContent = "正在扫描 · " + (lab || "读取模组包"));
    ($("barFill") && ($("barFill").style.width = n + "%"),
      $("pctText") &&
        ($("pctText").textContent =
          Math.round(n) + "% · " + (lab || "正在扫描")));
  } else {
    const sb = $("scanBar"),
      sp = $("scanPct");
    (sb && (sb.style.width = "100%"), sp && (sp.textContent = "100%"));
    const bb = $("buildBar"),
      bp = $("buildPct");
    (bb && (bb.style.width = n + "%"),
      bp && (bp.textContent = Math.round(n) + "%"));
    $("scanSub") && ($("scanSub").textContent = lab);
    $("scanTitle") &&
      ($("scanTitle").textContent = "正在生成 · " + (lab || "打包模组包"));
    ($("barFill") && ($("barFill").style.width = n + "%"),
      $("pctText") &&
        ($("pctText").textContent =
          Math.round(n) + "% · " + (lab || "正在生成")));
  }
}
let titlePct = -1,
  titleTouched = !1;
function setDocTitle(t) {
  ((document.title = t), (titleTouched = t !== BASE_TITLE));
}
function resetDocTitle() {
  titleTouched && ((document.title = BASE_TITLE), (titleTouched = !1));
}
(window.addEventListener("focus", resetDocTitle),
  document.addEventListener("visibilitychange", () => {
    document.hidden || resetDocTitle();
  }));
let toastTimer = null;
function showToast(t, e, n, s) {
  const c = $("toast");
  c &&
    (($("toastIcon").textContent = t === "ok" ? "\u2713" : "!"),
    ($("toastTitle").textContent = e),
    ($("toastSub").textContent = n || ""),
    (c.className = "toast show " + t),
    (c.onclick = () => {
      (hideToast(), s && s());
    }),
    clearTimeout(toastTimer),
    (toastTimer = setTimeout(hideToast, 4600)));
}
function hideToast() {
  const t = $("toast");
  (t && (t.className = "toast"), clearTimeout(toastTimer));
}
function buildScanPayload() {
  const t = (d) => String(d).replace(/\//g, "\\"),
    e = [],
    n = new Set(),
    s = {};
  for (const d of state.selected) {
    const a = t(d).toLowerCase();
    let i = state.items.find((h) => t(h.path).toLowerCase() === a);
    if (
      (i ||
        (i = state.items
          .filter((f) => a.startsWith(t(f.path).toLowerCase() + "\\"))
          .sort((f, u) => u.path.length - f.path.length)[0]),
      !i)
    )
      continue;
    if ((e.includes(i.path) || e.push(i.path), t(i.path).toLowerCase() === a)) {
      n.add(i.path);
      continue;
    }
    if (n.has(i.path)) continue;
    const p = t(d).slice(t(i.path).length + 1);
    if (!p) {
      n.add(i.path);
      continue;
    }
    (s[i.path] = s[i.path] || []).push(p);
  }
  const c = {};
  for (const [d, a] of Object.entries(s)) {
    if (n.has(d)) continue;
    const i = [...new Set(a)],
      p = i.filter(
        (h) =>
          !i.some(
            (f) =>
              f !== h && h.toLowerCase().startsWith(f.toLowerCase() + "\\"),
          ),
      );
    p.length && (c[d] = p);
  }
  const o = [],
    l = new Set(),
    r = {};
  for (const d of state.view)
    for (const a of d.authors)
      if (
        (l.has(a.name) || (l.add(a.name), o.push(a.name)),
        a.cats && a.cats.length)
      ) {
        const i = r[a.name] || (r[a.name] = []);
        for (const p of a.cats) i.includes(p.name) || i.push(p.name);
      }
  const rm = {};
  for (const d of e) rm[d] = rootMode(d);
  return {
    roots: e,
    only: c,
    order: o.length ? { authors: o, cats: r } : null,
    rootModes: rm,
  };
}
async function cleanGenerated(t) {
  if (
    !confirm(`\u6E05\u7406\u4F1A\u505A\u4E24\u4EF6\u4E8B\uFF1A

\u2460 \u628A\u672C\u5DE5\u5177\u5199\u5165 Mods \u7684\u4E24\u4E2A\u5305\u79FB\u5230 \u5907\u4EFD\\\u5DF2\u79FB\u9664_\u65F6\u95F4\\ \uFF08\u4E0D\u662F\u76F4\u63A5\u5220\u9664\uFF0C\u9700\u8981\u65F6\u53EF\u4EE5\u79FB\u56DE\u6765\uFF09
\u2461 \u5220\u9664 Mods \u540C\u7EA7\u7684 localthumbcache.package\uFF08\u6E38\u620F\u4E0B\u6B21\u542F\u52A8\u4F1A\u81EA\u52A8\u91CD\u5EFA\uFF0C\u53EA\u662F\u9996\u6B21\u52A0\u8F7D\u7A0D\u6162\uFF09

\u786E\u5B9A\u6E05\u7406\u5417\uFF1F`)
  )
    return;
  const n = $("cleanCacheBtn");
  n && ((n.textContent = "\u6E05\u7406\u4E2D\u2026"), (n.onclick = null));
  let s = null;
  try {
    s = await api.post("/api/remove-packs", { mods: t, withCache: !0 });
  } catch (o) {
    s = { ok: !1, msg: "\u8BF7\u6C42\u5931\u8D25\uFF1A" + o.message };
  }
  n &&
    ((n.textContent = "\u6E05\u7406\u751F\u6210\u5305"),
    (n.style.display = "none"));
  const c = (s && s.msg) || "\u6CA1\u6709\u8FD4\u56DE\u7ED3\u679C";
  if (
    (logLine(
      (s && s.ok ? "\u{1F9F9} " : "\u274C ") + c,
      s && s.ok ? "good" : "bad",
    ),
    alert(c),
    s && s.backupDir)
  ) {
    $("scanFootText").innerHTML =
      `\u5DF2\u6E05\u7406\uFF1A${escapeHtml(c)}\u3000|\u3000<a href="#" id="openBak" style="color:#e15c85;text-decoration:none;">\u6253\u5F00\u5907\u4EFD\u6587\u4EF6\u5939</a>`;
    const o = $("openBak");
    o &&
      o.addEventListener("click", (l) => {
        (l.preventDefault(),
          api.get("/api/open?path=" + encodeURIComponent(s.backupDir)));
      });
  } else $("scanFootText").textContent = "\u5DF2\u6E05\u7406\uFF1A" + c;
}
async function refreshNameFixes() {
  if (state.scanning) return;
  const b = $("bnFix");
  try {
    const r = await api.post("/api/name-preview", {
      roots: buildScanPayload().roots,
    });
    state.nameFixes = r && Array.isArray(r.items) ? r.items : [];
  } catch {
    state.nameFixes = [];
  }
  b && (b.style.display = state.nameFixes.length ? "" : "none");
}
function remapStatePaths(t, e) {
  const n = (s) => (typeof s === "string" ? s.split(t).join(e) : s);
  try {
    state.selected = state.selected.map(n);
  } catch {}
  try {
    state.open = new Set([...state.open].map(n));
  } catch {}
  try {
    state.items = state.items.map((s) =>
      Object.assign({}, s, { path: n(s.path) }),
    );
  } catch {}
  const o = t.replace(/\\/g, "\\\\"),
    l = e.replace(/\\/g, "\\\\");
  for (const s of ["tree", "view"])
    try {
      const c = JSON.stringify(state[s]);
      state[s] = JSON.parse(c.split(o).join(l));
    } catch {}
}
async function fixNameIssues() {
  if (!state.nameFixes.length) return;
  const t = state.nameFixes
      .slice(0, 10)
      .map(
        (s) =>
          `${s.oldName}  →  ${s.newName}${s.conflict || s.duplicate ? "（有冲突，不会覆盖）" : ""}`,
      )
      .join("\n"),
    e =
      state.nameFixes.length > 10
        ? `\n……另有 ${state.nameFixes.length - 10} 个`
        : "",
    n = `发现 ${state.nameFixes.length} 个文件夹名含保留符号（# : ,）：\n\n${t}${e}\n\n｜ 是内部层级分隔符，不处理。\n改名后会自动重新扫描。确认改名吗？`;
  if (!confirm(n)) return;
  const s = await api.post("/api/name-fix", {
    items: state.nameFixes,
    roots: buildScanPayload().roots,
  });
  if (!s || !s.ok) {
    alert((s && s.msg) || "符号修正失败");
    return;
  }
  for (const c of s.renamed || []) remapStatePaths(c.oldDir, c.newDir);
  state.nameFixes = [];
  const c = $("bnFix");
  c && (c.style.display = "none");
  alert(`${s.msg || "符号修正完成"}${s.log ? `\n日志：${s.log}` : ""}`);
  await startScan();
}
async function restoreScanState() {
  let s = null;
  try {
    s = await api.get("/api/state");
  } catch {
    return;
  }
  if (!s || (!s.running && !s.finishedAt)) return;
  ((state.scanning = !!s.running),
    (state.scanFinished = !s.running && !!s.finishedAt),
    (state.scanStartedAt = Number(s.startedAt) || 0),
    (state.lines = []));
  const lb = $("logBox");
  lb && (lb.innerHTML = "");
  const tb = $("techBox");
  tb && (tb.innerHTML = "");
  const tw = $("techWrap");
  (tw && (tw.className = "techwrap"), showPage("scan"));
  const logs = Array.isArray(s.log) ? s.log : [];
  (logs.forEach((x) => {
    x && x.text != null && logLine(String(x.text), x.cls || "");
  }),
    (state.reportPath = s.report || ""));
  const total = Number(s.total) || 0,
    done = Number(s.done) || 0,
    building =
      !!s.running &&
      logs.some((x) =>
        /正在生成|生成模组包|第 6 步/.test(String((x && x.text) || "")),
      );
  if (s.running) {
    if (building)
      (setSteps("scanDone"),
        setStage("build", 0, "正在生成模组包…"),
        ($("scanTitle").textContent = "正在生成…"));
    else {
      const pct = total
        ? Math.max(0, Math.min(99, Math.round((done / total) * 100)))
        : 0;
      (setProgress(
        pct,
        total ? `${pct}% · 第 ${done}/${total} 个主标签` : "扫描仍在后台进行…",
      ),
        setSteps("start"),
        ($("scanTitle").textContent = "正在扫描…"),
        ($("scanSub").textContent = s.current
          ? "【" + s.current + "】"
          : "扫描仍在后台进行…"));
    }
    (($("scanFootText").textContent =
      "扫描仍在后台进行；刷新页面会恢复到这里，关闭界面会结束扫描。"),
      ($("stopBtn").style.display = ""),
      ($("stopBtn").textContent = "停止扫描"),
      ($("stopBtn").style.pointerEvents = ""),
      ($("stopBtn").style.color = ""),
      $("btnReport") && ($("btnReport").style.display = "none"),
      $("bnReport") && ($("bnReport").style.display = "none"),
      $("bnFix") && ($("bnFix").style.display = "none"),
      $("cleanCacheBtn") && ($("cleanCacheBtn").style.display = "none"),
      updateSlotTip());
  } else {
    const code = s.code == null ? 1 : Number(s.code);
    (setSteps("finish"),
      setProgress(100, code === 0 ? "100% · 全部完成" : "100% · 有失败项"),
      renderBanner(code),
      updateSlotTip(),
      ($("stopBtn").style.display = "none"),
      $("btnReport") && ($("btnReport").style.display = s.report ? "" : "none"),
      $("bnReport") && ($("bnReport").style.display = s.report ? "" : "none"));
    if (s.mods && (s.packs || []).length) {
      $("scanFootText").innerHTML =
        `已写入：${escapeHtml(s.mods)}　|　<a href="#" id="openMods" style="color:#e15c85;text-decoration:none;">打开 Mods 文件夹</a>`;
      const om = $("openMods");
      om &&
        om.addEventListener("click", (ev) => {
          (ev.preventDefault(),
            api.get("/api/open?path=" + encodeURIComponent(s.mods || "")));
        });
    } else
      $("scanFootText").textContent = "本次没有生成包，只出报告（未写入 Mods）";
    $("scanFootText").innerHTML +=
      `　|　<span style="color:${state.cfg && state.cfg.filterEnabled ? "#e15c85" : "#9a8892"}">部位过滤 ${state.cfg && state.cfg.filterEnabled ? "开" : "关"}</span>`;
    const cb = $("cleanCacheBtn");
    cb &&
      (code === 0 && s.mods && (s.packs || []).length
        ? ((cb.style.display = ""), (cb.onclick = () => cleanGenerated(s.mods)))
        : (cb.style.display = "none"));
  }
  (refreshNameFixes(), refreshRunButton());
}
async function startScan() {
  if (state.scanning) return;
  if (state.gameRunning) {
    alert("检测到《模拟人生 4》正在运行，请先关闭游戏，再生成筛选包。");
    return;
  }
  if (!state.selected.length) {
    alert(
      "\u5148\u5728\u5DE6\u8FB9\u52FE\u9009\u8981\u52A0\u5165\u7684\u76EE\u5F55",
    );
    return;
  }
  ((state.scanning = !0),
    (state.scanFinished = !1),
    (state.scanStartedAt = Date.now()),
    (state.lines = []),
    ($("logBox").innerHTML = ""),
    $("techBox") && ($("techBox").innerHTML = ""),
    $("techWrap") && ($("techWrap").className = "techwrap"),
    $("scanBanner") && ($("scanBanner").className = "banner"),
    $("btnReport") && ($("btnReport").style.display = "none"),
    $("bnReport") && ($("bnReport").style.display = "none"),
    $("bnFix") && ($("bnFix").style.display = "none"),
    (state.nameFixes = []),
    $("scanBar") && ($("scanBar").style.background = ""),
    showPage("scan"),
    ($("scanTitle").textContent = "\u6B63\u5728\u626B\u63CF\u2026"),
    ($("scanSub").textContent = "\u51C6\u5907\u4E2D\u2026"),
    ($("scanFootText").textContent =
      "\u626B\u63CF\u4E2D\uFF0C\u5B8C\u6210\u540E\u81EA\u52A8\u5199\u5165 Mods\uFF0C\u65E7\u5305\u4FDD\u7559\u5230 \u5907\u4EFD\\"),
    ($("stopBtn").style.display = ""),
    $("modeTip") && ($("modeTip").textContent = "勾选槽位：统计中…"),
    $("cleanCacheBtn") && ($("cleanCacheBtn").style.display = "none"),
    setProgress(0, "0%"),
    setSteps("start"));
  const t = buildScanPayload(),
    e = await api.post("/api/scan", {
      roots: t.roots,
      only: t.only,
      order: t.order,
      mode: "2",
      rootModes: t.rootModes,
      mods: state.cfg.mods || "",
    });
  e.ok ||
    ((state.scanning = !1),
    alert(e.msg || "\u542F\u52A8\u5931\u8D25"),
    showPage("setup"));
}
function bindEvents() {
  const t = new EventSource("/api/events");
  (t.addEventListener("start", (e) => {
    const n = JSON.parse(e.data);
    ((state.scanning = !0),
      (state.scanFinished = !1),
      (state.scanStartedAt = n.at || Date.now()),
      refreshRunButton());
  }),
    t.addEventListener("log", (e) => {
      const n = JSON.parse(e.data);
      logLine(n.text, n.cls);
    }),
    t.addEventListener("progress", (e) => {
      const n = JSON.parse(e.data);
      if (n.phase) {
        setStage(n.phase, n.pct, n.label || "");
      } else {
        (setProgress(
          n.pct,
          `${n.pct}% \xB7 \u7B2C ${n.done}/${n.total} \u4E2A\u5206\u7EC4`,
        ),
          ($("scanTitle").textContent =
            `\u6B63\u5728\u626B\u63CF \xB7 \u7B2C ${n.done} / ${n.total} \u4E2A\u5206\u7EC4`));
      }
    }),
    t.addEventListener("current", (e) => {
      const n = JSON.parse(e.data);
      $("scanSub").textContent = `\u3010${n.name}\u3011`;
    }),
    t.addEventListener("phase", (e) => {
      const n = JSON.parse(e.data);
      n.phase === "scanDone"
        ? setSteps("scanDone")
        : n.phase === "build" && setSteps("build");
    }),
    t.addEventListener("done", (e) => {
      const n = JSON.parse(e.data);
      ((state.scanning = !1),
        (state.scanFinished = !0),
        (state.reportPath = n.report || ""),
        $("btnReport") &&
          ($("btnReport").style.display = n.report ? "" : "none"),
        $("bnReport") && ($("bnReport").style.display = n.report ? "" : "none"),
        refreshRunButton(),
        clearTimeout(idleTimer),
        setSteps("finish"),
        setProgress(
          100,
          n.code === 0
            ? "100% \xB7 \u5168\u90E8\u5B8C\u6210"
            : "100% \xB7 \u6709\u5931\u8D25\u9879",
        ),
        renderBanner(n.code),
        updateSlotTip(),
        ($("stopBtn").style.display = "none"),
        ($("scanFootText").innerHTML =
          n.mods && (n.packs || []).length
            ? `已写入：${escapeHtml(n.mods)}　|　<a href="#" id="openMods" style="color:#e15c85;text-decoration:none;">打开 Mods 文件夹</a>`
            : "本次没有生成包，只出报告（未写入 Mods）"),
        ($("scanFootText").innerHTML +=
          `　|　<span style="color:${state.cfg && state.cfg.filterEnabled ? "#e15c85" : "#9a8892"}">部位过滤 ${state.cfg && state.cfg.filterEnabled ? "开" : "关"}</span>`));
      const s = $("openMods");
      s &&
        s.addEventListener("click", (o) => {
          (o.preventDefault(),
            api.get("/api/open?path=" + encodeURIComponent(n.mods || "")));
        });
      const c = $("cleanCacheBtn");
      (c &&
        (n.code === 0 && n.mods && (n.packs || []).length
          ? ((c.style.display = ""), (c.onclick = () => cleanGenerated(n.mods)))
          : (c.style.display = "none")),
        refreshNameFixes(),
        refreshPre());
    }));
}
function copyText(t, e) {
  const n = () => {
    try {
      const s = document.createElement("textarea");
      ((s.value = t),
        (s.style.position = "fixed"),
        (s.style.opacity = "0"),
        document.body.appendChild(s),
        s.select());
      const c = document.execCommand("copy");
      (document.body.removeChild(s), c && e && e());
    } catch {}
  };
  try {
    navigator.clipboard && navigator.clipboard.writeText
      ? navigator.clipboard.writeText(t).then(e, n)
      : n();
  } catch {
    n();
  }
}
async function openCheck() {
  (showPage("check"),
    ($("chkSub").textContent = "\u68C0\u67E5\u4E2D\u2026"),
    ($("chkList").innerHTML = ""),
    ($("chkSum").innerHTML = ""));
  const t = await api.get("/api/check"),
    e = t.items || [],
    n = e.filter((p) => p.level === "bad").length,
    s = e.filter((p) => p.level === "warn").length;
  $("chkSub").textContent =
    `\u5171 ${e.length} \u9879 \xB7 ${n ? n + " \u9879\u7F3A\u5931" : "\u65E0\u7F3A\u5931"}${s ? "\u3001" + s + " \u9879\u63D0\u793A" : ""}`;
  const c = e.find((p) => p.level === "bad"),
    o = e.find((p) => p.level === "warn"),
    l = c || o;
  (($("chkSum").innerHTML = l
    ? `<span class="dot"></span><span>${escapeHtml(l.name)}\uFF1A${escapeHtml(l.detail)}</span>`
    : '<span class="dot" style="background:#8fc9a9"></span><span>\u73AF\u5883\u6B63\u5E38\uFF0C\u53EF\u4EE5\u5F00\u59CB\u626B\u63CF\u4E86</span>'),
    ($("chkList").innerHTML = e
      .map((p) => {
        const h = p.level === "ok" ? "" : p.level,
          f = p.level === "ok" ? "\u2713" : p.level === "warn" ? "\xB7" : "!",
          u = p.name,
          m = p.detail,
          g =
            p.level === "ok"
              ? ""
              : p.level === "warn"
                ? "\u6CE8\u610F"
                : "\u7F3A\u5931",
          k = /Companion/.test(p.name)
            ? `<a class="btn small" style="margin-left:10px;text-decoration:none;" href="https://www.curseforge.com/sims4/mods/dynamic-cas-columns" target="_blank" title="maru \u7684\u539F\u4F5C\u9875\u9762\uFF08CurseForge\uFF09">${p.level === "ok" ? "\u539F\u4F5C\u9875" : "\u53BB\u4E0B\u8F7D"}</a>`
            : "";
        return `<div class="chk">
      <span class="st ${h}">${f}</span>
      <div class="info"><div class="ct">${escapeHtml(u)}</div>${m ? `<div class="cd">${escapeHtml(m)}</div>` : ""}</div>
      <span class="cv">${escapeHtml(g)}</span>${k}
    </div>`;
      })
      .join("")));
  const r = t.backup || { count: 0, size: 0, files: [] };
  const i = $("btnCopyCheck");
  i &&
    (i.onclick = () => {
      const p = e.map(
        (u) =>
          `${u.level === "ok" ? "\u2713" : u.level === "warn" ? "\xB7" : "!"} ${u.name}\uFF1A${u.detail || ""}`,
      );
      p.push(
        `${r.count > 6 ? "\xB7" : "\u2713"} \u5907\u4EFD\u76EE\u5F55\uFF1A${r.count} \u4EFD\u65E7\u5305`,
      );
      const h =
        `CAS \u79BB\u7EBF\u7B5B\u9009\u5DE5\u5177 \xB7 \u73AF\u5883\u81EA\u68C0
` +
        "=".repeat(40) +
        `
` +
        p.join(`
`);
      copyText(h, () => {
        ((i.textContent = "\u5DF2\u590D\u5236 \u2713"),
          setTimeout(() => {
            i.textContent = "\u590D\u5236\u68C0\u6D4B\u7ED3\u679C";
          }, 1600));
      });
    });
}
let bakCache = null;
function openClean(t) {
  ((bakCache = t), document.body.classList.add("modal-mode"));
  const e = (t.files || []).slice().sort((c, o) => o.time - c.time),
    n = 0;
  $("cleanSub").textContent =
    `\u5907\u4EFD\u91CC\u6709 ${e.length} \u4EFD\u65E7\u6587\u4EF6\uFF0C\u5360\u7528 ${(t.size / 1073741824).toFixed(1)} GB\u3002\u70B9\u300C\u6E05\u7406\u300D\u4F1A\u5168\u90E8\u5220\u6389\uFF0C\u5220\u4E86\u6CA1\u6CD5\u6062\u590D\u3002`;
  const s = e.length;
  (($("cleanFree").textContent = s
    ? `\u5C06\u5220\u9664 ${s} \u4EFD\uFF0C\u91CA\u653E ${(e.reduce((c, o) => c + o.size, 0) / 1073741824).toFixed(1)} GB`
    : "\u6CA1\u6709\u9700\u8981\u6E05\u7406\u7684"),
    ($("bakList").innerHTML =
      e
        .map(
          (c) => `<div class="brow gone">
      <span class="bn">${escapeHtml(c.name)}</span>
      <span class="bt">${(c.size / 1073741824).toFixed(2)} GB \xB7 \u5C06\u5220\u9664</span>
    </div>`,
        )
        .join("") ||
      '<div class="brow"><span class="bn">\u5907\u4EFD\u662F\u7A7A\u7684</span></div>'),
    ($("btnClean").textContent = "\u6E05\u7406"),
    ($("btnClean").disabled = !1));
}
async function openReport() {
  const t = $("reportBody");
  t && (t.textContent = "\u6B63\u5728\u8BFB\u53D6\u62A5\u544A\u2026");
  let e;
  try {
    e = await api.get("/api/report");
  } catch {
    e = { ok: !1, msg: "\u62A5\u544A\u8BFB\u53D6\u5931\u8D25" };
  }
  if (!e.ok) {
    t &&
      (t.textContent = e.msg || "\u6CA1\u6709\u53EF\u770B\u7684\u62A5\u544A");
    const n = $("reportMask");
    n && n.classList.add("show");
    return;
  }
  (t && (t.textContent = e.text),
    (state.reportPath = e.path || state.reportPath || ""));
  const n = $("reportMask");
  n && n.classList.add("show");
}
function closeReport() {
  const t = $("reportMask");
  t && t.classList.remove("show");
}
function setBuildBar(t) {
  const e = $("buildBar"),
    n = $("buildPct");
  !e ||
    !n ||
    (e.classList.remove("building", "done"),
    t === "active"
      ? (e.classList.add("building"),
        (e.style.width = "0%"),
        (n.textContent = "\u751F\u6210\u4E2D\u2026"))
      : t === "done"
        ? (e.classList.add("done"),
          (e.style.width = "100%"),
          (n.textContent = "100%"))
        : ((e.style.width = "0%"), (n.textContent = "0%")));
}
function setSteps(t) {
  const e = {
      start: ["active", "pending"],
      scanDone: ["done", "pending"],
      build: ["done", "active"],
      finish: ["done", "done"],
    },
    [, n] = e[t] || e.start;
  ((t === "scanDone" || t === "finish") &&
    ($("scanBar") && ($("scanBar").style.width = "100%"),
    $("scanPct") && ($("scanPct").textContent = "100%")),
    setBuildBar(n));
}
const ZOOM_KEY = "cas_zoom_v1";
function applyZoom(t) {
  ((t = Math.max(85, Math.min(125, Math.round(Number(t) || 100)))),
    document.documentElement.style.setProperty("--fs", String(t / 100)));
  const e = $("zoomRange"),
    n = $("zoomVal");
  (e && (e.value = t), n && (n.textContent = t + "%"));
  try {
    localStorage.setItem(ZOOM_KEY, String(t));
  } catch {}
}
function initZoom() {
  let t = 100;
  try {
    t = Number(localStorage.getItem(ZOOM_KEY)) || 100;
  } catch {}
  applyZoom(t);
  const e = $("zoomRange");
  e &&
    (e.addEventListener("input", () => applyZoom(e.value)),
    e.addEventListener("dblclick", () => applyZoom(100)));
}
const THEME_KEY = "cas_theme_v1",
  THEMES = ["pink", "blue", "purple", "white", "black"];
function applyTheme(t) {
  (THEMES.includes(t) || (t = "pink"),
    t === "pink"
      ? document.documentElement.removeAttribute("data-theme")
      : document.documentElement.setAttribute("data-theme", t));
  const e = $("themeDots");
  e &&
    e
      .querySelectorAll(".tdot")
      .forEach((n) => n.classList.toggle("on", n.dataset.th === t));
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {}
}
function initTheme() {
  let t = "pink";
  const e = new URLSearchParams(location.search).get("theme");
  if (e && THEMES.includes(e)) t = e;
  else
    try {
      t = localStorage.getItem(THEME_KEY) || "pink";
    } catch {}
  applyTheme(t);
  const n = $("themeDots");
  n &&
    n.querySelectorAll(".tdot").forEach((s) => {
      s.addEventListener("click", () => applyTheme(s.dataset.th));
    });
}
async function refreshGamePill() {
  const t = $("gamePill");
  if (!t) return;
  const e = $("gamePillText");
  let n = null;
  try {
    n = await api.get("/api/game");
  } catch {
    return;
  }
  if (!n || !n.ok) {
    ((t.className = "gamepill"),
      e && (e.textContent = "游戏状态未知"),
      (t.title = "读不到进程列表"));
    refreshRunButton();
    return;
  }
  state.gameRunning = !!n.running;
  if (n.running)
    ((t.className = "gamepill running"),
      e && (e.textContent = "游戏运行中"),
      (t.title = "检测到模拟人生 4 正在运行，生成会被拦下，请先关游戏"));
  else {
    ((t.className = "gamepill"), e && (e.textContent = "游戏未运行"));
    const s = (n.shells || []).length;
    t.title = s ? `可以生成（已忽略 ${s} 个残留空壳进程）` : "可以生成";
  }
  refreshRunButton();
}
async function refreshMaruStatus() {
  const summary = $("maruStatusSummary"),
    details = $("maruStatusDetails"),
    btn = $("btnMaruDetect");
  if (!summary || !details) return;
  summary.textContent = "正在检测前置版本…";
  details.textContent = "";
  try {
    const r = await api.get("/api/maru/status");
    const names = {
      SUPPORTED_V1: "已识别 · 版本一",
      SUPPORTED_V2: "已识别 · 版本二",
      UNKNOWN_VERSION: "未知版本",
      INVALID_PACKAGE: "Package 无效",
      MISSING_SCRIPT: "缺少 TS4Script",
      SCRIPT_MISMATCH: "TS4Script 不匹配",
      DUPLICATE_INSTALLATION: "重复安装",
      MIXED_VERSION: "混装不同版本",
    };
    summary.textContent =
      (names[r.status] || r.status || "检测失败") +
      " · " +
      (r.generationAllowed ? "允许生成" : "禁止生成");
    const lines = [];
    lines.push("Package：" + ((r.package && r.package.file) || "未识别"));
    lines.push(
      "TS4Script：" + (r.script ? (r.script.ok ? "正常" : "不匹配") : "未找到"),
    );
    lines.push(
      "核心面板资源：" +
        (r.corePanel && r.corePanel.ok ? "SHA-256 匹配" : "未匹配"),
    );
    lines.push(
      "数据资源：" + ((r.dataResource && r.dataResource.message) || "待检测"),
    );
    if (r.issues && r.issues.length)
      r.issues.forEach((x) =>
        lines.push(
          "⚠ " + (x.file ? x.file + "：" : "") + (x.message || x.code),
        ),
      );
    details.textContent = lines.join("\n");
  } catch (e) {
    summary.textContent = "检测失败";
    details.textContent = e.message || String(e);
  }
}
async function init() {
  (initZoom(),
    initTheme(),
    refreshGamePill(),
    setTimeout(refreshGamePill, 1500),
    setInterval(refreshGamePill, 8e3));
  const t = window.__CFG__ || (await api.get("/api/config"));
  try {
    const _c = await api.get("/api/config");
    ((t.rootModes = _c.rootModes || t.rootModes || {}),
      (t.filterEnabled = _c.filterEnabled === true),
      (t.s4s = _c.s4s || t.s4s),
      (t.mods = _c.mods || t.mods),
      (t.ccRoot = _c.ccRoot || t.ccRoot),
      (t.modsRedirect = !!_c.modsRedirect),
      (t.modsRedirectMsg = _c.modsRedirectMsg || ""),
      (t.modsOldPath = _c.modsOldPath || ""));
  } catch {}
  ((state.cfg = t),
    refreshMaruStatus(),
    $("btnMaruDetect") &&
      $("btnMaruDetect").addEventListener("click", refreshMaruStatus),
    (state.selected =
      (t.ccRoot || t.mods) && Array.isArray(t.selected)
        ? t.selected.slice()
        : []),
    renderPaths(),
    renderS4S(),
    syncFilter(),
    renderPill(),
    t.list && t.list.ok
      ? ((state.items = t.list.items || []), pruneSelection(), renderList())
      : t.ccRoot || t.mods
        ? await loadList(t.ccRoot || t.mods)
        : renderList(),
    renderPicked(),
    setTimeout(refreshPre, 1500));
  const e = () => {
    openPicker(state.cfg.mods || state.cfg.ccRoot || "", async (a) => {
      if (!a) return;
      const i = await api.post("/api/setmods", { path: a });
      if (!i.ok) {
        alert(i.msg || "\u8FD9\u4E2A\u8DEF\u5F84\u7528\u4E0D\u4E86");
        return;
      }
      const p = i.path || a;
      ((state.cfg.mods = p),
        (state.cfg.ccRoot = p),
        (state.cfg.modsAuto = !1),
        refreshMaruStatus(),
        (state.cfg.modsRedirect = !!i.redirected),
        (state.cfg.modsRedirectMsg = i.msg || ""),
        (state.cfg.modsOldPath = i.oldPath || a),
        (state.selected = []),
        api.post("/api/select", { selected: [] }),
        renderPaths(),
        renderPill(),
        await loadList(p),
        renderPicked(),
        refreshPre());
    });
  };
  if (
    ($("btnPickMods").addEventListener("click", e),
    $("btnPickS4S") &&
      $("btnPickS4S").addEventListener("click", async () => {
        const p =
            (state.cfg.s4s && (state.cfg.s4s.path || state.cfg.s4s.appPath)) ||
            "",
          i = p ? (/\.(dll|exe)$/i.test(p) ? parentOf(p) : p) : "";
        openPicker(
          i,
          async (a) => {
            if (!a) return;
            const r = await api.post("/api/set-s4s", { path: a });
            if (!r || !r.ok || (r.s4s && !r.s4s.available)) {
              alert(
                (r && r.msg) ||
                  "这个文件夹里没找到 S4Studio.dll，请选包含它的 Sims4Studio 文件夹",
              );
              return;
            }
            state.cfg.s4s = r.s4s;
            (renderS4S(), refreshPre());
          },
          "选择包含 <b>S4Studio.dll</b> 的 Sims4Studio 文件夹；选好后会自动定位。",
        );
      }),
    $("btnClearS4S") &&
      $("btnClearS4S").addEventListener("click", async () => {
        const r = await api.post("/api/clear-s4s", {});
        if (r.ok) {
          state.cfg.s4s = r.s4s;
          (renderS4S(), refreshPre());
        }
      }),
    $("pickClose").addEventListener("click", () => closePicker(null)),
    $("pickHere").addEventListener("click", () =>
      closePicker(pickSel || pickCur),
    ),
    $("pickSearch").addEventListener("input", applyPickFilter),
    $("pickUp").addEventListener("click", () => pickGo(parentOf(pickCur))),
    $("pickGo").addEventListener("click", () => pickGo($("pickInput").value)),
    $("pickInput").addEventListener("keydown", (a) => {
      a.key === "Enter" && pickGo($("pickInput").value);
    }),
    $("pickMask").addEventListener("click", (a) => {
      a.target === $("pickMask") && closePicker(null);
    }),
    $("btnRefreshCC").addEventListener("click", () =>
      loadList(state.cfg.mods || state.cfg.ccRoot),
    ),
    !state.cfg.mods && !state.cfg.ccRoot)
  ) {
    const a =
      "\u7B2C\u4E00\u6B21\u7528\uFF1A\u627E\u5230\u4F60\u7684 <b>The Sims 4\\Mods</b> \u6587\u4EF6\u5939\uFF0C\u70B9\u300C\u9009\u8FD9\u4E2A\u6587\u4EF6\u5939\u300D\u5C31\u597D \u2014\u2014 \u9009\u4E00\u6B21\u4F1A\u8BB0\u4F4F\uFF0C\u4E0B\u6B21\u6253\u5F00\u76F4\u63A5\u8FDB\u6765\uFF0C\u4E0D\u4F1A\u518D\u95EE\u3002";
    openPicker(
      "",
      async (i) => {
        if (!i) return;
        const p = await api.post("/api/setmods", { path: i });
        if (!p.ok) {
          alert(p.msg || "\u8FD9\u4E2A\u8DEF\u5F84\u7528\u4E0D\u4E86");
          return;
        }
        const pp = p.path || i;
        ((state.cfg.mods = pp),
          (state.cfg.ccRoot = pp),
          (state.cfg.modsAuto = !1),
          (state.cfg.modsRedirect = !!p.redirected),
          (state.cfg.modsRedirectMsg = p.msg || ""),
          (state.cfg.modsOldPath = p.oldPath || i),
          (state.selected = []),
          api.post("/api/select", { selected: [] }),
          renderPaths(),
          renderPill(),
          await loadList(pp),
          renderPicked(),
          refreshPre());
      },
      a,
    ).then(() => {
      const i = $("pickIntro");
      i && ((i.innerHTML = a), (i.style.display = "block"));
    });
  }
  ($("runBtn").addEventListener("click", () => {
    if (state.scanning) {
      showPage("scan");
      return;
    }
    startScan();
  }),
    $("btnBack").addEventListener("click", () => {
      (state.scanning &&
        showToast(
          "warn",
          "扫描仍在后台进行",
          "回到选择页不影响它；点左下角「返回扫描目录」可回来看结果",
        ),
        showPage("setup"));
    }),
    $("btnCheck").addEventListener("click", openCheck));
  $("btnGuide").addEventListener("click", () => {
    const w = window;
    if (w.chrome && w.chrome.webview && w.chrome.webview.postMessage) {
      w.chrome.webview.postMessage("open-guide");
    } else {
      window.open("guide.html", "_blank");
    }
  });
  $("btnBakClean").addEventListener("click", async () => {
    let t = { count: 0, size: 0, files: [] };
    try {
      const c = await api.get("/api/backup");
      if (c && c.backup) {
        t = c.backup;
      } else {
        const d = await api.get("/api/check");
        t = d && d.backup ? d.backup : t;
      }
    } catch {
      try {
        const c = await api.get("/api/check");
        t = c && c.backup ? c.backup : t;
      } catch {}
    }
    openClean(t);
  });
  const n = document.querySelector("#page-check .back");
  (n && n.addEventListener("click", () => showPage("setup")),
    $("btnRecheck").addEventListener("click", openCheck),
    $("btnCancelClean").addEventListener("click", () =>
      document.body.classList.remove("modal-mode"),
    ));
  const s = $("reportClose");
  s && s.addEventListener("click", closeReport);
  const c = $("reportMask");
  c &&
    c.addEventListener("click", (a) => {
      a.target === c && closeReport();
    });
  const o = $("reportOpenFile");
  (o &&
    o.addEventListener("click", () => {
      const a = state.reportPath || "";
      a && api.get("/api/open?path=" + encodeURIComponent(a));
    }),
    $("btnClean").addEventListener("click", async () => {
      const a = await api.post("/api/clean", { keep: 0 });
      (document.body.classList.remove("modal-mode"),
        a.ok
          ? (alert(
              `\u5DF2\u5220\u9664 ${a.deleted} \u4EFD\uFF0C\u91CA\u653E ${(a.freed / 1073741824).toFixed(1)} GB`,
            ),
            openCheck())
          : alert(a.msg || "\u6E05\u7406\u5931\u8D25"));
    }));
  const l = document.querySelector(".search input");
  (l && ((l.id = "searchInput"), l.addEventListener("input", renderList)),
    $("list").addEventListener("click", (a) => {
      const _rm = a.target.closest("[data-rmode]");
      if (_rm) {
        a.stopPropagation();
        a.preventDefault();
        toggleRootMode(decodeURIComponent(_rm.dataset.rmode));
        return;
      }
      const i = a.target.closest("[data-toggle]");
      if (i) {
        (a.stopPropagation(), toggleOpen(decodeURIComponent(i.dataset.toggle)));
        return;
      }
      const p = a.target.closest(".item, .sub");
      p &&
        !p.classList.contains("loose") &&
        toggle(decodeURIComponent(p.dataset.path));
    }),
    $("btnExpandAll") &&
      $("btnExpandAll").addEventListener("click", () => {
        (state.items.forEach((a) => {
          (a.subs || 0) > 0 &&
            a.kind !== "skip" &&
            (state.open.add(a.path), ensureKids(a.path));
        }),
          renderList());
      }),
    $("btnCollapseAll") &&
      $("btnCollapseAll").addEventListener("click", () => {
        (state.open.clear(), renderList());
      }),
    $("btnClearAll") &&
      $("btnClearAll").addEventListener("click", () => {
        ((state.selected = []),
          renderList(),
          renderPicked(),
          renderPill(),
          api.post("/api/select", { selected: [] }));
      }),
    $("btnOrdUp") && $("btnOrdUp").addEventListener("click", () => moveCur(-1)),
    $("btnOrdDown") &&
      $("btnOrdDown").addEventListener("click", () => moveCur(1)),
    $("btnOrdDel") && $("btnOrdDel").addEventListener("click", cancelCur),
    $("btnOrdFold") &&
      $("btnOrdFold").addEventListener("click", foldFirstLevel));
  const r = $("techHd");
  (r &&
    r.addEventListener("click", () => $("techWrap").classList.toggle("open")),
    $("btnReport") && $("btnReport").addEventListener("click", openReport),
    $("bnReport") && $("bnReport").addEventListener("click", openReport),
    $("bnFix") && $("bnFix").addEventListener("click", fixNameIssues),
    $("stopBtn").addEventListener("click", async () => {
      if (
        !confirm(
          "\u505C\u6B62\u5F53\u524D\u626B\u63CF\uFF1F\u5DF2\u626B\u7684\u90E8\u5206\u4F1A\u4E22\uFF0C\u4E0D\u4F1A\u5199\u5165 Mods\u3002",
        )
      )
        return;
      const a = $("stopBtn");
      a.textContent = "\u6B63\u5728\u505C\u6B62\u2026";
      try {
        const i = await api.post("/api/scan/stop", {});
        i.ok
          ? ((a.textContent = "\u5DF2\u505C\u6B62"),
            (a.style.pointerEvents = "none"),
            (a.style.color = "#c9b2bc"),
            ($("scanTitle").textContent = "\u5DF2\u505C\u6B62\u626B\u63CF"),
            ($("scanSub").textContent =
              "\u626B\u63CF\u8FDB\u7A0B\u5DF2\u7ED3\u675F\uFF0C\u672C\u6B21\u6CA1\u6709\u5199\u5165 Mods"),
            setDocTitle(`\u26A0 \u5DF2\u505C\u6B62 \xB7 ${BASE_TITLE}`))
          : (alert(i.msg || "\u505C\u6B62\u5931\u8D25"),
            (a.textContent = "\u505C\u6B62\u626B\u63CF"));
      } catch (i) {
        (alert("\u505C\u6B62\u5931\u8D25\uFF1A" + (i.message || i)),
          (a.textContent = "\u505C\u6B62\u626B\u63CF"));
      }
    }),
    await restoreScanState(),
    bindEvents());
}
(init(),
  bindFilter(),
  (function () {
    const e = document.getElementById("splitter");
    if (!e) return;
    const n = document.documentElement,
      s = "cas_rw",
      c = "cas_rh",
      o = () => window.matchMedia("(max-width:1240px)").matches,
      l = (u) => {
        const m = Math.max(
          260,
          Math.min(620, Math.round(window.innerWidth * 0.58)),
        );
        return Math.max(240, Math.min(m, u));
      },
      r = (u) => {
        const m = Math.max(200, Math.round(window.innerHeight * 0.62));
        return Math.max(170, Math.min(m, u));
      },
      d = (u) => {
        const m = l(u);
        return (n.style.setProperty("--rw", m + "px"), m);
      },
      a = (u) => {
        const m = r(u);
        return (n.style.setProperty("--rhn", m + "px"), m);
      },
      i = parseInt(localStorage.getItem(s) || "", 10),
      p = parseInt(localStorage.getItem(c) || "", 10);
    (d(isNaN(i) ? 340 : i), a(isNaN(p) ? 380 : p));
    let h = !1;
    (e.addEventListener("pointerdown", (u) => {
      ((h = !0), e.classList.add("dragging"));
      try {
        e.setPointerCapture(u.pointerId);
      } catch {}
      ((document.body.style.cursor = o() ? "row-resize" : "col-resize"),
        (document.body.style.userSelect = "none"),
        u.preventDefault());
    }),
      e.addEventListener("pointermove", (u) => {
        if (!h) return;
        const m = e.parentElement.getBoundingClientRect();
        o()
          ? a(Math.round(u.clientY - m.top - 11))
          : d(Math.round(m.right - u.clientX - 11));
      }));
    const f = () => {
      if (!h) return;
      ((h = !1),
        e.classList.remove("dragging"),
        (document.body.style.cursor = ""),
        (document.body.style.userSelect = ""));
      const u = parseInt(getComputedStyle(n).getPropertyValue("--rw"), 10),
        m = parseInt(getComputedStyle(n).getPropertyValue("--rhn"), 10);
      (isNaN(u) || localStorage.setItem(s, u),
        isNaN(m) || localStorage.setItem(c, m));
    };
    (e.addEventListener("pointerup", f),
      e.addEventListener("pointercancel", f),
      e.addEventListener("dblclick", () => {
        (localStorage.removeItem(s),
          localStorage.removeItem(c),
          d(340),
          a(380));
      }),
      window.addEventListener("resize", () => {
        const u = parseInt(localStorage.getItem(s) || "", 10),
          m = parseInt(localStorage.getItem(c) || "", 10);
        (d(isNaN(u) ? 340 : u), a(isNaN(m) ? 380 : m));
      }));
  })(),
  (function () {
    let e = 0;
    const n = () => {
      const s = Math.round(window.outerWidth || window.innerWidth),
        c = Math.round(window.outerHeight || window.innerHeight);
      s < 800 ||
        c < 500 ||
        fetch("/api/win", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ w: s, h: c }),
        }).catch(() => {});
    };
    (window.addEventListener("resize", () => {
      (clearTimeout(e), (e = setTimeout(n, 700)));
    }),
      window.addEventListener("beforeunload", n));
  })());
