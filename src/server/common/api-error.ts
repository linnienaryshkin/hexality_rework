import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";
import { ERROR_STATUS, type ApiError, type ErrorCode } from "../../api/errors";

export class ApiException extends HttpException {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly issues?: ApiError["issues"]
  ) {
    const body: ApiError = issues ? { code, message, issues } : { code, message };
    super(body, ERROR_STATUS[code]);
  }
}

function statusToErrorCode(status: number): ErrorCode | null {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return "invalid_request";
    case HttpStatus.UNAUTHORIZED:
      return "unauthenticated";
    case HttpStatus.FORBIDDEN:
      return "forbidden";
    case HttpStatus.NOT_FOUND:
      return "not_found";
    case HttpStatus.CONFLICT:
      return "wrong_phase";
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return "illegal_action";
    case HttpStatus.TOO_MANY_REQUESTS:
      return "rate_limited";
    default:
      return null;
  }
}

function extractMessage(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === "string") {
    return response;
  }
  if (response && typeof response === "object" && "message" in response) {
    const msg = (response as { message: unknown }).message;
    if (typeof msg === "string") {
      return msg;
    }
    if (Array.isArray(msg)) {
      return msg.map(String).join("; ");
    }
  }
  return exception.message;
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof ApiException) {
      const body = exception.getResponse() as ApiError;
      res.status(exception.getStatus()).json(body);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = statusToErrorCode(status);
      const message = extractMessage(exception);
      if (code) {
        const body: ApiError = { code, message };
        res.status(ERROR_STATUS[code]).json(body);
        return;
      }
      res.status(status).json({ code: "internal_error", message });
      return;
    }

    this.logger.error(
      "Unhandled exception",
      exception instanceof Error ? exception.stack : String(exception)
    );
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: "internal_error",
      message: "Internal server error",
    });
  }
}
