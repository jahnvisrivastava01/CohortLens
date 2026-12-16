-- CohortLens PostgreSQL Schema & Performance Indexes (RavenStack)
CREATE TABLE IF NOT EXISTS ravenstack_accounts (
    account_id TEXT PRIMARY KEY,
    account_name TEXT,
    industry TEXT,
    country TEXT,
    signup_date DATE,
    referral_source TEXT,
    plan_tier TEXT,
    seats INTEGER,
    is_trial BOOLEAN,
    churn_flag BOOLEAN
);

CREATE TABLE IF NOT EXISTS ravenstack_subscriptions (
    subscription_id TEXT PRIMARY KEY,
    account_id TEXT REFERENCES ravenstack_accounts(account_id),
    start_date DATE NOT NULL,
    end_date DATE,
    plan_tier TEXT,
    seats INTEGER,
    mrr_amount NUMERIC(12, 2),
    arr_amount NUMERIC(12, 2),
    is_trial BOOLEAN,
    upgrade_flag BOOLEAN,
    downgrade_flag BOOLEAN,
    churn_flag BOOLEAN,
    billing_frequency TEXT,
    auto_renew_flag BOOLEAN
);

CREATE TABLE IF NOT EXISTS ravenstack_churn_events (
    churn_event_id TEXT PRIMARY KEY,
    account_id TEXT REFERENCES ravenstack_accounts(account_id),
    churn_date DATE,
    reason_code TEXT,
    refund_amount_usd NUMERIC(12, 2),
    preceding_upgrade_flag BOOLEAN,
    preceding_downgrade_flag BOOLEAN,
    is_reactivation BOOLEAN,
    feedback_text TEXT
);

CREATE TABLE IF NOT EXISTS ravenstack_feature_usage (
    usage_id TEXT PRIMARY KEY,
    subscription_id TEXT REFERENCES ravenstack_subscriptions(subscription_id),
    usage_date DATE,
    feature_name TEXT,
    usage_count INTEGER,
    usage_duration_secs INTEGER,
    error_count INTEGER,
    is_beta_feature BOOLEAN
);

CREATE TABLE IF NOT EXISTS ravenstack_support_tickets (
    ticket_id TEXT PRIMARY KEY,
    account_id TEXT REFERENCES ravenstack_accounts(account_id),
    submitted_at TIMESTAMP,
    closed_at TIMESTAMP,
    resolution_time_hours NUMERIC(10, 2),
    priority TEXT,
    first_response_time_minutes NUMERIC(10, 2),
    satisfaction_score NUMERIC(4, 2),
    escalation_flag BOOLEAN
);

-- B-tree indexes to accelerate cohort joins, tenure scans, and risk lookups
CREATE INDEX IF NOT EXISTS idx_subs_account_start ON ravenstack_subscriptions (account_id, start_date);
CREATE INDEX IF NOT EXISTS idx_subs_churn_billing ON ravenstack_subscriptions (churn_flag, billing_frequency);
CREATE INDEX IF NOT EXISTS idx_churn_events_account_reason ON ravenstack_churn_events (account_id, reason_code);
CREATE INDEX IF NOT EXISTS idx_tickets_account_escalation ON ravenstack_support_tickets (account_id, escalation_flag);
