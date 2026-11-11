import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const TEST_HELPERS = join(SRC, "testing");
// Imports are an allowlist (relative paths and zod only); globals are a blocklist.
const FORBIDDEN = new RegExp([
  String.raw`\b(?:from|import)\s*\(?\s*["'](?!\.{1,2}/|zod["'])`,
  String.raw`Date\.now|new Date\(|Math\.random|\bperformance\.now|\bsetTimeout\b|\bsetInterval\b`,
  String.raw`\bfetch\(|XMLHttpRequest|localStorage|indexedDB|\bprocess\.|require\(`,
].join("|"));

function engineSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return path === TEST_HELPERS ? [] : engineSources(path);
    return e.name.endsWith(".ts") && !e.name.endsWith(".test.ts") ? [path] : [];
  });
}

it("engine source uses no real time, randomness, network or storage", () => {
  const files = engineSources(SRC);
  expect(files.length).toBeGreaterThan(0);
  const offenders = files.filter((f) => FORBIDDEN.test(readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});

it.each([
  'import { readFileSync } from "fs";',
  'const fs = await import("fs");',
  'import "fs";',
  'const t = process.env.X;',
  "setTimeout(tick, 1000);",
  "setInterval(tick, 1000);",
  "const t0 = performance.now();",
  'import { readFileSync } from "node:fs";',
  "const t = Date.now();",
])("the check catches %s", (line) => {
  expect(FORBIDDEN.test(line)).toBe(true);
});

it.each([
  'import { z } from "zod";',
  'import type { z } from "zod";',
  'import { ok } from "./result";',
  'import { getResource } from "../../state";',
])("the check allows %s", (line) => {
  expect(FORBIDDEN.test(line)).toBe(false);
});
