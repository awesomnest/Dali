import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ownerUrl = process.env.PREPARATION_GRAPH_TEST_OWNER_URL;
const runtimeUrl = process.env.PREPARATION_GRAPH_TEST_RUNTIME_URL;
const redisUrl = process.env.PREPARATION_GRAPH_TEST_REDIS_URL;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));

function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, encoding: 'utf8',
  });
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

test('preparation rebases on approved plan and reservations release safely', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
  const owner=new pg.Client({connectionString:ownerUrl}); let server;
  try {
    await owner.connect(); migrate();
    const adult=await seedSession(owner,'ADULT');
    await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Fridge',type:'fridge'}]}})]);
    execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});
    const live=await startServer(); server=live.server;
    const user=client(live.base,{dali_session:adult.access}); await user('/auth/csrf');
    const plan=await user('/plans','POST',{data:{startDate:'2026-12-01',endDate:'2026-12-07',mode:'scheduled',meals:[]}}); assert.equal(plan.status,201,JSON.stringify(plan));
    assert.equal((await user(`/plans/${plan.data.id}/approve`,'POST',{revision:1})).status,201);
    const item={ingredientId:'d4110000-0000-4000-8000-000000000001',variantId:null,location:'Fridge',unit:'g'};
    const opened=await user('/inventory/events','POST',{idempotencyKey:'graph-open',kind:'opening',...item,quantity:'1000',confidence:'exact',uncertainty:'',reason:'count',source:'manual'}); assert.equal(opened.status,201,JSON.stringify(opened));
    const reserved=await user('/inventory/reservations','POST',{idempotencyKey:'graph-reserve',...item,quantity:'100',reason:'prep'});assert.equal(reserved.status,201,JSON.stringify(reserved));
    const node={id:randomUUID(),recipeId:null,recipeVersion:null,targetPortions:'4',actualPortions:null,plannedAt:'2026-12-10T10:00:00Z',status:'planned',storage:null,defrostAt:null,reservationIds:[reserved.data.id]};
    const graph=await user('/preparations','POST',{sourcePlanId:plan.data.id,sourcePlanRevision:1,nodes:[node],edges:[]});assert.equal(graph.status,201,JSON.stringify(graph));assert.equal(graph.data.needsRevalidation,false);
    const editedPlan=await user(`/plans/${plan.data.id}`,'PUT',{revision:1,data:plan.data.data}); assert.equal(editedPlan.status,200,JSON.stringify(editedPlan));
    assert.equal((await user(`/preparations/${graph.data.id}`)).data.needsRevalidation,true);
    const rebase={revision:1,sourcePlanId:plan.data.id,sourcePlanRevision:2,nodes:[node],edges:[]};
    assert.equal((await user(`/preparations/${graph.data.id}`,'PUT',rebase)).status,409);
    assert.equal((await user(`/plans/${plan.data.id}/approve`,'POST',{revision:2})).status,201);
    const rebased=await user(`/preparations/${graph.data.id}`,'PUT',rebase);assert.equal(rebased.status,200,JSON.stringify(rebased));assert.equal(rebased.data.needsRevalidation,false);assert.equal(rebased.data.nodes[0].id,node.id);
    const removed=await user(`/preparations/${graph.data.id}`,'PUT',{...rebase,revision:2,nodes:[{...node,reservationIds:[]}]});assert.equal(removed.status,200,JSON.stringify(removed));
    assert.equal(Number((await owner.query('SELECT count(*) FROM inventory_reservation_releases WHERE reservation_id=$1',[reserved.data.id])).rows[0].count),1);
    assert.equal((await user(`/preparations/${graph.data.id}`,'PUT',{...rebase,revision:3})).status,409);
    const releaseEvents=await owner.query("SELECT reserved_delta::text FROM inventory_events WHERE kind='release' AND source='preparation' AND ingredient_id=$1",[item.ingredientId]);assert.equal(releaseEvents.rowCount,1);assert.equal(releaseEvents.rows[0].reserved_delta,'-100.000000');
    // A component mapping may name only the target recipe version's ingredients.
    const recipeId=randomUUID();
    await owner.query("INSERT INTO recipes(id,state,current_version) VALUES($1,'accepted',1)",[recipeId]);
    await owner.query("INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,'{}',$2)",[recipeId,adult.id]);
    await owner.query('INSERT INTO recipe_version_ingredients(recipe_id,version,ingredient_id) VALUES($1,1,$2)',[recipeId,item.ingredientId]);
    const source={...node,id:randomUUID(),reservationIds:[]};
    const target={...node,id:randomUUID(),recipeId,recipeVersion:1,reservationIds:[]};
    const edge={id:randomUUID(),sourceId:source.id,targetId:target.id,quantity:'1'};
    const base={sourcePlanId:null,sourcePlanRevision:null,nodes:[source,target],edges:[edge]};
    const unknown=await user('/preparations','POST',base);assert.equal(unknown.status,201,JSON.stringify(unknown));assert.equal('replacesIngredientIds' in unknown.data.edges[0],false);
    const duplicate=await user(`/preparations/${unknown.data.id}`,'PUT',{...base,revision:1,edges:[{...edge,replacesIngredientIds:[item.ingredientId,item.ingredientId]}]});assert.equal(duplicate.status,400,JSON.stringify(duplicate));
    const unrelated=await user(`/preparations/${unknown.data.id}`,'PUT',{...base,revision:1,edges:[{...edge,replacesIngredientIds:['d4110000-0000-4000-8000-000000000002']}]});assert.equal(unrelated.status,400,JSON.stringify(unrelated));
    const mapped=await user(`/preparations/${unknown.data.id}`,'PUT',{...base,revision:1,edges:[{...edge,replacesIngredientIds:[item.ingredientId]}]});assert.equal(mapped.status,200,JSON.stringify(mapped));
    const secondSource={...source,id:randomUUID()};
    const duplicateClaims=await user(`/preparations/${unknown.data.id}`,'PUT',{...base,revision:2,nodes:[source,target,secondSource],edges:[{...edge,replacesIngredientIds:[item.ingredientId]},{id:randomUUID(),sourceId:secondSource.id,targetId:target.id,quantity:'1',replacesIngredientIds:[item.ingredientId]}]});assert.equal(duplicateClaims.status,400,JSON.stringify(duplicateClaims));
    const typeId=randomUUID(), mealId=randomUUID(), mealId2=randomUUID();
    const types=await user('/plans/meal-types','PUT',{revision:0,types:[{id:typeId,name:'Dinner',mode:'scheduled'}]});assert.equal(types.status,200,JSON.stringify(types));
    const linkedPlan=await user('/plans','POST',{data:{startDate:'2026-12-01',endDate:'2026-12-07',mode:'scheduled',meals:[{id:mealId,mealTypeId:typeId,kind:'scheduled',date:'2026-12-02',recipeId,recipeVersion:1,portions:'2',note:''},{id:mealId2,mealTypeId:typeId,kind:'scheduled',date:'2026-12-03',recipeId,recipeVersion:1,portions:'2',note:''}]}});assert.equal(linkedPlan.status,201,JSON.stringify(linkedPlan));
    assert.equal((await user(`/plans/${linkedPlan.data.id}/approve`,'POST',{revision:1})).status,201);
    const sameRecipe={...target,id:randomUUID()};
    const linkedBody={sourcePlanId:linkedPlan.data.id,sourcePlanRevision:1,nodes:[{...sameRecipe,mealId}],edges:[]};
    const linked=await user('/preparations','POST',linkedBody);assert.equal(linked.status,201,JSON.stringify(linked));assert.equal(linked.data.nodes[0].mealId,mealId);
    const duplicateLink=await user('/preparations','POST',{...linkedBody,nodes:[{...sameRecipe,id:randomUUID(),mealId}]});assert.equal(duplicateLink.status,409,JSON.stringify(duplicateLink));
    const attempts=await Promise.all([0,1].map(()=>user('/preparations','POST',{...linkedBody,nodes:[{...sameRecipe,id:randomUUID(),mealId:mealId2}]})));assert.deepEqual(attempts.map(result=>result.status).sort(),[201,409],JSON.stringify(attempts));
    const independent=await user('/preparations','POST',{...linkedBody,nodes:[{...sameRecipe,id:randomUUID()}]});assert.equal(independent.status,201,JSON.stringify(independent));
    const mismatched=await user('/preparations','POST',{...linkedBody,nodes:[{...sameRecipe,id:randomUUID(),mealId:randomUUID()}]});assert.equal(mismatched.status,400,JSON.stringify(mismatched));
    const detached=await user('/preparations','POST',{...linkedBody,sourcePlanId:null,sourcePlanRevision:null});assert.equal(detached.status,400,JSON.stringify(detached));
    const completedLinked=[{...sameRecipe,mealId,status:'completed',actualPortions:'4'}];
    await owner.query('UPDATE preparation_graphs SET nodes=$2 WHERE id=$1',[linked.data.id,JSON.stringify(completedLinked)]);
    const unlink=await user(`/preparations/${linked.data.id}`,'PUT',{...linkedBody,revision:1,nodes:[{...completedLinked[0],mealId:null}]});assert.equal(unlink.status,409,JSON.stringify(unlink));
    await owner.query("INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,2,'{}',$2)",[recipeId,adult.id]);
    const revisedData={...linkedPlan.data.data,meals:linkedPlan.data.data.meals.map(m=>m.id===mealId?{...m,recipeVersion:2}:m)};
    const revised=await user(`/plans/${linkedPlan.data.id}`,'PUT',{revision:1,data:revisedData});assert.equal(revised.status,200,JSON.stringify(revised));
    assert.equal((await user(`/plans/${linkedPlan.data.id}/approve`,'POST',{revision:2})).status,201);
    const newMealNode={...sameRecipe,id:randomUUID(),recipeVersion:2,mealId};
    const newProject=await user('/preparations','POST',{sourcePlanId:linkedPlan.data.id,sourcePlanRevision:2,nodes:[newMealNode],edges:[]});assert.equal(newProject.status,201,JSON.stringify(newProject));
    const duplicateCurrent=await user('/preparations','POST',{sourcePlanId:linkedPlan.data.id,sourcePlanRevision:2,nodes:[{...newMealNode,id:randomUUID()}],edges:[]});assert.equal(duplicateCurrent.status,409,JSON.stringify(duplicateCurrent));
    const staleClaim=await user('/preparations','POST',{sourcePlanId:linkedPlan.data.id,sourcePlanRevision:2,nodes:[{...sameRecipe,id:randomUUID(),mealId:mealId2}],edges:[]});assert.equal(staleClaim.status,201,JSON.stringify(staleClaim));
    const preserved=await user(`/preparations/${linked.data.id}`,'PUT',{...linkedBody,revision:1,sourcePlanRevision:2,nodes:completedLinked});assert.equal(preserved.status,200,JSON.stringify(preserved));assert.equal(preserved.data.nodes[0].recipeVersion,1);assert.equal(preserved.data.nodes[0].mealId,mealId);
    const increasedData={...revisedData,meals:revisedData.meals.map(m=>m.id===mealId2?{...m,portions:'6'}:m)};
    const increased=await user(`/plans/${linkedPlan.data.id}`,'PUT',{revision:2,data:increasedData});assert.equal(increased.status,200,JSON.stringify(increased));
    assert.equal((await user(`/plans/${linkedPlan.data.id}/approve`,'POST',{revision:3})).status,201);
    const beforeRebase=staleClaim.data.nodes;
    const tooSmall=await user(`/preparations/${staleClaim.data.id}`,'PUT',{sourcePlanId:linkedPlan.data.id,sourcePlanRevision:3,revision:1,nodes:beforeRebase,edges:[]});assert.equal(tooSmall.status,409,JSON.stringify(tooSmall));
    const adjusted=await user(`/preparations/${staleClaim.data.id}`,'PUT',{sourcePlanId:linkedPlan.data.id,sourcePlanRevision:3,revision:1,nodes:beforeRebase.map(n=>({...n,targetPortions:'6'})),edges:[]});assert.equal(adjusted.status,200,JSON.stringify(adjusted));assert.equal(adjusted.data.nodes[0].targetPortions,'6');
    const extra=await user('/preparations','POST',{sourcePlanId:linkedPlan.data.id,sourcePlanRevision:3,nodes:[{...newMealNode,id:randomUUID(),targetPortions:'2.5'}],edges:[]});assert.equal(extra.status,201,JSON.stringify(extra));
    const completed=[{...source,status:'completed',actualPortions:'4'},target];
    await owner.query('UPDATE preparation_graphs SET nodes=$2 WHERE id=$1',[unknown.data.id,JSON.stringify(completed)]);
    const frozen=await user(`/preparations/${unknown.data.id}`,'PUT',{...base,revision:2,nodes:completed,edges:[{...edge,replacesIngredientIds:[]}]});assert.equal(frozen.status,409,JSON.stringify(frozen));
  } finally { if(server)server.kill('SIGTERM'); await owner.end(); }
});
