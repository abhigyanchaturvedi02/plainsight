import type { Report } from "../src/audit/audit";
import { mountPanel } from "../src/panel";

type Tools = { run: () => Report; show: (id: number) => boolean; clear: () => void };
const frame = document.getElementById("page") as HTMLIFrameElement;

// The same engine and panel as the extension, pointed at an example page on this site.
async function tools(): Promise<Tools> {
  const doc = () => frame.contentDocument;
  if (doc()?.readyState !== "complete" || doc()?.location.href === "about:blank") await new Promise((r) => { frame.addEventListener("load", r, { once: true }); });
  const w = frame.contentWindow as unknown as { __plainsight?: Tools };
  if (!w.__plainsight) await new Promise<void>((done, fail) => {
    const s = doc()!.createElement("script");
    s.src = "inject.js";
    s.onload = () => done();
    s.onerror = () => fail(new Error("The checker didn’t load. Refresh the page to try again."));
    doc()!.head.append(s);
  });
  return w.__plainsight!;
}

mountPanel(document.getElementById("panel")!, { run: async () => (await tools()).run(), show: async (id) => (await tools()).show(id), clear: async () => (await tools()).clear() });
