-- CohortLens PostgreSQL Cohort Retention, Churn & INR MRR Query
-- Uses CTEs + DATE_TRUNC + generate_series for readable, index-friendly cohort retention
WITH cohort_base AS (
    SELECT
        account_id,
        DATE_TRUNC('month', MIN(start_date))::DATE AS cohort_month
    FROM ravenstack_subscriptions
    WHERE start_date IS NOT NULL
    GROUP BY account_id
),
cohort_sizes AS (
    SELECT
        cohort_month,
        COUNT(DISTINCT account_id) AS cohort_size
    FROM cohort_base
    GROUP BY cohort_month
),
max_observed AS (
    SELECT COALESCE(MAX(COALESCE(end_date, start_date)), CURRENT_DATE) AS max_dt
    FROM ravenstack_subscriptions
),
sub_tenure AS (
    SELECT
        s.subscription_id,
        s.account_id,
        cb.cohort_month,
        s.plan_tier,
        s.billing_frequency,
        s.is_trial,
        s.churn_flag,
        s.start_date,
        COALESCE(s.end_date, mo.max_dt) AS effective_end_date,
        COALESCE(s.mrr_amount, 0) * 84.0 AS mrr_inr
    FROM ravenstack_subscriptions s
    JOIN cohort_base cb ON cb.account_id = s.account_id
    CROSS JOIN max_observed mo
),
monthly_retention AS (
    SELECT
        st.cohort_month,
        m_idx AS month_index,
        COUNT(DISTINCT CASE
            WHEN ((EXTRACT(YEAR FROM st.effective_end_date) - EXTRACT(YEAR FROM st.start_date)) * 12
                  + (EXTRACT(MONTH FROM st.effective_end_date) - EXTRACT(MONTH FROM st.start_date))) >= m_idx
            THEN st.account_id
        END) AS retained_accounts,
        SUM(CASE
            WHEN NOT COALESCE(st.is_trial, FALSE) AND NOT COALESCE(st.churn_flag, FALSE)
            THEN st.mrr_inr ELSE 0
        END) AS active_mrr_inr
    FROM sub_tenure st
    CROSS JOIN generate_series(0, 3) AS m_idx
    GROUP BY st.cohort_month, m_idx
)
SELECT
    mr.cohort_month,
    mr.month_index,
    cs.cohort_size,
    mr.retained_accounts,
    ROUND((mr.retained_accounts::NUMERIC / NULLIF(cs.cohort_size, 0)) * 100, 1) AS retention_pct,
    ROUND(mr.active_mrr_inr::NUMERIC, 2) AS active_mrr_inr
FROM monthly_retention mr
JOIN cohort_sizes cs ON cs.cohort_month = mr.cohort_month
ORDER BY mr.cohort_month DESC, mr.month_index;
