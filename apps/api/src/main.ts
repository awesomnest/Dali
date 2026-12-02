import 'reflect-metadata';
import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import pg from 'pg';
import { createClient } from 'redis';
import { loadConfig } from './config.js';

const config = loadConfig(process.env);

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
        (async () => { await database.connect(); await database.query('SELECT 1'); })(),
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

@Module({ controllers: [HealthController] })
class AppModule {}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const document = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('DALI API').setVersion('0.0.0').build());
  SwaggerModule.setup('docs', app, document);
  await app.listen(config.port, config.host);
}

void bootstrap();
