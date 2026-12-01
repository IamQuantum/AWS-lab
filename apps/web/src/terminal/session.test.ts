import { expect, it } from "vitest";
import { EMPTY_SESSION, clearScreen, recall, submit } from "./session";

it("submit appends the typed line and its output, and remembers the line", () => {
  const s = submit(EMPTY_SESSION, "aws s3 ls", ["2026-01-01 00:00:05 reports"]);
  expect(s.lines).toEqual([{ kind: "input", text: "aws s3 ls" }, { kind: "output", text: "2026-01-01 00:00:05 reports" }]);
  expect(s.history).toEqual(["aws s3 ls"]);
  expect(s.cursor).toBe(1);
});
it("a blank line shows a prompt but is not remembered", () => {
  const s = submit(EMPTY_SESSION, "   ", []);
  expect(s.lines).toEqual([{ kind: "input", text: "" }]);
  expect(s.history).toEqual([]);
});
it("clear empties the screen and keeps the history", () => {
  const s = clearScreen(submit(EMPTY_SESSION, "help", ["…"]));
  expect(s.lines).toEqual([]);
  expect(s.history).toEqual(["help"]);
});
it("Up walks back through history and stops at the oldest; Down walks forward to an empty line", () => {
  let s = submit(submit(EMPTY_SESSION, "one", []), "two", []);
  let r = recall(s, -1);
  expect(r.line).toBe("two");
  r = recall(r.session, -1);
  expect(r.line).toBe("one");
  r = recall(r.session, -1);
  expect(r.line).toBe("one");
  r = recall(r.session, 1);
  expect(r.line).toBe("two");
  r = recall(r.session, 1);
  expect(r.line).toBe("");
  s = r.session;
  expect(recall(s, 1).line).toBe("");
});
it("recall with no history gives an empty line", () => {
  expect(recall(EMPTY_SESSION, -1).line).toBe("");
});
