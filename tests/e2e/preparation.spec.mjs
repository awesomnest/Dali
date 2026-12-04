import { test, expect } from '@playwright/test';
const recipeId='33333333-3333-4333-8333-333333333333', memberId='66666666-6666-4666-8666-666666666666';
async function open(page,role='ADULT'){
 const calls=[];let projects=[],executions=[];
 await page.route('**/api/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname,method=req.method();calls.push({path,method,body:req.postDataJSON()});
  if(path==='/api/auth/me')return route.fulfill({json:{id:'adult',email:'synthetic@example.invalid',role,locale:'en'}});
  if(path==='/api/auth/csrf')return route.fulfill({json:{csrfToken:'test-token'}});
  if(path==='/api/household')return route.fulfill({json:{name:'Synthetic household'}});
  if(path==='/api/household/members')return route.fulfill({json:[{id:memberId,name:'Alex',ageGroup:'adult',portionEquivalent:'1',mealParticipation:[],dietaryConstraints:[],dietaryPreferences:[]}]});
  if(path==='/api/household/accounts')return route.fulfill({json:[]});
  if(path==='/api/household/settings')return route.fulfill({json:{household:{kitchen:{storage:[{name:'Fridge',type:'fridge'}]}}}});
  if(path==='/api/plans')return route.fulfill({json:[]});
  if(path==='/api/recipes')return route.fulfill({json:[{id:recipeId,state:'accepted',version:1,data:{title:'Roast',basePortions:'4',translations:{}}}]});
  if(path==='/api/catalogue/ingredients')return route.fulfill({json:[]});
  if(path==='/api/inventory/balances'||path==='/api/inventory/batches'||path==='/api/inventory/reservations')return route.fulfill({json:[]});
  if(path==='/api/preparations'&&method==='GET')return route.fulfill({json:projects});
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
