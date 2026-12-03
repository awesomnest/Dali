import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ownerUrl = process.env.MONET_UPGRADE_OWNER_URL;
const runtimeUrl = process.env.MONET_UPGRADE_RUNTIME_URL;
const root = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));
function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: root, env: {...process.env, DATABASE_URL: ownerUrl}, encoding: 'utf8',
  });
}
async function migrateM2() {
  const stage = await mkdtemp(join(tmpdir(), 'dali-m2-upgrade-'));
  try {
    await mkdir(join(stage, 'migrations'));
    await cp(join(api, 'prisma/schema.prisma'), join(stage, 'schema.prisma'));
    for (const name of await readdir(join(api, 'prisma/migrations'))) {
      if (name === 'migration_lock.toml' || name.startsWith('20261202')) {
        await cp(join(api, 'prisma/migrations', name), join(stage, 'migrations', name), {recursive:true});
      }
    }
    const config=join(stage, 'prisma.config.ts');
    await writeFile(config, "export default { schema: 'schema.prisma', migrations: { path: 'migrations' }, datasource: { url: process.env.DATABASE_URL } };\n");
    migrate('--config', config);
  } finally { await rm(stage, {recursive:true,force:true}); }
}

test('M2 household, catalogue edits, ledger and recipe survive M3 migration with restricted runtime', {skip:!ownerUrl || !runtimeUrl,timeout:90000}, async()=>{
  const owner=new pg.Client({connectionString:ownerUrl}), runtime=new pg.Client({connectionString:runtimeUrl});
  const actor=randomUUID(), member=randomUUID(), recipe=randomUUID(), event=randomUUID();
  const ingredient='d4110000-0000-4000-8000-000000000001';
  try {
    await owner.connect(); await migrateM2();
    await owner.query("INSERT INTO users(id,email,password_hash,role) VALUES($1,'upgrade@example.invalid','synthetic','ADMIN')",[actor]);
    await owner.query("INSERT INTO household_members(id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences) VALUES($1,'Existing member','adult',1,'{}','{}','{}')",[member]);
    await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Pantry',type:'pantry'}]}})]);
    await owner.query("UPDATE catalogue_ingredients SET data=jsonb_set(data,'{nameEn}',to_jsonb('Household pasta'::text)) WHERE id=$1",[ingredient]);
    await owner.query("INSERT INTO inventory_events(id,command_key,actor_id,kind,ingredient_id,location,unit,delta,reserved_delta,confidence,uncertainty,reason,source) VALUES($1,'pre-m3',$2,'purchase',$3,'Pantry','g',500,0,'exact','','synthetic','manual')",[event,actor,ingredient]);
    await owner.query("INSERT INTO recipes(id,state,current_version) VALUES($1,'accepted',1)",[recipe]);
    await owner.query("INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)",[recipe,JSON.stringify({title:'Existing recipe',ingredients:[{ingredientId:ingredient}]}),actor]);
    await owner.query('INSERT INTO recipe_version_ingredients(recipe_id,version,ingredient_id) VALUES($1,1,$2)',[recipe,ingredient]);
    assert.match(migrate(),/20261203090000_monet_sync/);
    execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:root,env:{...process.env,DATABASE_URL:ownerUrl}});
    assert.equal((await owner.query('SELECT name FROM household_members WHERE id=$1',[member])).rows[0].name,'Existing member');
    assert.equal((await owner.query('SELECT "values" FROM household_settings')).rows[0].values.kitchen.storage[0].name,'Pantry');
    assert.equal((await owner.query("SELECT data->>'nameEn' AS name FROM catalogue_ingredients WHERE id=$1",[ingredient])).rows[0].name,'Household pasta');
    assert.equal((await owner.query('SELECT delta::text AS quantity FROM inventory_events WHERE id=$1',[event])).rows[0].quantity,'500.000000');
    assert.equal((await owner.query("SELECT data->>'title' AS title FROM recipe_versions WHERE recipe_id=$1 AND version=1",[recipe])).rows[0].title,'Existing recipe');
    assert.equal((await owner.query('SELECT ingredient_id FROM recipe_version_ingredients WHERE recipe_id=$1',[recipe])).rows[0].ingredient_id,ingredient);
    await runtime.connect();
    for (const table of ['monet_sync_cursors','monet_purchase_reviews','monet_catalogue_products']) {
      for (const privilege of ['SELECT','INSERT','UPDATE']) assert.equal((await runtime.query("SELECT has_table_privilege(current_user,$1,$2) AS allowed",[table,privilege])).rows[0].allowed,true);
      assert.equal((await runtime.query("SELECT has_table_privilege(current_user,$1,'DELETE') AS allowed",[table])).rows[0].allowed,table==='monet_sync_cursors');
    }
    await assert.rejects(runtime.query('DELETE FROM inventory_events'),{code:'42501'});
    await assert.rejects(runtime.query('UPDATE recipe_versions SET data=data'),{code:'42501'});
  } finally { await Promise.all([owner.end(), runtime.end()]); }
});
