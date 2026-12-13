CREATE TABLE policy (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  policy_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE evidence (
  seq INTEGER PRIMARY KEY,
  record_json TEXT NOT NULL,
  record_sha256 TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('sample', 'import')),
  created_at TEXT NOT NULL
);

CREATE TABLE subscriptions (
  paddle_subscription_id TEXT PRIMARY KEY,
  paddle_customer_id TEXT,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  current_period_end TEXT,
  last_event_occurred_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  outcome TEXT
);
