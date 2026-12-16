import React from "react";

export default function KpiCards({ metrics, simSeries, simGrowthPct, simChurnPct, simPriceLiftPct, formatINR }) {
  return (
    <section className="kpi-grid">
      <div className="kpi-card">
        <div className="kpi-label">Active MRR (INR)</div>
        <div className="kpi-value">{formatINR(metrics.retention.total_mrr_inr)}</div>
        <div className="kpi-sub">Current recurring run-rate in INR</div>
      </div>
      <div className="kpi-card">
        <div className="kpi-label">What-If M+12 Delta</div>
        <div className="kpi-value">
          {simSeries.m12Delta >= 0 ? "+" : ""}
          {formatINR(simSeries.m12Delta)}
        </div>
        <div className="kpi-sub">
          Growth {simGrowthPct}% · Churn {simChurnPct}% · Price +{simPriceLiftPct}%
        </div>
      </div>
      <div className="kpi-card">
        <div className="kpi-label">Retention Lift</div>
        <div className="kpi-value">
          {metrics.ab_pricing.relative_lift_pct >= 0 ? "+" : ""}
          {metrics.ab_pricing.relative_lift_pct}%
        </div>
        <div className="kpi-sub">{metrics.ab_pricing.comparison_label || "Cohort comparison"}</div>
      </div>
      <div className="kpi-card">
        <div className="kpi-label">Z-Test p-value</div>
        <div className="kpi-value">{metrics.ab_pricing.p_value}</div>
        <div className="kpi-sub">
          {metrics.ab_pricing.statistically_significant_95 ? "Significant (p < 0.05)" : "Not significant (p >= 0.05)"}
        </div>
      </div>
    </section>
  );
}
