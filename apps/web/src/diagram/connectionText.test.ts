import { expect, it } from "vitest";
import { connectionText } from "./connectionText";

it.each([
  [{ from: "role:app", to: "bucket:reports", access: ["read"] }, "IAM role app can read bucket reports"],
  [{ from: "role:app", to: "bucket:reports", access: ["read", "write", "list"] }, "IAM role app can read, write and list bucket reports"],
  [{ from: "anonymous", to: "bucket:site", access: ["read"] }, "The internet can read bucket site"],
] as const)("%j reads as %s", (c, text) => {
  expect(connectionText({ ...c, access: [...c.access] })).toBe(text);
});
