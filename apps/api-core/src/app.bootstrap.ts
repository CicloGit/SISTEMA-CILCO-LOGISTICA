import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ApiExceptionFilter } from './common/exceptions/api-exception.filter';
import {
  buildCorsOptions,
  rateLimitMiddleware,
  requestContextMiddleware,
  securityHeadersMiddleware,
} from './common/http/runtime-hardening';
import { ApiRuntimeConfig } from './infrastructure/config/runtime-config';
import { MetricsService } from './modules/health/metrics.service';

export function configureApiApplication(
  app: INestApplication,
  runtimeConfig: ApiRuntimeConfig,
): void {
  const metricsService = app.get(MetricsService, { strict: false });
  app.enableShutdownHooks();
  if (runtimeConfig.trustProxy) {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }
  app.enableCors(buildCorsOptions(runtimeConfig));
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter(runtimeConfig));
  app.use(securityHeadersMiddleware);
  app.use(requestContextMiddleware(runtimeConfig, metricsService));
  app.use(rateLimitMiddleware(runtimeConfig));
}
