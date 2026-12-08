/**
 * JobOrdersTab.jsx — Manod ERP · Manufacturing (Printing & Packaging)
 * ─────────────────────────────────────────────────────────────────
 * Screen for  /manufacturing?tab=joborders
 * Job Order → Design versions → Customer approval → Release to production.
 * Production (routed Work Order) can only start from an APPROVED job.
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import {
  fetchJobs, fetchJob, planJob, createJob, updateJob, cancelJob, addJobDesign,
  sendJobForApproval, decideJobDesign, releaseJob, jobFileUrl,
  fetchProductsList, fetchEngineRoutings,
} from "../api/manufacturingAPI";
import { getCustomersOnly } from "../api/contactsAPI";
import { fmtPackQtyKg } from "../lib/packQty";
import { fetchWoPlan, rebuildWoPlan, fetchOpPlanDefaults, saveOpPlanDefaults } from "../api/manufacturingAPI";
import { isPaperProduct, boxSizeLabel } from "../lib/cartonSpec";

const C = {
  green: "#1a5c38", greenLight: "#e8f4ee", greenBorder: "#b6d9c5", white: "#fff",
  gray50: "#f8fafc", gray100: "#f1f5f9", gray200: "#e2e8f0", gray300: "#cbd5e1", gray400: "#94a3b8",
  gray500: "#64748b", gray600: "#475569", gray700: "#334155", gray900: "#0f172a",
  blue: "#1e40af", blueBg: "#eff6ff", blueBd: "#bfdbfe",
  amber: "#92400e", amberBg: "#fffbeb", amberBd: "#fde68a",
  red: "#991b1b", redBg: "#fef2f2", redBd: "#fecaca",
  purple: "#5b21b6", purpleBg: "#f5f3ff", purpleBd: "#ddd6fe",
};
const font = "'Inter','Segoe UI',system-ui,sans-serif";
const fmt = (v) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const dt = (v) => (v ? new Date(v).toLocaleDateString() : "—");
const dtt = (v) => (v ? new Date(v).toLocaleString() : "—");

const STATUS = {
  design:            { l: "Design",            c: C.gray600, bg: C.gray100,   bd: C.gray300 },
  awaiting_approval: { l: "Awaiting Approval", c: C.amber,   bg: C.amberBg,   bd: C.amberBd },
  revision:          { l: "Revision",          c: C.red,     bg: C.redBg,     bd: C.redBd },
  approved:          { l: "Approved",          c: C.green,   bg: C.greenLight, bd: C.greenBorder },
  in_progress:       { l: "In Production",     c: C.blue,    bg: C.blueBg,    bd: C.blueBd },
  completed:         { l: "Completed",         c: C.purple,  bg: C.purpleBg,  bd: C.purpleBd },
  cancelled:         { l: "Cancelled",         c: C.gray500, bg: C.gray100,   bd: C.gray300 },
};
const Pill = ({ s, text }) => {
  const x = STATUS[s] || STATUS.design;
  return <span style={{ display: "inline-block", padding: "2px 10px", borderRadius: 20, fontSize: 11, fontWeight: 600, color: x.c, background: x.bg, border: `1px solid ${x.bd}`, whiteSpace: "nowrap" }}>{text || x.l}</span>;
};

const inp = { width: "100%", padding: "8px 10px", border: `1px solid ${C.gray300}`, borderRadius: 6, fontSize: 13, fontFamily: font, boxSizing: "border-box", background: C.white };
const card = { background: C.white, border: `1px solid ${C.gray200}`, borderRadius: 10, padding: 16, marginBottom: 14 };
const btn = (bg, fg, bd) => ({ padding: "8px 16px", borderRadius: 6, border: `1px solid ${bd || bg}`, background: bg, color: fg, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font });
const Fld = ({ label, children, span }) => (
  <label style={{ display: "block", gridColumn: span ? "1 / -1" : undefined }}>
    <div style={{ fontSize: 12, fontWeight: 600, color: C.gray600, marginBottom: 4 }}>{label}</div>{children}
  </label>
);
const Grid = ({ children }) => <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>{children}</div>;

function Modal({ title, sub, onClose, children, wide }) {
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16, fontFamily: font }} onClick={onClose}>
      <div style={{ background: C.white, borderRadius: 12, width: wide ? 860 : 620, maxWidth: "96vw", maxHeight: "92vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 64px rgba(0,0,0,.22)" }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: "16px 24px 12px", borderBottom: `1px solid ${C.gray100}`, display: "flex", justifyContent: "space-between" }}>
          <div><div style={{ fontSize: 16, fontWeight: 700, color: C.gray900 }}>{title}</div>{sub && <div style={{ fontSize: 12, color: C.gray400, marginTop: 2 }}>{sub}</div>}</div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: C.gray400 }}>×</button>
        </div>
        <div style={{ padding: "16px 24px", overflowY: "auto", flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

// ── Sheet / board planning card ─────────────────────────────────────────────
function PlanCard({ plan }) {
  if (!plan || !plan.sheets_gross) return null;
  const Row = ({ k, v, bold, warn }) => (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "3px 0", fontWeight: bold ? 700 : 400, color: warn ? C.red : C.gray700 }}><span>{k}</span><span>{v}</span></div>
  );
  return (
    <div style={{ ...card, background: C.gray50, marginBottom: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.gray500, textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 6 }}>Material plan</div>
      {plan.sheet_type === "half" && <Row k="Half sheets to print (incl. wastage)" v={fmt(plan.printed_sheets)} />}
      <Row k={plan.sheet_type === "half" ? "Full sheets for boxes (cut into halves)" : "Sheets for boxes (qty ÷ ups)"} v={fmt(plan.sheets_net)} />
      <Row k="+ Wastage / make-ready sheets" v={fmt(plan.wastage_sheets)} />
      <Row k="Sheets to issue" v={`${fmt(plan.sheets_gross)} sheets`} />
      {plan.bundle_label && <Row k={`= ${plan.pack_label || "Packs"} + Sheet`} v={plan.bundle_label} bold />}
      {plan.kg != null && <Row k="= Weight (Kg)" v={fmt(plan.kg)} />}
      {plan.board && <Row k={`Stock: ${plan.board}`} v={`${fmt(plan.stock_sheets)} sheets`} />}
      {plan.shortfall_sheets > 0 && <Row k="Shortfall — purchase needed" v={`${fmt(plan.shortfall_sheets)} sheets`} warn bold />}
    </div>
  );
}

// ── Approval summary (shown once a design is approved) ─────────────────────
function ApprovalSummary({ s }) {
  if (!s) return null;
  const Row = ({ k, v }) => (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "3px 0", gap: 12 }}>
      <span style={{ color: C.gray500 }}>{k}</span><span style={{ fontWeight: 600, color: C.gray700, textAlign: "right" }}>{v}</span>
    </div>
  );
  return (
    <div style={{ background: C.greenLight, border: `1px solid ${C.greenBorder}`, borderRadius: 8, padding: "10px 12px", marginBottom: 10 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: C.green, marginBottom: 6 }}>✓ Approval summary</div>
      <Row k="Job" v={`${s.job_no} — ${s.job_name}`} />
      {s.customer_name && <Row k="Customer" v={s.customer_name} />}
      <Row k="Design version" v={`v${s.design_version}${s.design_file ? ` · ${s.design_file}` : ""}`} />
      <Row k="Approved by" v={`${s.approved_by || "—"}${s.channel ? ` via ${s.channel.replace("_", " ")}` : ""}`} />
      <Row k="Approved on" v={dtt(s.approved_at)} />
      {s.board && <Row k="Board" v={s.board} />}
      <Row k="Issue" v={`${fmt(s.sheets_to_issue)} sheets${s.bundle_label ? ` (${s.bundle_label})` : ""}${s.kg != null ? ` · ${fmt(s.kg)} Kg` : ""}`} />
    </div>
  );
}

// Searchable product picker (257 paper items make a plain <select> unusable)
function ProductPick({ listId, value, options, onPick, placeholder }) {
  const cur = options.find(o => String(o.id) === String(value));
  const [text, setText] = useState(cur ? cur.label : "");
  useEffect(() => { setText(cur ? cur.label : ""); }, [value, options.length]);   // eslint-disable-line
  return (<>
    <input style={inp} list={listId} value={text} placeholder={placeholder}
      onChange={e => {
        const t = e.target.value; setText(t);
        const m = options.find(o => o.label === t);
        if (m) onPick(String(m.id)); else if (!t) onPick("");
      }} />
    <datalist id={listId}>{options.map(o => <option key={o.id} value={o.label} />)}</datalist>
    {text && !cur && <div style={{ fontSize: 11, color: C.red, marginTop: 3 }}>Not selected yet — click a name from the suggestion list.</div>}
  </>);
}

// ── Create / edit job ───────────────────────────────────────────────────────
function JobForm({ job, products, customers, routings, onClose, onSaved, show }) {
  const [f, setF] = useState(() => ({
    job_name: job?.job_name || "", customer_name: job?.customer_name || "", customer_id: job?.customer_id || "",
    box_size: job?.box_size || "", colours: job?.colours || "", finishing: job?.finishing || "",
    product_id: job?.product_id || "", board_product_id: job?.board_product_id || "",
    qty_boxes: job?.qty_boxes ? Number(job.qty_boxes) : "", ups: job?.ups || 1, sheet_type: job?.sheet_type || "full", wastage_pct: job ? Number(job.wastage_pct) : 5,
    routing_id: job?.routing_id || "", delivery_date: job?.delivery_date ? String(job.delivery_date).slice(0, 10) : "",
    priority: job?.priority || "medium", notes: job?.notes || "",
  }));
  const [plan, setPlan] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const custName = (c) => c.business_name || c.name || c.contact_name || c.full_name || "";
  const locked = job?.status === "approved";    // spec fields frozen after approval

  // Board = paper/board products (have a pack spec); Box = everything else. Fall back to all if none are tagged.
  const boardOpts = useMemo(() => {
    const paper = products.filter(p => isPaperProduct(p.custom_fields));
    return (paper.length ? paper : products).map(p => ({
      id: p.id, label: isPaperProduct(p.custom_fields) ? `${p.name} — ${fmtPackQtyKg(p.current_stock ?? 0, p.custom_fields)} in stock` : p.name }));
  }, [products]);
  const boxOpts = useMemo(() => {
    const boxes = products.filter(p => !isPaperProduct(p.custom_fields));
    return (boxes.length ? boxes : products).map(p => ({ id: p.id, label: p.custom_fields?.segment ? `${p.name} · ${p.custom_fields.segment}` : p.name }));
  }, [products]);
  // Picking a finished box fills size / colours / finishing / ups from its carton spec
  const pickBox = (id) => {
    const cf = products.find(p => String(p.id) === String(id))?.custom_fields || {};
    setF(p => ({
      ...p, product_id: id,
      ...(locked || !id ? {} : {
        box_size: boxSizeLabel(cf) || p.box_size, colours: cf.colours || p.colours, finishing: cf.finishing || p.finishing,
        ups: Number(cf.ups) >= 1 ? Number(cf.ups) : p.ups,
        job_name: p.job_name || products.find(x => String(x.id) === String(id))?.name || "",
      }),
    }));
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (Number(f.qty_boxes) > 0) planJob({ qty_boxes: f.qty_boxes, ups: f.ups, wastage_pct: f.wastage_pct, sheet_type: f.sheet_type, board_product_id: f.board_product_id || null }).then(setPlan).catch(() => setPlan(null));
      else setPlan(null);
    }, 300);
    return () => clearTimeout(t);
  }, [f.qty_boxes, f.ups, f.wastage_pct, f.board_product_id, f.sheet_type]);

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...f, qty_boxes: Number(f.qty_boxes), ups: Number(f.ups), wastage_pct: Number(f.wastage_pct) };
      const saved = job ? await updateJob(job.id, body) : await createJob(body);
      show(job ? "Job updated" : `Job ${saved.job_no} created`, "success");
      onSaved(saved);
    } catch (e) { show(e.message, "error"); } finally { setSaving(false); }
  };

  return (
    <Modal title={job ? `Edit ${job.job_no}` : "New Job Order"} sub="Customer box job — design approval comes next" onClose={onClose} wide>
      <Grid>
        <Fld label="Job name *" span><input style={inp} value={f.job_name} onChange={e => set("job_name", e.target.value)} placeholder="e.g. Oorvi Nalangumaavu Soap Box" /></Fld>
        <Fld label="Customer">
          <input style={inp} list="job-customers" value={f.customer_name}
            onChange={e => { const v = e.target.value; const m = customers.find(c => custName(c) === v); setF(p => ({ ...p, customer_name: v, customer_id: m ? m.id : "" })); }} />
          <datalist id="job-customers">{customers.map(c => <option key={c.id} value={custName(c)} />)}</datalist>
        </Fld>
        <Fld label="Delivery date"><input style={inp} type="date" value={f.delivery_date} onChange={e => set("delivery_date", e.target.value)} /></Fld>
        <Fld label="Box size (L × W × H)"><input style={inp} disabled={locked} value={f.box_size} onChange={e => set("box_size", e.target.value)} placeholder="e.g. 9 × 5 × 3 cm" /></Fld>
        <Fld label="Colours"><input style={inp} disabled={locked} value={f.colours} onChange={e => set("colours", e.target.value)} placeholder="e.g. 4 colour + 1 special" /></Fld>
        <Fld label="Finishing" span><input style={inp} disabled={locked} value={f.finishing} onChange={e => set("finishing", e.target.value)} placeholder="e.g. Gloss lamination + spot UV" /></Fld>
        <Fld label="Finished box product *">
          <ProductPick listId="job-box-list" value={f.product_id} options={boxOpts} onPick={pickBox} placeholder="Type to search…" />
        </Fld>
        <Fld label="Board (raw material) *">
          <ProductPick listId="job-board-list" value={f.board_product_id} options={boardOpts} onPick={v => set("board_product_id", v)} placeholder="Type to search board…" />
        </Fld>
        <Fld label="Quantity (boxes) *"><input style={inp} type="number" min="1" value={f.qty_boxes} onChange={e => set("qty_boxes", e.target.value)} /></Fld>
        <Fld label="Sheet type *">
          <select style={inp} disabled={locked} value={f.sheet_type} onChange={e => set("sheet_type", e.target.value)}>
            <option value="full">Full sheet</option>
            <option value="half">Half sheet (full sheet cut into 2 first)</option>
          </select>
        </Fld>
        <Fld label={f.sheet_type === "half" ? "Ups (boxes per HALF sheet) *" : "Ups (boxes per sheet) *"}><input style={inp} type="number" min="1" disabled={locked} value={f.ups} onChange={e => set("ups", e.target.value)} /></Fld>
        <Fld label="Wastage % (make-ready, rejects)"><input style={inp} type="number" min="0" max="50" value={f.wastage_pct} onChange={e => set("wastage_pct", e.target.value)} /></Fld>
        <Fld label="Production routing">
          <select style={inp} value={f.routing_id} onChange={e => set("routing_id", e.target.value)}>
            <option value="">— choose at release —</option>{routings.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Fld>
        <Fld label="Priority"><select style={inp} value={f.priority} onChange={e => set("priority", e.target.value)}>{["low", "medium", "high"].map(x => <option key={x}>{x}</option>)}</select></Fld>
        <Fld label="Notes" span><textarea style={{ ...inp, minHeight: 56 }} value={f.notes} onChange={e => set("notes", e.target.value)} /></Fld>
      </Grid>
      <div style={{ marginTop: 14 }}><PlanCard plan={plan} /></div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
        <button style={btn(C.white, C.gray600, C.gray300)} onClick={onClose}>Cancel</button>
        <button style={{ ...btn(C.green, C.white), opacity: saving ? .7 : 1 }} disabled={saving} onClick={save}>{saving ? "Saving…" : job ? "Save Changes" : "Create Job"}</button>
      </div>
    </Modal>
  );
}

// ── Stage time + wastage plan (planned vs actual) ───────────────────────────
const dur = (m) => { m = Math.round(Number(m) || 0); const h = Math.floor(Math.abs(m) / 60), x = Math.abs(m) % 60; return `${m < 0 ? "-" : ""}${h ? `${h}h ` : ""}${x}m`; };
const when = (v) => v ? new Date(v).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

function StagePlan({ woId, show }) {
  const [p, setP] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => fetchWoPlan(woId).then(setP).catch(e => show(e.message, "error")), [woId, show]);
  useEffect(() => { load(); }, [load]);
  const rebuild = async () => {
    if (p?.has_plan && !window.confirm("Recalculate the plan from now? Planned times will restart from this moment.")) return;
    setBusy(true);
    try { setP(await rebuildWoPlan(woId)); show("Plan calculated", "success"); } catch (e) { show(e.message, "error"); } finally { setBusy(false); }
  };
  if (!p) return null;
  const late = p.late_hours;
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.gray900 }}>Production plan — time &amp; wastage</div>
        <div style={{ display: "flex", gap: 6 }}>
          <button style={btn(C.white, C.gray700, C.gray300)} onClick={load}>Refresh</button>
          <button style={btn(C.white, C.gray700, C.gray300)} disabled={busy} onClick={rebuild}>{p.has_plan ? "Recalculate" : "Build plan"}</button>
        </div>
      </div>
      {!p.has_plan && <div style={{ fontSize: 13, color: C.gray500 }}>No plan yet. Click <b>Build plan</b> (uses the Stage settings).</div>}
      {p.has_plan && (<>
        <div style={{ padding: "9px 12px", borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 10,
          background: late != null && late > 0 ? C.redBg : C.greenLight, color: late != null && late > 0 ? C.red : C.green,
          border: `1px solid ${late != null && late > 0 ? C.redBd : C.greenBorder}` }}>
          Expected finish: {when(p.eta)} · {dur(p.total_minutes)} running time
          {p.delivery_date && late != null && (late > 0 ? ` · LATE by ${dur(late * 60)} vs delivery ${dt(p.delivery_date)}` : ` · on time for delivery ${dt(p.delivery_date)}`)}
          <div style={{ fontWeight: 500, fontSize: 12, marginTop: 2 }}>Expected wastage {p.expected_loss_qty} · actual so far {p.actual_loss_qty}</div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
            <thead><tr style={{ background: C.gray50, textAlign: "left" }}>
              {["Stage", "Planned", "Time", "Expected wastage", "Actual wastage / reject", "Status"].map(h => <th key={h} style={{ padding: "7px 8px", fontSize: 11, color: C.gray500, textTransform: "uppercase" }}>{h}</th>)}
            </tr></thead>
            <tbody>{p.stages.map(s => (
              <tr key={s.seq_no} style={{ borderTop: `1px solid ${C.gray100}` }}>
                <td style={{ padding: "7px 8px", fontWeight: 600 }}>{s.seq_no}. {s.op_name}</td>
                <td style={{ padding: "7px 8px" }}>{when(s.planned_start)} → {when(s.planned_end)}</td>
                <td style={{ padding: "7px 8px" }}>{dur(s.planned_minutes)}</td>
                <td style={{ padding: "7px 8px" }}>{s.expected_wastage_qty} <span style={{ color: C.gray400 }}>({s.expected_wastage_pct}%)</span></td>
                <td style={{ padding: "7px 8px", color: s.loss_over ? C.red : C.gray700, fontWeight: s.loss_over ? 700 : 400 }}>
                  {s.actual_loss_qty}{s.loss_over ? " ▲ above expected" : ""}</td>
                <td style={{ padding: "7px 8px", fontWeight: 600, color: s.overdue || s.delay_min > 0 ? C.red : s.status === "completed" ? C.green : C.gray600 }}>
                  {s.status === "completed" ? (s.delay_min > 0 ? `Done, ${dur(s.delay_min)} late` : "Done on time")
                    : s.overdue ? `Overdue ${dur(s.delay_min)}` : s.status === "in_progress" ? "Running" : "Waiting"}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 11.5, color: C.gray500, marginTop: 6 }}>Stages run one after another from release time. A stage moves forward when you enter its completed quantity — the plan only warns, it never moves stock by itself.</div>
      </>)}
    </div>
  );
}

function StageSettings({ onClose, show }) {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetchOpPlanDefaults().then(setRows).catch(e => show(e.message, "error")); }, [show]);
  const set = (i, k, v) => setRows(rs => rs.map((r, x) => x === i ? { ...r, [k]: v } : r));
  const save = async () => {
    setBusy(true);
    try { setRows(await saveOpPlanDefaults(rows)); show("Stage settings saved — applies to jobs released from now on", "success"); onClose(); }
    catch (e) { show(e.message, "error"); } finally { setBusy(false); }
  };
  return (
    <Modal wide title="Stage settings — time & expected wastage" sub="Used to predict finish time and wastage for every new job" onClose={onClose}>
      {!rows ? <div style={{ padding: 20, color: C.gray500 }}>Loading…</div> : (<>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ background: C.gray50, textAlign: "left" }}>
            {["Stage", "Make-ready (min)", "Speed (units / hour)", "Expected wastage %"].map(h => <th key={h} style={{ padding: "8px", fontSize: 11, color: C.gray500, textTransform: "uppercase" }}>{h}</th>)}
          </tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={r.op_code} style={{ borderTop: `1px solid ${C.gray100}` }}>
              <td style={{ padding: "6px 8px", fontWeight: 600 }}>{r.op_name} <span style={{ color: C.gray400, fontWeight: 400 }}>({r.op_code})</span></td>
              {["setup_min", "speed_per_hour", "expected_wastage_pct"].map(k => (
                <td key={k} style={{ padding: "6px 8px" }}><input type="number" min="0" step="any" style={{ ...inp, width: 130 }} value={r[k]} onChange={e => set(i, k, e.target.value)} /></td>))}
            </tr>))}
          </tbody>
        </table>
        <div style={{ fontSize: 12, color: C.gray500, margin: "10px 0" }}>Starting values are typical for sheet-fed machines — change them to your real machine speeds. Speed is in the stage's own unit (sheets for printing / coating / die, cartons for pasting / packing).</div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button style={btn(C.white, C.gray600, C.gray300)} onClick={onClose}>Cancel</button>
          <button style={btn(C.green, C.white)} disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </>)}
    </Modal>
  );
}

// ── Job detail: design approval workflow ────────────────────────────────────
const CHANNELS = [["whatsapp", "WhatsApp"], ["email", "Email"], ["phone", "Phone call"], ["signed_proof", "Signed proof"], ["in_person", "In person"]];

function JobDetail({ id, routings, onClose, onChanged, onEdit, show }) {
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [notes, setNotes] = useState("");
  const [decision, setDecision] = useState(null);       // 'approved' | 'revision'
  const [dec, setDec] = useState({ approved_by: "", channel: "whatsapp", remarks: "" });
  const [routingId, setRoutingId] = useState("");

  const load = useCallback(() => fetchJob(id).then(j => { setJob(j); setRoutingId(r => r || j.routing_id || ""); }).catch(e => show(e.message, "error")), [id, show]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, okMsg) => {
    setBusy(true);
    try { const j = await fn(); if (j) setJob(j); if (okMsg) show(okMsg, "success"); onChanged(); }
    catch (e) { show(e.message, "error"); } finally { setBusy(false); }
  };

  if (!job) return <Modal title="Loading…" onClose={onClose}><div style={{ padding: 20, color: C.gray500 }}>Loading job…</div></Modal>;

  const st = job.status;
  const hasDraft = job.designs.some(d => d.status === "draft");
  const editable = ["design", "revision", "awaiting_approval", "approved"].includes(st);
  const steps = [["design", "Design"], ["awaiting_approval", "Sent"], ["approved", "Approved"], ["in_progress", "Production"]];
  const rank = { design: 0, revision: 0, awaiting_approval: 1, approved: 2, in_progress: 3, completed: 3 }[st] ?? 0;

  return (
    <Modal wide title={`${job.job_no} — ${job.job_name}`} sub={[job.customer_name, job.box_size, job.colours].filter(Boolean).join(" · ")} onClose={onClose}>
      {/* progress */}
      <div style={{ display: "flex", gap: 6, marginBottom: 14, alignItems: "center", flexWrap: "wrap" }}>
        {steps.map(([k, l], i) => (
          <div key={k} style={{ flex: 1, minWidth: 110, padding: "7px 10px", borderRadius: 6, fontSize: 12, fontWeight: 600, textAlign: "center",
            background: i <= rank ? C.greenLight : C.gray100, color: i <= rank ? C.green : C.gray400, border: `1px solid ${i <= rank ? C.greenBorder : C.gray200}` }}>{i + 1}. {l}</div>
        ))}
        <Pill s={st} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <div style={{ ...card, marginBottom: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.gray500, textTransform: "uppercase", marginBottom: 6 }}>Job</div>
          {[["Quantity", `${fmt(job.qty_boxes)} boxes`], ["Sheet type", job.sheet_type === "half" ? "Half sheet (cut first)" : "Full sheet"], ["Ups", `${job.ups} per ${job.sheet_type === "half" ? "half " : ""}sheet`], ["Wastage", `${fmt(job.wastage_pct)}%`],
            ["Finishing", job.finishing || "—"], ["Delivery", dt(job.delivery_date)], ["Priority", job.priority],
            ...(job.wo_number ? [["Work Order", job.wo_number]] : [])].map(([k, v]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "3px 0" }}><span style={{ color: C.gray500 }}>{k}</span><span style={{ fontWeight: 600, color: C.gray700 }}>{v}</span></div>
          ))}
        </div>
        <PlanCard plan={job.plan} />
      </div>

      {/* design approval */}
      <div style={{ ...card, marginTop: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.gray900, marginBottom: 10 }}>Design &amp; Approval</div>

        {job.approval_summary && <ApprovalSummary s={job.approval_summary} />}
        {st === "approved" && !job.approval_summary && <div style={{ background: C.greenLight, border: `1px solid ${C.greenBorder}`, color: C.green, padding: "10px 12px", borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
          ✓ Design approved on {dtt(job.approved_at)} — ready for production.</div>}
        {st === "revision" && <div style={{ background: C.redBg, border: `1px solid ${C.redBd}`, color: C.red, padding: "10px 12px", borderRadius: 8, fontSize: 13, marginBottom: 10 }}>
          Customer asked for changes. Upload a new design version and send it again.</div>}

        {job.designs.length === 0 && <div style={{ fontSize: 13, color: C.gray500, marginBottom: 8 }}>No design uploaded yet.</div>}
        {job.designs.map(d => (
          <div key={d.id} style={{ border: `1px solid ${C.gray200}`, borderRadius: 8, padding: "10px 12px", marginBottom: 8, opacity: d.status === "superseded" ? .6 : 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>v{d.version}{" "}
                {d.file_url ? <a href={jobFileUrl(d.file_url)} target="_blank" rel="noreferrer" style={{ color: C.blue, fontWeight: 500 }}>{d.file_name || "Open file"}</a> : <span style={{ color: C.gray400, fontWeight: 400 }}>(no file)</span>}
              </div>
              <Pill s={d.status === "draft" ? "design" : d.status === "sent" ? "awaiting_approval" : d.status === "superseded" ? "cancelled" : d.status}
                text={{ draft: "Draft", sent: "Sent to customer", approved: "Approved", revision: "Changes requested", superseded: "Superseded" }[d.status]} />
            </div>
            {d.notes && <div style={{ fontSize: 12, color: C.gray600, marginTop: 4 }}>{d.notes}</div>}
            {d.sent_at && <div style={{ fontSize: 11.5, color: C.gray500, marginTop: 4 }}>Sent {dtt(d.sent_at)}</div>}
            {d.decided_at && <div style={{ fontSize: 11.5, color: C.gray500, marginTop: 2 }}>
              {d.status === "approved" ? `Approved by ${d.approved_by}` : "Changes requested"}{d.channel ? ` via ${d.channel.replace("_", " ")}` : ""} · {dtt(d.decided_at)} · logged by {d.logged_by_name || "—"}{d.remarks ? ` — ${d.remarks}` : ""}
            </div>}
          </div>
        ))}

        {["design", "revision"].includes(st) && (
          <div style={{ background: C.gray50, border: `1px dashed ${C.gray300}`, borderRadius: 8, padding: 12, marginTop: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.gray600, marginBottom: 6 }}>Upload new design version</div>
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.ai,.psd,.cdr,.eps" onChange={e => setFile(e.target.files[0] || null)} style={{ fontSize: 12, marginBottom: 8 }} />
            <input style={{ ...inp, marginBottom: 8 }} placeholder="Notes (optional) — what changed in this version" value={notes} onChange={e => setNotes(e.target.value)} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button style={btn(C.white, C.green, C.green)} disabled={busy || (!file && !notes.trim())}
                onClick={() => run(async () => { const j = await addJobDesign(id, { file, notes }); setFile(null); setNotes(""); return j; }, "Design version added")}>Add version</button>
              <button style={btn(C.green, C.white)} disabled={busy || !hasDraft} onClick={() => run(() => sendJobForApproval(id), "Sent for approval")}>Send to customer for approval</button>
            </div>
          </div>
        )}

        {st === "awaiting_approval" && !decision && (
          <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
            <button style={btn(C.green, C.white)} onClick={() => setDecision("approved")}>Customer approved</button>
            <button style={btn(C.white, C.red, C.redBd)} onClick={() => setDecision("revision")}>Customer wants changes</button>
          </div>
        )}
        {st === "awaiting_approval" && decision && (
          <div style={{ background: C.gray50, border: `1px solid ${C.gray200}`, borderRadius: 8, padding: 12, marginTop: 6 }}>
            <Grid>
              {decision === "approved" && <Fld label="Customer contact (optional)"><input style={inp} placeholder="Leave empty to record yourself" value={dec.approved_by} onChange={e => setDec(p => ({ ...p, approved_by: e.target.value }))} /></Fld>}
              <Fld label="Received via"><select style={inp} value={dec.channel} onChange={e => setDec(p => ({ ...p, channel: e.target.value }))}>{CHANNELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Fld>
              <Fld label={decision === "approved" ? "Remarks" : "What should change? *"} span><textarea style={{ ...inp, minHeight: 50 }} value={dec.remarks} onChange={e => setDec(p => ({ ...p, remarks: e.target.value }))} /></Fld>
            </Grid>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button style={btn(C.white, C.gray600, C.gray300)} onClick={() => setDecision(null)}>Back</button>
              <button style={btn(decision === "approved" ? C.green : C.red, C.white)} disabled={busy}
                onClick={() => run(async () => { const j = await decideJobDesign(id, { decision, ...dec }); setDecision(null); return j; }, decision === "approved" ? "Design approved" : "Revision requested")}>
                {decision === "approved" ? "Confirm approval" : "Send back for revision"}</button>
            </div>
          </div>
        )}

        {st === "approved" && (
          <div style={{ display: "flex", gap: 8, marginTop: 6, alignItems: "flex-end", flexWrap: "wrap" }}>
            <Fld label="Production routing">
              <select style={{ ...inp, minWidth: 260 }} value={routingId} onChange={e => setRoutingId(e.target.value)}>
                <option value="">— select routing —</option>{routings.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </Fld>
            <button style={btn(C.green, C.white)} disabled={busy || !routingId}
              onClick={() => { if (window.confirm(`Release ${job.job_no} to production? A Work Order will be created.`)) run(() => releaseJob(id, { routing_id: routingId }), "Released to production"); }}>
              Release to Production</button>
          </div>
        )}
        {["in_progress", "completed"].includes(st) && <div style={{ fontSize: 13, color: C.gray600, marginTop: 6 }}>
          In production as <b>{job.wo_number}</b> — track stages under <b>WIP Board</b>.</div>}
      </div>

      {job.wo_id && <StagePlan woId={job.wo_id} show={show} />}

      {/* timeline */}
      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.gray900, marginBottom: 8 }}>History</div>
        {job.events.map(e => (
          <div key={e.id} style={{ fontSize: 12.5, padding: "5px 0", borderBottom: `1px solid ${C.gray100}`, display: "flex", gap: 10 }}>
            <span style={{ color: C.gray400, minWidth: 140 }}>{dtt(e.created_at)}</span>
            <span style={{ color: C.gray700 }}>{e.detail || e.event}{e.user_name ? <span style={{ color: C.gray400 }}> · {e.user_name}</span> : null}</span>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <div style={{ display: "flex", gap: 8 }}>
          {editable && <button style={btn(C.white, C.gray700, C.gray300)} onClick={() => onEdit(job)}>Edit job</button>}
          {!["in_progress", "completed", "cancelled"].includes(st) &&
            <button style={btn(C.white, C.red, C.redBd)} disabled={busy} onClick={() => { const reason = window.prompt("Reason for cancelling this job?"); if (reason !== null) run(() => cancelJob(id, { reason }), "Job cancelled"); }}>Cancel job</button>}
        </div>
        <button style={btn(C.white, C.gray600, C.gray300)} onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}

// ── List ────────────────────────────────────────────────────────────────────
export default function JobOrdersTab({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [routings, setRoutings] = useState([]);
  const [form, setForm] = useState(null);      // null | {} (new) | job (edit)
  const [openId, setOpenId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  const load = useCallback(async () => {
    try { setRows(await fetchJobs()); } catch (e) { show(e.message, "error"); } finally { setLoading(false); }
  }, [show]);

  useEffect(() => {
    load();
    fetchProductsList().then(d => setProducts(d.products || [])).catch(() => {});
    getCustomersOnly().then(c => setCustomers(Array.isArray(c) ? c : [])).catch(() => {});
    fetchEngineRoutings().then(r => setRoutings(Array.isArray(r) ? r.filter(x => x.status !== "inactive") : [])).catch(() => {});
  }, [load]);

  const counts = useMemo(() => rows.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {}), [rows]);
  const shown = rows.filter(r => (filter === "all" || r.status === filter) &&
    (!search || `${r.job_no} ${r.job_name} ${r.customer_name || ""}`.toLowerCase().includes(search.toLowerCase())));

  return (
    <div style={{ fontFamily: font, padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: C.gray900, margin: 0 }}>Job Orders</h1>
          <div style={{ fontSize: 13, color: C.gray500, marginTop: 2 }}>Customer box jobs — design approval first, then production.</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={btn(C.white, C.gray700, C.gray300)} onClick={() => setShowSettings(true)}>Stage settings</button>
          <button style={btn(C.green, C.white)} onClick={() => setForm({})}>+ New Job Order</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        {[["all", "All", rows.length], ...Object.entries(STATUS).map(([k, v]) => [k, v.l, counts[k] || 0])].map(([k, l, n]) => (
          <button key={k} onClick={() => setFilter(k)} style={{ padding: "5px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: font,
            border: `1px solid ${filter === k ? C.green : C.gray300}`, background: filter === k ? C.greenLight : C.white, color: filter === k ? C.green : C.gray600 }}>{l} ({n})</button>
        ))}
        <input style={{ ...inp, width: 220, marginLeft: "auto" }} placeholder="Search job / customer…" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div style={{ ...card, padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ background: C.gray50, textAlign: "left" }}>
            {["Job", "Customer", "Boxes", "Sheets", "Design", "Delivery", "Status", ""].map(h => <th key={h} style={{ padding: "10px 14px", fontSize: 11, fontWeight: 700, color: C.gray500, textTransform: "uppercase" }}>{h}</th>)}
          </tr></thead>
          <tbody>
            {loading && <tr><td colSpan={8} style={{ padding: 24, textAlign: "center", color: C.gray500 }}>Loading…</td></tr>}
            {!loading && shown.length === 0 && <tr><td colSpan={8} style={{ padding: 24, textAlign: "center", color: C.gray500 }}>No job orders yet.</td></tr>}
            {shown.map(r => {
              const printed = Math.ceil(Math.ceil(Number(r.qty_boxes) / Math.max(1, r.ups)) * (1 + Number(r.wastage_pct) / 100));
              const sheets = r.sheet_type === "half" ? Math.ceil(printed / 2) : printed;
              return (
                <tr key={r.id} style={{ borderTop: `1px solid ${C.gray100}`, cursor: "pointer" }} onClick={() => setOpenId(r.id)}>
                  <td style={{ padding: "10px 14px" }}><div style={{ fontWeight: 700 }}>{r.job_no}</div><div style={{ fontSize: 12, color: C.gray500 }}>{r.job_name}</div></td>
                  <td style={{ padding: "10px 14px" }}>{r.customer_name || "—"}</td>
                  <td style={{ padding: "10px 14px" }}>{fmt(r.qty_boxes)}</td>
                  <td style={{ padding: "10px 14px" }}>{fmt(sheets)}</td>
                  <td style={{ padding: "10px 14px" }}>{r.latest_version ? `v${r.latest_version}` : "—"}</td>
                  <td style={{ padding: "10px 14px" }}>{dt(r.delivery_date)}</td>
                  <td style={{ padding: "10px 14px" }}><Pill s={r.status} /></td>
                  <td style={{ padding: "10px 14px", color: C.green, fontWeight: 600 }}>Open →</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {form && <JobForm job={form.id ? form : null} products={products} customers={customers} routings={routings} show={show}
        onClose={() => setForm(null)} onSaved={(j) => { setForm(null); load(); setOpenId(j.id); }} />}
      {showSettings && <StageSettings show={show} onClose={() => setShowSettings(false)} />}
      {openId && !form && <JobDetail id={openId} routings={routings} show={show} onClose={() => setOpenId(null)} onChanged={load} onEdit={(j) => setForm(j)} />}
    </div>
  );
}