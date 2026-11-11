import { expect, it } from "vitest";
import { createState } from "../../state";
import { addBucket, addObject } from "../../testing/builders";
import { call } from "../../testing/call";
import { deepFreeze } from "../../testing/deepFreeze";
import type { ObjectProps } from "./types";

const base = addBucket(createState(), "reports");

it("PutObject stores size, content type default and an event", () => {
  const r = call(base, "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" });
  expect(r).toMatchObject({ ok: true, result: { Bucket: "reports", Key: "q1.txt", Size: 5 } });
  expect(r.ok && (r.state.resources["object:reports/q1.txt"].props as ObjectProps)).toMatchObject({ size: 5, body: "hello", contentType: "binary/octet-stream", lastModified: 0 });
  expect(r.ok && r.events).toEqual([{ type: "s3:ObjectCreated", resourceId: "object:reports/q1.txt", clock: 0 }]);
});
it("a body of exactly 262,144 bytes is accepted and one byte more is EntityTooLarge", () => {
  expect(call(base, "PutObject", { Bucket: "reports", Key: "k", Body: "a".repeat(262144) }).ok).toBe(true);
  const r = call(base, "PutObject", { Bucket: "reports", Key: "k", Body: "a".repeat(262145) });
  expect(r.ok === false && r.error.code).toBe("EntityTooLarge");
});
it("the cap counts bytes, not characters", () => {
  expect(call(base, "PutObject", { Bucket: "reports", Key: "k", Body: "€".repeat(87381) }).ok).toBe(true);  // 262,143 bytes
  const r = call(base, "PutObject", { Bucket: "reports", Key: "k", Body: "€".repeat(87382) });            // 262,146 bytes
  expect(r.ok === false && r.error.code).toBe("EntityTooLarge");
});
it("ContentLength alone makes a metadata-only object that GetObject returns without a Body", () => {
  const put = call(base, "PutObject", { Bucket: "reports", Key: "big.bin", ContentLength: 5_000_000 });
  expect(put.ok && (put.result as { Size: number }).Size).toBe(5_000_000);
  const get = call(put.state, "GetObject", { Bucket: "reports", Key: "big.bin" });
  expect(get.ok && (get.result as { Body?: string }).Body).toBeUndefined();
  expect(get.ok && (get.result as { ContentLength: number }).ContentLength).toBe(5_000_000);
});
it.each([
  ["both Body and ContentLength", { Body: "x", ContentLength: 1 }],
  ["neither", {}],
  ["an empty key", { Key: "", Body: "x" }],
  ["a negative ContentLength", { ContentLength: -1 }],
])("PutObject with %s is InvalidArgument", (_n, extra) => {
  const r = call(base, "PutObject", { Bucket: "reports", Key: "k", ...extra });
  expect(r.ok === false && r.error.code).toBe("InvalidArgument");
});
it("a 1,025-byte key is KeyTooLongError and a 1,024-byte key is fine", () => {
  const r = call(base, "PutObject", { Bucket: "reports", Key: "a".repeat(1025), Body: "x" });
  expect(r.ok === false && r.error.code).toBe("KeyTooLongError");
  expect(call(base, "PutObject", { Bucket: "reports", Key: "a".repeat(1024), Body: "x" }).ok).toBe(true);
});
it("keys with slashes and unicode round-trip", () => {
  const key = "a/b/c é.txt";
  const put = call(base, "PutObject", { Bucket: "reports", Key: key, Body: "hi" });
  const get = call(put.state, "GetObject", { Bucket: "reports", Key: key });
  expect(get.ok && (get.result as { Body: string }).Body).toBe("hi");
});
it("overwriting a key replaces the body and size", () => {
  const first = call(base, "PutObject", { Bucket: "reports", Key: "k", Body: "long body" });
  const second = call(first.state, "PutObject", { Bucket: "reports", Key: "k", Body: "x" });
  expect(second.ok && (second.state.resources["object:reports/k"].props as ObjectProps).size).toBe(1);
});
it("PutObject and GetObject report a missing bucket and a missing key", () => {
  const put = call(createState(), "PutObject", { Bucket: "nope", Key: "k", Body: "x" });
  expect(put.ok === false && put.error.code).toBe("NoSuchBucket");
  const r = call(base, "GetObject", { Bucket: "reports", Key: "missing" });
  expect(r.ok === false && r.error.code).toBe("NoSuchKey");
  const r2 = call(createState(), "GetObject", { Bucket: "nope", Key: "k" });
  expect(r2.ok === false && r2.error.code).toBe("NoSuchBucket");
});
it("DeleteObject is idempotent and emits an event only when something was removed", () => {
  const s = addObject(base, "reports", "k", "x");
  const gone = call(s, "DeleteObject", { Bucket: "reports", Key: "k" });
  expect(gone.ok && gone.events).toEqual([{ type: "s3:ObjectRemoved", resourceId: "object:reports/k", clock: 0 }]);
  const again = call(gone.state, "DeleteObject", { Bucket: "reports", Key: "k" });
  expect(again.ok && again.events).toEqual([]);
  const noBucket = call(createState(), "DeleteObject", { Bucket: "nope", Key: "k" });
  expect(noBucket.ok === false && noBucket.error.code).toBe("NoSuchBucket");
});
it("ListObjectsV2 filters by Prefix, sorts by key and never mixes in logs-2", () => {
  let s = addBucket(addBucket(createState(), "logs"), "logs-2");
  for (const k of ["b.txt", "a/2.txt", "a/1.txt"]) s = addObject(s, "logs", k, "x");
  s = addObject(s, "logs-2", "a/9.txt", "x");
  const all = call(s, "ListObjectsV2", { Bucket: "logs" });
  expect(all.ok && (all.result as { Contents: { Key: string }[] }).Contents.map((c) => c.Key)).toEqual(["a/1.txt", "a/2.txt", "b.txt"]);
  const pre = call(s, "ListObjectsV2", { Bucket: "logs", Prefix: "a/" });
  expect(pre.ok && (pre.result as { KeyCount: number }).KeyCount).toBe(2);
});
it("object commands do not mutate a frozen input", () => {
  const s = deepFreeze(base);
  expect(call(s, "PutObject", { Bucket: "reports", Key: "k", Body: "x" }).ok).toBe(true);
  expect(Object.keys(s.resources)).toEqual(["bucket:reports"]);
});
