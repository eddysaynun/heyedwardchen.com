// A false positive only costs a body download. Always verify against the original text.
// Keep the same overlapping Latin triples and Han pairs at build time and query time.
const bytesPerFilter = 768;
export const maxBodies = 10;

export function searchBits(text) {
  const bits = new Set();
  for (const [, gram] of text.toLowerCase().matchAll(/(?=([a-z0-9.]{3}|[一-鿿]{2}))/g)) {
    let hash = 0;
    for (const char of gram) hash = Math.imul(hash, 131) + char.charCodeAt(0);
    bits.add((hash >>> 0) % (bytesPerFilter * 8));
  }
  return bits;
}

export function bodyFilter(text) {
  const bytes = new Uint8Array(bytesPerFilter);
  for (const bit of searchBits(text)) bytes[bit >> 3] |= 1 << (bit & 7);
  return btoa(String.fromCharCode(...bytes));
}

export function mayContain(filter, bits) {
  if (filter.length !== bytesPerFilter) throw new Error("Invalid search filter");
  for (const bit of bits) {
    if (!(filter.charCodeAt(bit >> 3) & (1 << (bit & 7)))) return false;
  }
  return true;
}

export function searchExcerpt(content, query) {
  const match = content.toLowerCase().indexOf(query.toLowerCase());
  const start = Math.max(0, match - 45);
  const end = start + 180;
  return `${start ? '…' : ''}${content.slice(start, end)}${end < content.length ? '…' : ''}`;
}
