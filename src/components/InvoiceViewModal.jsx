// src/components/InvoiceViewModal.jsx
import { useEffect, useRef, useState } from "react";
import { useBusiness } from "../context/BusinessContext";

const GREEN = "#1a6b3f";
const fmt = (n) =>
  Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d) => {
  if (!d) return "—";
  const x = new Date(d);
  if (isNaN(x)) return "—";
  return `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`;
};
const STATUS = {
  Paid: { bg: "#dcfce7", color: "#166534" },
  Partial: { bg: "#fef9c3", color: "#854d0e" },
  Unpaid: { bg: "#fee2e2", color: "#991b1b" },
};

// ── Amount in words (Indian system: thousand / lakh / crore) ──────────────
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const below100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""));
const below1000 = (n) =>
  n >= 100 ? ONES[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + below100(n % 100) : "") : below100(n);
const wholeToWords = (n) => {
  if (n === 0) return "Zero";
  const parts = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(below1000(crore) + " Crore");
  if (lakh) parts.push(below100(lakh) + " Lakh");
  if (thousand) parts.push(below100(thousand) + " Thousand");
  if (n) parts.push(below1000(n));
  return parts.join(" ");
};
const amountInWords = (amount) => {
  const v = Math.round((Number(amount) || 0) * 100);
  const rupees = Math.floor(v / 100);
  const paise = v % 100;
  let s = "Rupees " + wholeToWords(rupees);
  if (paise) s += " and " + below100(paise) + " Paise";
  return s + " Only";
};

const norm = (s) => String(s || "").trim().toLowerCase();

export default function InvoiceViewModal({ invoice, onClose, onEmail, onLoadDetail }) {
  const { business } = useBusiness();
  const sheetRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [detail, setDetail] = useState(null);

  // The list API does not carry GST print data (seller/buyer GSTIN, state, HSN).
  // If the parent gives us onLoadDetail, fetch the full invoice once.
  useEffect(() => {
    let alive = true;
    setDetail(null);
    if (invoice && !invoice.gst && onLoadDetail) {
      Promise.resolve(onLoadDetail(invoice))
        .then((d) => { if (alive && d && d.id) setDetail(d); })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [invoice?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!invoice) return null;

  const inv = detail ? { ...invoice, ...detail } : invoice;
  const b = business || {};
  const g = inv.gst || {};
  const items = Array.isArray(inv.items) ? inv.items : [];
  const total = Number(inv.grandTotal || 0);
  const paid = Number(inv.paidAmount || 0);
  const balance = Math.max(total - paid, 0);
  const status = inv.paymentStatus || "Unpaid";
  const st = STATUS[status] || STATUS.Unpaid;
  // globalDiscount is stored as a PERCENTAGE, so convert it to rupees here.
  // Subtotal / item discount are derived from the line items so they are right
  // even when the stored header values are 0 (older invoices).
  const gPct = Number(inv.globalDiscount || 0);
  const lineGross = (i) => Number(i.qty || 0) * Number(i.unitPrice || 0);
  const subtotalCalc = items.length ? items.reduce((a, i) => a + lineGross(i), 0) : Number(inv.subtotal || 0);
  const itemDiscCalc = items.length ? items.reduce((a, i) => a + lineGross(i) * (Number(i.discount || 0) / 100), 0) : Number(inv.itemDiscountAmt || 0);
  const globalDiscAmt = (subtotalCalc - itemDiscCalc) * (gPct / 100);
  const discount = itemDiscCalc + globalDiscAmt;
  const addressLine = [b.address, b.city, b.state, b.postal_code].filter(Boolean).join(", ");

  // ── GST identity ───────────────────────────────────────────────────────
  const sellerGstin = g.sellerGstin || b.tax_id || "";
  const sellerState = g.sellerState || b.state || "";
  const buyerGstin = g.buyerGstin || "";
  const buyerState = g.buyerState || "";
  const placeOfSupply = buyerState || sellerState || "—";
  const isInterState =
    typeof g.isInterState === "boolean" && (g.buyerState || g.sellerState)
      ? g.isInterState
      : !!buyerState && !!sellerState && norm(buyerState) !== norm(sellerState);

  // ── Per-line GST (use stored split; fall back for older invoices) ─────
  const rows = items.map((i) => {
    const rate = Number(i.tax || 0);
    let cgst = Number(i.cgstAmt || 0);
    let sgst = Number(i.sgstAmt || 0);
    let igst = Number(i.igstAmt || 0);
    let taxable;
    if (cgst + sgst + igst > 0 && rate > 0) {
      taxable = lineGross(i) * (1 - Number(i.discount || 0) / 100) * (1 - gPct / 100);
    } else {
      taxable = Number(i.lineTotal || 0) / (1 + rate / 100);
      const t = +(taxable * (rate / 100)).toFixed(2);
      if (isInterState) { igst = t; cgst = 0; sgst = 0; }
      else { cgst = +(t / 2).toFixed(2); sgst = +(t / 2).toFixed(2); igst = 0; }
    }
    return { ...i, rate, taxable, cgst, sgst, igst };
  });
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const totTaxable = sum("taxable");
  const totCgst = sum("cgst");
  const totSgst = sum("sgst");
  const totIgst = sum("igst");
  const totTax = totCgst + totSgst + totIgst;

  // Document title: Tax Invoice (registered seller charging GST),
  // Bill of Supply (registered seller, no tax charged), else plain Invoice.
  const docTitle = sellerGstin ? (totTax > 0 ? "TAX INVOICE" : "BILL OF SUPPLY") : "INVOICE";

  const handlePrint = () => {
    const w = window.open("", "_blank", "width=900,height=1000");
    if (!w) { setMsg({ ok: false, text: "Please allow pop-ups to print / save PDF." }); return; }
    w.document.write(
      `<html><head><title>${inv.invoiceNo || "Invoice"}</title>
       <style>body{margin:0;font-family:Inter,'Segoe UI',Arial,sans-serif}@page{size:A4;margin:12mm}</style>
       </head><body>${sheetRef.current.outerHTML}</body></html>`
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 400); // choose "Save as PDF" as the destination to download
  };

  const handleEmail = async () => {
    if (!onEmail) return;
    setBusy(true); setMsg(null);
    try {
      const r = await onEmail(inv);
      setMsg({ ok: !!r?.ok, text: r?.message || (r?.ok ? "Invoice emailed to customer." : "Could not send email.") });
    } catch (e) {
      setMsg({ ok: false, text: e.message || "Could not send email." });
    } finally { setBusy(false); }
  };

  const th = { padding: "8px 6px", textAlign: "left", background: GREEN, color: "#fff", fontSize: 11 };
  const thr = { ...th, textAlign: "right" };
  const td = { padding: "8px 6px", borderBottom: "1px solid #e5e7eb", fontSize: 12 };
  const tr = { ...td, textAlign: "right" };
  const totRow = (label, value, strong, color) => (
    <tr key={label}>
      <td style={{ padding: "5px 8px", color: "#6b7280", fontWeight: strong ? 700 : 400 }}>{label}</td>
      <td style={{ padding: "5px 8px", textAlign: "right", fontWeight: strong ? 700 : 500, color: color || "#111827" }}>{value}</td>
    </tr>
  );
  const taxCell = (amt, rate) => (
    <td style={tr}>
      {amt > 0 ? fmt(amt) : "—"}
      {rate > 0 && <div style={{ fontSize: 10, color: "#6b7280" }}>@{rate}%</div>}
    </td>
  );
  const colSpan = isInterState ? 8 : 9;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "#f1f5f9", borderRadius: 12, width: "min(900px,100%)", maxHeight: "94vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* toolbar */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", background: "#fff", borderBottom: "1px solid #e2e8f0" }}>
          <strong style={{ flex: 1, fontSize: 15 }}>Invoice {inv.invoiceNo}</strong>
          {msg && <span style={{ fontSize: 12, color: msg.ok ? "#166534" : "#dc2626" }}>{msg.text}</span>}
          <button onClick={handlePrint} style={{ padding: "7px 14px", borderRadius: 8, border: `1px solid ${GREEN}`, background: "#fff", color: GREEN, fontWeight: 600, cursor: "pointer" }}>Print / PDF</button>
          {onEmail && (
            <button onClick={handleEmail} disabled={busy} style={{ padding: "7px 14px", borderRadius: 8, border: "none", background: GREEN, color: "#fff", fontWeight: 600, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>
              {busy ? "Sending..." : "Email to Customer"}
            </button>
          )}
          <button onClick={onClose} style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid #e2e8f0", background: "#fff", cursor: "pointer" }}>✕</button>
        </div>

        {/* invoice sheet */}
        <div style={{ overflowY: "auto", padding: 16 }}>
          <div ref={sheetRef} style={{ background: "#fff", padding: 32, fontFamily: "Inter,'Segoe UI',Arial,sans-serif", color: "#111827" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 16, borderBottom: `3px solid ${GREEN}`, paddingBottom: 16 }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                {b.logo_url && <img src={b.logo_url} alt="logo" style={{ height: 56, maxWidth: 120, objectFit: "contain" }} />}
                <div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: GREEN }}>{b.business_name || "Your Company"}</div>
                  {addressLine && <div style={{ fontSize: 12, color: "#4b5563" }}>{addressLine}</div>}
                  <div style={{ fontSize: 12, color: "#4b5563" }}>
                    {[b.phone && `Ph: ${b.phone}`, b.email].filter(Boolean).join("  |  ")}
                  </div>
                  {sellerGstin && <div style={{ fontSize: 12, color: "#4b5563" }}>GSTIN: <b>{sellerGstin}</b></div>}
                  {sellerState && <div style={{ fontSize: 12, color: "#4b5563" }}>State: {sellerState}</div>}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 1 }}>{docTitle}</div>
                <div style={{ fontSize: 13 }}># {inv.invoiceNo}</div>
                <span style={{ display: "inline-block", marginTop: 6, padding: "3px 12px", borderRadius: 12, fontSize: 12, fontWeight: 700, background: st.bg, color: st.color }}>{status}</span>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", margin: "18px 0", fontSize: 13, gap: 16 }}>
              <div>
                <div style={{ color: "#6b7280", fontSize: 11, textTransform: "uppercase" }}>Bill To</div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{inv.customer || "Walk-In Customer"}</div>
                {g.buyerAddress && <div style={{ color: "#4b5563", fontSize: 12 }}>{g.buyerAddress}</div>}
                <div style={{ color: "#4b5563", fontSize: 12 }}>
                  {buyerGstin ? <>GSTIN: <b>{buyerGstin}</b></> : "GSTIN: Unregistered / Consumer"}
                </div>
                {inv.customerType && <div style={{ color: "#4b5563", fontSize: 12 }}>{inv.customerType}</div>}
              </div>
              <div style={{ textAlign: "right" }}>
                <div>Invoice Date: <b>{fmtDate(inv.invoiceDate || inv.date)}</b></div>
                <div>Due Date: <b>{fmtDate(inv.dueDate)}</b></div>
                <div>Place of Supply: <b>{placeOfSupply}</b></div>
                <div>Reverse Charge: <b>No</b></div>
                {inv.paymentMethod && <div>Method: <b>{inv.paymentMethod}</b></div>}
              </div>
            </div>

            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={th}>#</th>
                  <th style={th}>Item / HSN</th>
                  <th style={thr}>Qty</th>
                  <th style={thr}>Rate</th>
                  <th style={thr}>Disc %</th>
                  <th style={thr}>Taxable</th>
                  {isInterState ? (
                    <th style={thr}>IGST</th>
                  ) : (
                    <>
                      <th style={thr}>CGST</th>
                      <th style={thr}>SGST</th>
                    </>
                  )}
                  <th style={thr}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={colSpan} style={{ ...td, textAlign: "center", color: "#9ca3af" }}>No items</td></tr>
                ) : rows.map((i, idx) => (
                  <tr key={i.id || idx}>
                    <td style={td}>{idx + 1}</td>
                    <td style={td}>
                      {i.product || i.name || "—"}
                      <div style={{ fontSize: 10, color: "#6b7280" }}>HSN/SAC: {i.hsnCode || "—"}</div>
                    </td>
                    <td style={tr}>{i.qty}</td>
                    <td style={tr}>{fmt(i.unitPrice)}</td>
                    <td style={tr}>{Number(i.discount || 0)}</td>
                    <td style={tr}>{fmt(i.taxable)}</td>
                    {isInterState ? (
                      taxCell(i.igst, i.rate)
                    ) : (
                      <>
                        {taxCell(i.cgst, i.rate / 2)}
                        {taxCell(i.sgst, i.rate / 2)}
                      </>
                    )}
                    <td style={tr}>{fmt(i.taxable * (1 + i.rate / 100))}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 16, gap: 24 }}>
              <div style={{ fontSize: 12, color: "#4b5563", flex: 1 }}>
                <div style={{ marginBottom: 8 }}>
                  <b>Amount in words:</b>
                  <div>{amountInWords(total)}</div>
                </div>
                {inv.notes && (<><b>Notes:</b><div>{inv.notes}</div></>)}
              </div>
              <table style={{ width: 300, borderCollapse: "collapse" }}>
                <tbody>
                  {totRow("Subtotal", `Rs. ${fmt(subtotalCalc)}`)}
                  {discount > 0 && totRow("Discount", `- Rs. ${fmt(discount)}`)}
                  {totRow("Taxable Value", `Rs. ${fmt(totTaxable)}`)}
                  {isInterState
                    ? totRow("IGST", `Rs. ${fmt(totIgst)}`)
                    : [totRow("CGST", `Rs. ${fmt(totCgst)}`), totRow("SGST", `Rs. ${fmt(totSgst)}`)]}
                  {totRow("Total Tax", `Rs. ${fmt(totTax)}`)}
                  {Number(inv.shippingAmt) > 0 && totRow("Shipping", `Rs. ${fmt(inv.shippingAmt)}`)}
                  {totRow("Grand Total", `Rs. ${fmt(total)}`, true)}
                  {totRow("Amount Paid", `Rs. ${fmt(paid)}`)}
                  {totRow("Balance Due", `Rs. ${fmt(balance)}`, true, balance > 0 ? "#dc2626" : "#166534")}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: 28, paddingTop: 12, borderTop: "1px solid #e5e7eb", fontSize: 11, color: "#6b7280", textAlign: "center" }}>
              Thank you for your business. This is a computer-generated invoice.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}