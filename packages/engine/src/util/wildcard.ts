// IAM-style glob: * = any run (including "/" and empty), ? = one code point, all else literal.
// Two-pointer matching, no regex: each * only moves forward, so the work stays linear-ish
// (at most pattern × value steps) even for patterns full of wildcards.
export function wildcardMatch(pattern: string, value: string, options: { ignoreCase?: boolean } = {}): boolean {
  const fold = (s: string) => Array.from(options.ignoreCase ? s.toLowerCase() : s); // code points, so ? takes a whole emoji
  const p = fold(pattern);
  const v = fold(value);
  let pi = 0;
  let vi = 0;
  let star = -1; // pattern index of the last * seen
  let starV = 0; // value index that * has absorbed up to
  while (vi < v.length) {
    if (pi < p.length && (p[pi] === "?" || (p[pi] !== "*" && p[pi] === v[vi]))) {
      pi++;
      vi++;
    } else if (pi < p.length && p[pi] === "*") {
      star = pi++;
      starV = vi; // first let * match nothing
    } else if (star !== -1) {
      pi = star + 1;
      vi = ++starV; // mismatch: let the last * absorb one more character
    } else {
      return false;
    }
  }
  while (pi < p.length && p[pi] === "*") pi++;
  return pi === p.length;
}
