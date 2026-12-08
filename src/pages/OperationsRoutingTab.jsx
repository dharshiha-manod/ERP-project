/**
 * OperationsRoutingTab.jsx — Manod ERP · Manufacturing
 * ─────────────────────────────────────────────────────────────────
 * Screen for  /manufacturing?tab=routing
 *  1. Industry templates  (Apply Corrugated Template button)
 *  2. Routings            (stage flow, e.g. CUT → PRT → LAM → DIE)
 *  3. Operations          (stages master, incl. unit conversion factor)
 *  4. Reject reasons
 *
 * Self-contained: only needs the `show` toast function as a prop.
 * Uses the engine calls added to src/api/manufacturingAPI.js.
 */
import { useState, useEffect, useCallback } from "react";
import { Trash2, Pencil, Check, X } from "lucide-react";
import {
  fetchEngineTemplates, applyEngineTemplate,
  fetchEngineOperations, updateEngineOperation, deleteEngineOperation,
  fetchEngineRoutings, updateEngineRouting, deleteEngineRouting,
  fetchRejectReasons, deleteRejectReason,
} from "../api/manufacturingAPI";

const C = {
  green: "#1a5c38", greenHover: "#164d2f", greenLight: "#e8f4ee", greenBorder: "#b6d9c5",
  white: "#ffffff", gray50: "#f8fafc", gray100: "#f1f5f9", gray200: "#e2e8f0", gray300: "#cbd5e1",
  gray500: "#64748b", gray600: "#475569", gray800: "#1e293b", gray900: "#0f172a",
  blue: "#1e40af", blueBg: "#eff6ff", blueBd: "#bfdbfe",
  amber: "#92400e", amberBg: "#fffbeb", amberBd: "#fde68a",
  red: "#991b1b", redBg: "#fef2f2", redBd: "#fecaca",
};
const font = "'Inter','Segoe UI',system-ui,sans-serif";

const card = { background: C.white, border: `1px solid ${C.gray200}`, borderRadius: 10, padding: 18, marginBottom: 20 };
const h2 = { margin: "0 0 4px", fontSize: 15, fontWeight: 700, color: C.gray900 };
const sub = { margin: "0 0 14px", fontSize: 12.5, color: C.gray500 };
const th = { textAlign: "left", padding: "9px 12px", fontSize: 11.5, fontWeight: 600, color: C.gray600, background: C.gray50, borderBottom: `1px solid ${C.gray200}`, textTransform: "uppercase", letterSpacing: ".03em" };
const td = { padding: "10px 12px", fontSize: 13, color: C.gray800, borderBottom: `1px solid ${C.gray100}` };
const iconBtn = { background: "none", border: "none", cursor: "pointer", padding: 4, color: C.gray500, display: "inline-flex" };

const Pill = ({ children, c = C.gray600, bg = C.gray100, bd = C.gray200 }) => (
  <span style={{ display: "inline-block", padding: "2px 9px", borderRadius: 20, fontSize: 11.5, fontWeight: 600, color: c, background: bg, border: `1px solid ${bd}` }}>{children}</span>
);
const YesNo = ({ v }) => (v ? <Pill c={C.green} bg={C.greenLight} bd={C.greenBorder}>Yes</Pill> : <Pill>No</Pill>);

const KIND = {
  reject: { c: C.red, bg: C.redBg, bd: C.redBd },
  wastage: { c: C.amber, bg: C.amberBg, bd: C.amberBd },
  rework: { c: C.blue, bg: C.blueBg, bd: C.blueBd },
};

const asList = (d, key) => (Array.isArray(d) ? d : d?.[key] || d?.data || []);

export default function OperationsRoutingTab({ show }) {
  const [templates, setTemplates] = useState([]);
  const [operations, setOperations] = useState([]);
  const [routings, setRoutings] = useState([]);
  const [reasons, setReasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState("");
  const [editId, setEditId] = useState(null);
  const [editFactor, setEditFactor] = useState("");
  const [planRouting, setPlanRouting] = useState(null);   // routing whose time/wastage is being edited
  const [planRows, setPlanRows] = useState([]);
  const [planSaving, setPlanSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, o, r, rr] = await Promise.all([
        fetchEngineTemplates(), fetchEngineOperations(), fetchEngineRoutings(), fetchRejectReasons(),
      ]);
      setTemplates(asList(t, "templates"));
      setOperations(asList(o, "operations"));
      setRoutings(asList(r, "routings"));
      setReasons(asList(rr, "reasons"));
    } catch (e) {
      show(e.message || "Failed to load", "error");
    } finally {
      setLoading(false);
    }
  }, [show]);

  useEffect(() => { load(); }, [load]);

  const handleApply = async (t) => {
    setApplying(t.code);
    try {
      const r = await applyEngineTemplate(t.code);
      show(`${t.name} applied: ${r.operations_added} operations, ${r.routings_added} routings, ${r.reasons_added} reasons added`);
      await load();
    } catch (e) {
      show(e.message || "Could not apply template", "error");
    } finally {
      setApplying("");
    }
  };

  const handleSaveFactor = async (op) => {
    const f = parseFloat(editFactor);
    if (!(f > 0)) { show("Conversion factor must be greater than 0", "error"); return; }
    try {
      await updateEngineOperation(op.id, { ...op, uom_factor: f });
      show("Conversion factor updated");
      setEditId(null);
      await load();
    } catch (e) {
      show(e.message || "Update failed", "error");
    }
  };

  const handleDeleteOp = async (op) => {
    if (!window.confirm(`Delete operation "${op.name}"?`)) return;
    try { await deleteEngineOperation(op.id); show("Operation deleted"); await load(); }
    catch (e) { show(e.message || "Delete failed", "error"); }
  };

  const handleDeleteRouting = async (r) => {
    if (!window.confirm(`Delete routing "${r.name}"?`)) return;
    try { await deleteEngineRouting(r.id); show("Routing deleted"); await load(); }
    catch (e) { show(e.message || "Delete failed", "error"); }
  };

  // ── Production planning: make-ready / speed / expected wastage per stage ──
  const openPlan = (r) => {
    setPlanRouting(r);
    setPlanRows((r.steps || []).map((s) => ({
      ...s,
      make_ready_min: s.make_ready_min != null ? Number(s.make_ready_min) : "",
      speed_per_hr: s.speed_per_hr != null ? Number(s.speed_per_hr) : "",
      exp_wastage_pct: s.exp_wastage_pct != null ? Number(s.exp_wastage_pct) : "",
    })));
  };

  const setPlanField = (i, key, val) =>
    setPlanRows((rows) => rows.map((row, k) => (k === i ? { ...row, [key]: val } : row)));

  const handleSavePlan = async () => {
    const r = planRouting;
    for (const row of planRows) {
      const w = row.exp_wastage_pct === "" ? null : Number(row.exp_wastage_pct);
      if (w !== null && (w < 0 || w > 100)) { show(`${row.op_name}: wastage % must be 0 to 100`, "error"); return; }
      if (row.speed_per_hr !== "" && Number(row.speed_per_hr) < 0) { show(`${row.op_name}: speed cannot be negative`, "error"); return; }
      if (row.make_ready_min !== "" && Number(row.make_ready_min) < 0) { show(`${row.op_name}: make-ready cannot be negative`, "error"); return; }
    }
    setPlanSaving(true);
    try {
      await updateEngineRouting(r.id, {
        code: r.code, name: r.name, product_id: r.product_id, bom_id: r.bom_id,
        version: r.version, is_default: r.is_default, status: r.status, notes: r.notes,
        steps: planRows.map((row) => ({
          operation_id: row.operation_id, machine_id: row.machine_id, resource_id: row.resource_id,
          std_minutes: row.std_minutes, notes: row.notes,
          qc_required: row.qc_required === null ? undefined : row.qc_required,   // null = follow the operation
          make_ready_min: row.make_ready_min, speed_per_hr: row.speed_per_hr, exp_wastage_pct: row.exp_wastage_pct,
        })),
      });
      show("Stage time & wastage saved");
      setPlanRouting(null);
      await load();
    } catch (e) {
      show(e.message || "Save failed", "error");
    } finally {
      setPlanSaving(false);
    }
  };

  const handleDeleteReason = async (r) => {
    if (!window.confirm(`Remove reason "${r.name}"?`)) return;
    try { await deleteRejectReason(r.id); show("Reason removed"); await load(); }
    catch (e) { show(e.message || "Delete failed", "error"); }
  };

  return (
    <div style={{ fontFamily: font }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: C.gray900 }}>Operations & Routing</h1>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: C.gray500 }}>
          Production stages, the order they run in, and the reasons used for rejects and wastage.
        </p>
      </div>

      {/* 1. TEMPLATES */}
      <div style={card}>
        <h3 style={h2}>Industry Templates</h3>
        <p style={sub}>Apply a ready-made set of stages, routings and reject reasons. Existing data is never overwritten.</p>
        {templates.length === 0 && !loading && <div style={{ fontSize: 13, color: C.gray500 }}>No templates available.</div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 14 }}>
          {templates.filter((t) => t.available || t.applied).map((t) => (
            <div key={t.code} style={{ border: `1px solid ${t.applied ? C.greenBorder : C.gray200}`, background: t.applied ? C.greenLight : C.white, borderRadius: 8, padding: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <strong style={{ fontSize: 14, color: C.gray900 }}>{t.name}</strong>
                {t.applied && <Pill c={C.green} bg={C.white} bd={C.greenBorder}>Applied</Pill>}
              </div>
              <p style={{ margin: "6px 0 10px", fontSize: 12.5, color: C.gray600, minHeight: 34 }}>{t.description}</p>
              <div style={{ fontSize: 12, color: C.gray500, marginBottom: 12 }}>
                {t.operations} operations · {t.routings} routings
              </div>
              <button
                onClick={() => handleApply(t)}
                disabled={!t.available || applying === t.code}
                title={!t.available ? "Not available for this workspace's industry type" : ""}
                style={{
                  background: t.available ? C.green : C.gray300, color: C.white, border: "none", borderRadius: 6,
                  padding: "8px 14px", fontSize: 13, fontWeight: 600, fontFamily: font,
                  cursor: t.available && applying !== t.code ? "pointer" : "not-allowed",
                }}
              >
                {applying === t.code ? "Applying…" : t.applied ? "Re-apply (adds missing only)" : `Apply ${t.name}`}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 2. ROUTINGS */}
      <div style={card}>
        <h3 style={h2}>Routings</h3>
        <p style={sub}>The stage flow a work order follows. Pick one when creating a work order.</p>
        {routings.length === 0 && <div style={{ fontSize: 13, color: C.gray500 }}>{loading ? "Loading…" : "No routings yet. Apply a template above."}</div>}
        {routings.map((r) => (
          <div key={r.id} style={{ border: `1px solid ${C.gray200}`, borderRadius: 8, padding: 12, marginBottom: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <strong style={{ fontSize: 13.5, color: C.gray900 }}>{r.name}</strong>
              <span style={{ fontSize: 12, color: C.gray500 }}>{r.code}</span>
              {r.is_default && <Pill c={C.green} bg={C.greenLight} bd={C.greenBorder}>Default</Pill>}
              <span style={{ flex: 1 }} />
              <button onClick={() => openPlan(r)} title="Set time & wastage for each stage"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 6, border: `1px solid ${C.greenBorder}`, background: C.greenLight, color: C.green, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: font }}>
                <Pencil size={13} /> Time & Wastage
              </button>
              <button style={iconBtn} title="Delete routing" onClick={() => handleDeleteRouting(r)}><Trash2 size={16} /></button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              {(r.steps || []).map((s, i) => (
                <span key={s.id || i} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {i > 0 && <span style={{ color: C.gray300 }}>→</span>}
                  <span style={{ display: "inline-flex", flexDirection: "column", gap: 3 }}>
                    <Pill c={C.blue} bg={C.blueBg} bd={C.blueBd}>{s.seq_no}. {s.op_name}{s.op_qc_required ? " · QC" : ""}</Pill>
                    {Number(s.speed_per_hr) > 0 ? (
                      <span style={{ fontSize: 11, color: C.gray500, paddingLeft: 4 }}>
                        {Number(s.make_ready_min) || 0}m set-up · {Number(s.speed_per_hr)}/hr · {Number(s.exp_wastage_pct) || 0}% waste
                      </span>
                    ) : (
                      <span style={{ fontSize: 11, color: C.amber, paddingLeft: 4 }}>Time not set</span>
                    )}
                  </span>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {planRouting && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: C.white, borderRadius: 12, width: "100%", maxWidth: 760, maxHeight: "90vh", overflowY: "auto", padding: 22, fontFamily: font }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <div>
                <h3 style={{ ...h2, fontSize: 16 }}>Time & Wastage — {planRouting.name}</h3>
                <p style={sub}>Set once. On job release the system works out how long each stage takes, the expected wastage, and the finish date.</p>
              </div>
              <button style={iconBtn} onClick={() => setPlanRouting(null)} title="Close"><X size={18} /></button>
            </div>
                            <div style={{ overflowX: "auto", border: `1px solid ${C.gray200}`, borderRadius: 8, marginBottom: 16 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    {["Stage", "Setup time", "Output per hour", "Wastage"].map((title) => (
                      <th key={title} style={th}>{title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {planRows.map((row, i) => {
                    const unit = operations.find((o) => o.id === row.operation_id)?.input_uom === "carton" ? "cartons" : "sheets";
                    const field = (k, suffix) => (
                      <td style={td}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <input type="number" min="0" step="any" value={row[k]}
                            onChange={(e) => setPlanField(i, k, e.target.value)}
                            style={{ width: 70, padding: "6px 8px", textAlign: "right", border: `1px solid ${C.gray300}`, borderRadius: 6, fontSize: 13, fontFamily: font }} />
                          <span style={{ fontSize: 12, color: C.gray500 }}>{suffix}</span>
                        </div>
                      </td>
                    );
                    return (
                      <tr key={row.id || i}>
                        <td style={{ ...td, fontWeight: 600 }}>{row.seq_no}. {row.op_name}</td>
                        {field("make_ready_min", "min")}
                        {field("speed_per_hr", unit)}
                        {field("exp_wastage_pct", "%")}
                     
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button onClick={() => setPlanRouting(null)} style={{ padding: "8px 16px", borderRadius: 6, border: `1px solid ${C.gray300}`, background: C.white, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font }}>Cancel</button>
              <button onClick={handleSavePlan} disabled={planSaving} style={{ padding: "8px 16px", borderRadius: 6, border: "none", background: C.green, color: C.white, fontSize: 13, fontWeight: 600, cursor: planSaving ? "wait" : "pointer", fontFamily: font }}>
                {planSaving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. OPERATIONS */}
      <div style={card}>
        <h3 style={h2}>Operations (Stages)</h3>
        <p style={sub}>
          Conversion factor = how many output units come from 1 input unit (e.g. Die Cutting: 1 sheet = 2 boxes → factor 2).
        </p>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {["Code", "Name", "QC", "Rework", "Output", "Input → Output", "Conversion", ""].map((h) => <th key={h} style={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {operations.length === 0 && <tr><td style={td} colSpan={8}>{loading ? "Loading…" : "No operations yet."}</td></tr>}
              {operations.map((op) => (
                <tr key={op.id}>
                  <td style={{ ...td, fontWeight: 600 }}>{op.code}</td>
                  <td style={td}>{op.name}</td>
                  <td style={td}><YesNo v={op.qc_required} /></td>
                  <td style={td}><YesNo v={op.rework_allowed} /></td>
                  <td style={td}>{op.output_type === "final" ? <Pill c={C.green} bg={C.greenLight} bd={C.greenBorder}>Final</Pill> : <Pill>WIP</Pill>}</td>
                  <td style={td}>{op.input_uom || "—"} → {op.output_uom || "—"}</td>
                  <td style={td}>
                    {editId === op.id ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <input
                          type="number" min="0" step="any" value={editFactor} autoFocus
                          onChange={(e) => setEditFactor(e.target.value)}
                          style={{ width: 70, padding: "5px 8px", border: `1px solid ${C.gray300}`, borderRadius: 6, fontSize: 13, fontFamily: font }}
                        />
                        <button style={{ ...iconBtn, color: C.green }} onClick={() => handleSaveFactor(op)} title="Save"><Check size={16} /></button>
                        <button style={iconBtn} onClick={() => setEditId(null)} title="Cancel"><X size={16} /></button>
                      </span>
                    ) : (
                      <span>
                        ×{Number(op.uom_factor)}
                        <button style={iconBtn} title="Edit conversion factor" onClick={() => { setEditId(op.id); setEditFactor(String(Number(op.uom_factor))); }}><Pencil size={14} /></button>
                      </span>
                    )}
                  </td>
                  <td style={{ ...td, textAlign: "right" }}>
                    <button style={iconBtn} title="Delete operation" onClick={() => handleDeleteOp(op)}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. REJECT REASONS */}
      <div style={card}>
        <h3 style={h2}>Reject / Wastage / Rework Reasons</h3>
        <p style={sub}>Operators pick one of these whenever they record rejected or wasted quantity.</p>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["Code", "Reason", "Type", ""].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {reasons.length === 0 && <tr><td style={td} colSpan={4}>{loading ? "Loading…" : "No reasons yet."}</td></tr>}
              {reasons.map((r) => {
                const k = KIND[r.kind] || KIND.reject;
                return (
                  <tr key={r.id}>
                    <td style={{ ...td, fontWeight: 600 }}>{r.code}</td>
                    <td style={td}>{r.name}</td>
                    <td style={td}><Pill c={k.c} bg={k.bg} bd={k.bd}>{r.kind}</Pill></td>
                    <td style={{ ...td, textAlign: "right" }}>
                      <button style={iconBtn} title="Remove reason" onClick={() => handleDeleteReason(r)}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}