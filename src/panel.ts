import { RULES, toMarkdown, type Report } from "./audit/audit";

/** How the panel reaches the page. The extension and the demo each bring their own. */
export interface Host { run: () => Promise<Report>; show: (id: number) => Promise<boolean>; clear: () => Promise<void> }

const h = (tag: string, props: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function mountPanel(root: HTMLElement, host: Host) {
  const head = h("header");
  const list = h("div", { class: "list" });
  const live = h("p", { class: "live", role: "status" });
  root.replaceChildren(head, live, list);
  let report: Report | null = null;
  let open = -1;

  const again = h("button", { type: "button" }, "Check again");
  const copy = h("button", { type: "button" }, "Copy report");
  again.addEventListener("click", () => void check());
  copy.addEventListener("click", async () => {
    if (!report) return;
    try { await navigator.clipboard.writeText(toMarkdown(report)); copy.textContent = "Copied"; } catch { copy.textContent = "Couldn’t copy"; }
    setTimeout(() => { copy.textContent = "Copy report"; }, 1800);
  });

  function draw() {
    if (!report) return;
    const fixes = report.findings.filter((f) => f.level === "fix").length;
    const rest = report.findings.length - fixes;
    head.replaceChildren(h("h1", {}, report.findings.length === 0 ? "Nothing to fix" : fixes ? `${plural(fixes, "thing")} to fix` : `${plural(rest, "thing")} worth a look`),
      h("p", {}, `${fixes && rest ? `And ${rest} worth a look. ` : ""}Checked ${plural(report.looked, "element")}.${report.skipped ? ` ${plural(report.skipped, "piece")} of text over a picture or gradient ${report.skipped === 1 ? "needs" : "need"} checking by eye.` : ""}`), h("div", { class: "row" }, again, copy));
    list.replaceChildren(...Object.entries(RULES).flatMap(([rule, name]) => {
      const found = report!.findings.filter((f) => f.rule === rule);
      if (!found.length) return [];
      return [h("section", {}, h("h2", {}, name, h("span", {}, String(found.length))), h("ul", {}, ...found.map((f) => {
        const b = h("button", { type: "button", class: f.level, "aria-expanded": String(open === f.id) }, h("strong", {}, f.title));
        const more = h("div", { class: "more" }, h("p", {}, f.detail), h("p", { class: "do" }, f.fix), ...(f.element ? [h("code", {}, f.where)] : []));
        more.hidden = open !== f.id;
        b.addEventListener("click", async () => {
          const was = open === f.id;
          open = was ? -1 : f.id;
          list.querySelectorAll<HTMLElement>(".more").forEach((m) => { m.hidden = true; });
          list.querySelectorAll("button[aria-expanded]").forEach((x) => x.setAttribute("aria-expanded", "false"));
          live.textContent = "";
          if (was) return void host.clear();
          more.hidden = false;
          b.setAttribute("aria-expanded", "true");
          if (f.element && !(await host.show(f.id).catch(() => false))) live.textContent = "That element is no longer on the page. Check again to refresh the list.";
          if (!f.element) await host.clear();
        });
        return h("li", {}, b, more);
      })))];
    }));
  }

  async function check() {
    live.textContent = "Checking the page…";
    open = -1;
    try { report = await host.run(); live.textContent = ""; draw(); } catch (e) {
      report = null;
      head.replaceChildren(h("h1", {}, "Can’t check this page"), h("div", { class: "row" }, again));
      list.replaceChildren();
      live.textContent = e instanceof Error ? e.message : "Something went wrong.";
    }
  }
  void check();
  return { check };
}
