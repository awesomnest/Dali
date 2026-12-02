export interface Config {
  host: string;
  port: number;
  databaseUrl: string;
  redisUrl: string;
  trustProxy: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  if (env.TRUST_PROXY !== undefined && !['true', 'false'].includes(env.TRUST_PROXY)) throw new Error('TRUST_PROXY must be true or false');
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
  };
}
