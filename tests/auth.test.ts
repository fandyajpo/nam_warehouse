import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  asActor,
  clearEmails,
  createTestContext,
  seedUser,
  TEST_APP_URL,
  TEST_PASSWORD,
} from "./helpers/fixtures";
import type { SeededUser, TestContext } from "./helpers/fixtures";
import { createUserService } from "@/features/users/server/user-service";
import type { UserService } from "@/features/users/server/user-service";
import { user, verification } from "@/lib/db/schema";

interface SessionBody {
  user?: { email?: string; role?: string; isActive?: boolean };
  session?: { id?: string };
}

interface AuthErrorBody {
  code?: string;
  message?: string;
}

interface SignInBody {
  user?: { email?: string; role?: string };
  token?: string;
}

let ctx: TestContext;
let service: UserService;
let authHandler: (request: Request) => Promise<Response>;
let activeUser: SeededUser;
let resetUser: SeededUser;
let superAdmin: SeededUser;
let requestCounter = 0;

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function authRequest(
  pathname: string,
  options: { method?: string; body?: unknown; cookie?: string } = {},
): Promise<Response> {
  requestCounter += 1;
  const headers = new Headers({
    origin: TEST_APP_URL,
    // Give every request its own client address so auth rate limits do not
    // interfere with unrelated assertions in this file.
    "x-forwarded-for": `203.0.113.${requestCounter}`,
  });
  if (options.body !== undefined) headers.set("content-type", "application/json");
  if (options.cookie) headers.set("cookie", options.cookie);
  return authHandler(
    new Request(`${TEST_APP_URL}/api/auth${pathname}`, {
      method: options.method ?? "GET",
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    }),
  );
}

function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0] ?? "")
    .filter((value) => value.length > 0)
    .join("; ");
}

async function signIn(email: string, password: string) {
  const response = await authRequest("/sign-in/email", {
    method: "POST",
    body: { email, password, rememberMe: false },
  });
  const body = await readJson<SignInBody & AuthErrorBody>(response);
  return { response, body, cookie: cookieFrom(response) };
}

beforeAll(async () => {
  ctx = await createTestContext();
  service = createUserService({ db: ctx.db });
  const { auth } = await import("@/lib/auth/server");
  authHandler = (request) => auth.handler(request);

  superAdmin = await seedUser(ctx.db, {
    name: "Sari Super",
    email: "super@example.com",
    role: "SUPER_ADMIN",
  });
  activeUser = await seedUser(ctx.db, {
    name: "Dewi Lestari",
    email: "dewi@example.com",
    role: "EMPLOYEE",
  });
  resetUser = await seedUser(ctx.db, {
    name: "Fajar Nugroho",
    email: "fajar@example.com",
    role: "EMPLOYEE",
    mustSetPassword: true,
  });
});

afterAll(async () => {
  await ctx.close();
});

describe("sign-in and sessions", () => {
  it("signs in active verified users and exposes the role-aware session", async () => {
    const outcome = await signIn(activeUser.email, TEST_PASSWORD);
    expect(outcome.response.status).toBe(200);
    expect(outcome.body?.user?.email).toBe(activeUser.email);
    expect(outcome.cookie).toContain("session_token");

    const sessionResponse = await authRequest("/get-session", { cookie: outcome.cookie });
    const sessionBody = await readJson<SessionBody>(sessionResponse);
    expect(sessionBody?.user?.email).toBe(activeUser.email);
    expect(sessionBody?.user?.role).toBe("EMPLOYEE");
    expect(sessionBody?.user?.isActive).toBe(true);
  });

  it("rejects a wrong password without creating a session", async () => {
    const outcome = await signIn(activeUser.email, "Wrong-Password-123");
    expect(outcome.response.status).toBe(401);
    expect(outcome.cookie).not.toContain("session_token");
  });

  it("disables public sign-up, so accounts only come from invitations", async () => {
    const response = await authRequest("/sign-up/email", {
      method: "POST",
      body: { name: "Intruder", email: "intruder@example.com", password: "Very-Long-Password-1" },
    });
    expect(response.status).toBeGreaterThanOrEqual(400);

    const rows = await ctx.db.select().from(user).where(eq(user.email, "intruder@example.com"));
    expect(rows).toHaveLength(0);
  });

  it("blocks unverified accounts from signing in", async () => {
    const unverified = await seedUser(ctx.db, {
      name: "Gina Unverified",
      email: "gina@example.com",
      role: "EMPLOYEE",
      emailVerified: false,
    });
    const outcome = await signIn(unverified.email, unverified.password);
    expect(outcome.response.status).toBe(403);
    expect(`${outcome.body?.code ?? ""} ${outcome.body?.message ?? ""}`.toLowerCase()).toContain("verif");
    expect(outcome.cookie).not.toContain("session_token");
  });
});

describe("inactive accounts", () => {
  it("blocks sign-in and revokes existing sessions when an account is deactivated", async () => {
    const eko = await seedUser(ctx.db, {
      name: "Eko Prasetyo",
      email: "eko@example.com",
      role: "EMPLOYEE",
    });

    const first = await signIn(eko.email, eko.password);
    expect(first.response.status).toBe(200);
    expect(first.cookie).toContain("session_token");

    const before = await readJson<SessionBody>(
      await authRequest("/get-session", { cookie: first.cookie }),
    );
    expect(before?.user?.email).toBe(eko.email);

    await service.updateUser(asActor(superAdmin), eko.id, { isActive: false });

    const after = await readJson<SessionBody>(
      await authRequest("/get-session", { cookie: first.cookie }),
    );
    expect(after?.user).toBeUndefined();

    const second = await signIn(eko.email, eko.password);
    expect(second.response.status).toBe(403);
    expect(`${second.body?.code ?? ""} ${second.body?.message ?? ""}`.toLowerCase()).toContain("inactive");
    expect(second.cookie).not.toContain("session_token");
  });
});

describe("password reset", () => {
  it("emails a reset link that sets a new password and clears mustSetPassword", async () => {
    clearEmails(ctx);
    const requestResponse = await authRequest("/request-password-reset", {
      method: "POST",
      body: { email: resetUser.email, redirectTo: `${TEST_APP_URL}/reset-password` },
    });
    expect(requestResponse.status).toBe(200);

    expect(ctx.emails).toHaveLength(1);
    const email = ctx.emails[0];
    expect(email?.to).toBe(resetUser.email);

    const combined = `${email?.text ?? ""}\n${email?.html ?? ""}`;
    const match = /\/reset-password\?token=([A-Za-z0-9_-]+)/.exec(combined);
    expect(match).not.toBeNull();
    const token = match?.[1] ?? "";
    expect(token.length).toBeGreaterThan(20);

    const stored = await ctx.db
      .select()
      .from(verification)
      .where(eq(verification.identifier, `reset-password:${token}`));
    expect(stored).toHaveLength(1);
    expect(stored[0]?.value).toBe(resetUser.id);
    expect(stored[0]?.expiresAt.getTime()).toBeGreaterThan(Date.now());

    // Unknown addresses get the same generic success response and no email.
    clearEmails(ctx);
    const unknownResponse = await authRequest("/request-password-reset", {
      method: "POST",
      body: { email: "nobody@example.com" },
    });
    expect(unknownResponse.status).toBe(200);
    expect(ctx.emails).toHaveLength(0);

    const newPassword = "Brand-New-Pass-99";
    const resetResponse = await authRequest("/reset-password", {
      method: "POST",
      body: { newPassword, token },
    });
    expect(resetResponse.status).toBe(200);

    const [updated] = await ctx.db.select().from(user).where(eq(user.id, resetUser.id));
    expect(updated?.mustSetPassword).toBe(false);
    expect(updated?.emailVerified).toBe(true);

    const oldLogin = await signIn(resetUser.email, TEST_PASSWORD);
    expect(oldLogin.response.status).toBe(401);

    const newLogin = await signIn(resetUser.email, newPassword);
    expect(newLogin.response.status).toBe(200);
    expect(newLogin.body?.user?.email).toBe(resetUser.email);
  });
});
