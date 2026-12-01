import { ANONYMOUS_ACTOR, type Connection } from "@aws-lab/engine";

const after = (id: string) => id.slice(id.indexOf(":") + 1);
const joinWords = (w: string[]) => (w.length <= 1 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`);
const name = (id: string) =>
  id === ANONYMOUS_ACTOR ? "The internet" : id.startsWith("i-") ? `EC2 instance ${id}` : `IAM role ${after(id)}`;

// The diagram's lines as sentences, for screen readers: "IAM role app can read and list bucket reports".
export function connectionText(c: Connection): string {
  if (c.access.includes("web")) return `${name(c.from)} can open the web page (port 80) on ${name(c.to)}`;
  return `${name(c.from)} can ${joinWords(c.access)} bucket ${after(c.to)}`;
}
