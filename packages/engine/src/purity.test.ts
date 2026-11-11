import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const TEST_HELPERS = join(SRC, "testing");
const FORBIDDEN = /Date\.now|new Date\(|Math\.random|\bfetch\(|XMLHttpRequest|localStorage|indexedDB|from ["']node:|require\(/;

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
