import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
process.env.DATABASE_URL ??= 'postgres://test:test@localhost/test';
process.env.REDIS_URL ??= 'redis://:test@localhost:6379';
process.env.PRIVACY_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
const { parsePlan, conflicts } = await import('../dist/planning/service.js');

const mealTypeId=randomUUID(), memberId=randomUUID();
function plan() { return {startDate:'2026-12-01',endDate:'2026-12-14',mode:'scheduled',shoppingDays:[1,7],weeklyShoppingOverrides:[{weekStart:'2026-11-30',shoppingDays:[]}],meals:[{id:randomUUID(),mealTypeId,kind:'scheduled',date:'2026-12-01',recipeId:null,recipeVersion:null,portions:'1.5',note:'',attendance:{memberIds:[memberId],guests:[],eatingOut:false,memberStatuses:[{memberId,status:'eating_out'}]}}]}; }
test('plan preserves shopping overrides and member attendance',()=>{const parsed=parsePlan(plan());assert.deepEqual(parsed.weeklyShoppingOverrides,[{weekStart:'2026-11-30',shoppingDays:[]}]);assert.equal(parsed.meals[0].attendance.memberStatuses[0].status,'eating_out');assert.deepEqual(conflicts(parsed),[]);});
test('plan rejects invalid shopping weekdays and overrides',()=>{let value=plan();value.shoppingDays=[0];assert.throws(()=>parsePlan(value));value=plan();value.weeklyShoppingOverrides[0].weekStart='2026-12-01';assert.throws(()=>parsePlan(value));});
test('plan rejects attendance status for unrelated member',()=>{const value=plan();value.meals[0].attendance.memberStatuses[0].memberId=randomUUID();assert.throws(()=>parsePlan(value));});

test('plan response derives scoped attendance from current profiles without mutating revision data',async()=>{
  const { getPlan }=await import('../dist/planning/service.js');
  const value=plan();
  const absent=randomUUID(), present=randomUUID();
  value.meals[0].attendance={memberIds:[memberId,absent,present],memberStatuses:[{memberId:absent,status:'absent'},{memberId,status:'eating_out'}],guests:[{name:'Guest',portionEquivalent:'0.333333'}],eatingOut:false};
  const original=JSON.stringify(value);
  const db={async query(sql) {
    if(sql.includes('FROM meal_plans p JOIN'))return {rowCount:1,rows:[{data:value}]};
    if(sql.includes('FROM household_members'))return {rows:[{id:memberId,portionEquivalent:'1.00'},{id:absent,portionEquivalent:'0.50'},{id:present,portionEquivalent:'0.75'}]};
    throw new Error('Unexpected query');
  }};
  const result=await getPlan(randomUUID(),db,false);
  assert.deepEqual(result.attendanceSummaries,[{mealId:value.meals[0].id,headcount:2,portions:'1.083333'}]);
  assert.equal(JSON.stringify(value),original);
  value.meals[0].attendance.eatingOut=true;
  assert.deepEqual((await getPlan(randomUUID(),db,false)).attendanceSummaries,[{mealId:value.meals[0].id,headcount:0,portions:'0.000000'}]);
});

test('inactive meal types block new or reassigned meals while preserving existing ones',async()=>{
  const {validateMealTypeModes}=await import('../dist/planning/service.js');
  const active=randomUUID(), inactive=randomUUID(), staples=randomUUID();
  const types=[{id:active,mode:'scheduled'},{id:inactive,mode:'disabled'},{id:staples,mode:'staples'}];
  const data=parsePlan(plan());
  data.meals[0].mealTypeId=inactive;
  assert.throws(()=>validateMealTypeModes(data,types));
  const previous=structuredClone(data);
  data.meals[0].note='Changed while preserving existing meal';
  assert.doesNotThrow(()=>validateMealTypeModes(data,types,previous));
  data.meals[0].mealTypeId=staples;
  assert.throws(()=>validateMealTypeModes(data,types,previous));
  data.meals[0].mealTypeId=active;
  assert.doesNotThrow(()=>validateMealTypeModes(data,types,previous));
  data.meals.push({...data.meals[0],id:randomUUID(),mealTypeId:inactive});
  assert.throws(()=>validateMealTypeModes(data,types,previous));
});
