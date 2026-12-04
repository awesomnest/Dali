import { BadRequestException } from '@nestjs/common';
import type pg from 'pg';
import { audit, object, pool } from '../auth.js';
import { getFoodPage, getMonetConnection } from '../monet-client.js';
import { processPurchasePage } from './purchases.js';
import { processCataloguePage } from './catalogue.js';
import { captureFeedState, assertFeedGeneration } from './recovery.js';

type Feed = 'catalogue' | 'purchases';
type RequestFeed = (feed: Feed, cursor: string|null) => Promise<unknown>;
type Schedule = {enabled:boolean;intervalMinutes:number;actorId:string|null;revision:number};
export async function readSchedule() {
  const {rows}=await pool.query<{enabled:boolean;intervalMinutes:number}>('SELECT enabled,interval_minutes AS "intervalMinutes" FROM monet_schedule WHERE id=true');
  return rows[0];
}
export async function writeSchedule(db:pg.PoolClient,actorId:string,input:unknown) {
  const body=object(input,['enabled','intervalMinutes']);
  if(typeof body.enabled!=='boolean'||typeof body.intervalMinutes!=='number'||!Number.isInteger(body.intervalMinutes)||body.intervalMinutes<15||body.intervalMinutes>1440) throw new BadRequestException('Invalid schedule');
  if(body.enabled) {
    const consent=await db.query("SELECT 1 FROM privacy_consents WHERE scope='monet' AND enabled=true");
    const configured=await db.query("SELECT 1 FROM integration_credentials WHERE provider='monet'");
    if(!consent.rowCount || !configured.rowCount || !await getMonetConnection()) throw new BadRequestException('MONET permission and connection required');
  }
  await db.query('UPDATE monet_schedule SET enabled=$1,interval_minutes=$2,actor_id=$3,next_run=now(),revision=revision+1 WHERE id=true',[body.enabled,body.intervalMinutes,actorId]);
  return {enabled:body.enabled,intervalMinutes:body.intervalMinutes};
}

/** A database advisory lock ensures only one process polls. Each page and its audit are committed atomically. */
export async function scheduledTick(request:RequestFeed=getFoodPage):Promise<boolean> {
  const lock=await pool.connect(); let held=false; let revision:number|undefined;
  try {
    const result=await lock.query<{locked:boolean}>('SELECT pg_try_advisory_lock(41923012) AS locked'); held=result.rows[0].locked;
    if(!held) return false;
    const scheduled=await lock.query<Schedule>(`SELECT enabled,interval_minutes AS "intervalMinutes",actor_id AS "actorId",revision FROM monet_schedule WHERE id=true AND enabled AND next_run<=now()`);
    if(!scheduled.rowCount) return false;
    const state=scheduled.rows[0]; revision=state.revision;
    const user=await lock.query("SELECT 1 FROM users WHERE id=$1 AND role='ADMIN'",[state.actorId]);
    if(!user.rowCount) return false;
    const before=await lock.query<{ciphertext:string}>("SELECT ciphertext FROM integration_credentials WHERE provider='monet'");
    if(!before.rowCount) return false;
    for(const feed of ['catalogue','purchases'] as const) {
      let more=true;
      for(let page=0;page<10&&more;page++) {
        const {cursor,generation}=await captureFeedState(feed);
        const input=await request(feed,cursor);
        const db=await pool.connect();
        try {
          await db.query('BEGIN');
          await db.query("SELECT pg_advisory_xact_lock(hashtext('dali.household.write'), 0)");
          const current=await db.query<Schedule>('SELECT enabled,interval_minutes AS "intervalMinutes",actor_id AS "actorId",revision FROM monet_schedule WHERE id=true FOR SHARE');
          const credential=await db.query<{ciphertext:string}>("SELECT ciphertext FROM integration_credentials WHERE provider='monet' FOR SHARE");
          const consent=await db.query<{enabled:boolean}>("SELECT enabled FROM privacy_consents WHERE scope='monet' FOR SHARE");
          const admin=await db.query("SELECT 1 FROM users WHERE id=$1 AND role='ADMIN'",[state.actorId]);
          if(!current.rows[0]?.enabled||current.rows[0].revision!==state.revision||!admin.rowCount||!credential.rowCount||credential.rows[0].ciphertext!==before.rows[0].ciphertext||!consent.rows[0]?.enabled) throw new Error('MONET schedule disabled');
          await assertFeedGeneration(db,generation);
          const processed=feed==='catalogue'?await processCataloguePage(db,input,cursor):await processPurchasePage(db,input,cursor);
          await audit(db,state.actorId,`monet.${feed}.scheduled`);
          await db.query('COMMIT'); more=processed.hasMore;
        } catch(e) { await db.query('ROLLBACK'); throw e; } finally { db.release(); }
      }
    }
    await lock.query("UPDATE monet_schedule SET next_run=now()+(interval_minutes * interval '1 minute') WHERE id=true AND revision=$1",[state.revision]);
    return true;
  } catch {
    // Retry after a short bounded delay without storing response or error details.
    if(held && revision!==undefined) await lock.query("UPDATE monet_schedule SET next_run=now()+interval '5 minutes' WHERE id=true AND enabled AND revision=$1 AND next_run<=now()",[revision]).catch(()=>{});
    return false;
  } finally { if(held) await lock.query('SELECT pg_advisory_unlock(41923012)').catch(()=>{}); lock.release(); }
}
