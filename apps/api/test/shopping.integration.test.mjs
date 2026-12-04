import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ownerUrl = process.env.SHOPPING_TEST_OWNER_URL;
const runtimeUrl = process.env.SHOPPING_TEST_RUNTIME_URL;
const redisUrl = process.env.SHOPPING_TEST_REDIS_URL;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));

function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, encoding: 'utf8',
  });
}

async function migrateStage(throughInventory) {
  const stage = await mkdtemp(join(tmpdir(), 'dali-e11-migrations-'));
  try {
    await mkdir(join(stage, 'migrations'));
    await cp(join(api, 'prisma/schema.prisma'), join(stage, 'schema.prisma'));
    for (const name of await readdir(join(api, 'prisma/migrations'))) {
      if (/^\d{14}_/.test(name) && name >= '20261204130000_shopping') continue;
      await cp(join(api, 'prisma/migrations', name), join(stage, 'migrations', name), { recursive: true });
    }
    const config = join(stage, 'prisma.config.ts');
    await writeFile(config, "export default { schema: 'schema.prisma', migrations: { path: 'migrations' }, datasource: { url: process.env.DATABASE_URL } };\n");
    migrate('--config', config);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

async function availablePort() {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}

function client(base, cookies = {}) {
  const jar = { ...cookies };
  return async (path, method = 'GET', body, csrf = true) => {
    const headers = { cookie: Object.entries(jar).map(([key, value]) => `${key}=${value}`).join('; ') };
    if (csrf && method !== 'GET' && jar.dali_csrf) headers['x-csrf-token'] = jar.dali_csrf;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const [key, value] = pair.split('=');
      jar[key] = value;
    }
    return { status: response.status, data: await response.json() };
  };
}

async function seedSession(owner, role) {
  const id = randomUUID();
  const access = createHash('sha256').update(id).digest('hex');
  const digest = value => createHash('sha256').update(value).digest('hex');
  await owner.query('INSERT INTO users (id,email,password_hash,role) VALUES ($1,$2,$3,$4)',
    [id, role.toLowerCase() + '-' + id + '@example.invalid', 'unused-test-session-hash', role]);
  await owner.query(`
    INSERT INTO auth_sessions (id,family_id,user_id,token_hash,access_hash,access_expires_at,expires_at,family_expires_at)
    VALUES ($1,$2,$3,$4,$5,now()+interval '15 minutes',now()+interval '7 days',now()+interval '30 days')`,
  [randomUUID(), randomUUID(), id, digest(randomUUID()), digest(access)]);
  return { id, access };
}

async function startServer() {
  const port = await availablePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['dist/main.js'], {
    cwd: api,
    env: {
      ...process.env, DATABASE_URL: runtimeUrl, REDIS_URL: redisUrl, API_HOST: '127.0.0.1', API_PORT: String(port),
      NODE_ENV: 'test', COOKIE_SECURE: 'false', PRIVACY_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    },
    stdio: 'ignore',
  });

  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(base + '/ready')).ok) return { base, server }; } catch { /* Starting. */ }
    if (server.exitCode !== null) break;
    await delay(100);
  }
  server.kill('SIGTERM');
  throw new Error('API did not start');
}

test('shopping upgrade, revisions, purchases and idempotency', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
 const owner=new pg.Client({connectionString:ownerUrl}),runtime=new pg.Client({connectionString:runtimeUrl});let server;
 try {
  await owner.connect();await migrateStage();const adult=await seedSession(owner,'ADULT'),child=await seedSession(owner,'CHILD'),admin=await seedSession(owner,'ADMIN');const recipeId=randomUUID(),planId=randomUUID(),mealId=randomUUID(),flexId=randomUUID(),ingredientId='d4110000-0000-4000-8000-000000000001';
  await owner.query('INSERT INTO recipes(id,state,current_version) VALUES($1,$2,1)',[recipeId,'accepted']);await owner.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)',[recipeId,JSON.stringify({title:'Synthetic pasta',basePortions:'4',ingredients:[{ingredientId,quantity:'400',unit:'g',scaling:{mode:'linear'}}]}),adult.id]);
  await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Fridge',type:'fridge'}]}})]);
  const productId=randomUUID(),variantId=randomUUID();await owner.query('INSERT INTO catalogue_products(id,data) VALUES($1,$2)',[productId,JSON.stringify({name:'Preferred pasta',brand:'Synthetic'})]);await owner.query('INSERT INTO catalogue_variants(id,data,product_id,ingredient_id) VALUES($1,$2,$3,$4)',[variantId,JSON.stringify({mappingStatus:'confirmed'}),productId,ingredientId]);await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Fridge',type:'fridge'}]},purchasing:{stores:[{name:'Local primary',kind:'primary'}],preferredProducts:[{product:'Preferred pasta',brand:'Synthetic'}],staples:[]}})]);
  const data={startDate:'2026-12-07',endDate:'2026-12-13',mode:'flexible',shoppingDays:[1],weeklyShoppingOverrides:[],meals:[{id:mealId,recipeId,recipeVersion:1,portions:'4',kind:'scheduled'},{id:flexId,recipeId,recipeVersion:1,portions:'4',kind:'flexible'}],recurrences:[],repetitionRules:[]};await owner.query('INSERT INTO meal_plans(id,current_revision,approved_revision,updated_by) VALUES($1,1,1,$2)',[planId,adult.id]);await owner.query('INSERT INTO meal_plan_revisions(plan_id,revision,data,actor_id) VALUES($1,1,$2,$3)',[planId,JSON.stringify(data),adult.id]);
  assert.match(migrate(),/20261204130000_shopping/);execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});await runtime.connect();await assert.rejects(runtime.query('DELETE FROM shopping_purchase_events'),{code:'42501'});
  const live=await startServer();server=live.server;const user=client(live.base,{dali_session:adult.access}),restricted=client(live.base,{dali_session:child.access}),administrator=client(live.base,{dali_session:admin.access});await user('/auth/csrf');await restricted('/auth/csrf');await administrator('/auth/csrf');assert.equal((await restricted('/shopping/lists')).status,403);
  assert.equal((await user('/inventory/events','POST',{idempotencyKey:'opening',kind:'opening',ingredientId,variantId:null,location:'Fridge',unit:'g',quantity:'100',confidence:'exact',uncertainty:'',reason:'count',source:'manual'})).status,201);
  const created=await user('/shopping/lists','POST',{sourcePlanId:planId,flexibleUsage:[{mealId:flexId,portions:'2'}]});assert.equal(created.status,201,JSON.stringify(created));assert.equal(created.data.items.length,1);assert.equal(Number(created.data.items[0].quantity),500);assert.equal(created.data.items[0].store,'Local primary');assert.equal(created.data.items[0].productId,productId);assert.equal(created.data.items[0].variantId,variantId);
  const executionId=randomUUID();await owner.query('INSERT INTO recipe_executions(id,actor_id,recipe_id,recipe_version,occurred_at,data) VALUES($1,$2,$3,1,now(),$4)',[executionId,adult.id,recipeId,JSON.stringify({planId,mealId,planRevision:1,actualPortions:'4',plannedPortions:'4'})]);const afterCooking=await user('/shopping/lists','POST',{sourcePlanId:planId,flexibleUsage:[{mealId:flexId,portions:'2'}]});assert.equal(afterCooking.status,201,JSON.stringify(afterCooking));assert.equal(Number(afterCooking.data.items[0].quantity),100);const replacementId=randomUUID();await owner.query('INSERT INTO recipes(id,state,current_version) VALUES($1,$2,1)',[replacementId,'accepted']);await owner.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)',[replacementId,JSON.stringify({title:'Replacement',basePortions:'4',ingredients:[{ingredientId,quantity:'1000',unit:'g',scaling:{mode:'linear'}}]}),adult.id]);const replacement={...data,meals:[{...data.meals[0],recipeId:replacementId}]};await owner.query('INSERT INTO meal_plan_revisions(plan_id,revision,data,actor_id) VALUES($1,2,$2,$3)',[planId,JSON.stringify(replacement),adult.id]);await owner.query('UPDATE meal_plans SET current_revision=2,approved_revision=2 WHERE id=$1',[planId]);const replacementList=await user('/shopping/lists','POST',{sourcePlanId:planId,flexibleUsage:[]});assert.equal(replacementList.status,201,JSON.stringify(replacementList));assert.equal(Number(replacementList.data.items[0].quantity),900);assert.ok(replacementList.data.warnings.includes('execution_review'));await owner.query('UPDATE meal_plans SET current_revision=1,approved_revision=1 WHERE id=$1',[planId]);await owner.query('INSERT INTO recipe_execution_corrections(id,execution_id,actor_id,reason) VALUES($1,$2,$3,$4)',[randomUUID(),executionId,adult.id,'Synthetic correction']);
  const disabledType=randomUUID(),disabledData={...data,meals:data.meals.map(m=>({...m,mealTypeId:disabledType}))};await owner.query('UPDATE plan_meal_types SET types=$1',[JSON.stringify([{id:disabledType,name:'Paused',mode:'disabled'}])]);await owner.query('UPDATE meal_plan_revisions SET data=$3 WHERE plan_id=$1 AND revision=$2',[planId,1,JSON.stringify(disabledData)]);const disabled=await user('/shopping/lists','POST',{sourcePlanId:planId,flexibleUsage:[]});assert.equal(disabled.status,201,JSON.stringify(disabled));assert.equal(disabled.data.items.length,0);
  const staplesOnly={...data,mode:'staples'};await owner.query('UPDATE meal_plan_revisions SET data=$3 WHERE plan_id=$1 AND revision=$2',[planId,1,JSON.stringify(staplesOnly)]);const inactive=await user('/shopping/lists','POST',{sourcePlanId:planId,flexibleUsage:[{mealId:flexId,portions:'2'}]});assert.equal(inactive.status,201,JSON.stringify(inactive));assert.equal(inactive.data.items.length,0);assert.ok(inactive.data.warnings.includes('flexible_usage_stale'));await owner.query('UPDATE meal_plan_revisions SET data=$3 WHERE plan_id=$1 AND revision=$2',[planId,1,JSON.stringify(data)]);
  const line={...created.data.items[0],quantity:'650',overridden:true,store:'Local'};const saved=await user(`/shopping/lists/${created.data.id}`,'PUT',{revision:1,items:[line]});assert.equal(saved.status,200,JSON.stringify(saved));assert.equal((await user(`/shopping/lists/${created.data.id}`,'PUT',{revision:1,items:[line]})).status,409);
  const recalculated=await user(`/shopping/lists/${created.data.id}/recalculate`,'POST',{revision:2,flexibleUsage:[{mealId:flexId,portions:'2'}]});assert.equal(recalculated.status,201,JSON.stringify(recalculated));assert.equal(recalculated.data.items[0].quantity,'650');assert.equal(recalculated.data.items[0].store,'Local');
  const confirm={idempotencyKey:'purchase-1',revision:3,items:[{itemId:line.id,ingredientId,variantId:null,location:'Fridge',unit:'g',quantity:'620',unavailable:false}]};const result=await user(`/shopping/lists/${created.data.id}/confirm`,'POST',confirm);assert.equal(result.status,201,JSON.stringify(result));assert.equal(result.data.events[0].quantity,'620.000000');const retry=await user(`/shopping/lists/${created.data.id}/confirm`,'POST',confirm);assert.equal(retry.status,201);assert.equal(retry.data.events[0].eventId,result.data.events[0].eventId);assert.equal((await user(`/shopping/lists/${created.data.id}/confirm`,'POST',{...confirm,idempotencyKey:'different',revision:4})).status,409);assert.equal(Number((await owner.query('SELECT SUM(delta) AS total FROM inventory_events WHERE ingredient_id=$1',[ingredientId])).rows[0].total),720);
  const feedData=(lineId)=>({lineId,lineVersion:1,updatedAt:'2026-12-03T00:00:00Z',deleted:false,receiptId:randomUUID(),productId:randomUUID(),variantId:null,classification:'food',quantity:'0.5',unit:'KG',merchantId:null,merchantLabel:null,purchaseDate:'2026-12-03'});
  const importFirst=randomUUID(),importEvent=randomUUID();await owner.query(`INSERT INTO inventory_events(id,command_key,actor_id,kind,ingredient_id,location,unit,delta,confidence,uncertainty,reason,source) VALUES($1,$2,$3,'purchase',$4,'Fridge','g',500,'exact','','Synthetic import','monet')`,[importEvent,'imported',admin.id,ingredientId]);await owner.query(`INSERT INTO monet_purchase_reviews(line_id,line_version,updated_at,data,applied_version,applied_ingredient_id,applied_location,applied_unit,applied_quantity,last_event_id) VALUES($1,1,now(),$2,1,$3,'Fridge','g',500,$4)`,[importFirst,JSON.stringify(feedData(importFirst)),ingredientId,importEvent]);
  const importList=await administrator('/shopping/lists','POST',{sourcePlanId:null,flexibleUsage:[]});const before=Number((await owner.query('SELECT SUM(delta) AS total FROM inventory_events WHERE ingredient_id=$1',[ingredientId])).rows[0].total);const importedConfirm=await administrator(`/shopping/lists/${importList.data.id}/confirm`,'POST',{idempotencyKey:'import-first',revision:1,items:[{itemId:null,ingredientId,variantId:null,location:'Fridge',unit:'g',quantity:'500',unavailable:false,monetLineId:importFirst}]});assert.equal(importedConfirm.status,201,JSON.stringify(importedConfirm));assert.equal(Number((await owner.query('SELECT SUM(delta) AS total FROM inventory_events WHERE ingredient_id=$1',[ingredientId])).rows[0].total),before);
  const localList=await administrator('/shopping/lists','POST',{sourcePlanId:null,flexibleUsage:[]});const localConfirm=await administrator(`/shopping/lists/${localList.data.id}/confirm`,'POST',{idempotencyKey:'local-first',revision:1,items:[{itemId:null,ingredientId,variantId:null,location:'Fridge',unit:'g',quantity:'500',unavailable:false}]});assert.equal(localConfirm.status,201,JSON.stringify(localConfirm));const localFirst=randomUUID();await owner.query('INSERT INTO monet_purchase_reviews(line_id,line_version,updated_at,data) VALUES($1,1,now(),$2)',[localFirst,JSON.stringify(feedData(localFirst))]);const afterLocal=Number((await owner.query('SELECT SUM(delta) AS total FROM inventory_events WHERE ingredient_id=$1',[ingredientId])).rows[0].total);const linked=await administrator(`/monet/review/${localFirst}/link`,'POST',{eventId:localConfirm.data.events[0].eventId,confirmed:true});assert.equal(linked.status,201,JSON.stringify(linked));assert.equal(Number((await owner.query('SELECT SUM(delta) AS total FROM inventory_events WHERE ingredient_id=$1',[ingredientId])).rows[0].total),afterLocal);
  const roast=randomUUID(),wrap=randomUUID(),graphPlan=randomUUID(),roastNode=randomUUID(),wrapNode=randomUUID(),wrapMeal=randomUUID(),garlic='d4110000-0000-4000-8000-000000000003',eggs='d4110000-0000-4000-8000-000000000002';
  for(const [id,title,ingredients] of [[roast,'Roast',[{ingredientId:garlic,quantity:'400',unit:'g',scaling:{mode:'linear'}}]],[wrap,'Wrap',[{ingredientId:garlic,quantity:'400',unit:'g',scaling:{mode:'linear'}},{ingredientId:eggs,quantity:'4',unit:'piece',scaling:{mode:'linear'}}]]]){await owner.query('INSERT INTO recipes(id,state,current_version) VALUES($1,$2,1)',[id,'accepted']);await owner.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)',[id,JSON.stringify({title,basePortions:'4',ingredients}),adult.id]);}
  const graphData={...data,meals:[{id:wrapMeal,recipeId:wrap,recipeVersion:1,portions:'4',kind:'scheduled'}],recurrences:[{id:randomUUID(),kind:'purchase',targetId:eggs,mealTypeId:null,anchorDate:'2026-12-07',intervalWeeks:1,weekdays:[1],months:[],defaultPortions:'2',priority:'required',confirmation:'optional',exceptions:[]} ]};await owner.query('INSERT INTO meal_plans(id,current_revision,approved_revision,updated_by) VALUES($1,1,1,$2)',[graphPlan,adult.id]);await owner.query('INSERT INTO meal_plan_revisions(plan_id,revision,data,actor_id) VALUES($1,1,$2,$3)',[graphPlan,JSON.stringify(graphData),adult.id]);
  const graphId=randomUUID();await owner.query('INSERT INTO preparation_graphs(id,revision,source_plan_id,source_plan_revision,nodes,edges,actor_id) VALUES($1,1,$2,1,$3,$4,$5)',[graphId,graphPlan,JSON.stringify([{id:roastNode,recipeId:roast,recipeVersion:1,targetPortions:'4',actualPortions:null,status:'planned'},{id:wrapNode,recipeId:wrap,recipeVersion:1,mealId:wrapMeal,targetPortions:'4',actualPortions:null,status:'planned'}]),JSON.stringify([{id:randomUUID(),sourceId:roastNode,targetId:wrapNode,quantity:'2',replacesIngredientIds:[garlic]}]),adult.id]);
  const garlicItem={ingredientId:garlic,variantId:null,location:'Fridge',unit:'g'};assert.equal((await user('/inventory/events','POST',{idempotencyKey:'garlic-opening',kind:'opening',...garlicItem,quantity:'200',confidence:'exact',uncertainty:'',reason:'count',source:'manual'})).status,201);const allocated=await user('/inventory/reservations','POST',{idempotencyKey:'garlic-own',...garlicItem,quantity:'100',reason:'planned'});assert.equal(allocated.status,201);await owner.query('INSERT INTO preparation_reservation_bindings(reservation_id,graph_id) VALUES($1,$2)',[allocated.data.id,graphId]);assert.equal((await user('/inventory/reservations','POST',{idempotencyKey:'garlic-other',...garlicItem,quantity:'50',reason:'other'})).status,201);
  assert.equal((await user('/inventory/events','POST',{idempotencyKey:'egg-unknown',kind:'opening',ingredientId:eggs,variantId:null,location:'Fridge',unit:'piece',quantity:'3',confidence:'unknown',uncertainty:'Synthetic uncertain count',reason:'count',source:'manual'})).status,201);
  const generated=await user('/shopping/lists','POST',{sourcePlanId:graphPlan,flexibleUsage:[]});assert.equal(generated.status,201,JSON.stringify(generated));assert.equal(Number(generated.data.items.find(i=>i.ingredientId===garlic).quantity),250);assert.equal(Number(generated.data.items.find(i=>i.ingredientId===eggs).quantity),6);assert.ok(generated.data.warnings.includes('stock_confidence_review'));assert.equal(generated.data.items.find(i=>i.ingredientId===eggs).recurrences[0].confirmation,'optional');
  await owner.query(`INSERT INTO inventory_events(id,command_key,actor_id,kind,ingredient_id,location,unit,delta,confidence,uncertainty,reason,source,created_at) VALUES($1,$2,$3,'correction',$4,'Fridge','piece',-1,'exact','','Synthetic exact count','stock-check',clock_timestamp())`,[randomUUID(),'egg-count',adult.id,eggs]);const counted=await user('/shopping/lists','POST',{sourcePlanId:graphPlan,flexibleUsage:[]});assert.equal(counted.status,201,JSON.stringify(counted));assert.equal(Number(counted.data.items.find(i=>i.ingredientId===eggs).quantity),4);assert.ok(!counted.data.warnings.includes('stock_confidence_review'));
  await owner.query(`UPDATE preparation_graphs SET nodes=nodes || $2::jsonb WHERE id=$1`,[graphId,JSON.stringify([{id:randomUUID(),recipeId:wrap,recipeVersion:1,targetPortions:'4',actualPortions:null,status:'planned'}])]);const independent=await user('/shopping/lists','POST',{sourcePlanId:graphPlan,flexibleUsage:[]});assert.equal(independent.status,201,JSON.stringify(independent));assert.equal(Number(independent.data.items.find(i=>i.ingredientId===garlic).quantity),650);assert.equal(Number(independent.data.items.find(i=>i.ingredientId===eggs).quantity),8);assert.ok(independent.data.warnings.includes('preparation_review'));
  const overridden={...generated.data.items.find(i=>i.ingredientId===garlic),quantity:'450',store:'Preferred',overridden:true};assert.equal((await user(`/shopping/lists/${generated.data.id}`,'PUT',{revision:1,items:[overridden]})).status,200);const changed={...graphData,meals:[],recurrences:[]};await owner.query('INSERT INTO meal_plan_revisions(plan_id,revision,data,actor_id) VALUES($1,2,$2,$3)',[graphPlan,JSON.stringify(changed),adult.id]);await owner.query('UPDATE meal_plans SET current_revision=2,approved_revision=2 WHERE id=$1',[graphPlan]);const replanned=await user(`/shopping/lists/${generated.data.id}/recalculate`,'POST',{revision:2,flexibleUsage:[]});assert.equal(replanned.status,201,JSON.stringify(replanned));assert.equal(replanned.data.items.find(i=>i.id===overridden.id).quantity,'450');assert.equal(replanned.data.items.find(i=>i.id===overridden.id).generatedQuantity,'0');
  const rebasedPlan=randomUUID(),rebasedMeal=randomUUID(),rebasedRecipe=randomUUID(),rebasedNode=randomUUID(),chicken='d4110000-0000-4000-8000-000000000004';await owner.query('INSERT INTO recipes(id,state,current_version) VALUES($1,$2,1)',[rebasedRecipe,'accepted']);await owner.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)',[rebasedRecipe,JSON.stringify({title:'Synthetic chicken',basePortions:'4',ingredients:[{ingredientId:chicken,quantity:'400',unit:'g',scaling:{mode:'linear'}}]}),adult.id]);const priorPlan={...data,mode:'scheduled',meals:[{id:rebasedMeal,recipeId:rebasedRecipe,recipeVersion:1,portions:'4',kind:'scheduled'}],recurrences:[]},rebasedData={...priorPlan,meals:[{...priorPlan.meals[0],portions:'6'}]};await owner.query('INSERT INTO meal_plans(id,current_revision,approved_revision,updated_by) VALUES($1,2,2,$2)',[rebasedPlan,adult.id]);await owner.query('INSERT INTO meal_plan_revisions(plan_id,revision,data,actor_id) VALUES($1,1,$2,$4),($1,2,$3,$4)',[rebasedPlan,JSON.stringify(priorPlan),JSON.stringify(rebasedData),adult.id]);await owner.query('INSERT INTO recipe_executions(id,actor_id,recipe_id,recipe_version,occurred_at,data) VALUES($1,$2,$3,1,now(),$4)',[randomUUID(),adult.id,rebasedRecipe,JSON.stringify({planId:rebasedPlan,mealId:rebasedMeal,planRevision:1,plannedPortions:'4',actualPortions:'4'})]);await owner.query('INSERT INTO preparation_graphs(id,revision,source_plan_id,source_plan_revision,nodes,edges,actor_id) VALUES($1,2,$2,2,$3,$4,$5)',[randomUUID(),rebasedPlan,JSON.stringify([{id:rebasedNode,recipeId:rebasedRecipe,recipeVersion:1,mealId:rebasedMeal,targetPortions:'4',actualPortions:'4',status:'completed'}]),JSON.stringify([]),adult.id]);const rebasedList=await user('/shopping/lists','POST',{sourcePlanId:rebasedPlan,flexibleUsage:[]});assert.equal(rebasedList.status,201,JSON.stringify(rebasedList));assert.equal(Number(rebasedList.data.items.find(i=>i.ingredientId===chicken).quantity),600);assert.ok(rebasedList.data.warnings.includes('execution_review'));await owner.query(`UPDATE preparation_graphs SET nodes=$2 WHERE source_plan_id=$1`,[rebasedPlan,JSON.stringify([{id:rebasedNode,recipeId:rebasedRecipe,recipeVersion:1,mealId:rebasedMeal,targetPortions:'4',actualPortions:null,status:'planned'}])]);const outdatedTarget=await user('/shopping/lists','POST',{sourcePlanId:rebasedPlan,flexibleUsage:[]});assert.equal(outdatedTarget.status,201,JSON.stringify(outdatedTarget));assert.equal(Number(outdatedTarget.data.items.find(i=>i.ingredientId===chicken).quantity),600);assert.ok(outdatedTarget.data.warnings.includes('preparation_review'));
  const standalone=await user('/shopping/lists','POST',{sourcePlanId:null,flexibleUsage:[]});assert.equal(standalone.status,201);const manual={id:randomUUID(),ingredientId,variantId:null,location:'Fridge',unit:'g',quantity:'10',generatedQuantity:null,source:'manual',checked:false,unavailable:false,store:'',productId:null,overridden:true};assert.equal((await user(`/shopping/lists/${standalone.data.id}`,'PUT',{revision:1,items:[manual]})).status,200);const unavailable=await user(`/shopping/lists/${standalone.data.id}/confirm`,'POST',{idempotencyKey:'unavailable',revision:2,items:[{itemId:manual.id,ingredientId,variantId:null,location:'Fridge',unit:'g',quantity:'10',unavailable:true}]});assert.equal(unavailable.status,201,JSON.stringify(unavailable));assert.equal(unavailable.data.list.items[0].unavailable,true);assert.equal(unavailable.data.events.length,0);const unexpected=await user(`/shopping/lists/${standalone.data.id}/confirm`,'POST',{idempotencyKey:'unexpected',revision:3,items:[{itemId:null,ingredientId,variantId:null,location:'Fridge',unit:'g',quantity:'10',unavailable:false}]});assert.equal(unexpected.status,201,JSON.stringify(unexpected));
 } finally {server?.kill('SIGTERM');await runtime.end().catch(()=>{});await owner.end().catch(()=>{});}
});
