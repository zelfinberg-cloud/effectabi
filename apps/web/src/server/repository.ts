import type { DatabaseSync } from "node:sqlite";
import type { EvidenceRecord, Policy } from "@effectabi/core";

export interface SubscriptionRow { paddle_subscription_id: string; paddle_customer_id: string | null; plan: string; status: string; current_period_end: string | null; last_event_occurred_at: string; updated_at: string }

/** Persistence boundary: the web app only talks to this interface (SQLite adapter below). */
export interface Repository {
  transaction<T>(fn: () => T): T;
  getPolicy(): Policy | null;
  savePolicy(p: Policy, at: string): void;
  listEvidence(): EvidenceRecord[];
  insertEvidence(r: EvidenceRecord, sha256: string, source: "sample" | "import", at: string): void;
  listSubscriptions(): SubscriptionRow[];
  getSubscription(id: string): SubscriptionRow | null;
  upsertSubscription(s: SubscriptionRow): void;
  insertWebhookEvent(e: { event_id: string; event_type: string; occurred_at: string; received_at: string }): boolean;
  completeWebhookEvent(id: string, outcome: string): void;
}

export class SqliteRepository implements Repository {
  constructor(private readonly db: DatabaseSync) {}
  transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const out = fn();
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  getPolicy(): Policy | null {
    const r = this.db.prepare("SELECT policy_json FROM policy WHERE id = 1").get() as { policy_json: string } | undefined;
    return r ? (JSON.parse(r.policy_json) as Policy) : null;
  }
  savePolicy(p: Policy, at: string): void {
    this.db.prepare("INSERT INTO policy (id, policy_json, updated_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET policy_json = excluded.policy_json, updated_at = excluded.updated_at").run(JSON.stringify(p), at);
  }
  listEvidence(): EvidenceRecord[] {
    return (this.db.prepare("SELECT record_json FROM evidence ORDER BY seq").all() as { record_json: string }[]).map((r) => JSON.parse(r.record_json) as EvidenceRecord);
  }
  insertEvidence(r: EvidenceRecord, sha256: string, source: "sample" | "import", at: string): void {
    this.db.prepare("INSERT INTO evidence (seq, record_json, record_sha256, source, created_at) VALUES (?, ?, ?, ?, ?)").run(r.seq, JSON.stringify(r), sha256, source, at);
  }
  listSubscriptions(): SubscriptionRow[] {
    return this.db.prepare("SELECT * FROM subscriptions ORDER BY updated_at DESC").all() as unknown as SubscriptionRow[];
  }
  getSubscription(id: string): SubscriptionRow | null {
    return (this.db.prepare("SELECT * FROM subscriptions WHERE paddle_subscription_id = ?").get(id) as unknown as SubscriptionRow | undefined) ?? null;
  }
  upsertSubscription(s: SubscriptionRow): void {
    this.db.prepare("INSERT INTO subscriptions (paddle_subscription_id, paddle_customer_id, plan, status, current_period_end, last_event_occurred_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (paddle_subscription_id) DO UPDATE SET paddle_customer_id = excluded.paddle_customer_id, plan = excluded.plan, status = excluded.status, current_period_end = excluded.current_period_end, last_event_occurred_at = excluded.last_event_occurred_at, updated_at = excluded.updated_at").run(s.paddle_subscription_id, s.paddle_customer_id, s.plan, s.status, s.current_period_end, s.last_event_occurred_at, s.updated_at);
  }
  insertWebhookEvent(e: { event_id: string; event_type: string; occurred_at: string; received_at: string }): boolean {
    const r = this.db.prepare("INSERT OR IGNORE INTO webhook_events (event_id, event_type, occurred_at, received_at) VALUES (?, ?, ?, ?)").run(e.event_id, e.event_type, e.occurred_at, e.received_at);
    return Number(r.changes) === 1;
  }
  completeWebhookEvent(id: string, outcome: string): void {
    this.db.prepare("UPDATE webhook_events SET outcome = ? WHERE event_id = ?").run(outcome, id);
  }
}
