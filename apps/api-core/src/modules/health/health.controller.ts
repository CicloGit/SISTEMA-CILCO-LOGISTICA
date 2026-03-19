import { Controller, Get, Header, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { HealthService } from './health.service';
import { MetricsService } from './metrics.service';

@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly healthService: HealthService,
    private readonly metricsService: MetricsService,
  ) {}

  @Get('live')
  live() {
    return this.healthService.getLiveness();
  }

  @Get('ready')
  async ready() {
    const result = await this.healthService.getReadiness();

    if (result.status !== 'ready') {
      throw new ServiceUnavailableException(result);
    }

    return result;
  }

  @Get('metrics')
  metrics() {
    return this.metricsService.snapshot();
  }

  @Get('metrics/prometheus')
  @Header('content-type', 'text/plain; version=0.0.4; charset=utf-8')
  metricsPrometheus() {
    return this.metricsService.renderPrometheus();
  }
}
