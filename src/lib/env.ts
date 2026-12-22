function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function getAppUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return url.replace(/\/+$/, "");
}

export function getAuthSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("BETTER_AUTH_SECRET is not set or is too short.");
  }
  return secret;
}

export function getDatabaseUrl(): string {
  const url = process.env.TURSO_DATABASE_URL;
  if (url && url.length > 0) return url;
  if (isProduction()) {
    throw new Error("TURSO_DATABASE_URL is not set.");
  }
  return "file:./data/qcms.db";
}

export function getDatabaseAuthToken(): string | undefined {
  const token = process.env.TURSO_AUTH_TOKEN;
  return token && token.length > 0 ? token : undefined;
}

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.EMAIL_FROM);
}
