import { expect, it } from "vitest";
import { connectionText } from "./connectionText";

it.each([
  [{ from: "role:app", to: "bucket:reports", access: ["read"] }, "IAM role app can read bucket reports"],
  [{ from: "role:app", to: "bucket:reports", access: ["read", "write", "list"] }, "IAM role app can read, write and list bucket reports"],
  [{ from: "anonymous", to: "bucket:site", access: ["read"] }, "The internet can read bucket site"],
  [{ from: "i-00000001", to: "bucket:reports", access: ["read"] }, "EC2 instance i-00000001 can read bucket reports"],
  [{ from: "anonymous", to: "i-00000001", access: ["web"] }, "The internet can open the web page (port 80) on EC2 instance i-00000001"],
] as const)("%j reads as %s", (c, text) => {
  expect(connectionText({ ...c, access: [...c.access] })).toBe(text);
});
