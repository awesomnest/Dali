import 'reflect-metadata';
import { Controller, Get, Injectable, Module, OnApplicationShutdown, ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import pg from 'pg';
import { createClient } from 'redis';
import { Queue } from 'bullmq';
import { loadConfig } from './config.js';

const config = loadConfig(process.env);
const redisUrl = new URL(config.redisUrl);
const queue = new Queue('dali', { connection: {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),
  username: redisUrl.username ? decodeURIComponent(redisUrl.username) : undefined,
  password: decodeURIComponent(redisUrl.password),
  db: redisUrl.pathname.length > 1 ? Number(redisUrl.pathname.slice(1)) : 0,
  ...(redisUrl.protocol === 'rediss:' ? { tls: {} } : {}),
} });
// Dependency failures are surfaced through readiness, without logging connection URLs.
queue.on('error', () => {});

@Controller()
class HealthController {
  @Get('health')
  health(): { status: string } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<{ status: string }> {
    const database = new pg.Client({ connectionString: config.databaseUrl, connectionTimeoutMillis: 2000, query_timeout: 2000 });
    const redis = createClient({ url: config.redisUrl, socket: { connectTimeout: 2000, reconnectStrategy: false } });
    redis.on('error', () => {});
    try {
      const results = await Promise.allSettled([
        (async () => { await database.connect(); await database.query('SELECT 1 FROM users LIMIT 1'); })(),
        (async () => { await redis.connect(); await redis.ping(); })(),
      ]);
      if (results.some((result) => result.status === 'rejected')) {
        throw new Error('Dependencies unavailable');
      }
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Dependencies unavailable');
    } finally {
      await Promise.allSettled([database.end(), redis.isOpen ? redis.close() : Promise.resolve()]);
    }
  }
}

@Injectable()
class QueueLifecycle implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> { await queue.close(); }
}

@Module({ controllers: [HealthController], providers: [QueueLifecycle] })
class AppModule {}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const document = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('DALI API').setVersion('0.0.0').build());
  SwaggerModule.setup('docs', app, document);
  await app.listen(config.port, config.host);
}

void bootstrap();
