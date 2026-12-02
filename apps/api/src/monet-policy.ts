export const PINNED_MONET_REVISION = 'a127ba4d47def1d58e4bb43ee2ea31267581ace9';

/** Validate an administrator-supplied origin before any future connector can use it. */
export function monetOrigin(input: string, approveLocal = false): string {
  if (typeof input !== 'string' || input.length > 2048) throw new RangeError('Invalid MONET origin');
  let url: URL;
  try { url = new URL(input); } catch { throw new RangeError('Invalid MONET origin'); }
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || !url.hostname) throw new RangeError('Invalid MONET origin');
  if (url.protocol === 'https:') return url.origin;
  if (url.protocol === 'http:' && approveLocal && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return url.origin;
  throw new RangeError('MONET requires HTTPS or an explicitly approved local origin');
}

