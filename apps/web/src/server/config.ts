import { join, resolve } from "node:path";

/** Centralised server configuration. Secrets come from the environment only. */
export const config = {
  get databasePath(): string {
    const url = process.env.DATABASE_URL ?? "file:./.data/effectabi.db";
    if (!url.startsWith("file:")) throw new Error("Only file: SQLite URLs are supported by the bundled repository adapter.");
    return resolve(url.slice("file:".length));
  },
  get migrationsDir(): string {
    return process.env.EFFECTABI_MIGRATIONS_DIR ?? join(process.cwd(), "migrations", "sqlite");
  },
  /** Seed the clearly-labelled simulated Harbor & Pine policy and evidence on first boot (default on). */
  get autoSeed(): boolean {
    return process.env.EFFECTABI_DEMO !== "false";
  },
  get appUrl(): string {
    return (process.env.APP_URL ?? "http://localhost:3500").replace(/\/$/, "");
  },
  paddle: {
    get apiKey() { return process.env.PADDLE_API_KEY ?? ""; },
    get webhookSecret() { return process.env.PADDLE_WEBHOOK_SECRET ?? ""; },
    get apiBase() { return process.env.PADDLE_ENVIRONMENT === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com"; },
    get prices(): Record<"pro" | "team" | "scale", string> {
      return { pro: process.env.PADDLE_PRICE_PRO ?? "", team: process.env.PADDLE_PRICE_TEAM ?? "", scale: process.env.PADDLE_PRICE_SCALE ?? "" };
    },
    get webhookToleranceSeconds() { return Number(process.env.PADDLE_WEBHOOK_TOLERANCE_SECONDS ?? 300); }
  }
};
