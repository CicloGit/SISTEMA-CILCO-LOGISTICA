import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { ApiRuntimeConfig } from '../../infrastructure/config/runtime-config';

type HttpRequestLike = {
  method?: string;
  originalUrl?: string;
  url?: string;
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string | null };
};

type HttpResponseLike = {
  status(statusCode: number): HttpResponseLike;
  json(body: unknown): void;
  getHeader(name: string): number | string | string[] | undefined;
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  constructor(private readonly runtimeConfig: ApiRuntimeConfig) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<HttpRequestLike>();
    const response = http.getResponse<HttpResponseLike>();
    const requestId = String(response.getHeader('X-Request-Id') ?? request.headers?.['x-request-id'] ?? 'n/a');

    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const errorResponse = isHttpException ? exception.getResponse() : null;
    const errorName = exception instanceof Error ? exception.name : 'UnhandledException';
    const errorMessage = this.resolveMessage(exception, errorResponse);

    console.error(
      JSON.stringify({
        scope: 'api-error',
        requestId,
        method: request.method ?? 'GET',
        path: request.originalUrl ?? request.url ?? '/',
        statusCode,
        errorName,
        message: errorMessage,
        ip: request.ip ?? request.socket?.remoteAddress ?? 'unknown',
        stack: exception instanceof Error && !this.runtimeConfig.isProduction ? exception.stack : undefined,
      }),
    );

    const body =
      errorResponse && typeof errorResponse === 'object'
        ? { ...(errorResponse as Record<string, unknown>), requestId }
        : {
            statusCode,
            message: errorMessage,
            requestId,
          };

    response.status(statusCode).json(body);
  }

  private resolveMessage(exception: unknown, errorResponse: unknown): string {
    if (typeof errorResponse === 'string') {
      return errorResponse;
    }
    if (errorResponse && typeof errorResponse === 'object' && 'message' in errorResponse) {
      const message = (errorResponse as { message?: unknown }).message;
      if (Array.isArray(message)) {
        return message.join('; ');
      }
      if (typeof message === 'string') {
        return message;
      }
    }
    if (exception instanceof Error) {
      return exception.message;
    }
    return 'Internal server error';
  }
}
