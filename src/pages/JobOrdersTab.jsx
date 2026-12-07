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
      <Row k="Sheets for boxes (qty ÷ ups)" v={fmt(plan.sheets_net)} />
      <Row k="+ Wastage / make-ready sheets" v={fmt(plan.wastage_sheets)} />
      <Row k="Sheets to issue" v={fmt(plan.sheets_gross)} bold />
      {plan.packs != null && <Row k="= Packs" v={fmt(plan.packs)} />}
      {plan.bundle_label && <Row k="= Bundles" v={plan.bundle_label} bold />}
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

// ── Create / edit job ───────────────────────────────────────────────────────
function JobForm({ job, products, customers, routings, onClose, onSaved, show }) {
  const [f, setF] = useState(() => ({
    job_name: job?.job_name || "", customer_name: job?.customer_name || "", customer_id: job?.customer_id || "",
    box_size: job?.box_size || "", colours: job?.colours || "", finishing: job?.finishing || "",
    product_id: job?.product_id || "", board_product_id: job?.board_product_id || "",
    qty_boxes: job?.qty_boxes ? Number(job.qty_boxes) : "", ups: job?.ups || 1, wastage_pct: job ? Number(job.wastage_pct) : 5,
    routing_id: job?.routing_id || "", delivery_date: job?.delivery_date ? String(job.delivery_date).slice(0, 10) : "",
    priority: job?.priority || "medium", notes: job?.notes || "",
  }));
  const [plan, setPlan] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const custName = (c) => c.business_name || c.name || c.contact_name || c.full_name || "";
  const locked = job?.status === "approved";    // spec fields frozen after approval

  useEffect(() => {
    const t = setTimeout(() => {
      if (Number(f.qty_boxes) > 0) planJob({ qty_boxes: f.qty_boxes, ups: f.ups, wastage_pct: f.wastage_pct, board_product_id: f.board_product_id || null }).then(setPlan).catch(() => setPlan(null));
      else setPlan(null);
    }, 300);
    return () => clearTimeout(t);
  }, [f.qty_boxes, f.ups, f.wastage_pct, f.board_product_id]);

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
          <select style={inp} value={f.product_id} onChange={e => set("product_id", e.target.value)}>
            <option value="">— select —</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Fld>
        <Fld label="Board (raw material) *">
          <select style={inp} value={f.board_product_id} onChange={e => set("board_product_id", e.target.value)}>
            <option value="">— select —</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Fld>
        <Fld label="Quantity (boxes) *"><input style={inp} type="number" min="1" value={f.qty_boxes} onChange={e => set("qty_boxes", e.target.value)} /></Fld>
        <Fld label="Ups (boxes per sheet) *"><input style={inp} type="number" min="1" disabled={locked} value={f.ups} onChange={e => set("ups", e.target.value)} /></Fld>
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
          {[["Quantity", `${fmt(job.qty_boxes)} boxes`], ["Ups", `${job.ups} per sheet`], ["Wastage", `${fmt(job.wastage_pct)}%`],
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
        <button style={btn(C.green, C.white)} onClick={() => setForm({})}>+ New Job Order</button>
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
              const sheets = Math.ceil(Math.ceil(Number(r.qty_boxes) / Math.max(1, r.ups)) * (1 + Number(r.wastage_pct) / 100));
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
      {openId && !form && <JobDetail id={openId} routings={routings} show={show} onClose={() => setOpenId(null)} onChanged={load} onEdit={(j) => setForm(j)} />}
    </div>
  );
}