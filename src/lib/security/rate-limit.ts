import { tooManyRequests } from "@/lib/errors";

interface Bucket {
  count: number;
  resetAt: number;
}

const globalForRate = globalThis as unknown as {
  __qcmsRateBuckets?: Map<string, Bucket>;
};

function buckets(): Map<string, Bucket> {
  if (!globalForRate.__qcmsRateBuckets) {
    globalForRate.__qcmsRateBuckets = new Map();
  }
  return globalForRate.__qcmsRateBuckets;
}

/**
 * Fixed-window rate limit for sensitive application endpoints.
 *
 * Counters live in memory in the current server process. They are shared by
 * every request that process handles, and by no other process. With more than
 * one instance (for example, several Vercel functions or two servers), each
 * instance keeps its own counters: a caller can go over the limit by up to one
 * full window per instance, and a retry can land on an instance with a fresh
 * counter. Use a shared store (for example Upstash Redis) when the app runs on
 * more than one instance and the limit must be exact. Better Auth applies its
 * own limits to authentication endpoints.
 */
export function enforceRateLimit(key: string, limit: number, windowMs: number): void {
  const store = buckets();
  const now = Date.now();

  if (store.size > 5000) {
    for (const [bucketKey, bucket] of store) {
      if (bucket.resetAt <= now) store.delete(bucketKey);
    }
  }

  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (existing.count >= limit) {
    throw tooManyRequests();
  }
  existing.count += 1;
}
