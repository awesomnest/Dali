import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeHistory } from '../dist/feedback/history-domain.js';
import { discoverRecipes } from '../dist/shopping/discovery-domain.js';
const base={recipeId:'recipe',recipeVersion:1,mealTypeId:null,planId:null,mealId:null,participation:[],portions:{reference:'4',planned:'4',actual:'4',stored:'0'},favourite:false,rejected:false,corrected:false};
test('confirmed cross-week executions distinguish enjoyment, taste, cleanup and negative signals',()=>{
 const entries=[{...base,executionId:'a',occurredAt:'2026-01-05T12:00:00.000Z',localDate:'2026-01-05',utcOffsetMinutes:60,ratings:[{actorId:'adult1',enjoyment:5,cookAgain:'yes',details:{taste:5,cleanup:1}},{actorId:'adult2',enjoyment:3,cookAgain:'no',details:{taste:3,cleanup:2}}]}, {...base,executionId:'b',occurredAt:'2026-01-12T12:00:00.000Z',localDate:'2026-01-12',utcOffsetMinutes:60,ratings:[]}];
 const [s]=summarizeHistory(entries);assert.equal(s.executionCount,2);assert.equal(s.lastExecutedAt,'2026-01-12T12:00:00.000Z');assert.deepEqual(s.enjoyment,{sum:8,count:2,average:4});assert.equal(s.taste.average,4);assert.equal(s.cleanup.average,1.5);assert.equal(s.negativeCount,1);assert.deepEqual(s.weeklyFrequency,[{weekStart:'2026-01-05',count:1},{weekStart:'2026-01-12',count:1}]);
});
test('missing feedback is unknown and no implicit rejection is invented',()=>{
 const [s]=summarizeHistory([{...base,executionId:'a',occurredAt:'2026-01-05T12:00:00.000Z',localDate:null,utcOffsetMinutes:null,ratings:[]}]);assert.equal(s.enjoyment.average,null);assert.equal(s.taste.average,null);assert.equal(s.negativeCount,0);assert.equal(s.rejected,false);assert.equal(s.unknownWeekCount,1);assert.deepEqual(summarizeHistory([{...base,executionId:'c',occurredAt:'2026-01-05T12:00:00.000Z',corrected:true,ratings:[{actorId:'adult',enjoyment:1,cookAgain:'no',details:{}}]}]),[]);const [rejected]=summarizeHistory([],[{recipeId:'explicit',favourite:false,rejected:true}]);assert.equal(rejected.executionCount,0);assert.equal(rejected.rejected,true);
});
test('local discovery uses mean adult enjoyment and preserves unknown ratings',()=>{
 const rec={id:'a',version:1,favourite:false,data:{title:'Soup',locale:'en',source:'',basePortions:'1',ingredients:[],instructions:{detailed:'',concise:''},translations:{},timing:{total:null,active:null,rest:null,ferment:null,marinade:null,defrost:null},equipment:[],yield:'',storage:''}};
 const unknown={...rec,id:'b'};const rated={...rec,rating:{sum:9,count:2}};
 assert.equal(discoverRecipes([rated,unknown],[],[],{locale:'en'}).find(x=>x.recipeId==='b').rating,null);
 assert.deepEqual(discoverRecipes([rated,unknown],[],[],{locale:'en',minRating:4}).map(x=>x.recipeId),['a']);
 assert.equal(discoverRecipes([rated],[],[],{locale:'en',minRating:5}).length,0);
 assert.throws(()=>discoverRecipes([rated],[],[],{locale:'en',minRating:0}),RangeError);
});
