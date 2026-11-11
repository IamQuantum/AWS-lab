import { expect, it } from "vitest";
import { byteLength } from "./bytes";

it.each([["", 0], ["abc", 3], ["é", 2], ["€", 3], ["😀", 4]])("byteLength(%j) is %i", (t, n) => {
  expect(byteLength(t)).toBe(n);
});
