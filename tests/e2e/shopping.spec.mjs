import { test, expect } from '@playwright/test';
const ingredient='11111111-1111-4111-8111-111111111111',listId='22222222-2222-4222-8222-222222222222',recipe='44444444-4444-4444-8444-444444444444',planId='55555555-5555-4555-8555-555555555555',mealId='66666666-6666-4666-8666-666666666666';
async function open(page,role='ADULT',seed=false){
 let list={id:listId,revision:1,sourcePlanId:null,sourcePlanRevision:null,needsRevalidation:false,items:[],warnings:[],flexibleUsage:[]};let checks=[{ingredientId:ingredient,variantId:null,location:'Pantry',unit:'g',quantity:'0',confidence:'unknown',revision:0,status:null}];const calls=[];if(seed)list={...list,sourcePlanId:planId,sourcePlanRevision:1,items:[{id:'33333333-3333-4333-8333-333333333333',ingredientId:ingredient,variantId:null,location:'Pantry',unit:'g',quantity:'180',generatedQuantity:'200',source:'generated',checked:false,unavailable:seed==='unavailable',store:'Local shop',productId:null,overridden:true,recurrences:[{ruleId:mealId,date:'2026-12-01',confirmation:'optional'}]}],flexibleUsage:[{mealId,portions:'2'}]};
 await page.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();calls.push({path,method,body:req.postDataJSON(),query:url.search});
  if(path==='/api/auth/me')return route.fulfill({json:{id:'adult',email:'synthetic@example.invalid',role,locale:'en'}});
  if(path==='/api/auth/csrf')return route.fulfill({json:{csrfToken:'test-token'}});
  if(path==='/api/household')return route.fulfill({json:{name:'Synthetic household'}});
  if(path==='/api/household/members'||path==='/api/household/accounts')return route.fulfill({json:[]});
  if(path==='/api/household/settings')return route.fulfill({json:{household:{kitchen:{storage:[{name:'Pantry',type:'pantry'}]}}}});
  if(path==='/api/plans/meal-types')return route.fulfill({json:{revision:1,types:[{id:'77777777-7777-4777-8777-777777777777',name:'Dinner',mode:'scheduled'}]}});
  if(path==='/api/plans')return route.fulfill({json:seed?[{id:planId,revision:1,approvedRevision:1,data:{startDate:'2026-12-01',endDate:'2026-12-07',meals:[{id:mealId,kind:'flexible',recipeId:recipe,portions:'4'}]}}]:[]});
  if(path==='/api/recipes')return route.fulfill({json:[{id:recipe,state:'accepted',version:1,data:{title:'Pasta',translations:{}}}]});
  if(path==='/api/recipes/imports')return route.fulfill({json:[]});
  if(path==='/api/recipes/view-preference')return route.fulfill({json:{view:'detailed'}});
  if(path==='/api/catalogue/ingredients')return route.fulfill({json:[{id:ingredient,nameEn:'Pasta',nameSk:'Cestoviny',canonicalUnit:'g'}]});
  if(path==='/api/catalogue/products'||path==='/api/catalogue/variants')return route.fulfill({json:[]});
  if(path==='/api/shopping/exceptions'&&method==='GET')return route.fulfill({json:{items:checks}});
  if(path==='/api/shopping/exceptions/respond'){const body=req.postDataJSON();expect(req.headers()['x-csrf-token']).toBe('test-token');checks=[{...checks[0],status:body.status,quantity:body.quantity,revision:1}];return route.fulfill({json:checks[0]});}
  if(path==='/api/recipes/discover')return route.fulfill({json:{items:[{recipeId:recipe,version:1,title:'Pasta',score:1,missing:[{ingredientId:ingredient,quantity:'100',unit:'g'}],availablePreparations:[]}]}});
  if(path==='/api/shopping/lists'&&method==='GET')return route.fulfill({json:seed?[list]:[]});
  if(path==='/api/shopping/lists'&&method==='POST')return route.fulfill({json:list});
  if(path===`/api/shopping/lists/${listId}`&&method==='GET')return route.fulfill({json:list});
  if(path===`/api/shopping/lists/${listId}`&&method==='PUT'){expect(req.headers()['x-csrf-token']).toBe('test-token');list={...list,revision:list.revision+1,items:req.postDataJSON().items};return route.fulfill({json:list});}
  if(path===`/api/shopping/lists/${listId}/recalculate`){list={...list,revision:list.revision+1,flexibleUsage:req.postDataJSON().flexibleUsage,items:list.items.map(item=>({...item,generatedQuantity:'250'}))};return route.fulfill({json:list});}
  if(path===`/api/shopping/lists/${listId}/confirm`){expect(req.headers()['x-csrf-token']).toBe('test-token');list={...list,revision:list.revision+1,items:list.items.map(item=>({...item,unavailable:req.postDataJSON().items.find(i=>i.itemId===item.id)?.unavailable??item.unavailable})),purchasedItemIds:req.postDataJSON().items.filter(i=>!i.unavailable).map(i=>i.itemId).filter(Boolean)};return route.fulfill({json:{list,events:[]}});}
  throw new Error(`Unexpected ${method} ${path}`);
 });await page.goto(new URL('/shopping', process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/').toString());return calls;
}
test('adults edit and confirm actual purchases, check stock and search in both locales',async({page})=>{
 const calls=await open(page);await expect(page.getByRole('link',{name:'Shopping',exact:true}).first()).toHaveAttribute('aria-current','page');const panel=page.getByRole('region',{name:'Shopping and discovery'});
 await panel.getByRole('button',{name:'Create list'}).press('Enter');await panel.getByRole('button',{name:'Add item',exact:true}).press('Enter');const item=panel.getByRole('group',{name:'Items 1'}).first();await item.getByLabel('Quantity',{exact:true}).fill('250');await panel.getByRole('button',{name:'Save changes'}).press('Enter');await expect(panel.getByText('Saved.',{exact:true})).toBeVisible();const save=calls.find(c=>c.method==='PUT'&&c.path.endsWith(listId));expect(save.body.items[0]).toMatchObject({ingredientId:ingredient,quantity:'250',source:'manual',overridden:true});
 const purchase=panel.getByRole('heading',{name:'Confirm actual purchases'}).locator('..');await purchase.getByLabel('Actual quantity').fill('300');await purchase.getByRole('button',{name:'Confirm purchase'}).press('Enter');await expect(panel.getByText('Purchase confirmed.')).toBeVisible();const confirm=calls.find(c=>c.path.endsWith('/confirm'));expect(confirm.body.items[0].quantity).toBe('300');expect(confirm.body.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/);await expect(purchase.getByLabel('Actual quantity')).toHaveCount(0);
 const stock=panel.getByRole('heading',{name:'Pasta · Pantry'}).locator('..');await stock.getByLabel('Response').selectOption('exact');await stock.getByLabel('Quantity').fill('125');await expect(stock.getByRole('button',{name:'Save stock check'})).toBeEnabled();await stock.getByRole('button',{name:'Save stock check'}).press('Enter');await expect(panel.getByText('Stock check saved.')).toBeVisible();expect(calls.find(c=>c.path.endsWith('/respond')).body).toMatchObject({status:'exact',quantity:'125',revision:0});await panel.getByLabel('Show skipped or postponed checks').check();await expect.poll(()=>calls.some(c=>c.path==='/api/shopping/exceptions'&&c.query.includes('includeDeferred=true'))).toBe(true);
 await panel.getByLabel('Minimum enjoyment rating').selectOption('4');await panel.getByLabel('Cuisine').fill('Slovak');await panel.getByLabel('Meal type').selectOption({label:'Dinner'});await panel.getByRole('button',{name:'Find recipes'}).press('Enter');await expect(panel.getByText('100 g')).toBeVisible();expect(calls.find(c=>c.path==='/api/recipes/discover').query).toContain('minRating=4');expect(calls.find(c=>c.path==='/api/recipes/discover').query).toContain('cuisine=Slovak');expect(calls.find(c=>c.path==='/api/recipes/discover').query).toContain('mealTypeId=77777777');await page.locator('header summary').click();await page.locator('header').getByLabel('Language').selectOption('sk');await expect(page.getByRole('heading',{name:'Nákup a vyhľadávanie'})).toBeVisible();await expect(page.getByRole('region',{name:'Nákup a vyhľadávanie'}).getByText('Chýbajúce suroviny:')).toBeVisible();
});
test('child sessions do not expose or request shopping',async({page})=>{const calls=await open(page,'CHILD');await expect(page.getByRole('link',{name:'Shopping',exact:true})).toHaveCount(0);expect(calls.some(c=>c.path.startsWith('/api/shopping')||c.path==='/api/recipes/discover')).toBe(false);});

test('recalculation keeps manually edited quantity and sends expected flexible portions',async({page})=>{const calls=await open(page,'ADULT',true);await expect(page.getByRole('link',{name:'Shopping',exact:true}).first()).toHaveAttribute('aria-current','page');const panel=page.getByRole('region',{name:'Shopping and discovery'});await panel.getByRole('button',{name:'Open list 22222222'}).press('Enter');await expect(panel.getByLabel('Pasta · Recipe portions')).toHaveValue('2');await panel.getByLabel('Pasta · Recipe portions').fill('1.5');await panel.getByRole('button',{name:'Recalculate'}).press('Enter');await expect(panel.getByText('Saved.',{exact:true})).toBeVisible();const request=calls.find(c=>c.path.endsWith('/recalculate'));expect(request.body.flexibleUsage).toEqual([{mealId,portions:'1.5'}]);const item=panel.getByRole('group',{name:'Items 1'}).first();await expect(item.getByLabel('Quantity',{exact:true})).toHaveValue('180');await expect(item.getByLabel('Store')).toHaveValue('Local shop');await expect(item.getByText('Recurring purchase · 2026-12-01 · Confirmation optional')).toBeVisible();});

test('unavailable items remain visible and can be reconfirmed when found',async({page})=>{const calls=await open(page,'ADULT','unavailable');await expect(page.getByRole('link',{name:'Shopping',exact:true}).first()).toHaveAttribute('aria-current','page');const panel=page.getByRole('region',{name:'Shopping and discovery'});await panel.getByRole('button',{name:'Open list 22222222'}).press('Enter');await expect(panel.getByText('Previously unavailable')).toBeVisible();const form=panel.getByRole('heading',{name:'Confirm actual purchases'}).locator('..');await expect(form.getByLabel('Unavailable')).toBeChecked();await form.getByLabel('Unavailable').uncheck();await form.getByRole('button',{name:'Confirm purchase'}).press('Enter');await expect(panel.getByText('Purchase confirmed.')).toBeVisible();expect(calls.find(c=>c.path.endsWith('/confirm')).body.items[0].unavailable).toBe(false);await expect(panel.getByText('Previously unavailable')).toHaveCount(0);});

for (const viewport of [{name:'mobile',width:375,height:812},{name:'desktop',width:1440,height:900}]) {
 test(`shopping navigation and pilot layout on ${viewport.name}`, async ({page}, testInfo) => {
  await page.setViewportSize({width:viewport.width,height:viewport.height});
  await open(page,'ADULT',true);
  const panel=page.getByRole('region',{name:'Shopping and discovery'});
  await expect(panel).toBeVisible();
  await panel.getByRole('button',{name:'Open list 22222222'}).press('Enter');
  await expect(panel.getByLabel('Pasta · Recipe portions')).toHaveValue('2');
  const nav=page.getByRole('navigation',{name:'Primary navigation'});
  await expect(nav.getByRole('link',{name:'Shopping',exact:true}).filter({visible:true})).toHaveAttribute('aria-current','page');
  await page.screenshot({path:testInfo.outputPath(`shopping-${viewport.name}.png`),fullPage:true});
 });
}

 test('route navigation preserves a shopping draft',async({page})=>{
  await open(page,'ADULT',true);const panel=page.getByRole('region',{name:'Shopping and discovery'});
  await panel.getByRole('button',{name:'Open list 22222222'}).click();
  await panel.getByRole('group',{name:'Items 1'}).first().getByLabel('Quantity',{exact:true}).fill('321');
  await page.getByRole('navigation',{name:'Primary navigation'}).getByRole('link',{name:'Recipes',exact:true}).click();
  await expect(page.getByRole('region',{name:'Recipes'})).toBeVisible();
  await page.getByRole('navigation',{name:'Primary navigation'}).getByRole('link',{name:'Shopping',exact:true}).click();
  await expect(panel.getByRole('group',{name:'Items 1'}).first().getByLabel('Quantity',{exact:true})).toHaveValue('321');
 });
