import React, { useEffect, useMemo, useState } from "react";
import PlotlyChart from "./components/PlotlyChart";
import KpiCards from "./components/KpiCards";
import FilterBar from "./components/FilterBar";
import CsvUploader from "./components/CsvUploader";
import CohortHeatmap from "./components/CohortHeatmap";
import "./styles/theme.css";

const formatINR = (val) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(val || 0));

const FALLBACK_DATA = {
  currency: "INR",
  fx_rate: 84.0,
  meta: {
    source_label: "Historical Benchmark Dataset",
    date_window: "Historical Window",
    is_historical_benchmark: true,
    record_count: 10,
    unique_accounts: 10,
  },
  retention: {
    cohorts: ["2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01", "2026-12-01"],
    month_indices: [0, 1, 2],
    matrix: [
      [100.0, 85.0, 74.2],
      [100.0, 82.7, 0.0],
      [100.0, 91.1, 0.0],
      [100.0, 0.0, 0.0],
      [100.0, 0.0, 0.0],
      [100.0, 0.0, 0.0],
    ],
    total_mrr_inr: 9432444.0,
    insight: "Cohort retention tracks what share of each signup group stays active in later months.",
  },
  rfm: {
    segments: [
      { segment: "Champions", customers: 4, avg_monetary_inr: 364350.0 },
      { segment: "Loyal Growth", customers: 3, avg_monetary_inr: 153160.0 },
      { segment: "At Risk", customers: 2, avg_monetary_inr: 85680.0 },
      { segment: "Hibernating", customers: 1, avg_monetary_inr: 74760.0 },
    ],
    insight: "Champions drive the highest average INR revenue per account.",
  },
  forecast: {
    monthly_growth_rate: 0.06,
    monthly_churn_rate: 0.045,
    implied_ltv_pool_inr: 209609866.67,
    projections: Array.from({ length: 12 }, (_, idx) => ({
      month: `M+${idx + 1}`,
      projected_mrr_inr: Number((9432444 * Math.pow(1.015, idx + 1)).toFixed(0)),
    })),
    insight: "12-month MRR compounds based on assumed monthly growth vs churn.",
  },
  ab_pricing: {
    comparison_label: "Annual/Other vs Monthly Retention Rate",
    control_rate_pct: 10.36,
    treatment_rate_pct: 15.69,
    relative_lift_pct: 51.45,
    z_statistic: 4.54,
    p_value: 0.000006,
    statistically_significant_95: true,
    insight: "Two-proportion z-test checks whether retention lift is unlikely to happen by chance.",
  },
  drivers: {
    reasons: [
      { reason_code: "Pricing / Budget", churn_events: 4, refund_inr: 42000.0 },
      { reason_code: "Low Feature Adoption", churn_events: 3, refund_inr: 25200.0 },
      { reason_code: "Support Friction", churn_events: 2, refund_inr: 16800.0 },
    ],
    watchlist: [
      { account_id: "ACCT-01", plan_tier: "Enterprise", mrr_inr: 240000, risk_score: 85, risk_tier: "High Risk", escalations: 2, playbook: "Executive rescue call + tailored annual discount" },
      { account_id: "ACCT-02", plan_tier: "Pro", mrr_inr: 96000, risk_score: 50, risk_tier: "Medium Risk", escalations: 1, playbook: "Guided feature walkthrough + resolve open tickets" },
      { account_id: "ACCT-03", display_label: "Northstar Cloud (ACCT-03)", plan_tier: "Growth", mrr_inr: 54000, risk_score: 15, risk_tier: "Healthy", escalations: 0, playbook: "Expansion pitch / multi-seat annual upsell" },
      { account_id: "ACCT-04", display_label: "Vanguard Ops (ACCT-04)", plan_tier: "Pro", mrr_inr: 112000, risk_score: 10, risk_tier: "Healthy", escalations: 0, playbook: "Annual billing lock-in + seat expansion" },
    ],
    insight: "Prioritize high-risk accounts with churn/downgrade flags or escalations first.",
  },
};

export default function App() {
  const [theme, setTheme] = useState("dark");
  const [metrics, setMetrics] = useState(FALLBACK_DATA);
  const [showGuide, setShowGuide] = useState(true);
  const [uploadStatus, setUploadStatus] = useState("Ready");
  const [copiedBrief, setCopiedBrief] = useState(false);

  const [simGrowthPct, setSimGrowthPct] = useState(7.5);
  const [simChurnPct, setSimChurnPct] = useState(3.0);
  const [simPriceLiftPct, setSimPriceLiftPct] = useState(10);
  const [riskFilter, setRiskFilter] = useState("All");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const fetchOverview = () => {
    fetch("http://localhost:8000/api/overview")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        setMetrics({
          ...FALLBACK_DATA,
          ...data,
          drivers: data.drivers || FALLBACK_DATA.drivers,
        });
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleCsvUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch("http://localhost:8000/api/upload-csv", {
        method: "POST",
        body: formData,
      });
      const info = await res.json();
      if (res.ok) {
        setUploadStatus(`Loaded ${info.filename} (${info.rows} rows)`);
        fetchOverview();
      } else {
        setUploadStatus(info.detail || "CSV rejected by validation");
      }
    } catch {
      setUploadStatus("Upload failed - start backend on :8000");
    }
  };

  const simSeries = useMemo(() => {
    const baseMrr = Number(metrics.retention.total_mrr_inr || 0);
    const boostedStartMrr = baseMrr * (1 + simPriceLiftPct / 100);
    const baseNet = (metrics.forecast.monthly_growth_rate || 0.06) - (metrics.forecast.monthly_churn_rate || 0.045);
    const simNet = simGrowthPct / 100 - simChurnPct / 100;

    const months = [];
    const baselineVals = [];
    const simulatedVals = [];

    let bVal = baseMrr;
    let sVal = boostedStartMrr;
    for (let m = 1; m <= 12; m++) {
      bVal = bVal * (1 + baseNet);
      sVal = sVal * (1 + simNet);
      months.push(`M+${m}`);
      baselineVals.push(Number(bVal.toFixed(0)));
      simulatedVals.push(Number(sVal.toFixed(0)));
    }

    const m12Delta = (simulatedVals[simulatedVals.length - 1] || 0) - (baselineVals[baselineVals.length - 1] || 0);
    return { months, baselineVals, simulatedVals, m12Delta };
  }, [metrics, simGrowthPct, simChurnPct, simPriceLiftPct]);

  const rfmData = useMemo(
    () => [
      {
        x: metrics.rfm.segments.map((s) => s.segment),
        y: metrics.rfm.segments.map((s) => s.avg_monetary_inr),
        type: "bar",
      },
    ],
    [metrics]
  );

  const simForecastData = useMemo(
    () => [
      {
        x: simSeries.months,
        y: simSeries.simulatedVals,
        name: "What-If Scenario",
        type: "scatter",
        mode: "lines+markers",
      },
      {
        x: simSeries.months,
        y: simSeries.baselineVals,
        name: "Baseline",
        type: "scatter",
        mode: "lines",
        line: { dash: "dot" },
      },
    ],
    [simSeries]
  );

  const reasonsData = useMemo(() => {
    const list = (metrics.drivers && metrics.drivers.reasons) || FALLBACK_DATA.drivers.reasons;
    return [
      {
        x: list.map((r) => r.reason_code),
        y: list.map((r) => r.churn_events),
        type: "bar",
      },
    ];
  }, [metrics]);

  const filteredWatchlist = useMemo(() => {
    const list = (metrics.drivers && metrics.drivers.watchlist) || FALLBACK_DATA.drivers.watchlist;
    if (riskFilter === "All") return list;
    return list.filter((item) => item.risk_tier === riskFilter);
  }, [metrics, riskFilter]);

  const handleCopyBrief = () => {
    const text = [
      "CohortLens Executive Brief (INR)",
      `Active MRR: ${formatINR(metrics.retention.total_mrr_inr)}`,
      `Implied LTV Pool: ${formatINR(metrics.forecast.implied_ltv_pool_inr)}`,
      `Retention Lift: ${metrics.ab_pricing.relative_lift_pct}% (p=${metrics.ab_pricing.p_value})`,
      `What-If M+12 MRR Delta: ${simSeries.m12Delta >= 0 ? "+" : ""}${formatINR(simSeries.m12Delta)}`,
      `Key Finding: ${metrics.retention.insight}`,
    ].join("\n");
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2000);
  };

  const handleExportCsv = () => {
    window.open("http://localhost:8000/api/export/csv", "_blank");
  };

  const meta = metrics.meta || FALLBACK_DATA.meta;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <div className="brand-title">CohortLens</div>
          <div className="brand-sub">
            Interactive SaaS Retention Lab, Churn Intelligence & INR Revenue Simulator
          </div>
        </div>
        <div className="toolbar-actions">
          <button className="btn" onClick={() => setShowGuide((g) => !g)}>
            {showGuide ? "Hide Guide" : "How to Read"}
          </button>
          <button className="btn" onClick={handleCopyBrief}>
            {copiedBrief ? "Brief Copied" : "Copy Exec Brief"}
          </button>
          <CsvUploader onUpload={handleCsvUpload} />
          <button
            className="btn"
            onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
          >
            {theme === "dark" ? "Light Theme" : "Dark Theme"}
          </button>
          <button className="btn btn-primary" onClick={handleExportCsv}>
            Export CSV
          </button>
        </div>
      </header>

      <div className="meta-strip">
        <span className="badge">Source: {meta.source_label}</span>
        <span>Window: {meta.date_window}</span>
        <span>Accounts: {meta.unique_accounts}</span>
        <span>Records: {meta.record_count}</span>
        {meta.is_historical_benchmark && (
          <span className="badge badge-warn">Historical / Benchmark Dataset</span>
        )}
        <span>Status: {uploadStatus}</span>
      </div>

      {showGuide && (
        <section className="guide-box">
          <div>
            <div className="guide-item-title">MRR & Implied LTV Pool</div>
            <div className="guide-item-desc">
              Monthly Recurring Revenue in INR and estimated lifetime revenue pool based on churn rate.
            </div>
          </div>
          <div>
            <div className="guide-item-title">What-If Simulator</div>
            <div className="guide-item-desc">
              Adjust growth, churn, and INR pricing lift to compare simulated 12-month MRR against baseline.
            </div>
          </div>
          <div>
            <div className="guide-item-title">Churn Drivers & Watchlist</div>
            <div className="guide-item-desc">
              Breaks down churn reasons and ranks accounts into risk tiers with suggested retention plays.
            </div>
          </div>
          <div>
            <div className="guide-item-title">Statistical Lift (p-value)</div>
            <div className="guide-item-desc">
              Two-proportion z-test where p &lt; 0.05 signals retention lift is unlikely to be random chance.
            </div>
          </div>
        </section>
      )}

      <KpiCards
        metrics={metrics}
        simSeries={simSeries}
        simGrowthPct={simGrowthPct}
        simChurnPct={simChurnPct}
        simPriceLiftPct={simPriceLiftPct}
        formatINR={formatINR}
      />

      <section className="panel" style={{ marginBottom: "18px" }}>
        <div className="panel-title">Interactive What-If Revenue & Churn Simulator (INR)</div>
        <div className="panel-desc">
          Drag sliders to test retention improvements, faster growth, or pricing adjustments over 12 months.
        </div>
        <div className="sim-controls">
          <div className="sim-field">
            <label className="kpi-label">Monthly Growth: {simGrowthPct.toFixed(1)}%</label>
            <input
              type="range"
              min="0"
              max="20"
              step="0.5"
              value={simGrowthPct}
              onChange={(e) => setSimGrowthPct(Number(e.target.value))}
            />
          </div>
          <div className="sim-field">
            <label className="kpi-label">Monthly Churn: {simChurnPct.toFixed(1)}%</label>
            <input
              type="range"
              min="0.5"
              max="15"
              step="0.5"
              value={simChurnPct}
              onChange={(e) => setSimChurnPct(Number(e.target.value))}
            />
          </div>
          <div className="sim-field">
            <label className="kpi-label">INR Price Lift: +{simPriceLiftPct}%</label>
            <input
              type="range"
              min="-15"
              max="35"
              step="1"
              value={simPriceLiftPct}
              onChange={(e) => setSimPriceLiftPct(Number(e.target.value))}
            />
          </div>
        </div>
        <PlotlyChart data={simForecastData} theme={theme} />
        <div className="insight-bar">{metrics.forecast.insight}</div>
      </section>

      <main className="panel-grid">
        <CohortHeatmap retention={metrics.retention} theme={theme} />

        <section className="panel">
          <div className="panel-title">RFM Average Spend by Segment (INR)</div>
          <div className="panel-desc">
            Average INR subscription value across customer tiers scored on recency, frequency, and spend.
          </div>
          <PlotlyChart data={rfmData} theme={theme} />
          <div className="insight-bar">{metrics.rfm.insight}</div>
        </section>

        <section className="panel">
          <div className="panel-title">Churn Reason Breakdown</div>
          <div className="panel-desc">
            Why accounts churned in the dataset so product and customer success teams can fix root causes.
          </div>
          <PlotlyChart data={reasonsData} theme={theme} />
          <div className="insight-bar">
            {(metrics.drivers && metrics.drivers.insight) || FALLBACK_DATA.drivers.insight}
          </div>
        </section>

        <section className="panel">
          <div className="panel-title">Account Churn Risk Watchlist & Playbooks</div>
          <div className="panel-desc">
            Filter accounts by risk tier and see suggested retention actions.
          </div>
          <FilterBar activeTier={riskFilter} onSelectTier={setRiskFilter} />
          <div className="watchlist-list">
            {filteredWatchlist.length === 0 && (
              <div className="watch-item">
                <div>No accounts in this tier for the current dataset.</div>
              </div>
            )}
            {filteredWatchlist.map((acc) => (
              <div key={acc.account_id} className="watch-item">
                <div>
                  <strong>{acc.display_label || acc.account_id}</strong> · {acc.plan_tier} · {formatINR(acc.mrr_inr)}
                  <div className="kpi-sub">{acc.playbook}</div>
                </div>
                <span className={`badge ${acc.risk_tier === "High Risk" ? "badge-warn" : ""}`}>
                  {acc.risk_tier} ({acc.risk_score})
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="sys-footer">
        <span>CohortLens Analytics Engine · FastAPI + Pandas + SciPy + React + Plotly</span>
        <span>Currency: INR (FX {metrics.fx_rate || 84.0}) · Engine: {meta.source_label}</span>
      </footer>
    </div>
  );
}
