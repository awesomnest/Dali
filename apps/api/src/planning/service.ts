import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { object, pool } from '../auth.js';
import { uuid } from '../household/input.js';
import { validateRecurrences, evaluateConflicts, attendanceSummary, type Recurrence } from './recurrence.js';

type Db = pg.Pool | pg.PoolClient;
type Meal = {id:string;mealTypeId:string;kind:'scheduled'|'flexible';used?:boolean;date:string|null;recipeId:string|null;recipeVersion:number|null;portions:string;note:string;attendance?:{memberIds:string[];guests:{name:string;portionEquivalent:string}[];eatingOut:boolean;memberStatuses?:{memberId:string;status:'present'|'absent'|'eating_out'}[]}};
type Repetition = {recipeId:string;maxPerWeek:number;severity:'hard'|'soft'};
type PlanData = {startDate:string;endDate:string;mode:string;shoppingDays:number[];weeklyShoppingOverrides:{weekStart:string;shoppingDays:number[]}[];meals:Meal[];recurrences:Recurrence[];repetitionRules:Repetition[]};
const modes=['scheduled','flexible','staples','disabled'];
function cleanText(value:unknown,max:number,required=false):string {
  if(typeof value!=='string'||value.length>max||/\p{Cc}/u.test(value)||(required&&!value.trim())) throw new BadRequestException('Invalid text');
  return value.trim();
}
function date(value:unknown):string {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value) throw new BadRequestException('Invalid date');
  return value;
}
function quantity(value:unknown):string {
  if(typeof value!=='string'||!/^(?:0|[1-9]\d{0,3})(?:\.\d{1,6})?$/.test(value)||/^0(?:\.0+)?$/.test(value)) throw new BadRequestException('Invalid portions');
  return value;
}
function unique<T>(values:T[]):boolean {return new Set(values).size===values.length;}
export function parsePlan(input:unknown):PlanData {
  const data=object(input,['startDate','endDate','mode','shoppingDays','weeklyShoppingOverrides','meals','recurrences','repetitionRules']);
  const startDate=date(data.startDate),endDate=date(data.endDate);
  if(endDate<startDate || Date.parse(endDate)-Date.parse(startDate)>366*86400000) throw new BadRequestException('Invalid plan period');
  if(typeof data.mode!=='string'||!modes.includes(data.mode)) throw new BadRequestException('Invalid mode');
  if(!Array.isArray(data.shoppingDays)||data.shoppingDays.length>7||!data.shoppingDays.every(n=>Number.isInteger(n)&&n>=1&&n<=7)||!unique(data.shoppingDays)) throw new BadRequestException('Invalid shopping days');
  const weeklyShoppingOverrides = (data.weeklyShoppingOverrides ?? []) as unknown[];
  if(!Array.isArray(weeklyShoppingOverrides)||weeklyShoppingOverrides.length>54) throw new BadRequestException('Invalid shopping overrides');
  const overrides=weeklyShoppingOverrides.map(raw=>{const entry=object(raw,['weekStart','shoppingDays']);const weekStart=date(entry.weekStart);if(new Date(weekStart).getUTCDay()!==1||Date.parse(weekStart)+6*86400000<Date.parse(startDate)||weekStart>endDate||!Array.isArray(entry.shoppingDays)||entry.shoppingDays.length>7||!entry.shoppingDays.every(n=>Number.isInteger(n)&&n>=1&&n<=7)||!unique(entry.shoppingDays))throw new BadRequestException('Invalid shopping override');return {weekStart,shoppingDays:entry.shoppingDays as number[]};});
  if(!unique(overrides.map(entry=>entry.weekStart)))throw new BadRequestException('Duplicate shopping week');
  if(!Array.isArray(data.meals)||data.meals.length>500) throw new BadRequestException('Invalid meals');
  const meals:Meal[]=data.meals.map(raw=>{
    const m=object(raw,['id','mealTypeId','kind','used','date','recipeId','recipeVersion','portions','note','attendance']);
    const id=uuid(m.id),mealTypeId=uuid(m.mealTypeId),kind=m.kind;
    if(kind!=='scheduled'&&kind!=='flexible') throw new BadRequestException('Invalid meal kind');
    if(m.used!==undefined&&typeof m.used!=='boolean')throw new BadRequestException('Invalid usage status');
    const when=m.date===null?null:date(m.date);
    if(m.used===true&&!when)throw new BadRequestException('Used meal requires a date');
    if((kind==='scheduled'&&!when)||(when&&(when<startDate||when>endDate))) throw new BadRequestException('Invalid meal date');
    const recipeId=m.recipeId===null?null:uuid(m.recipeId);
    if((recipeId===null&&m.recipeVersion!==null)||(recipeId!==null&&(!Number.isInteger(m.recipeVersion)||(m.recipeVersion as number)<1))) throw new BadRequestException('Invalid recipe version');
    const meal:Meal={id,mealTypeId,kind,...(m.used!==undefined?{used:m.used as boolean}:{}),date:when,recipeId,recipeVersion:m.recipeVersion as number|null,portions:quantity(m.portions),note:cleanText(m.note ?? '',1000)};
    if(m.attendance!==undefined) {
      const a=object(m.attendance,['memberIds','guests','eatingOut','memberStatuses']);
      if(!Array.isArray(a.memberIds)||a.memberIds.length>100||!Array.isArray(a.guests)||a.guests.length>100||typeof a.eatingOut!=='boolean') throw new BadRequestException('Invalid attendance');
      const memberIds=a.memberIds.map(uuid);if(!unique(memberIds)) throw new BadRequestException('Duplicate member');
      const guests=a.guests.map(rawGuest=>{const guest=object(rawGuest,['name','portionEquivalent']);return {name:cleanText(guest.name,120,true),portionEquivalent:quantity(guest.portionEquivalent)};});
      const memberStatuses=a.memberStatuses===undefined?undefined:(()=>{
        if(!Array.isArray(a.memberStatuses)||a.memberStatuses.length>memberIds.length) throw new BadRequestException('Invalid member statuses');
        const statuses=a.memberStatuses.map(rawStatus=>{const entry=object(rawStatus,['memberId','status']);const memberId=uuid(entry.memberId);if(!memberIds.includes(memberId)||(entry.status!=='present'&&entry.status!=='absent'&&entry.status!=='eating_out'))throw new BadRequestException('Invalid member status');return {memberId,status:entry.status as 'present'|'absent'|'eating_out'};});
        if(!unique(statuses.map(entry=>entry.memberId)))throw new BadRequestException('Duplicate member status');return statuses;
      })();
      meal.attendance={memberIds,guests,eatingOut:a.eatingOut,...(memberStatuses?{memberStatuses}:{})};
    }
    return meal;
  });
  if(!unique(meals.map(m=>m.id))) throw new BadRequestException('Duplicate meal');
  let recurrences:Recurrence[]; try {recurrences=validateRecurrences(data.recurrences ?? []);} catch {throw new BadRequestException('Invalid recurrence');}
  if(!Array.isArray(data.repetitionRules ?? []) || (data.repetitionRules as unknown[] | undefined)?.length!>100) throw new BadRequestException('Invalid repetition rules');
  const repetitionRules:Repetition[]=((data.repetitionRules ?? []) as unknown[]).map(raw=>{const r=object(raw,['recipeId','maxPerWeek','severity']);if(!Number.isInteger(r.maxPerWeek)||(r.maxPerWeek as number)<1||(r.maxPerWeek as number)>100||(r.severity!=='hard'&&r.severity!=='soft')) throw new BadRequestException('Invalid repetition rule');return {recipeId:uuid(r.recipeId),maxPerWeek:r.maxPerWeek as number,severity:r.severity};});
  return {startDate,endDate,mode:data.mode,shoppingDays:data.shoppingDays as number[],weeklyShoppingOverrides:overrides,meals,recurrences,repetitionRules};
}
export function validateMealTypeModes(data:PlanData,types:{id:string;mode?:string}[],previous?:PlanData) {
  const prior=new Map((previous?.meals ?? []).map(meal=>[meal.id,meal.mealTypeId]));
  const modesById=new Map(types.map(type=>[type.id,type.mode ?? 'scheduled']));
  for(const meal of data.meals) {
    if(prior.get(meal.id)===meal.mealTypeId) continue;
    if(['disabled','staples'].includes(modesById.get(meal.mealTypeId) ?? '')) throw new BadRequestException('Meal type does not allow new meals');
  }
}
async function validateReferences(db:Db,data:PlanData,previous?:PlanData,checkModes=false) {
  const {rows}=await db.query<{types:{id:string;mode?:string}[]}>('SELECT types FROM plan_meal_types WHERE id=true');
  const typeIds=new Set(rows[0].types.map(t=>t.id));
  if(checkModes)validateMealTypeModes(data,rows[0].types,previous);
  if(data.meals.some(m=>!typeIds.has(m.mealTypeId))||data.recurrences.some(r=>r.mealTypeId!==null&&!typeIds.has(r.mealTypeId))) throw new BadRequestException('Unknown meal type');
  const members=new Set(data.meals.flatMap(m=>m.attendance?.memberIds ?? []));
  if(members.size){const found=await db.query('SELECT id FROM household_members WHERE id=ANY($1::uuid[])',[[...members]]);if(found.rowCount!==members.size)throw new BadRequestException('Unknown member');}
  for(const meal of data.meals) if(meal.recipeId && !(await db.query('SELECT 1 FROM recipe_versions WHERE recipe_id=$1 AND version=$2',[meal.recipeId,meal.recipeVersion])).rowCount) throw new BadRequestException('Unknown recipe version');
  for(const rule of data.recurrences) {
    const found=rule.kind==='dish' ? await db.query('SELECT 1 FROM recipes WHERE id=$1',[rule.targetId]) : await db.query('SELECT 1 FROM catalogue_ingredients WHERE id=$1 AND merged_into IS NULL UNION ALL SELECT 1 FROM catalogue_products WHERE id=$1',[rule.targetId]);
    if(!found.rowCount) throw new BadRequestException('Unknown recurrence target');
  }
  for(const rule of data.repetitionRules) if(!(await db.query('SELECT 1 FROM recipes WHERE id=$1',[rule.recipeId])).rowCount) throw new BadRequestException('Unknown repetition recipe');
}
export async function mealTypes(db:Db=pool) {return (await db.query('SELECT revision,types FROM plan_meal_types WHERE id=true')).rows[0];}
export async function setMealTypes(db:pg.PoolClient,input:unknown) {
  const body=object(input,['revision','types']);if(!Number.isInteger(body.revision)||(body.revision as number)<0||!Array.isArray(body.types)||body.types.length>100) throw new BadRequestException('Invalid meal types');
  const types=body.types.map(raw=>{const t=object(raw,['id','name','mode']); const mode=t.mode ?? 'scheduled';if(typeof mode!=='string'||!modes.includes(mode))throw new BadRequestException('Invalid meal type mode');return {id:uuid(t.id),name:cleanText(t.name,120,true),mode};});
  if(!unique(types.map(t=>t.id)))throw new BadRequestException('Duplicate meal type');
  const result=await db.query('UPDATE plan_meal_types SET revision=revision+1,types=$2 WHERE id=true AND revision=$1 RETURNING revision,types',[body.revision,JSON.stringify(types)]);if(!result.rowCount)throw new ConflictException('Meal types changed');return result.rows[0];
}
const selectPlan=`SELECT p.id,p.current_revision AS revision,p.approved_revision AS "approvedRevision",(p.approved_revision IS NOT NULL AND p.approved_revision<>p.current_revision) AS "needsRevalidation",p.updated_at AS "updatedAt",p.updated_by AS "updatedBy",r.data FROM meal_plans p JOIN meal_plan_revisions r ON r.plan_id=p.id AND r.revision=p.current_revision`;
export async function listPlans() {return (await pool.query(`${selectPlan} ORDER BY r.data->>'startDate',p.id`)).rows;}
export async function getPlan(id:string,db:Db=pool,withHistory=true) {
  const result=await db.query(`${selectPlan} WHERE p.id=$1`,[id]);if(!result.rowCount)throw new NotFoundException('Plan not found');
  const record=result.rows[0];
  const meals=(record.data as PlanData).meals;
  const memberIds=[...new Set(meals.flatMap(meal=>meal.attendance?.memberIds ?? []))];
  const profiles=memberIds.length ? (await db.query<{id:string;portionEquivalent:string}>('SELECT id,portion_equivalent::text AS "portionEquivalent" FROM household_members WHERE id=ANY($1::uuid[])',[memberIds])).rows : [];
  const attendanceSummaries=meals.flatMap(meal=>meal.attendance ? [{mealId:meal.id,...attendanceSummary(profiles,meal.attendance)}] : []);
  if(!withHistory)return {...record,attendanceSummaries};
  const history=await db.query('SELECT revision,actor_id AS "actorId",created_at AS "createdAt",data FROM meal_plan_revisions WHERE plan_id=$1 ORDER BY revision DESC',[id]);
  const approvals=await db.query('SELECT revision,actor_id AS "actorId",created_at AS "createdAt" FROM meal_plan_approvals WHERE plan_id=$1 ORDER BY created_at,id',[id]);
  return {...record,attendanceSummaries,history:history.rows,approvals:approvals.rows};
}
export async function createPlan(db:pg.PoolClient,actor:string,input:unknown) {
  const body=object(input,['data']);const raw=object(body.data,['startDate','endDate','mode','shoppingDays','weeklyShoppingOverrides','meals','recurrences','repetitionRules']);
  if(raw.shoppingDays===undefined){const result=await db.query(`SELECT COALESCE("values"->'purchasing'->'shoppingDays','[]'::jsonb) AS days FROM household_settings WHERE household_id=1`);raw.shoppingDays=result.rows[0]?.days ?? [];}
  const data=parsePlan(raw);await validateReferences(db,data,undefined,true);const id=randomUUID();
  await db.query('INSERT INTO meal_plans(id,current_revision,updated_by) VALUES($1,1,$2)',[id,actor]);
  await db.query('INSERT INTO meal_plan_revisions(plan_id,revision,data,actor_id) VALUES($1,1,$2,$3)',[id,JSON.stringify(data),actor]);return getPlan(id,db,false);
}
export async function editPlan(db:pg.PoolClient,actor:string,id:string,input:unknown) {
  const body=object(input,['revision','data']);if(!Number.isInteger(body.revision)||(body.revision as number)<1)throw new BadRequestException('Invalid revision');
  const found=await db.query<{current_revision:number}>('SELECT current_revision FROM meal_plans WHERE id=$1 FOR UPDATE',[id]);if(!found.rowCount)throw new NotFoundException('Plan not found');if(found.rows[0].current_revision!==body.revision)throw new ConflictException('Plan changed, reload');
  const previous=await getPlan(id,db,false);
  const data=parsePlan(body.data);await validateReferences(db,data,previous.data as PlanData,true);const next=found.rows[0].current_revision+1;
  await db.query('INSERT INTO meal_plan_revisions(plan_id,revision,data,actor_id) VALUES($1,$2,$3,$4)',[id,next,JSON.stringify(data),actor]);
  await db.query('UPDATE meal_plans SET current_revision=$2,updated_by=$3,updated_at=now() WHERE id=$1',[id,next,actor]);return getPlan(id,db,false);
}
export function conflicts(data:PlanData) {
  const meals=data.meals.map(m=>m.attendance?.eatingOut?{...m,recipeId:null}:m);
  return evaluateConflicts(data.recurrences,meals,data.startDate,data.endDate,data.repetitionRules);
}
export async function planConflicts(id:string,db:Db=pool) {const plan=await getPlan(id,db,false);return {conflicts:conflicts(plan.data as PlanData)};}
export async function approvePlan(db:pg.PoolClient,actor:string,id:string,input:unknown) {
  const body=object(input,['revision']);if(!Number.isInteger(body.revision)||(body.revision as number)<1)throw new BadRequestException('Invalid revision');
  const found=await db.query<{current_revision:number;approved_revision:number|null}>('SELECT current_revision,approved_revision FROM meal_plans WHERE id=$1 FOR UPDATE',[id]);if(!found.rowCount)throw new NotFoundException('Plan not found');if(found.rows[0].current_revision!==body.revision)throw new ConflictException('Plan changed, reload');
  const plan=await getPlan(id,db,false);await validateReferences(db,plan.data as PlanData);if(conflicts(plan.data as PlanData).some(c=>c.severity==='hard'))throw new ConflictException('Resolve hard conflicts before approval');
  if(found.rows[0].approved_revision!==body.revision){await db.query('INSERT INTO meal_plan_approvals(id,plan_id,revision,actor_id) VALUES($1,$2,$3,$4)',[randomUUID(),id,body.revision,actor]);await db.query('UPDATE meal_plans SET approved_revision=$2,updated_by=$3,updated_at=now() WHERE id=$1',[id,body.revision,actor]);}
  return getPlan(id,db,false);
}
export async function comments(id:string) {await getPlan(id,pool,false);return (await pool.query('SELECT id,revision,actor_id AS "actorId",body AS text,created_at AS "createdAt" FROM meal_plan_comments WHERE plan_id=$1 ORDER BY created_at,id',[id])).rows;}
export async function addComment(db:pg.PoolClient,actor:string,id:string,input:unknown) {
  const body=object(input,['text']),text=cleanText(body.text,4000,true);const plan=await getPlan(id,db,false);
  const result=await db.query('INSERT INTO meal_plan_comments(id,plan_id,revision,actor_id,body) VALUES($1,$2,$3,$4,$5) RETURNING id,revision,actor_id AS "actorId",body AS text,created_at AS "createdAt"',[randomUUID(),id,plan.revision,actor,text]);return result.rows[0];
}
