/** Colour maths for the contrast check, following the WCAG 2 formulas. */

export interface Rgba { r: number; g: number; b: number; a: number }

/** Reads the rgb()/rgba() and color(srgb …) strings browsers give for computed colours. */
export function parseColour(s: string): Rgba | null {
  const n = (s.match(/-?[\d.]+(?:e-?\d+)?%?/g) ?? []).map((x) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x)));
  if (/^rgba?\(/.test(s) && n.length >= 3) return { r: n[0], g: n[1], b: n[2], a: n[3] ?? 1 };
  if (s.startsWith("color(srgb ") && n.length >= 3) return { r: n[0] * 255, g: n[1] * 255, b: n[2] * 255, a: n[3] ?? 1 };
  return null;
}

/** Lays one colour over an opaque one. */
export const over = (top: Rgba, base: Rgba): Rgba => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a), a: 1 });

export function luminance({ r, g, b }: Rgba): number {
  const f = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const toHex = ({ r, g, b }: Rgba): string => `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;

/** The smallest shift towards black or white that reaches the needed contrast. */
export function nearestPassing(text: Rgba, back: Rgba, need: number): Rgba {
  const towards = (end: number): { c: Rgba; t: number } | null => {
    const mix = (t: number): Rgba => ({ r: Math.round(text.r + (end - text.r) * t), g: Math.round(text.g + (end - text.g) * t), b: Math.round(text.b + (end - text.b) * t), a: 1 });
    if (contrast(mix(1), back) < need) return null;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (contrast(mix(m), back) >= need) hi = m; else lo = m; }
    return { c: mix(hi), t: hi };
  };
  const options = [towards(0), towards(255)].filter((x) => x !== null).sort((a, b) => a.t - b.t);
  return options[0]?.c ?? (luminance(back) > 0.18 ? { r: 0, g: 0, b: 0, a: 1 } : { r: 255, g: 255, b: 255, a: 1 });
}
