export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, code = "BAD_REQUEST", details?: Record<string, unknown>): AppError {
  return new AppError(400, code, message, details);
}

export function unauthorized(message = "You must sign in to continue."): AppError {
  return new AppError(401, "UNAUTHORIZED", message);
}

export function forbidden(message = "You do not have permission to do this."): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

export function notFound(message = "The requested item was not found."): AppError {
  return new AppError(404, "NOT_FOUND", message);
}

export function conflict(message: string, code = "CONFLICT"): AppError {
  return new AppError(409, code, message);
}

export function tooManyRequests(message = "Too many requests. Wait a moment and try again."): AppError {
  return new AppError(429, "RATE_LIMITED", message);
}

export function payloadTooLarge(message = "The request body is too large."): AppError {
  return new AppError(413, "PAYLOAD_TOO_LARGE", message);
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
