import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { captureAppError } from "./helpers/fixtures";
import { enforceRateLimit } from "@/lib/security/rate-limit";

afterEach(() => {
  vi.useRealTimers();
});

describe("enforceRateLimit", () => {
  it("allows calls up to the limit, then rejects with 429 RATE_LIMITED", async () => {
    const key = `test-${randomUUID()}`;
    for (let i = 0; i < 3; i += 1) {
      expect(() => enforceRateLimit(key, 3, 60_000)).not.toThrow();
    }
    const error = await captureAppError(
      (async () => {
        enforceRateLimit(key, 3, 60_000);
      })(),
    );
    expect(error.status).toBe(429);
    expect(error.code).toBe("RATE_LIMITED");
  });

  it("keeps separate buckets per key", () => {
    const first = `test-${randomUUID()}`;
    const second = `test-${randomUUID()}`;
    enforceRateLimit(first, 1, 60_000);
    expect(() => enforceRateLimit(second, 1, 60_000)).not.toThrow();
    expect(() => enforceRateLimit(first, 1, 60_000)).toThrow();
  });

  it("resets the window after it elapses", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const key = `test-${randomUUID()}`;

    enforceRateLimit(key, 1, 1_000);
    expect(() => enforceRateLimit(key, 1, 1_000)).toThrow();

    vi.advanceTimersByTime(1_001);
    expect(() => enforceRateLimit(key, 1, 1_000)).not.toThrow();
  });
});
