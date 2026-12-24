import { audit } from "./audit";

/** Runs inside the page being checked. Keeps the elements in memory so the panel can point at them later. */
const w = window as unknown as { __plainsight?: { run: () => unknown; show: (id: number) => boolean; clear: () => void } };

if (!w.__plainsight) {
  const elements = new Map<number, Element>();
  let ring: HTMLElement | null = null;
  let target: Element | null = null;
  const place = () => {
    if (!ring || !target) return;
    const r = target.getBoundingClientRect();
const at = { left: r.left - 6, top: r.top - 6, width: r.width + 12, height: r.height + 12 };
    for (const [k, v] of Object.entries(at)) ring.style.setProperty(k, `${v}px`, "important");
  };
  const clear = () => { ring?.remove(); ring = null; target = null; removeEventListener("scroll", place, true); removeEventListener("resize", place); };
  w.__plainsight = {
    run: () => { clear(); return audit(document, elements); },
    show: (id) => {
      clear();
      const el = elements.get(id);
      if (!el?.isConnected) return false;
      target = el;
      el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      ring = document.createElement("div");
      ring.dataset.plainsight = "";
      // Inline styles with !important, so the page's own CSS can't restyle the marker.
      ring.style.cssText = "all: initial !important; position: fixed !important; z-index: 2147483647 !important; pointer-events: none !important; box-sizing: border-box !important; border: 3px solid #d6006c !important; border-radius: 6px !important; box-shadow: 0 0 0 3px #fff !important;";
      document.documentElement.append(ring);
      place();
      addEventListener("scroll", place, true);
      addEventListener("resize", place);
      return true;
    },
    clear,
  };
}
