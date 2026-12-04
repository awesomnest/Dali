import { Body, Controller, Get, HttpCode, HttpException, Param, Patch, Post, Put, Req, Res } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { hash, verify, argon2id } from 'argon2';
import pg from 'pg';
import { createClient } from 'redis';
import { loadConfig } from './config.js';
import { adminEmail, adminPassword, claimInitialAdmin } from './initial-admin.js';
import { PrivacyService } from './privacy/service.js';

const config = loadConfig(process.env);
export const pool = new pg.Pool({ connectionString: config.databaseUrl });
const privacy = new PrivacyService(pool, process.env.PRIVACY_ENCRYPTION_KEY ?? '');
const dummyHash = hash('not-a-real-user-password', { type: argon2id });
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const random = () => randomBytes(32).toString('hex');
const unauthorized = () => new HttpException('Unauthorized', 401);
export interface Request { headers: Record<string, string | string[] | undefined>; ip?: string; }
interface Response { append(name: string, value: string): void; }
export interface User { id: string; email: string; role: string; locale: string }
function cookies(req: Request): Record<string,string> {
  const result: Record<string,string> = {};
  const header = req.headers.cookie;
  if (typeof header !== 'string') return result;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) { const key = part.slice(0,i).trim(); if (!(key in result)) result[key] = part.slice(i+1).trim(); }
  }
  return result;
}
function cookie(res: Response, name: string, value: string, maxAge: number): void {
  res.append('Set-Cookie', `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${config.secureCookies ? '; Secure' : ''}`);
}
export function csrf(req: Request): void {
  const expected = cookies(req).dali_csrf;
  const actual = req.headers['x-csrf-token'];
  if (!expected || typeof actual !== 'string' || !/^[a-f0-9]{64}$/.test(expected) || !/^[a-f0-9]{64}$/.test(actual) || !timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) throw new HttpException('CSRF validation failed', 403);
}
export function object(body: unknown, fields: string[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !fields.includes(k))) throw new HttpException('Invalid request', 400);
  return body as Record<string, unknown>;
}
export async function audit(client: pg.PoolClient, actor: string | null, action: string): Promise<void> {
  await client.query('INSERT INTO audit_events (id, actor_id, action) VALUES ($1,$2,$3)', [randomUUID(), actor, action]);
}
export async function session(req: Request, db: pg.Pool | pg.PoolClient = pool): Promise<User> {
  const token = cookies(req).dali_session;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) throw unauthorized();
  const result = await db.query<User>("SELECT u.id,u.email,u.role,u.locale FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.access_hash=$1 AND s.revoked_at IS NULL AND s.consumed_at IS NULL AND s.expires_at>now() AND s.access_expires_at>now() AND s.family_expires_at>now()", [digest(token)]);
  if (!result.rowCount) throw unauthorized();
  return result.rows[0];
}
async function admin(req: Request): Promise<User> {
  const user = await session(req);
  if (user.role !== 'ADMIN') throw new HttpException('Forbidden', 403);
  return user;
}
async function limit(req: Request, email: string): Promise<void> {
  const redis = createClient({ url: config.redisUrl, socket: { connectTimeout: 2000, reconnectStrategy: false } });
  redis.on('error', () => {});
  try {
    await redis.connect();
    // Use a hash to avoid retaining IP addresses in Redis keys.
    const keys = [`dali:login:ip:${digest(req.ip ?? 'unknown')}`, `dali:login:pair:${digest((req.ip ?? 'unknown') + ':' + email)}`];
    const counts = await redis.eval("local a=redis.call('INCR',KEYS[1]); if a==1 then redis.call('EXPIRE',KEYS[1],60) end; local b=redis.call('INCR',KEYS[2]); if b==1 then redis.call('EXPIRE',KEYS[2],60) end; return {a,b}", { keys, arguments:[] }) as number[];
    if (Number(counts[0]) > 100 || Number(counts[1]) > 10) throw new HttpException('Too many requests', 429);
  } catch (e) {
    if (e instanceof HttpException) throw e;
    throw new HttpException('Authentication temporarily unavailable', 503);
  } finally { if (redis.isOpen) await redis.close(); }
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  @Get('csrf') @ApiOkResponse({schema:{type:'object',required:['csrfToken'],properties:{csrfToken:{type:'string'}}}}) @ApiOperation({summary:'Issue a CSRF token for same-origin requests'})
  getCsrf(@Res({passthrough:true}) res: Response): {csrfToken:string} {
    const token = random(); cookie(res, 'dali_csrf', token, 3600); return {csrfToken:token};
  }
  @Get('claim')
  @ApiOkResponse({schema:{type:'object',required:['state'],properties:{state:{type:'string',enum:['claimable','unconfigured','claimed']}}}})
  @ApiOperation({summary:'Check whether this installation can be claimed'})
  async claimStatus(): Promise<{state: 'claimable' | 'unconfigured' | 'claimed'}> {
    const { rowCount } = await pool.query('SELECT 1 FROM users LIMIT 1');
    return {state: rowCount ? 'claimed' : config.claimCode ? 'claimable' : 'unconfigured'};
  }

  @Post('claim') @HttpCode(200) @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiBody({schema:{type:'object',required:['code','email','password','locale'],properties:{
    code:{type:'string',format:'password',minLength:32,maxLength:32},
    email:{type:'string',format:'email',maxLength:254},
    password:{type:'string',format:'password',minLength:12,maxLength:1024},
    locale:{type:'string',enum:['en','sk']},
  }}})
  @ApiOperation({summary:'Create the first administrator using the local setup code'})
  @ApiOkResponse({schema:{type:'object',properties:{ok:{type:'boolean'}}}})
  async claim(@Req() req: Request, @Body() input: unknown): Promise<{ok:boolean}> {
    csrf(req);
    const body = object(input,['code','email','password','locale']);
    const {code, password, locale} = body;
    const email = adminEmail(body.email);
    if (!email || !adminPassword(password) || (locale !== 'en' && locale !== 'sk') || typeof code !== 'string' || !/^[0-9a-f]{32}$/.test(code)) {
      throw new HttpException('Invalid request', 400);
    }
    if (!config.claimCode) throw new HttpException('Server claiming is disabled', 403);
    // Use a single rate-limit bucket per client for claims, regardless of the supplied email.
    await limit(req, 'server-claim');
    if (!timingSafeEqual(Buffer.from(config.claimCode), Buffer.from(code))) {
      throw new HttpException('Invalid claim code', 403);
    }
    if (!await claimInitialAdmin(pool, email, password, locale)) {
      throw new HttpException('Server already claimed', 409);
    }
    return {ok:true};
  }

  @Post('login') @HttpCode(200) @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiOkResponse({schema:{type:'object',properties:{ok:{type:'boolean'}}}})
  @ApiBody({schema:{type:'object',required:['email','password'],properties:{email:{type:'string'},password:{type:'string',format:'password'}}}})
  async login(@Req() req: Request, @Res({passthrough:true}) res: Response, @Body() input: unknown): Promise<{ok:boolean}> {
    csrf(req);
    const body = object(input,['email','password']);
    if (typeof body.email !== 'string' || typeof body.password !== 'string' || body.email.length > 254 || body.password.length > 1024) throw new HttpException('Invalid request', 400);
    await limit(req, body.email.trim().toLowerCase());
    const result = await pool.query<User & {password_hash:string}>('SELECT id,email,role,locale,password_hash FROM users WHERE email=$1', [body.email.trim().toLowerCase()]);
    const user = result.rows[0];
    const valid = await verify(user?.password_hash ?? await dummyHash, body.password).catch(() => false);
    if (!user || !valid) throw unauthorized();
    const token = random(); const refreshToken = random(); const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // A concurrent account edit must revoke this session or invalidate the verified account match.
      const current = await client.query('SELECT 1 FROM users WHERE id=$1 AND password_hash=$2 AND email=$3 AND role=$4 FOR SHARE', [user.id, user.password_hash, user.email, user.role]);
      if (!current.rowCount) throw unauthorized();
      await client.query("INSERT INTO auth_sessions(id,family_id,user_id,token_hash,access_hash,access_expires_at,expires_at,family_expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '15 minutes',now()+interval '7 days',now()+interval '30 days')", [randomUUID(),randomUUID(),user.id,digest(refreshToken),digest(token)]);
      await audit(client,user.id,'auth.login'); await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    cookie(res,'dali_session',token,900); cookie(res,'dali_refresh',refreshToken,604800); return {ok:true};
  }
  @Post('refresh') @HttpCode(200) @ApiCookieAuth() @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiOkResponse({schema:{type:'object',properties:{ok:{type:'boolean'}}}})
  async refresh(@Req() req: Request, @Res({passthrough:true}) res: Response): Promise<{ok:boolean}> {
    csrf(req); const token = cookies(req).dali_refresh;
    if (!token || !/^[a-f0-9]{64}$/.test(token)) throw unauthorized();
    const client = await pool.connect(); let next: string | undefined; let nextAccess: string | undefined; let replay = false;
    try {
      await client.query('BEGIN');
      const family = await client.query<{family_id:string;user_id:string}>('SELECT family_id,user_id FROM auth_sessions WHERE token_hash=$1', [digest(token)]);
      if (!family.rowCount) throw unauthorized();
      // Password recovery holds an exclusive lock on the user while revoking sessions.
      await client.query('SELECT 1 FROM users WHERE id=$1 FOR SHARE', [family.rows[0].user_id]);
      // Serialize all rotations, replays and logout for this family before locking rows.
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [family.rows[0].family_id]);
      const found = await client.query<{family_id:string;user_id:string;consumed_at:Date|null;revoked_at:Date|null;expired:boolean;family_expires_at:Date}>("SELECT family_id,user_id,consumed_at,revoked_at,(expires_at<=now() OR family_expires_at IS NULL OR family_expires_at<=now()) AS expired,family_expires_at FROM auth_sessions WHERE token_hash=$1 FOR UPDATE",[digest(token)]);
      const current = found.rows[0];
      if (!current || current.revoked_at || current.expired) { await client.query('ROLLBACK'); throw unauthorized(); }
      if (current.consumed_at) {
        await client.query('UPDATE auth_sessions SET revoked_at=now() WHERE family_id=$1 AND revoked_at IS NULL',[current.family_id]);
        await audit(client,current.user_id,'auth.replay'); replay = true;
      } else {
        next = random(); nextAccess = random();
        await client.query('UPDATE auth_sessions SET consumed_at=now() WHERE token_hash=$1',[digest(token)]);
        await client.query("INSERT INTO auth_sessions(id,family_id,user_id,token_hash,access_hash,access_expires_at,expires_at,family_expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '15 minutes',LEAST(now()+interval '7 days',$6),$6)",[randomUUID(),current.family_id,current.user_id,digest(next),digest(nextAccess),current.family_expires_at]);
        await audit(client,current.user_id,'auth.refresh');
      }
      await client.query('COMMIT');
    } catch(e) { await client.query('ROLLBACK'); throw e; } finally {client.release();}
    if (replay || !next || !nextAccess) { cookie(res,'dali_session','',0); cookie(res,'dali_refresh','',0); throw unauthorized(); }
    cookie(res,'dali_session',nextAccess,900); cookie(res,'dali_refresh',next,604800); return {ok:true};
  }
  @Post('logout') @HttpCode(200) @ApiCookieAuth() @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiOkResponse({schema:{type:'object',properties:{ok:{type:'boolean'}}}})
  async logout(@Req() req:Request,@Res({passthrough:true}) res:Response):Promise<{ok:boolean}> {
    csrf(req); const token=cookies(req).dali_refresh;
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const client=await pool.connect();
      try { await client.query('BEGIN');
        const family=await client.query<{family_id:string}>('SELECT family_id FROM auth_sessions WHERE token_hash=$1',[digest(token)]);
        if (family.rowCount) await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [family.rows[0].family_id]);
        const found=await client.query<{family_id:string;user_id:string}>('SELECT family_id,user_id FROM auth_sessions WHERE token_hash=$1 FOR UPDATE',[digest(token)]);
        if(found.rowCount) { await client.query('UPDATE auth_sessions SET revoked_at=now() WHERE family_id=$1 AND revoked_at IS NULL',[found.rows[0].family_id]); await audit(client,found.rows[0].user_id,'auth.logout'); }
        await client.query('COMMIT');
      } catch(e) {await client.query('ROLLBACK');throw e;} finally {client.release();}
    }
    cookie(res,'dali_session','',0); cookie(res,'dali_refresh','',0); return {ok:true};
  }
  @Get('me') @ApiCookieAuth() @ApiOkResponse({schema:{type:'object',properties:{id:{type:'string',format:'uuid'},email:{type:'string'},role:{type:'string'},locale:{type:'string',enum:['en','sk']}}}}) async me(@Req() req:Request):Promise<User> {return session(req);}
  @Patch('me') @ApiCookieAuth() @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiOkResponse({schema:{type:'object',properties:{id:{type:'string',format:'uuid'},email:{type:'string'},role:{type:'string'},locale:{type:'string',enum:['en','sk']}}}})
  @ApiBody({schema:{type:'object',required:['locale'],properties:{locale:{type:'string',enum:['en','sk']}}}})
  async update(@Req() req:Request,@Body() input:unknown):Promise<User> {
    csrf(req);const user=await session(req);const body=object(input,['locale']);
    if(body.locale !== 'en' && body.locale !== 'sk') throw new HttpException('Invalid locale',400);
    const client=await pool.connect();try {await client.query('BEGIN');await client.query('UPDATE users SET locale=$1 WHERE id=$2',[body.locale,user.id]);await audit(client,user.id,'user.locale.update');await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
    return {...user,locale:body.locale};
  }
}

@ApiTags('privacy') @ApiCookieAuth() @Controller('privacy')
export class PrivacyController {
  @Get('consents') async list(@Req() req:Request):Promise<unknown> {await admin(req);return privacy.listConsents();}
  @Put('consents/:scope') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:{type:'object',required:['enabled'],properties:{enabled:{type:'boolean'}}}}) async consent(@Req() req:Request,@Param('scope') scope:string,@Body() input:unknown):Promise<{ok:boolean}> {
    csrf(req);const user=await admin(req);const body=object(input,['enabled']);if(typeof body.enabled!=='boolean') throw new HttpException('Invalid request',400);
    if(!['ai','monet','calendar','weather','retailers'].includes(scope)) throw new HttpException('Invalid request',400);
    await privacy.setConsent(scope,body.enabled,user.id); return {ok:true};
  }
  @Put('credentials/:provider') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:{type:'object',required:['secret'],properties:{secret:{type:'string',format:'password'}}}}) async credential(@Req() req:Request,@Param('provider') provider:string,@Body() input:unknown):Promise<{ok:boolean}> {
    csrf(req);const user=await admin(req);const body=object(input,['secret']);if(typeof body.secret!=='string') throw new HttpException('Invalid request',400);
    if(['monet','monet-source'].includes(provider) || !/^[a-z][a-z0-9_-]{0,63}$/.test(provider) || Buffer.byteLength(body.secret,'utf8') < 1 || Buffer.byteLength(body.secret,'utf8') > 4096) throw new HttpException('Invalid request',400);
    await privacy.setCredential(provider,body.secret,user.id); return {ok:true};
  }
}
