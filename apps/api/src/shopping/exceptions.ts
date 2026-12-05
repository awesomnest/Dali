import { BadRequestException, ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { object, pool, type Request } from '../auth.js';
import { uuid } from '../household/input.js';
import { stockBalances } from './stock-balances.js';
import { assertStock, choice, command, convert, decimal, ingredient, insertEvent, location } from '../inventory/service.js';

/** The checklist considers current approved plans, open lists, and configured staples. */
async function context(){
 const [plans,lists,settings,catalogue]=await Promise.all([
  pool.query(`SELECT p.id,p.current_revision AS revision,r.data FROM meal_plans p JOIN meal_plan_revisions r ON r.plan_id=p.id AND r.revision=p.current_revision WHERE p.approved_revision=p.current_revision AND r.data->>'endDate'>=current_date::text`),
  pool.query(`SELECT id,revision,items FROM shopping_lists`),pool.query(`SELECT "values" FROM household_settings WHERE household_id=1`),pool.query(`SELECT id,data FROM catalogue_ingredients WHERE merged_into IS NULL`)]);
 const ids=new Set<string>(); const refs=new Map<string,number>();
 for(const row of plans.rows)for(const meal of row.data.meals??[])if(meal.recipeId&&meal.recipeVersion)refs.set(meal.recipeId,meal.recipeVersion);
 for(const [id,version] of refs){const recipe=await pool.query('SELECT data FROM recipe_versions WHERE recipe_id=$1 AND version=$2',[id,version]);for(const line of recipe.rows[0]?.data?.ingredients??[])if(typeof line.ingredientId==='string')ids.add(line.ingredientId);}
 for(const row of lists.rows)for(const item of row.items??[])if(!item.checked&&typeof item.ingredientId==='string')ids.add(item.ingredientId);
 const values=settings.rows[0]?.values;const staples=values?.purchasing?.staples??[];const storage=values?.kitchen?.storage??[];const pantry=storage.find((x:{type:string})=>x.type==='pantry');
 const required:{ingredientId:string;location:string;unit:string;minimum:string}[]=[];
 for(const staple of Array.isArray(staples)?staples:[]){const match=catalogue.rows.find(x=>[x.data.nameEn,x.data.nameSk,...(x.data.aliasesEn??[]),...(x.data.aliasesSk??[])].some((n:unknown)=>typeof n==='string'&&n.toLowerCase()===String(staple.name).toLowerCase()));if(!match)continue;ids.add(match.id);if(pantry&&match.data.canonicalUnit===staple.unit)required.push({ingredientId:match.id,location:pantry.name,unit:staple.unit,minimum:staple.minimum});}
 const token=JSON.stringify({plans:plans.rows.map(x=>[x.id,x.revision]).sort(),lists:lists.rows.map(x=>[x.id,x.revision]).sort(),staples});return {ids,required,token};
}
export async function listExceptions(includeDeferred=false){
 const [stock,responseResult,scope]=await Promise.all([stockBalances(),pool.query(`SELECT ingredient_id AS "ingredientId",variant_id AS "variantId",location,unit,revision,status,metadata,updated_at AS "updatedAt" FROM stock_check_responses`),context()]);
 const find=(item:{ingredientId:string;variantId:string|null;location:string;unit:string})=>responseResult.rows.find(r=>r.ingredientId===item.ingredientId&&r.variantId===item.variantId&&r.location===item.location&&r.unit===item.unit);
 const isDeferred=async(item:{ingredientId:string;variantId:string|null;location:string;unit:string})=>{const r=find(item);if(!r||!['skip','postpone'].includes(r.status)||r.metadata?.context!==scope.token)return false;const changed=await pool.query('SELECT 1 FROM inventory_events WHERE ingredient_id=$1 AND variant_id IS NOT DISTINCT FROM $2::uuid AND location=$3 AND unit=$4 AND created_at>$5 LIMIT 1',[item.ingredientId,item.variantId,item.location,item.unit,r.updatedAt]);return !changed.rowCount;};
 const items=[];for(const item of stock){if(!scope.ids.has(item.ingredientId))continue;const response=find(item);if(!(item.confidence!=='exact'||Number(item.available)<=0||['low','empty','postpone'].includes(response?.status)))continue;const deferred=await isDeferred(item);if(deferred&&!includeDeferred)continue;items.push({...item,revision:response?.revision??0,status:response?.status??null,deferred});}
 for(const staple of scope.required){const matching=stock.filter(x=>x.ingredientId===staple.ingredientId&&x.location===staple.location&&x.unit===staple.unit);const all=await pool.query('SELECT COALESCE(SUM(delta-reserved_delta),0)::text AS available FROM inventory_events WHERE ingredient_id=$1 AND location=$2 AND unit=$3',[staple.ingredientId,staple.location,staple.unit]);const low=await pool.query('SELECT $1::numeric < $2::numeric AS low',[all.rows[0].available,staple.minimum]);if(!low.rows[0].low||items.some(x=>x.ingredientId===staple.ingredientId&&x.location===staple.location&&x.unit===staple.unit))continue;const item={ingredientId:staple.ingredientId,variantId:null,location:staple.location,unit:staple.unit};const response=find(item),deferred=await isDeferred(item);if(deferred&&!includeDeferred)continue;items.push({...item,quantity:matching.find(x=>x.variantId===null)?.quantity??'0',available:all.rows[0].available,confidence:'unknown',revision:response?.revision??0,status:response?.status??null,deferred});}
 return {items};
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
  const desired=status==='empty'||(typeof b.quantity==='string'&&/^0(?:\.0{1,6})?$/.test(b.quantity))?'0':convert(decimal(b.quantity),unit,unit);
  const computed=await db.query<{delta:string}>('SELECT ($1::numeric-$2::numeric)::text AS delta',[desired,quantity]); const delta=computed.rows[0].delta;
  const item={ingredientId:id,variantId,location:place,unit};await assertStock(db,item,delta);
  await insertEvent(db,actor,String(b.idempotencyKey),item,{kind:'correction',delta,confidence:'exact',uncertainty:'',reason:'Stock check',source:'stock-check'});quantity=desired;
 }
 if(status==='low'||status==='sufficient'){const item={ingredientId:id,variantId,location:place,unit};await insertEvent(db,actor,String(b.idempotencyKey),item,{kind:'correction',delta:'0',confidence:'estimated',uncertainty:`Stock reported ${status}; quantity unverified`,reason:'Stock check',source:'stock-check'});}
 const scope=await context();const revision=(b.revision as number)+1;
 await db.query(`INSERT INTO stock_check_responses(id,ingredient_id,variant_id,location,unit,status,revision,actor_id,metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(ingredient_id,variant_id,location,unit) DO UPDATE SET status=EXCLUDED.status,revision=EXCLUDED.revision,actor_id=EXCLUDED.actor_id,metadata=EXCLUDED.metadata,updated_at=now()`,[randomUUID(),id,variantId,place,unit,status,revision,actor.id,JSON.stringify({quantity,context:scope.token})]);
 return {ingredientId:id,variantId,location:place,unit,quantity,revision,status};
});}
