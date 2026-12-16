import React from "react";

export default function CsvUploader({ onUpload }) {
  return (
    <label className="btn">
      Upload CSV
      <input type="file" accept=".csv" onChange={onUpload} hidden />
    </label>
  );
}
