import { ConflictException } from '@nestjs/common';
import type pg from 'pg';
import { pool } from '../auth.js';
import {
  householdDefaults, personalDefaults, stepsByPath,
  type HouseholdSettings, type Path, type PersonalSettings, type Rule, type Scope, type Status, type Step,
} from './input.js';

type Database = pg.Pool | pg.PoolClient;
type Steps = Partial<Record<Step, Status>>;

interface Progress {
  revision: number;
  steps: Steps;
  complete: boolean;
}

interface SettingsRows {
  household: Partial<HouseholdSettings>;
  personal: Partial<PersonalSettings>;
  household_revision: number;
  personal_revision: number;
}

function normalizedLabel(value: string): string {
  return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
}

function combineSelections(personal: string[], household: string[]): string[] {
  const values = new Map<string, string>();
  for (const value of [...personal, ...household]) {
    const key = normalizedLabel(value);
    if (!values.has(key)) values.set(key, value);
  }
  return [...values.values()];
}

function effectiveSettings(household: HouseholdSettings, personal: PersonalSettings) {
  function scoped(rules: Rule[], scope: Scope) {
    return rules.map(rule => ({ ...rule, scope }));
  }
  const rules = [...scoped(household.rules, 'household'), ...scoped(personal.rules, 'personal')];
  const mandatoryEffects = new Map<string, Rule['effect']>();
  const conflicts = new Set<string>();
  for (const rule of rules) {
    if (rule.priority !== 'mandatory') continue;
    const target = normalizedLabel(rule.target);
    const existing = mandatoryEffects.get(target);
    if (existing && existing !== rule.effect) conflicts.add(target);
    mandatoryEffects.set(target, rule.effect);
  }
  return {
    cuisines: combineSelections(personal.cuisines, household.cuisines),
    objectives: combineSelections(personal.objectives, household.objectives),
    rules,
    conflicts: [...conflicts].sort(),
  };
}

export async function readSettings(actorId: string, db: Database = pool) {
  const { rows: [saved] } = await db.query<SettingsRows>(`
    SELECT h."values" AS household, h.revision AS household_revision,
      COALESCE(p."values", '{}'::jsonb) AS personal, COALESCE(p.revision, 0) AS personal_revision
    FROM household_settings h LEFT JOIN user_settings p ON p.user_id = $1
    WHERE h.household_id = 1`, [actorId]);
  const household = { ...householdDefaults, ...saved.household };
  const personal = { ...personalDefaults, ...saved.personal };
  return {
    household, personal, effective: effectiveSettings(household, personal),
    revisions: { household: saved.household_revision, personal: saved.personal_revision },
  };
}

function checkRevision(updatedCount: number | null): void {
  if (updatedCount !== 1) throw new ConflictException('Settings or progress changed, reload to continue');
}

async function writeHousehold(db: pg.PoolClient, revision: number, values: Partial<HouseholdSettings>): Promise<void> {
  if (values.kitchen) {
    const active = await db.query<{location:string}>(`SELECT DISTINCT location FROM inventory_events UNION SELECT DISTINCT location FROM prepared_batch_events`);
    const previous = await db.query<{name:string;type:string}>(`SELECT entry->>'name' AS name,entry->>'type' AS type FROM household_settings h CROSS JOIN LATERAL jsonb_array_elements(COALESCE(h.values->'kitchen'->'storage','[]'::jsonb)) entry`);
    for (const {location} of active.rows) {
      const old = previous.rows.find(item=>item.name === location);
      const updated = values.kitchen.storage.find(item=>item.name === location);
      if (!old || !updated || old.type !== updated.type) throw new ConflictException('Storage with inventory history cannot be removed or retyped');
    }
  }
  const { rowCount } = await db.query(`
    UPDATE household_settings SET "values" = "values" || $2::jsonb, revision = revision + 1
    WHERE household_id = 1 AND revision = $1`, [revision, JSON.stringify(values)]);
  checkRevision(rowCount);
}

async function writePersonal(
  db: pg.PoolClient, actorId: string, revision: number, values: Partial<PersonalSettings>,
): Promise<void> {
  // A missing personal row has revision zero. The insert and edit share one transaction.
  await db.query('INSERT INTO user_settings (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [actorId]);
  const { rowCount } = await db.query(`
    UPDATE user_settings SET "values" = "values" || $3::jsonb, revision = revision + 1
    WHERE user_id = $1 AND revision = $2`, [actorId, revision, JSON.stringify(values)]);
  checkRevision(rowCount);
}

export async function editSettings(
  db: pg.PoolClient, actorId: string, scope: Scope, revision: number, values: Partial<HouseholdSettings>,
) {
  if (scope === 'household') await writeHousehold(db, revision, values);
  else await writePersonal(db, actorId, revision, values);
  return readSettings(actorId, db);
}

export async function readOnboarding(db: Database = pool): Promise<Record<Path, Progress>> {
  const { rows } = await db.query<{ path: Path; revision: number; steps: Steps }>(
    'SELECT path, revision, steps FROM household_onboarding',
  );
  const progress = (path: Path): Progress => {
    const saved = rows.find(row => row.path === path);
    if (!saved) throw new Error('Missing onboarding path');
    const { revision, steps } = saved;
    return {
      revision, steps,
      complete: stepsByPath[path].every(step => steps[step] === 'saved' || steps[step] === 'skipped'),
    };
  };
  return { quick: progress('quick'), comprehensive: progress('comprehensive') };
}

export async function recordStep(
  db: pg.PoolClient, path: Path, input: {
    step: Step;
    status: Status;
    revision: number;
    settingsRevision?: number;
    values?: Partial<HouseholdSettings>;
  },
) {
  const { step, status, revision, settingsRevision, values } = input;
  const { rowCount } = await db.query(`
    UPDATE household_onboarding SET steps = steps || $3::jsonb, revision = revision + 1
    WHERE path = $1 AND revision = $2`, [path, revision, JSON.stringify({ [step]: status })]);
  checkRevision(rowCount);
  if (values && settingsRevision !== undefined) await writeHousehold(db, settingsRevision, values);
  return readOnboarding(db);
}
