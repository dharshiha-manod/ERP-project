/**
 * RoutedWorkOrderModal.jsx — Manod ERP · Manufacturing
 * ─────────────────────────────────────────────────────────────────
 * Stage-wise execution screen for a ROUTED Work Order.
 *   • Issue raw materials (starts the WO)
 *   • Per stage: Start, Update (good / reject / wastage), QC
 *   • Finished Goods posting (auto when every stage is done, or manual button)
 *   • Tabs: Stages · Materials · QC records · WIP ledger · Audit
 *
 * Props: woId, onClose(), onChanged(detail), show(msg, type)
 */
import { useState, useEffect, useRef, useCallback } from "react";
import {
  fetchRoutedWorkOrder, issueWoMaterials, returnWoMaterial, postWoFinishedGoods,
  startWoStage, updateWoStage, recordStageQC,
  fetchWoAudit, fetchWoLedger, fetchRejectReasons, fetchMachines,
} from "../api/manufacturingAPI";

const C = {
  green: "#1a5c38", greenHover: "#164d2f", greenLight: "#e8f4ee", greenBorder: "#b6d9c5",
  white: "#ffffff", gray50: "#f8fafc", gray100: "#f1f5f9", gray200: "#e2e8f0", gray300: "#cbd5e1",
  gray400: "#94a3b8", gray500: "#64748b", gray600: "#475569", gray700: "#334155", gray800: "#1e293b", gray900: "#0f172a",
  blue: "#1e40af", blueBg: "#eff6ff", blueBd: "#bfdbfe",
  amber: "#92400e", amberBg: "#fffbeb", amberBd: "#fde68a",
  red: "#991b1b", redBg: "#fef2f2", redBd: "#fecaca",
  purple: "#5b21b6", purpleBg: "#f5f3ff", purpleBd: "#ddd6fe",
};
const font = "'Inter','Segoe UI',system-ui,sans-serif";
const inp = { width: "100%", padding: "8px 10px", border: `1px solid ${C.gray300}`, borderRadius: 6, fontSize: 13, color: C.gray800, background: C.white, boxSizing: "border-box", outline: "none", fontFamily: font };
const th = { textAlign: "left", padding: "8px 10px", fontSize: 11, fontWeight: 700, color: C.gray500, background: C.gray50, borderBottom: `1px solid ${C.gray200}`, textTransform: "uppercase", letterSpacing: ".03em", whiteSpace: "nowrap" };
const td = { padding: "9px 10px", fontSize: 12.5, color: C.gray800, borderBottom: `1px solid ${C.gray100}`, verticalAlign: "middle" };

const fmt = (v) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 4 });
// Paper / board lines are stored in sheets — show them the Tally way: "3 Grs 93 Sheet · 52.4 Kg"
const matQty = (q, m) => {
  const per = Number(m.pack_sheets) || 0;
  if (!(per > 0)) return fmt(q);
  const t = Math.round(Number(q) || 0), packs = Math.floor(t / per), loose = t - packs * per, kg = Number(m.pack_kg) > 0 ? Math.round((t / per) * Number(m.pack_kg) * 10) / 10 : 0;
  return `${[(packs || !loose) ? `${packs} ${m.pack_label || "Pkt"}` : "", loose ? `${loose} Sheet` : ""].filter(Boolean).join(" ")}${kg ? ` · ${kg} Kg` : ""}`;
};
const uid = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(16).slice(2)}`);

const STATUS_STYLE = {
  pending:     { c: C.gray600, bg: C.gray100,  bd: C.gray300 },
  in_progress: { c: C.amber,   bg: C.amberBg,  bd: C.amberBd },
  qc_hold:     { c: C.purple,  bg: C.purpleBg, bd: C.purpleBd },
  completed:   { c: C.green,   bg: C.greenLight, bd: C.greenBorder },
  planned:     { c: C.blue,    bg: C.blueBg,   bd: C.blueBd },
  cancelled:   { c: C.red,     bg: C.redBg,    bd: C.redBd },
};
export const StatusPill = ({ value }) => {
  const s = STATUS_STYLE[value] || STATUS_STYLE.pending;
  return (
    <span style={{ display: "inline-block", padding: "2px 10px", borderRadius: 20, fontSize: 11, fontWeight: 600, color: s.c, background: s.bg, border: `1px solid ${s.bd}`, textTransform: "capitalize", whiteSpace: "nowrap" }}>
      {String(value || "").replace(/_/g, " ")}
    </span>
  );
};

const btn = (kind = "ghost", disabled = false) => ({
  padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, fontFamily: font,
  cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1,
  border: kind === "primary" ? "none" : `1px solid ${kind === "danger" ? C.redBd : C.gray300}`,
  background: kind === "primary" ? C.green : kind === "danger" ? C.redBg : C.white,
  color: kind === "primary" ? C.white : kind === "danger" ? C.red : C.gray700,
});

const Fld = ({ label, req, children, hint }) => (
  <div>
    <label style={{ display: "block", fontSize: 11.5, fontWeight: 600, color: C.gray600, marginBottom: 4 }}>
      {label}{req && <span style={{ color: C.red }}> *</span>}
    </label>
    {children}
    {hint && <div style={{ fontSize: 11, color: C.gray500, marginTop: 3 }}>{hint}</div>}
  </div>
);

// ─────────────────────────────────────────────────────────────────
export default function RoutedWorkOrderModal({ woId, onClose, onChanged, show }) {
  const [wo, setWo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("stages");
  const [panel, setPanel] = useState(null);          // { type: 'update' | 'qc', op }
  const [reasons, setReasons] = useState([]);
  const [machines, setMachines] = useState([]);
  const [ledger, setLedger] = useState(null);
  const [audit, setAudit] = useState(null);

  const apply = useCallback((detail) => { setWo(detail); onChanged && onChanged(detail); }, [onChanged]);

  const load = useCallback(async () => {
    setLoading(true);
    try { setWo(await fetchRoutedWorkOrder(woId)); }
    catch (e) { show(e.message, "error"); onClose(); }
    finally { setLoading(false); }
  }, [woId]); // eslint-disable-line

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    fetchRejectReasons().then(d => setReasons(Array.isArray(d) ? d : [])).catch(() => {});
    fetchMachines().then(d => setMachines(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  // lazy tabs
  useEffect(() => {
    if (tab === "ledger") fetchWoLedger(woId).then(setLedger).catch(e => show(e.message, "error"));
    if (tab === "audit") fetchWoAudit(woId).then(setAudit).catch(e => show(e.message, "error"));
  }, [tab, woId, wo?.updated_at]); // eslint-disable-line

  const run = async (fn, okMsg) => {
    if (busy) return false;
    setBusy(true);
    try { const d = await fn(); apply(d); if (okMsg) show(okMsg); return true; }
    catch (e) { show(e.message, "error"); return false; }
    finally { setBusy(false); }
  };

  const issued = !!wo?.rm_issued_at;
  const posted = !!wo?.fg_posted_at;
  const closed = wo && (wo.status === "completed" || wo.status === "cancelled");
  const running = issued && !closed;
  const ops = wo?.operations || [];
  const allDone = ops.length > 0 && ops.every(o => o.status === "completed");

  const doIssue = () => {
    if (!confirm("Issue raw materials and start this Work Order? Stock will be deducted.")) return;
    run(() => issueWoMaterials(woId, {}), "Materials issued — Work Order started.");
  };
  const doStart = (op) => run(() => startWoStage(op.id, { idempotency_key: uid() }), `${op.op_name} started.`);
  const doPostFg = () => {
    if (!confirm("Post finished goods to stock now?")) return;
    run(() => postWoFinishedGoods(woId), "Finished goods posted.");
  };
  const doReturn = async (m) => {
    const max = Number(m.issued_qty) - Number(m.returned_qty);
    const v = window.prompt(`Return how much of "${m.item_name}"? (max ${fmt(max)})`, "");
    if (v === null || v === "") return;
    run(() => returnWoMaterial(woId, { product_id: m.product_id, qty: Number(v) }), "Material returned to stock.");
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16, fontFamily: font }} onClick={onClose}>
      <div style={{ background: C.white, borderRadius: 12, width: 1080, maxWidth: "98vw", maxHeight: "94vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 64px rgba(0,0,0,.22)" }} onClick={e => e.stopPropagation()}>

        {/* header */}
        <div style={{ padding: "16px 24px 12px", borderBottom: `1px solid ${C.gray100}`, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, color: C.gray900 }}>
              {wo ? wo.wo_number : "Work Order"} {wo && <span style={{ marginLeft: 8 }}><StatusPill value={wo.status} /></span>}
            </div>
            {wo && (
              <div style={{ fontSize: 12.5, color: C.gray500, marginTop: 3 }}>
                {wo.product_name} · {fmt(wo.quantity)} {wo.unit} · Routing: <b style={{ color: C.gray700 }}>{wo.routing_name || "—"}</b> · Progress {wo.progress || 0}%
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            {wo && !issued && !closed && <button style={btn("primary", busy)} disabled={busy} onClick={doIssue}>Issue Materials &amp; Start</button>}
            {wo && issued && !posted && allDone && <button style={btn("primary", busy)} disabled={busy} onClick={doPostFg}>Post Finished Goods</button>}
            <button style={btn("ghost")} onClick={load}>Refresh</button>
            <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 24, cursor: "pointer", color: C.gray400, lineHeight: 1 }}>×</button>
          </div>
        </div>

        {/* tabs */}
        <div style={{ display: "flex", gap: 4, padding: "0 24px", borderBottom: `1px solid ${C.gray200}` }}>
          {[["stages", "Stages"], ["materials", "Materials"], ["qc", "QC Records"], ["ledger", "WIP Ledger"], ["audit", "Audit"]].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} style={{ padding: "10px 14px", border: "none", background: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: font, color: tab === k ? C.green : C.gray500, borderBottom: tab === k ? `2px solid ${C.green}` : "2px solid transparent" }}>{l}</button>
          ))}
        </div>

        <div style={{ padding: "16px 24px 20px", overflowY: "auto", flex: 1 }}>
          {loading && !wo && <div style={{ padding: 40, textAlign: "center", color: C.gray400 }}>Loading…</div>}

          {wo && !issued && !closed && tab === "stages" && (
            <div style={{ background: C.amberBg, border: `1px solid ${C.amberBd}`, color: C.amber, borderRadius: 8, padding: "10px 14px", fontSize: 12.5, marginBottom: 14 }}>
              Raw materials are not issued yet. Click <b>Issue Materials &amp; Start</b> to deduct stock and release the first stage.
            </div>
          )}

          {/* ───── STAGES ───── */}
          {wo && tab === "stages" && (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    {["#", "Stage", "Status", "Input", "Completed", "Rejected", "Wastage", "QC Hold", "Pending", "Moved On", "Actions"].map(h => <th key={h} style={th}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {ops.map(o => {
                    const canStart = running && o.status === "pending" && Number(o.input_qty) > 0;
                    const canUpdate = running && Number(o.pending_qty) > 0;
                    const canQC = running && o.qc_required && Number(o.qc_hold_qty) > 0;
                    return (
                      <tr key={o.id}>
                        <td style={td}>{o.seq_no}</td>
                        <td style={td}>
                          <div style={{ fontWeight: 600 }}>{o.op_name}</div>
                          <div style={{ fontSize: 11, color: C.gray500 }}>
                            {o.qc_required ? "QC" : "No QC"}{o.track_sizes ? " · size-wise" : ""}{o.machine_name ? ` · ${o.machine_name}` : ""}{o.operator_name ? ` · ${o.operator_name}` : ""}
                          </div>
                        </td>
                        <td style={td}><StatusPill value={o.status} /></td>
                        <td style={td}>{fmt(o.input_qty)}</td>
                        <td style={{ ...td, color: C.green, fontWeight: 600 }}>{fmt(o.completed_qty)}</td>
                        <td style={{ ...td, color: Number(o.rejected_qty) > 0 ? C.red : C.gray500 }}>{fmt(o.rejected_qty)}</td>
                        <td style={{ ...td, color: Number(o.wastage_qty) > 0 ? C.amber : C.gray500 }}>{fmt(o.wastage_qty)}</td>
                        <td style={{ ...td, color: Number(o.qc_hold_qty) > 0 ? C.purple : C.gray500, fontWeight: Number(o.qc_hold_qty) > 0 ? 700 : 400 }}>{fmt(o.qc_hold_qty)}</td>
                        <td style={{ ...td, fontWeight: 700 }}>{fmt(o.pending_qty)}</td>
                        <td style={td}>{fmt(o.transferred_qty)}</td>
                        <td style={{ ...td, whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", gap: 6 }}>
                            {canStart && <button style={btn("ghost", busy)} disabled={busy} onClick={() => doStart(o)}>Start</button>}
                            {canUpdate && <button style={btn("primary", busy)} disabled={busy} onClick={() => setPanel({ type: "update", op: o })}>Update</button>}
                            {canQC && <button style={btn("ghost", busy)} disabled={busy} onClick={() => setPanel({ type: "qc", op: o })}>QC</button>}
                            {!canStart && !canUpdate && !canQC && <span style={{ color: C.gray400, fontSize: 12 }}>—</span>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {posted && (
                <div style={{ marginTop: 14, background: C.greenLight, border: `1px solid ${C.greenBorder}`, color: C.green, borderRadius: 8, padding: "10px 14px", fontSize: 13 }}>
                  Finished goods posted: <b>{fmt(wo.fg_posted_qty)} {wo.unit}</b> · Actual cost <b>{fmt(wo.actual_cost)}</b>
                </div>
              )}
            </div>
          )}

          {/* ───── MATERIALS ───── */}
          {wo && tab === "materials" && (
            <div style={{ overflowX: "auto" }}>
              {wo.materials?.length ? (
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr>{["Material", "Planned", "Issued", "Returned", "Consumed", "Unit Cost", "Cost", ""].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {wo.materials.map(m => {
                      const left = Number(m.issued_qty) - Number(m.returned_qty);
                      return (
                        <tr key={m.id}>
                          <td style={{ ...td, fontWeight: 600 }}>{m.item_name}</td>
                          <td style={td}>{matQty(m.planned_qty, m)}{Number(m.pack_sheets) > 0 ? "" : ` ${m.unit || ""}`}</td>
                          <td style={td}>{matQty(m.issued_qty, m)}</td>
                          <td style={td}>{matQty(m.returned_qty, m)}</td>
                          <td style={td}>{matQty(m.consumed_qty, m)}</td>
                          <td style={td}>{fmt(m.unit_cost)}</td>
                          <td style={td}>{fmt(m.consumed_cost)}</td>
                          <td style={td}>{issued && !posted && left > 0 && m.product_id && <button style={btn("ghost", busy)} disabled={busy} onClick={() => doReturn(m)}>Return</button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : <div style={{ padding: 30, textAlign: "center", color: C.gray400 }}>No materials. Link a BOM on the Work Order to get raw-material lines.</div>}
              <div style={{ marginTop: 12, fontSize: 12.5, color: C.gray600 }}>Planned cost: <b>{fmt(wo.planned_cost)}</b></div>
            </div>
          )}

          {/* ───── QC RECORDS ───── */}
          {wo && tab === "qc" && (
            <div style={{ overflowX: "auto" }}>
              {wo.qc_records?.length ? (
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr>{["Ref", "Stage", "Size", "Inspected", "Accepted", "Rejected", "Rework", "Scrap", "Status", "Inspector", "Date"].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {wo.qc_records.map(q => {
                      const op = ops.find(o => o.id === q.wo_operation_id);
                      return (
                        <tr key={q.id}>
                          <td style={{ ...td, fontWeight: 600 }}>{q.ref_no}{q.is_final ? " (final)" : ""}</td>
                          <td style={td}>{op?.op_name || "—"}</td>
                          <td style={td}>{q.size || "—"}</td>
                          <td style={td}>{fmt(q.inspected_qty)}</td>
                          <td style={{ ...td, color: C.green }}>{fmt(q.accepted_qty)}</td>
                          <td style={{ ...td, color: C.red }}>{fmt(q.rejected_qty)}</td>
                          <td style={{ ...td, color: C.blue }}>{fmt(q.rework_qty)}</td>
                          <td style={{ ...td, color: C.amber }}>{fmt(q.scrap_qty)}</td>
                          <td style={td}><StatusPill value={q.status === "approved" ? "completed" : q.status === "rejected" ? "cancelled" : "in_progress"} /></td>
                          <td style={td}>{q.inspector_name || "—"}</td>
                          <td style={td}>{q.created_at ? new Date(q.created_at).toLocaleString() : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : <div style={{ padding: 30, textAlign: "center", color: C.gray400 }}>No QC records yet.</div>}
            </div>
          )}

          {/* ───── LEDGER ───── */}
          {wo && tab === "ledger" && (
            <div style={{ overflowX: "auto" }}>
              {!ledger ? <div style={{ padding: 30, textAlign: "center", color: C.gray400 }}>Loading…</div>
                : !ledger.length ? <div style={{ padding: 30, textAlign: "center", color: C.gray400 }}>No WIP movements yet.</div>
                : (
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead><tr>{["#", "Type", "From", "To", "Qty", "Size", "Note", "Time"].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                    <tbody>
                      {ledger.map(l => (
                        <tr key={l.id}>
                          <td style={td}>{l.id}</td>
                          <td style={{ ...td, fontWeight: 600 }}>{l.movement_type}</td>
                          <td style={td}>{l.from_name || "—"}</td>
                          <td style={td}>{l.to_name || "—"}</td>
                          <td style={td}>{fmt(l.qty)}</td>
                          <td style={td}>{l.size || "—"}</td>
                          <td style={td}>{l.note || "—"}</td>
                          <td style={td}>{l.created_at ? new Date(l.created_at).toLocaleString() : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
            </div>
          )}

          {/* ───── AUDIT ───── */}
          {wo && tab === "audit" && (
            <div style={{ overflowX: "auto" }}>
              {!audit ? <div style={{ padding: 30, textAlign: "center", color: C.gray400 }}>Loading…</div>
                : !audit.length ? <div style={{ padding: 30, textAlign: "center", color: C.gray400 }}>No audit entries.</div>
                : (
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead><tr>{["Time", "Action", "Stage", "Qty", "Detail", "User"].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                    <tbody>
                      {audit.map(a => (
                        <tr key={a.id}>
                          <td style={td}>{a.created_at ? new Date(a.created_at).toLocaleString() : "—"}</td>
                          <td style={{ ...td, fontWeight: 600 }}>{a.action}</td>
                          <td style={td}>{a.op_name || "—"}</td>
                          <td style={td}>{a.qty != null ? fmt(a.qty) : "—"}</td>
                          <td style={td}>{a.detail || "—"}</td>
                          <td style={td}>{a.user_name || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
            </div>
          )}
        </div>
      </div>

      {panel?.type === "update" && (
        <StageUpdatePanel op={panel.op} reasons={reasons} machines={machines} busy={busy}
          onClose={() => setPanel(null)}
          onSubmit={async (payload) => { const ok = await run(() => updateWoStage(panel.op.id, payload), "Stage updated."); if (ok) setPanel(null); }} />
      )}
      {panel?.type === "qc" && (
        <QCPanel op={panel.op} ops={ops} reasons={reasons} busy={busy}
          onClose={() => setPanel(null)}
          onSubmit={async (payload) => { const ok = await run(() => recordStageQC(panel.op.id, payload), "QC recorded."); if (ok) setPanel(null); }} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// Small modal shell for the two entry forms
function Sheet({ title, sub, onClose, children, footer }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1100, padding: 16, fontFamily: font }} onClick={e => { e.stopPropagation(); onClose(); }}>
      <div style={{ background: C.white, borderRadius: 12, width: 560, maxWidth: "96vw", maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 64px rgba(0,0,0,.28)" }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: "14px 20px 10px", borderBottom: `1px solid ${C.gray100}` }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.gray900 }}>{title}</div>
          {sub && <div style={{ fontSize: 12, color: C.gray500, marginTop: 2 }}>{sub}</div>}
        </div>
        <div style={{ padding: "14px 20px", overflowY: "auto", flex: 1 }}>{children}</div>
        <div style={{ padding: "12px 20px", borderTop: `1px solid ${C.gray100}`, display: "flex", justifyContent: "flex-end", gap: 8 }}>{footer}</div>
      </div>
    </div>
  );
}
const grid2 = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 14px" };

function ReasonSelect({ reasons, reasonId, reasonText, setReasonId, setReasonText, kinds }) {
  const list = reasons.filter(r => !kinds || kinds.includes(r.kind));
  return (
    <>
      <Fld label="Reason" hint="Required when any reject / wastage / rework quantity is entered">
        <select style={inp} value={reasonId} onChange={e => setReasonId(e.target.value)}>
          <option value="">Select reason…</option>
          {list.map(r => <option key={r.id} value={r.id}>{r.name} ({r.kind})</option>)}
        </select>
      </Fld>
      <Fld label="Reason note (optional)">
        <input style={inp} value={reasonText} onChange={e => setReasonText(e.target.value)} placeholder="Extra detail" />
      </Fld>
    </>
  );
}

// ───── Stage update form ─────
function StageUpdatePanel({ op, reasons, machines, busy, onClose, onSubmit }) {
  const key = useRef(uid());
  const sizes = (op.sizes || []).filter(s => Number(s.pending_qty) > 0);
  const [f, setF] = useState({
    completed_qty: "", rejected_qty: "", wastage_qty: "", size: sizes[0]?.size || "",
    reason_id: "", reason_text: "", machine_id: op.machine_id || "", operator_name: op.operator_name || "", notes: "",
  });
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const [err, setErr] = useState("");
  const selSize = sizes.find(s => s.size === f.size);
  const avail = op.track_sizes ? Number(selSize?.pending_qty || 0) : Number(op.pending_qty);
  const total = (Number(f.completed_qty) || 0) + (Number(f.rejected_qty) || 0) + (Number(f.wastage_qty) || 0);
  const needReason = (Number(f.rejected_qty) > 0 || Number(f.wastage_qty) > 0);

  const submit = () => {
    setErr("");
    if (total <= 0) return setErr("Enter completed, rejected or wastage quantity.");
    if (op.track_sizes && !f.size) return setErr("Select a size.");
    if (total > avail + 0.0001) return setErr(`Only ${fmt(avail)} available to process.`);
    if (needReason && !f.reason_id && !f.reason_text.trim()) return setErr("A reason is required for rejected / wastage quantity.");
    onSubmit({
      completed_qty: Number(f.completed_qty) || 0, rejected_qty: Number(f.rejected_qty) || 0, wastage_qty: Number(f.wastage_qty) || 0,
      size: op.track_sizes ? f.size : undefined,
      reason_id: f.reason_id ? Number(f.reason_id) : undefined, reason_text: f.reason_text || undefined,
      machine_id: f.machine_id ? Number(f.machine_id) : undefined, operator_name: f.operator_name || undefined,
      notes: f.notes || undefined, idempotency_key: key.current,
    });
  };

  return (
    <Sheet title={`Update — ${op.op_name}`} sub={`Available to process: ${fmt(avail)}${op.qc_required ? " · good quantity goes to QC hold" : " · good quantity moves to the next stage"}`}
      onClose={onClose}
      footer={<>
        <button style={btn("ghost")} onClick={onClose}>Cancel</button>
        <button style={btn("primary", busy)} disabled={busy} onClick={submit}>{busy ? "Saving…" : "Save Update"}</button>
      </>}>
      {err && <div style={{ background: C.redBg, border: `1px solid ${C.redBd}`, color: C.red, borderRadius: 6, padding: "8px 12px", fontSize: 12.5, marginBottom: 12 }}>{err}</div>}
      <div style={grid2}>
        {op.track_sizes && (
          <Fld label="Size" req>
            <select style={inp} value={f.size} onChange={e => set("size", e.target.value)}>
              {sizes.map(s => <option key={s.size} value={s.size}>{s.size} (pending {fmt(s.pending_qty)})</option>)}
            </select>
          </Fld>
        )}
        <Fld label="Completed (good)"><input type="number" min="0" style={inp} value={f.completed_qty} onChange={e => set("completed_qty", e.target.value)} /></Fld>
        <Fld label="Rejected"><input type="number" min="0" style={inp} value={f.rejected_qty} onChange={e => set("rejected_qty", e.target.value)} /></Fld>
        <Fld label="Wastage"><input type="number" min="0" style={inp} value={f.wastage_qty} onChange={e => set("wastage_qty", e.target.value)} /></Fld>
        {needReason && <ReasonSelect reasons={reasons} reasonId={f.reason_id} reasonText={f.reason_text} setReasonId={v => set("reason_id", v)} setReasonText={v => set("reason_text", v)} kinds={["reject", "wastage"]} />}
        <Fld label="Machine">
          <select style={inp} value={f.machine_id} onChange={e => set("machine_id", e.target.value)}>
            <option value="">— none —</option>
            {machines.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </Fld>
        <Fld label="Operator"><input style={inp} value={f.operator_name} onChange={e => set("operator_name", e.target.value)} placeholder="Operator name" /></Fld>
      </div>
      <div style={{ marginTop: 12 }}>
        <Fld label="Notes"><textarea style={{ ...inp, minHeight: 56, resize: "vertical" }} value={f.notes} onChange={e => set("notes", e.target.value)} /></Fld>
      </div>
    </Sheet>
  );
}

// ───── QC form ─────
function QCPanel({ op, ops, reasons, busy, onClose, onSubmit }) {
  const key = useRef(uid());
  const hold = Number(op.qc_hold_qty);
  const sizes = (op.sizes || []);
  const [f, setF] = useState({
    accepted_qty: "", rejected_qty: "", rework_qty: "", scrap_qty: "", size: sizes[0]?.size || "",
    reason_id: "", reason_text: "", rework_to_op_id: op.id, inspector_name: "", notes: "",
  });
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const [err, setErr] = useState("");
  const n = (v) => Number(v) || 0;
  const insp = n(f.accepted_qty) + n(f.rejected_qty) + n(f.rework_qty) + n(f.scrap_qty);
  const needReason = n(f.rejected_qty) > 0 || n(f.rework_qty) > 0 || n(f.scrap_qty) > 0;
  const earlier = ops.filter(o => o.seq_no <= op.seq_no);

  const submit = () => {
    setErr("");
    if (insp <= 0) return setErr("Enter the inspected quantities.");
    if (insp > hold + 0.0001) return setErr(`Only ${fmt(hold)} is waiting for QC.`);
    if (op.track_sizes && !f.size) return setErr("Select a size.");
    if (n(f.scrap_qty) > 0 && !op.scrap_allowed) return setErr("Scrap is not allowed at this stage.");
    if (n(f.rework_qty) > 0 && !op.rework_allowed) return setErr("Rework is not allowed at this stage.");
    if (needReason && !f.reason_id && !f.reason_text.trim()) return setErr("A reason is required for rejected / rework / scrap quantity.");
    onSubmit({
      accepted_qty: n(f.accepted_qty), rejected_qty: n(f.rejected_qty), rework_qty: n(f.rework_qty), scrap_qty: n(f.scrap_qty),
      size: op.track_sizes ? f.size : undefined,
      reason_id: f.reason_id ? Number(f.reason_id) : undefined, reason_text: f.reason_text || undefined,
      rework_to_op_id: n(f.rework_qty) > 0 ? Number(f.rework_to_op_id) : undefined,
      inspector_name: f.inspector_name || undefined, notes: f.notes || undefined, idempotency_key: key.current,
    });
  };

  return (
    <Sheet title={`QC — ${op.op_name}`} sub={`Waiting for QC: ${fmt(hold)} · Inspected now: ${fmt(insp)}`}
      onClose={onClose}
      footer={<>
        <button style={btn("ghost")} onClick={onClose}>Cancel</button>
        <button style={btn("primary", busy)} disabled={busy} onClick={submit}>{busy ? "Saving…" : "Record QC"}</button>
      </>}>
      {err && <div style={{ background: C.redBg, border: `1px solid ${C.redBd}`, color: C.red, borderRadius: 6, padding: "8px 12px", fontSize: 12.5, marginBottom: 12 }}>{err}</div>}
      <div style={{ marginBottom: 12 }}>
        <button style={btn("ghost")} onClick={() => set("accepted_qty", String(hold))}>Accept all ({fmt(hold)})</button>
      </div>
      <div style={grid2}>
        {op.track_sizes && (
          <Fld label="Size" req>
            <select style={inp} value={f.size} onChange={e => set("size", e.target.value)}>
              {sizes.map(s => <option key={s.size} value={s.size}>{s.size}</option>)}
            </select>
          </Fld>
        )}
        <Fld label="Accepted"><input type="number" min="0" style={inp} value={f.accepted_qty} onChange={e => set("accepted_qty", e.target.value)} /></Fld>
        <Fld label="Rejected"><input type="number" min="0" style={inp} value={f.rejected_qty} onChange={e => set("rejected_qty", e.target.value)} /></Fld>
        <Fld label="Rework" hint={op.rework_allowed ? "" : "Not allowed at this stage"}><input type="number" min="0" disabled={!op.rework_allowed} style={inp} value={f.rework_qty} onChange={e => set("rework_qty", e.target.value)} /></Fld>
        <Fld label="Scrap" hint={op.scrap_allowed ? "" : "Not allowed at this stage"}><input type="number" min="0" disabled={!op.scrap_allowed} style={inp} value={f.scrap_qty} onChange={e => set("scrap_qty", e.target.value)} /></Fld>
        {n(f.rework_qty) > 0 && (
          <Fld label="Rework back to stage">
            <select style={inp} value={f.rework_to_op_id} onChange={e => set("rework_to_op_id", e.target.value)}>
              {earlier.map(o => <option key={o.id} value={o.id}>{o.seq_no}. {o.op_name}{o.id === op.id ? " (same stage)" : ""}</option>)}
            </select>
          </Fld>
        )}
        {needReason && <ReasonSelect reasons={reasons} reasonId={f.reason_id} reasonText={f.reason_text} setReasonId={v => set("reason_id", v)} setReasonText={v => set("reason_text", v)} />}
        <Fld label="Inspector"><input style={inp} value={f.inspector_name} onChange={e => set("inspector_name", e.target.value)} placeholder="Inspector name" /></Fld>
      </div>
      <div style={{ marginTop: 12 }}>
        <Fld label="Notes"><textarea style={{ ...inp, minHeight: 56, resize: "vertical" }} value={f.notes} onChange={e => set("notes", e.target.value)} /></Fld>
      </div>
    </Sheet>
  );
}