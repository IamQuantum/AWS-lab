import type { z } from "zod";
import type { Parsed } from "./types";

// zod reports problems as values here (safeParse), so a bad param never throws out of the engine.
export function fromSchema<P>(schema: z.ZodType<P>): (params: Record<string, unknown>) => Parsed<P> {
  return (params) => {
    const r = schema.safeParse(params);
    if (r.success) return { ok: true, value: r.data };
    const issue = r.error.issues[0];
    const path = issue.path.length > 0 ? issue.path.join(".") : "params";
    return { ok: false, error: { code: "InvalidArgument", message: `${path}: ${issue.message}` } };
  };
}
