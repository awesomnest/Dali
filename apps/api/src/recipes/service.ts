import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { object, pool } from '../auth.js';
import { uuid } from '../household/input.js';
import { validateConcise, validateImport, scaleRecipe, exportRecipe, findDuplicates, exportRecipeCollection, exportIngredients } from './domain.js';

type Data = Record<string, unknown>;
const units = ['g','kg','ml','l','piece'];
function text(value: unknown, limit: number, required = false): string {
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value) || (required && !value.trim())) throw new BadRequestException('Invalid text');
  return value.trim();
}
function decimal(value: unknown): string {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/.test(value) || /^0(?:\.0+)?$/.test(value)) throw new BadRequestException('Invalid quantity');
  return value;
}
function stringList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 100) throw new BadRequestException('Invalid list');
  return value.map(item => text(item,200,true));
}
function instructions(value: unknown): { detailed: string; concise: string } {
  const data = object(value,['detailed','concise']);
  const detailed = text(data.detailed,30000,true);
  const concise = text(data.concise ?? '',30000) || detailed;
  try { validateConcise(detailed,concise); } catch { throw new BadRequestException('Concise instructions must retain safety-critical times and temperatures'); }
  return { detailed, concise };
}
export function recipeData(input: unknown): Data {
  const data=object(input,['title','locale','source','basePortions','ingredients','instructions','translations','timing','equipment','yield','storage','reheat','cuisine','mealTypeIds']);
  const title=text(data.title,200,true), locale=text(data.locale,2,true), source=text(data.source,2000), basePortions=decimal(data.basePortions);
  if (!['en','sk'].includes(locale)) throw new BadRequestException('Invalid locale');
  if (!Array.isArray(data.ingredients) || data.ingredients.length > 200) throw new BadRequestException('Invalid ingredients');
  const ingredients=data.ingredients.map(item=>{
    const line=object(item,['ingredientId','quantity','unit','scaling','qualityHint','substitutions']);
    const ingredientId=uuid(line.ingredientId), quantity=decimal(line.quantity), unit=text(line.unit,10,true);
    if (!units.includes(unit)) throw new BadRequestException('Invalid unit');
    const qualityHint=text(line.qualityHint ?? '',1000), substitutions=stringList(line.substitutions ?? []).map(uuid);
    const scaling=object(line.scaling,['mode','note','overrideQuantity']);
    if (scaling.mode === 'linear') { if (Object.keys(scaling).length!==1) throw new BadRequestException('Invalid scaling'); return {ingredientId,quantity,unit,qualityHint,substitutions,scaling:{mode:'linear'}}; }
    if (scaling.mode !== 'nonlinear') throw new BadRequestException('Invalid scaling');
    return {ingredientId,quantity,unit,qualityHint,substitutions,scaling:{mode:'nonlinear',note:text(scaling.note,1000,true),overrideQuantity:decimal(scaling.overrideQuantity)}};
  });
  const translations=object(data.translations,['en','sk']);
  const translated: Data={};
  for (const [language,value] of Object.entries(translations)) {
    const entry=object(value,['title','instructions']);
    translated[language]={title:text(entry.title,200,true),instructions:instructions(entry.instructions)};
  }
  const keys=['active','total','rest','ferment','marinade','defrost'];
  const inputTiming=object(data.timing,keys), timing: Data={};
  for (const key of keys) {
    const value=inputTiming[key] ?? null;
    if (value !== null && (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 525600)) throw new BadRequestException('Invalid timing');
    timing[key]=value;
  }
  if (typeof timing.active === 'number' && typeof timing.total === 'number' && timing.active > timing.total) throw new BadRequestException('Invalid timing');
  const cuisine=data.cuisine===undefined?undefined:text(data.cuisine,120);
  let mealTypeIds:string[]|undefined;
  if(data.mealTypeIds!==undefined){if(!Array.isArray(data.mealTypeIds)||data.mealTypeIds.length>100)throw new BadRequestException('Invalid meal types');mealTypeIds=data.mealTypeIds.map(uuid);if(new Set(mealTypeIds).size!==mealTypeIds.length)throw new BadRequestException('Duplicate meal type');}
  return {...(cuisine!==undefined?{cuisine}:{}),...(mealTypeIds!==undefined?{mealTypeIds}:{}),title,locale,source,basePortions,ingredients,instructions:instructions(data.instructions),translations:translated,timing,equipment:stringList(data.equipment),yield:text(data.yield,2000),storage:text(data.storage,4000),reheat:text(data.reheat ?? '',4000)};
}
async function addVersion(db:pg.PoolClient,id:string,version:number,data:Data,actor:string,existingMealTypes:string[]=[]): Promise<void> {
  if(Array.isArray(data.mealTypeIds) && data.mealTypeIds.length){const types=await db.query<{types:{id:string}[]}>('SELECT types FROM plan_meal_types WHERE id=true');const ids=new Set(types.rows[0].types.map(t=>t.id));if(data.mealTypeIds.some(id=>!ids.has(id)&&!existingMealTypes.includes(id)))throw new BadRequestException('Unknown meal type');}
  const ingredients=data.ingredients as {ingredientId:string;substitutions:string[]}[];
  const ingredientIds=new Set(ingredients.flatMap(i=>[i.ingredientId,...i.substitutions]));
  for (const ingredientId of ingredientIds) {
    const found=await db.query('SELECT 1 FROM catalogue_ingredients WHERE id=$1 AND merged_into IS NULL',[ingredientId]);
    if (!found.rowCount) throw new BadRequestException('Unknown ingredient');
  }
  await db.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES ($1,$2,$3,$4)',[id,version,JSON.stringify(data),actor]);
  for (const ingredientId of ingredientIds) await db.query('INSERT INTO recipe_version_ingredients(recipe_id,version,ingredient_id) VALUES($1,$2,$3)',[id,version,ingredientId]);
}
export async function listRecipes() {
  return (await pool.query('SELECT r.id,r.state,r.current_version AS version,v.data,r.favourite,r.needs_improvement AS "needsImprovement",false AS tested FROM recipes r JOIN recipe_versions v ON v.recipe_id=r.id AND v.version=r.current_version ORDER BY r.created_at,r.id')).rows;
}
export async function getRecipe(id:string,version?:number, db:pg.Pool | pg.PoolClient=pool) {
  const result=await db.query('SELECT r.id,r.state,v.version,v.data,r.favourite,r.needs_improvement AS "needsImprovement",false AS tested FROM recipes r JOIN recipe_versions v ON v.recipe_id=r.id AND v.version=COALESCE($2::integer,r.current_version) WHERE r.id=$1',[id,version ?? null]);
  if (!result.rowCount) throw new NotFoundException('Recipe not found'); return result.rows[0];
}
export async function createRecipe(db:pg.PoolClient,actor:string,input:unknown) {
  const data=recipeData(input), id=randomUUID();
  await db.query("INSERT INTO recipes(id,state,current_version) VALUES($1,'draft',1)",[id]);
  await addVersion(db,id,1,data,actor); return getRecipe(id,1,db);
}
export async function editRecipe(db:pg.PoolClient,actor:string,id:string,input:unknown) {
  const body=object(input,['version','data']);
  if (typeof body.version!=='number' || !Number.isInteger(body.version) || body.version<1) throw new BadRequestException('Invalid version');
  const current=await db.query<{current_version:number;state:string;data:Data}>('SELECT r.current_version,r.state,v.data FROM recipes r JOIN recipe_versions v ON v.recipe_id=r.id AND v.version=r.current_version WHERE r.id=$1 FOR UPDATE OF r',[id]);
  if (!current.rowCount) throw new NotFoundException('Recipe not found');
  if (current.rows[0].current_version!==body.version) throw new ConflictException('Recipe changed, reload');
  const version=body.version+1, data=recipeData(body.data);
  await addVersion(db,id,version,data,actor,Array.isArray(current.rows[0].data.mealTypeIds)?current.rows[0].data.mealTypeIds as string[]:[]); await db.query("UPDATE recipes SET current_version=$2,state=CASE WHEN state='accepted' THEN 'draft' ELSE state END WHERE id=$1",[id,version]);
  return getRecipe(id,version,db);
}
export async function setState(db:pg.PoolClient,id:string,input:unknown) {
  const {state}=object(input,['state']);
  if (typeof state!=='string' || !['draft','accepted','archived','rejected'].includes(state)) throw new BadRequestException('Invalid state');
  const result=await db.query('UPDATE recipes SET state=$2 WHERE id=$1 RETURNING id',[id,state]);
  if (!result.rowCount) throw new NotFoundException('Recipe not found'); return getRecipe(id,undefined,db);
}
export async function getView(userId:string,db:pg.Pool|pg.PoolClient=pool) {
  const result=await db.query<{view:string}>('SELECT view FROM recipe_view_preferences WHERE user_id=$1',[userId]); return {view:result.rows[0]?.view ?? 'detailed'};
}
export async function setView(db:pg.PoolClient,userId:string,input:unknown) {
  const {view}=object(input,['view']); if (view!=='concise' && view!=='detailed') throw new BadRequestException('Invalid view');
  await db.query('INSERT INTO recipe_view_preferences(user_id,view) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET view=$2',[userId,view]); return {view};
}
export async function imports() {
  const result=await pool.query<{id:string;data:Data;status:string;recipeId:string|null}>('SELECT id,data,status,recipe_id AS "recipeId" FROM recipe_import_reviews ORDER BY created_at,id');
  return result.rows.map(row=>({id:row.id,...row.data,status:row.status,recipeId:row.recipeId}));
}
export async function createImport(db:pg.PoolClient,actor:string,input:unknown) {
  const body=object(input,['raw','source','provenance']);
  if (!['url','photo','document'].includes(String(body.source))) throw new BadRequestException('Invalid import source');
  const provenance=text(body.provenance,2000,true);
  if (JSON.stringify(body.raw ?? null).length > 1000000) throw new BadRequestException('Import is too large');
  let reviewed;
  try { reviewed=validateImport(body.raw,body.source as 'url'|'photo'|'document',provenance); } catch { throw new BadRequestException('Invalid import'); }
  const recipes=await db.query<{id:string;title:string}>("SELECT r.id,v.data->>'title' AS title FROM recipes r JOIN recipe_versions v ON v.recipe_id=r.id AND v.version=r.current_version");
  const payload=reviewed.payload && typeof reviewed.payload==='object' && !Array.isArray(reviewed.payload) ? reviewed.payload as Data : {};
  const duplicates=findDuplicates(typeof payload.title==='string' ? payload.title : '',recipes.rows);
  const id=randomUUID();
  const result={...reviewed,duplicates};
  await db.query("INSERT INTO recipe_import_reviews(id,data,status,actor_id) VALUES($1,$2,'pending',$3)",[id,JSON.stringify(result),actor]);
  return {id,...result,status:'pending',recipeId:null};
}
export async function acceptImport(db:pg.PoolClient,actor:string,id:string,input:unknown) {
  const {data}=object(input,['data']);
  const review=await db.query<{status:string}>('SELECT status FROM recipe_import_reviews WHERE id=$1 FOR UPDATE',[id]);
  if (!review.rowCount) throw new NotFoundException('Import not found');
  if (review.rows[0].status!=='pending') throw new ConflictException('Import already accepted');
  const recipe=await createRecipe(db,actor,data);
  await db.query("UPDATE recipe_import_reviews SET status='accepted',recipe_id=$2 WHERE id=$1",[id,recipe.id]);
  return recipe;
}
export async function scaled(id:string,portions:string) {
  const recipe=await getRecipe(id); try { return scaleRecipe(recipe.data,portions); } catch { throw new BadRequestException('Invalid scaling request'); }
}
export async function exported(id:string,format:string) {
  if (format!=='json' && format!=='markdown') throw new BadRequestException('Invalid export format');
  const recipe=await getRecipe(id); return {content:exportRecipe(recipe.data,format)};
}

export async function exportCollection(format:string) {
  if (format!=='json' && format!=='markdown') throw new BadRequestException('Invalid export format');
  const recipes=await listRecipes(); return {content:exportRecipeCollection(recipes.map(row=>row.data),format)};
}
export async function exportCatalogue(format:string) {
  if (format!=='json' && format!=='markdown') throw new BadRequestException('Invalid export format');
  const {rows}=await pool.query('SELECT id,data FROM catalogue_ingredients WHERE merged_into IS NULL ORDER BY id');
  return {content:exportIngredients(rows.map(row=>({id:row.id,...row.data})),format)};
}

export async function setFlags(db:pg.PoolClient,id:string,input:unknown) {
  const data=object(input,['favourite','needsImprovement']);
  if (!Object.keys(data).length || Object.values(data).some(value=>typeof value!=='boolean')) throw new BadRequestException('Invalid flags');
  const result=await db.query('UPDATE recipes SET favourite=COALESCE($2,favourite),needs_improvement=COALESCE($3,needs_improvement) WHERE id=$1 RETURNING id',[id,data.favourite,data.needsImprovement]);
  if (!result.rowCount) throw new NotFoundException('Recipe not found'); return getRecipe(id,undefined,db);
}
