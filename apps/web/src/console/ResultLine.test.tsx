import { createState, execute, USER_ACTOR } from "@aws-lab/engine";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ResultLine } from "./ResultLine";

// Review fix 2: a live region must exist before its first message, or screen readers may miss it.
it("keeps an empty status region on the page before any result", () => {
  render(<ResultLine result={null} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});
it("a repeated identical result replaces the message node, so it is announced again", () => {
  const run = () => execute(createState(), { service: "s3", action: "DeleteBucket", params: { Bucket: "nope" }, actor: USER_ACTOR });
  const { rerender } = render(<ResultLine result={run()} />);
  const first = screen.getByRole("status").firstElementChild;
  rerender(<ResultLine result={run()} />);
  expect(screen.getByRole("status")).toHaveTextContent("NoSuchBucket");
  expect(screen.getByRole("status").firstElementChild).not.toBe(first);
});
it("announces the title and detail in the tone's colour", () => {
  const r = execute(createState(), { service: "s3", action: "DeleteBucket", params: { Bucket: "nope" }, actor: USER_ACTOR });
  render(<ResultLine result={r} />);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("NoSuchBucket");
  expect(status).toHaveTextContent('The bucket "nope" does not exist.');
  expect(screen.getByText("NoSuchBucket")).toHaveClass("text-denied");
});
