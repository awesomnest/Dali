import { BadRequestException } from '@nestjs/common';
import { pool } from '../auth.js';
import { discoverRecipes, type DiscoveryFilter } from './discovery-domain.js';
import { stockBalances } from './stock-balances.js';
import { checkStorageRecommendation, type Kitchen } from '../settings/domain.js';
import { readSettings } from '../settings/service.js';
import { listRecipes } from '../recipes/service.js';
export async function discover(query:Record<string,unknown>, actorId:string) {
 const allowed=['q','portions','maxMinutes','equipment','shoppingTolerance','storage','locale','cuisine','mealTypeId','minRating'];
 if(Object.keys(query).some(k=>!allowed.includes(k))||Object.values(query).some(v=>typeof v!=='string'))throw new BadRequestException('Invalid discovery filter');
 if(query.mealTypeId!==undefined&&(typeof query.mealTypeId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(query.mealTypeId)))throw new BadRequestException('Invalid meal type');
 const locale=query.locale??'en';if(locale!=='en'&&locale!=='sk')throw new BadRequestException('Invalid locale');
 const number=(key:string)=>{const v=query[key];if(v===undefined)return undefined;if(typeof v!=='string'||!/^\d{1,6}$/.test(v))throw new BadRequestException('Invalid filter');return Number(v);};
 const filter:DiscoveryFilter={locale,q:query.q as string|undefined,portions:query.portions as string|undefined,maxMinutes:number('maxMinutes'),equipment:query.equipment as string|undefined,shoppingTolerance:number('shoppingTolerance'),storage:query.storage as string|undefined,cuisine:query.cuisine as string|undefined,mealTypeId:query.mealTypeId as string|undefined,minRating:number('minRating')};
 const [recipes,stock,batches,settings,catalogue,effective,ratings]=await Promise.all([listRecipes(),stockBalances(),pool.query(`SELECT b.id,b.recipe_id AS "recipeId",b.name,b.unit,COALESCE(SUM(e.delta-e.reserved_delta),0)::text AS available FROM prepared_batches b JOIN prepared_batch_events e ON e.batch_id=b.id WHERE b.consume_by IS NOT NULL AND b.consume_by >= now() GROUP BY b.id`),pool.query(`SELECT "values"->'kitchen' AS kitchen FROM household_settings WHERE household_id=1`),pool.query(`SELECT id,data FROM catalogue_ingredients WHERE merged_into IS NULL`),readSettings(actorId),pool.query(`SELECT e.recipe_id AS "recipeId",SUM((f.quick->>'enjoyment')::integer)::integer AS sum,COUNT(*)::integer AS count FROM feedback_responses f JOIN recipe_executions e ON e.id=f.execution_id LEFT JOIN recipe_execution_corrections c ON c.execution_id=e.id WHERE c.id IS NULL GROUP BY e.recipe_id`)]);
 if(filter.q){const q=filter.q.normalize('NFKC').trim().toLowerCase();filter.ingredientMatches=catalogue.rows.filter(row=>[row.data.nameEn,row.data.nameSk,...(row.data.aliasesEn??[]),...(row.data.aliasesSk??[])].some(n=>typeof n==='string'&&n.normalize('NFKC').toLowerCase().includes(q))).map(row=>row.id);}
 const warnings:string[]=[];const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase();
 const rules=effective.effective.rules.filter(r=>r.priority==='mandatory').map(rule=>({rule,ids:catalogue.rows.filter(row=>[row.id,row.data.nameEn,row.data.nameSk,...(row.data.aliasesEn??[]),...(row.data.aliasesSk??[])].some(n=>typeof n==='string'&&norm(n)===norm(rule.target))).map(row=>row.id)}));
 if(effective.effective.conflicts.length)warnings.push('mandatory-rule-conflict');
 if(rules.some(r=>r.ids.length===0))warnings.push('mandatory-rule-unverified');
 const kitchen=settings.rows[0]?.kitchen as Kitchen|undefined;
 if(filter.storage && kitchen?.storage) {const selected=kitchen.storage.find(s=>s.name.toLowerCase()===filter.storage!.toLowerCase() || (filter.storage!.toLowerCase()==='freezer'&&s.type==='freezer'));if(selected?.type==='freezer'&&checkStorageRecommendation(kitchen,{kind:'freezing',storageName:selected.name})!=='allowed') warnings.push('freezer-approval-required');}
 const byRecipe=new Map(ratings.rows.map(r=>[r.recipeId,{sum:r.sum as number,count:r.count as number}]));
 try{return {items:warnings.length?[]:discoverRecipes(recipes.map(r=>({...r,rating:byRecipe.get(r.id) ?? null})).filter(r=>r.state==='accepted'&&(!kitchen?.equipment?.length||r.data.equipment.every((item:string)=>kitchen.equipment.some(x=>norm(x)===norm(item))))&&rules.every(({rule,ids})=>{const found=r.data.ingredients.some((line:{ingredientId:string})=>ids.includes(line.ingredientId));return rule.effect==='require'?found:!found;})),stock.map(row=>({...row,quantity:row.available})),batches.rows,filter),warnings};}catch(error){if(error instanceof RangeError)throw new BadRequestException('Invalid discovery filter');throw error;}
}
