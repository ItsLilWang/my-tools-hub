// ===== GitHub Watch — popup =====
import {
  ACTIVE, getSettings, saveSettings, fetchRuns, fetchPRs, fetchBilling, badgeFor, setBadge,
  fetchMergeMethods, mergePR,
} from "./api.js";

const $ = (id) => document.getElementById(id);
const BILLING_TTL = 15 * 60 * 1000; // billing 15 phút mới gọi lại 1 lần

let S = null;                        // settings
let tab = "prs";
let showSettings = false;
let loading = false;
let data = { prs: [], runs: [], at: 0, error: null };
let bills = {};                      // "2026-12" -> { at, data, error }
const now = new Date();
let bm = { y: now.getFullYear(), m: now.getMonth() + 1 }; // tháng đang xem ở tab Billing
let methods = null;                  // kiểu merge repo cho phép
let mergeOpen = null;                // số PR đang mở khung xác nhận merge
let merging = false;
let mergeErr = "";
let flash = null;                    // thông báo merge xong {ok, text}

// ---------- Helper nhỏ ----------
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => "$" + (Math.round(n * 100) / 100).toFixed(2);
const num = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 1 });
const keyOf = (b) => `${b.y}-${String(b.m).padStart(2, "0")}`;

function ago(iso) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return Math.round(s / 60) + "m ago";
  if (s < 86400) return Math.round(s / 3600) + "h ago";
  return Math.round(s / 86400) + "d ago";
}

function dur(from, to) {
  if (!from) return "";
  const s = Math.max(0, Math.round(((to ? new Date(to) : Date.now()) - new Date(from)) / 1000));
  if (s < 60) return s + "s";
  if (s < 3600) return Math.floor(s / 60) + "m " + (s % 60) + "s";
  return Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m";
}

// Icon trạng thái
const ICON = {
  pass: '<i class="fa-solid fa-circle-check c-green"></i>',
  fail: '<i class="fa-solid fa-circle-xmark c-red"></i>',
  running: '<i class="fa-solid fa-circle-notch fa-spin c-yellow"></i>',
  queued: '<i class="fa-regular fa-clock c-yellow"></i>',
  cancelled: '<i class="fa-solid fa-ban c-dim"></i>',
  skipped: '<i class="fa-solid fa-forward c-dim"></i>',
  action: '<i class="fa-solid fa-hand c-yellow"></i>',
  none: '<i class="fa-solid fa-circle-minus c-dim"></i>',
};

function runState(r) {
  if (r.status === "queued" || r.status === "waiting" || r.status === "pending" || r.status === "requested") return "queued";
  if (r.status === "in_progress") return "running";
  if (r.conclusion === "success") return "pass"; // chỉ success mới xanh
  if (["failure", "timed_out", "startup_failure"].includes(r.conclusion)) return "fail";
  if (r.conclusion === "skipped" || r.conclusion === "neutral") return "skipped";
  if (r.conclusion === "action_required") return "action";
  return "cancelled";
}

function errBox(e, hintExtra = "") {
  const map = {
    401: "Token sai hoặc đã hết hạn — vào Settings dán token mới.",
    403: "Token thiếu quyền (hoặc org chưa duyệt token này).",
    404: "Không thấy repo/org — check lại tên hoặc quyền của token.",
  };
  const hint = map[e.status] || "Lỗi mạng hoặc GitHub đang trục trặc, bấm refresh thử lại.";
  return `<div class="err"><b><i class="fa-solid fa-triangle-exclamation"></i> ${esc(e.status || "")} ${esc(e.message)}</b>${hint}${hintExtra ? `<div class="hint">${hintExtra}</div>` : ""}</div>`;
}

// ---------- Tải dữ liệu ----------
async function refresh(force = false) {
  if (!S.token || loading) return;
  loading = true;
  renderHeader();
  const jobs = [loadMain()];
  if (force || tab === "billing" || !bills[keyOf(bm)]) jobs.push(loadBilling(force));
  await Promise.all(jobs);
  loading = false;
  render();
}

async function loadMain() {
  try {
    const runs = await fetchRuns(S);
    const prs = await fetchPRs(S, runs);
    if (!methods) methods = await fetchMergeMethods(S).catch(() => ["squash", "merge"]);
    data = { prs, runs, at: Date.now(), error: null };
    await chrome.storage.local.set({ cache: data });
    await setBadge(badgeFor(runs));
  } catch (e) {
    data.error = { status: e.status, message: e.message };
  }
}

async function loadBilling(force) {
  const k = keyOf(bm);
  const cur = bills[k];
  if (!force && cur?.data && Date.now() - cur.at < BILLING_TTL) return;
  try {
    const d = await fetchBilling(S, bm.y, bm.m);
    bills[k] = { at: Date.now(), data: d, error: null };
    await chrome.storage.local.set({ bills });
  } catch (e) {
    bills[k] = { ...(cur || {}), at: Date.now(), error: { status: e.status, message: e.message } };
  }
}

// ---------- Render ----------
function renderHeader() {
  $("repoName").innerHTML = `<small>${esc(S.owner)}/</small>${esc(S.repo)}`;
  $("updated").textContent = loading ? "Updating…" : data.at ? "Updated " + ago(new Date(data.at).toISOString()) : "Not loaded yet";
  $("btnRefresh").querySelector("i").classList.toggle("spin", loading);
  $("btnSettings").classList.toggle("on", showSettings);
}

function renderCounts() {
  $("cPrs").textContent = data.at ? data.prs.length : "";
  const active = data.runs.filter((r) => ACTIVE.includes(r.status)).length;
  $("cActions").innerHTML = active ? `<span class="dot"></span>${active}` : "";
  const b = bills[keyOf({ y: now.getFullYear(), m: now.getMonth() + 1 })]?.data;
  $("cBilling").textContent = b ? money(b.net) : "";
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", !showSettings && t.dataset.tab === tab));
}

function checksLabel(c) {
  if (c.state === "none") return "no checks";
  const sk = c.skipped ? ` · ${c.skipped} skipped` : "";
  if (c.state === "running") return `running · ${c.passed}/${c.total} passed`;
  if (c.state === "pass") return `${c.total}/${c.total} passed`;
  const failed = c.runs.filter((r) => runState(r) === "fail").length;
  if (c.state === "fail") return `${failed} failed · ${c.passed}/${c.total} passed`;
  return `${c.passed}/${c.total} passed${sk}`;
}

// ---------- Khu vực nút Merge ----------
const MERGE = {
  clean: { ok: true, cls: "ok" },
  has_hooks: { ok: true, cls: "ok" },
  unstable: { ok: true, cls: "warn", hint: "Có check fail (không bắt buộc)" },
  blocked: { icon: "fa-lock", label: "Blocked", hint: "Cần review hoặc required check chưa pass" },
  behind: { icon: "fa-arrow-down", label: "Behind", hint: "Branch cũ hơn base, cần update trước" },
  dirty: { icon: "fa-code-merge", label: "Conflict", hint: "Có conflict, phải resolve trên GitHub", cls: "bad" },
  draft: { icon: "fa-pen", label: "Draft", hint: "PR còn là draft" },
  unknown: { icon: "fa-circle-notch fa-spin", label: "Checking", hint: "GitHub đang tính, refresh lại sau" },
};

function mergeZone(p) {
  const m = MERGE[p.mergeState] || MERGE.unknown;
  if (mergeOpen === p.number) {
    const list = methods || ["squash", "merge"];
    const pick = list.includes(S.mergeMethod) ? S.mergeMethod : list[0];
    const warn = p.checks.state !== "pass" && p.checks.state !== "none"
      ? `<div class="mz-warn"><i class="fa-solid fa-triangle-exclamation"></i> Test chưa pass hết (${checksLabel(p.checks)})</div>` : "";
    return `<div class="merge-zone open">
      ${warn}
      <div class="mz-q">Merge <b>#${p.number}</b> vào <b>${esc(p.base)}</b>?</div>
      <div class="mz-row">
        <select class="mz-sel" id="mMethod">${list.map((x) => `<option value="${x}" ${x === pick ? "selected" : ""}>${x}</option>`).join("")}</select>
        <button class="mz-btn ghost" data-act="cancel">Huỷ</button>
        <button class="mz-btn ok" data-act="confirm" data-num="${p.number}" ${merging ? "disabled" : ""}>
          ${merging ? '<i class="fa-solid fa-circle-notch fa-spin"></i> Đang merge' : '<i class="fa-solid fa-code-merge"></i> Xác nhận'}</button>
      </div>
      ${mergeErr ? `<div class="mz-err">${mergeErr}</div>` : ""}
    </div>`;
  }
  return `<div class="merge-zone">
    <span class="mz-hint">${m.hint ? esc(m.hint) : ""}</span>
    ${m.ok
      ? `<button class="mz-btn ${m.cls}" data-act="open" data-num="${p.number}"><i class="fa-solid fa-code-merge"></i> Merge</button>`
      : `<span class="mz-state ${m.cls || ""}"><i class="fa-solid ${m.icon}"></i> ${m.label}</span>`}
  </div>`;
}

function viewPRs() {
  let h = data.error ? errBox(data.error) : "";
  if (flash) h += `<div class="flash ${flash.ok ? "ok" : ""}">${flash.text}</div>`;
  if (!data.prs.length) {
    h += data.at ? `<div class="empty"><i class="fa-solid fa-mug-hot"></i>Không có PR nào đang mở</div>` : "";
  }
  for (const p of data.prs) {
    const c = p.checks;
    h += `<div class="card ${c.state}" data-url="${esc(p.url)}">
      <div class="row1"><span class="st">${ICON[c.state]}</span>
        <div class="title"><span class="num">#${p.number}</span> ${esc(p.title)}</div>
        ${p.draft ? '<span class="tag">DRAFT</span>' : ""}
      </div>
      <div class="meta">
        <span class="branch"><i class="fa-solid fa-code-branch"></i>${esc(p.branch)} → ${esc(p.base)}</span>
        <span><i class="fa-solid fa-user"></i>${esc(p.author)}</span>
        <span><i class="fa-regular fa-clock"></i>${ago(p.updated)}</span>
        <span><i class="fa-solid fa-vial"></i>${checksLabel(c)}</span>
      </div>
      ${c.runs.length ? `<div class="checks">${c.runs.map((r) => `<span class="chk" data-url="${esc(r.url)}">${ICON[runState(r)]}${esc(r.name)}</span>`).join("")}</div>` : ""}
      ${mergeZone(p)}
    </div>`;
  }
  h += `<a class="foot-link" data-url="https://github.com/${esc(S.owner)}/${esc(S.repo)}/pulls">Mở tất cả PR trên GitHub <i class="fa-solid fa-arrow-up-right-from-square"></i></a>`;
  return h;
}

function viewActions() {
  let h = data.error ? errBox(data.error) : "";
  const active = data.runs.filter((r) => ACTIVE.includes(r.status));
  const recent = data.runs.filter((r) => r.status === "completed").slice(0, 6);

  h += `<div class="section-title">Đang chạy (${active.length})</div>`;
  if (!active.length) h += `<div class="empty" style="padding:14px 10px 18px"><i class="fa-solid fa-circle-check c-green"></i>Không có workflow nào đang chạy</div>`;
  for (const r of active) {
    const st = runState(r);
    const j = r.jobs;
    let label, pct;
    if (st === "queued") { label = "Đang chờ runner…"; pct = 3; }
    else if (j && j.total) {
      label = `Job ${Math.min(j.done + 1, j.total)}/${j.total} · ${esc(j.step || j.current)}`;
      pct = Math.max(6, Math.round((j.done / j.total) * 100));
    } else { label = "Đang chạy…"; pct = 10; }
    h += `<div class="card running" data-url="${esc(r.url)}">
      <div class="row1"><span class="st">${ICON[st]}</span>
        <div class="title">${esc(r.name)} <span class="num">#${r.number}</span></div></div>
      <div class="meta">
        <span class="branch"><i class="fa-solid fa-code-branch"></i>${esc(r.branch)}</span>
        <span><i class="fa-solid fa-bolt"></i>${esc(r.event)}</span>
        <span><i class="fa-solid fa-user"></i>${esc(r.actor)}</span>
      </div>
      <div class="meta" style="margin-top:3px"><span class="branch" style="max-width:320px">${esc(r.title)}</span></div>
      <div class="progress">
        <div class="label"><span>${label}</span><span><i class="fa-solid fa-stopwatch"></i> ${dur(r.started)}</span></div>
        <div class="bar"><div style="width:${pct}%"></div></div>
      </div>
    </div>`;
  }

  h += `<div class="section-title">Gần đây</div>`;
  if (recent.length) {
    h += `<div class="list-wrap">${recent.map((r) => `
      <div class="mini" data-url="${esc(r.url)}">
        <span class="st">${ICON[runState(r)]}</span>
        <div class="name"><b>${esc(r.name)} <span class="num" style="display:inline">#${r.number}</span></b><span>${esc(r.branch)} · ${esc(r.title)}</span></div>
        <div class="right">${dur(r.started, r.updated)}<br>${ago(r.updated)}</div>
      </div>`).join("")}</div>`;
  } else if (data.at) h += `<div class="empty">Chưa có run nào</div>`;

  h += `<a class="foot-link" data-url="https://github.com/${esc(S.owner)}/${esc(S.repo)}/actions">Mở Actions trên GitHub <i class="fa-solid fa-arrow-up-right-from-square"></i></a>`;
  return h;
}

const PRODUCT = { actions: "Actions", copilot: "Copilot", packages: "Packages", git_lfs: "Git LFS", codespaces: "Codespaces", shared_storage: "Storage" };
const UNIT = { "gigabyte-hours": "GB-hr", minutes: "min", Minutes: "min", GigabyteHours: "GB-hr", gigabytehours: "GB-hr", UserMonths: "user-mo", Requests: "req" };
const pretty = (t) => String(t || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function viewBilling() {
  const label = new Date(bm.y, bm.m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
  const isNow = bm.y === now.getFullYear() && bm.m === now.getMonth() + 1;
  let h = `<div class="month-nav">
    <button class="icon-btn" id="mPrev"><i class="fa-solid fa-chevron-left"></i></button>
    <b>${label}</b>
    <button class="icon-btn" id="mNext" ${isNow ? "disabled" : ""}><i class="fa-solid fa-chevron-right"></i></button>
  </div>`;
  const b = bills[keyOf(bm)];
  if (b?.error) h += errBox(b.error, "Billing cần token có quyền org <b>Administration (read)</b> và m phải là owner.");
  if (!b?.data) {
    h += b?.error ? "" : `<div class="empty"><i class="fa-solid fa-circle-notch fa-spin"></i>Đang tải billing…</div>`;
  } else {
    const d = b.data;
    h += `<div class="total">
      <div class="lbl">Phải trả${isNow ? " (tới hôm nay)" : ""}</div>
      <div class="big ${d.net < 0.005 ? "zero" : ""}">${money(d.net)}</div>
      <div class="sub">Gốc <b>${money(d.gross)}</b> · Được giảm/free <b>−${money(d.discount)}</b></div>
    </div>`;
    if (!d.products.length) h += `<div class="empty"><i class="fa-solid fa-leaf"></i>Tháng này chưa dùng gì tính tiền</div>`;
    for (const p of d.products) {
      h += `<div class="card prod">
        <div class="prod-head"><span>${esc(PRODUCT[p.product] || pretty(p.product))}</span>
          <span class="amt">${p.discount > 0.005 ? `<s>${money(p.gross)}</s>` : ""}${money(p.net)}</span></div>
        ${p.skus.map((k) => `<div class="sku"><span>${esc(pretty(k.sku))} · ${num(k.qty)} ${esc(UNIT[k.unitType] || k.unitType || "")}</span>
          <span>${k.net < 0.005 && k.gross > 0 ? '<span class="free">free</span>' : money(k.net)}</span></div>`).join("")}
      </div>`;
    }
  }
  h += `<a class="foot-link" data-url="https://github.com/organizations/${esc(S.org)}/settings/billing">Mở trang Billing <i class="fa-solid fa-arrow-up-right-from-square"></i></a>`;
  return h;
}

function viewSettings() {
  return `
    <div class="field-label">GitHub token</div>
    <input class="field" id="fToken" type="password" placeholder="github_pat_..." value="${esc(S.token)}" />
    <div class="grid3">
      <div><div class="field-label">Owner</div><input class="field" id="fOwner" value="${esc(S.owner)}" /></div>
      <div><div class="field-label">Repo</div><input class="field" id="fRepo" value="${esc(S.repo)}" /></div>
      <div><div class="field-label">Org (billing)</div><input class="field" id="fOrg" value="${esc(S.org)}" /></div>
    </div>
    <button class="btn-main" id="btnSave"><i class="fa-solid fa-floppy-disk"></i> Lưu & kiểm tra</button>
    <div class="msg" id="msg"></div>
    <div class="help">
      <b>Tạo token:</b> <a data-url="https://github.com/settings/personal-access-tokens/new">Fine-grained token</a>
      → Resource owner: <b>${esc(S.org)}</b> → chọn repo <b>${esc(S.repo)}</b>
      <ul>
        <li>Repository: <b>Actions</b>, <b>Pull requests</b> → Read-only</li>
        <li>Repository: <b>Contents</b> → Read and write (cho nút Merge)</li>
        <li>Organization: <b>Administration</b> → Read-only (cho Billing)</li>
      </ul>
      <div style="margin-top:6px">Token chỉ lưu trong Chrome máy này, không gửi đi đâu ngoài api.github.com.</div>
    </div>`;
}

function render() {
  renderHeader();
  renderCounts();
  const v = $("view");
  if (showSettings) v.innerHTML = viewSettings();
  else if (tab === "prs") v.innerHTML = viewPRs();
  else if (tab === "actions") v.innerHTML = viewActions();
  else v.innerHTML = viewBilling();
}

// ---------- Sự kiện ----------
document.addEventListener("click", async (e) => {
  // Bấm trong khu Merge thì không mở link PR
  const zone = e.target.closest(".merge-zone");
  if (zone) {
    const act = e.target.closest("[data-act]");
    if (act) await onMergeAction(act.dataset.act, Number(act.dataset.num));
    return;
  }
  const link = e.target.closest("[data-url]");
  if (link) {
    e.stopPropagation();
    chrome.tabs.create({ url: link.dataset.url });
    return;
  }
  const t = e.target.closest(".tab");
  if (t) {
    tab = t.dataset.tab;
    showSettings = false;
    render();
    if (tab === "billing") { await loadBilling(false); render(); }
    return;
  }
  const id = e.target.closest("button")?.id;
  if (id === "btnRefresh") refresh(true);
  if (id === "btnSettings") { showSettings = !showSettings; render(); }
  if (id === "mPrev" || id === "mNext") {
    const d = new Date(bm.y, bm.m - 1 + (id === "mPrev" ? -1 : 1), 1);
    bm = { y: d.getFullYear(), m: d.getMonth() + 1 };
    render();
    await loadBilling(false);
    render();
  }
  if (id === "btnSave") {
    S = {
      ...S,
      token: $("fToken").value.trim(),
      owner: $("fOwner").value.trim() || "TT-Imex",
      repo: $("fRepo").value.trim() || "oneflow",
      org: $("fOrg").value.trim() || "TT-Imex",
    };
    await saveSettings(S);
    const msg = $("msg");
    msg.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Đang kiểm tra…';
    try {
      await fetchRuns(S, { withJobs: false });
      msg.innerHTML = '<span class="c-green"><i class="fa-solid fa-circle-check"></i> OK! Token dùng được.</span>';
      bills = {};
      setTimeout(() => { showSettings = false; refresh(true); }, 700);
    } catch (err) {
      msg.innerHTML = `<span class="c-red"><i class="fa-solid fa-circle-xmark"></i> ${esc(err.status || "")} ${esc(err.message)}</span>`;
    }
  }
});

async function onMergeAction(act, num) {
  if (act === "open") { mergeOpen = num; mergeErr = ""; return render(); }
  if (act === "cancel") { mergeOpen = null; mergeErr = ""; return render(); }
  if (act !== "confirm" || merging) return;
  const p = data.prs.find((x) => x.number === num);
  if (!p) return;
  const method = $("mMethod").value;
  merging = true; mergeErr = ""; render();
  try {
    await mergePR(S, p.number, p.sha, method);
    S.mergeMethod = method;               // nhớ kiểu merge cho lần sau
    await saveSettings(S);
    flash = { ok: true, text: `<i class="fa-solid fa-circle-check"></i> Đã merge #${p.number} vào ${esc(p.base)} (${method})` };
    mergeOpen = null;
    setTimeout(() => { flash = null; render(); }, 6000);
    merging = false;
    render();
    setTimeout(() => refresh(true), 1200);
  } catch (err) {
    const why = {
      403: "Token thiếu quyền <b>Contents: Read and write</b> — vào Settings xem hướng dẫn.",
      405: "GitHub không cho merge: " + esc(err.message),
      409: "PR vừa có commit mới — bấm refresh rồi thử lại.",
      422: "GitHub từ chối: " + esc(err.message),
    };
    mergeErr = `<i class="fa-solid fa-circle-xmark"></i> ${why[err.status] || esc(err.status + " " + err.message)}`;
    merging = false;
    render();
  }
}

// ---------- Khởi động ----------
(async function init() {
  S = await getSettings();
  const c = await chrome.storage.local.get(["cache", "bills"]);
  if (c.cache) data = { ...c.cache, error: null };
  if (c.bills) bills = c.bills;
  if (!S.token) showSettings = true;
  render();
  refresh();
  setInterval(renderHeader, 15000);
})();
