// One instance's terminal screen and command history. Pure, so it is tested without a browser.
export type Session = { lines: { kind: "input" | "output"; text: string }[]; history: string[]; cursor: number };

export const EMPTY_SESSION: Session = { lines: [], history: [], cursor: 0 };

export function submit(session: Session, line: string, output: string[]): Session {
  const typed = line.trim();
  const history = typed ? [...session.history, typed] : session.history;
  return {
    lines: [...session.lines, { kind: "input", text: typed }, ...output.map((text) => ({ kind: "output" as const, text }))],
    history,
    cursor: history.length, // back past the newest entry: the next Up starts from the latest command
  };
}

export const clearScreen = (session: Session): Session => ({ ...session, lines: [] });

// Up is -1, Down is +1. Up stops at the oldest command; Down past the newest gives an empty line.
export function recall(session: Session, step: -1 | 1): { session: Session; line: string } {
  const cursor = Math.min(session.history.length, Math.max(0, session.cursor + step));
  return { session: { ...session, cursor }, line: session.history[cursor] ?? "" };
}
