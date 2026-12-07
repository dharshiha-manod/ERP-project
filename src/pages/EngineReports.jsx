/**
 * EngineReports.jsx — Manod ERP · Manufacturing
 * ─────────────────────────────────────────────────────────────────
 * Stage-wise reports for ROUTED Work Orders. Rendered inside the
 * Production Reports tab and shares its date range.
 *
 * Props: from, to (YYYY-MM-DD), show(msg, type)
 */
import { useState, useEffect, useCallback } from "react";
import { fetchEngineReports } from "../api/manufacturingAPI";

const C = {
  green: "#1a5c38", greenLight: "#e8f4ee", greenBorder: "#b6d9c5",
  white: "#ffffff", gray50: "#f8fafc", gray100: "#f1f5f9", gray200: "#e2e8f0", gray300: "#cbd5e1",
  gray400: "#94a3b8", gray500: "#64748b", gray600: "#475569", gray700: "#334155", gray800: "#1e293b", gray900: "#0f172a",
  blue: "#1e40af", amber: "#92400e", red: "#991b1b", purple: "#5b21b6",
};
const font = "'Inter','Segoe UI',system-ui,sans-serif";
const num = (v) => Number(v || 0);
const fmt = (v) => num(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const money = (v) => `₹${num(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const th = { textAlign: "left", padding: "9px 12px", fontSize: 11, fontWeight: 700, color: C.gray500, background: C.gray50, borderBottom: `1px solid ${C.gray200}`, textTransform: "uppercase", letterSpacing: ".03em", whiteSpace: "nowrap" };
const td = { padding: "9px 12px", fontSize: 12.5, color: C.gray800, borderBottom: `1px solid ${C.gray100}` };

const toCSV = (rows, cols, name) => {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [cols.map(c => esc(c.l)).join(",")];
  rows.forEach(r => lines.push(cols.map(c => esc(c.csv ? c.csv(r) : r[c.k])).join(",")));
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};

function ReportTable({ rows, cols, file, empty = "No data for this period.", footer }) {
  if (!rows?.length) return <div style={{ padding: "34px 0", textAlign: "center", color: C.gray400, fontSize: 13 }}>{empty}</div>;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", padding: "8px 12px 0" }}>
        <button onClick={() => toCSV(rows, cols, file)} style={{ padding: "5px 12px", fontSize: 12, fontWeight: 600, border: `1px solid ${C.gray300}`, borderRadius: 6, background: C.white, cursor: "pointer", fontFamily: font, color: C.gray700 }}>Export CSV</button>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{cols.map(c => <th key={c.l} style={th}>{c.l}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{cols.map(c => <td key={c.l} style={td}>{c.render ? c.render(r) : (r[c.k] ?? "—")}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

const N = (k, l) => ({ k, l, render: r => fmt(r[k]), csv: r => num(r[k]) });
const Redn = (k, l) => ({ k, l, render: r => <span style={{ color: num(r[k]) > 0 ? C.red : C.gray500, fontWeight: num(r[k]) > 0 ? 700 : 400 }}>{fmt(r[k])}</span>, csv: r => num(r[k]) });

const TABS = [
  { k: "stage_wise", l: "Stage-wise" },
  { k: "pending_operations", l: "Pending Operations" },
  { k: "wip_inventory", l: "WIP Inventory" },
  { k: "rm_consumption", l: "RM Consumption" },
  { k: "machine_wise", l: "Machine-wise" },
  { k: "operator_wise", l: "Operator-wise" },
  { k: "rejection_wastage", l: "Rejection / Wastage" },
  { k: "planned_vs_actual", l: "Planned vs Actual" },
];

export default function EngineReports({ from, to, show }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("stage_wise");

  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await fetchEngineReports(from, to)); }
    catch (e) { show && show(e.message, "error"); setData(null); }
    finally { setLoading(false); }
  }, [from, to]); // eslint-disable-line

  useEffect(() => { load(); }, [load]);

  const d = data || {};
  const pva = d.planned_vs_actual || [];
  const plannedQty = pva.reduce((a, r) => a + num(r.planned_qty), 0);
  const actualQty = pva.reduce((a, r) => a + num(r.actual_qty), 0);
  const lostQty = (d.stage_wise || []).reduce((a, r) => a + num(r.rejected) + num(r.wastage), 0);
  const wipQty = (d.wip_inventory || []).reduce((a, r) => a + Math.max(0, num(r.wip_qty)), 0);

  const COLS = {
    stage_wise: [
      { k: "seq", l: "#", render: r => r.seq, csv: r => r.seq },
      { k: "op_name", l: "Stage", render: r => <b>{r.op_name}</b> },
      N("planned", "Planned"), N("input", "Input"), N("completed", "Completed"),
      Redn("rejected", "Rejected"), Redn("wastage", "Wastage"), N("pending", "Pending"),
    ],
    pending_operations: [
      { k: "wo_number", l: "Work Order", render: r => <b>{r.wo_number}</b> },
      { k: "product_name", l: "Product" }, { k: "op_name", l: "Stage" },
      { k: "status", l: "Status", render: r => <span style={{ textTransform: "capitalize" }}>{String(r.status || "").replace(/_/g, " ")}</span> },
      N("pending_qty", "Pending"), N("qc_hold_qty", "QC Hold"),
      { k: "machine_name", l: "Machine", render: r => r.machine_name || "—" },
      { k: "operator_name", l: "Operator", render: r => r.operator_name || "—" },
    ],
    wip_inventory: [
      { k: "seq", l: "#", render: r => r.seq, csv: r => r.seq },
      { k: "op_name", l: "Stage", render: r => <b>{r.op_name}</b> },
      N("wip_qty", "WIP Quantity"), N("qc_hold_qty", "Waiting for QC"),
    ],
    rm_consumption: [
      { k: "item", l: "Material", render: r => <b>{r.item}</b> }, { k: "unit", l: "Unit", render: r => r.unit || "—" },
      N("planned", "Planned"), N("issued", "Issued"), N("returned", "Returned"), N("consumed", "Consumed"),
      { k: "cost", l: "Cost", render: r => money(r.cost), csv: r => num(r.cost) },
    ],
    machine_wise: [
      { k: "machine", l: "Machine", render: r => <b>{r.machine}</b> },
      N("stages", "Stages"), N("completed", "Completed"), Redn("rejected", "Rejected"), Redn("wastage", "Wastage"),
      { k: "hours", l: "Hours", render: r => r.hours == null ? "—" : fmt(r.hours), csv: r => r.hours ?? "" },
    ],
    operator_wise: [
      { k: "operator", l: "Operator", render: r => <b>{r.operator}</b> },
      N("entries", "Entries"), N("completed", "Completed"), Redn("rejected", "Rejected"), Redn("wastage", "Wastage"),
    ],
    rejection_wastage: [
      { k: "op_name", l: "Stage", render: r => <b>{r.op_name}</b> }, { k: "reason", l: "Reason" },
      Redn("rejected", "Rejected"), Redn("wastage", "Wastage"),
    ],
    planned_vs_actual: [
      { k: "wo_number", l: "Work Order", render: r => <b>{r.wo_number}</b> }, { k: "product_name", l: "Product" },
      { k: "status", l: "Status", render: r => <span style={{ textTransform: "capitalize" }}>{String(r.status || "").replace(/_/g, " ")}</span> },
      N("planned_qty", "Planned Qty"),
      { k: "actual_qty", l: "Actual Qty", render: r => r.actual_qty == null ? "—" : fmt(r.actual_qty), csv: r => r.actual_qty ?? "" },
      { k: "qv", l: "Qty Variance", render: r => { if (r.actual_qty == null) return "—"; const v = num(r.actual_qty) - num(r.planned_qty); return <span style={{ color: v < 0 ? C.red : C.green, fontWeight: 700 }}>{v > 0 ? "+" : ""}{fmt(v)}</span>; }, csv: r => r.actual_qty == null ? "" : num(r.actual_qty) - num(r.planned_qty) },
      { k: "planned_cost", l: "Planned Cost", render: r => money(r.planned_cost), csv: r => num(r.planned_cost) },
      { k: "actual_cost", l: "Actual Cost", render: r => r.actual_cost == null ? "—" : money(r.actual_cost), csv: r => r.actual_cost ?? "" },
      { k: "cv", l: "Cost Variance", render: r => { if (r.actual_cost == null) return "—"; const v = num(r.actual_cost) - num(r.planned_cost); return <span style={{ color: v > 0 ? C.red : C.green, fontWeight: 700 }}>{v > 0 ? "+" : ""}{money(v)}</span>; }, csv: r => r.actual_cost == null ? "" : num(r.actual_cost) - num(r.planned_cost) },
    ],
  };

  const Kpi = ({ label, value, color }) => (
    <div style={{ flex: 1, minWidth: 150, background: C.white, border: `1px solid ${C.gray200}`, borderRadius: 10, padding: "12px 16px" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: C.gray500, textTransform: "uppercase", letterSpacing: ".04em" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color, marginTop: 4 }}>{value}</div>
    </div>
  );

  return (
    <div style={{ fontFamily: font, marginTop: 28 }}>
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: C.gray900 }}>Stage-wise Production Reports</div>
        <div style={{ fontSize: 12.5, color: C.gray500, marginTop: 2 }}>Routed Work Orders created between {from} and {to}. WIP Inventory always shows the current position.</div>
      </div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <Kpi label="Routed Work Orders" value={pva.length} color={C.green} />
        <Kpi label="Planned Qty" value={fmt(plannedQty)} color={C.blue} />
        <Kpi label="Finished Goods Posted" value={fmt(actualQty)} color={C.green} />
        <Kpi label="Rejected + Wastage" value={fmt(lostQty)} color={C.red} />
        <Kpi label="Current WIP" value={fmt(wipQty)} color={C.purple} />
        <Kpi label="Production Cost" value={money(d.total_production_cost)} color={C.amber} />
      </div>

      <div style={{ background: C.white, border: `1px solid ${C.gray200}`, borderRadius: 10, overflow: "hidden" }}>
        <div style={{ display: "flex", gap: 2, padding: "0 12px", borderBottom: `1px solid ${C.gray200}`, overflowX: "auto" }}>
          {TABS.map(t => (
            <button key={t.k} onClick={() => setTab(t.k)} style={{ padding: "11px 14px", border: "none", background: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: font, whiteSpace: "nowrap", color: tab === t.k ? C.green : C.gray500, borderBottom: tab === t.k ? `2px solid ${C.green}` : "2px solid transparent" }}>{t.l}</button>
          ))}
        </div>
        {loading && !data
          ? <div style={{ padding: 40, textAlign: "center", color: C.gray400, fontSize: 13 }}>Loading…</div>
          : <ReportTable rows={d[tab] || []} cols={COLS[tab]} file={`stage-report-${tab}.csv`}
              empty={tab === "wip_inventory" ? "No open routed Work Orders right now." : "No routed Work Order data for this period."} />}
      </div>
    </div>
  );
}