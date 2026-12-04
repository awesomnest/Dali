import { BadRequestException, ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { object, pool, type Request } from '../auth.js';
import { uuid } from '../household/input.js';
import { stockBalances } from './stock-balances.js';
import { assertStock, choice, command, convert, decimal, ingredient, insertEvent, location } from '../inventory/service.js';

/** Stock variants are independent ledger groups and retain their own responses. */
export async function listExceptions(){
 const [stock,responses]=await Promise.all([stockBalances(),pool.query(`SELECT ingredient_id AS "ingredientId",variant_id AS "variantId",location,unit,revision,status FROM stock_check_responses`)]);
 const rows=stock.map(item=>{const response=responses.rows.find(r=>r.ingredientId===item.ingredientId&&r.variantId===item.variantId&&r.location===item.location&&r.unit===item.unit);return {...item,revision:response?.revision??0,status:response?.status??null};}).filter(item=>item.confidence!=='exact'||Number(item.available)<=0||['low','empty','postpone'].includes(item.status));
 const result={rows};
 const settings=await pool.query(`SELECT "values" FROM household_settings WHERE household_id=1`); const values=settings.rows[0]?.values; const staples=values?.purchasing?.staples ?? []; const storage=values?.kitchen?.storage ?? []; const pantry=storage.find((x:{type:string})=>x.type==='pantry');
 if(pantry && Array.isArray(staples)) {const catalogue=await pool.query(`SELECT id,data FROM catalogue_ingredients WHERE merged_into IS NULL`); for(const staple of staples) {const match=catalogue.rows.find(x=>[x.data.nameEn,x.data.nameSk,...(x.data.aliasesEn??[]),...(x.data.aliasesSk??[])].some((n:unknown)=>typeof n==='string'&&n.toLowerCase()===String(staple.name).toLowerCase()));if(!match||match.data.canonicalUnit!==staple.unit)continue;const existing=result.rows.find(x=>x.ingredientId===match.id&&x.variantId===null&&x.location===pantry.name&&x.unit===staple.unit);if(!existing){const all=await pool.query(`SELECT COALESCE(SUM(delta-reserved_delta),0)::text AS available FROM inventory_events WHERE ingredient_id=$1 AND location=$2 AND unit=$3`,[match.id,pantry.name,staple.unit]);const low=await pool.query('SELECT $1::numeric < $2::numeric AS low',[all.rows[0].available,staple.minimum]);if(low.rows[0].low){const response=await pool.query(`SELECT revision,status FROM stock_check_responses WHERE ingredient_id=$1 AND variant_id IS NULL AND location=$2 AND unit=$3`,[match.id,pantry.name,staple.unit]);result.rows.push({ingredientId:match.id,variantId:null,location:pantry.name,unit:staple.unit,quantity:all.rows[0].available,confidence:'unknown',revision:response.rows[0]?.revision??0,status:response.rows[0]?.status??null});}}}}
 return {items:result.rows};
}
export function respond(req:Request,input:unknown){return command(req,'stock-check.respond',input,async(db,actor,raw)=>{
 const b=object(raw,['idempotencyKey','ingredientId','variantId','location','unit','revision','status','quantity']);
 const id=uuid(b.ingredientId),variantId=b.variantId==null?null:uuid(b.variantId),place=(await location(db,b.location)).name,base=await ingredient(db,id,variantId,b.unit),unit=base.unit;
 if(base.inputUnit!==unit)throw new BadRequestException('Use canonical unit');
 if(!Number.isInteger(b.revision)||(b.revision as number)<0)throw new BadRequestException('Invalid revision');
 const status=choice(b.status,['sufficient','low','empty','exact','skip','postpone']);
 if((status==='exact') !== (b.quantity!==undefined))throw new BadRequestException('Exact response requires quantity');
 const old=await db.query('SELECT revision FROM stock_check_responses WHERE ingredient_id=$1 AND variant_id IS NOT DISTINCT FROM $2::uuid AND location=$3 AND unit=$4 FOR UPDATE',[id,variantId,place,unit]);
 if((old.rows[0]?.revision??0)!==b.revision)throw new ConflictException('Stock check changed');
 const current=await db.query<{quantity:string}>(`SELECT COALESCE(SUM(delta),0)::text AS quantity FROM inventory_events WHERE ingredient_id=$1 AND variant_id IS NOT DISTINCT FROM $2::uuid AND location=$3 AND unit=$4`,[id,variantId,place,unit]);
 let quantity=current.rows[0].quantity;
 if(status==='exact'||status==='empty'){
  const desired=status==='empty'?'0':convert(decimal(b.quantity),unit,unit);
  const computed=await db.query<{delta:string}>('SELECT ($1::numeric-$2::numeric)::text AS delta',[desired,quantity]); const delta=computed.rows[0].delta;
  const item={ingredientId:id,variantId,location:place,unit};await assertStock(db,item,delta);
  await insertEvent(db,actor,String(b.idempotencyKey),item,{kind:'correction',delta,confidence:'exact',uncertainty:'',reason:'Stock check',source:'stock-check'});quantity=desired;
 }
 if(status==='low'||status==='sufficient'){const item={ingredientId:id,variantId,location:place,unit};await insertEvent(db,actor,String(b.idempotencyKey),item,{kind:'correction',delta:'0',confidence:'estimated',uncertainty:`Stock reported ${status}; quantity unverified`,reason:'Stock check',source:'stock-check'});}
 const revision=(b.revision as number)+1;
 await db.query(`INSERT INTO stock_check_responses(id,ingredient_id,variant_id,location,unit,status,revision,actor_id,metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(ingredient_id,variant_id,location,unit) DO UPDATE SET status=EXCLUDED.status,revision=EXCLUDED.revision,actor_id=EXCLUDED.actor_id,metadata=EXCLUDED.metadata,updated_at=now()`,[randomUUID(),id,variantId,place,unit,status,revision,actor.id,JSON.stringify({quantity})]);
 return {ingredientId:id,variantId,location:place,unit,quantity,revision,status};
});}
