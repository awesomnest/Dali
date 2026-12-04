import { BadRequestException, ConflictException } from '@nestjs/common';
import type pg from 'pg';
import { randomUUID } from 'node:crypto';
import { object, pool, type User } from '../auth.js';
import { uuid } from '../household/input.js';
import { convertQuantity, type Unit } from '../catalogue/quantity.js';

type Db = pg.PoolClient;
type Purchase = {lineId:string;lineVersion:number;updatedAt:string;deleted:boolean;receiptId?:string;productId?:string;variantId?:string|null;classification?:'food';quantity?:string;unit?:'KG'|'L'|'PIECE'|null;merchantId?:string|null;merchantLabel?:string|null;purchaseDate?:string};
function purchase(value:unknown):Purchase {
  const row=object(value,['lineId','lineVersion','updatedAt','deleted','receiptId','productId','variantId','classification','quantity','unit','merchantId','merchantLabel','purchaseDate']);
  const lineId=uuid(row.lineId);
  if (typeof row.updatedAt!=='string' || row.updatedAt.length>40 || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(row.updatedAt) || !Number.isFinite(Date.parse(row.updatedAt))) throw new BadRequestException('Invalid feed timestamp');
  if (typeof row.lineVersion!=='number' || !Number.isSafeInteger(row.lineVersion) || row.lineVersion<1 || typeof row.deleted!=='boolean') throw new BadRequestException('Invalid purchase version');
  const base={lineId,lineVersion:row.lineVersion,updatedAt:row.updatedAt,deleted:row.deleted};
  if (row.deleted) { if (Object.keys(row).length!==4) throw new BadRequestException('Invalid tombstone'); return base; }
  if (row.classification!=='food' || typeof row.quantity!=='string' || !/^(?:0|[1-9]\d{0,13})(?:\.\d{1,6})?$/.test(row.quantity) || /^0(?:\.0+)?$/.test(row.quantity) || !['KG','L','PIECE',null].includes(row.unit as string|null)) throw new BadRequestException('Invalid food line');
  if (typeof row.purchaseDate!=='string' || !/^\d{4}-\d\d-\d\d$/.test(row.purchaseDate) || !Number.isFinite(Date.parse(row.purchaseDate)) || new Date(row.purchaseDate).toISOString().slice(0,10)!==row.purchaseDate) throw new BadRequestException('Invalid date');
  if (row.merchantLabel!==null && (typeof row.merchantLabel!=='string' || row.merchantLabel.length>200 || /[\u0000-\u001f]/.test(row.merchantLabel))) throw new BadRequestException('Invalid merchant');
  return {...base,receiptId:uuid(row.receiptId),productId:uuid(row.productId),variantId:row.variantId===null?null:uuid(row.variantId),classification:'food',quantity:row.quantity,unit:row.unit as Purchase['unit'],merchantId:row.merchantId===null?null:uuid(row.merchantId),merchantLabel:row.merchantLabel as string|null,purchaseDate:row.purchaseDate};
}
export function parsePurchasePage(input:unknown):{items:Purchase[];nextCursor:string;hasMore:boolean} {
  const body=object(input,['items','snapshotWatermark','nextCursor','hasMore']);
  if (!Array.isArray(body.items) || body.items.length>100 || typeof body.nextCursor!=='string' || !body.nextCursor.length || body.nextCursor.length>512 || typeof body.snapshotWatermark!=='string' || !body.snapshotWatermark.length || body.snapshotWatermark.length>512 || typeof body.hasMore!=='boolean') throw new BadRequestException('Invalid purchase page');
  return {items:body.items.map(purchase),nextCursor:body.nextCursor,hasMore:body.hasMore};
}
export async function getPurchaseCursor():Promise<string|null> { return (await pool.query<{cursor:string}>("SELECT cursor FROM monet_sync_cursors WHERE feed='purchases'")).rows[0]?.cursor ?? null; }
/** Caller must own a transaction and household write lock. Cursor is committed with all rows. */
export async function processPurchasePage(db:Db,input:unknown,expectedCursor:string|null):Promise<{count:number;hasMore:boolean}> {
  const page=parsePurchasePage(input);
  const current=(await db.query<{cursor:string}>("SELECT cursor FROM monet_sync_cursors WHERE feed='purchases' FOR UPDATE")).rows[0]?.cursor ?? null;
  if (current!==expectedCursor) throw new ConflictException('Purchase cursor changed');
  for (const item of page.items) {
    const existing=await db.query<{line_version:number;data:unknown}>('SELECT line_version,data FROM monet_purchase_reviews WHERE line_id=$1 FOR UPDATE',[item.lineId]);
    if (existing.rowCount && existing.rows[0].line_version>item.lineVersion) continue;
    if (existing.rowCount && existing.rows[0].line_version===item.lineVersion) {
      const same=await db.query<{same:boolean}>('SELECT $1::jsonb=$2::jsonb AS same',[JSON.stringify(existing.rows[0].data),JSON.stringify(item)]);
      if (!same.rows[0].same) throw new ConflictException('Purchase version reused with different content');
      await db.query('UPDATE monet_purchase_reviews SET recovery_pending=false WHERE line_id=$1',[item.lineId]);
      continue;
    }
    await db.query(`INSERT INTO monet_purchase_reviews(line_id,line_version,updated_at,data) VALUES($1,$2,$3,$4) ON CONFLICT(line_id) DO UPDATE SET line_version=EXCLUDED.line_version,updated_at=EXCLUDED.updated_at,data=EXCLUDED.data,recovery_pending=false`,[item.lineId,item.lineVersion,item.updatedAt,JSON.stringify(item)]);
  }
  await db.query("INSERT INTO monet_sync_cursors(feed,cursor) VALUES('purchases',$1) ON CONFLICT(feed) DO UPDATE SET cursor=EXCLUDED.cursor,updated_at=now()",[page.nextCursor]);
  return {count:page.items.length,hasMore:page.hasMore};
}
export async function purchaseReviews() {
  return (await pool.query(`SELECT line_id AS "lineId",line_version AS version,data->>'productId' AS "productId",data->>'variantId' AS "variantId",data->>'quantity' AS quantity,data->>'unit' AS unit,data->>'purchaseDate' AS "purchaseDate",data->>'merchantLabel' AS "merchantLabel",data->>'deleted' AS deleted,(SELECT c.ingredient_id FROM monet_catalogue_products c WHERE c.product_id=(r.data->>'productId')::uuid AND c.data->>'deleted'='false' AND NOT c.recovery_pending) AS "suggestedIngredientId",recovery_pending AS "recoveryPending",CASE WHEN recovery_pending THEN 'recovery-unverified' WHEN applied_version IS NULL THEN 'unmapped' WHEN data->>'deleted'='true' THEN 'deleted' ELSE 'corrected' END AS reason FROM monet_purchase_reviews r WHERE (recovery_pending OR applied_version IS DISTINCT FROM line_version) AND NOT (NOT recovery_pending AND applied_version IS NULL AND data->>'deleted'='true') ORDER BY updated_at,line_id`)).rows;
}
export async function confirmPurchase(db:Db,actor:User,lineId:string,input:unknown) {
  const body=object(input,['ingredientId','variantId','location']);
  const ingredientId=uuid(body.ingredientId),variantId=body.variantId===null?null:uuid(body.variantId);
  if (typeof body.location!=='string' || !body.location.trim() || body.location.length>120) throw new BadRequestException('Invalid location');
  const rows=await db.query<{line_version:number;data:Purchase;recovery_pending:boolean;applied_version:number|null;applied_ingredient_id:string|null;applied_variant_id:string|null;applied_location:string|null;applied_unit:string|null;applied_quantity:string|null;last_event_id:string|null}>('SELECT * FROM monet_purchase_reviews WHERE line_id=$1 FOR UPDATE',[uuid(lineId)]);
  if (!rows.rowCount) throw new BadRequestException('Unknown purchase');
  const r=rows.rows[0], d=r.data;
  if (r.recovery_pending) throw new ConflictException('Purchase has not been revalidated after recovery');
  if (r.applied_version===r.line_version) return {status:'already-applied'};
  if (r.applied_version!==null && (r.applied_ingredient_id!==ingredientId || r.applied_variant_id!==variantId || r.applied_location!==body.location)) throw new ConflictException('Correction must preserve the original stock mapping');
  if (d.deleted && r.applied_version===null) throw new BadRequestException('Unlinked deletion');
  const found=await db.query<{unit:string}>("SELECT data->>'canonicalUnit' AS unit FROM catalogue_ingredients WHERE id=$1 AND merged_into IS NULL",[ingredientId]);
  if (!found.rowCount) throw new BadRequestException('Unknown ingredient');
  if (variantId && !(await db.query("SELECT 1 FROM catalogue_variants WHERE id=$1 AND ingredient_id=$2 AND data->>'mappingStatus'='confirmed'",[variantId,ingredientId])).rowCount) throw new BadRequestException('Unconfirmed variant');
  if (!(await db.query("SELECT 1 FROM household_settings h CROSS JOIN LATERAL jsonb_array_elements(COALESCE(h.values->'kitchen'->'storage','[]'::jsonb)) entry WHERE entry->>'name'=$1",[body.location])).rowCount) throw new BadRequestException('Unknown location');
  const unit=found.rows[0].unit as Unit;
  if (r.applied_unit && r.applied_unit!==unit) throw new ConflictException('Stock unit changed');
  let quantity='0';
  if (!d.deleted) {
    const source=({KG:'kg',L:'l',PIECE:'piece'} as const)[d.unit as 'KG'|'L'|'PIECE'];
    if (!source || !d.quantity) throw new BadRequestException('Ambiguous unit requires review');
    try { const result=convertQuantity(d.quantity,source,unit,{precision:6,rounding:'down'}); const reverse=convertQuantity(result.value,unit,source,{precision:6,rounding:'down'}); const normalized=(v:string) => {const [w,f='']=v.split('.');return BigInt(w)*1000000n+BigInt(f.padEnd(6,'0'));}; if (normalized(reverse.value)!==normalized(d.quantity)) throw new Error('inexact'); quantity=result.value; } catch { throw new BadRequestException('Quantity conversion requires review'); }
  }
  const delta=(await db.query<{delta:string}>('SELECT ($1::numeric-COALESCE($2::numeric,0))::text AS delta',[quantity,r.applied_quantity])).rows[0].delta;
  const safe=await db.query<{ok:boolean}>(`SELECT COALESCE(SUM(delta),0)+$5::numeric>=COALESCE(SUM(reserved_delta),0) AS ok FROM inventory_events WHERE ingredient_id=$1 AND variant_id IS NOT DISTINCT FROM $2::uuid AND location=$3 AND unit=$4`,[ingredientId,variantId,body.location,unit,delta]);
  if (!safe.rows[0].ok) throw new ConflictException('Insufficient available stock for correction');
  let eventId=r.last_event_id;
  if (!/^-?0(?:\.0+)?$/.test(delta)) {
    eventId=randomUUID();
    await db.query(`INSERT INTO inventory_events(id,command_key,actor_id,kind,ingredient_id,variant_id,location,unit,delta,reserved_delta,confidence,uncertainty,reason,source,compensates_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,0,'exact','',$10,'monet',$11)`,[eventId,`monet:${lineId}:${r.line_version}`,actor.id,r.applied_version===null?'purchase':'correction',ingredientId,variantId,body.location,unit,delta,d.deleted?'MONET deletion':r.applied_version===null?'MONET purchase':'MONET correction',r.last_event_id]);
  }
  await db.query('UPDATE monet_purchase_reviews SET applied_version=$2,applied_ingredient_id=$3,applied_variant_id=$4,applied_location=$5,applied_unit=$6,applied_quantity=$7,last_event_id=$8 WHERE line_id=$1',[lineId,r.line_version,ingredientId,variantId,body.location,unit,quantity,eventId]);
  return {status:'applied',eventId};
}

/** Exact units only; a missing unit or loss of precision requires separate review. */
function purchaseQuantity(data:Purchase, unit:string): string {
  const source=({KG:'kg',L:'l',PIECE:'piece'} as const)[data.unit as 'KG'|'L'|'PIECE'];
  if (!source || !data.quantity || data.deleted) throw new BadRequestException('Purchase quantity requires review');
  try {
    const result=convertQuantity(data.quantity,source,unit as Unit,{precision:6,rounding:'down'});
    const reverse=convertQuantity(result.value,unit as Unit,source,{precision:6,rounding:'down'});
    const normalize=(value:string)=>{const [w,f='']=value.split('.');return BigInt(w)*1_000_000n+BigInt(f.padEnd(6,'0'));};
    if(normalize(reverse.value)!==normalize(data.quantity)) throw new Error('inexact');
    return result.value;
  } catch {throw new BadRequestException('Purchase quantity requires review');}
}

/** The existing ledger has no merchant/date/product linkage: candidates require an adult decision. */
export async function localPurchaseCandidates(lineId:string) {
  const found=await pool.query<{data:Purchase}>('SELECT data FROM monet_purchase_reviews WHERE line_id=$1 AND NOT recovery_pending',[uuid(lineId)]);
  if (!found.rowCount || found.rows[0].data.deleted) throw new BadRequestException('Unknown purchase');
  const data=found.rows[0].data;
  const candidates=await pool.query<{id:string;ingredientId:string;variantId:string|null;location:string;unit:string;quantity:string;reason:string;createdAt:Date}>(`
    SELECT e.id,e.ingredient_id AS "ingredientId",e.variant_id AS "variantId",e.location,e.unit,e.delta::text AS quantity,e.reason,e.created_at AS "createdAt"
    FROM inventory_events e LEFT JOIN monet_purchase_links l ON l.local_event_id=e.id
    WHERE e.kind='purchase' AND e.source<>'monet' AND e.delta>0 AND e.confidence='exact' AND l.local_event_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM inventory_events correction WHERE correction.compensates_id=e.id)
    ORDER BY e.created_at DESC,e.id DESC LIMIT 200`);
  return candidates.rows.filter(row=>{try {const quantity=purchaseQuantity(data,row.unit);return Number.isFinite(Number(quantity)) && BigInt(quantity.replace('.',''))===BigInt(row.quantity.replace('.',''));}catch{return false;}});
}

/** Caller holds household write lock. One local purchase may be linked to only one external line. */
export async function linkLocalPurchase(db:Db,actor:User,lineIdValue:string,input:unknown) {
  const body=object(input,['eventId','confirmed']);
  if (body.confirmed!==true) throw new BadRequestException('Explicit confirmation required');
  const lineId=uuid(lineIdValue),eventId=uuid(body.eventId);
  const line=await db.query<{line_version:number;data:Purchase;recovery_pending:boolean;applied_version:number|null;applied_ingredient_id:string|null;applied_variant_id:string|null;applied_location:string|null;applied_unit:string|null;applied_quantity:string|null;last_event_id:string|null}>('SELECT * FROM monet_purchase_reviews WHERE line_id=$1 FOR UPDATE',[lineId]);
  if(!line.rowCount) throw new BadRequestException('Unknown purchase');
  const prior=await db.query<{local_event_id:string}>('SELECT local_event_id FROM monet_purchase_links WHERE line_id=$1',[lineId]);
  if(prior.rowCount) { if(prior.rows[0].local_event_id===eventId) return {status:'already-linked'}; throw new ConflictException('Purchase already linked'); }
  const r=line.rows[0]; if(r.recovery_pending) throw new ConflictException('Purchase must be revalidated after recovery'); if(r.data.deleted) throw new BadRequestException('Deleted purchase cannot be linked');
  if(r.applied_version!==null && r.applied_version!==r.line_version) throw new ConflictException('Review the pending correction first');
  const event=await db.query<{id:string;ingredient_id:string;variant_id:string|null;location:string;unit:string;delta:string;kind:string;source:string;confidence:string}>('SELECT id,ingredient_id,variant_id,location,unit,delta::text,kind,source,confidence FROM inventory_events WHERE id=$1 FOR SHARE',[eventId]);
  if(!event.rowCount) throw new BadRequestException('Unknown local purchase');
  const e=event.rows[0]; if(e.kind!=='purchase'||e.source==='monet'||e.confidence!=='exact'||Number(e.delta)<=0) throw new BadRequestException('An exact local purchase is required');
  if((await db.query('SELECT 1 FROM monet_purchase_links WHERE local_event_id=$1',[eventId])).rowCount) throw new ConflictException('Local purchase already linked');
  if((await db.query('SELECT 1 FROM inventory_events WHERE compensates_id=$1',[eventId])).rowCount) throw new ConflictException('Corrected local purchase requires manual review');
  const quantity=purchaseQuantity(r.data,e.unit);
  const equal=await db.query<{same:boolean}>('SELECT $1::numeric=$2::numeric AS same',[quantity,e.delta]);
  if(!equal.rows[0].same) throw new ConflictException('Purchase quantities differ');
  if(r.applied_version!==null) {
    if(r.applied_ingredient_id!==e.ingredient_id||r.applied_variant_id!==e.variant_id||r.applied_location!==e.location||r.applied_unit!==e.unit) throw new ConflictException('Purchase stock mappings differ');
    const matches=await db.query<{same:boolean}>('SELECT $1::numeric=$2::numeric AS same',[r.applied_quantity,e.delta]); if(!matches.rows[0].same) throw new ConflictException('Purchase quantities differ');
    const safe=await db.query<{ok:boolean}>(`SELECT COALESCE(SUM(delta),0)-$5::numeric>=COALESCE(SUM(reserved_delta),0) AS ok FROM inventory_events WHERE ingredient_id=$1 AND variant_id IS NOT DISTINCT FROM $2::uuid AND location=$3 AND unit=$4`,[e.ingredient_id,e.variant_id,e.location,e.unit,e.delta]);
    if(!safe.rows[0].ok) throw new ConflictException('Insufficient available stock to remove duplicate');
    await db.query(`INSERT INTO inventory_events(id,command_key,actor_id,kind,ingredient_id,variant_id,location,unit,delta,reserved_delta,confidence,uncertainty,reason,source,compensates_id) VALUES($1,$2,$3,'correction',$4,$5,$6,$7,-$8::numeric,0,'exact','','Reconcile duplicate purchase','monet',$9)`,[randomUUID(),`monet-link:${lineId}`,actor.id,e.ingredient_id,e.variant_id,e.location,e.unit,e.delta,r.last_event_id]);
  }
  await db.query('INSERT INTO monet_purchase_links(line_id,local_event_id,actor_id) VALUES ($1,$2,$3)',[lineId,eventId,actor.id]);
  await db.query('UPDATE monet_purchase_reviews SET applied_version=$2,applied_ingredient_id=$3,applied_variant_id=$4,applied_location=$5,applied_unit=$6,applied_quantity=$7,last_event_id=$8 WHERE line_id=$1',[lineId,r.line_version,e.ingredient_id,e.variant_id,e.location,e.unit,e.delta,eventId]);
  return {status:'linked'};
}
