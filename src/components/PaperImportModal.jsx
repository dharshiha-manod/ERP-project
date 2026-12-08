// src/components/PaperImportModal.jsx
// Import paper / board stock from a Tally "Stock Summary" Excel export.
// Upload → preview (OK / Check per row, editable sheets-per-pack) → confirm → POST /products/import.
import { useState } from "react";
import * as XLSX from "xlsx";
import { unitsAPI, productsAPI } from "../api/productAPI";
import { parseTallyStockSheet, finalizeRow, toImportPayload } from "../lib/paperImport";

const th = { textAlign: "left", padding: "6px 8px", fontSize: 11, color: "#64748b", borderBottom: "1px solid #e2e8f0", whiteSpace: "nowrap" };
const td = { padding: "6px 8px", fontSize: 12, borderBottom: "1px solid #f1f5f9", verticalAlign: "top" };
const btn = { padding: "8px 16px", border: "1px solid #cbd5e1", borderRadius: 6, background: "#fff", fontSize: 13, cursor: "pointer" };
const btnP = { ...btn, background: "#1a6b3c", color: "#fff", border: "1px solid #1a6b3c", fontWeight: 600 };

// make sure the units used by the import exist (Sheet, Nos, ...)
async function ensureUnits(names) {
  const res = await unitsAPI.getAll({ limit: 500 });
  const have = new Set((res.units || []).flatMap(u => [u.name, u.short_name].filter(Boolean).map(s => s.toLowerCase())));
  for (const n of names) {
    if (!have.has(n.toLowerCase())) {
      await unitsAPI.create({ name: n, short_name: n, allow_decimal: n.toLowerCase() === "kgs" });
      have.add(n.toLowerCase());
    }
  }
}

export default function PaperImportModal({ onClose, onDone }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(""); setResult(null);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false });
      const parsed = parseTallyStockSheet(aoa).map(finalizeRow);
      if (!parsed.length) setErr("No stock rows found. Export Tally → Stock Summary (name, closing qty, rate, value) to Excel.");
      setRows(parsed);
    } catch (ex) { setErr("Could not read the file: " + ex.message); }
  };

  const editPack = (i, v) => setRows(rs => rs.map((r, k) => {
    if (k !== i) return r;
    const n = finalizeRow({ ...r, packSheets: v });
    return { ...n, status: Number(v) > 0 && !r.neg ? "ok" : "check", warnings: Number(v) > 0 ? [] : r.warnings };
  }));
  const drop = (i) => setRows(rs => rs.filter((_, k) => k !== i));

  const runImport = async () => {
    setBusy(true); setErr("");
    try {
      const good = rows.filter(r => r.kind !== "paper" || Number(r.packSheets) > 0);
      await ensureUnits([...new Set(good.map(r => r.unit))]);
      const res = await productsAPI.importRows(toImportPayload(good));
      setResult(res);
      onDone && onDone(res);
    } catch (ex) { setErr(ex.message); }
    setBusy(false);
  };

  const okN = rows.filter(r => r.status === "ok").length;
  const chkN = rows.length - okN;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "#fff", borderRadius: 10, width: "min(1100px, 96vw)", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "14px 18px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between" }}>
          <b>Import paper stock from Tally (Excel)</b>
          <button style={{ ...btn, padding: "2px 10px" }} onClick={onClose}>✕</button>
        </div>

        <div style={{ padding: 18, overflow: "auto" }}>
          <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} />
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>
            Tally → Stock Summary → Export (Excel). Name, size, GSM, Kgs, pack and stock are read automatically. Stock is stored in sheets.
          </div>
          {err && <div style={{ color: "#b91c1c", marginTop: 10, fontSize: 13 }}>{err}</div>}

          {rows.length > 0 && !result && (<>
            <div style={{ margin: "14px 0 8px", fontSize: 13 }}>
              <b>{rows.length}</b> items · <span style={{ color: "#15803d" }}>{okN} OK</span> · <span style={{ color: "#b45309" }}>{chkN} need a check</span>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>
                {["", "Tally item", "Size cm", "GSM", "Kg/pack", "Sheets/pack", "Tally qty", "= Sheets", "Rate/sheet", "Rate/Kg", "Status", ""].map(h => <th key={h} style={th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} style={{ background: r.status === "check" ? "#fffbeb" : "transparent" }}>
                    <td style={td}>{r.kind === "paper" ? "📄" : "🔩"}</td>
                    <td style={{ ...td, maxWidth: 360 }}>{r.name}</td>
                    <td style={td}>{r.kind === "paper" ? `${r.l} × ${r.w}` : "—"}</td>
                    <td style={td}>{r.kind === "paper" ? r.gsm : "—"}</td>
                    <td style={td}>{r.kind === "paper" ? (r.kg || "—") : "—"}</td>
                    <td style={td}>{r.kind === "paper"
                      ? <input type="number" min="0" style={{ width: 70, padding: "3px 5px", border: "1px solid #cbd5e1", borderRadius: 4 }}
                          value={r.packSheets || ""} onChange={e => editPack(i, e.target.value)} /> : "—"}</td>
                    <td style={td}>{r.qtyText}</td>
                    <td style={td}>{r.openingStock}</td>
                    <td style={td}>{r.purchasePrice}</td>
                    <td style={td}>{r.kind === "paper" ? (r.ratePerKg || "—") : "—"}</td>
                    <td style={{ ...td, color: r.status === "ok" ? "#15803d" : "#b45309", maxWidth: 260 }}>
                      {r.status === "ok" ? "OK" : "Check"}
                      {r.warnings?.map((w, k) => <div key={k} style={{ fontSize: 11 }}>{w}</div>)}
                    </td>
                    <td style={td}><button style={{ ...btn, padding: "1px 8px" }} onClick={() => drop(i)} title="Skip this row">✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>)}

          {result && (
            <div style={{ marginTop: 14, fontSize: 13 }}>
              <div style={{ color: "#15803d", fontWeight: 600 }}>{result.created} product(s) imported{result.failed ? `, ${result.failed} failed` : ""}.</div>
              {(result.errors || []).map((x, i) => <div key={i} style={{ color: "#b91c1c", fontSize: 12 }}>Row {x.row}: {x.product} — {x.error}</div>)}
            </div>
          )}
        </div>

        <div style={{ padding: "12px 18px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button style={btn} onClick={onClose}>{result ? "Close" : "Cancel"}</button>
          {rows.length > 0 && !result && (
            <button style={btnP} disabled={busy} onClick={runImport}>{busy ? "Importing…" : `Import ${rows.length} item(s)`}</button>
          )}
        </div>
      </div>
    </div>
  );
}