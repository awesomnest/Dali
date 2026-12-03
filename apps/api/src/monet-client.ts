import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import http from 'node:http';
import https from 'node:https';
import { pool } from './auth.js';
import { PrivacyService } from './privacy/service.js';

export type Connection = {origin:string; secret:string; approveLocal:boolean};
const active = new Set<AbortController>();
const privacy = new PrivacyService(pool, process.env.PRIVACY_ENCRYPTION_KEY ?? '');
export async function getMonetConnection(): Promise<Connection | null> {
  const raw = await privacy.getCredential('monet'); if (!raw) return null;
  try { const data = JSON.parse(raw) as Partial<Connection>; return typeof data.origin === 'string' && typeof data.secret === 'string' && typeof data.approveLocal === 'boolean' ? data as Connection : null; } catch { return null; }
}
/** The first configured origin is retained across disconnects to keep cursors and
 * inventory references bound to one MONET instance. Rotation at that origin is safe.
 * There is intentionally no automatic reset or cross-instance rebootstrap. */
export async function saveMonetConnection(value:Connection|null, actor:string):Promise<void> {
  const lock=await pool.connect();
  try {
    await lock.query('SELECT pg_advisory_lock(41923011)');
    if (value) {
      let bound=await privacy.getCredential('monet-source');
      const existing=await getMonetConnection();
      if (!bound && existing) bound=existing.origin;
      if (!bound) {
        const tables=await lock.query<{cursors:string|null;reviews:string|null}>("SELECT to_regclass('public.monet_sync_cursors')::text AS cursors, to_regclass('public.monet_purchase_reviews')::text AS reviews");
        if (tables.rows[0].cursors && (await lock.query('SELECT 1 FROM monet_sync_cursors LIMIT 1')).rowCount) throw new Error('MONET source identity unknown');
        if (tables.rows[0].reviews && (await lock.query('SELECT 1 FROM monet_purchase_reviews LIMIT 1')).rowCount) throw new Error('MONET source identity unknown');
        bound=value.origin;
      }
      if (bound!==value.origin) throw new Error('MONET source origin cannot be changed');
      if (!await privacy.getCredential('monet-source')) await privacy.setCredential('monet-source',bound,actor);
    }
    await privacy.setCredential('monet',JSON.stringify(value),actor);
    for (const controller of active) controller.abort();
  } finally { try { await lock.query('SELECT pg_advisory_unlock(41923011)'); } finally { lock.release(); } }
}
/** Only pinned DNS addresses are contacted; credentials are never forwarded to redirects. */
export async function monetRequest(connection:Connection, path:string):Promise<unknown> {
  const consent = (await privacy.listConsents()).find(item=>item.scope==='monet');
  if (!consent?.enabled) throw new Error('MONET consent disabled');
  const target = new URL(path,connection.origin);
  if (target.origin !== connection.origin || !target.pathname.startsWith('/api/v1/service/food/')) throw new Error('MONET request rejected');
  const host=target.hostname.replace(/^\[|\]$/g,'');
  const addresses = isIP(host) ? [{address:host,family:isIP(host)}] : await lookup(host,{all:true,verbatim:true});
  const safe = (address:string) => {
    if (address === '::1') return connection.approveLocal;
    if (isIP(address)!==4) return false;
    const [a,b]=address.split('.').map(Number);
    const privateAddress=a===10 || a===127 || a===0 || a>=224 || (a===169&&b===254) || (a===172&&b>=16&&b<=31) || (a===192&&b===168) || (a===100&&b>=64&&b<=127);
    return (target.protocol === 'https:' && !privateAddress) || (connection.approveLocal && privateAddress && a!==0 && a<224 && !(a===169&&b===254) && !(a===100&&b>=64&&b<=127));
  };
  if (!addresses.length || addresses.some(a=>!safe(a.address))) throw new Error('MONET destination rejected');
  const fresh=await getMonetConnection();
  const allowed=(await privacy.listConsents()).find(item=>item.scope==='monet')?.enabled;
  if (!allowed || !fresh || fresh.secret!==connection.secret || fresh.origin!==connection.origin || fresh.approveLocal!==connection.approveLocal) throw new Error('MONET disconnected');
  const chosen=addresses[0];
  const controller=new AbortController();active.add(controller);
  return new Promise((resolve,reject)=>{
    const req=(target.protocol==='https:' ? https : http).request(target,{method:'GET',headers:{authorization:`Bearer ${connection.secret}`,accept:'application/json'},timeout:5000,signal:controller.signal,lookup:(_host,_options,callback)=>callback(null,chosen.address,chosen.family)},res=>{
      if (res.statusCode!==200) {res.resume(); reject(new Error(res.statusCode===401 || res.statusCode===403 ? 'MONET access revoked' : res.statusCode===409 ? 'MONET price snapshot changed' : 'MONET unavailable'));return;}
      let size=0; const chunks:Buffer[]=[];
      res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>1_048_576){req.destroy();reject(new Error('MONET response too large'));}else chunks.push(chunk);});
      res.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown);}catch{reject(new Error('Invalid MONET response'));}});
      res.on('error',()=>reject(new Error('MONET unavailable')));
    });
    req.on('timeout',()=>req.destroy());req.on('error',()=>reject(new Error('MONET unavailable')));req.on('close',()=>active.delete(controller));req.end();
  });
}
export async function getFoodPage(feed:'catalogue'|'purchases'|'offers'|'prices',cursor:string|null,productId?:string):Promise<unknown> {
  const connection=await getMonetConnection();if(!connection)throw new Error('MONET disconnected');
  const query=new URLSearchParams({pageSize:'100'});if(cursor)query.set('cursor',cursor);if(productId)query.set('productId',productId);
  return monetRequest(connection,`/api/v1/service/food/${feed}?${query}`);
}
