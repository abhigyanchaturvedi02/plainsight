// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { audit, nameOf, selector, toMarkdown } from "./audit";
import { contrast, nearestPassing, over, parseColour, toHex } from "./colour";

const c = (s: string) => parseColour(s)!;

describe("colour", () => {
  it("matches the published extremes and a known pair", () => {
    expect(contrast(c("rgb(0,0,0)"), c("rgb(255,255,255)"))).toBeCloseTo(21, 5);
    expect(contrast(c("rgb(118,118,118)"), c("rgb(255,255,255)"))).toBeCloseTo(4.54, 2);
  });
  it("reads alpha, percentages and wide-gamut notation", () => {
    expect(c("rgba(10, 20, 30, 0.5)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(toHex(c("color(srgb 1 0.5 0)"))).toBe("#ff8000");
  });
  it("blends see-through colours over what is behind them", () => expect(toHex(over(c("rgba(0,0,0,0.5)"), c("rgb(255,255,255)")))).toBe("#808080"));
  it("suggests a colour that passes, only just", () => {
    const back = c("rgb(255,255,255)");
    const better = nearestPassing(c("rgb(170,170,170)"), back, 4.5);
    expect(contrast(better, back)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(better, back)).toBeLessThan(4.7);
  });
  it("goes lighter on dark backgrounds", () => expect(nearestPassing(c("rgb(90,90,90)"), c("rgb(10,10,10)"), 4.5).r).toBeGreaterThan(90));
});

describe("audit", () => {
  beforeEach(() => {
    document.documentElement.lang = "";
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    // happy-dom has no layout, so every element gets a comfortable size here. Real sizes are tested in the browser.
    Element.prototype.getBoundingClientRect = function () { const s = Number(this.getAttribute("data-size") ?? 100); return { width: s, height: s, left: 0, top: 0, right: s, bottom: s, x: 0, y: 0, toJSON: () => ({}) }; };
  });
  const rules = (html: string) => { document.body.innerHTML = html; return audit(document).findings.map((f) => f.rule); };

  it("flags low contrast once per colour pair", () => {
    document.body.innerHTML = `<div style="background-color: rgb(255,255,255)"><p style="color: rgb(190,190,190)">One</p><p style="color: rgb(190,190,190)">Two</p></div>`;
    const f = audit(document).findings.filter((x) => x.rule === "contrast");
    expect(f).toHaveLength(1);
    expect(f[0].fix).toMatch(/#[0-9a-f]{6}/);
  });
  it("doesn't guess when text sits on a picture", () => {
    document.body.innerHTML = `<div style="background-image: url(a.png)"><p style="color: rgb(255,255,255)">Hi</p></div>`;
    const r = audit(document);
    expect(r.skipped).toBe(1);
    expect(r.findings.some((f) => f.rule === "contrast")).toBe(false);
  });
  it("finds nameless controls, bare fields and dead links", () => {
    expect(rules(`<button><svg></svg></button>`)).toContain("name");
    expect(rules(`<button aria-label="Close"><svg></svg></button>`)).not.toContain("name");
    expect(rules(`<input placeholder="Email">`)).toContain("label");
    expect(rules(`<label>Email<input></label>`)).not.toContain("label");
    expect(rules(`<a href="#">Pricing</a>`)).toContain("dead");
    expect(rules(`<a href="#pricing">Pricing</a>`)).not.toContain("dead");
  });
  it("measures tap targets but leaves links inside sentences alone", () => {
    expect(rules(`<button data-size="16">Go</button>`)).toContain("tap");
    expect(rules(`<p>Read the full terms and <a style="display:inline" data-size="16" href="/t">privacy</a> notice first</p>`)).not.toContain("tap");
  });
  it("spots starter titles, filler text and skipped headings", () => {
    document.title = "Vite + React";
    const r = rules(`<h1>A</h1><h3>B</h3><p>Lorem ipsum dolor sit amet</p>`);
    expect(r).toEqual(expect.arrayContaining(["meta", "copy", "headings"]));
  });
  it("puts problems before suggestions and writes a checklist", () => {
    document.body.innerHTML = `<h1>Shop</h1><img src="x.png">`;
    const report = audit(document);
    const levels = report.findings.map((f) => f.level);
    expect(levels).toEqual(levels.slice().sort((a, b) => (a === b ? 0 : a === "fix" ? -1 : 1)));
    expect(toMarkdown(report)).toContain("- [ ] **This image has no description.**");
  });
  it("names things the way people would find them", () => {
    document.body.innerHTML = `<main id="app"><div class="hero"><a href="/"><img alt="Home"></a></div></main>`;
    expect(selector(document.querySelector("a")!)).toBe("#app > div.hero > a");
    expect(nameOf(document.querySelector("a")!)).toBe("Home");
  });
});
