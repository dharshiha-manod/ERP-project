// Quantity / rate helper for Purchase (and later Sales) lines.
// Shows ONLY in a Printing & Packaging industry, and only for products with a pack spec.
// Line quantity stays in SHEETS and unit cost per SHEET — this just converts packs / kg / pack-rate.
import { useState } from "react";
import { useIndustry } from "../context/IndustryContext";
import { getPackSpec, fmtPackQty, kgToSheets, sheetsToKg } from "../lib/packQty";

const PRINTING_TYPE = "printing_packaging";

const inp = { width: 64, padding: "4px 6px", border: "1px solid #cbd5e1", borderRadius: 5, fontSize: 12 };
const lab = { fontSize: 11, color: "#64748b" };
const n = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };

export default function PackQtyHelper({ cf, qty, onQty, unitCost, onUnitCost }) {
  const { activeIndustry } = useIndustry();
  const [kgText, setKgText] = useState(null);
  const [rateText, setRateText] = useState(null);
  const [rateKgText, setRateKgText] = useState(null);
  if (activeIndustry?.industry_type !== PRINTING_TYPE) return null;
  const spec = getPackSpec(cf);
  if (!spec) return null;

  const total = Math.round(n(qty));
  const packs = Math.floor(total / spec.sheets);
  const loose = total - packs * spec.sheets;
  const setPacks = (p) => onQty(Math.max(0, Math.round(n(p)) * spec.sheets + loose));
  const setLoose = (s) => onQty(Math.max(0, packs * spec.sheets + Math.round(n(s))));
  const setKg = (k) => { setKgText(k); onQty(kgToSheets(k, spec)); };
  const setRate = (r) => { setRateText(r); onUnitCost(Math.round((n(r) / spec.sheets) * 10000) / 10000); };
  // Rate per Kg (how the supplier / Tally quotes it) -> cost per sheet = rate/kg x kg per pack / sheets per pack
  const setRateKg = (r) => { setRateKgText(r); if (spec.kg > 0) onUnitCost(Math.round(((n(r) * spec.kg) / spec.sheets) * 10000) / 10000); };

  return (
    <div style={{ marginTop: 6, padding: 6, background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: 6 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label><div style={lab}>{spec.label}</div><input style={inp} type="number" min="0" value={packs} onChange={(e) => setPacks(e.target.value)} /></label>
        <label><div style={lab}>+ Sheets</div><input style={inp} type="number" min="0" value={loose} onChange={(e) => setLoose(e.target.value)} /></label>
        {spec.kg > 0 && (
          <label><div style={lab}>or Kg</div>
            <input style={inp} type="number" min="0" step="any" value={kgText ?? sheetsToKg(total, spec)}
              onChange={(e) => setKg(e.target.value)} onBlur={() => setKgText(null)} /></label>
        )}
        <label><div style={lab}>Rate / {spec.label}</div>
          <input style={{ ...inp, width: 84 }} type="number" min="0" step="any"
            value={rateText ?? (Math.round(n(unitCost) * spec.sheets * 100) / 100)}
            onChange={(e) => setRate(e.target.value)} onBlur={() => setRateText(null)} /></label>
        {spec.kg > 0 && (
          <label><div style={lab}>or Rate / Kg</div>
            <input style={{ ...inp, width: 84 }} type="number" min="0" step="any"
              value={rateKgText ?? (Math.round(((n(unitCost) * spec.sheets) / spec.kg) * 100) / 100)}
              onChange={(e) => setRateKg(e.target.value)} onBlur={() => setRateKgText(null)} /></label>
        )}
      </div>
      <div style={{ fontSize: 11, color: "#475569", marginTop: 4 }}>
        {fmtPackQty(total, cf)} = {total} sheets{spec.kg > 0 ? ` · ${sheetsToKg(total, spec)} Kg` : ""}
      </div>
    </div>
  );
}