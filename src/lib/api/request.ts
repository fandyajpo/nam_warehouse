import { z } from "zod";
import { badRequest, payloadTooLarge } from "@/lib/errors";

const jsonObjectSchema = z.record(z.string(), z.unknown());

/** Maximum accepted JSON request body size. */
export const MAX_JSON_BODY_BYTES = 256 * 1024;

async function readBodyText(request: Request, maxBytes: number): Promise<string> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw payloadTooLarge("The request body is too large.");
  }
  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw payloadTooLarge("The request body is too large.");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Parse a JSON object body or throw a typed 400 error. Bodies larger than
 * MAX_JSON_BODY_BYTES are rejected with 413 before the JSON is parsed.
 */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const text = await readBodyText(request, MAX_JSON_BODY_BYTES);
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    throw badRequest("The request body must be valid JSON.", "INVALID_JSON");
  }
  const parsed = jsonObjectSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("The request body must be a JSON object.", "INVALID_JSON");
  }
  return parsed.data;
}

/** Query params as a plain object. Empty values are omitted so defaults apply. */
export function searchParamsToObject(searchParams: URLSearchParams): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    if (value.length > 0) result[key] = value;
  }
  return result;
}
