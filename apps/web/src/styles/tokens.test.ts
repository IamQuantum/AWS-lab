// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const STYLES = fileURLToPath(new URL(".", import.meta.url));
const SRC = join(STYLES, "..");
const TOKENS_FILE = join(STYLES, "tokens.css");

function readTokens(): Record<string, string> {
  const css = readFileSync(TOKENS_FILE, "utf8");
  return Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]]));
}

// WCAG 2 relative luminance and contrast ratio.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const pairs: [fg: string, bg: string, min: number][] = [
  ...["text", "text-secondary", "text-label", "allowed", "denied", "warning"].flatMap((fg) =>
    ["bg", "panel", "surface"].map((bg) => [fg, bg, 4.5] as [string, string, number])),
  ["action-indicator", "bg", 3],
  ["action-indicator", "surface", 3],
];

describe("design tokens", () => {
  it.each(pairs)("%s on %s reaches %s:1", (fg, bg, min) => {
    const t = readTokens();
    expect(t[fg], `--color-${fg}`).toBeDefined();
    expect(t[bg], `--color-${bg}`).toBeDefined();
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });

  // Owner's choice 2026-11-13: warm charcoal, not slate. The neutral greys must not lean blue.
  it.each(["bg", "panel", "surface", "divider", "control", "text", "text-secondary", "text-label"])("--color-%s does not lean blue", (name) => {
    const hex = readTokens()[name];
    const [r, , b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    expect(b, `${name} ${hex}`).toBeLessThanOrEqual(r);
  });

  it("white text on the action fill reaches 4.5:1", () => {
    expect(contrast("#FFFFFF", readTokens()["action"])).toBeGreaterThanOrEqual(4.5);
  });

  // Audit A10: MASTER.md sets 12px as the smallest text.
  it("has no arbitrary text size below 12px", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);
    const tooSmall = files(SRC).flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(/text-\[(\d+)px\]/g)].filter((m) => Number(m[1]) < 12).map((m) => `${f}: ${m[0]}`));
    expect(tooSmall).toEqual([]);
  });

  it("has no raw colour value outside tokens.css", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name)) : /\.(tsx?|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);
    const offenders = files(SRC).filter((f) => f !== TOKENS_FILE && /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
