import type { EngineError } from "../types";

const two = (n: number) => String(n).padStart(2, "0");

// Simulated seconds as the CLI's timestamp. Arithmetic only: the engine never reads real time.
// shortcut: one simulated day, upgrade if a lab runs past 24 h
export function simDate(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `2026-01-01 ${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

// The AWS CLI's error line.
export const cliError = (operation: string, error: EngineError): string =>
  `An error occurred (${error.code}) when calling the ${operation} operation: ${error.message}`;

// The CLI prints JSON with four-space indentation.
export const cliJson = (value: unknown): string[] => JSON.stringify(value, null, 4).split("\n");

// "s3://bucket", "s3://bucket/" and "s3://bucket/prefix" → bucket and (possibly empty) key or prefix.
export function parseS3Path(path: string | undefined): { bucket: string; key: string } | null {
  const m = path === undefined ? null : /^s3:\/\/([^/]+)(?:\/(.*))?$/.exec(path);
  return m ? { bucket: m[1], key: m[2] ?? "" } : null;
}
