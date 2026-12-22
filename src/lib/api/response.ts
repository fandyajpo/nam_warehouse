import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string[]>;
    details?: Record<string, unknown>;
  };
}

export function jsonSuccess<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json<ApiErrorBody>(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.status },
    );
  }

  if (error instanceof ZodError) {
    const fields: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const key = issue.path.map(String).join(".") || "_root";
      const list = fields[key] ?? [];
      list.push(issue.message);
      fields[key] = list;
    }
    return NextResponse.json<ApiErrorBody>(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Some fields are invalid. Check the highlighted values.",
          fields,
        },
      },
      { status: 400 },
    );
  }

  console.error("[api] unhandled error", error);
  return NextResponse.json<ApiErrorBody>(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong. Try again later.",
      },
    },
    { status: 500 },
  );
}

/** Wraps a JSON route handler with centralized error handling. */
export async function handleApi(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (error) {
    return toErrorResponse(error);
  }
}
