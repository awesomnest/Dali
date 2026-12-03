export const PINNED_MONET_REVISION = '9ec76e5ca17b2325a9f0d745c24fe267cd4a7dd8';

/** Validate an administrator-supplied origin before any future connector can use it. */
export function monetOrigin(input: string, approveLocal = false): string {
  if (typeof input !== 'string' || input.length > 2048) throw new RangeError('Invalid MONET origin');
  let url: URL;
  try { url = new URL(input); } catch { throw new RangeError('Invalid MONET origin'); }
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || !url.hostname) throw new RangeError('Invalid MONET origin');
  if (url.protocol === 'https:') return url.origin;
  if (url.protocol === 'http:' && approveLocal) return url.origin;
  throw new RangeError('MONET requires HTTPS or an explicitly approved local origin');
}

