import 'reflect-metadata';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs';
const {version: appVersion} = createRequire(import.meta.url)('../package.json') as {version:string};
const express = createRequire(import.meta.url)('express') as { json(options: {limit: string}): (...args: never[]) => void };
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ArgumentsHost, Catch, Controller, ExceptionFilter, Get, HttpException, Injectable, Module, OnApplicationShutdown, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import pg from 'pg';
import { createClient } from 'redis';
import { Queue } from 'bullmq';
import { loadConfig } from './config.js';
import { AuthController, PrivacyController, pool } from './auth.js';
import { HouseholdController } from './household/controller.js';
import { SettingsController } from './settings/controller.js';
import { RecipesController } from './recipes/controller.js';
import { DiscoveryController, ExceptionsController } from './shopping/discovery-controller.js';
import { ShoppingController } from './shopping/controller.js';
import { PlansController } from './planning/controller.js';
import { FeedbackController } from './feedback/controller.js';
import { FeedbackHistoryController } from './feedback/history-controller.js';
import { PreparationController, ExecutionController } from './preparation/controller.js';
import { MonetController } from './monet.js';
import { MonetScheduleController } from './monet/schedule-controller.js';
import { scheduledTick } from './monet/schedule.js';
import { MonetPurchasesController } from './monet/purchases-controller.js';
import { MonetCatalogueController } from './monet/catalogue-controller.js';
import { InventoryController } from './inventory/controller.js';
import { CatalogueController } from './catalogue/controller.js';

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

@Catch()
class RedactedExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<{status(code: number): {json(body: object): void}}>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    response.status(status).json({statusCode: status, message: status >= 500 ? 'Service unavailable' : error instanceof HttpException ? error.message : 'Request failed'});
  }
}

@Injectable()
class QueueLifecycle implements OnApplicationShutdown, OnModuleInit {
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<boolean>;
  onModuleInit(): void {
    const poll=() => { if (!this.running) { this.running=scheduledTick().catch(()=>false).finally(()=>{this.running=undefined;}); } };
    this.timer=setInterval(poll,60_000); this.timer.unref(); poll();
  }
  async onApplicationShutdown(): Promise<void> { if(this.timer) clearInterval(this.timer); if(this.running) await this.running; await Promise.all([queue.close(), pool.end()]); }
}

@Module({ controllers: [HealthController, AuthController, PrivacyController, HouseholdController, SettingsController, CatalogueController, InventoryController, DiscoveryController, ExceptionsController, ShoppingController, RecipesController, PlansController, FeedbackHistoryController, FeedbackController, PreparationController, ExecutionController, MonetController, MonetScheduleController, MonetPurchasesController, MonetCatalogueController], providers: [QueueLifecycle] })
class AppModule {}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  if (config.trustProxy) app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.use(['/recipes/imports', '/api/recipes/imports'], express.json({ limit: '1500kb' }));
  app.use(express.json({ limit: '100kb' }));
  app.enableShutdownHooks();
  app.useGlobalFilters(new RedactedExceptionFilter());
  app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
    res.setHeader('Cache-Control', 'no-store');
    if (config.serveWeb) {
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      if (!req.url?.startsWith('/api/')) {
        res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
      }
    }
    next();
  });
  if (config.serveWeb) {
    app.getHttpAdapter().getInstance().disable('x-powered-by');
    app.setGlobalPrefix('api');
    app.useStaticAssets('/app/apps/web/dist');
    // TrueNAS serves the SPA directly from the API; only known app routes fall back.
    const routes = new Set(['/plan','/shopping','/recipes','/inventory','/preparation','/feedback','/catalogue','/settings','/household','/monet']);
    app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const path = req.url?.split('?')[0]?.replace(/\/$/, '') || '/';
      if ((req.method !== 'GET' && req.method !== 'HEAD') || !routes.has(path)) return next();
      readFile('/app/apps/web/dist/index.html', (error, html) => {
        if (error) return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(req.method === 'HEAD' ? undefined : html);
      });
    });
  }
  const document = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('DALI API').setVersion(appVersion).addCookieAuth('dali_session').build());
  SwaggerModule.setup('docs', app, document, { useGlobalPrefix: config.serveWeb });
  await app.listen(config.port, config.host);
}

void bootstrap();
