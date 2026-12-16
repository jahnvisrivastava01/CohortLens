import React from "react";

export default function FilterBar({ tiers = ["All", "High Risk", "Medium Risk", "Healthy"], activeTier, onSelectTier }) {
  return (
    <div className="toolbar-actions" style={{ marginBottom: "10px" }}>
      {tiers.map((tier) => (
        <button
          key={tier}
          className={`btn ${activeTier === tier ? "btn-primary" : ""}`}
          onClick={() => onSelectTier(tier)}
        >
          {tier}
        </button>
      ))}
    </div>
  );
}
