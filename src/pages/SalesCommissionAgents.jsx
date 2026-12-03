import { useState, useRef, useEffect } from "react";
import { usePermissions } from "../context/PermissionsContext";
import * as commissionAgentAPI from "../api/commissionAgentAPI"; // We'll create this file
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useBusiness } from "../context/BusinessContext"; // company name for the statement PDF

// ─── Export Utilities ────────────────────────────────────────────
function exportCSV(agents) {
  const headers = ["ID", "Name", "Email", "Phone", "Commission Type", "Commission %", "Status", "Customers", "Sales This Month (₹)", "Total Earned (₹)"];
  const rows = agents.map((a) => [
    a.id, a.name, a.email, a.phone, a.commission_type,
    a.commission_rate, a.status, a.customers, a.salesThisMonth, a.totalEarned,
  ]);
  const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `sales_commission_agents_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
}

function exportExcel(agents) {
  const html = `<table>
    <tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Commission Type</th><th>Commission %</th><th>Status</th><th>Customers</th><th>Sales This Month</th><th>Total Earned</th></tr>
    ${agents.map((a) => `<tr><td>${a.id}</td><td>${a.name}</td><td>${a.email}</td><td>${a.phone}</td><td>${a.commission_type}</td><td>${a.commission_rate}%</td><td>${a.status}</td><td>${a.customers}</td><td>₹${a.salesThisMonth?.toLocaleString("en-IN") || 0}</td><td>₹${a.totalEarned?.toLocaleString("en-IN") || 0}</td></tr>`).join("")}
  </table>`;
  const blob = new Blob([html], { type: "application/vnd.ms-excel" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `sales_commission_agents_${new Date().toISOString().split('T')[0]}.xls`;
  link.click();
}

function printAgents(agents) {
  const win = window.open("", "_blank");
  win.document.write(`<html><head><title>Sales Commission Agents</title>
  <style>body{font-family:sans-serif}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:8px;text-align:left}th{background:#f0f0f0}h2{color:#333}</style>
  </head><body><h2>Sales Commission Agents</h2>
  <table><tr><th>Name</th><th>Email</th><th>Phone</th><th>Commission Type</th><th>Rate</th><th>Customers</th><th>Sales/Month</th><th>Total Earned</th><th>Status</th></tr>
  ${agents.map((a) => `<tr><td>${a.name}</td><td>${a.email}</td><td>${a.phone}</td><td>${a.commission_type}</td><td>${a.commission_rate}%</td><td>${a.customers}</td><td>₹${a.salesThisMonth?.toLocaleString("en-IN") || 0}</td><td>₹${a.totalEarned?.toLocaleString("en-IN") || 0}</td><td>${a.status}</td></tr>`).join("")}
  </table></body></html>`);
  win.document.close();
  win.print();
}

function exportPDF(agents) {
  printAgents(agents);
}

// ─── Empty Form ──────────────────────────────────────────────────
const emptyForm = {
  name: "", email: "", phone: "", commission_type: "Percentage",
  commission_rate: "", status: "Active", customers: 0,
  region: "", join_date: "", notes: "",
};

// ─── Field Component ─────────────────────────────────────────────
function Field({ label, required, children }) {
  return (
    <div style={fStyles.fieldWrap}>
      <label style={fStyles.label}>
        {label}
        {required && <span style={{ color: "#e53e3e" }}> *</span>}
      </label>
      {children}
    </div>
  );
}

// ─── Agent Form (Add / Edit) ─────────────────────────────────────
function AgentFormPage({ onBack, onSave, editAgent, loading }) {
  const [form, setForm] = useState(editAgent ? { ...editAgent } : { ...emptyForm });
  const [formLoading, setFormLoading] = useState(false);
  const [error, setError] = useState("");
  const isEdit = !!editAgent;

  const set = (field, val) => setForm((f) => ({ ...f, [field]: val }));

  const handleSave = async () => {
    setError("");
    
    if (!form.name.trim()) { alert("Agent Name is required"); return; }
    if (!form.email.trim()) { alert("Email is required"); return; }
    if (form.commission_type !== "Tiered" && !form.commission_rate) {
      alert(form.commission_type === "Fixed" ? "Fixed amount per invoice is required" : "Commission Rate is required");
      return;
    }

    setFormLoading(true);
    try {
      // Tiered agents use the automatic monthly slabs — no single rate is stored
      const payload = form.commission_type === "Tiered" ? { ...form, commission_rate: 0 } : form;
      if (isEdit) {
        await commissionAgentAPI.updateAgent(editAgent.id, payload);
      } else {
        await commissionAgentAPI.createAgent(payload);
      }
      onSave({ ...form });
    } catch (err) {
      setError(err.message || 'Failed to save agent');
      console.error('Save error:', err);
    } finally {
      setFormLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ ...styles.page, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: 24, color: '#718096' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <style>{css}</style>
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>{isEdit ? "Edit Agent" : "Add Sales Commission Agent"}</h1>
          <span style={styles.subtitle}>{isEdit ? `Editing: ${editAgent.name}` : "Register a new commission agent"}</span>
        </div>
        <button onClick={onBack} style={styles.backBtn}>← Back to Agents</button>
      </div>

      {error && (
        <div style={{ ...styles.card, background: '#fee2e2', borderLeft: '4px solid #dc2626', marginBottom: 16 }}>
        <span style={{ color: '#991b1b' }}>{error}</span>
        </div>
      )}

      <div style={styles.card}>
       <h3 style={fStyles.sectionTitle}>Basic Information</h3>
        <div style={fStyles.grid}>
          <Field label="Agent Name" required>
            <input style={fStyles.input} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Full name" />
          </Field>
          <Field label="Email" required>
            <input style={fStyles.input} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="agent@company.com" />
          </Field>
          <Field label="Phone">
            <input style={fStyles.input} value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="10-digit number" />
          </Field>
          <Field label="Join Date">
            <input style={fStyles.input} type="date" value={form.join_date} onChange={(e) => set("join_date", e.target.value)} />
          </Field>
          <Field label="Region">
            <input style={fStyles.input} value={form.region} onChange={(e) => set("region", e.target.value)} placeholder="e.g. South, Kerala" />
          </Field>
          <Field label="Status">
            <select style={fStyles.input} value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option>Active</option>
              <option>Inactive</option>
              <option>Suspended</option>
            </select>
          </Field>
        </div>

        <h3 style={{ ...fStyles.sectionTitle, marginTop: 28 }}> Commission Details</h3>
        <div style={fStyles.grid}>
          <Field label="Commission Type" required>
            <select style={fStyles.input} value={form.commission_type} onChange={(e) => set("commission_type", e.target.value)}>
              <option>Percentage</option>
              <option>Fixed</option>
              <option>Tiered</option>
            </select>
          </Field>
          {form.commission_type === "Tiered" ? (
            <Field label="Tier Slabs (automatic, per month)">
              <div style={{ fontSize: 12.5, color: "#4a5568", lineHeight: 1.7, padding: "6px 0" }}>
                Net sales up to ₹1,00,000 → 2%<br />
                Up to ₹5,00,000 → 4%<br />
                Above ₹5,00,000 → 6%
              </div>
            </Field>
          ) : (
            <Field label={form.commission_type === "Fixed" ? "Fixed Amount per Invoice (₹)" : "Commission Rate (%)"} required>
              <input
                style={fStyles.input}
                type="number"
                min="0"
                {...(form.commission_type === "Percentage" ? { max: 100 } : {})}
                step="0.1"
                value={form.commission_rate}
                onChange={(e) => set("commission_rate", parseFloat(e.target.value) || "")}
                placeholder={form.commission_type === "Fixed" ? "e.g. 500" : "e.g. 5"}
              />
            </Field>
          )}
          <Field label="Customers Assigned">
            <input style={fStyles.input} type="number" min="0" value={form.customers} onChange={(e) => set("customers", parseInt(e.target.value) || 0)} />
          </Field>
        </div>

        <h3 style={{ ...fStyles.sectionTitle, marginTop: 28 }}> Notes</h3>
        <textarea
          style={{ ...fStyles.input, width: "100%", maxWidth: 600, minHeight: 80, resize: "vertical" }}
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Any additional notes about this agent..."
        />

        <div style={styles.formActions}>
          <button onClick={handleSave} disabled={formLoading} style={{ ...styles.saveBtn, opacity: formLoading ? 0.6 : 1 }}>
            {formLoading ? "Saving..." : (isEdit ? "Update Agent" : "Save Agent")}
          </button>
          <button onClick={onBack} style={styles.cancelBtn}>Cancel</button>
        </div>
      </div>

      <div style={styles.footer}>manod tecnologies - V7.0 | Copyright © 2026 All rights reserved.</div>
    </div>
  );
}

// ─── Agent Statement (View) ──────────────────────────────────────
const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const fmtDate = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d) ? "—" : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
const rateLabel = (a) =>
  a.commission_type === "Percentage" ? `${a.commission_rate}% of net sales`
  : a.commission_type === "Fixed" ? `${inr(a.commission_rate)} per invoice`
  : "Tiered: 2% / 4% / 6% monthly slabs";

// ── Agent statement PDF (download / print) ──
// NOTE: jsPDF's built-in font has no ₹ glyph, so the PDF uses "Rs." instead.
const pdfMoney = (n) => "Rs. " + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pdfDate = (v) => {
  if (!v) return "-";
  const d = new Date(v);
  return isNaN(d) ? "-" : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
const pdfRate = (a) =>
  a.commission_type === "Percentage" ? `${a.commission_rate}% of net sales`
  : a.commission_type === "Fixed" ? `Rs. ${a.commission_rate} per invoice`
  : "Tiered: 2% / 4% / 6% monthly slabs";

function buildStatementPDF(data, company) {
  const { agent: a, summary: s, invoices, payments } = data;
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const m = 40;
  const now = new Date();
  const generated =
    now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) + ", " +
    now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

  // Header band
  doc.setFillColor(26, 71, 49);
  doc.rect(0, 0, pageW, 78, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(company, m, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("Agent Commission Statement", m, 54);
  doc.setFontSize(9);
  doc.text(`Generated: ${generated}`, pageW - m, 34, { align: "right" });
  doc.text(`Statement as on ${pdfDate(now)}`, pageW - m, 54, { align: "right" });

  // Agent block
  doc.setTextColor(26, 32, 44);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(a.name || "-", m, 106);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(90, 100, 110);
  const info = [
    [a.email, a.phone].filter(Boolean).join("   |   "),
    [a.region, a.status].filter(Boolean).join("   |   "),
    `Commission: ${pdfRate(a)}`,
  ].filter(Boolean);
  info.forEach((line, i) => doc.text(line, m, 122 + i * 14));

  // Summary
  autoTable(doc, {
    startY: 122 + info.length * 14 + 8,
    margin: { left: m, right: m },
    head: [["Net Sales", "Commission Earned", "Paid to Agent", "Balance Payable"]],
    body: [[pdfMoney(s.totalSales), pdfMoney(s.totalEarned), pdfMoney(s.paid), pdfMoney(s.balance)]],
    theme: "grid",
    styles: { font: "helvetica", fontSize: 10, cellPadding: 8, halign: "center", textColor: [31, 41, 55], lineColor: [220, 228, 223] },
    headStyles: { fillColor: [45, 106, 79], textColor: 255, fontStyle: "bold" },
    bodyStyles: { fontStyle: "bold" },
  });

  const section = (title) => {
    let y = doc.lastAutoTable.finalY + 24;
    if (y > pageH - 120) { doc.addPage(); y = 50; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(26, 71, 49);
    doc.text(title, m, y);
    return y + 8;
  };

  // Invoices
  const gross = invoices.reduce((t, r) => t + r.gross, 0);
  const returned = invoices.reduce((t, r) => t + r.returned, 0);
  autoTable(doc, {
    startY: section(`Invoices (${invoices.length})`),
    margin: { left: m, right: m, bottom: 40 },
    head: [["Invoice No.", "Date", "Customer", "Invoice Value", "Returns", "Net Value", "Commission"]],
    body: invoices.length
      ? invoices.map((r) => [r.invoice_no, pdfDate(r.invoice_date), r.customer || "-", pdfMoney(r.gross), r.returned > 0 ? "-" + pdfMoney(r.returned) : "-", pdfMoney(r.net), pdfMoney(r.commission)])
      : [[{ content: "No invoices linked to this agent.", colSpan: 7, styles: { halign: "center", textColor: [130, 140, 150] } }]],
    foot: invoices.length ? [["", "", "Total", pdfMoney(gross), returned > 0 ? "-" + pdfMoney(returned) : "-", pdfMoney(s.totalSales), pdfMoney(s.totalEarned)]] : undefined,
    showFoot: "lastPage",
    theme: "striped",
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 5, textColor: [31, 41, 55] },
    headStyles: { fillColor: [45, 106, 79], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [232, 242, 236], textColor: [26, 71, 49], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [244, 249, 246] },
    didParseCell: (d) => { if ([3, 4, 5, 6].includes(d.column.index) && !(d.cell.colSpan > 1)) d.cell.styles.halign = "right"; },
  });

  // Payments
  autoTable(doc, {
    startY: section(`Payments to Agent (${payments.length})`),
    margin: { left: m, right: m, bottom: 40 },
    head: [["Date", "Amount", "Method", "Note"]],
    body: payments.length
      ? payments.map((p) => [pdfDate(p.paid_date), pdfMoney(p.amount), p.method || "-", p.note || "-"])
      : [[{ content: "No payments recorded yet.", colSpan: 4, styles: { halign: "center", textColor: [130, 140, 150] } }]],
    foot: payments.length ? [["Total paid", pdfMoney(s.paid), "", ""]] : undefined,
    showFoot: "lastPage",
    theme: "striped",
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 5, textColor: [31, 41, 55] },
    headStyles: { fillColor: [45, 106, 79], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [232, 242, 236], textColor: [26, 71, 49], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [244, 249, 246] },
    didParseCell: (d) => { if (d.column.index === 1 && !(d.cell.colSpan > 1)) d.cell.styles.halign = "right"; },
  });

  // Footer on every page
  const pages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(220, 228, 223);
    doc.line(m, pageH - 32, pageW - m, pageH - 32);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120, 130, 125);
    doc.text(`${company}  |  Confidential`, m, pageH - 18);
    doc.text(`Page ${i} of ${pages}`, pageW - m, pageH - 18, { align: "right" });
  }
  return doc;
}

function AgentStatementPage({ agent, onBack }) {
  const { hasPermission } = usePermissions();
  const canPay = hasPermission('Sales Commission', 'Edit agent');
  const { business } = useBusiness();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pay, setPay] = useState({ amount: "", paid_date: new Date().toISOString().slice(0, 10), method: "Cash", note: "" });

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setData(await commissionAgentAPI.getAgentStatement(agent.id));
    } catch (err) {
      setError(err.message || "Failed to load statement");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [agent.id]);

  const submitPayment = async () => {
    const amt = Number(pay.amount);
    if (!(amt > 0)) { alert("Enter a payment amount greater than 0"); return; }
    setSaving(true);
    try {
      await commissionAgentAPI.addAgentPayment(agent.id, { ...pay, amount: amt });
      setPay((p) => ({ ...p, amount: "", note: "" }));
      await load();
    } catch (err) {
      alert(err.message || "Failed to record payment");
    } finally {
      setSaving(false);
    }
  };

  const removePayment = async (pid) => {
    if (!window.confirm("Delete this payment record?")) return;
    try {
      await commissionAgentAPI.deleteAgentPayment(agent.id, pid);
      await load();
    } catch (err) {
      alert(err.message || "Failed to delete payment");
    }
  };

  const downloadPDF = () => {
    if (!data) return;
    const doc = buildStatementPDF(data, business?.business_name || "Manod ERP");
    const safe = String(data.agent.name || "agent").replace(/[^a-z0-9]+/gi, "_");
    doc.save(`Agent_Statement_${safe}_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const printPDF = () => {
    if (!data) return;
    const doc = buildStatementPDF(data, business?.business_name || "Manod ERP");
    doc.autoPrint();
    window.open(doc.output("bloburl"), "_blank");
  };

  const s = data?.summary;
  const a = data?.agent || agent;
  const tiles = s ? [
    { label: "Net Sales (all time)", value: inr(s.totalSales), color: "#0891b2" },
    { label: "Sales This Month", value: inr(s.salesThisMonth), color: "#4f46e5" },
    { label: "Commission Earned (Customer Paid)", value: inr(s.totalEarned), color: "#16a34a" },
    { label: "Pending (Customer Not Paid)", value: inr(s.pendingCommission), color: "#d97706" },
    { label: "Paid to Agent", value: inr(s.paid), color: "#6b7280" },
    { label: "Balance Payable", value: inr(s.balance), color: s.balance > 0 ? "#d97706" : "#16a34a" },
  ] : [];

  return (
    <div style={styles.page}>
      <style>{css}</style>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <button onClick={downloadPDF} disabled={!data} style={{ ...styles.exportBtn, opacity: data ? 1 : 0.5 }}>
          <span style={{ ...styles.exportIcon, background: "#dc2626", color: "#fff" }}>PDF</span> Download Statement
        </button>
        <button onClick={printPDF} disabled={!data} style={{ ...styles.exportBtn, opacity: data ? 1 : 0.5 }}>
          <span style={{ ...styles.exportIcon, background: "#6b7280", color: "#fff" }}>🖨</span> Print
        </button>
        <button onClick={onBack} style={styles.backBtn}>← Back to Agents</button>
      </div>

      {/* Profile banner */}
      <div style={{ background: "linear-gradient(135deg,#1a4731,#2d6a4f)", borderRadius: 14, padding: "24px 28px", marginBottom: 20, display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap", boxShadow: "0 4px 14px rgba(26,71,49,0.25)" }}>
        <div style={{ width: 64, height: 64, borderRadius: "50%", background: "rgba(255,255,255,0.18)", border: "2px solid rgba(255,255,255,0.45)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 800, flexShrink: 0 }}>
          {(a.name || "?").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ color: "#fff", fontSize: 22, fontWeight: 800 }}>{a.name}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <span style={{ ...badge, background: a.status === "Active" ? "#dcfce7" : a.status === "Inactive" ? "#fef9c3" : "#fef2f2", color: a.status === "Active" ? "#166534" : a.status === "Inactive" ? "#a16207" : "#dc2626" }}>{a.status}</span>
            <span style={{ ...badge, background: "#eff6ff", color: "#1d4ed8" }}>{a.commission_type}</span>
            <span style={{ ...badge, background: "rgba(255,255,255,0.18)", color: "#fff" }}>{rateLabel(a)}</span>
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ color: "rgba(255,255,255,0.75)", fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.4px" }}>Balance Payable</div>
          <div style={{ color: "#fff", fontSize: 28, fontWeight: 800 }}>{s ? inr(s.balance) : "—"}</div>
        </div>
      </div>

      {/* Agent details */}
      <div style={styles.card}>
        <h3 style={fStyles.sectionTitle}>Agent Details</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "16px 24px" }}>
          {[
            ["Email", a.email],
            ["Phone", a.phone],
            ["Region", a.region],
            ["Join Date", a.join_date ? fmtDate(a.join_date) : ""],
            ["Customers Assigned", a.customers],
            ["Commission", rateLabel(a)],
          ].map(([label, value]) => (
            <div key={label} style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 3 }}>{label}</div>
              <div style={{ fontSize: 14, color: "#1a202c", fontWeight: 500, wordBreak: "break-word" }}>{value === null || value === undefined || value === "" ? "—" : value}</div>
            </div>
          ))}
        </div>
        {a.notes && (
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid #f0f4f1" }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 3 }}>Notes</div>
            <div style={{ fontSize: 14, color: "#1a202c" }}>{a.notes}</div>
          </div>
        )}
      </div>

      {error && (
        <div style={{ ...styles.card, background: "#fee2e2", borderLeft: "4px solid #dc2626" }}>
          <span style={{ color: "#991b1b" }}>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div style={{ textAlign: "center", padding: 32, color: "#a0aec0" }}>Loading statement...</div>
      ) : data && (
        <>
          <div style={summaryGrid}>
            {tiles.map((t) => (
              <div key={t.label} style={{ ...summaryCard, borderLeft: `4px solid ${t.color}` }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: t.color }}>{t.value}</div>
                  <div style={{ fontSize: 12, color: "#6b7280" }}>{t.label}</div>
                </div>
              </div>
            ))}
          </div>

          {canPay && (
            <div style={styles.card}>
              <h3 style={fStyles.sectionTitle}>Record Commission Payment</h3>
              <div style={fStyles.grid}>
                <Field label="Amount (₹)" required>
                  <input style={fStyles.input} type="number" min="0" step="0.01" value={pay.amount}
                    onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))}
                    placeholder={`Balance payable: ${inr(s.balance)}`} />
                </Field>
                <Field label="Date">
                  <input style={fStyles.input} type="date" value={pay.paid_date}
                    onChange={(e) => setPay((p) => ({ ...p, paid_date: e.target.value }))} />
                </Field>
                <Field label="Method">
                  <select style={fStyles.input} value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))}>
                    {["Cash", "UPI", "Bank Transfer", "Cheque"].map((m) => <option key={m}>{m}</option>)}
                  </select>
                </Field>
                <Field label="Note">
                  <input style={fStyles.input} value={pay.note} onChange={(e) => setPay((p) => ({ ...p, note: e.target.value }))} placeholder="Optional" />
                </Field>
              </div>
              <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                <button onClick={submitPayment} disabled={saving || s.balance <= 0} style={{ ...styles.saveBtn, opacity: saving || s.balance <= 0 ? 0.6 : 1 }}>
                  {saving ? "Saving..." : "Record Payment"}
                </button>
                <button type="button" disabled={s.balance <= 0} style={styles.cancelBtn}
                  onClick={() => setPay((p) => ({ ...p, amount: String(s.balance) }))}>
                  Pay full balance
                </button>
              </div>
            </div>
          )}

          <div style={styles.card}>
            <h3 style={styles.tableTitle}>Invoices ({s.invoiceCount})</h3>
            <div style={{ fontSize: 12, color: "#718096", margin: "4px 0 12px" }}>
          Only Submitted invoices count. Completed sales returns are deducted from the invoice value. Commission becomes payable only after the customer pays the invoice in full.
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thead}>
                    {["Invoice No.", "Date", "Customer", "Invoice Value", "Returns", "Net Value", "Customer Payment", "Commission"].map((h) => <th key={h} style={styles.th}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.invoices.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: "center", padding: 28, color: "#a0aec0" }}>
                      No invoices linked to this agent yet. Select this agent in the "Commission Agent" field when creating a sale.
                    </td></tr>
                  ) : data.invoices.map((r) => (
                    <tr key={r.id} className="table-row">
                      <td style={styles.td}>{r.invoice_no}</td>
                      <td style={styles.td}>{fmtDate(r.invoice_date)}</td>
                      <td style={styles.td}>{r.customer || "—"}</td>
                      <td style={styles.td}>{inr(r.gross)}</td>
                      <td style={{ ...styles.td, color: r.returned > 0 ? "#dc2626" : undefined }}>{r.returned > 0 ? "-" + inr(r.returned) : "—"}</td>
                      <td style={styles.td}>{inr(r.net)}</td>
                      <td style={styles.td}>
                        <span style={{
                          padding: "2px 8px", borderRadius: 10, fontSize: 12, fontWeight: 600,
                          background: r.customer_paid ? "#dcfce7" : "#fef3c7",
                          color: r.customer_paid ? "#16a34a" : "#d97706",
                        }}>
                          {r.customer_paid ? "Paid" : `Due ${inr(Math.max(r.net - r.customer_paid_amount, 0))}`}
                        </span>
                      </td>
                      <td style={{ ...styles.td, fontWeight: 600, color: r.customer_paid ? "#16a34a" : "#d97706" }}>
                        {inr(r.commission)}
                        {!r.customer_paid && r.commission > 0 && (
                          <div style={{ fontSize: 11, fontWeight: 500 }}>Pending</div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {data.invoices.length > 0 && (
                    <tr style={{ background: "#f7fafc", fontWeight: 700 }}>
                                       <td style={styles.td} colSpan={5}>Total</td>
                      <td style={styles.td}>{inr(s.totalSales)}</td>
                      <td style={styles.td}></td>
                      <td style={{ ...styles.td, color: "#16a34a" }}>
                        {inr(s.totalEarned)}
                        {s.pendingCommission > 0 && (
                          <div style={{ fontSize: 11, color: "#d97706" }}>+ {inr(s.pendingCommission)} pending</div>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div style={styles.card}>
            <h3 style={styles.tableTitle}>Payments to Agent ({data.payments.length})</h3>
            <div style={{ overflowX: "auto", marginTop: 12 }}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thead}>
                    {["Date", "Amount", "Method", "Note", ...(canPay ? ["Action"] : [])].map((h) => <th key={h} style={styles.th}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.payments.length === 0 ? (
                    <tr><td colSpan={canPay ? 5 : 4} style={{ textAlign: "center", padding: 24, color: "#a0aec0" }}>No payments recorded yet</td></tr>
                  ) : data.payments.map((pm) => (
                    <tr key={pm.id} className="table-row">
                      <td style={styles.td}>{fmtDate(pm.paid_date)}</td>
                      <td style={{ ...styles.td, fontWeight: 600 }}>{inr(pm.amount)}</td>
                      <td style={styles.td}>{pm.method || "—"}</td>
                      <td style={{ ...styles.td, whiteSpace: "normal" }}>{pm.note || "—"}</td>
                      {canPay && (
                        <td style={styles.td}>
                          <button style={styles.deleteBtn} onClick={() => removePayment(pm.id)}>Delete</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <div style={styles.footer}>manod tecnologies - V7.0 | Copyright © 2026 All rights reserved.</div>
    </div>
  );
}

// ─── Main List ───────────────────────────────────────────────────
export default function SalesCommissionAgents() {
  const { hasPermission } = usePermissions();
  const [view, setView] = useState("list");
  const [agents, setAgents] = useState([]);
  const [editAgent, setEditAgent] = useState(null);
  const [statementAgent, setStatementAgent] = useState(null);
  const [search, setSearch] = useState("");
  const [show, setShow] = useState("25");
  const [showColMenu, setShowColMenu] = useState(false);
  const [colVisible, setColVisible] = useState({
    Name: true, Email: true, Phone: true, "Commission Type": true,
    "Rate": true, Customers: true, "Sales/Month": true, "Total Earned": true, Paid: true, Balance: true, Status: true, Action: true,
  });
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalAgents: 0,
    activeAgents: 0,
    totalSalesThisMonth: 0,
    averageCommissionRate: 0,
    totalBalance: 0
  });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Load agents and stats on mount
  useEffect(() => {
    fetchAgents();
    fetchStats();
  }, []);

  const fetchAgents = async (searchTerm = search, pageNum = 1) => {
    setLoading(true);
    try {
      const data = await commissionAgentAPI.getAllAgents({
        page: pageNum,
        limit: parseInt(show),
        search: searchTerm
      });
      setAgents(data.agents);
      setPage(data.page);
      setTotalPages(data.pages);
    } catch (err) {
      console.error('Failed to fetch agents:', err);
      alert('Failed to load agents. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const data = await commissionAgentAPI.getDashboardStats();
      setStats(data.stats);
    } catch (err) {
      console.error('Failed to fetch stats:', err);
    }
  };

  const handleSearch = (value) => {
    setSearch(value);
    setPage(1);
    fetchAgents(value, 1);
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this agent?")) {
      try {
        const result = await commissionAgentAPI.deleteAgent(id);
        if (result?.softDeleted) alert(result.message);
        fetchAgents(search, page);
        fetchStats();
      } catch (err) {
        console.error('Failed to delete agent:', err);
        alert('Failed to delete agent. Please try again.');
      }
    }
  };

  if (view === "statement" && statementAgent) {
    return (
      <AgentStatementPage
        agent={statementAgent}
        onBack={() => { setStatementAgent(null); setView("list"); fetchAgents(search, page); fetchStats(); }}
      />
    );
  }

  if (view === "add") {
    return (
      <AgentFormPage
        onBack={() => setView("list")}
        onSave={() => {
          setView("list");
          fetchAgents(search, 1);
          fetchStats();
        }}
        editAgent={null}
        loading={loading}
      />
    );
  }

  if (view === "edit") {
    return (
      <AgentFormPage
        onBack={() => { setEditAgent(null); setView("list"); }}
        onSave={() => {
          setEditAgent(null);
          setView("list");
          fetchAgents(search, page);
          fetchStats();
        }}
        editAgent={editAgent}
        loading={loading}
      />
    );
  }

  const canAdd = hasPermission('Sales Commission', 'Add agent');
  const canEdit = hasPermission('Sales Commission', 'Edit agent');
  const canDelete = hasPermission('Sales Commission', 'Delete agent');

  const cols = [
    { key: "Name", render: (a) => <span style={{ fontWeight: 500 }}>{a.name}</span> },
    { key: "Email", render: (a) => a.email },
    { key: "Phone", render: (a) => a.phone },
    { key: "Commission Type", render: (a) => <span style={{ ...badge, background: a.commission_type === "Percentage" ? "#eff6ff" : "#f0fdf4", color: a.commission_type === "Percentage" ? "#2563eb" : "#15803d" }}>{a.commission_type}</span> },
    { key: "Rate", render: (a) => a.commission_type === "Fixed" ? `₹${a.commission_rate} / invoice` : a.commission_type === "Tiered" ? "2–6% (tiered)" : `${a.commission_rate}%` },
    { key: "Customers", render: (a) => a.customers || 0 },
    { key: "Sales/Month", render: (a) => `₹${(a.salesThisMonth || 0).toLocaleString("en-IN")}` },
    { key: "Total Earned", render: (a) => `₹${(a.totalEarned || 0).toLocaleString("en-IN")}` },
    { key: "Paid", render: (a) => `₹${(a.paid || 0).toLocaleString("en-IN")}` },
    { key: "Balance", render: (a) => <span style={{ fontWeight: 600, color: (a.balance || 0) > 0 ? "#d97706" : "#16a34a" }}>{`₹${(a.balance || 0).toLocaleString("en-IN")}`}</span> },
    {
      key: "Status", render: (a) => (
        <span style={{ ...badge, background: a.status === "Active" ? "#f0fdf4" : a.status === "Inactive" ? "#fef9c3" : "#fef2f2", color: a.status === "Active" ? "#16a34a" : a.status === "Inactive" ? "#a16207" : "#dc2626" }}>
          {a.status}
        </span>
      )
    },
  ];

  return (
    <div style={styles.page}>
      <style>{css}</style>
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>Sales Commission Agents</h1>
          <span style={styles.subtitle}>Manage commission agents & their performance</span>
        </div>
      </div>

      {/* Summary Cards */}
      <div style={summaryGrid}>
       {[
  { label: "Total Agents", value: stats.totalAgents, color: "#4f46e5" },
  { label: "Active Agents", value: stats.activeAgents, color: "#16a34a" },
  { label: "Sales This Month", value: `₹${stats.totalSalesThisMonth.toLocaleString("en-IN")}`, color: "#0891b2" },
  { label: "Balance Payable", value: `₹${(stats.totalBalance || 0).toLocaleString("en-IN")}`, color: "#d97706" },
].map((c) => (
  <div key={c.label} style={{ ...summaryCard, borderLeft: `4px solid ${c.color}` }}>
    <div>
      <div style={{ fontSize: 20, fontWeight: 700, color: c.color }}>{c.value}</div>
      <div style={{ fontSize: 12, color: "#6b7280" }}>{c.label}</div>
    </div>
  </div>
))}
      </div>

      <div style={styles.card}>
        <div style={styles.tableToolbar}>
          <h3 style={styles.tableTitle}>All Agents</h3>
          {canAdd && <button onClick={() => setView("add")} style={styles.addBtn}>+ Add Agent</button>}
        </div>

        {/* Export Buttons */}
        <div style={styles.exportBar}>
          <button onClick={() => exportCSV(agents)} style={styles.exportBtn}>
            <span style={{ ...styles.exportIcon, background: "#16a34a", color: "#fff" }}>CSV</span> Export CSV
          </button>
          <button onClick={() => exportExcel(agents)} style={styles.exportBtn}>
            <span style={{ ...styles.exportIcon, background: "#15803d", color: "#fff" }}>XLS</span> Export Excel
          </button>
          <button onClick={() => printAgents(agents)} style={styles.exportBtn}>
            <span style={{ ...styles.exportIcon, background: "#6b7280", color: "#fff" }}>🖨</span> Print
          </button>
          <div style={{ position: "relative" }}>
            <button onClick={() => setShowColMenu((v) => !v)} style={styles.exportBtn}>
              <span style={{ ...styles.exportIcon, background: "#7c3aed", color: "#fff" }}>⊞</span> Column visibility
            </button>
            {showColMenu && (
              <div style={styles.colMenu}>
                {Object.keys(colVisible).map((col) => (
                  <label key={col} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", cursor: "pointer", fontSize: 13 }}>
                    <input type="checkbox" checked={colVisible[col]} onChange={() => setColVisible((v) => ({ ...v, [col]: !v[col] }))} />
                    {col}
                  </label>
                ))}
              </div>
            )}
          </div>
          <button onClick={() => exportPDF(agents)} style={styles.exportBtn}>
            <span style={{ ...styles.exportIcon, background: "#dc2626", color: "#fff" }}>PDF</span> Export PDF
          </button>
        </div>

        <div style={styles.tableControls}>
          <div style={styles.showEntries}>
            Show&nbsp;
            <select value={show} onChange={(e) => { setShow(e.target.value); setPage(1); }} style={styles.select}>
              {["10", "25", "50", "100"].map((n) => <option key={n}>{n}</option>)}
            </select>
            &nbsp;entries
          </div>
          <input placeholder="Search name, email, region..." value={search} onChange={(e) => handleSearch(e.target.value)} style={{ ...styles.searchInput, width: 240 }} />
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: 32, color: "#a0aec0" }}>Loading agents...</div>
        ) : (
          <>
            <div style={{ overflowX: "auto" }}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thead}>
                    {cols.filter((c) => colVisible[c.key]).map((c) => (
                      <th key={c.key} style={styles.th}>{c.key}</th>
                    ))}
                    {colVisible.Action && <th style={styles.th}>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {agents.length === 0 ? (
                    <tr><td colSpan={10} style={{ textAlign: "center", padding: 32, color: "#a0aec0" }}>No agents found</td></tr>
                  ) : agents.map((agent) => (
                    <tr key={agent.id} className="table-row">
                      {cols.filter((c) => colVisible[c.key]).map((c) => (
                        <td key={c.key} style={styles.td}>{c.render(agent)}</td>
                      ))}
                   {colVisible.Action && (
  <td style={styles.td}>
    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
      <button
        style={styles.iconBtn}
        title="View statement"
        onClick={() => { setStatementAgent(agent); setView("statement"); }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>

      {canEdit && (
        <button
          style={styles.iconBtn}
          title="Edit"
          onClick={() => { setEditAgent(agent); setView("edit"); }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
        </button>
      )}

      {canDelete && (
        <button
          style={styles.iconBtn}
          title="Delete"
          onClick={() => handleDelete(agent.id)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#e53e3e" strokeWidth="2">
            <path d="M3 6h18" />
            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          </svg>
        </button>
      )}
    </div>
  </td>
)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={styles.tableFooter}>
              <span>Showing 1 to {agents.length} of {stats.totalAgents} entries</span>
              <div style={styles.pagination}>
                <button style={styles.pageBtn} onClick={() => { if (page > 1) { setPage(page - 1); fetchAgents(search, page - 1); } }}>Previous</button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).slice(Math.max(0, page - 2), Math.min(totalPages, page + 1)).map((p) => (
                  <button key={p} style={{ ...styles.pageBtn, ...(p === page ? styles.pageBtnActive : {}) }} onClick={() => { setPage(p); fetchAgents(search, p); }}>{p}</button>
                ))}
                <button style={styles.pageBtn} onClick={() => { if (page < totalPages) { setPage(page + 1); fetchAgents(search, page + 1); } }}>Next</button>
              </div>
            </div>
          </>
        )}
      </div>

      <div style={styles.footer}>manod tecnologies - V7.0 | Copyright © 2026 All rights reserved.</div>
    </div>
  );
}

// ─── Styles ──────────────────────────────────────────────────────
const badge = { borderRadius: 12, padding: "2px 10px", fontSize: 12, fontWeight: 600, display: "inline-block" };

const summaryGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16, marginBottom: 20 };
const summaryCard = { background: "#fff", borderRadius: 10, padding: "16px 20px", display: "flex", alignItems: "center", gap: 14, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" };

const styles = {
  page: { fontFamily: "'Segoe UI', sans-serif", background: "#f0f4f1", minHeight: "100vh", padding: "0" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  title: { fontSize: 26, fontWeight: 700, color: "#1a202c", margin: 0 },
  subtitle: { fontSize: 13, color: "#718096" },
  backBtn: { background: "#fff", border: "1px solid #cbd5e0", borderRadius: 6, padding: "8px 16px", cursor: "pointer", fontSize: 13, color: "#4a5568", fontWeight: 500 },
  card: { background: "#fff", borderRadius: 10, padding: 24, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", marginBottom: 20 },
  tableToolbar: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  tableTitle: { fontSize: 16, fontWeight: 600, margin: 0, color: "#2d3748" },
  addBtn: { background: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)", color: "#fff", border: "none", borderRadius: 24, padding: "10px 20px", fontSize: 14, fontWeight: 600, cursor: "pointer", boxShadow: "0 2px 8px rgba(34,197,94,0.35)" },
  exportBar: { display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap", alignItems: "center" },
  exportBtn: { display: "flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #d1d5db", borderRadius: 6, padding: "6px 12px", fontSize: 13, cursor: "pointer", color: "#374151", fontWeight: 500 },
  exportIcon: { borderRadius: 3, padding: "1px 5px", fontSize: 11, fontWeight: 700, lineHeight: "18px" },
  colMenu: { position: "absolute", top: "100%", left: 0, zIndex: 100, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,0.12)", minWidth: 200, padding: "4px 0" },
  tableControls: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 10 },
  showEntries: { fontSize: 13, color: "#4a5568", display: "flex", alignItems: "center" },
  select: { border: "1px solid #cbd5e0", borderRadius: 4, padding: "2px 6px", fontSize: 13 },
  searchInput: { border: "1px solid #cbd5e0", borderRadius: 6, padding: "6px 12px", fontSize: 13, width: 200 },
  table: { width: "100%", borderCollapse: "collapse" },
  thead: { background: "#f7fafc" },
  th: { textAlign: "left", padding: "10px 14px", fontSize: 13, fontWeight: 600, color: "#4a5568", borderBottom: "1px solid #e2e8f0", whiteSpace: "nowrap" },
  td: { padding: "12px 14px", fontSize: 13, color: "#2d3748", borderBottom: "1px solid #f0f4f1", whiteSpace: "nowrap" },
  tableFooter: { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, fontSize: 13, color: "#718096", flexWrap: "wrap", gap: 10 },
  pagination: { display: "flex", gap: 4 },
  pageBtn: { border: "1px solid #cbd5e0", background: "#fff", borderRadius: 4, padding: "5px 12px", cursor: "pointer", fontSize: 13, color: "#4a5568" },
  pageBtnActive: { background: "#4f46e5", color: "#fff", border: "1px solid #4f46e5" },
  editBtn: { background: "#fff", border: "1px solid #a0aec0", borderRadius: 5, padding: "5px 12px", fontSize: 12, cursor: "pointer", color: "#4a5568", fontWeight: 500 },
deleteBtn: { background: "#fff", border: "1px solid #fc8181", borderRadius: 5, padding: "5px 12px", fontSize: 12, cursor: "pointer", color: "#e53e3e", fontWeight: 500 },
iconBtn: { background: "transparent", border: "none", padding: 4, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" },
  formActions: { display: "flex", gap: 12, marginTop: 32, paddingTop: 20, borderTop: "1px solid #e2e8f0" },
  saveBtn: { background: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)", color: "#fff", border: "none", borderRadius: 6, padding: "10px 28px", fontSize: 14, fontWeight: 600, cursor: "pointer", boxShadow: "0 2px 8px rgba(34,197,94,0.35)" },
  cancelBtn: { background: "#fff", color: "#4a5568", border: "1px solid #cbd5e0", borderRadius: 6, padding: "10px 24px", fontSize: 14, cursor: "pointer" },
  footer: { textAlign: "center", fontSize: 12, color: "#a0aec0", padding: "16px 0" },
};

const fStyles = {
  sectionTitle: { fontSize: 14, fontWeight: 700, color: "#374151", margin: "0 0 16px", padding: "0 0 8px", borderBottom: "1px solid #e5e7eb" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 },
  fieldWrap: { display: "flex", flexDirection: "column", gap: 6 },
  label: { fontSize: 13, fontWeight: 600, color: "#374151" },
  input: { border: "1px solid #d1d5db", borderRadius: 6, padding: "8px 12px", fontSize: 14, outline: "none", background: "#fff", width: "100%", boxSizing: "border-box" },
};

const css = `
  .table-row:hover td { background: #f7fafc; }
  input:focus, select:focus, textarea:focus { border-color: #4f46e5 !important; box-shadow: 0 0 0 2px rgba(79,70,229,0.1); }
`;