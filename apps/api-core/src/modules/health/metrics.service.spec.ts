import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  it('aggregates request counts and durations', () => {
    const service = new MetricsService();

    service.recordRequest('GET', '/api/health/live', 200, 12);
    service.recordRequest('GET', '/api/health/live', 200, 18);
    service.recordRequest('POST', '/api/auth/login', 401, 40);

    const snapshot = service.snapshot();

    expect(snapshot.requestsTotal).toBe(3);
    expect(snapshot.routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'GET',
          route: '/api/health/live',
          statusCode: 200,
          count: 2,
          avgDurationMs: 15,
          maxDurationMs: 18,
        }),
        expect.objectContaining({
          method: 'POST',
          route: '/api/auth/login',
          statusCode: 401,
          count: 1,
        }),
      ]),
    );
    expect(service.renderPrometheus()).toContain('ciclo_api_requests_total');
  });
});
