import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { randomUUID, createHash } from 'node:crypto';
import pg from 'pg';
import { hash, argon2id } from 'argon2';

// URLs must point to a dedicated, freshly migrated test database and authenticated Redis.
const ownerUrl = process.env.SECURITY_TEST_OWNER_URL;
const runtimeUrl = process.env.SECURITY_TEST_RUNTIME_URL;
const redisUrl = process.env.SECURITY_TEST_REDIS_URL;
const enabled = Boolean(ownerUrl && runtimeUrl && redisUrl);
test('authentication, CSRF, role checks, rotation replay and audit atomicity', {skip: !enabled, timeout:30000}, async () => {
  const owner = new pg.Client({connectionString:ownerUrl}); await owner.connect();
  const runtime = new pg.Client({connectionString:runtimeUrl}); await runtime.connect();
  let child;
  try {
    assert.equal((await owner.query('SELECT count(*)::int AS n FROM users')).rows[0].n,0,'requires an empty test database');
    const password = 'synthetic-password-for-test'; const passwordHash=await hash(password,{type:argon2id});
    const adminEmail = 'admin@example.invalid';
    const claimCode = 'a'.repeat(32);
    const listener=createServer(); await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve)); const port=listener.address().port; await new Promise(resolve=>listener.close(resolve));
    child=spawn(process.execPath,['dist/main.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,DATABASE_URL:runtimeUrl,REDIS_URL:redisUrl,API_HOST:'127.0.0.1',API_PORT:String(port),NODE_ENV:'test',COOKIE_SECURE:'false',DALI_CLAIM_CODE:claimCode,PRIVACY_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64')},stdio:'ignore'});
    const base=`http://127.0.0.1:${port}`;
    for(let i=0;i<100;i++){ try {if((await fetch(base+'/health')).ok)break;}catch{} await new Promise(resolve=>setTimeout(resolve,100)); }
    let jar={};
    async function request(path,method='GET',body,csrf=true) {
      let headers={}; if(Object.keys(jar).length) headers.cookie=Object.entries(jar).map(([k,v])=>`${k}=${v}`).join('; ');
      if(body!==undefined) headers['content-type']='application/json';
      if(method!=='GET' && csrf && jar.dali_csrf) headers['x-csrf-token']=jar.dali_csrf;
      const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
      for(const entry of response.headers.getSetCookie()){const [pair]=entry.split(';');const [name,value]=pair.split('=');jar[name]=value;}
      return response;
    }
    assert.equal((await request('/auth/me')).status,401);
    let tokenResponse=await request('/auth/csrf'); let token=await tokenResponse.json(); assert.equal(token.csrfToken,jar.dali_csrf);
    assert.match(tokenResponse.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
    assert.deepEqual(await (await request('/auth/claim')).json(), {state:'claimable'});
    const claim = {code:claimCode,email:adminEmail,password,locale:'sk'};
    assert.equal((await request('/auth/claim','POST',claim,false)).status,403);
    assert.equal((await request('/auth/claim','POST',{...claim,code:'b'.repeat(32)})).status,403);
    await assert.rejects(runtime.query("INSERT INTO users (id,email,password_hash,role) VALUES($1,$2,$3,'ADMIN')",
      [randomUUID(),adminEmail,passwordHash]), e=>e.code==='42501');
    const attempts = await Promise.all([request('/auth/claim','POST',claim),request('/auth/claim','POST',claim)]);
    assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
    const accounts = (await owner.query('SELECT id,email,role,locale FROM users')).rows;
    assert.equal(accounts.length,1);
    const admin = accounts[0].id;
    assert.deepEqual(accounts[0],{id:admin,email:adminEmail,role:'ADMIN',locale:'sk'});
    assert.deepEqual(await (await request('/auth/claim')).json(), {state:'claimed'});
    assert.equal((await request('/auth/claim','POST',{...claim,email:'other@example.invalid'})).status,409);
    const bootstrapAudit = (await owner.query("SELECT actor_id,metadata FROM audit_events WHERE action='admin.bootstrap'")).rows;
    assert.deepEqual(bootstrapAudit,[{actor_id:admin,metadata:{}}]);
    for (const [email,role] of [['adult@example.invalid','ADULT'],['child@example.invalid','CHILD']]) {
      await owner.query('INSERT INTO users (id,email,password_hash,role) VALUES($1,$2,$3,$4)',[randomUUID(),email,passwordHash,role]);
    }

    assert.equal((await request('/auth/login','POST',{email:'admin@example.invalid',password},false)).status,403);
    assert.equal((await request('/auth/login','POST',{email:'admin@example.invalid',password:'incorrect'})).status,401);
    const initialLogin = await request('/auth/login','POST',{email:'admin@example.invalid',password});
    assert.equal(initialLogin.status,200);
    assert.match(initialLogin.headers.get('set-cookie'), /Max-Age=900/);
    const tokenHash = createHash('sha256').update(jar.dali_session).digest('hex');
    await owner.query("UPDATE auth_sessions SET access_expires_at=now()-interval '1 minute' WHERE access_hash=$1", [tokenHash]);
    assert.equal((await request('/auth/me')).status,401);
    assert.equal((await request('/auth/refresh','POST')).status,200);
    assert.equal((await (await request('/auth/me')).json()).role,'ADMIN');
    const refreshHash = createHash('sha256').update(jar.dali_refresh).digest('hex');
    await owner.query("UPDATE auth_sessions SET family_expires_at=now()-interval '1 minute' WHERE token_hash=$1", [refreshHash]);
    assert.equal((await request('/auth/me')).status,401);
    assert.equal((await request('/auth/refresh','POST')).status,401);
    assert.equal((await request('/auth/login','POST',{email:'admin@example.invalid',password})).status,200);
    const loggedOutRefresh = jar.dali_refresh;
    assert.equal((await request('/auth/logout','POST')).status,200);
    jar.dali_refresh = loggedOutRefresh;
    assert.equal((await request('/auth/refresh','POST')).status,401);
    assert.equal((await request('/auth/login','POST',{email:'admin@example.invalid',password})).status,200);
    assert.equal((await request('/auth/me','PATCH',{locale:'sk'})).status,200);
    assert.equal((await (await request('/auth/me')).json()).locale,'sk');
    assert.equal((await request('/privacy/consents')).status,200);
    assert.equal((await request('/privacy/consents/ai','PUT',{enabled:true},false)).status,403);
    assert.equal((await request('/privacy/consents/unknown','PUT',{enabled:true})).status,400);
    assert.equal((await request('/privacy/consents/ai','PUT',{enabled:true})).status,200);
    assert.equal((await request('/monet/status')).status,200);
    assert.deepEqual((await (await request('/monet/price-assessment')).json()).coverage,null);
    assert.equal((await request('/privacy/credentials/example','PUT',{secret:'synthetic-secret'})).status,200);
    const stored=await owner.query('SELECT ciphertext FROM integration_credentials WHERE provider=$1',['example']);
    assert(!stored.rows[0].ciphertext.includes('synthetic-secret'));
    assert.equal((await request('/privacy/credentials/example','PUT',{secret:'synthetic-secret'},false)).status,403);
    const old=jar.dali_refresh;
    assert.equal((await request('/auth/refresh','POST')).status,200); const rotated=jar.dali_refresh; const access=jar.dali_session; assert.notEqual(rotated,old);
    jar.dali_refresh=old; assert.equal((await request('/auth/refresh','POST')).status,401);
    jar.dali_session=access; jar.dali_refresh=rotated; assert.equal((await request('/auth/me')).status,401);
    for(const role of ['adult','child']) {
      assert.equal((await request('/auth/login','POST',{email:`${role}@example.invalid`,password})).status,200);
      assert.equal((await request('/monet/status')).status,403);
      assert.equal((await request('/monet/price-assessment')).status,403);
      assert.equal((await request('/monet/schedule')).status,403);
      assert.equal((await request('/monet/rebootstrap','POST',{confirmed:true})).status,403);
      assert.equal((await request('/monet/sync','POST',{})).status,403);
      assert.equal((await request('/monet/catalogue/review')).status,403);
      assert.equal((await request('/privacy/consents')).status,403);
      assert.equal((await request('/privacy/consents/ai','PUT',{enabled:false})).status,403);
      assert.equal((await request('/privacy/credentials/example','PUT',{secret:'synthetic-secret'})).status,403);
      assert.equal((await request('/auth/logout','POST')).status,200);
    }
    await assert.rejects(runtime.query("UPDATE audit_events SET action='altered'"),e=>e.code==='42501');
    await assert.rejects(runtime.query('DELETE FROM audit_events'),e=>e.code==='42501');
    const events=await owner.query('SELECT action,metadata FROM audit_events'); assert(!JSON.stringify(events.rows).includes('synthetic-secret'));  assert(events.rows.some(r=>r.action==='auth.replay')); assert(events.rows.some(r=>r.action==='user.locale.update'));
    // Remove audit write privilege: failed mutation must roll back together with its audit.
    assert.equal((await request('/auth/login','POST',{email:'admin@example.invalid',password})).status,200);
    await owner.query('REVOKE INSERT ON audit_events FROM dali_runtime');
    assert.equal((await request('/auth/me','PATCH',{locale:'en'})).status,500);
    assert.equal((await owner.query('SELECT locale FROM users WHERE id=$1',[admin])).rows[0].locale,'sk');
  } finally { if(child)child.kill('SIGTERM'); await runtime.end(); await owner.end(); }
});
