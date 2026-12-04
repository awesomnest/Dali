/** Pure recurrence and attendance rules. Dates are calendar dates in UTC. */
export type Recurrence = {
  id:string; kind:'dish'|'purchase'; targetId:string; mealTypeId:string|null;
  anchorDate:string; intervalWeeks:number; weekdays:number[]; months:number[];
  defaultPortions:string; priority:'required'|'preferred'; confirmation?:'required'|'optional';
  exceptions:{date:string;skip:boolean;portions?:string}[];
};
export type MealForConflicts = {date:string|null;mealTypeId:string|null;recipeId:string|null;kind:'scheduled'|'flexible';used?:boolean};
export type RepetitionRule = {recipeId:string;maxPerWeek:number;severity:'hard'|'soft'};
export type PlanConflict = {severity:'hard'|'soft';code:string;date?:string;ruleId?:string;recipeId?:string};
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const quantityPattern=/^(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?$/;
const dayMs=86_400_000;
function record(value:unknown,keys:string[]):Record<string,unknown> {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new RangeError('Invalid recurrence');
  const row=value as Record<string,unknown>;
  if (Object.keys(row).some(key=>!keys.includes(key))) throw new RangeError('Unknown recurrence field');
  return row;
}
function identifier(value:unknown):string {
  if (typeof value!=='string' || !idPattern.test(value)) throw new RangeError('Invalid identifier');
  return value.toLowerCase();
}
function dateValue(value:unknown):{text:string;epoch:number} {
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Invalid calendar date');
  const epoch=Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0,10)!==value) throw new RangeError('Invalid calendar date');
  return {text:value,epoch};
}
function quantity(value:unknown):string {
  if (typeof value!=='string' || !quantityPattern.test(value) || /^0(?:\.0+)?$/.test(value)) throw new RangeError('Invalid portions');
  return value;
}
function integers(value:unknown,min:number,max:number,nonempty:boolean):number[] {
  if (!Array.isArray(value) || value.length>max-min+1 || (nonempty && !value.length) || value.some(n=>typeof n!=='number'||!Number.isInteger(n)||n<min||n>max) || new Set(value).size!==value.length) throw new RangeError('Invalid recurrence selection');
  return [...value] as number[];
}
/** Validated copy; callers may safely persist this value. */
export function validateRecurrences(value:unknown):Recurrence[] {
  if (value===undefined) return [];
  if (!Array.isArray(value) || value.length>100) throw new RangeError('Invalid recurrence list');
  const ids=new Set<string>();
  return value.map(value=>{
    const r=record(value,['id','kind','targetId','mealTypeId','anchorDate','intervalWeeks','weekdays','months','defaultPortions','priority','confirmation','exceptions']);
    const id=identifier(r.id), targetId=identifier(r.targetId), mealTypeId=r.mealTypeId===null?null:identifier(r.mealTypeId);
    if (ids.has(id)) throw new RangeError('Duplicate recurrence'); ids.add(id);
    if ((r.kind!=='dish'&&r.kind!=='purchase') || (r.kind==='dish'&&mealTypeId===null) || (r.kind==='purchase'&&mealTypeId!==null)) throw new RangeError('Invalid recurrence kind');
    if (typeof r.intervalWeeks!=='number' || !Number.isInteger(r.intervalWeeks) || r.intervalWeeks<1 || r.intervalWeeks>52) throw new RangeError('Invalid interval');
    if (r.priority!=='required'&&r.priority!=='preferred') throw new RangeError('Invalid priority');
    if (r.kind==='dish'&&r.confirmation!==undefined) throw new RangeError('Confirmation only applies to purchases');
    if (r.kind==='purchase'&&r.confirmation!==undefined&&r.confirmation!=='required'&&r.confirmation!=='optional') throw new RangeError('Invalid purchase confirmation');
    if (!Array.isArray(r.exceptions)||r.exceptions.length>366) throw new RangeError('Invalid exceptions');
    const dates=new Set<string>();
    const exceptions=r.exceptions.map(value=>{
      const x=record(value,['date','skip','portions']); const date=dateValue(x.date).text;
      if (dates.has(date) || typeof x.skip!=='boolean' || (x.skip && x.portions!==undefined)) throw new RangeError('Invalid exception');
      dates.add(date); return x.portions===undefined?{date,skip:x.skip}:{date,skip:x.skip,portions:quantity(x.portions)};
    });
    return {id,kind:r.kind,targetId,mealTypeId,anchorDate:dateValue(r.anchorDate).text,intervalWeeks:r.intervalWeeks,weekdays:integers(r.weekdays,0,6,true),months:integers(r.months,1,12,false),defaultPortions:quantity(r.defaultPortions),priority:r.priority,...(r.kind==='purchase'?{confirmation:(r.confirmation??'required') as 'required'|'optional'}:{}),exceptions};
  });
}
/** Resolve one date without changing rule defaults. */
export function occurrence(rule:Recurrence,date:string):{date:string;portions:string;ruleId:string;kind:Recurrence['kind'];targetId:string;mealTypeId:string|null;priority:Recurrence['priority'];confirmation?:'required'|'optional'}|null {
  const selected=dateValue(date), anchor=dateValue(rule.anchorDate);
  if (selected.epoch<anchor.epoch) return null;
  const day=new Date(selected.epoch).getUTCDay(), anchorDay=new Date(anchor.epoch).getUTCDay();
  const weeks=Math.floor((selected.epoch-(anchor.epoch-anchorDay*dayMs))/(7*dayMs));
  if (weeks%rule.intervalWeeks!==0 || !rule.weekdays.includes(day) || (rule.months.length && !rule.months.includes(new Date(selected.epoch).getUTCMonth()+1))) return null;
  const exception=rule.exceptions.find(x=>x.date===date); if (exception?.skip) return null;
  return {date,portions:exception?.portions ?? rule.defaultPortions,ruleId:rule.id,kind:rule.kind,targetId:rule.targetId,mealTypeId:rule.mealTypeId,priority:rule.priority,...(rule.kind==='purchase'?{confirmation:rule.confirmation??'required'}:{})};
}
/** Flexible choices are suggestions until usage is explicitly confirmed. */
export function evaluateConflicts(rules:Recurrence[],meals:MealForConflicts[],startDate:string,endDate:string,repetition:RepetitionRule[]):PlanConflict[] {
  const start=dateValue(startDate).epoch,end=dateValue(endDate).epoch;
  if (end<start || (end-start)/dayMs>366) throw new RangeError('Invalid plan period');
  const relevant=meals.filter(m=>m.kind==='scheduled'||m.used===true);
  const conflicts:PlanConflict[]=[];
  for(let day=start;day<=end;day+=dayMs) {
    const date=new Date(day).toISOString().slice(0,10);
    for (const rule of rules) {
      const scheduled=occurrence(rule,date);
      if (scheduled?.kind==='dish' && !relevant.some(m=>m.date===date&&m.mealTypeId===scheduled.mealTypeId&&m.recipeId===scheduled.targetId)) conflicts.push({severity:rule.priority==='required'?'hard':'soft',code:'required_missing',date,ruleId:rule.id});
    }
  }
  for(const constraint of repetition) {
    if (!idPattern.test(constraint.recipeId) || !Number.isInteger(constraint.maxPerWeek) || constraint.maxPerWeek<1 || constraint.maxPerWeek>100 || !['hard','soft'].includes(constraint.severity)) throw new RangeError('Invalid repetition rule');
    const weeks=new Map<number,number>();
    for (const meal of relevant) {
      if (meal.recipeId!==constraint.recipeId || meal.date===null) continue;
      const epoch=dateValue(meal.date).epoch;
      if (epoch<start||epoch>end) continue;
      const week=epoch-new Date(epoch).getUTCDay()*dayMs; weeks.set(week,(weeks.get(week)??0)+1);
    }
    for (const [week,count] of weeks) if (count>constraint.maxPerWeek) conflicts.push({severity:constraint.severity,code:'repetition_limit',date:new Date(week).toISOString().slice(0,10),recipeId:constraint.recipeId});
  }
  return conflicts;
}
/** Counts people separately from six-place recipe portion equivalents. */
export function attendanceSummary(profiles:{id:string;portionEquivalent:string}[],selection:{memberIds:string[];guests:{name:string;portionEquivalent:string}[];eatingOut:boolean;memberStatuses?:{memberId:string;status:'present'|'absent'|'eating_out'}[]}):{headcount:number;portions:string} {
  if (!Array.isArray(profiles)||!Array.isArray(selection.memberIds)||!Array.isArray(selection.guests)||typeof selection.eatingOut!=='boolean'||new Set(selection.memberIds).size!==selection.memberIds.length) throw new RangeError('Invalid attendance');
  const members=new Map(profiles.map(profile=>[profile.id,profile]));
  if (members.size!==profiles.length) throw new RangeError('Duplicate member');
  const selected=new Set(selection.memberIds);
  const statuses=new Map<string,'present'|'absent'|'eating_out'>();
  if (selection.memberStatuses!==undefined) {
    if (!Array.isArray(selection.memberStatuses)||selection.memberStatuses.length>selection.memberIds.length) throw new RangeError('Invalid member statuses');
    for (const entry of selection.memberStatuses) {
      if (!entry || typeof entry!=='object' || Object.keys(entry).some(key=>key!=='memberId'&&key!=='status') || typeof entry.memberId!=='string' || !selected.has(entry.memberId) || statuses.has(entry.memberId) || !['present','absent','eating_out'].includes(entry.status)) throw new RangeError('Invalid member status');
      statuses.set(entry.memberId,entry.status);
    }
  }
  let total=0n, present=0;
  const add=(value:string)=>{if (typeof value!=='string' || !/^\d{1,4}(?:\.\d{1,6})?$/.test(value)) throw new RangeError('Invalid portion equivalent'); const [w,f='']=value.split('.');total+=BigInt(w)*1_000_000n+BigInt(f.padEnd(6,'0'));};
  for(const id of selection.memberIds) {const member=members.get(id);if (!member) throw new RangeError('Unknown member');if ((statuses.get(id)??'present')==='present') {add(member.portionEquivalent);present++;}}
  for(const guest of selection.guests) {if (typeof guest.name!=='string'||!guest.name.trim()||guest.name.length>120) throw new RangeError('Invalid guest');add(guest.portionEquivalent);}
  if (selection.eatingOut) return {headcount:0,portions:'0.000000'};
  return {headcount:present+selection.guests.length,portions:`${total/1_000_000n}.${String(total%1_000_000n).padStart(6,'0')}`};
}
