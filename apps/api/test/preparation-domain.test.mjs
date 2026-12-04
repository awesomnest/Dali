import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzePreparationGraph } from '../dist/planning/preparation.js';

const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555'];
const node=(id,changes={})=>({id,recipeId:null,recipeVersion:null,targetPortions:'6',actualPortions:null,plannedAt:'2026-12-10T10:00:00Z',status:'planned',storage:null,defrostAt:null,reservationIds:[],...changes});
const edge=(id,sourceId,targetId,quantity)=>({id,sourceId,targetId,quantity});

test('shared roast quantities are summed once, with exact fractional shortage and propagated conflicts',()=>{
  const nodes=[node(ids[0],{actualPortions:'4.5'}),node(ids[1],{plannedAt:'2026-12-11T10:00:00Z'}),node(ids[2],{plannedAt:'2026-12-12T10:00:00Z'}),node(ids[3],{plannedAt:'2026-12-13T10:00:00Z'})];
  const edges=[edge(ids[0],ids[0],ids[1],'2.25'),edge(ids[1],ids[0],ids[2],'2.5'),edge(ids[2],ids[1],ids[3],'1')];
  const result=analyzePreparationGraph(nodes,edges);
  assert.ok(result.conflicts.some(c=>c.code==='shortage'&&c.nodeId===ids[0]&&c.shortage==='0.25'));
  assert.ok(result.conflicts.some(c=>c.code==='upstream_conflict'&&c.nodeId===ids[1]&&c.targetId===ids[3]));
  assert.deepEqual(result.releaseReservationIds,[]);
});

test('cycles, missing endpoints, duplicate identifiers and invalid decimal quantities are rejected',()=>{
  const nodes=[node(ids[0]),node(ids[1])];
  assert.throws(()=>analyzePreparationGraph(nodes,[edge(ids[2],ids[0],ids[1],'1'),edge(ids[3],ids[1],ids[0],'1')]),/cycle/i);
  assert.throws(()=>analyzePreparationGraph(nodes,[edge(ids[2],ids[0],ids[4],'1')]),/unknown/i);
  assert.throws(()=>analyzePreparationGraph([nodes[0],nodes[0]],[]),/duplicate/i);
  assert.throws(()=>analyzePreparationGraph(nodes,[edge(ids[2],ids[0],ids[1],'0.0000001')]),/quantity/i);
});

test('cancelled nodes release each reservation once and block dependent dishes',()=>{
  const nodes=[node(ids[0],{status:'cancelled',reservationIds:[ids[3],ids[4]]}),node(ids[1],{plannedAt:'2026-12-11T10:00:00Z'})];
  const result=analyzePreparationGraph(nodes,[edge(ids[2],ids[0],ids[1],'1')]);
  assert.deepEqual(result.releaseReservationIds,[ids[3],ids[4]]);
  assert.ok(result.conflicts.some(c=>c.code==='cancelled_dependency'&&c.targetId===ids[1]));
});

test('rescheduling and freezer storage surface timing and defrost conflicts',()=>{
  const nodes=[node(ids[0],{plannedAt:'2026-12-11T10:00:00Z',storage:{method:'freezer',storedAt:'2026-12-11T09:00:00Z'}}),node(ids[1])];
  let result=analyzePreparationGraph(nodes,[edge(ids[2],ids[0],ids[1],'1')]);
  assert.ok(result.conflicts.some(c=>c.code==='source_not_ready'));
  assert.ok(result.conflicts.some(c=>c.code==='storage_timing'));
  assert.ok(result.conflicts.some(c=>c.code==='defrost_required'));
  nodes[0]=node(ids[0],{plannedAt:'2026-12-09T10:00:00Z',storage:{method:'freezer',storedAt:'2026-12-09T12:00:00Z'},defrostAt:'2026-12-11T00:00:00Z'});
  result=analyzePreparationGraph(nodes,[edge(ids[2],ids[0],ids[1],'1')]);
  assert.ok(result.conflicts.some(c=>c.code==='defrost_timing'));
  nodes[0].defrostAt='2026-12-09T13:00:00Z';
  assert.deepEqual(analyzePreparationGraph(nodes,[edge(ids[2],ids[0],ids[1],'1')]).conflicts,[]);
});


test('impossible timestamps are rejected and storage must precede dependent consumption',()=>{
  assert.throws(()=>analyzePreparationGraph([node(ids[0],{plannedAt:'2026-02-30T00:00:00Z'})],[]),/timestamp/i);
  const nodes=[node(ids[0],{plannedAt:'2026-12-09T10:00:00Z',storage:{method:'fridge',storedAt:'2026-12-11T00:00:00Z'}}),node(ids[1])];
  assert.ok(analyzePreparationGraph(nodes,[edge(ids[2],ids[0],ids[1],'1')]).conflicts.some(c=>c.code==='storage_timing'&&c.targetId===ids[1]));
});


test('completed preparations require a recorded actual yield, including zero yield',()=>{
  assert.throws(()=>analyzePreparationGraph([node(ids[0],{status:'completed',actualPortions:null})],[]),/actual yield/i);
  assert.deepEqual(analyzePreparationGraph([node(ids[0],{status:'completed',actualPortions:'0'})],[]).conflicts,[]);
});

test('component ingredient provenance distinguishes unknown, none, and unique UUID mappings',()=>{
  const nodes=[node(ids[0]),node(ids[1])];
  const base=edge(ids[2],ids[0],ids[1],'1');
  assert.doesNotThrow(()=>analyzePreparationGraph(nodes,[base]));
  assert.doesNotThrow(()=>analyzePreparationGraph(nodes,[{...base,replacesIngredientIds:[]}]));
  assert.doesNotThrow(()=>analyzePreparationGraph(nodes,[{...base,replacesIngredientIds:[ids[3]]}]));
  assert.throws(()=>analyzePreparationGraph(nodes,[{...base,replacesIngredientIds:[ids[3],ids[3]]}]),/mapping/i);
  assert.throws(()=>analyzePreparationGraph(nodes,[{...base,replacesIngredientIds:['not-a-uuid']}]),/mapping/i);
});


test('linked meals require unique valid IDs while legacy nodes remain independent',()=>{
 const first=node(ids[0],{mealId:ids[3]}), second=node(ids[1]);
 assert.doesNotThrow(()=>analyzePreparationGraph([first,second],[]));
 assert.doesNotThrow(()=>analyzePreparationGraph([node(ids[0],{mealId:null}),second],[]));
 assert.throws(()=>analyzePreparationGraph([first,{...second,mealId:ids[3]}],[]),/duplicate linked meal/i);
 assert.throws(()=>analyzePreparationGraph([{...first,mealId:'not-a-uuid'}],[]),/linked meal/i);
});

test('historical completed nodes do not claim a current planned meal',()=>{
 const completed=node(ids[0],{mealId:ids[3],status:'completed',actualPortions:'2'});
 const planned=node(ids[1],{mealId:ids[3]});
 assert.doesNotThrow(()=>analyzePreparationGraph([completed,planned],[]));
 assert.throws(()=>analyzePreparationGraph([planned,node(ids[2],{mealId:ids[3]})],[]),/duplicate linked meal/i);
});

test('execution time retains a known local date and offset across UTC day boundaries',async()=>{
 const {executionTime}=await import('../dist/preparation/time.js');
 assert.deepEqual(executionTime('2026-01-05T00:15:00+01:00'),{occurredAt:'2026-01-04T23:15:00.000Z',localDate:'2026-01-05',utcOffsetMinutes:60});
 assert.deepEqual(executionTime('2026-01-04T23:45:00-05:30'),{occurredAt:'2026-01-05T05:15:00.000Z',localDate:'2026-01-04',utcOffsetMinutes:-330});
 assert.deepEqual(executionTime('2026-01-05T10:00:00Z'),{occurredAt:'2026-01-05T10:00:00.000Z',localDate:'2026-01-05',utcOffsetMinutes:0});
 assert.equal(executionTime('2026-01-05T10:00:00+14:00').utcOffsetMinutes,840);
 assert.equal(executionTime('2026-01-05T10:00:00-14:00').utcOffsetMinutes,-840);
 for(const invalid of ['2026-02-30T10:00:00Z','2026-01-05T10:00:00-00:00','2026-01-05T10:00:00','2026-01-05T10:00:00+25:00','2026-01-05T10:00:00+14:01','2026-01-05T10:00:00-14:01','2026-01-05T10:00:00+23:59'])assert.throws(()=>executionTime(invalid));
});
