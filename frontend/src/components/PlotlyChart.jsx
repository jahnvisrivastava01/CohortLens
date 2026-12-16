import React, { useEffect, useRef } from "react";
import Plotly from "plotly.js-dist-min";

export default function PlotlyChart({ data, layout = {}, theme = "dark" }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const isDark = theme === "dark";
    const mergedLayout = {
      autosize: true,
      margin: { t: 20, r: 20, b: 42, l: 58 },
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      font: {
        family: "'Google Sans', -apple-system, BlinkMacSystemFont, sans-serif",
        color: isDark ? "#e2e8f0" : "#0f172a",
        size: 12,
      },
      xaxis: { gridcolor: isDark ? "#1e293b" : "#e2e8f0" },
      yaxis: { gridcolor: isDark ? "#1e293b" : "#e2e8f0" },
      ...layout,
    };

    Plotly.newPlot(el, data, mergedLayout, { responsive: true, displayModeBar: false });
    const handleResize = () => Plotly.Plots.resize(el);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      Plotly.purge(el);
    };
  }, [data, layout, theme]);

  return <div ref={containerRef} className="plot-box" />;
}
