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
