import { ConflictException } from '@nestjs/common';
import type pg from 'pg';
import { pool } from '../auth.js';

type Db = pg.PoolClient;
export type FeedState = {cursor:string|null;generation:number};
/** Capture both under one PostgreSQL statement snapshot, before fetching a page. */
export async function captureFeedState(feed:'purchases'|'catalogue'):Promise<FeedState> {
  const result=await pool.query<FeedState>('SELECT c.cursor,s.generation FROM monet_recovery_state s LEFT JOIN monet_sync_cursors c ON c.feed=$1 WHERE s.id=true',[feed]);
  if (!result.rowCount) throw new ConflictException('MONET recovery state unavailable');
  return result.rows[0];
}
/** Caller must already hold the household write lock. Reject pages fetched before a reset. */
export async function assertFeedGeneration(db:Db, expected:number):Promise<void> {
  const result=await db.query<{generation:number}>('SELECT generation FROM monet_recovery_state WHERE id=true FOR UPDATE');
  if (!result.rowCount || result.rows[0].generation!==expected) throw new ConflictException('MONET sync was restarted; retry the page');
}
/** Preserve all locally owned history; only reset cursors and require revalidation. */
export async function restartFeeds(db:Db):Promise<{ok:true}> {
  const updated=await db.query('UPDATE monet_recovery_state SET generation=generation+1 WHERE id=true');
  if (!updated.rowCount) throw new ConflictException('MONET recovery state unavailable');
  await db.query('DELETE FROM monet_sync_cursors WHERE feed IN ($1,$2)',['purchases','catalogue']);
  await db.query('UPDATE monet_purchase_reviews SET recovery_pending=true');
  await db.query('UPDATE monet_catalogue_products SET recovery_pending=true');
  return {ok:true};
}
