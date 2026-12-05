import { test, expect } from '@playwright/test';
const ingredientId='d4110000-0000-4000-8000-000000000001', planId='12345678-1234-4234-8234-123456789012', planMealId='87654321-4321-4321-8321-210987654321';
const substituteId='d4110000-0000-4000-8000-000000000002';
const recipeId='33333333-3333-4333-8333-333333333333', memberId='66666666-6666-4666-8666-666666666666';
async function open(page,role='ADULT',seed=false){
 const calls=[];const graphId='77777777-7777-4777-8777-777777777777',batchId='99999999-9999-4999-8999-999999999999',sourceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',targetId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',edgeId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';const node=(id)=>({id,recipeId,recipeVersion:1,targetPortions:'2',actualPortions:null,plannedAt:'2026-12-01T10:00:00.000Z',status:'planned',storage:null,defrostAt:null,reservationIds:[]});let projects=seed?[{id:graphId,revision:1,sourcePlanId:seed==='bound'?planId:null,sourcePlanRevision:seed==='bound'?1:null,nodes:[node(sourceId),{...node(targetId),...(seed==='bound'?{mealId:planMealId}:{})}],edges:[{id:edgeId,sourceId,targetId,quantity:'1'}],conflicts:[],batchReservations:[]}]:[],executions=[];
 await page.route('**/api/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname,method=req.method();calls.push({path,method,body:req.postDataJSON()});
  if(path==='/api/auth/me')return route.fulfill({json:{id:'adult',email:'synthetic@example.invalid',role,locale:'en'}});
  if(path==='/api/auth/csrf')return route.fulfill({json:{csrfToken:'test-token'}});
  if(path==='/api/household')return route.fulfill({json:{name:'Synthetic household'}});
  if(path==='/api/household/members')return route.fulfill({json:[{id:memberId,name:'Alex',ageGroup:'adult',portionEquivalent:'1',mealParticipation:[],dietaryConstraints:[],dietaryPreferences:[]}]});
  if(path==='/api/household/accounts')return route.fulfill({json:[]});
  if(path==='/api/household/settings')return route.fulfill({json:{household:{kitchen:{storage:[{name:'Fridge',type:'fridge'}]}}}});
  if(path==='/api/plans')return route.fulfill({json:[{id:planId,revision:1,approvedRevision:1,data:{startDate:'2026-12-01',endDate:'2026-12-07',meals:[{id:planMealId,date:'2026-12-02',recipeId,recipeVersion:1,...(seed==='bound'?{attendance:{memberIds:[],guests:[],eatingOut:false}}:{})}]}}]});
  if(path==='/api/recipes')return route.fulfill({json:[{id:recipeId,state:'accepted',version:seed==='bound'?2:1,data:{title:'Roast',basePortions:seed==='bound'?'8':'4',ingredients:[{ingredientId,quantity:'100',unit:'g',scaling:{mode:'linear'}}],translations:{}}}]});
  if(path===`/api/recipes/${recipeId}/versions/1`)return route.fulfill({json:{id:recipeId,state:'accepted',version:1,data:{title:'Roast',basePortions:'4',ingredients:[{ingredientId,quantity:'100',unit:'g',scaling:{mode:'linear'}}],translations:{}}}});
  if(path==='/api/catalogue/ingredients')return route.fulfill({json:[{id:ingredientId,nameEn:'Pasta',nameSk:'Cestoviny'},{id:substituteId,nameEn:'Rice',nameSk:'Ryža'}]});
  if(path==='/api/inventory/batches')return route.fulfill({json:seed?[{id:batchId,name:'Roast batch',locations:[{location:'Fridge',available:'2'}]}]:[]});
  if(path==='/api/inventory/balances')return route.fulfill({json:seed==='substitution'?[{ingredientId:substituteId,variantId:null,location:'Fridge',unit:'g',available:'200',quantity:'200',reserved:'0',confidence:'exact',uncertainty:[]}]:[]});
  if(path==='/api/inventory/reservations')return route.fulfill({json:[]});
  if(path==='/api/preparations'&&method==='GET')return route.fulfill({json:projects});
  if(path===`/api/preparations/${graphId}`&&method==='GET')return route.fulfill({json:projects[0]});
  if(path===`/api/preparations/${graphId}`&&method==='PUT'){projects[0]={...projects[0],...req.postDataJSON(),revision:2};return route.fulfill({json:projects[0]});}
  if(path===`/api/preparations/${graphId}/batch-reservations`&&method==='POST'){const body=req.postDataJSON();const reservation={id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',graphId,nodeId:targetId,...body};projects[0].batchReservations.push(reservation);return route.fulfill({json:reservation});}
  if(path===`/api/preparations/${graphId}/batch-reservations/dddddddd-dddd-4ddd-8ddd-dddddddddddd/release`&&method==='POST'){projects[0].batchReservations=[];return route.fulfill({json:{}});}
  if(path==='/api/preparations'&&method==='POST'){expect(req.headers()['x-csrf-token']).toBe('test-token');projects=[{id:'77777777-7777-4777-8777-777777777777',revision:1,...req.postDataJSON(),conflicts:[]}];return route.fulfill({json:projects[0]});}
  if(path==='/api/executions'&&method==='GET')return route.fulfill({json:executions});
  if(path==='/api/executions'&&method==='POST'){expect(req.headers()['x-csrf-token']).toBe('test-token');const body=req.postDataJSON();executions=[{id:'88888888-8888-4888-8888-888888888888',recipeId:body.recipeId,recipeVersion:body.recipeVersion,occurredAt:body.occurredAt,data:body,corrected:false}];return route.fulfill({json:executions[0]});}
  throw new Error(`Unexpected ${method} ${path}`);
 });await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');return calls;
}
test('adults can create a project and confirm actual portions and participation in EN and SK',async({page})=>{
 const calls=await open(page);await page.getByRole('button',{name:'Preparation and cooking'}).press('Enter');const panel=page.getByRole('region',{name:'Preparation and cooking'});
 await panel.getByRole('button',{name:'New project'}).press('Enter');await panel.getByRole('button',{name:'Add preparation or meal'}).press('Enter');
 const node=panel.getByRole('group',{name:'Item 1'});await node.getByLabel('Recipe').selectOption({label:'Roast'});await node.getByLabel('Target portions').fill('6');await panel.getByRole('button',{name:'Save project'}).press('Enter');await expect(panel.getByRole('status')).toContainText('Saved.');
 const graph=calls.find(c=>c.method==='POST'&&c.path==='/api/preparations');expect(graph.body.nodes[0].targetPortions).toBe('6');
 const execution=panel.locator('form').last();await execution.getByRole('combobox',{name:'Recipe'}).selectOption({label:'Roast'});await execution.getByLabel('Planned portions').fill('6');await execution.getByLabel('Actually prepared portions').fill('5');await execution.getByLabel('Alex').selectOption('served');await execution.getByRole('button',{name:'Confirm cooking'}).press('Enter');await expect(panel.getByText('Cooking confirmed.')).toBeVisible();const request=calls.find(c=>c.method==='POST'&&c.path==='/api/executions').body;expect(request.referencePortions).toBe('4');expect(request.plannedPortions).toBe('6');expect(request.actualPortions).toBe('5');expect(request.servedMemberIds).toEqual([memberId]);expect(request.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/);
 await page.locator('header').getByLabel('Language').selectOption('sk');await expect(page.getByRole('heading',{name:'Príprava a varenie'})).toBeVisible();await expect(page.getByRole('region',{name:'Príprava a varenie'}).getByText('Skutočne pripravené porcie').first()).toBeVisible();
});
test('child sessions do not expose or request preparation',async({page})=>{const calls=await open(page,'CHILD');await expect(page.getByRole('button',{name:'Preparation and cooking'})).toHaveCount(0);expect(calls.some(c=>c.path.startsWith('/api/preparations')||c.path.startsWith('/api/executions'))).toBe(false);});

test('prepared batch reservation is shown, sent with consumption, and can be released',async({page})=>{const calls=await open(page,'ADULT',true);await page.getByRole('button',{name:'Preparation and cooking'}).press('Enter');const panel=page.getByRole('region',{name:'Preparation and cooking'});await panel.getByRole('button',{name:'Open 77777777'}).press('Enter');const edge=panel.getByRole('group',{name:'Reusable component links 1'});await edge.getByLabel('Select batch and location').selectOption({label:'Roast batch · Fridge · 2'});await edge.getByRole('button',{name:'Reserve prepared batch'}).press('Enter');await expect(edge.getByText('Reserved:',{exact:false})).toBeVisible();const reservationCall=calls.find(c=>c.path.endsWith('/batch-reservations')&&c.method==='POST');expect(reservationCall.body.quantity).toBe('1');const form=panel.locator('form').last();await form.getByRole('combobox',{name:'Recipe'}).selectOption({label:'Roast'});await form.getByLabel('Preparation project (optional)').selectOption('77777777-7777-4777-8777-777777777777');await form.getByLabel('Preparation or meal').selectOption('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');await form.getByRole('button',{name:'Add prepared component'}).press('Enter');await form.getByLabel('Prepared-batch reservation').selectOption('dddddddd-dddd-4ddd-8ddd-dddddddddddd');await form.getByRole('button',{name:'Confirm cooking'}).press('Enter');await expect(panel.getByText('Cooking confirmed.')).toBeVisible();const executionCall=calls.find(c=>c.path==='/api/executions'&&c.method==='POST');expect(executionCall.body.components[0]).toMatchObject({batchId:'99999999-9999-4999-8999-999999999999',location:'Fridge',quantity:'1',reservationId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'});await edge.getByRole('button',{name:'Release reservation'}).press('Enter');await expect(edge.getByText('Reserved:',{exact:false})).toHaveCount(0);});


test('component ingredient provenance is keyboard accessible and localized',async({page})=>{
 const calls=await open(page,'ADULT',true);await page.getByRole('button',{name:'Preparation and cooking'}).press('Enter');
 const panel=page.getByRole('region',{name:'Preparation and cooking'});await panel.getByRole('button',{name:/Open 77777777/}).press('Enter');
 const link=panel.getByRole('group',{name:'Reusable component links 1'});
 await expect(link.getByText('Ingredient mapping is unknown.')).toBeVisible();
 await link.getByLabel('I know which ingredients this component replaces').press('Space');
 await link.getByLabel('Pasta').press('Space');
 await panel.getByRole('button',{name:'Save project'}).press('Enter');
 await expect.poll(()=>calls.some(c=>c.method==='PUT'&&c.path==='/api/preparations/77777777-7777-4777-8777-777777777777')).toBe(true);
 const saved=calls.find(c=>c.method==='PUT'&&c.path==='/api/preparations/77777777-7777-4777-8777-777777777777');expect(saved.body.edges[0].replacesIngredientIds).toEqual([ingredientId]);
 await page.locator('header').getByLabel('Language').selectOption('sk');
 await expect(page.getByText('Suroviny nahradené touto zložkou')).toBeVisible();
 await expect(page.getByLabel('Cestoviny')).toBeChecked();
});


test('preparations explicitly link a plan meal and stay independent by default',async({page})=>{
 const calls=await open(page);await page.getByRole('button',{name:'Preparation and cooking'}).press('Enter');
 const panel=page.getByRole('region',{name:'Preparation and cooking'});await panel.getByRole('button',{name:'New project'}).press('Enter');
 await panel.locator('form').first().getByLabel('Source plan (optional)').selectOption(planId);await panel.getByRole('button',{name:'Add preparation or meal'}).press('Enter');
 const item=panel.getByRole('group',{name:'Item 1'});await expect(item.getByLabel('Linked plan meal')).toHaveValue('');
 await item.getByLabel('Linked plan meal').selectOption(planMealId);await panel.getByRole('button',{name:'Save project'}).press('Enter');
 await expect.poll(()=>calls.some(c=>c.method==='POST'&&c.path==='/api/preparations')).toBe(true);
 expect(calls.find(c=>c.method==='POST'&&c.path==='/api/preparations').body.nodes[0].mealId).toBe(planMealId);
 await page.locator('header').getByLabel('Language').selectOption('sk');await expect(page.getByText('Prepojené jedlo plánu')).toBeVisible();
});


test('linked cooking uses the approved meal, attendance and pinned recipe version',async({page})=>{
 const calls=await open(page,'ADULT','bound');await page.getByRole('button',{name:'Preparation and cooking'}).press('Enter');
 const panel=page.getByRole('region',{name:'Preparation and cooking'}), cooking=panel.locator('form').last();
 await cooking.getByLabel('Preparation project (optional)').selectOption('77777777-7777-4777-8777-777777777777');
 await cooking.getByLabel('Preparation or meal').selectOption('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
 await expect(cooking.getByLabel('Reference recipe portions')).toHaveValue('4');
 await expect(cooking.getByLabel('Source plan (optional)')).toBeDisabled();await expect(cooking.getByLabel('Planned meal (optional)')).toBeDisabled();
 await expect(cooking.getByLabel('Alex')).toHaveValue('absent');await expect(cooking.getByLabel('Alex').locator('option[value=served]')).toBeDisabled();
 await cooking.getByRole('button',{name:'Confirm cooking'}).press('Enter');
 await expect.poll(()=>calls.some(c=>c.method==='POST'&&c.path==='/api/executions')).toBe(true);
 const submitted=calls.find(c=>c.method==='POST'&&c.path==='/api/executions').body;expect(submitted.planId).toBe(planId);expect(submitted.mealId).toBe(planMealId);expect(submitted.recipeVersion).toBe(1);expect(submitted.eligibleMemberIds).toEqual([]);
});

test('actual ingredient override records a named substitution and reason',async({page})=>{const calls=await open(page,'ADULT','substitution');await page.getByRole('button',{name:'Preparation and cooking'}).press('Enter');const panel=page.getByRole('region',{name:'Preparation and cooking'}),form=panel.locator('form').last();await form.getByRole('combobox',{name:'Recipe'}).selectOption({label:'Roast'});await form.getByRole('button',{name:'Add ingredient from stock'}).press('Enter');const item=form.getByRole('group',{name:'Actual ingredients and substitutions 1'});await item.getByLabel('Recipe ingredient being used or replaced').selectOption(ingredientId);await expect(item.getByLabel('Reason for substitution')).toBeVisible();await item.getByLabel('Reason for substitution').fill('Pasta unavailable');await item.getByLabel('Quantity').fill('80');await form.getByRole('button',{name:'Confirm cooking'}).press('Enter');await expect(panel.getByText('Cooking confirmed.')).toBeVisible();const request=calls.find(c=>c.method==='POST'&&c.path==='/api/executions').body;expect(request.ingredients[0]).toMatchObject({ingredientId:substituteId,recipeIngredientId:ingredientId,quantity:'80',unit:'g',substitutionReason:'Pasta unavailable'});});

test.describe('execution local time',()=>{
 test.use({timezoneId:'Europe/Bratislava'});
 test('sends the entered date with its real local UTC offset',async({page})=>{
  const calls=await open(page);await page.getByRole('button',{name:'Preparation and cooking'}).press('Enter');
  const panel=page.getByRole('region',{name:'Preparation and cooking'}), cooking=panel.locator('form').last();
  await cooking.getByRole('combobox',{name:'Recipe'}).selectOption({label:'Roast'});
  await cooking.getByLabel('Cooking time').fill('2026-03-29T02:30');
  await cooking.getByRole('button',{name:'Confirm cooking'}).press('Enter');
  await expect(panel.getByRole('alert')).toBeVisible();
  expect(calls.some(c=>c.method==='POST'&&c.path==='/api/executions')).toBe(false);
  await cooking.getByLabel('Cooking time').fill('2026-01-05T00:15');
  await cooking.getByRole('button',{name:'Confirm cooking'}).press('Enter');
  await expect.poll(()=>calls.some(c=>c.method==='POST'&&c.path==='/api/executions')).toBe(true);
  expect(calls.find(c=>c.method==='POST'&&c.path==='/api/executions').body.occurredAt).toBe('2026-01-05T00:15:00+01:00');
  await expect(panel.getByText('Cooking confirmed.')).toBeVisible();
  await expect(cooking.getByRole('button',{name:'Confirm cooking'})).toBeEnabled();
  await cooking.getByLabel('Cooking time').fill('2026-07-05T00:15');
  await cooking.getByRole('button',{name:'Confirm cooking'}).press('Enter');
  await expect.poll(()=>calls.filter(c=>c.method==='POST'&&c.path==='/api/executions').length).toBe(2);
  expect(calls.filter(c=>c.method==='POST'&&c.path==='/api/executions')[1].body.occurredAt).toBe('2026-07-05T00:15:00+02:00');
 });
});
