import { contrast, nearestPassing, over, parseColour, toHex, type Rgba } from "./colour";

export type Level = "fix" | "check";
export interface Finding { id: number; rule: string; level: Level; title: string; detail: string; fix: string; where: string; element: boolean }
export interface Report { url: string; title: string; findings: Finding[]; skipped: number; looked: number }
type Raw = Omit<Finding, "id" | "where" | "element"> & { el?: Element };

export const RULES: Record<string, string> = {
  contrast: "Text that is hard to read", tap: "Small tap targets", label: "Fields without a label", name: "Buttons and links without a name", alt: "Images without a description",
  headings: "Heading order", dead: "Links that go nowhere", overflow: "Page wider than the screen", tiny: "Very small text", heavy: "Images bigger than they need to be", copy: "Placeholder text left in", meta: "Missing page details",
};

const clip = (s: string, n = 60) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

/** Short, readable path to an element. Prefers ids, then names people would recognise in the code. */
export function selector(el: Element): string {
  const parts: string[] = [];
  for (let n: Element | null = el; n && n.tagName !== "HTML" && parts.length < 3; n = n.parentElement) {
    if (n.id) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
    const cls = [...n.classList].find((c) => /^[a-z][\w-]{2,30}$/i.test(c));
    parts.unshift(n.tagName.toLowerCase() + (cls ? `.${CSS.escape(cls)}` : ""));
  }
  return parts.join(" > ");
}

const shown = (el: Element, css: CSSStyleDeclaration) => {
  if (css.visibility === "hidden" || css.display === "none" || parseFloat(css.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
};

/** The solid colour behind an element, or null when a picture or gradient makes that unknowable from styles alone. */
export function background(el: Element, view: Window): Rgba | null {
  const layers: Rgba[] = [];
  for (let n: Element | null = el; n; n = n.parentElement) {
    const css = view.getComputedStyle(n);
    if (css.backgroundImage && css.backgroundImage !== "none") return null;
    const c = parseColour(css.backgroundColor);
    if (c && c.a > 0) { layers.push(c); if (c.a === 1) break; }
  }
  let base: Rgba = { r: 255, g: 255, b: 255, a: 1 };
  if (layers.at(-1)?.a !== 1 && view.getComputedStyle(view.document.documentElement).colorScheme.startsWith("dark")) base = { r: 18, g: 18, b: 18, a: 1 };
  for (const l of layers.reverse()) base = over(l, base);
  return base;
}

/** What a screen reader would announce, near enough for spotting names that are missing altogether. */
export function nameOf(el: Element): string {
  const ids = el.getAttribute("aria-labelledby");
  if (ids) { const t = ids.split(/\s+/).map((i) => el.ownerDocument.getElementById(i)?.textContent ?? "").join(" ").trim(); if (t) return t; }
  const own = el.getAttribute("aria-label")?.trim() || el.textContent?.trim() || el.getAttribute("title")?.trim();
  if (own) return own;
  return [...el.querySelectorAll("img[alt], [aria-label], svg title")].map((n) => n.getAttribute("alt") || n.getAttribute("aria-label") || n.textContent || "").join(" ").trim();
}

const PLACEHOLDER: [RegExp, string][] = [
  [/lorem ipsum|dolor sit amet/i, "Latin filler text"], [/\byour (company|business|brand) (name|here)\b|\byour tagline\b/i, "a template’s placeholder name"],
  [/\b(john|jane) doe\b/i, "a made-up name"], [/\b[\w.]+@(example|yourdomain|domain|company)\.com\b/i, "a made-up email address"], [/\+?1?[ (-]*555[ )-]*\d{3}[ -]?\d{4}|\b123[- ]456[- ]7890\b/, "a made-up phone number"],
];

export function audit(doc: Document, registry: Map<number, Element> = new Map()): Report {
  const view = doc.defaultView!;
  const raw: Raw[] = [];
  let skipped = 0;
  const all = [...doc.body.querySelectorAll("*")].filter((e) => !e.closest("script, style, noscript, template, [data-plainsight]"));
  const add = (rule: string, level: Level, title: string, detail: string, fix: string, el?: Element) => raw.push({ rule, level, title, detail, fix, el });

  // Page details
  const meta = (sel: string) => doc.head?.querySelector(sel)?.getAttribute("content")?.trim();
  if (!doc.title.trim()) add("meta", "fix", "The page has no title", "Browser tabs, bookmarks and search results will show the web address instead.", "Add a <title> that names the page and the business.");
  else if (/^(vite \+ (react|vue|svelte)|create next app|react app|document|untitled|home)$/i.test(doc.title.trim())) add("meta", "fix", `The page is still called “${doc.title.trim()}”`, "This is the title a starter project comes with.", "Replace it with the name of the page and the business.");
  if (!meta('meta[name="description"]')) add("meta", "check", "There is no description for search results", "Search engines will pick a random line from the page.", "Add a meta description of one or two sentences.");
  if (!doc.documentElement.lang) add("meta", "fix", "The page doesn’t say what language it is in", "Screen readers may read it with the wrong accent.", 'Add lang to the html tag, such as <html lang="en">.');
  if (!doc.head?.querySelector('meta[name="viewport"]')) add("meta", "fix", "The page isn’t set up for phones", "Without a viewport tag, phones shrink the whole desktop page.", '<meta name="viewport" content="width=device-width, initial-scale=1">');
  if (!meta('meta[property="og:image"]')) add("meta", "check", "Shared links won’t show a picture", "There is no og:image, so chat apps show a plain link.", "Add an og:image that is 1200 by 630 pixels.");

  // Headings
  const heads = all.filter((e) => /^H[1-6]$/.test(e.tagName) && shown(e, view.getComputedStyle(e)));
  const ones = heads.filter((h) => h.tagName === "H1");
  if (!ones.length) add("headings", "check", "There is no main heading", "People using screen readers often jump to the h1 to learn what a page is about.", "Make the page’s main title an <h1>.");
  heads.forEach((h, i) => { const a = +h.tagName[1]; const b = i ? +heads[i - 1].tagName[1] : a; if (a > b + 1) add("headings", "check", `“${clip(h.textContent ?? "", 40)}” skips from h${b} to h${a}`, "A missing level makes the outline confusing to navigate.", `Use an h${b + 1}, and set its size with CSS.`, h); });

  // Overflow: name the widest thing sticking out rather than everything inside it.
  const width = doc.documentElement.clientWidth;
  if (width && doc.documentElement.scrollWidth > width + 1) {
    const out = all.filter((e) => e.getBoundingClientRect().right > width + 1 && view.getComputedStyle(e).position !== "fixed" && shown(e, view.getComputedStyle(e)));
    const cause = out.find((e) => !e.parentElement || e.parentElement.getBoundingClientRect().right <= width + 1) ?? out[0];
    add("overflow", "fix", `The page is ${doc.documentElement.scrollWidth - width}px wider than the screen`, "Visitors can scroll sideways by accident, which feels broken on a phone.", "Let this element shrink (max-width: 100%), or wrap or scroll its content.", cause);
  }

  const texts = new Set<string>();
  for (const el of all) {
    const css = view.getComputedStyle(el);
    if (!shown(el, css)) continue;
    const box = el.getBoundingClientRect();
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join(" ").trim();

    if (own && !el.closest("[disabled], [aria-disabled=true]")) {
      const size = parseFloat(css.fontSize) || 16;
      const large = size >= 24 || (size >= 18.66 && Number(css.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      const colour = parseColour(css.color);
      const back = background(el, view);
      if (!colour || !back) skipped++;
      else {
        const seen = over(colour, back);
        const ratio = contrast(seen, back);
        const key = `${toHex(seen)}${toHex(back)}${need}`;
        // One report per colour pair. Fixing the pair fixes every place it is used.
        if (ratio < need && !texts.has(key)) {
          texts.add(key);
          const better = nearestPassing(seen, back, need);
          add("contrast", "fix", `“${clip(own, 40)}” has a contrast of ${ratio.toFixed(1)} to 1`, `${toHex(seen)} on ${toHex(back)}. Text this size needs at least ${need} to 1.`, `The closest colour that passes is ${toHex(better)}.`, el);
        }
      }
      if (size < 12) add("tiny", "check", `“${clip(own, 40)}” is ${+size.toFixed(1)}px`, "Text under 12px is hard to read on a phone.", "Raise it to at least 12px, and 16px for anything meant to be read.", el);
      const hit = PLACEHOLDER.find(([re]) => re.test(own));
      if (hit) add("copy", "fix", `“${clip(own, 50)}” looks unfinished`, `It contains ${hit[1]}.`, "Replace it with real content, or remove the section.", el);
    }

    const role = el.getAttribute("role");
    const control = el.matches("button, a[href], input:not([type=hidden]), select, textarea, summary") || role === "button" || role === "link";
    if (control) {
      const field = el.matches("input:not([type=button], [type=submit], [type=reset], [type=image]), select, textarea");
      if (field) {
        const f = el as HTMLInputElement;
        const labelled = (f.labels?.length ?? 0) > 0 || el.getAttribute("aria-label")?.trim() || el.getAttribute("aria-labelledby") || el.getAttribute("title")?.trim();
        if (!labelled) add("label", "fix", f.placeholder ? `“${clip(f.placeholder, 40)}” is only a placeholder` : "This field has no label", f.placeholder ? "It disappears as soon as someone types, and some screen readers skip it." : "Nobody can tell what to type here.", "Add a visible <label> connected to the field.", el);
      } else if (el.tagName !== "INPUT" && !nameOf(el)) add("name", "fix", el.tagName === "A" ? "This link has no text" : "This button has no text", "A screen reader will only announce “button” or “link”.", "Add text, or an aria-label if it only shows an icon.", el);

      // WCAG 2.2 asks for 24px and lets links inside a sentence off.
      const inline = el.tagName === "A" && css.display === "inline" && (el.parentElement?.textContent?.trim().length ?? 0) > (el.textContent?.trim().length ?? 0) + 12;
      const wrapped = field && el.closest("label");
      if (!inline && !wrapped && (box.width < 24 || box.height < 24)) add("tap", "fix", `${clip(nameOf(el), 30) ? `“${clip(nameOf(el), 30)}”` : "This control"} is ${Math.round(box.width)} by ${Math.round(box.height)}px`, "It is easy to miss with a thumb. The minimum is 24 by 24, and 44 by 44 is comfortable.", "Add padding or a min-height.", el);
    }

    if (el.tagName === "A") {
      const href = el.getAttribute("href");
      if (href !== null && /^(#|#!|javascript:.*)?$/i.test(href.trim())) add("dead", "fix", `“${clip(nameOf(el), 40) || "This link"}” goes nowhere`, href ? `Its address is just ${href}.` : "Its address is empty.", "Point it at a real page, or make it a button if it runs something here.", el);
    }

    if (el.tagName === "IMG") {
      const img = el as HTMLImageElement;
      if (!img.hasAttribute("alt")) add("alt", "fix", "This image has no description", clip(img.currentSrc.split("/").pop() ?? "", 50) || "Screen readers may read out the file name.", 'Describe it in alt, or use alt="" if it is only decoration.', el);
      const dpr = Math.max(2, view.devicePixelRatio || 1);
      if (img.naturalWidth > 600 && img.naturalWidth > box.width * dpr * 1.5) add("heavy", "check", `This image is ${img.naturalWidth}px wide but shown at ${Math.round(box.width)}px`, "Visitors download far more than they see.", `Export it at about ${Math.round((box.width * dpr) / 50) * 50}px, or use srcset.`, el);
    }
  }

  const order: Record<Level, number> = { fix: 0, check: 1 };
  registry.clear();
  const findings = raw.sort((a, b) => order[a.level] - order[b.level]).map(({ el, ...f }, i): Finding => { if (el) registry.set(i, el); return { ...f, id: i, where: el ? selector(el) : "page", element: !!el }; });
  return { url: view.location.href, title: doc.title, findings, skipped, looked: all.length };
}

export function toMarkdown(r: Report): string {
  const groups = Object.entries(RULES).map(([k, name]) => [name, r.findings.filter((f) => f.rule === k)] as const).filter(([, f]) => f.length);
  const fixes = r.findings.filter((f) => f.level === "fix").length;
  return [`# Page check: ${r.title || r.url}`, "", `${r.url}`, "", `${fixes} to fix, ${r.findings.length - fixes} worth checking.`, ...groups.flatMap(([name, fs]) => ["", `## ${name}`, "", ...fs.map((f) => `- [ ] **${f.title}.** ${f.detail} ${f.fix}${f.element ? ` \`${f.where}\`` : ""}`)]), ""].join("\n");
}
