import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";

// Every test file gets its own throwaway libSQL database and deterministic
// application URLs, so modules that read env at import time see test values.
process.env.BETTER_AUTH_SECRET = "test-secret-0123456789abcdef0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
process.env.TURSO_DATABASE_URL = `file:${path.join(
  tmpdir(),
  `qcms-vitest-${process.pid}-${randomUUID()}.db`,
)}`;

delete process.env.SMTP_HOST;
delete process.env.SMTP_PORT;
delete process.env.SMTP_SECURE;
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
delete process.env.EMAIL_FROM;
