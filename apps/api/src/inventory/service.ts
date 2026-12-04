import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type pg from 'pg';
import { audit, csrf, object, pool, type Request, type User } from '../auth.js';
import { uuid } from '../household/input.js';
import { convertQuantity, type Unit } from '../catalogue/quantity.js';
import { householdUser } from '../household/service.js';
import { batchSafety, validateBatchDates, validateConfidence } from './batch.js';

type Data = Record<string, unknown>;
type Db = pg.Pool | pg.PoolClient;
const units = ['g', 'kg', 'ml', 'l', 'piece'];
const kinds = ['opening','purchase','harvest','gift','waste','correction','consumption','preservation'];
export function text(value: unknown, limit = 500): string {
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u001f]/u.test(value) || !value.trim()) throw new BadRequestException('Invalid text');
  return value.trim();
}
export function choice(value: unknown, options: string[]): string {
  if (typeof value !== 'string' || !options.includes(value)) throw new BadRequestException('Invalid choice');
  return value;
}
export function decimal(value: unknown, signed = false): string {
  if (typeof value !== 'string' || !(signed ? /^-?(?:0|[1-9]\d{0,13})(?:\.\d{1,6})?$/ : /^(?:0|[1-9]\d{0,13})(?:\.\d{1,6})?$/).test(value) || /^-?0(?:\.0+)?$/.test(value)) throw new BadRequestException('Invalid quantity');
  return value;
}
export function date(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))) throw new BadRequestException('Invalid timestamp');
  const parsed = new Date(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)!;
  const calendar = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (calendar.toISOString().slice(0,10) !== match[0]) throw new BadRequestException('Invalid calendar date');
  return parsed.toISOString();
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a],[b]) => a.localeCompare(b)).map(([key,item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  return JSON.stringify(value);
}
export function command(req: Request, path: string, input: unknown, work: (db: pg.PoolClient, actor: User, body: Data) => Promise<unknown>, auditAction?: string) {
  const body = object(input, Object.keys(input && typeof input === 'object' && !Array.isArray(input) ? input : {}));
  const key = text(body.idempotencyKey, 128);
  const hash = createHash('sha256').update(canonical({path,body})).digest('hex');
  return (async () => {
    csrf(req);
    await householdUser(req, 'manage');
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query("SELECT pg_advisory_xact_lock(hashtext('dali.household.write'), 0)");
      const actor = await householdUser(req, 'manage', db);
      const existing = await db.query<{request_hash:string;actor_id:string;response:unknown}>('SELECT request_hash,actor_id,response FROM inventory_commands WHERE key=$1',[key]);
      if (existing.rowCount) {
        if (existing.rows[0].request_hash !== hash || existing.rows[0].actor_id !== actor.id) throw new ConflictException('Idempotency key already used');
        await db.query('COMMIT');
        return existing.rows[0].response;
      }
      const response = await work(db, actor, body);
      await db.query('INSERT INTO inventory_commands (key,actor_id,request_hash,response) VALUES ($1,$2,$3,$4)',[key,actor.id,hash,JSON.stringify(response)]);
      await audit(db,actor.id,auditAction ?? `inventory.${path.split(':')[0]}`);
      await db.query('COMMIT');
      return response;
    } catch (error) {
      await db.query('ROLLBACK');
      if (error instanceof RangeError || error instanceof TypeError) throw new BadRequestException('Invalid inventory input');
      if (error && typeof error === 'object' && 'code' in error && error.code === '23503') throw new BadRequestException('Unknown referenced item');
      throw error;
    } finally { db.release(); }
  })();
}
export async function location(db: Db, value: unknown): Promise<{name:string;type:string}> {
  const name = text(value,120);
  const result = await db.query<{name:string;type:string}>(`SELECT entry->>'name' AS name,entry->>'type' AS type FROM household_settings h CROSS JOIN LATERAL jsonb_array_elements(COALESCE(h.values->'kitchen'->'storage','[]'::jsonb)) entry WHERE entry->>'name'=$1`,[name]);
  if (!result.rowCount) throw new BadRequestException('Unknown storage location');
  return result.rows[0];
}
export async function ingredient(db: Db, idValue: unknown, variantValue: unknown, unitValue: unknown) {
  const ingredientId = uuid(idValue);
  const variantId = variantValue === null ? null : uuid(variantValue);
  const unit = choice(unitValue,units);
  const result = await db.query<{canonical:string}>(`SELECT data->>'canonicalUnit' AS canonical FROM catalogue_ingredients WHERE id=$1 AND merged_into IS NULL`,[ingredientId]);
  if (!result.rowCount) throw new BadRequestException('Unknown ingredient');
  const canonicalUnit = result.rows[0].canonical;
  if (!units.includes(canonicalUnit)) throw new BadRequestException('Unsupported canonical unit');
  if (variantId) {
    const variant = await db.query("SELECT 1 FROM catalogue_variants WHERE id=$1 AND ingredient_id=$2 AND data->>'mappingStatus'='confirmed'",[variantId,ingredientId]);
    if (!variant.rowCount) throw new BadRequestException('Variant is not confirmed for ingredient');
  }
  return {ingredientId,variantId,unit:canonicalUnit, inputUnit:unit};
}
const balanceQuery = `SELECT ingredient_id AS "ingredientId",variant_id AS "variantId",location,unit,
 SUM(delta)::text AS quantity,SUM(reserved_delta)::text AS reserved,(SUM(delta)-SUM(reserved_delta))::text AS available,
 CASE WHEN bool_or(confidence='unknown') THEN 'unknown' WHEN bool_or(confidence='estimated') THEN 'estimated' ELSE 'exact' END AS confidence, array_remove(array_agg(DISTINCT NULLIF(uncertainty,'')),NULL) AS uncertainty
 FROM inventory_events GROUP BY ingredient_id,variant_id,location,unit`;
export async function balances() { return (await pool.query(balanceQuery + ' ORDER BY ingredient_id,location')).rows; }
export async function reservations() { return (await pool.query(`SELECT r.id,r.ingredient_id AS "ingredientId",r.variant_id AS "variantId",r.location,r.unit,r.quantity::text AS quantity,'active' AS status FROM inventory_reservations r LEFT JOIN inventory_reservation_releases x ON x.reservation_id=r.id WHERE x.reservation_id IS NULL ORDER BY r.created_at,r.id`)).rows; }
export function convert(value:string, from:string, to:string): string {
  const negative=value.startsWith('-'), input=negative ? value.slice(1) : value;
  try {
    const result=convertQuantity(input,from as Unit,to as Unit,{precision:6,rounding:'down'});
    const reverse=convertQuantity(result.value,to as Unit,from as Unit,{precision:6,rounding:'down'});
    if (BigInt(reverse.value.replace('.','')) !== BigInt(input.split('.')[0] + (input.split('.')[1] ?? '').padEnd(6,'0'))) throw new Error('inexact');
    decimal(result.value);
    return negative ? `-${result.value}` : result.value;
  } catch { throw new BadRequestException('Unit conversion is incompatible or loses precision'); }
}
export async function events() { return (await pool.query(`SELECT id,command_key AS "commandKey",actor_id AS "actorId",kind,ingredient_id AS "ingredientId",variant_id AS "variantId",location,unit,delta::text AS quantity,reserved_delta::text AS "reservedDelta",confidence,uncertainty,reason,source,compensates_id AS "compensatesId",created_at AS "createdAt" FROM inventory_events ORDER BY created_at,id`)).rows; }
export async function assertStock(db: Db, item: {ingredientId:string;variantId:string|null;location:string;unit:string}, delta: string, reservedDelta = '0') {
  const result = await db.query<{valid:boolean}>(`SELECT COALESCE(SUM(delta),0)+$5::numeric >= 0 AND COALESCE(SUM(reserved_delta),0)+$6::numeric >= 0 AND COALESCE(SUM(delta),0)+$5::numeric >= COALESCE(SUM(reserved_delta),0)+$6::numeric AS valid FROM inventory_events WHERE ingredient_id=$1 AND variant_id IS NOT DISTINCT FROM $2::uuid AND location=$3 AND unit=$4`,[item.ingredientId,item.variantId,item.location,item.unit,delta,reservedDelta]);
  if (!result.rows[0].valid) throw new ConflictException('Insufficient available stock');
}
export async function insertEvent(db: pg.PoolClient, actor: User, key: string, item: {ingredientId:string;variantId:string|null;location:string;unit:string}, data: {kind:string;delta:string;reservedDelta?:string;confidence:string;uncertainty?:string;reason:string;source:string;compensatesId?:string|null}) {
  const id = randomUUID();
  await db.query(`INSERT INTO inventory_events(id,command_key,actor_id,kind,ingredient_id,variant_id,location,unit,delta,reserved_delta,confidence,uncertainty,reason,source,compensates_id,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,clock_timestamp())`,[id,key,actor.id,data.kind,item.ingredientId,item.variantId,item.location,item.unit,data.delta,data.reservedDelta ?? '0',data.confidence,data.uncertainty ?? '',data.reason,data.source,data.compensatesId ?? null]);
  return {id};
}
export function addEvent(req: Request,input: unknown) { return command(req,'event',input,async(db,actor,raw)=>{
  const body=object(raw,['idempotencyKey','kind','ingredientId','variantId','location','unit','quantity','confidence','uncertainty','reason','source','compensatesId']);
  const kind=choice(body.kind,kinds), item={...await ingredient(db,body.ingredientId,body.variantId,body.unit),location:(await location(db,body.location)).name};
  const quantity=convert(decimal(body.quantity,kind==='correction'),item.inputUnit,item.unit);
  const confidence=choice(body.confidence,['exact','estimated','unknown']), reason=text(body.reason), source=text(body.source);
  if (body.uncertainty !== undefined && typeof body.uncertainty !== 'string') throw new BadRequestException('Invalid uncertainty');
  const uncertainty = body.uncertainty ?? '';
  validateConfidence(confidence,uncertainty);
  const delta=['waste','consumption','preservation'].includes(kind) ? `-${quantity}` : quantity;
  let compensatesId: string | null = null;
  if (body.compensatesId !== undefined && body.compensatesId !== null) {
    if (kind !== 'correction') throw new BadRequestException('Only corrections reference a previous event');
    compensatesId=uuid(body.compensatesId);
    const prior=await db.query('SELECT 1 FROM inventory_events WHERE id=$1 AND ingredient_id=$2 AND variant_id IS NOT DISTINCT FROM $3::uuid AND location=$4 AND unit=$5',[compensatesId,item.ingredientId,item.variantId,item.location,item.unit]);
    if (!prior.rowCount) throw new BadRequestException('Unknown correction target');
  }
  await assertStock(db,item,delta);
  return insertEvent(db,actor,String(body.idempotencyKey),item,{kind,delta,confidence,uncertainty,reason,source,compensatesId});
}); }
export function transfer(req:Request,input:unknown) { return command(req,'transfer',input,async(db,actor,raw)=>{
  const b=object(raw,['idempotencyKey','ingredientId','variantId','fromLocation','toLocation','unit','quantity','reason']);
  const base=await ingredient(db,b.ingredientId,b.variantId,b.unit), from=(await location(db,b.fromLocation)).name, to=(await location(db,b.toLocation)).name;
  if(from===to) throw new BadRequestException('Locations must differ');
  const quantity=convert(decimal(b.quantity),base.inputUnit,base.unit), reason=text(b.reason), origin={...base,location:from}, target={...base,location:to};
  await assertStock(db,origin,`-${quantity}`);
  const prior=await db.query<{confidence:string;uncertainty:string[]}>(`${balanceQuery} HAVING ingredient_id=$1 AND variant_id IS NOT DISTINCT FROM $2::uuid AND location=$3 AND unit=$4`,[base.ingredientId,base.variantId,from,base.unit]);
  const confidence=prior.rows[0]?.confidence ?? 'unknown', uncertainty=(prior.rows[0]?.uncertainty ?? []).join('; ');
  const debit=await insertEvent(db,actor,String(b.idempotencyKey),origin,{kind:'transfer',delta:`-${quantity}`,confidence,uncertainty,reason,source:'transfer'});
  const credit=await insertEvent(db,actor,String(b.idempotencyKey),target,{kind:'transfer',delta:quantity,confidence,uncertainty,reason,source:'transfer'});
  return {debitId:debit.id,creditId:credit.id};
}); }
export function reserve(req:Request,input:unknown) { return command(req,'reserve',input,async(db,actor,raw)=>{
  const b=object(raw,['idempotencyKey','ingredientId','variantId','location','unit','quantity','reason']);
  const item={...await ingredient(db,b.ingredientId,b.variantId,b.unit),location:(await location(db,b.location)).name}, quantity=convert(decimal(b.quantity),item.inputUnit,item.unit),reason=text(b.reason), id=randomUUID();
  await assertStock(db,item,'0',quantity);
  await db.query('INSERT INTO inventory_reservations (id,ingredient_id,variant_id,location,unit,quantity,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,item.ingredientId,item.variantId,item.location,item.unit,quantity,actor.id]);
  await insertEvent(db,actor,String(b.idempotencyKey),item,{kind:'reserve',delta:'0',reservedDelta:quantity,confidence:'exact',reason,source:'reservation'});
  return {id};
}); }
export function release(req:Request,rawId:string,input:unknown) { const id=uuid(rawId); return command(req,`release:${id}`,input,async(db,actor,raw)=>{
  const b=object(raw,['idempotencyKey','reason']),reason=text(b.reason);
  const found=await db.query<{ingredient_id:string;variant_id:string|null;location:string;unit:string;quantity:string}>(`SELECT r.ingredient_id,r.variant_id,r.location,r.unit,r.quantity::text FROM inventory_reservations r LEFT JOIN inventory_reservation_releases x ON x.reservation_id=r.id WHERE r.id=$1 AND x.reservation_id IS NULL`,[id]);
  if(!found.rowCount) throw new NotFoundException('Reservation missing or released');
  const r=found.rows[0],item={ingredientId:r.ingredient_id,variantId:r.variant_id,location:r.location,unit:r.unit};
  await assertStock(db,item,'0',`-${r.quantity}`);
  await db.query('INSERT INTO inventory_reservation_releases(reservation_id,actor_id,reason) VALUES($1,$2,$3)',[id,actor.id,reason]);
  await insertEvent(db,actor,String(b.idempotencyKey),item,{kind:'release',delta:'0',reservedDelta:`-${r.quantity}`,confidence:'exact',reason,source:'reservation'});
  return {id};
}); }

interface BatchRow { id:string;name:string;actualYield:string;unit:string;preparedAt:Date;source:string;consumeBy:Date|null;confidence:'exact'|'estimated'|'unknown';uncertainty:string;recipeId:string|null;recipeVersion:number|null; }
async function readBatch(db:Db,id:string) {
  const found=await db.query<BatchRow>(`SELECT id,name,actual_yield::text AS "actualYield",unit,prepared_at AS "preparedAt",source,consume_by AS "consumeBy",confidence,uncertainty,recipe_id AS "recipeId",recipe_version AS "recipeVersion" FROM prepared_batches WHERE id=$1`,[id]);
  if(!found.rowCount) throw new NotFoundException('Batch not found');
  const b=found.rows[0];
  const {rows:locations}=await db.query(`SELECT location,storage_method AS "storageMethod",SUM(delta)::text AS quantity,SUM(reserved_delta)::text AS reserved,(SUM(delta)-SUM(reserved_delta))::text AS available FROM prepared_batch_events WHERE batch_id=$1 GROUP BY location,storage_method ORDER BY location`,[id]);
  const {rows:[total]}=await db.query<{quantity:string;terminal:string|null}>(`SELECT COALESCE(SUM(delta),0)::text AS quantity,(SELECT kind FROM prepared_batch_events WHERE batch_id=$1 AND kind IN ('consume','discard') ORDER BY created_at DESC,id DESC LIMIT 1) AS terminal FROM prepared_batch_events WHERE batch_id=$1`,[id]);
  const preparedAt=b.preparedAt.toISOString(),consumeBy=b.consumeBy?.toISOString() ?? null;
  return {...b,preparedAt,consumeBy,locations,status:/^0(?:\.0+)?$/.test(total.quantity) ? (total.terminal === 'discard' ? 'discarded' : 'consumed') : 'available',safety:batchSafety(preparedAt,consumeBy)};
}
export async function listBatches() { const {rows}=await pool.query<{id:string}>('SELECT id FROM prepared_batches ORDER BY created_at,id'); return Promise.all(rows.map(row=>readBatch(pool,row.id))); }
export async function batchHistory(rawId:string) { const id=uuid(rawId); await readBatch(pool,id); return (await pool.query(`SELECT id,command_key AS "commandKey",batch_id AS "batchId",actor_id AS "actorId",kind,location,storage_method AS "storageMethod",delta::text AS quantity,reserved_delta::text AS "reservedDelta",reason,occurred_at AS "occurredAt",created_at AS "createdAt" FROM prepared_batch_events WHERE batch_id=$1 ORDER BY created_at,id`,[id])).rows; }
export async function batchEvent(db:pg.PoolClient, actor:User, key:string, id:string, kind:string, loc:{name:string;type:string}, delta:string, reservedDelta:string, reason:string, occurredAt:string) {
  await db.query(`INSERT INTO prepared_batch_events(id,command_key,batch_id,actor_id,kind,location,storage_method,delta,reserved_delta,reason,occurred_at,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,clock_timestamp())`,[randomUUID(),key,id,actor.id,kind,loc.name,loc.type,delta,reservedDelta,reason,occurredAt]);
}
export async function checkBatchStock(db:Db,id:string,name:string,delta:string,reservedDelta='0') {
  const {rows:[result]}=await db.query<{valid:boolean}>(`SELECT COALESCE(SUM(delta),0)+$3::numeric >= 0 AND COALESCE(SUM(reserved_delta),0)+$4::numeric >= 0 AND COALESCE(SUM(delta),0)+$3::numeric >= COALESCE(SUM(reserved_delta),0)+$4::numeric AS valid FROM prepared_batch_events WHERE batch_id=$1 AND location=$2`,[id,name,delta,reservedDelta]);
  if(!result.valid) throw new ConflictException('Insufficient batch quantity');
}
export function createBatch(req:Request,input:unknown) { return command(req,'batch.create',input,async(db,actor,raw)=>{
  const b=object(raw,['idempotencyKey','name','actualYield','unit','preparedAt','source','location','storageMethod','consumeBy','confidence','uncertainty','recipeId','recipeVersion']);
  const name=text(b.name,120), amount=decimal(b.actualYield), unit=choice(b.unit,units), preparedAt=date(b.preparedAt), source=text(b.source), loc=await location(db,b.location);
  if(choice(b.storageMethod,['freezer','fridge','pantry','other']) !== loc.type) throw new BadRequestException('Storage method must match location');
  const consumeBy=b.consumeBy === null ? null : date(b.consumeBy), uncertainty=typeof b.uncertainty === 'string' ? b.uncertainty.trim() : b.uncertainty;
  validateBatchDates(preparedAt,consumeBy); validateConfidence(b.confidence,uncertainty);
  const id=randomUUID();
  const recipeId=b.recipeId == null ? null : uuid(b.recipeId);
  const recipeVersion=b.recipeVersion == null ? null : b.recipeVersion;
  if ((recipeId === null) !== (recipeVersion === null) || (recipeVersion !== null && (typeof recipeVersion !== 'number' || !Number.isInteger(recipeVersion) || recipeVersion < 1))) throw new BadRequestException('Invalid recipe version');
  await db.query(`INSERT INTO prepared_batches(id,name,actual_yield,unit,prepared_at,source,consume_by,confidence,uncertainty,actor_id,recipe_id,recipe_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,[id,name,amount,unit,preparedAt,source,consumeBy,b.confidence,uncertainty,actor.id,recipeId,recipeVersion]);
  await batchEvent(db,actor,String(b.idempotencyKey),id,'create',loc,amount,'0','Initial yield',preparedAt);
  return readBatch(db,id);
}); }
export function operateBatch(req:Request,rawId:string,input:unknown) { const id=uuid(rawId); return command(req,`batch.operation:${id}`,input,async(db,actor,raw)=>{
  const b=object(raw,['idempotencyKey','kind','fromLocation','toLocation','quantity','reason','occurredAt']);
  const batch=await readBatch(db,id),kind=choice(b.kind,['transfer','consume','discard','reserve','release']),from=await location(db,b.fromLocation),quantity=decimal(b.quantity),reason=text(b.reason),occurredAt=b.occurredAt === undefined ? new Date().toISOString() : date(b.occurredAt);
  if(Date.parse(occurredAt)<Date.parse(batch.preparedAt) || Date.parse(occurredAt)>Date.now()) throw new BadRequestException('Invalid operation timestamp');
  let delta='0',reserved='0';
  if(['transfer','consume','discard'].includes(kind)) delta=`-${quantity}`;
  if(kind==='reserve') reserved=quantity;
  if(kind==='release') {
    // Generic releases may only use the unbound portion of reserved stock. Active
    // preparation reservations are released through their own identity-bearing path.
    const result=await db.query<{valid:boolean}>(`SELECT COALESCE((SELECT SUM(reserved_delta) FROM prepared_batch_events WHERE batch_id=$1 AND location=$2),0) - COALESCE((SELECT SUM(r.quantity) FROM preparation_batch_reservations r LEFT JOIN preparation_batch_reservation_releases x ON x.reservation_id=r.id WHERE r.batch_id=$1 AND r.location=$2 AND x.reservation_id IS NULL),0) >= $3::numeric AS valid`,[id,from.name,quantity]);
    if(!result.rows[0].valid) throw new ConflictException('Reserved for a preparation dependency');
    reserved=`-${quantity}`;
  }
  await checkBatchStock(db,id,from.name,delta,reserved);
  if(kind==='transfer') {
    const to=await location(db,b.toLocation);
    if(from.name===to.name) throw new BadRequestException('Locations must differ');
    await batchEvent(db,actor,String(b.idempotencyKey),id,kind,to,quantity,'0',reason,occurredAt);
  } else if (b.toLocation !== undefined && b.toLocation !== null) throw new BadRequestException('Unexpected destination');
  await batchEvent(db,actor,String(b.idempotencyKey),id,kind,from,delta,reserved,reason,occurredAt);
  return readBatch(db,id);
}); }
export async function balanceOptions() { return (await pool.query(`SELECT entry->>'name' AS name,entry->>'type' AS type FROM household_settings h CROSS JOIN LATERAL jsonb_array_elements(COALESCE(h.values->'kitchen'->'storage','[]'::jsonb)) entry ORDER BY entry->>'name'`)).rows; }
