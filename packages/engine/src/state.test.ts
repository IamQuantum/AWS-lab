import { expect, it } from "vitest";
import { createState, getResource, listResources, withResource, withoutResource } from "./state";
import type { Resource } from "./types";
import { deepFreeze } from "./testing/deepFreeze";

const bucket: Resource = { id: "bucket:a", type: "s3:bucket", props: {} };

it("createState starts empty at clock 0 with schemaVersion 1", () => {
  expect(createState()).toEqual({ resources: {}, clock: 0, schemaVersion: 1 });
});
it("withResource returns a new state and leaves a frozen input untouched", () => {
  const before = deepFreeze(createState());
  const after = withResource(before, bucket);
  expect(after).not.toBe(before);
  expect(getResource(after, "bucket:a")).toEqual(bucket);
  expect(before.resources).toEqual({});
});
it("withoutResource removes only the named resource", () => {
  const s = createState([bucket, { id: "bucket:b", type: "s3:bucket", props: {} }]);
  expect(Object.keys(withoutResource(s, "bucket:a").resources)).toEqual(["bucket:b"]);
});
it("listResources filters by type", () => {
  const s = createState([bucket, { id: "role:r", type: "iam:role", props: {} }]);
  expect(listResources(s, "iam:role").map((r) => r.id)).toEqual(["role:r"]);
});
