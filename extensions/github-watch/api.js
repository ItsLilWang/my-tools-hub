// ===== GitHub Watch — gọi GitHub API (dùng chung cho popup + background) =====

export const DEFAULTS = { owner: "TT-Imex", repo: "oneflow", org: "TT-Imex", token: "" };
export const ACTIVE = ["in_progress", "queued", "waiting", "pending", "requested"];
const BAD = ["failure", "timed_out", "startup_failure"];

export async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return { ...DEFAULTS, ...(settings || {}) };
}

export async function saveSettings(s) {
  await chrome.storage.local.set({ settings: s });
}

// Gọi 1 endpoint GitHub, lỗi thì ném Error có kèm status
async function gh(path, token) {
  const res = await fetch("https://api.github.com" + path, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).message || msg; } catch {}
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ---------- Actions ----------
function slimRun(r) {
  return {
    id: r.id,
    name: r.name,
    title: r.display_title,
    branch: r.head_branch,
    event: r.event,
    status: r.status,
    conclusion: r.conclusion,
    number: r.run_number,
    actor: r.actor?.login || "",
    url: r.html_url,
    sha: r.head_sha,
    started: r.run_started_at || r.created_at,
    updated: r.updated_at,
  };
}

// Run đang chạy: lấy thêm job hiện tại + step hiện tại để biết chạy tới đâu
async function attachJobs(s, run) {
  try {
    const data = await gh(`/repos/${s.owner}/${s.repo}/actions/runs/${run.id}/jobs?per_page=50`, s.token);
    const jobs = data.jobs || [];
    const done = jobs.filter((j) => j.status === "completed").length;
    const current = jobs.find((j) => j.status === "in_progress") || jobs.find((j) => j.status !== "completed");
    const step = current?.steps?.find((st) => st.status === "in_progress");
    run.jobs = { done, total: jobs.length, current: current?.name || "", step: step?.name || "" };
  } catch {
    run.jobs = null;
  }
  return run;
}

export async function fetchRuns(s, { withJobs = true } = {}) {
  const data = await gh(`/repos/${s.owner}/${s.repo}/actions/runs?per_page=50`, s.token);
  const runs = (data.workflow_runs || []).map(slimRun);
  if (withJobs) {
    await Promise.all(runs.filter((r) => ACTIVE.includes(r.status)).map((r) => attachJobs(s, r)));
  }
  return runs;
}

// ---------- PRs + trạng thái test ----------
// Gom các workflow run của ĐÚNG commit head của PR thành 1 trạng thái.
// Bẫy CI 14/12: lúc PR còn draft, workflow chạy ra "skipped" mang trùng tên check
// → skipped KHÔNG được tính là xanh, chỉ conclusion === "success" mới tính là pass.
export function summarize(runs, sha) {
  const mine = runs.filter((r) => r.sha === sha); // chặn chắc theo head_sha
  // Mỗi workflow: ưu tiên run mới nhất KHÔNG skipped; chỉ toàn skipped thì mới lấy skipped
  const pick = new Map();
  for (const r of mine) { // runs đã xếp mới → cũ
    const cur = pick.get(r.name);
    if (!cur) pick.set(r.name, r);
    else if (cur.conclusion === "skipped" && r.conclusion !== "skipped") pick.set(r.name, r);
  }
  const list = [...pick.values()];
  const passed = list.filter((r) => r.conclusion === "success").length;
  const skipped = list.filter((r) => r.status === "completed" && r.conclusion === "skipped").length;
  let state = "none";
  if (list.length) {
    if (list.some((r) => ACTIVE.includes(r.status))) state = "running";
    else if (list.some((r) => BAD.includes(r.conclusion))) state = "fail";
    else if (list.some((r) => r.conclusion === "cancelled")) state = "cancelled";
    else if (list.some((r) => r.conclusion === "action_required")) state = "action";
    else if (passed === list.length) state = "pass";   // xanh chỉ khi TẤT CẢ đều success
    else state = "skipped";                             // còn skipped/neutral → xám, không xanh
  }
  return {
    state,
    passed,
    skipped,
    total: list.length,
    runs: list.map((r) => ({ name: r.name, status: r.status, conclusion: r.conclusion, url: r.url })),
  };
}

// Hỏi GitHub PR này merge được không (mergeable_state: clean / unstable / blocked / behind / dirty / draft / unknown)
async function fetchMergeState(s, number) {
  for (let i = 0; i < 2; i++) {
    try {
      const d = await gh(`/repos/${s.owner}/${s.repo}/pulls/${number}`, s.token);
      if (d.mergeable !== null || i === 1) return d.mergeable_state || "unknown";
    } catch { return "unknown"; }
    await new Promise((r) => setTimeout(r, 1500)); // GitHub đang tính → chờ chút hỏi lại
  }
  return "unknown";
}

export async function fetchPRs(s, runs) {
  const pulls = await gh(`/repos/${s.owner}/${s.repo}/pulls?state=open&per_page=30&sort=updated&direction=desc`, s.token);
  return Promise.all(
    pulls.map(async (p) => {
      const sha = p.head.sha;
      const mergeState = await fetchMergeState(s, p.number);
      // Luôn hỏi GitHub theo head_sha của PR, không dựa vào list 50 run chung (có thể thiếu run cũ)
      let mine;
      try {
        const d = await gh(`/repos/${s.owner}/${s.repo}/actions/runs?head_sha=${sha}&per_page=50`, s.token);
        mine = (d.workflow_runs || []).map(slimRun);
      } catch {
        mine = runs.filter((r) => r.sha === sha); // lỗi mạng thì dùng tạm list chung
      }
      return {
        number: p.number,
        title: p.title,
        author: p.user?.login || "",
        branch: p.head.ref,
        base: p.base.ref,
        draft: p.draft,
        url: p.html_url,
        updated: p.updated_at,
        sha,
        mergeState,
        checks: summarize(mine, sha),
      };
    })
  );
}

// ---------- Merge ----------
// Repo cho phép kiểu merge nào (squash / merge / rebase)
export async function fetchMergeMethods(s) {
  const r = await gh(`/repos/${s.owner}/${s.repo}`, s.token);
  const m = [];
  if (r.allow_squash_merge) m.push("squash");
  if (r.allow_merge_commit) m.push("merge");
  if (r.allow_rebase_merge) m.push("rebase");
  return m.length ? m : ["merge"];
}

// sha = commit m đang thấy trong popup → nếu PR vừa có commit mới thì GitHub từ chối (409), tránh merge nhầm
export async function mergePR(s, number, sha, method) {
  const res = await fetch(`https://api.github.com/repos/${s.owner}/${s.repo}/pulls/${number}/merge`, {
    method: "PUT",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${s.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sha, merge_method: method }),
  });
  let body = {};
  try { body = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(body.message || res.statusText);
    err.status = res.status;
    throw err;
  }
  return body;
}

// ---------- Billing ----------
function normItems(items) {
  // Gom theo product + sku (endpoint /usage trả từng ngày, /usage/summary trả sẵn tổng)
  const map = new Map();
  for (const it of items) {
    const key = it.product + "|" + it.sku;
    const cur = map.get(key) || {
      product: it.product, sku: it.sku, unitType: it.unitType,
      qty: 0, freeQty: 0, gross: 0, discount: 0, net: 0,
    };
    cur.qty += it.grossQuantity ?? it.quantity ?? 0;
    cur.freeQty += it.discountQuantity ?? 0;
    cur.gross += it.grossAmount || 0;
    cur.discount += it.discountAmount || 0;
    cur.net += it.netAmount || 0;
    map.set(key, cur);
  }
  return [...map.values()];
}

export async function fetchBilling(s, year, month) {
  const q = `year=${year}&month=${month}`;
  let items;
  try {
    const d = await gh(`/organizations/${s.org}/settings/billing/usage/summary?${q}`, s.token);
    items = d.usageItems || [];
  } catch (e) {
    if (e.status !== 404) throw e;
    const d = await gh(`/organizations/${s.org}/settings/billing/usage?${q}`, s.token); // fallback
    items = d.usageItems || [];
  }
  const skus = normItems(items);
  const products = new Map();
  for (const k of skus) {
    const p = products.get(k.product) || { product: k.product, gross: 0, discount: 0, net: 0, skus: [] };
    p.gross += k.gross; p.discount += k.discount; p.net += k.net; p.skus.push(k);
    products.set(k.product, p);
  }
  const list = [...products.values()].sort((a, b) => b.gross - a.gross);
  list.forEach((p) => p.skus.sort((a, b) => b.gross - a.gross));
  const sum = (f) => list.reduce((t, p) => t + p[f], 0);
  return { year, month, gross: sum("gross"), discount: sum("discount"), net: sum("net"), products: list };
}

// ---------- Badge trên icon ----------
export function badgeFor(runs) {
  const active = runs.filter((r) => ACTIVE.includes(r.status)).length;
  if (active) return { text: String(active), color: "#eab308" };
  const last = runs.find((r) => r.status === "completed");
  if (last && BAD.includes(last.conclusion)) return { text: "!", color: "#ef4444" };
  return { text: "", color: "#52525b" };
}

export async function setBadge(b) {
  await chrome.action.setBadgeText({ text: b.text });
  await chrome.action.setBadgeBackgroundColor({ color: b.color });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: "#18181b" });
}
