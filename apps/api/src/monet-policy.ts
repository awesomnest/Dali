import { isIP } from 'node:net';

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


/** Choose only an address we validate and pin to the outgoing connection. */
export function selectMonetAddress(addresses: {address:string;family:number}[], protocol:string, approveLocal:boolean): {address:string;family:number} {
  const usable=addresses.filter(entry=>entry.family===4 || entry.address==='::1');
  const safe=(address:string) => {
    if (address==='::1') return approveLocal;
    if (isIP(address)!==4) return false;
    const [a,b]=address.split('.').map(Number);
    const local=a===10 || a===127 || (a===172&&b>=16&&b<=31) || (a===192&&b===168);
    const reserved=a===0 || a>=224 || (a===169&&b===254) || (a===100&&b>=64&&b<=127);
    return !reserved && ((protocol==='https:' && !local) || (approveLocal && local));
  };
  if (!usable.length || usable.some(entry=>!safe(entry.address))) throw new Error('MONET destination rejected');
  return usable[0];
}
