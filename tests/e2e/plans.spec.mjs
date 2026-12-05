import { test, expect } from '@playwright/test';

const planId='11111111-1111-4111-8111-111111111111', typeId='22222222-2222-4222-8222-222222222222', recipeId='33333333-3333-4333-8333-333333333333';
const mealIds=['44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555'];
const meal=(id,kind,date,note)=>({id,mealTypeId:typeId,kind,date,recipeId,recipeVersion:1,portions:'2',note});
async function open(page,role='ADULT') {
  const calls=[];
  let plan={id:planId,revision:1,approvedRevision:null,needsRevalidation:false,updatedAt:'2026-12-01T10:00:00Z',updatedBy:'adult',data:{startDate:'2026-12-01',endDate:'2026-12-07',mode:'flexible',shoppingDays:[1],meals:[meal(mealIds[0],'scheduled','2026-12-02','first'),meal(mealIds[1],'flexible',null,'second')],recurrences:[]}};
  let comments=[];
  await page.route('**/api/**',async route=>{
    const request=route.request(),path=new URL(request.url()).pathname,method=request.method();calls.push({path,method,body:request.postDataJSON()});
    if(path==='/api/auth/me')return route.fulfill({json:{id:'adult',email:'synthetic@example.invalid',role,locale:'en'}});
    if(path==='/api/auth/csrf')return route.fulfill({json:{csrfToken:'test-token'}});
    if(path==='/api/household')return route.fulfill({json:{name:'Synthetic household'}});
    if(path==='/api/household/members')return route.fulfill({json:[{id:'66666666-6666-4666-8666-666666666666',name:'Alex',ageGroup:'adult',portionEquivalent:'1',mealParticipation:[],dietaryConstraints:[],dietaryPreferences:[]}]});
    if(path==='/api/household/accounts')return route.fulfill({json:[]});
    if(path==='/api/catalogue/products')return route.fulfill({json:[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Milk',brand:'Synthetic'}]});
    if(path==='/api/recipes')return route.fulfill({json:[{id:recipeId,state:'accepted',version:1,data:{title:'Pasta',translations:{}}}]});
    if(path==='/api/plans/meal-types')return route.fulfill({json:{revision:1,types:[{id:typeId,name:'Brunch',mode:'scheduled'},{id:'77777777-7777-4777-8777-777777777777',name:'Snacks',mode:'flexible'},{id:'88888888-8888-4888-8888-888888888888',name:'Staples',mode:'staples'},{id:'99999999-9999-4999-8999-999999999999',name:'Disabled',mode:'disabled'}]}});
    if(path==='/api/plans'&&method==='GET')return route.fulfill({json:[plan]});
    if(path===`/api/plans/${planId}`&&method==='GET')return route.fulfill({json:{...plan,history:[{revision:1,actorId:'adult',createdAt:'2026-12-01T10:00:00Z',data:plan.data}]}});
    if(path===`/api/plans/${planId}`&&method==='PUT'){expect(request.headers()['x-csrf-token']).toBe('test-token');const body=request.postDataJSON();expect(body.revision).toBe(1);plan={...plan,revision:2,data:body.data,needsRevalidation:true};return route.fulfill({json:plan});}
    if(path===`/api/plans/${planId}/comments`&&method==='GET')return route.fulfill({json:comments});
    if(path===`/api/plans/${planId}/comments`&&method==='POST'){comments=[{id:'1',actorId:'adult',text:request.postDataJSON().text,createdAt:'2026-12-01'}];return route.fulfill({json:comments[0]});}
    if(path===`/api/plans/${planId}/conflicts`)return route.fulfill({json:{conflicts:[]}});
    if(path===`/api/plans/${planId}/approve`)return route.fulfill({status:409,json:{message:'conflict'}});
    throw new Error(`Unexpected ${method} ${path}`);
  });
  await page.goto(new URL('/plan', process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/').toString());return calls;
}

test('adults edit and reorder a flexible plan, comment, and see approval conflicts in both locales',async({page})=>{
  const calls=await open(page);

  const panel=page.getByRole('region',{name:'Meal planner',exact:true}).first();
  await panel.getByRole('button',{name:/View plan:/}).press('Enter');
  await expect(panel.getByText('A flexible option is not a confirmed meal until marked used.')).toBeVisible();
  const mode=panel.locator('form.household-form').locator('select').first();
  await mode.selectOption('staples');
  await expect(panel.getByText(/Staples-only mode focuses/)).toBeVisible();
  await expect(panel.getByRole('button',{name:'Add meal',exact:true})).toHaveCount(0);
  await mode.selectOption('disabled');
  await expect(panel.getByRole('button',{name:'Add recurrence'})).toHaveCount(0);
  await mode.selectOption('flexible');
  await expect(panel.getByRole('button',{name:'Move up 2'})).toBeVisible();
  await panel.getByRole('button',{name:'Add meal',exact:true}).click();
  const addedType=panel.getByLabel('Meal type 3');
  await expect(addedType.locator('option', {hasText:'Staples'})).toBeDisabled();
  await expect(addedType.locator('option', {hasText:'Disabled'})).toBeDisabled();
  await addedType.selectOption({label:'Snacks (Flexible pool)'});
  await expect(panel.getByLabel('Meal scheduling 3')).toHaveValue('flexible');
  await panel.getByRole('button',{name:'Remove 3'}).click();
  await panel.getByRole('button',{name:'Move up 2'}).press('Enter');
  await panel.getByRole('group',{name:'Default shopping days'}).getByLabel('Sunday').check();
  await panel.getByRole('button',{name:'Add weekly override'}).click();
  const override=panel.getByRole('group',{name:'Weekly shopping overrides 1'});
  await override.getByLabel('Week starting Monday').fill('2026-11-30');
  await override.getByLabel('Sunday').check();
  await expect(panel.getByRole('button',{name:'Approve this revision'})).toBeDisabled();
  await panel.getByRole('button',{name:'Save plan'}).press('Enter');
  await expect(panel.getByText('Plan saved.')).toBeVisible();
  const save=calls.find(c=>c.method==='PUT'&&c.path===`/api/plans/${planId}`);
  expect(save.body.data.shoppingDays).toEqual([1,7]);expect(save.body.data.weeklyShoppingOverrides).toEqual([{weekStart:'2026-11-30',shoppingDays:[7]}]);
  expect(save.body.data.meals.map(m=>m.id)).toEqual([mealIds[1],mealIds[0]]);expect(save.body.data.meals[0].date).toBeNull();
  await panel.getByLabel('Add a comment').fill('Please check portions');await panel.getByRole('button',{name:'Post comment'}).press('Enter');await expect(panel.getByText(/Please check portions/)).toBeVisible();
  await panel.getByRole('button',{name:'Approve this revision'}).press('Enter');await expect(panel.getByRole('alert')).toContainText('Reload and review');
  await page.locator('header summary').click();await page.locator('header').getByLabel('Language').selectOption('sk');await expect(page.getByRole('heading',{name:'Plánovanie jedál',level:2})).toBeVisible();
});

test('child sessions do not expose or request plans',async({page})=>{const calls=await open(page,'CHILD');await expect(page.getByRole('region',{name:'Meal planner',exact:true})).toHaveCount(0);await expect(page.getByRole('link',{name:'Plan',exact:true})).toHaveCount(0);expect(calls.some(c=>c.path.startsWith('/api/plans'))).toBe(false);});


test('purchase recurrence confirmation is editable by keyboard in both locales',async({page})=>{
 const calls=await open(page);
 const panel=page.getByRole('region',{name:'Meal planner',exact:true}).first();await panel.getByRole('button',{name:/View plan:/}).press('Enter');
 await panel.getByRole('button',{name:'Add recurrence'}).press('Enter');await panel.getByLabel('Recurring item').selectOption('purchase');
 await panel.getByLabel('Recipe or product ID').selectOption({label:'Milk · Synthetic'});await panel.getByLabel('Tuesday').last().check();
 await panel.getByLabel('Purchase confirmation').selectOption('optional');await panel.getByRole('button',{name:'Save plan'}).press('Enter');
 await expect(panel.getByText('Plan saved.')).toBeVisible();const save=calls.find(c=>c.method==='PUT'&&c.path===`/api/plans/${planId}`);
 expect(save.body.data.recurrences[0].confirmation).toBe('optional');
 await page.locator('header summary').click();await page.locator('header').getByLabel('Language').selectOption('sk');await expect(page.getByLabel('Potvrdenie nákupu')).toHaveValue('optional');
 await expect(page.getByText('Voliteľný nákup možno vynechať. Zásoby sa zmenia až po potvrdení skutočného nákupu.')).toBeVisible();
});
