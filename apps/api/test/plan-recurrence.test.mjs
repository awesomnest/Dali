import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRecurrences, occurrence, evaluateConflicts, attendanceSummary } from '../dist/planning/recurrence.js';

const rule={id:'11111111-1111-4111-8111-111111111111',kind:'dish',targetId:'22222222-2222-4222-8222-222222222222',mealTypeId:'33333333-3333-4333-8333-333333333333',anchorDate:'2026-01-05',intervalWeeks:1,weekdays:[1,3],months:[],defaultPortions:'4',priority:'required',exceptions:[{date:'2026-01-07',skip:false,portions:'2.5'},{date:'2026-01-12',skip:true}]};

test('weekday and date exceptions affect only the selected occurrence',()=>{
 const [r]=validateRecurrences([rule]);
 assert.equal(occurrence(r,'2026-01-05').portions,'4');
 assert.equal(occurrence(r,'2026-01-07').portions,'2.5');
 assert.equal(occurrence(r,'2026-01-12'),null);
 assert.equal(occurrence(r,'2026-01-14').portions,'4');
 assert.equal(r.defaultPortions,'4');assert.equal(rule.exceptions[0].portions,'2.5');
});
test('custom week interval and seasonal months limit recurrences',()=>{
 const [r]=validateRecurrences([{...rule,intervalWeeks:2,months:[1],exceptions:[]}]);
 assert.ok(occurrence(r,'2026-01-05')); assert.equal(occurrence(r,'2026-01-12'),null);
 assert.ok(occurrence(r,'2026-01-19')); assert.equal(occurrence(r,'2026-02-02'),null);
 assert.equal(occurrence(r,'2026-01-04'),null);
});
test('strict validation rejects impossible dates and duplicate exceptions',()=>{
 assert.deepEqual(validateRecurrences(undefined),[]);
 assert.throws(()=>validateRecurrences([{...rule,anchorDate:'2026-02-30'}]));
 assert.throws(()=>validateRecurrences([{...rule,weekdays:[1,1]}]));
 assert.throws(()=>validateRecurrences([{...rule,exceptions:[{date:'2026-01-07',skip:true},{date:'2026-01-07',skip:true}]}]));
 assert.throws(()=>validateRecurrences([{...rule,defaultPortions:'0'}]));
 assert.throws(()=>validateRecurrences([{...rule,exceptions:[{date:'2026-01-07',skip:true,portions:'1'}]}]));
});
test('hard and soft recurrence conflicts are explicit and flexible options do not count as used',()=>{
 const [r]=validateRecurrences([rule]);
 const meals=[{date:'2026-01-05',mealTypeId:r.mealTypeId,recipeId:r.targetId,kind:'flexible',used:false}];
 const conflicts=evaluateConflicts([r],meals,'2026-01-05','2026-01-07',[]);
 assert.equal(conflicts.filter(x=>x.code==='required_missing').length,2);
 const planned=[{...meals[0],kind:'scheduled'}, {...meals[0],date:'2026-01-07',kind:'scheduled'}];
 assert.equal(evaluateConflicts([r],planned,'2026-01-05','2026-01-07',[{recipeId:r.targetId,maxPerWeek:1,severity:'hard'}]).some(x=>x.code==='repetition_limit'&&x.severity==='hard'),true);
 assert.equal(evaluateConflicts([r],planned,'2026-01-05','2026-01-07',[{recipeId:r.targetId,maxPerWeek:1,severity:'soft'}]).some(x=>x.severity==='soft'),true);
});
test('attendance counts scoped members and guests with fixed precision; eating out excludes them',()=>{
 const profiles=[{id:'a',portionEquivalent:'1'},{id:'b',portionEquivalent:'0.67'},{id:'c',portionEquivalent:'0.33'}];
 const selection={memberIds:['a','b','c'],guests:[{name:'Guest',portionEquivalent:'0.5'}],eatingOut:false};
 assert.deepEqual(attendanceSummary(profiles,selection),{headcount:4,portions:'2.500000'});
 assert.deepEqual(attendanceSummary(profiles,{...selection,eatingOut:true}),{headcount:0,portions:'0.000000'});
 assert.deepEqual(attendanceSummary([{id:'zero',portionEquivalent:'00.00'}],{memberIds:['zero'],guests:[],eatingOut:false}),{headcount:1,portions:'0.000000'});
 assert.throws(()=>attendanceSummary(profiles,{...selection,memberIds:['a','a']}));
 assert.throws(()=>attendanceSummary(profiles,{...selection,memberIds:['unknown']}));
});

test('attendance distinguishes member absences and eating out within a meal',()=>{
 const profiles=[{id:'a',portionEquivalent:'1'},{id:'b',portionEquivalent:'1'},{id:'c',portionEquivalent:'0.67'},{id:'d',portionEquivalent:'0.67'},{id:'e',portionEquivalent:'0.66'}];
 const base={memberIds:['a','b','c','d','e'],guests:[{name:'Guest',portionEquivalent:'0.5'}],eatingOut:false};
 const breakfast={...base,memberStatuses:[{memberId:'d',status:'absent'},{memberId:'e',status:'eating_out'}]};
 assert.deepEqual(attendanceSummary(profiles,breakfast),{headcount:4,portions:'3.170000'});
 assert.deepEqual(attendanceSummary(profiles,base),{headcount:6,portions:'4.500000'});
 assert.deepEqual(attendanceSummary(profiles,{...breakfast,eatingOut:true}),{headcount:0,portions:'0.000000'});
 assert.throws(()=>attendanceSummary(profiles,{...base,memberStatuses:[{memberId:'a',status:'absent'},{memberId:'a',status:'present'}]}));
 assert.throws(()=>attendanceSummary(profiles,{...base,memberStatuses:[{memberId:'unknown',status:'absent'}]}));
 assert.throws(()=>attendanceSummary(profiles,{...base,memberStatuses:[{memberId:'a',status:'unknown'}]}));
});

test('purchase confirmation defaults to required and survives occurrence resolution',()=>{
 const purchase={...rule,kind:'purchase',mealTypeId:null};
 const [legacy]=validateRecurrences([purchase]);assert.equal(legacy.confirmation,'required');assert.equal(occurrence(legacy,'2026-01-05').confirmation,'required');
 const [optional]=validateRecurrences([{...purchase,confirmation:'optional'}]);assert.equal(optional.confirmation,'optional');assert.equal(occurrence(optional,'2026-01-07').confirmation,'optional');
 assert.equal(occurrence(purchase,'2026-01-05').confirmation,'required');
 assert.throws(()=>validateRecurrences([{...purchase,confirmation:'automatic'}]),/confirmation/i);
 assert.throws(()=>validateRecurrences([{...rule,confirmation:'optional'}]),/confirmation/i);
 assert.equal('confirmation' in occurrence(validateRecurrences([rule])[0],'2026-01-05'),false);
});
