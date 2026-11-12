import { ANONYMOUS_ACTOR, type Connection } from "@aws-lab/engine";

const after = (id: string) => id.slice(id.indexOf(":") + 1);
const joinWords = (w: string[]) => (w.length <= 1 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`);

// The diagram's lines as sentences, for screen readers: "IAM role app can read and list bucket reports".
export function connectionText(c: Connection): string {
  const who = c.from === ANONYMOUS_ACTOR ? "The internet" : `IAM role ${after(c.from)}`;
  return `${who} can ${joinWords(c.access)} bucket ${after(c.to)}`;
}
