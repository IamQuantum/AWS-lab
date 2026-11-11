import type { z } from "zod";
import type { Parsed } from "./types";

// zod reports problems as values here (safeParse), so a bad param never throws out of the engine.
export function fromSchema<P>(schema: z.ZodType<P>): (params: Record<string, unknown>) => Parsed<P> {
  return (params) => {
    const r = schema.safeParse(params);
    if (r.success) return { ok: true, value: r.data };
    const issue = r.error.issues[0];
    const path = issue.path.length > 0 ? issue.path.join(".") : "params";
    // Strict schemas: a real AWS param the lab does not model is refused out loud, never silently dropped.
    if (issue.code === "unrecognized_keys") {
      const where = issue.path.length > 0 ? ` in ${path}` : "";
      return { ok: false, error: { code: "NotSupportedInLab", message: `${issue.keys.join(", ")}${where} is not supported in this lab.` } };
    }
    return { ok: false, error: { code: "InvalidArgument", message: `${path}: ${issue.message}` } };
  };
}
