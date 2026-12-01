// IPv4 only. An address becomes one unsigned 32-bit number; a CIDR keeps its top `bits` bits.
const OCTET = "(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
const IPV4 = new RegExp(`^${OCTET}\\.${OCTET}\\.${OCTET}\\.${OCTET}$`);

function parseIp(ip: string): number | null {
  const m = IPV4.exec(ip);
  return m ? m.slice(1).reduce((n, octet) => n * 256 + Number(octet), 0) : null;
}

export function parseCidr(cidr: string): { base: number; bits: number } | null {
  const m = /^([^/]+)\/(3[0-2]|[12]?\d)$/.exec(cidr);
  const base = m ? parseIp(m[1]) : null;
  return m && base !== null ? { base, bits: Number(m[2]) } : null;
}

export function cidrContains(cidr: string, ip: string): boolean {
  const range = parseCidr(cidr);
  const addr = parseIp(ip);
  if (!range || addr === null) return false;
  const size = 2 ** (32 - range.bits); // addresses in the block; plain arithmetic avoids JS's signed 32-bit shifts
  return Math.floor(addr / size) === Math.floor(range.base / size);
}
