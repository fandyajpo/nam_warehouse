export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string[]> | undefined;
  readonly details: Record<string, unknown> | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string[]>,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

function isStringArrayRecord(value: unknown): value is Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).every(
    (entry) => Array.isArray(entry) && entry.every((item) => typeof item === "string"),
  );
}

function parseErrorPayload(status: number, payload: unknown): ApiClientError {
  if (payload && typeof payload === "object" && "error" in payload) {
    const error = payload.error;
    if (error && typeof error === "object") {
      const record = error as Record<string, unknown>;
      const code = typeof record.code === "string" ? record.code : "ERROR";
      const message = typeof record.message === "string" ? record.message : "The request failed.";
      const fields = isStringArrayRecord(record.fields) ? record.fields : undefined;
      const details =
        record.details && typeof record.details === "object" && !Array.isArray(record.details)
          ? (record.details as Record<string, unknown>)
          : undefined;
      return new ApiClientError(status, code, message, fields, details);
    }
  }
  return new ApiClientError(status, "ERROR", `The request failed (${status}).`);
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      credentials: "same-origin",
    });
  } catch {
    throw new ApiClientError(0, "NETWORK_ERROR", "Cannot reach the server. Check your connection.");
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw parseErrorPayload(response.status, payload);
  }
  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as { data: T }).data;
  }
  throw new ApiClientError(500, "INVALID_RESPONSE", "The server returned an unexpected response.");
}

export type QueryValue = string | number | boolean | undefined | null;

export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const text = String(value);
    if (text.length === 0) continue;
    search.set(key, text);
  }
  const query = search.toString();
  return query.length > 0 ? `?${query}` : "";
}

export function apiGet<T>(url: string, params?: Record<string, QueryValue>): Promise<T> {
  return apiRequest<T>(`${url}${params ? buildQuery(params) : ""}`, { method: "GET", cache: "no-store" });
}

export function apiPost<T>(url: string, body?: unknown): Promise<T> {
  return apiRequest<T>(url, { method: "POST", body: JSON.stringify(body ?? {}) });
}

export function apiPatch<T>(url: string, body: unknown): Promise<T> {
  return apiRequest<T>(url, { method: "PATCH", body: JSON.stringify(body) });
}

export function apiPut<T>(url: string, body: unknown): Promise<T> {
  return apiRequest<T>(url, { method: "PUT", body: JSON.stringify(body) });
}

export function apiDelete<T>(url: string): Promise<T> {
  return apiRequest<T>(url, { method: "DELETE" });
}

export function getApiErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message.length > 0) return error.message;
  return "Something went wrong. Try again.";
}

export interface QcIssue {
  field: string;
  message: string;
}

/** Extract field-level issues from a QC submission validation error. */
export function getValidationIssues(error: unknown): QcIssue[] {
  if (!(error instanceof ApiClientError)) return [];
  const issues = error.details?.issues;
  if (!Array.isArray(issues)) return [];
  return issues.flatMap((issue) => {
    if (!issue || typeof issue !== "object") return [];
    const record = issue as Record<string, unknown>;
    if (typeof record.field !== "string" || typeof record.message !== "string") return [];
    return [{ field: record.field, message: record.message }];
  });
}
