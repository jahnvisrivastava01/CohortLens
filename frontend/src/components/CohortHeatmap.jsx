import React, { useMemo } from "react";
import PlotlyChart from "./PlotlyChart";

export default function CohortHeatmap({ retention, theme }) {
  const heatmapData = useMemo(
    () => [
      {
        z: retention.matrix,
        x: retention.month_indices.map((m) => `Month +${m}`),
        y: retention.cohorts,
        type: "heatmap",
        colorscale: "Blues",
      },
    ],
    [retention]
  );

  return (
    <section className="panel">
      <div className="panel-title">Cohort Retention Matrix (%)</div>
      <div className="panel-desc">
        Share of accounts from each signup cohort still active at tenure month +0 to +3.
      </div>
      <PlotlyChart data={heatmapData} theme={theme} />
      <div className="insight-bar">{retention.insight}</div>
    </section>
  );
}
