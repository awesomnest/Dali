import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { argon2id, hash } from 'argon2';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { audit, csrf, pool, session, type Request, type User } from '../auth.js';
import type { AccountFields, Guest, MemberFields, Slot } from './input.js';

export type Member = MemberFields & { id: string };
export type Account = Omit<AccountFields, 'password'> & { id: string };
export interface Attendance extends Slot {
  memberIds: string[];
  guests: Guest[];
  peopleServed: number;
  portionEquivalent: string;
}

type Database = pg.Pool | pg.PoolClient;
type Access = 'manage' | 'admin';

export async function householdUser(req: Request, access: Access, db: Database = pool): Promise<User> {
  const user = await session(req, db);
  if (user.role !== 'ADMIN' && !(access === 'manage' && user.role === 'ADULT')) {
    throw new ForbiddenException();
  }
  return user;
}

export async function householdWrite<T>(
  req: Request,
  access: Access,
  action: string,
  work: (db: pg.PoolClient, actor: User) => Promise<T>,
): Promise<T> {
  csrf(req);
  // Reject invalid sessions before queuing behind active writes.
  await householdUser(req, access);
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    // Serialize writes so permissions, last-admin checks and attendance replacements
    // are evaluated against the current committed state.
    await db.query("SELECT pg_advisory_xact_lock(hashtext('dali.household.write'), 0)");
    const actor = await householdUser(req, access, db);
    const result = await work(db, actor);
    await audit(db, actor.id, action);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    if (error && typeof error === 'object' && 'code' in error) {
      if (error.code === 'DH001') throw new ConflictException('At least one administrator is required');
      if (error.code === '23505') throw new ConflictException('Value already in use');
      if (error.code === '23503') throw new BadRequestException('Unknown account or member');
    }
    throw error;
  } finally {
    db.release();
  }
}

export async function householdName(): Promise<{ name: string }> {
  const { rows } = await pool.query<{ name: string }>('SELECT name FROM household WHERE id=1');
  return rows[0];
}

export async function renameHousehold(db: pg.PoolClient, name: string): Promise<{ name: string }> {
  const { rows } = await db.query<{ name: string }>('UPDATE household SET name=$1 WHERE id=1 RETURNING name', [name]);
  return rows[0];
}

const memberProjection = `
  id, name, age_group AS "ageGroup", portion_equivalent::text AS "portionEquivalent",
  meal_participation AS "mealParticipation", dietary_constraints AS "dietaryConstraints",
  dietary_preferences AS "dietaryPreferences", account_id AS "accountId"
`;

function memberForActor(member: Member, actor: User): Member {
  return actor.role === 'ADMIN' ? member : { ...member, accountId: null };
}

export async function listMembers(actor: User): Promise<Member[]> {
  const { rows } = await pool.query<Member>(`SELECT ${memberProjection} FROM household_members ORDER BY name,id`);
  return rows.map(member => memberForActor(member, actor));
}

export async function createMember(
  db: pg.PoolClient, actor: User, fields: Omit<MemberFields, 'accountId'> & { accountId?: string | null },
): Promise<Member> {
  if (actor.role !== 'ADMIN' && fields.accountId) throw new ForbiddenException();
  const { rows } = await db.query<Member>(`
    INSERT INTO household_members
      (id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences,account_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${memberProjection}`,
  [randomUUID(), fields.name, fields.ageGroup, fields.portionEquivalent, fields.mealParticipation,
    fields.dietaryConstraints, fields.dietaryPreferences, fields.accountId]);
  return memberForActor(rows[0], actor);
}

export async function updateMember(db: pg.PoolClient, actor: User, id: string, fields: Partial<MemberFields>): Promise<Member> {
  if (actor.role !== 'ADMIN' && fields.accountId) throw new ForbiddenException();
  const { rows } = await db.query<Member>(`
    UPDATE household_members SET
      name=COALESCE($2,name), age_group=COALESCE($3,age_group), portion_equivalent=COALESCE($4,portion_equivalent),
      meal_participation=COALESCE($5,meal_participation), dietary_constraints=COALESCE($6,dietary_constraints),
      dietary_preferences=COALESCE($7,dietary_preferences), account_id=CASE WHEN $9 THEN $8::uuid ELSE account_id END
    WHERE id=$1 RETURNING ${memberProjection}`,
  [id, fields.name, fields.ageGroup, fields.portionEquivalent, fields.mealParticipation,
    fields.dietaryConstraints, fields.dietaryPreferences, fields.accountId,
    actor.role === 'ADMIN' && fields.accountId !== undefined]);
  if (!rows.length) throw new NotFoundException('Member not found');
  return memberForActor(rows[0], actor);
}

export async function listAccounts(): Promise<Account[]> {
  const { rows } = await pool.query<Account>('SELECT id,email,role,locale FROM users ORDER BY email,id');
  return rows;
}

export async function createAccount(db: pg.PoolClient, fields: AccountFields): Promise<Account> {
  const passwordHash = await hash(fields.password, { type: argon2id });
  const { rows } = await db.query<Account>('SELECT * FROM public.dali_create_account($1,$2,$3,$4,$5)',
    [randomUUID(), fields.email, passwordHash, fields.role, fields.locale]);
  return rows[0];
}

export async function updateAccount(db: pg.PoolClient, id: string, fields: Partial<AccountFields>): Promise<Account> {
  const passwordHash = fields.password === undefined ? undefined : await hash(fields.password, { type: argon2id });
  const { rows } = await db.query<Account>('SELECT * FROM public.dali_update_account($1,$2,$3,$4,$5)',
    [id, fields.email, passwordHash, fields.role, fields.locale]);
  if (!rows.length) throw new NotFoundException('Account not found');
  return rows[0];
}

export async function attendance(slot: Slot, db: Database = pool): Promise<Attendance> {
  const { rows: [result] } = await db.query<Omit<Attendance, keyof Slot>>(`
    WITH members AS (
      SELECT m.id, m.portion_equivalent
      FROM household_members m
      WHERE CASE WHEN EXISTS (SELECT 1 FROM household_attendance WHERE date=$1 AND meal=$2)
        THEN EXISTS (
          SELECT 1 FROM household_attendance_members a
          WHERE a.date=$1 AND a.meal=$2 AND a.member_id=m.id
        )
        ELSE $2 = ANY(m.meal_participation)
      END
    ), guests AS (
      SELECT position,name,portion_equivalent
      FROM household_attendance_guests WHERE date=$1 AND meal=$2
    )
    SELECT
      COALESCE((SELECT array_agg(id ORDER BY id) FROM members), '{}') AS "memberIds",
      COALESCE((SELECT json_agg(json_build_object(
        'name',name,'portionEquivalent',portion_equivalent::text) ORDER BY position) FROM guests), '[]') AS guests,
      ((SELECT count(*) FROM members) + (SELECT count(*) FROM guests))::int AS "peopleServed",
      ((SELECT COALESCE(sum(portion_equivalent),0.00) FROM members) +
       (SELECT COALESCE(sum(portion_equivalent),0.00) FROM guests))::text AS "portionEquivalent"`,
  [slot.date, slot.meal]);
  return { ...slot, ...result };
}

export async function replaceAttendance(
  db: pg.PoolClient, slot: Slot, memberIds: string[], guests: Guest[],
): Promise<Attendance> {
  const params = [slot.date, slot.meal];
  await db.query('INSERT INTO household_attendance (date,meal) VALUES ($1,$2) ON CONFLICT DO NOTHING', params);
  await db.query('DELETE FROM household_attendance_members WHERE date=$1 AND meal=$2', params);
  await db.query('DELETE FROM household_attendance_guests WHERE date=$1 AND meal=$2', params);
  await db.query(`
    INSERT INTO household_attendance_members (date,meal,member_id)
    SELECT $1,$2,member_id FROM unnest($3::uuid[]) AS member_id`, [...params, memberIds]);
  await db.query(`
    INSERT INTO household_attendance_guests (date,meal,position,name,portion_equivalent)
    SELECT $1,$2,position,name,portions
    FROM unnest($3::text[],$4::numeric[]) WITH ORDINALITY AS guest(name,portions,position)`,
  [...params, guests.map(guest => guest.name), guests.map(guest => guest.portionEquivalent)]);
  return attendance(slot, db);
}
