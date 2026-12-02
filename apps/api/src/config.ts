export interface Config {
  host: string;
  port: number;
  databaseUrl: string;
  redisUrl: string;
  trustProxy: boolean;
  serveWeb: boolean;
  secureCookies: boolean;
  claimCode?: string;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  for (const name of ['TRUST_PROXY', 'DALI_SERVE_WEB', 'COOKIE_SECURE'] as const) {
    if (env[name] !== undefined && !['true', 'false'].includes(env[name])) {
      throw new Error(`${name} must be true or false`);
    }
  }
  if (env.DALI_SERVE_WEB === 'true' && env.TRUST_PROXY === 'true') {
    throw new Error('DALI_SERVE_WEB requires TRUST_PROXY=false');
  }
  if (env.COOKIE_SECURE === 'false' && env.NODE_ENV === 'production' && env.DALI_SERVE_WEB !== 'true') {
    throw new Error('Production API cookies require Secure outside the direct web deployment');
  }
  const claimCode = env.DALI_CLAIM_CODE || undefined;
  if (claimCode && !/^[0-9a-f]{32}$/.test(claimCode)) {
    throw new Error('DALI_CLAIM_CODE must be 32 lowercase hexadecimal characters');
  }
  const port = Number(env.API_PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer between 1 and 65535');
  }
  for (const [name, protocols] of [
    ['DATABASE_URL', ['postgres:', 'postgresql:']],
    ['REDIS_URL', ['redis:', 'rediss:']],
  ] as const) {
    const value = env[name];
    if (!value) throw new Error(`${name} is required`);
    try {
      const url = new URL(value);
      if (!(protocols as readonly string[]).includes(url.protocol) || !url.hostname || !url.password ||
          (name === 'REDIS_URL' && !/^\/(?:\d+)?$/.test(url.pathname || '/'))) {
        throw new Error('invalid URL');
      }
    } catch {
      throw new Error(`${name} must be a valid authenticated connection URL`);
    }
  }
  return {
    host: env.API_HOST ?? '127.0.0.1',
    port,
    databaseUrl: env.DATABASE_URL!,
    redisUrl: env.REDIS_URL!,
    trustProxy: env.TRUST_PROXY === 'true',
    serveWeb: env.DALI_SERVE_WEB === 'true',
    secureCookies: env.COOKIE_SECURE !== 'false',
    claimCode,
  };
}
