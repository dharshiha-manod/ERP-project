/**
 * WipBoardTab.jsx — Manod ERP · Manufacturing
 * ─────────────────────────────────────────────────────────────────
 * Screen for  /manufacturing?tab=wipboard
 * Live view of how much material is sitting at each stage of every
 * open routed Work Order. Click a Work Order to open its stage screen.
 * Auto-refreshes every 30 seconds.
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import { fetchWipBoard } from "../api/manufacturingAPI";
import RoutedWorkOrderModal, { StatusPill } from "./RoutedWorkOrderModal";

const C = {
  green: "#1a5c38", greenLight: "#e8f4ee", greenBorder: "#b6d9c5",
  white: "#ffffff", gray50: "#f8fafc", gray100: "#f1f5f9", gray200: "#e2e8f0", gray300: "#cbd5e1",
  gray400: "#94a3b8", gray500: "#64748b", gray600: "#475569", gray700: "#334155", gray800: "#1e293b", gray900: "#0f172a",
  blue: "#1e40af", blueBg: "#eff6ff", blueBd: "#bfdbfe",
  amber: "#92400e", amberBg: "#fffbeb", amberBd: "#fde68a",
  red: "#991b1b", redBg: "#fef2f2", redBd: "#fecaca",
  purple: "#5b21b6", purpleBg: "#f5f3ff", purpleBd: "#ddd6fe",
};
const font = "'Inter','Segoe UI',system-ui,sans-serif";
const fmt = (v) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const card = { background: C.white, border: `1px solid ${C.gray200}`, borderRadius: 10, padding: 18, marginBottom: 16 };

const Kpi = ({ label, value, color }) => (
  <div style={{ ...card, marginBottom: 0, flex: 1, minWidth: 160, padding: "14px 18px" }}>
    <div style={{ fontSize: 11.5, fontWeight: 700, color: C.gray500, textTransform: "uppercase", letterSpacing: ".04em" }}>{label}</div>
    <div style={{ fontSize: 24, fontWeight: 700, color, marginTop: 4 }}>{value}</div>
  </div>
);

export default function WipBoardTab({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openWo, setOpenWo] = useState(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const d = await fetchWipBoard();
      setRows(Array.isArray(d) ? d : []);
    } catch (e) { if (!silent) show(e.message, "error"); }
    finally { if (!silent) setLoading(false); }
  }, [show]);

  useEffect(() => {
    load();
    const t = setInterval(() => load(true), 30000);
    return () => clearInterval(t);
  }, [load]);

  const groups = useMemo(() => {
    const m = new Map();
    rows.forEach(r => {
      if (!m.has(r.wo_id)) m.set(r.wo_id, { wo_id: r.wo_id, wo_number: r.wo_number, product_name: r.product_name, ops: [] });
      m.get(r.wo_id).ops.push(r);
    });
    const q = search.trim().toLowerCase();
    return [...m.values()].filter(g => !q || `${g.wo_number} ${g.product_name}`.toLowerCase().includes(q));
  }, [rows, search]);

  const totalWip = rows.reduce((a, r) => a + Math.max(0, Number(r.wip_balance) || 0), 0);
  const totalHold = rows.reduce((a, r) => a + (Number(r.qc_hold_qty) || 0), 0);
  const totalLost = rows.reduce((a, r) => a + (Number(r.rejected_qty) || 0) + (Number(r.wastage_qty) || 0), 0);

  // stage-wise summary across every open WO
  const byStage = useMemo(() => {
    const m = new Map();
    rows.forEach(r => {
      const k = r.op_name;
      if (!m.has(k)) m.set(k, { name: k, seq: r.seq_no, wip: 0, hold: 0, pending: 0 });
      const s = m.get(k);
      s.seq = Math.min(s.seq, r.seq_no);
      s.wip += Math.max(0, Number(r.wip_balance) || 0);
      s.hold += Number(r.qc_hold_qty) || 0;
      s.pending += Math.max(0, Number(r.pending_qty) || 0);
    });
    return [...m.values()].sort((a, b) => a.seq - b.seq);
  }, [rows]);

  return (
    <div style={{ fontFamily: font }}>
      <div style={{ marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: C.gray900 }}>WIP Board</h1>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: C.gray500 }}>Live work-in-progress at every stage of open routed Work Orders. Refreshes every 30 seconds.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search WO / product…"
            style={{ padding: "8px 12px", border: `1px solid ${C.gray300}`, borderRadius: 6, fontSize: 13, fontFamily: font, width: 220 }} />
          <button onClick={() => load()} style={{ padding: "8px 14px", borderRadius: 6, border: `1px solid ${C.gray300}`, background: C.white, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font, color: C.gray700 }}>Refresh</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 16 }}>
        <Kpi label="Open Work Orders" value={groups.length} color={C.green} />
        <Kpi label="WIP Quantity" value={fmt(totalWip)} color={C.blue} />
        <Kpi label="Waiting for QC" value={fmt(totalHold)} color={C.purple} />
        <Kpi label="Rejected + Wastage" value={fmt(totalLost)} color={C.red} />
      </div>

      {byStage.length > 0 && (
        <div style={card}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.gray900, marginBottom: 10 }}>By stage (all open Work Orders)</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {byStage.map(s => (
              <div key={s.name} style={{ border: `1px solid ${C.gray200}`, borderRadius: 8, padding: "10px 14px", minWidth: 150, background: C.gray50 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: C.gray700 }}>{s.seq}. {s.name}</div>
                <div style={{ fontSize: 12, color: C.gray600, marginTop: 6 }}>WIP: <b>{fmt(s.wip)}</b></div>
                <div style={{ fontSize: 12, color: C.gray600 }}>Pending: <b>{fmt(s.pending)}</b></div>
                <div style={{ fontSize: 12, color: s.hold > 0 ? C.purple : C.gray600 }}>QC hold: <b>{fmt(s.hold)}</b></div>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading && <div style={{ ...card, textAlign: "center", color: C.gray400 }}>Loading…</div>}

      {!loading && groups.length === 0 && (
        <div style={{ ...card, textAlign: "center", color: C.gray500, padding: 40 }}>
          No open routed Work Orders. Create a Work Order with a routing, then issue materials to start it.
        </div>
      )}

      {groups.map(g => (
        <div key={g.wo_id} style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
            <div>
              <span style={{ fontSize: 14, fontWeight: 700, color: C.gray900 }}>{g.wo_number}</span>
              <span style={{ fontSize: 13, color: C.gray500, marginLeft: 10 }}>{g.product_name}</span>
            </div>
            <button onClick={() => setOpenWo(g.wo_id)} style={{ padding: "6px 14px", borderRadius: 6, border: "none", background: C.green, color: C.white, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: font }}>Open stages</button>
          </div>
          <div style={{ display: "flex", gap: 0, overflowX: "auto", alignItems: "stretch" }}>
            {g.ops.map((o, i) => {
              const hasHold = Number(o.qc_hold_qty) > 0;
              const border = o.status === "completed" ? C.greenBorder : hasHold ? C.purpleBd : o.status === "in_progress" ? C.amberBd : C.gray200;
              const bg = o.status === "completed" ? C.greenLight : hasHold ? C.purpleBg : o.status === "in_progress" ? C.amberBg : C.white;
              return (
                <div key={o.wo_operation_id} style={{ display: "flex", alignItems: "center" }}>
                  <div style={{ border: `1px solid ${border}`, background: bg, borderRadius: 8, padding: "10px 12px", minWidth: 170 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: C.gray800 }}>{o.seq_no}. {o.op_name}</span>
                      <StatusPill value={o.status} />
                    </div>
                    <div style={{ fontSize: 12, color: C.gray600, marginTop: 8, lineHeight: 1.7 }}>
                      <div>WIP here: <b style={{ color: C.blue }}>{fmt(o.wip_balance)}</b></div>
                      <div>Pending: <b>{fmt(o.pending_qty)}</b></div>
                      <div>QC hold: <b style={{ color: hasHold ? C.purple : C.gray600 }}>{fmt(o.qc_hold_qty)}</b></div>
                      <div>Done: <b style={{ color: C.green }}>{fmt(o.completed_qty)}</b> · Lost: <b style={{ color: C.red }}>{fmt(Number(o.rejected_qty) + Number(o.wastage_qty))}</b></div>
                    </div>
                  </div>
                  {i < g.ops.length - 1 && <div style={{ padding: "0 8px", color: C.gray400, fontSize: 18 }}>→</div>}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {openWo && (
        <RoutedWorkOrderModal woId={openWo} show={show}
          onClose={() => { setOpenWo(null); load(true); }}
          onChanged={() => load(true)} />
      )}
    </div>
  );
}