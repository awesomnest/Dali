import { convertQuantity, type Unit } from '../catalogue/quantity.js';
import { scaleRecipe, type RecipeData } from '../recipes/domain.js';

type Balance = { ingredientId:string; quantity:string; unit:Unit; confidence:string };
type Recipe = { id:string; version:number; data:RecipeData; favourite:boolean; rating?: {sum:number;count:number} | null };
type Batch = { id:string; recipeId:string|null; name:string; available:string; unit:string };
export type DiscoveryFilter = { q?:string; portions?:string; maxMinutes?:number; equipment?:string; shoppingTolerance?:number; storage?:string; cuisine?:string; mealTypeId?:string; minRating?:number; ingredientMatches?:string[]; locale:'en'|'sk' };
const micro=(value:string)=>{if(!/^(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/.test(value))throw new RangeError('Invalid decimal');const [w,f='']=value.split('.');return BigInt(w)*1000000n+BigInt(f.padEnd(6,'0'));};
const format=(value:bigint)=>{const a=value/1000000n,b=(value%1000000n).toString().padStart(6,'0').replace(/0+$/,'');return b?`${a}.${b}`:`${a}`;};
const norm=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase();
/** Conservative local discovery: uncertain stock is shown as missing, never assumed available. */
export function discoverRecipes(recipes:Recipe[], balances:Balance[], batches:Batch[], filter:DiscoveryFilter) {
 if(filter.portions!==undefined && micro(filter.portions)===0n)throw new RangeError('Invalid portions');
 if(filter.maxMinutes!==undefined&&(!Number.isInteger(filter.maxMinutes)||filter.maxMinutes<0))throw new RangeError('Invalid time');
 if(filter.shoppingTolerance!==undefined&&(!Number.isInteger(filter.shoppingTolerance)||filter.shoppingTolerance<0))throw new RangeError('Invalid shopping tolerance');
 if(filter.minRating!==undefined&&(!Number.isInteger(filter.minRating)||filter.minRating<1||filter.minRating>5))throw new RangeError('Invalid rating');
 const output=[];
 for(const row of recipes){const data=row.data;const metadata=data as RecipeData & {cuisine?:string;mealTypeIds?:string[]};const cuisine=typeof metadata.cuisine==='string'&&metadata.cuisine.trim()?metadata.cuisine:null;const mealTypeIds=Array.isArray(metadata.mealTypeIds)&&metadata.mealTypeIds.length?metadata.mealTypeIds:null;const title=data.translations[filter.locale]?.title || data.title;
  if(filter.q&&!norm(title).includes(norm(filter.q))&&!data.ingredients.some(x=>x.ingredientId===filter.q||filter.ingredientMatches?.includes(x.ingredientId)))continue;
  if(filter.maxMinutes!==undefined&&(data.timing.total===null||data.timing.total>filter.maxMinutes))continue;
  if(filter.equipment&&!data.equipment.some(x=>norm(x)===norm(filter.equipment!)))continue;
  if(filter.storage&&!norm(data.storage).includes(norm(filter.storage)))continue;
  if(filter.cuisine&&(!cuisine||norm(cuisine)!==norm(filter.cuisine)))continue;
  if(filter.mealTypeId&&(!mealTypeIds||!mealTypeIds.includes(filter.mealTypeId)))continue;
  const rating=row.rating && row.rating.count>0 ? Math.round(row.rating.sum*100/row.rating.count)/100 : null;
  if(filter.minRating!==undefined&&(!row.rating||!row.rating.count||row.rating.sum<filter.minRating*row.rating.count))continue;
  const scaled=filter.portions?scaleRecipe(data,filter.portions):data; const available=new Map<string,bigint>();
  const base=(unit:Unit):Unit=>unit==='kg'||unit==='g'?'g':unit==='l'||unit==='ml'?'ml':'piece';
  // Use one physical pool per ingredient and dimension, even when recipe lines use kg and g.
  for(const line of scaled.ingredients){const unit=base(line.unit),key=`${line.ingredientId}:${unit}`;if(available.has(key))continue;let value=0n;for(const b of balances.filter(x=>x.ingredientId===line.ingredientId&&x.confidence==='exact'))try{value+=micro(convertQuantity(b.quantity,b.unit,unit,{precision:6,rounding:'down'}).value);}catch{/* incompatible units are unknown */}available.set(key,value);}
  const missing:{ingredientId:string;quantity:string;unit:string}[]=[];
  for(const line of scaled.ingredients){const unit=base(line.unit),key=`${line.ingredientId}:${unit}`,have=available.get(key)??0n,need=micro(convertQuantity(line.quantity,line.unit,unit,{precision:6,rounding:'up'}).value);if(have<need){const short=convertQuantity(format(need-have),unit,line.unit,{precision:6,rounding:'up'}).value;missing.push({ingredientId:line.ingredientId,quantity:format(micro(short)),unit:line.unit});}available.set(key,have>need?have-need:0n);}
  if(filter.shoppingTolerance!==undefined&&missing.length>filter.shoppingTolerance)continue;
  const availablePreparations=batches.filter(b=>b.recipeId===row.id&&micro(b.available)>0n).map(({id,name,available,unit})=>({id,name,available,unit}));
  output.push({recipeId:row.id,version:row.version,title,cuisine,mealTypeIds,rating,missing,availablePreparations,score:missing.length*100-(row.favourite?1:0)});
 }
 return output.sort((a,b)=>a.score-b.score||a.title.localeCompare(b.title)||a.recipeId.localeCompare(b.recipeId));
}
