import { createState, execute, USER_ACTOR } from "@aws-lab/engine";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ResultLine } from "./ResultLine";

it("renders nothing without a result", () => {
  const { container } = render(<ResultLine result={null} />);
  expect(container).toBeEmptyDOMElement();
});
it("announces the title and detail in the tone's colour", () => {
  const r = execute(createState(), { service: "s3", action: "DeleteBucket", params: { Bucket: "nope" }, actor: USER_ACTOR });
  render(<ResultLine result={r} />);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("NoSuchBucket");
  expect(status).toHaveTextContent('The bucket "nope" does not exist.');
  expect(screen.getByText("NoSuchBucket")).toHaveClass("text-denied");
});
