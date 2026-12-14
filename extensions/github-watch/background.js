// ===== Chạy ngầm: 2 phút check Actions 1 lần để cập nhật badge trên icon =====
import { getSettings, fetchRuns, badgeFor, setBadge } from "./api.js";

const ALARM = "poll";

function schedule() {
  chrome.alarms.create(ALARM, { periodInMinutes: 2 });
  poll();
}

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) poll(); });

// Lưu settings xong thì check lại ngay
chrome.storage.onChanged.addListener((changes) => { if (changes.settings) poll(); });

async function poll() {
  const s = await getSettings();
  if (!s.token) return setBadge({ text: "", color: "#52525b" });
  try {
    const runs = await fetchRuns(s, { withJobs: false });
    await setBadge(badgeFor(runs));
  } catch {
    await setBadge({ text: "?", color: "#71717a" });
  }
}
