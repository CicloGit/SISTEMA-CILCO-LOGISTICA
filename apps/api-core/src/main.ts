import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApiApplication } from './app.bootstrap';
import { loadApiRuntimeConfig } from './infrastructure/config/runtime-config';

async function bootstrap() {
  const runtimeConfig = loadApiRuntimeConfig();
  const app = await NestFactory.create(AppModule);
  configureApiApplication(app, runtimeConfig);
  await app.listen(runtimeConfig.port, '0.0.0.0');
  console.log(
    JSON.stringify({
      scope: 'api-startup',
      port: runtimeConfig.port,
      nodeEnv: runtimeConfig.nodeEnv,
      trustProxy: runtimeConfig.trustProxy,
      corsOrigins: runtimeConfig.corsOrigins,
      rateLimitWindowMs: runtimeConfig.rateLimitWindowMs,
      rateLimitMax: runtimeConfig.rateLimitMax,
    }),
  );
}

bootstrap();
