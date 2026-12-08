// src/components/CartonSpecFields.jsx
// "Carton / box" block for the Product form. Shown ONLY in a Printing & Packaging workspace.
// Saves into custom_fields (existing JSONB). A Job Order reads these to auto-fill box size, colours, finishing and ups.
import { useState } from "react";
import { useIndustry } from "../context/IndustryContext";
import { SEGMENTS, BOX_STYLES, CARTON_KEYS, boxSizeLabel } from "../lib/cartonSpec";

const box  = { border: "1px dashed #cbd5e1", borderRadius: 8, padding: 12, margin: "12px 0", background: "#f8fafc" };
const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, marginTop: 10 };
const lbl  = { display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 };
const inp  = { width: "100%", padding: "7px 9px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, boxSizing: "border-box" };

export default function CartonSpecFields({ values, setValues }) {
  const { activeIndustry } = useIndustry();
  const v = values || {};
  const [forced, setForced] = useState(false);
  if (activeIndustry?.industry_type !== "printing_packaging") return null;

  const on = forced || !!(v.segment || v.box_style);
  const put = (patch) => setValues(prev => ({ ...(prev || {}), ...patch }));
  const toggle = (checked) => {
    setForced(checked);
    if (!checked) setValues(prev => { const m = { ...(prev || {}) }; CARTON_KEYS.forEach(k => delete m[k]); return m; });
  };
  const text = (key, label, ph, type = "text") => (
    <div>
      <label style={lbl}>{label}</label>
      <input style={inp} type={type} min={type === "number" ? "0" : undefined} step={type === "number" ? "any" : undefined}
        placeholder={ph} value={v[key] ?? ""} onChange={e => put({ [key]: e.target.value })} />
    </div>
  );
  const pick = (key, label, list) => (
    <div>
      <label style={lbl}>{label}</label>
      <select style={inp} value={v[key] || ""} onChange={e => put({ [key]: e.target.value })}>
        <option value="">— select —</option>{list.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
    </div>
  );

  return (
    <div style={box}>
      <label style={{ fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
        <input type="checkbox" checked={on} onChange={e => toggle(e.target.checked)} style={{ marginRight: 8 }} />
        Carton / box product (segment, size, colours, finishing)
      </label>
      {on && (<>
        <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>
          For a finished box. A Job Order picks these up automatically (box size, colours, finishing, ups).
        </div>
        <div style={grid}>
          {pick("segment", "Segment", SEGMENTS)}
          {pick("box_style", "Box style", BOX_STYLES)}
          {text("box_l_cm", "Length (cm)", "", "number")}
          {text("box_w_cm", "Width (cm)", "", "number")}
          {text("box_h_cm", "Height (cm)", "", "number")}
          {text("colours", "Colours", "e.g. 4 colour + 1 special")}
          {text("finishing", "Finishing", "e.g. Gloss lamination + spot UV")}
          {text("ups", "Ups (boxes per sheet)", "e.g. 4", "number")}
          {text("die_no", "Die no.", "e.g. DIE-0123")}
          {text("board_spec", "Board used", "e.g. 350 GSM Duplex Grey Back")}
        </div>
        {boxSizeLabel(v) && <div style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>Box size: {boxSizeLabel(v)}</div>}
      </>)}
    </div>
  );
}