import type { Report } from "../src/audit/audit";
import { mountPanel } from "../src/panel";


async function tab(): Promise<number> {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (t?.id === undefined) throw new Error("There is no page open to check.");
  return t.id;
}

const REACH = "Click the Plainsight button in the toolbar to let it read this page. Browser pages and the Chrome Web Store can’t be checked.";

const { check } = mountPanel(document.getElementById("panel")!, {
  async run() {
    const target = { tabId: await tab() };
    try {
      await chrome.scripting.executeScript({ target, files: ["inject.js"] });
      const [r] = await chrome.scripting.executeScript({ target, func: () => (window as unknown as { __plainsight: { run: () => unknown } }).__plainsight.run() });
      return r.result as Report;
    } catch { throw new Error(REACH); }
  },
  async show(id) {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: await tab() }, args: [id], func: (n: number) => (window as unknown as { __plainsight: { show: (i: number) => boolean } }).__plainsight.show(n) });
    return r.result === true;
  },
  async clear() {
    await chrome.scripting.executeScript({ target: { tabId: await tab() }, func: () => { (window as unknown as { __plainsight?: { clear: () => void } }).__plainsight?.clear(); } }).catch(() => {});
  },
});

chrome.runtime.onMessage.addListener((m: { recheck?: number }) => { if (m.recheck !== undefined) void check(); });
