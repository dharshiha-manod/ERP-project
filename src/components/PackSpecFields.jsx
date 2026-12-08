// src/components/PackSpecFields.jsx
// Optional "Paper / sheet pack" block for the Product form. Saves into custom_fields (existing JSONB).
import { useState } from "react";
import { calcKgPerPack, getPackSpec, packsToSheets, buildPaperName } from "../lib/packQty";

const KEYS = ["pack_label", "pack_sheets", "pack_kg", "size_l_cm", "size_w_cm", "gsm"];
const box  = { border: "1px dashed #cbd5e1", borderRadius: 8, padding: 12, margin: "12px 0", background: "#f8fafc" };
const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10, marginTop: 10 };
const lbl  = { display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 };
const inp  = { width: "100%", padding: "7px 9px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, boxSizing: "border-box" };
const btn  = { padding: "7px 12px", border: "1px solid #cbd5e1", borderRadius: 6, background: "#fff", fontSize: 12, cursor: "pointer" };

export default function PackSpecFields({ values, setValues, brand, onName, onOpeningStock, onRatePerSheet }) {
  const v = values || {};
  const [on, setOn] = useState(Number(v.pack_sheets) > 0);
  const [openPk, setOpenPk] = useState("");
  const [openSh, setOpenSh] = useState("");
  const [rate, setRate] = useState("");
  const [rateKg, setRateKg] = useState("");
  const spec = getPackSpec(v);

  const put = (patch, recalc = true) => setValues(prev => {
    const m = { ...(prev || {}), ...patch };
    if (recalc) { const kg = calcKgPerPack(m.size_l_cm, m.size_w_cm, m.gsm, m.pack_sheets); if (kg) m.pack_kg = kg; }
    return m;
  });
  const toggle = (checked) => {
    setOn(checked);
    if (!checked) setValues(prev => { const m = { ...(prev || {}) }; KEYS.forEach(k => delete m[k]); return m; });
  };
  const num = (key, label, recalc = true) => (
    <div>
      <label style={lbl}>{label}</label>
      <input style={inp} type="number" min="0" step="any" value={v[key] ?? ""} onChange={e => put({ [key]: e.target.value }, recalc)} />
    </div>
  );

  return (
    <div style={box}>
      <label style={{ fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
        <input type="checkbox" checked={on} onChange={e => toggle(e.target.checked)} style={{ marginRight: 8 }} />
        Paper / sheet-pack product (Pkt / Grs of sheets)
      </label>
      {on && (<>
        <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>
          Stock is kept in <b>sheets</b> — set Unit = Sheet. Packs and Kgs are converted automatically.
        </div>
        <div style={grid}>
          <div>
            <label style={lbl}>Pack name</label>
            <select style={inp} value={v.pack_label || "Pkt"} onChange={e => put({ pack_label: e.target.value }, false)}>
              <option value="Pkt">Pkt</option><option value="Grs">Grs</option><option value="Ream">Ream</option>
            </select>
          </div>
          {num("pack_sheets", "Sheets per pack")}
          {num("size_l_cm", "Length (cm)")}
          {num("size_w_cm", "Width (cm)")}
          {num("gsm", "GSM")}
          {num("pack_kg", "Kgs per pack (auto)", false)}
        </div>
        {spec && (
          <div style={{ ...grid, alignItems: "end" }}>
            <div><label style={lbl}>Opening: packs</label><input style={inp} type="number" min="0" value={openPk} onChange={e => setOpenPk(e.target.value)} /></div>
            <div><label style={lbl}>+ loose sheets</label><input style={inp} type="number" min="0" value={openSh} onChange={e => setOpenSh(e.target.value)} /></div>
            <div><button type="button" style={btn} onClick={() => onOpeningStock && onOpeningStock(packsToSheets({ packs: openPk, sheets: openSh }, spec))}>Set opening stock (sheets)</button></div>
            <div><label style={lbl}>Rate per pack</label><input style={inp} type="number" min="0" step="any" value={rate} onChange={e => setRate(e.target.value)} /></div>
            <div><button type="button" style={btn} onClick={() => onRatePerSheet && rate && onRatePerSheet(Math.round((parseFloat(rate) / spec.sheets) * 10000) / 10000)}>Set purchase rate (per sheet)</button></div>
            {spec.kg > 0 && <div><label style={lbl}>or Rate per Kg</label><input style={inp} type="number" min="0" step="any" value={rateKg} onChange={e => setRateKg(e.target.value)} /></div>}
            {spec.kg > 0 && <div><button type="button" style={btn} onClick={() => onRatePerSheet && rateKg && onRatePerSheet(Math.round(((parseFloat(rateKg) * spec.kg) / spec.sheets) * 10000) / 10000)}>Set purchase rate from Kg rate</button></div>}
            <div><button type="button" style={btn} onClick={() => onName && onName(buildPaperName(v, brand))}>Generate product name</button></div>
          </div>
        )}
      </>)}
    </div>
  );
} 