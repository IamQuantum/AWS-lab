// IAM-style glob: * = any run (including "/" and empty), ? = one character, all else literal.
export function wildcardMatch(pattern: string, value: string, options: { ignoreCase?: boolean } = {}): boolean {
  // Escape first so "." or "+" in a bucket name can never act as regex syntax.
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const source = escaped.replace(/\\\*/g, ".*").replace(/\\\?/g, ".");
  // "u" makes "?" match one code point, so an emoji counts as one character.
  return new RegExp(`^${source}$`, options.ignoreCase ? "siu" : "su").test(value);
}
