import { Catch, ArgumentsHost, HttpException, HttpStatus, ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';

export interface ApiErrorBody {
  statusCode: number;
  message: string;
  error: string;
  timestamp: string;
  path: string;
}

const DEFAULT_ERROR = 'InternalServerError';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const status = this.statusOf(exception);
    res.status(status).send(this.bodyOf(exception, status, req));
  }

  private statusOf(exception: unknown): number {
    if (exception instanceof HttpException) return exception.getStatus();
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private bodyOf(exception: unknown, status: number, request: Request): ApiErrorBody {
    let message: string;
    let error: string;
    if (exception instanceof HttpException) {
      const response = exception.getResponse() as Record<string, unknown>;
      const rawMessage = response?.message ?? DEFAULT_ERROR;
      message = Array.isArray(rawMessage) ? rawMessage.join('; ') : String(rawMessage);
      error = typeof response?.error === 'string' ? response.error : this.defaultErrorName(status);
    } else if (exception instanceof Error) {
      message = exception.message || DEFAULT_ERROR;
      error = this.defaultErrorName(status);
    } else {
      message = DEFAULT_ERROR;
      error = DEFAULT_ERROR;
    }
    return {
      statusCode: status,
      message: message || DEFAULT_ERROR,
      error,
      timestamp: new Date().toISOString(),
      path: request.originalUrl || request.url || '',
    };
  }

  private defaultErrorName(status: number): string {
    switch (status) {
      case 400:
        return 'BadRequest';
      case 401:
        return 'Unauthorized';
      case 403:
        return 'Forbidden';
      case 404:
        return 'NotFound';
      case 409:
        return 'Conflict';
      case 422:
        return 'UnprocessableEntity';
      case 429:
        return 'TooManyRequests';
      default:
        return status >= 500 ? 'InternalServerError' : `HttpError${status}`;
    }
  }
}
