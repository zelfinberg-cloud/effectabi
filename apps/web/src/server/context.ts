import { openDatabase } from "./db";
import { config } from "./config";
import { SqliteRepository, type Repository } from "./repository";
import { seedDemo } from "./services/seed";

const g = globalThis as unknown as { __eabiRepo?: { path: string; repo: Repository; ready: Promise<void> } };

/** Process-wide repository (one SQLite connection per database path), seeded with the simulated demo on first use. */
export async function getRepository(): Promise<Repository> {
  const path = config.databasePath;
  if (!g.__eabiRepo || g.__eabiRepo.path !== path) {
    const repo = new SqliteRepository(openDatabase(path));
    g.__eabiRepo = { path, repo, ready: config.autoSeed ? seedDemo(repo) : Promise.resolve() };
  }
  await g.__eabiRepo.ready;
  return g.__eabiRepo.repo;
}

/** Test helper: forget the cached connection so the next call reopens (e.g. after changing DATABASE_URL). */
export function resetRepository(): void {
  g.__eabiRepo = undefined;
}
