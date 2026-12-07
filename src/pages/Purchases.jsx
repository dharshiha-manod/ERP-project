/**
 * src/pages/Purchases.jsx
 * UI matches Stock Adjustments page style
 */
import { useState, useEffect, useCallback, useRef, Fragment } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import * as settingsAPI from "../api/settingsAPI";
import PackQtyHelper from "../components/PackQtyHelper";

const BASE_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : "http://localhost:5000/api";
const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("manod_token") || ""}`,
});
const apiFetch = async (method, path, body = null) => {
  const opts = { method, headers: authHeaders() };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE_URL}${path}`, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  return data;
};

function Toast({ message, type, onClose }) {
  const colors = { success:"#16a34a", error:"#dc2626", info:"#2563eb" };
  return (
    <div style={{position:"fixed",top:24,right:24,zIndex:9999,background:"#fff",borderRadius:10,padding:"14px 20px",boxShadow:"0 8px 32px rgba(0,0,0,0.15)",borderLeft:`5px solid ${colors[type]||"#16a34a"}`,display:"flex",alignItems:"center",gap:12,minWidth:280,animation:"slideIn .25s ease"}}>
      <style>{`@keyframes slideIn{from{transform:translateX(60px);opacity:0}to{transform:none;opacity:1}}`}</style>
      <span style={{fontSize:14,color:"#111",flex:1,fontWeight:500}}>{message}</span>
      <button onClick={onClose} style={{background:"none",border:"none",fontSize:18,cursor:"pointer",color:"#9ca3af"}}>×</button>
    </div>
  );
}
function useToast() {
  const [toast,setToast]=useState(null);
  const showToast=(msg,type="success")=>{setToast({message:msg,type});setTimeout(()=>setToast(null),3500);};
  const ToastEl=toast?<Toast message={toast.message} type={toast.type} onClose={()=>setToast(null)}/>:null;
  return {showToast,ToastEl};
}

const fmtDate=d=>d?new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—";
const fmtINR=n=>`₹${parseFloat(n||0).toLocaleString("en-IN",{minimumFractionDigits:2})}`;

const PSC={Received:{bg:"#dcfce7",color:"#15803d",border:"#86efac"},Ordered:{bg:"#dbeafe",color:"#1d4ed8",border:"#93c5fd"},Pending:{bg:"#fef9c3",color:"#a16207",border:"#fde047"},Cancelled:{bg:"#fee2e2",color:"#b91c1c",border:"#fca5a5"}};
const PYC={Paid:{bg:"#dcfce7",color:"#15803d",border:"#86efac"},Due:{bg:"#fee2e2",color:"#b91c1c",border:"#fca5a5"},Partial:{bg:"#ffedd5",color:"#c2410c",border:"#fed7aa"}};

function Badge({label,cm}){const c=(cm||{})[label]||{bg:"#f3f4f6",color:"#374151",border:"#d1d5db"};return <span style={{background:c.bg,color:c.color,border:`1px solid ${c.border}`,borderRadius:20,padding:"3px 10px",fontSize:12,fontWeight:600,whiteSpace:"nowrap"}}>{label||"—"}</span>;}
const Spinner=()=>(<div style={{display:"flex",justifyContent:"center",padding:60}}><div style={{width:36,height:36,border:"3px solid #e5e7eb",borderTopColor:"#16a34a",borderRadius:"50%",animation:"spin .7s linear infinite"}}/><style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style></div>);

function ConfirmModal({message,onConfirm,onCancel}){return(<div style={OVR} onClick={onCancel}><div style={{background:"#fff",borderRadius:12,padding:28,maxWidth:360,width:"90%",textAlign:"center",boxShadow:"0 20px 60px #0002"}} onClick={e=>e.stopPropagation()}><div style={{fontSize:44,marginBottom:8}}>🗑️</div><h3 style={{margin:"0 0 8px",fontSize:17,fontWeight:700}}>Confirm Delete</h3><p style={{fontSize:14,color:"#6b7280",margin:"0 0 20px"}}>{message}</p><div style={{display:"flex",gap:10,justifyContent:"center"}}><button onClick={onCancel} style={BG}>Cancel</button><button onClick={onConfirm} style={{...BG,background:"#dc2626",color:"#fff",borderColor:"#dc2626"}}>Delete</button></div></div></div>);}

const PMTS=["Cash","Card","Bank Transfer","Cheque","UPI"];
const PSTS=["Ordered","Received","Pending","Cancelled"];
// Locations and Tax Rates are no longer hardcoded here — PurchaseForm
// fetches them live from settingsAPI (Business Locations / Tax Rates).
// ── ICON SVGs ──────────────────────────────────────────────────────────────
const IconEye=()=><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>;
const IconEdit=()=><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>;
const IconDel=()=><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>;
const IconMail=()=><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22 6 12 13 2 6"/></svg>;

// ══════════════════════════════════════════════════════════════════════════
// PURCHASE FORM
// ══════════════════════════════════════════════════════════════════════════
// ── Helpers for the purchase form ─────────────────────────────────────────
const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const calcLine = (it) => {
  const qty = num(it.qty), cost = num(it.unitCost);
  const disc = Math.min(100, Math.max(0, num(it.discPct)));
  const net = cost * (1 - disc / 100);
  return {
    net: round2(net),
    lineTotal: round2(qty * net),
    sellingPrice: round2(net * (1 + num(it.marginPct) / 100)),
  };
};

const fieldWrap = { display: "flex", flexDirection: "column", gap: 5 };
const cardHead = { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, paddingBottom: 12, borderBottom: "1px solid #f3f4f6" };
const cardTitle = { fontSize: 15, fontWeight: 700, color: "#111827", margin: 0 };
const cardSub = { fontSize: 12, color: "#9ca3af", marginTop: 2 };
const th = { padding: "10px 10px", textAlign: "left", fontWeight: 700, color: "#374151", fontSize: 11, letterSpacing: 0.4, textTransform: "uppercase", whiteSpace: "nowrap", background: "#f9fafb", borderBottom: "1px solid #e5e7eb" };
const cellInp = {
  border: "1px solid #d1d5db",
  borderRadius: 8,
  padding: "7px 9px",
  fontSize: 13,
  width: "100%",
  boxSizing: "border-box",
  color: "#374151",
  outline: "none",
  background: "#fff",
  textAlign: "right",
};
const errBorder = { border: "1px solid #ef4444" };

function PurchaseForm({ onSubmit, onCancel, editData = null }) {
  const { showToast, ToastEl } = useToast();
  const isEdit = !!editData;
  const today = new Date().toISOString().slice(0, 10);
  const keySeq = useRef(0);
  const newKey = () => ++keySeq.current;

  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);          // show validation hints after first submit click
  const [suppliers, setSuppliers] = useState([]);
  const [supSearch, setSupSearch] = useState("");
  const [showSupDrop, setShowSupDrop] = useState(false);
  const [selSup, setSelSup] = useState(null);
  const [prodSearch, setProdSearch] = useState("");
  const [prodSugg, setProdSugg] = useState([]);
  const [showProdDrop, setShowProdDrop] = useState(false);
  const [searchingProd, setSearchingProd] = useState(false);
  const [items, setItems] = useState([]);
  const [locations, setLocations] = useState([]);
  const [taxRates, setTaxRates] = useState([]);
  const [form, setForm] = useState({
    refNo: "", invoiceNo: "", purchDate: today, location: "", purchStatus: "Ordered", payTerm: "",
    taxLabel: "None", discType: "None", discAmt: "0", shipping: "0",
    payMethod: "Cash", payAmt: "0", payNote: "", notes: "",
  });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // ── Load suppliers, locations, tax rates ────────────────────────────────
  useEffect(() => {
    fetch(`${BASE_URL}/contacts?contactType=Suppliers&limit=500`, { headers: authHeaders() })
      .then((r) => r.json())
      .then((d) => setSuppliers((d.contacts || []).map((c) => ({
        id: c.id,
        name: (c.name || c.business_name || c.first_name || "").trim() || `#${c.id}`,
        mobile: c.mobile || "",
      })).filter((s) => s.name)))
      .catch(() => {});
    settingsAPI.getLocations().then((res) => { if (res.success && Array.isArray(res.data)) setLocations(res.data); }).catch(() => {});
    settingsAPI.getTaxRates().then((res) => { if (res.success && Array.isArray(res.data)) setTaxRates(res.data); }).catch(() => {});
  }, []);

  const locationNames = locations.map((l) => l.location_name).filter(Boolean);
  // Key = tax name; if the same name is used by more than one rate, key = "Name (rate%)" so none get lost
  const taxKey = (t) => (taxRates.filter((x) => x.tax_name === t.tax_name).length > 1 ? `${t.tax_name} (${Number(t.rate) || 0}%)` : t.tax_name);
  const taxMap = taxRates.reduce((m, t) => { m[taxKey(t)] = Number(t.rate) || 0; return m; }, { None: 0 }); // key → percent
  const taxText = (k) => (k === "None" || k.endsWith("%)") ? k : `${k} (${taxMap[k]}%)`);

  // Default location for a new purchase
  useEffect(() => {
    if (!isEdit && !form.location && locationNames.length > 0) set("location", locationNames[0]);
  }, [locations]); // eslint-disable-line

  // ── Edit mode: pre-fill ─────────────────────────────────────────────────
  useEffect(() => {
    if (!editData) return;
    setForm({
      refNo: editData.reference_no || "", invoiceNo: editData.invoice_no || "",
      purchDate: editData.purchase_date ? String(editData.purchase_date).slice(0, 10) : today,
      location: editData.location || "", purchStatus: editData.purchase_status || "Ordered",
      payTerm: editData.pay_term || "", taxLabel: editData.tax_label || "None",
      discType: "Fixed", discAmt: String(editData.discount_amount || 0),
      shipping: String(editData.shipping_charges || 0),
      payMethod: editData.payment_method || "Cash", payAmt: String(editData.amount_paid || 0),
      payNote: editData.payment_note || "", notes: editData.notes || "",
    });
    if (editData.supplier_name) {
      setSupSearch(editData.supplier_name);
      setSelSup({ id: editData.supplier_id, name: editData.supplier_name });
    }
    if (Array.isArray(editData.items)) {
      setItems(editData.items.map((i) => ({
        key: newKey(), id: i.product_id || null, name: i.product_name || i.name || "", sku: i.product_sku || i.sku || "",
        qty: String(parseFloat(i.quantity) || 1), unitCost: String(parseFloat(i.unit_cost) || 0),
        discPct: String(parseFloat(i.discount_pct) || 0), marginPct: String(parseFloat(i.margin_pct) || 0),
        isCapital: false, assetCategory: "", usefulLife: "5",
      })));
    }
  }, [editData]); // eslint-disable-line

  // ── Product search / add ────────────────────────────────────────────────
  const fetchProds = async (q) => {
    setSearchingProd(true);
    try { const d = await apiFetch("GET", `/purchases/products/search?q=${encodeURIComponent(q)}`); setProdSugg(d.products || []); }
    catch { setProdSugg([]); }
    finally { setSearchingProd(false); }
  };
  const onProdFocus = () => { if (prodSugg.length === 0) fetchProds(""); setShowProdDrop(true); };
  const onProdChange = (v) => { setProdSearch(v); setShowProdDrop(true); fetchProds(v); };

  const addProduct = (p) => {
    const cost = num(p.default_price ?? p.unit_purchase_price ?? p.purchase_price);
    setItems((prev) => {
      // Same product already in the list → just bump the quantity
      const idx = p.id ? prev.findIndex((x) => x.id === p.id) : -1;
      if (idx >= 0) {
        const arr = [...prev];
        arr[idx] = { ...arr[idx], qty: String(num(arr[idx].qty) + 1) };
        return arr;
      }
      return [...prev, { key: newKey(), id: p.id || null, cf: p.custom_fields || null, name: p.name, sku: p.sku || "", qty: "1", unitCost: String(cost), discPct: "0", marginPct: "0", isCapital: false, assetCategory: "", usefulLife: "5" }];
    });
    // Auto-pick the product's default supplier if none chosen yet
    if (!selSup && p.default_supplier_id) {
      const match = suppliers.find((s) => s.id === p.default_supplier_id);
      setSelSup(match || { id: p.default_supplier_id, name: p.default_supplier_name || "" });
      setSupSearch(match?.name || p.default_supplier_name || "");
    }
    setProdSearch(""); setShowProdDrop(false);
  };
  const addManual = () => {
    const name = prodSearch.trim();
    if (!name) return;
    setItems((prev) => [...prev, { key: newKey(), id: null, name, sku: "", qty: "1", unitCost: "0", discPct: "0", marginPct: "0", isCapital: false, assetCategory: "", usefulLife: "5" }]);
    setProdSearch(""); setShowProdDrop(false);
  };
  const updItem = (key, field, val) => setItems((prev) => prev.map((it) => (it.key === key ? { ...it, [field]: val } : it)));
  const delItem = (key) => setItems((prev) => prev.filter((it) => it.key !== key));

  // ── Totals ──────────────────────────────────────────────────────────────
  const lines = items.map((it) => calcLine(it));
  const sub = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  const discInput = num(form.discAmt);
  const discVal = round2(form.discType === "Percentage" ? sub * Math.min(100, discInput) / 100 : form.discType === "Fixed" ? Math.min(discInput, sub) : 0);
  const taxPct = taxMap[form.taxLabel] || 0;
  const tax = round2((sub - discVal) * taxPct / 100);
  const ship = num(form.shipping);
  const grand = round2(sub - discVal + tax + ship);
  const paid = num(form.payAmt);
  const retTotal    = num(editData?.return_total);      // returns against this PO
  const retRefunded = num(editData?.return_refunded);   // cash refunded by supplier
  const balance    = round2(grand - retTotal - (paid - retRefunded));
  const due        = Math.max(0, balance);
  const supplierOwes = Math.max(0, -balance);
  const payStatus = paid >= grand && grand > 0 ? "Paid" : paid > 0 ? "Partial" : "Due";
  const payColor = payStatus === "Paid" ? "#15803d" : payStatus === "Partial" ? "#c2410c" : "#b91c1c";

  // ── Submit ──────────────────────────────────────────────────────────────
  const submit = async () => {
    setTried(true);
    if (!selSup) return showToast("Please select a supplier", "error");
    if (!form.location) return showToast("Please select a business location", "error");
    if (items.length === 0) return showToast("Please add at least one product", "error");
    const bad = items.findIndex((it) => num(it.qty) <= 0);
    if (bad >= 0) return showToast(`Row ${bad + 1}: quantity must be greater than 0`, "error");
    const badCost = items.findIndex((it) => num(it.unitCost) < 0);
    if (badCost >= 0) return showToast(`Row ${badCost + 1}: unit cost cannot be negative`, "error");
    if (grand <= 0 && form.purchStatus !== "Cancelled") return showToast("Net total must be greater than 0", "error");
    if (paid > grand + 0.005) return showToast("Amount paid cannot be more than the net total", "error");

    setSaving(true);
    try {
      const body = {
        supplier_id: selSup.id, supplier_name: selSup.name, location: form.location,
        reference_no: form.refNo || null, invoice_no: form.invoiceNo || null,
        purchase_date: form.purchDate || today,
        purchase_status: form.purchStatus, pay_term: form.payTerm || null,
        tax_label: form.taxLabel, tax_rate: taxPct,
        discount_type: form.discType, discount_amount: form.discType === "Percentage" ? discInput : discVal,
        shipping_charges: ship, subtotal: sub, tax_amount: tax, grand_total: grand,
        amount_paid: paid, payment_amount: paid, payment_due: due, payment_status: payStatus,
        payment_method: form.payMethod, payment_note: form.payNote || null,
        notes: form.notes || null,
        items: items.map((it, i) => ({
          product_id: it.id, product_name: it.name, product_sku: it.sku || null,
          quantity: num(it.qty), unit_cost: num(it.unitCost), discount_pct: Math.min(100, Math.max(0, num(it.discPct))),
          line_total: lines[i].lineTotal, margin_pct: num(it.marginPct), selling_price: lines[i].sellingPrice,
          is_capital_item: !!it.isCapital, asset_category: it.assetCategory || null, useful_life_yrs: num(it.usefulLife) || null,
        })),
      };
      if (isEdit) { await apiFetch("PUT", `/purchases/${editData.id}`, body); showToast("Purchase updated!", "success"); }
      else { await apiFetch("POST", "/purchases", body); showToast("Purchase created!", "success"); }
      setTimeout(() => onSubmit(), 900);
    } catch (err) {
      showToast(err.message || "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  };

  const filteredSup = suppliers.filter((s) => !supSearch || s.name.toLowerCase().includes(supSearch.toLowerCase())).slice(0, 10);
  const filteredProd = prodSugg.filter((p) => !prodSearch || p.name?.toLowerCase().includes(prodSearch.toLowerCase()) || p.sku?.toLowerCase().includes(prodSearch.toLowerCase()));
  const sumRow = { display: "flex", justifyContent: "space-between", fontSize: 13, color: "#4b5563", padding: "5px 0" };

  return (
    <div style={{ fontFamily: "'Segoe UI',-apple-system,sans-serif", width: "100%" }}>
      {ToastEl}

      {/* Page header */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
        <button onClick={onCancel} style={BG}>← Back</button>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: "#111827" }}>{isEdit ? "Edit" : "Add"} Purchase</h2>
          <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>Home / Purchases / {isEdit ? "Edit" : "Add"}</div>
        </div>
      </div>

      {/* 1. Purchase information */}
      <div style={FC}>
        <div style={cardHead}><div><h3 style={cardTitle}>Purchase Information</h3><div style={cardSub}>Supplier, location and status of this purchase order</div></div></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16 }}>
          <div style={fieldWrap}>
            <label style={LB}>Supplier *</label>
            <div style={{ position: "relative" }}>
              <input value={supSearch} placeholder="Search supplier…" autoComplete="off"
                onChange={(e) => { setSupSearch(e.target.value); setShowSupDrop(true); if (selSup) setSelSup(null); }}
                onFocus={() => setShowSupDrop(true)} onBlur={() => setTimeout(() => setShowSupDrop(false), 150)}
                style={{ ...INP, ...(tried && !selSup ? errBorder : {}) }} />
              {showSupDrop && (
                <div style={DD}>
                  {filteredSup.map((s) => (
                    <div key={s.id} style={DI} onMouseDown={() => { setSelSup(s); setSupSearch(s.name); setShowSupDrop(false); }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#f0fdf4")} onMouseLeave={(e) => (e.currentTarget.style.background = "#fff")}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{s.name}</div>
                      {s.mobile && <div style={{ fontSize: 11, color: "#9ca3af" }}>{s.mobile}</div>}
                    </div>
                  ))}
                  {filteredSup.length === 0 && <div style={{ padding: 12, color: "#9ca3af", fontSize: 13, textAlign: "center" }}>No suppliers found</div>}
                </div>
              )}
            </div>
            {selSup && <div style={{ fontSize: 11, color: "#16a34a", fontWeight: 600 }}>✓ {selSup.name}</div>}
          </div>
          <div style={fieldWrap}><label style={LB}>Reference No</label><input value={form.refNo} onChange={(e) => set("refNo", e.target.value)} style={INP} placeholder="Auto-generated" /></div>
          <div style={fieldWrap}><label style={LB}>Supplier Invoice No</label><input value={form.invoiceNo} onChange={(e) => set("invoiceNo", e.target.value)} style={INP} placeholder="Optional" /></div>
          <div style={fieldWrap}><label style={LB}>Purchase Date *</label><input type="date" value={form.purchDate} max={today} onChange={(e) => set("purchDate", e.target.value)} style={INP} /></div>

          <div style={fieldWrap}>
            <label style={LB}>Business Location *</label>
            <select value={form.location} onChange={(e) => set("location", e.target.value)} style={{ ...INP, ...(tried && !form.location ? errBorder : {}) }}>
              <option value="">{locationNames.length === 0 ? "Loading…" : "Please select"}</option>
              {locationNames.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
          <div style={fieldWrap}>
            <label style={LB}>Purchase Status *</label>
            <select value={form.purchStatus} onChange={(e) => set("purchStatus", e.target.value)} style={INP}>{PSTS.map((s) => <option key={s}>{s}</option>)}</select>
          </div>
          <div style={fieldWrap}><label style={LB}>Pay Term</label><input value={form.payTerm} onChange={(e) => set("payTerm", e.target.value)} style={INP} placeholder="e.g. 30 Days" /></div>
          <div style={{ ...fieldWrap, justifyContent: "flex-end" }}>
            <div style={{ fontSize: 12, padding: "9px 12px", borderRadius: 8, background: form.purchStatus === "Received" ? "#f0fdf4" : "#f9fafb", color: form.purchStatus === "Received" ? "#15803d" : "#6b7280", border: `1px solid ${form.purchStatus === "Received" ? "#bbf7d0" : "#e5e7eb"}` }}>
              {form.purchStatus === "Received" ? `Stock will be added to ${form.location || "the selected location"} on save.` : "Stock is added only when the status is Received."}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Products */}
      <div style={{ ...FC, marginTop: 16 }}>
        <div style={cardHead}>
          <div><h3 style={cardTitle}>Products</h3><div style={cardSub}>Search by name or SKU and add items to this purchase</div></div>
          <div style={{ fontSize: 12, color: "#6b7280" }}>{items.length} item{items.length === 1 ? "" : "s"}</div>
        </div>

        <div style={{ display: "flex", gap: 10, marginBottom: 16, maxWidth: 760 }}>
          <div style={{ position: "relative", flex: 1 }}>
            <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: searchingProd ? "#f59e0b" : "#9ca3af", zIndex: 1 }}>{searchingProd ? "⏳" : "🔍"}</span>
            <input value={prodSearch} onChange={(e) => onProdChange(e.target.value)} onFocus={onProdFocus} onBlur={() => setTimeout(() => setShowProdDrop(false), 150)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); filteredProd.length > 0 ? addProduct(filteredProd[0]) : addManual(); } if (e.key === "Escape") setShowProdDrop(false); }}
              placeholder="Type product name or SKU to search…" style={{ ...INP, paddingLeft: 38, ...(tried && items.length === 0 ? errBorder : {}) }} autoComplete="off" />
            {showProdDrop && (filteredProd.length > 0 || prodSearch) && (
              <div style={{ ...DD, maxHeight: 280 }}>
                {filteredProd.map((p, i) => (
                  <div key={p.id || i} onMouseDown={() => addProduct(p)} style={{ ...DI, display: "flex", justifyContent: "space-between", gap: 12 }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "#f0fdf4")} onMouseLeave={(e) => (e.currentTarget.style.background = "#fff")}>
                    <div><div style={{ fontWeight: 600, fontSize: 13 }}>{p.name}</div>{p.sku && <div style={{ fontSize: 11, color: "#9ca3af" }}>SKU: {p.sku}</div>}</div>
                    <div style={{ fontWeight: 600, color: "#16a34a", fontSize: 13 }}>{(p.default_price ?? p.unit_purchase_price ?? p.purchase_price) != null ? fmtINR(p.default_price ?? p.unit_purchase_price ?? p.purchase_price) : "—"}</div>
                  </div>
                ))}
                {prodSearch && (
                  <div onMouseDown={addManual} style={{ ...DI, color: "#2563eb", fontSize: 13, fontWeight: 600 }}>＋ Add “{prodSearch}” as a manual item (not linked to stock)</div>
                )}
              </div>
            )}
          </div>
          <button onClick={addManual} style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, color: "#2563eb", fontWeight: 600, cursor: "pointer", fontSize: 13, padding: "0 18px" }}>＋ Add</button>
        </div>

        <div style={{ overflowX: "auto", border: "1px solid #e5e7eb", borderRadius: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr>
                {["#", "Product", "Qty", "Unit Cost", "Disc %", "Net Cost", "Line Total", "Margin %", "Selling Price", "Fixed Asset", ""].map((h, i) => (
                  <th key={i} style={{ ...th, textAlign: [2, 3, 4, 5, 6, 7, 8].includes(i) ? "right" : "left" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={11} style={{ textAlign: "center", padding: 44, color: "#9ca3af", fontSize: 14 }}>No products added yet — search above to add items</td></tr>
              ) : items.map((it, i) => {
                const ln = lines[i];
                return (
                  <Fragment key={it.key}>
                    <tr style={{ borderBottom: it.isCapital ? "none" : "1px solid #f3f4f6" }}>
                      <td style={{ ...TD, color: "#6b7280", fontWeight: 600 }}>{i + 1}</td>
                      <td style={{ ...TD, minWidth: 180 }}>
                        <div style={{ fontWeight: 600 }}>{it.name}</div>
                        <div style={{ fontSize: 11, color: "#9ca3af" }}>{it.sku || ""}{!it.id && <span style={{ color: "#d97706", fontWeight: 600 }}>{it.sku ? " · " : ""}Manual item – no stock update</span>}</div>
                        <PackQtyHelper cf={it.cf} qty={it.qty} onQty={(v) => updItem(it.key, "qty", String(v))} unitCost={it.unitCost} onUnitCost={(v) => updItem(it.key, "unitCost", String(v))} />
                      </td>
                      <td style={TD}><input type="number" min="0" step="any" value={it.qty} onChange={(e) => updItem(it.key, "qty", e.target.value)} style={{ ...cellInp, width: 72, ...(num(it.qty) <= 0 ? errBorder : {}) }} /></td>
                      <td style={TD}><input type="number" min="0" step="any" value={it.unitCost} onChange={(e) => updItem(it.key, "unitCost", e.target.value)} style={{ ...cellInp, width: 96 }} /></td>
                      <td style={TD}><input type="number" min="0" max="100" step="any" value={it.discPct} onChange={(e) => updItem(it.key, "discPct", e.target.value)} style={{ ...cellInp, width: 68 }} /></td>
                      <td style={{ ...TD, textAlign: "right", color: "#6b7280" }}>{fmtINR(ln.net)}</td>
                      <td style={{ ...TD, textAlign: "right" }}><b style={{ color: "#15803d" }}>{fmtINR(ln.lineTotal)}</b></td>
                      <td style={TD}><input type="number" min="0" step="any" value={it.marginPct} onChange={(e) => updItem(it.key, "marginPct", e.target.value)} style={{ ...cellInp, width: 68 }} /></td>
                      <td style={{ ...TD, textAlign: "right" }}><span style={{ color: "#7c3aed", fontWeight: 600 }}>{fmtINR(ln.sellingPrice)}</span></td>
                      <td style={TD}>
                        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap" }}>
                          <input type="checkbox" checked={!!it.isCapital} onChange={(e) => updItem(it.key, "isCapital", e.target.checked)} style={{ width: 14, height: 14, cursor: "pointer" }} />Capital
                        </label>
                      </td>
                      <td style={TD}><button onClick={() => delItem(it.key)} title="Remove" style={{ background: "#fee2e2", border: "1px solid #fca5a5", borderRadius: 6, color: "#dc2626", cursor: "pointer", padding: "5px 10px" }}>🗑</button></td>
                    </tr>
                    {it.isCapital && (
                      <tr style={{ borderBottom: "1px solid #f3f4f6", background: "#fffbeb" }}>
                        <td />
                        <td colSpan={10} style={{ padding: "8px 12px 12px" }}>
                          <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 12, color: "#92400e" }}>
                            <span style={{ fontWeight: 600 }}>Fixed asset details:</span>
                            <input placeholder="Category (e.g. Plant & Machinery)" value={it.assetCategory} onChange={(e) => updItem(it.key, "assetCategory", e.target.value)} style={{ ...INP, width: 240, padding: "6px 9px" }} />
                            <input type="number" min="1" placeholder="Life (yrs)" value={it.usefulLife} onChange={(e) => updItem(it.key, "usefulLife", e.target.value)} style={{ ...INP, width: 110, padding: "6px 9px" }} />
                            <span>A Fixed Asset entry is created automatically when you save.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Adjustments + summary */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 22, gap: 28, flexWrap: "wrap" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, minWidth: 340, flex: 1, maxWidth: 520 }}>
            <div style={fieldWrap}><label style={LB}>Discount Type</label><select value={form.discType} onChange={(e) => set("discType", e.target.value)} style={INP}>{["None", "Percentage", "Fixed"].map((t) => <option key={t}>{t}</option>)}</select></div>
            <div style={fieldWrap}><label style={LB}>Discount {form.discType === "Percentage" ? "(%)" : "Amount (₹)"}</label><input type="number" min="0" step="any" disabled={form.discType === "None"} value={form.discAmt} onChange={(e) => set("discAmt", e.target.value)} style={{ ...INP, background: form.discType === "None" ? "#f9fafb" : "#fff" }} /></div>
            <div style={fieldWrap}><label style={LB}>Purchase Tax</label><select value={form.taxLabel} onChange={(e) => set("taxLabel", e.target.value)} style={INP}>{Object.keys(taxMap).map((t) => <option key={t} value={t}>{taxText(t)}</option>)}</select></div>
            <div style={fieldWrap}><label style={LB}>Shipping Charges (₹)</label><input type="number" min="0" step="any" value={form.shipping} onChange={(e) => set("shipping", e.target.value)} style={INP} /></div>
            <div style={{ ...fieldWrap, gridColumn: "1 / -1" }}><label style={LB}>Notes</label><textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Optional notes about this purchase" style={{ ...INP, resize: "vertical", fontFamily: "inherit" }} /></div>
          </div>

          <div style={{ background: "#f8fafc", borderRadius: 12, padding: "16px 22px", width: 320, border: "1px solid #e5e7eb" }}>
            <div style={sumRow}><span>Total Items</span><b style={{ color: "#111" }}>{items.length}</b></div>
            <div style={sumRow}><span>Sub Total</span><b style={{ color: "#111" }}>{fmtINR(sub)}</b></div>
            {discVal > 0 && <div style={{ ...sumRow, color: "#dc2626" }}><span>Discount</span><b>−{fmtINR(discVal)}</b></div>}
            {tax > 0 && <div style={sumRow}><span>Tax ({form.taxLabel})</span><b style={{ color: "#111" }}>{fmtINR(tax)}</b></div>}
            {ship > 0 && <div style={sumRow}><span>Shipping</span><b style={{ color: "#111" }}>{fmtINR(ship)}</b></div>}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 8, paddingTop: 12, borderTop: "1px solid #d1d5db" }}>
              <span style={{ fontWeight: 700, color: "#374151" }}>Net Total</span>
              <span style={{ fontWeight: 800, fontSize: 22, color: "#15803d" }}>{fmtINR(grand)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Payment */}
      <div style={{ ...FC, marginTop: 16 }}>
        <div style={cardHead}><div><h3 style={cardTitle}>Payment Details</h3><div style={cardSub}>Record any amount already paid to the supplier</div></div>
          <span style={{ fontSize: 12, fontWeight: 700, padding: "4px 12px", borderRadius: 20, color: payColor, background: `${payColor}15`, border: `1px solid ${payColor}40` }}>{payStatus}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16 }}>
          <div style={fieldWrap}>
            <label style={LB}>Amount Paid (₹)</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input type="number" min="0" step="any" value={form.payAmt} onChange={(e) => set("payAmt", e.target.value)} style={{ ...INP, ...(paid > grand + 0.005 ? errBorder : {}) }} />
              <button type="button" onClick={() => set("payAmt", String(grand))} style={{ ...BG, padding: "0 12px", whiteSpace: "nowrap", fontSize: 12 }}>Pay full</button>
            </div>
            {paid > grand + 0.005 && <div style={{ fontSize: 11, color: "#dc2626" }}>Cannot be more than the net total</div>}
          </div>
          <div style={fieldWrap}><label style={LB}>Payment Method</label><select value={form.payMethod} onChange={(e) => set("payMethod", e.target.value)} style={INP}>{PMTS.map((m) => <option key={m}>{m}</option>)}</select></div>
          <div style={fieldWrap}><label style={LB}>Payment Note</label><input value={form.payNote} onChange={(e) => set("payNote", e.target.value)} style={INP} placeholder="Optional" /></div>
        </div>
        <div style={{ marginTop: 14, padding: "12px 16px", background: "#f9fafb", borderRadius: 8, fontSize: 13, color: "#374151", display: "flex", gap: 28, flexWrap: "wrap" }}>
          <span>Net Total: <b style={{ color: "#15803d" }}>{fmtINR(grand)}</b></span>
          {retTotal > 0 && <span>Returned: <b style={{ color: "#b45309" }}>−{fmtINR(retTotal)}</b></span>}
          {retTotal > 0 && <span>After Return: <b style={{ color: "#15803d" }}>{fmtINR(grand - retTotal)}</b></span>}
          <span>Paid: <b style={{ color: "#2563eb" }}>{fmtINR(paid)}</b></span>
          {retRefunded > 0 && <span>Refund Received: <b style={{ color: "#2563eb" }}>{fmtINR(retRefunded)}</b></span>}
          <span>Balance Due: <b style={{ color: due > 0 ? "#dc2626" : "#16a34a" }}>{fmtINR(due)}</b></span>
                    {supplierOwes > 0 && <span>Supplier owes you: <b style={{ color: "#15803d" }}>{fmtINR(supplierOwes)}</b></span>}
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 24, paddingBottom: 30 }}>
        <button onClick={onCancel} style={BG}>Cancel</button>
        <button onClick={submit} disabled={saving} style={{ ...GN, opacity: saving ? 0.7 : 1, minWidth: 190 }}>{saving ? "Saving…" : isEdit ? "Update Purchase" : "Submit Purchase"}</button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PURCHASES LIST
// ══════════════════════════════════════════════════════════════════════════
export default function Purchases(){
  const navigate=useNavigate();
  const location=useLocation();
  const {showToast,ToastEl}=useToast();
  const isCreate=location.pathname==="/purchases/create";

  const [view,setView]=useState(isCreate?"add":"list");
  const [editData,setEditData]=useState(null);
  const [viewData,setViewData]=useState(null);
  const [confirmDel,setConfirmDel]=useState(null);
  const [purchases,setPurchases]=useState([]);
  const [total,setTotal]=useState(0);
  const [loading,setLoading]=useState(false);
  const [search,setSearch]=useState("");
  const [showEntries,setShowEntries]=useState(25);
  const [page,setPage]=useState(1);
  const [suppliers,setSuppliers]=useState([]);
  const [fSup,setFSup]=useState("");
  const [fPS,setFPS]=useState("");
  const [fPay,setFPay]=useState("");
 const [fFrom,setFFrom]=useState("");
  const [fTo,setFTo]=useState("");
  const [selected,setSelected]=useState([]);
  const [confirmBulk,setConfirmBulk]=useState(false);
  const [bulkDeleting,setBulkDeleting]=useState(false);
  const [sendingId,setSendingId]=useState(null); 

  useEffect(()=>{if(isCreate&&view!=="add")setView("add");if(!isCreate&&view==="add")setView("list");},[location.pathname]);
  useEffect(()=>{fetch(`${BASE_URL}/contacts?contactType=Suppliers&limit=500`,{headers:authHeaders()}).then(r=>r.json()).then(d=>setSuppliers((d.contacts||[]).map(c=>({id:c.id,name:(c.name||c.business_name||"").trim()||`#${c.id}`})))).catch(()=>{});},[]);

  const load=useCallback(async(ov={})=>{
    setLoading(true);
    try{
      const p=new URLSearchParams({page,limit:showEntries});
      const s="search" in ov?ov.search:search;
      const sup="fSup" in ov?ov.fSup:fSup;
      const ps="fPS" in ov?ov.fPS:fPS;
      const pay="fPay" in ov?ov.fPay:fPay;
      const fr="fFrom" in ov?ov.fFrom:fFrom;
      const to="fTo" in ov?ov.fTo:fTo;
      if(s)p.set("search",s);
      if(sup)p.set("supplier_id",sup);
      if(ps)p.set("purchase_status",ps);
      if(pay)p.set("payment_status",pay);
      if(fr)p.set("date_from",fr);
      if(to)p.set("date_to",to);
      const data=await apiFetch("GET",`/purchases?${p}`);
      const rows=data.purchases||data.rows||[];
      setPurchases(rows);setTotal(data.total||0);
    }catch{setPurchases([]);setTotal(0);}
    finally{setLoading(false);}
  },[page,showEntries,search,fSup,fPS,fPay,fFrom,fTo]);

  useEffect(()=>{if(view==="list")load();},[view,load]);
  useEffect(()=>setPage(1),[search,showEntries]);
  useEffect(()=>{setSelected([]);},[purchases]);

  const delPurchase=async()=>{
    if(!confirmDel)return;
    try{await apiFetch("DELETE",`/purchases/${confirmDel.id}`);showToast("Deleted","success");setConfirmDel(null);load();}
    catch(err){showToast(err.message,"error");setConfirmDel(null);}
  };

  const sendToSupplier=async(r)=>{
    if(sendingId)return;
    const nextRev=r.po_last_sent_at&&r.po_edited_since_sent?(Number(r.po_revision)||0)+1:null;
    const what=nextRev?`REVISED order (Rev ${nextRev}) ${r.reference_no||`#${r.id}`}`:`purchase order ${r.reference_no||`#${r.id}`}`;
    if(!window.confirm(`Email ${what} to ${r.supplier_name||"the supplier"}?`))return;
    setSendingId(r.id);
    try{
         const res=await apiFetch("POST",`/purchases/${r.id}/send-to-supplier`,{});
      showToast(res.message||"Email sent to supplier","success");
      load();
    }catch(err){
      showToast(err.message||"Failed to send email","error");
    }finally{
      setSendingId(null);
    }
  };

  const toggleSelect=(id)=>{setSelected(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]);};
  const toggleSelectAll=()=>{
    const pageIds=purchases.map(r=>r.id);
    const allSelected=pageIds.length>0&&pageIds.every(id=>selected.includes(id));
    setSelected(allSelected?selected.filter(id=>!pageIds.includes(id)):[...new Set([...selected,...pageIds])]);
  };
  const bulkDelete=async()=>{
    if(selected.length===0)return;
    setBulkDeleting(true);
    try{
      // One at a time: each delete reverses stock in its own DB transaction, and
      // running them in parallel can deadlock on the same product-stock rows.
      let okCount=0;const errors=[];
      for(const id of selected){
        try{await apiFetch("DELETE",`/purchases/${id}`);okCount++;}
        catch(err){errors.push(err.message||"Failed");}
      }
      const failed=errors.length;
      if(failed===0)showToast(`${okCount} purchase(s) deleted`,"success");
      else showToast(`${okCount} deleted, ${failed} failed — ${errors[0]}`,okCount===0?"error":"info");
      setSelected([]);setConfirmBulk(false);load();
    }catch(err){showToast(err.message||"Bulk delete failed","error");setConfirmBulk(false);}
    finally{setBulkDeleting(false);}
  };

  const openEdit=async(r)=>{
    try{const full=await apiFetch("GET",`/purchases/${r.id}`);setEditData(full.purchase||full);}
    catch{setEditData(r);}
    setView("edit");
  };

  const clearF=()=>{setFSup("");setFPS("");setFPay("");setFFrom("");setFTo("");setPage(1);load({fSup:"",fPS:"",fPay:"",fFrom:"",fTo:""});};
  const pages=Math.ceil(total/showEntries)||1;

  if(view==="add"||view==="edit") return <PurchaseForm editData={view==="edit"?editData:null} onSubmit={()=>{setView("list");navigate("/purchases");load();showToast(view==="edit"?"Updated!":"Added!","success");}} onCancel={()=>{setView("list");setEditData(null);navigate("/purchases");}}/>;

  if(view==="view"&&viewData) return(
    <div style={{fontFamily:"'Segoe UI',-apple-system,sans-serif",maxWidth:900}}>
      {ToastEl}
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:24}}>
        <button onClick={()=>{setView("list");setViewData(null);}} style={BG}>← Back</button>
        <div><h2 style={{fontSize:22,fontWeight:700,margin:0}}>Purchase Details</h2><div style={{fontSize:12,color:"#9ca3af",marginTop:2}}>Home / Purchases / Detail</div></div>
        <div style={{marginLeft:"auto",display:"flex",gap:8}}>
          <button onClick={()=>openEdit(viewData)} style={GN}>✏️ Edit</button>
          <button onClick={()=>{setConfirmDel({id:viewData.id,ref:viewData.reference_no});setViewData(null);setView("list");}} style={{...BG,background:"#dc2626",color:"#fff",borderColor:"#dc2626"}}>🗑 Delete</button>
        </div>
      </div>
     <div style={FC}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"10px 32px"}}>
        {[["Reference No",viewData.reference_no],["Date",fmtDate(viewData.purchase_date)],["Supplier",viewData.supplier_name],["Location",viewData.location],["Purchase Status",viewData.purchase_status],["Payment Status",viewData.payment_status],["Grand Total",fmtINR(viewData.grand_total)],["Amount Paid",fmtINR(viewData.amount_paid)],["Payment Due",fmtINR(viewData.payment_due)],["Added By",viewData.added_by_name||viewData.added_by||"—"]].map(([label,val])=>(
            <div key={label} style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderBottom:"1px solid #f3f4f6"}}>
              <span style={{fontWeight:600,color:"#6b7280",fontSize:13}}>{label}</span>
              <span style={{color:"#111",fontSize:13,fontWeight:500}}>{val||"—"}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{...FC,marginTop:16}}>
        <div style={ST}>Products</div>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
          <thead><tr style={{background:"#f0fdf4",borderBottom:"2px solid #bbf7d0"}}>
            {["#","Product","Qty","Unit Cost","Line Total"].map(h=><th key={h} style={{padding:"10px",textAlign:"left",fontWeight:700,color:"#15803d",fontSize:12}}>{h}</th>)}
          </tr></thead>
          <tbody>
            {(!viewData.items||viewData.items.length===0)
              ?<tr><td colSpan={5} style={{textAlign:"center",padding:24,color:"#9ca3af"}}>No products found</td></tr>
              :viewData.items.map((it,i)=>(
                <tr key={i} style={{borderBottom:"1px solid #f3f4f6"}}>
                  <td style={TD}>{i+1}</td>
                  <td style={TD}>{it.product_name}{it.product_sku&&<div style={{fontSize:11,color:"#9ca3af"}}>{it.product_sku}</div>}</td>
                  <td style={TD}>{it.quantity}</td>
                  <td style={TD}>{fmtINR(it.unit_cost)}</td>
                  <td style={TD}><b style={{color:"#15803d"}}>{fmtINR(it.line_total)}</b></td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
const statCards=[
    {label:"TOTAL PURCHASES",value:total,sub:`${purchases.filter(r=>r.purchase_status==="Received").length} received`,color:"#15803d",
      onClick:()=>{setFPS("");setFPay("");setFSup("");setFFrom("");setFTo("");setPage(1);}},
    {label:"TOTAL VALUE",value:fmtINR(purchases.reduce((s,r)=>s+parseFloat(r.grand_total||0),0)),sub:`${purchases.length} records`,color:"#1d4ed8",
      onClick:()=>{setFPS("");setFPay("");setFSup("");setFFrom("");setFTo("");setPage(1);}},
    {label:"RECEIVED",value:purchases.filter(r=>r.purchase_status==="Received").length,sub:"fully received",color:"#7c3aed",
      onClick:()=>{setFPS("Received");setFPay("");setPage(1);}},
    {label:"PARTIAL",value:purchases.filter(r=>r.payment_status==="Partial").length,sub:"partially paid",color:"#c2410c",
      onClick:()=>{setFPS("");setFPay("Partial");setPage(1);}},
    {label:"PAYMENT DUE",value:fmtINR(purchases.reduce((s,r)=>s+parseFloat((r.net_due ?? r.payment_due)||0),0)),sub:`${purchases.filter(r=>r.payment_status==="Due").length} pending`,color:"#b91c1c",
      onClick:()=>{setFPS("");setFPay("Due");setPage(1);}},
  ];
  return(
    <div style={{fontFamily:"'Segoe UI',-apple-system,sans-serif"}}>
      {ToastEl}
        {confirmDel&&<ConfirmModal message={`Delete purchase "${confirmDel.ref}"?`} onConfirm={delPurchase} onCancel={()=>setConfirmDel(null)}/>}
      {confirmBulk&&<ConfirmModal message={`Delete ${selected.length} selected purchase(s)? This cannot be undone.`} onConfirm={bulkDelete} onCancel={()=>setConfirmBulk(false)}/>}

      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20}}>
        <div>
          <h2 style={{fontSize:24,fontWeight:700,margin:0,color:"#111827"}}>All Purchases</h2>
          <div style={{fontSize:12,color:"#9ca3af",marginTop:4}}>Home / Purchases / List</div>
        </div>
        <button onClick={()=>{setView("add");navigate("/purchases/create");}} style={{...GN,display:"flex",alignItems:"center",gap:6,padding:"10px 20px",fontSize:14,borderRadius:20}}>
          ＋ Add Purchase
        </button>
      </div>

      {/* Stats - clickable to filter */}
  <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:16,marginBottom:20}}>
        {statCards.map(({label,value,sub,color,onClick})=>(
          <div key={label} onClick={onClick} style={{background:"#fff",borderRadius:10,padding:"16px 20px",boxShadow:"0 1px 4px #0001",borderLeft:`4px solid ${color}`,cursor:onClick?"pointer":"default",transition:"box-shadow .15s"}}
            onMouseEnter={e=>{if(onClick)e.currentTarget.style.boxShadow="0 4px 16px #0002";}}
            onMouseLeave={e=>{e.currentTarget.style.boxShadow="0 1px 4px #0001";}}>
            <div style={{fontSize:11,fontWeight:700,color:"#9ca3af",letterSpacing:1}}>{label}</div>
            <div style={{fontSize:24,fontWeight:800,color:"#111827",margin:"6px 0 2px"}}>{value}</div>
            <div style={{fontSize:12,color:"#9ca3af"}}>{sub}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{background:"#fff",borderRadius:10,padding:"14px 18px",marginBottom:16,boxShadow:"0 1px 3px #0001",display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <span style={{fontSize:13,color:"#374151",fontWeight:600}}>Filters:</span>
        <input type="date" value={fFrom} onChange={e=>setFFrom(e.target.value)} style={FI}/>
        <span style={{fontSize:12,color:"#9ca3af"}}>to</span>
        <input type="date" value={fTo} onChange={e=>setFTo(e.target.value)} style={FI}/>
        <select value={fSup} onChange={e=>setFSup(e.target.value)} style={FI}><option value="">All Suppliers</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select value={fPS} onChange={e=>setFPS(e.target.value)} style={FI}><option value="">All Purchase Status</option>{PSTS.map(s=><option key={s}>{s}</option>)}</select>
        <select value={fPay} onChange={e=>setFPay(e.target.value)} style={FI}><option value="">All Payment Status</option>{["Paid","Due","Partial"].map(s=><option key={s}>{s}</option>)}</select>
        <button onClick={()=>{setPage(1);load();}} style={GN}>Apply</button>
        <button onClick={clearF} style={BG}>Clear</button>
      </div>

 {/* Table */}
      <div style={{background:"#fff",borderRadius:10,boxShadow:"0 1px 4px #0001",overflow:"hidden"}}>
        {selected.length>0&&(
          <div style={{display:"flex",alignItems:"center",gap:12,padding:"10px 18px",background:"#fef2f2",borderBottom:"1px solid #fecaca"}}>
            <span style={{fontSize:13,fontWeight:600,color:"#991b1b"}}>{selected.length} selected</span>
            <button onClick={()=>setConfirmBulk(true)} disabled={bulkDeleting} style={{background:"#dc2626",color:"#fff",border:"none",borderRadius:8,padding:"7px 16px",fontSize:13,fontWeight:600,cursor:"pointer",opacity:bulkDeleting?0.7:1,display:"flex",alignItems:"center",gap:6}}>
              <IconDel/> {bulkDeleting?"Deleting…":"Delete Selected"}
            </button>
            <button onClick={()=>setSelected([])} style={{...BG,padding:"7px 14px",fontSize:12}}>Clear selection</button>
          </div>
        )}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"14px 18px",borderBottom:"1px solid #f3f4f6",flexWrap:"wrap",gap:10}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <span style={{fontSize:13,color:"#6b7280"}}>Show</span>
            <select value={showEntries} onChange={e=>{setShowEntries(Number(e.target.value));setPage(1);}} style={{...FI,width:70}}>{[10,25,50,100].map(n=><option key={n}>{n}</option>)}</select>
            <span style={{fontSize:13,color:"#6b7280"}}>entries</span>
          </div>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            <button onClick={()=>window.print()} style={{...BG,fontSize:12,padding:"6px 12px"}}>🖨 Print</button>
            <button onClick={()=>{const c=["reference_no","purchase_date","supplier_name","grand_total","payment_due"];const h=["Ref No","Date","Supplier","Grand Total","Payment Due"];const csv=[h.join(","),...purchases.map(r=>c.map(k=>`"${r[k]||""}"`).join(","))].join("\n");const a=Object.assign(document.createElement("a"),{href:URL.createObjectURL(new Blob([csv],{type:"text/csv"})),download:"purchases.csv"});document.body.appendChild(a);a.click();document.body.removeChild(a);}} style={{...BG,fontSize:12,padding:"6px 12px",color:"#15803d",borderColor:"#86efac"}}>Export CSV</button>
            <div style={{position:"relative"}}>
              <input placeholder="Search..." value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} style={{...FI,width:200,paddingLeft:30}}/>
              <span style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",color:"#9ca3af",fontSize:13}}>🔍</span>
            </div>
          </div>
        </div>

        {loading?<Spinner/>:(
          <div style={{overflowX:"auto"}}>
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
              <thead>
                 <tr style={{background:"#f9fafb",borderBottom:"2px solid #e5e7eb"}}>
                  <th style={{padding:"11px 12px",width:36}}>
                    <input type="checkbox" checked={purchases.length>0&&purchases.every(r=>selected.includes(r.id))} onChange={toggleSelectAll} style={{width:15,height:15,cursor:"pointer"}}/>
                  </th>
                  {["DATE","REFERENCE NO","LOCATION","SUPPLIER","PURCHASE STATUS","PAYMENT STATUS","GRAND TOTAL","PAYMENT DUE","ADDED BY","ACTION"].map(h=>(
                    <th key={h} style={{padding:"11px 12px",textAlign:"left",fontWeight:700,color:"#374151",fontSize:12,letterSpacing:0.5,whiteSpace:"nowrap"}}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                    {purchases.length===0
                  ?<tr><td colSpan={11} style={{textAlign:"center",padding:50,color:"#9ca3af",fontSize:14}}>No data available in table</td></tr>
                  :purchases.map((r,i)=>(
                    <tr key={r.id||i} style={{borderBottom:"1px solid #f3f4f6",background:selected.includes(r.id)?"#fef2f2":undefined}} onMouseEnter={e=>{if(!selected.includes(r.id))e.currentTarget.style.background="#fafafa";}} onMouseLeave={e=>{if(!selected.includes(r.id))e.currentTarget.style.background="transparent";}}>
                      <td style={TD}><input type="checkbox" checked={selected.includes(r.id)} onChange={()=>toggleSelect(r.id)} style={{width:15,height:15,cursor:"pointer"}}/></td>
                      <td style={TD}>{fmtDate(r.purchase_date)}</td>
                                  <td style={TD}>
                        <span style={{fontWeight:600,color:"#111827"}}>{r.reference_no||"—"}</span>
                        {(()=>{
                          const open=["Ordered","Pending"].includes(r.purchase_status);
                          const badge=(bg,fg,text)=>(<span style={{fontSize:10,fontWeight:700,padding:"1px 7px",borderRadius:10,background:bg,color:fg}}>{text}</span>);
                          if(!r.po_last_sent_at){
                            return open?(<div style={{marginTop:3}}>{badge("#fee2e2","#b91c1c","✉ Not sent to supplier")}</div>):null;
                          }
                          return(
                            <div style={{marginTop:3,display:"flex",gap:4,flexWrap:"wrap"}}>
                              {badge("#dcfce7","#15803d",`✓ Sent${Number(r.po_revision)>0?` · Rev ${r.po_revision}`:""}`)}
                              {r.po_edited_since_sent&&badge("#fef3c7","#b45309","⚠ Edited — resend to supplier")}
                            </div>
                          );
                        })()}
                      </td>
                      <td style={TD}>{r.location||"—"}</td>
                      <td style={TD}>{r.supplier_name||"—"}</td>
                      <td style={TD}><Badge label={r.purchase_status} cm={PSC}/></td>
                      <td style={TD}><Badge label={r.payment_status} cm={PYC}/></td>
                    <td style={{...TD,fontWeight:600,color:"#15803d"}}>{fmtINR(r.grand_total)}{Number(r.return_total)>0&&<div style={{fontSize:11,color:"#b45309",fontWeight:500}}>Returned: −{fmtINR(r.return_total)}<br/>Net: {fmtINR(r.net_total)}</div>}</td>
<td style={{...TD,fontWeight:600,color:"#b91c1c"}}>{fmtINR(r.net_due ?? r.payment_due)}{Number(r.supplier_owes)>0&&<div style={{fontSize:11,color:"#15803d",fontWeight:600}}>Supplier owes: {fmtINR(r.supplier_owes)}</div>}</td>
                      <td style={TD}><span style={{fontSize:12}}>{r.added_by_name||r.added_by||"—"}</span></td>
                      <td style={{...TD,whiteSpace:"nowrap"}}>
                                             <div style={{display:"flex",gap:5}}>
                          <button onClick={async()=>{try{const full=await apiFetch("GET",`/purchases/${r.id}`);setViewData(full.purchase||full);}catch{setViewData(r);}setView("view");}} title="View" style={IB("#2563eb")}><IconEye/></button>
                          <button onClick={()=>sendToSupplier(r)} disabled={sendingId===r.id} title="Send to Supplier (email)" style={{...IB("#16a34a"),opacity:sendingId===r.id?0.5:1}}>{sendingId===r.id?"…":<IconMail/>}</button>
                          <button onClick={()=>openEdit(r)} title="Edit" style={IB("#f59e0b")}><IconEdit/></button>
                          <button onClick={()=>setConfirmDel({id:r.id,ref:r.reference_no||`#${r.id}`})} title="Delete" style={IB("#dc2626")}><IconDel/></button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 18px",borderTop:"1px solid #f3f4f6",fontSize:13,color:"#6b7280"}}>
          <span>{total===0?"Showing 0 entries":`Showing ${(page-1)*showEntries+1}–${Math.min(page*showEntries,total)} of ${total} entries`}</span>
          <div style={{display:"flex",gap:6,alignItems:"center"}}>
            <button onClick={()=>setPage(p=>Math.max(1,p-1))} disabled={page<=1} style={{...BG,padding:"5px 14px",opacity:page<=1?0.4:1}}>← Prev</button>
            {Array.from({length:Math.min(5,pages)},(_,i)=>{const pg=page<=3?i+1:page+i-2;if(pg<1||pg>pages)return null;return<button key={pg} onClick={()=>setPage(pg)} style={{...BG,padding:"5px 12px",background:pg===page?"#16a34a":"#fff",color:pg===page?"#fff":"#374151",borderColor:pg===page?"#16a34a":"#d1d5db",fontWeight:pg===page?700:400}}>{pg}</button>;})}
            <button onClick={()=>setPage(p=>Math.min(pages,p+1))} disabled={page>=pages} style={{...BG,padding:"5px 14px",opacity:page>=pages?0.4:1}}>Next →</button>
          </div>
        </div>
      </div>
    </div>
  );
}

const OVR={position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000};
const FC={background:"#fff",borderRadius:10,padding:"20px 24px",boxShadow:"0 1px 4px #0001"};
const ST={fontSize:15,fontWeight:700,color:"#111827",marginBottom:14,paddingBottom:10,borderBottom:"1px solid #f3f4f6"};
const LB={display:"block",fontWeight:600,marginBottom:5,fontSize:12,color:"#374151",letterSpacing:0.3};
const INP={border:"1px solid #d1d5db",borderRadius:8,padding:"9px 12px",fontSize:13,width:"100%",boxSizing:"border-box",color:"#374151",outline:"none",background:"#fff"};
const TD={padding:"11px 12px",verticalAlign:"middle"};
const FI={border:"1px solid #d1d5db",borderRadius:7,padding:"7px 10px",fontSize:13,color:"#374151",background:"#fff",outline:"none"};
const DD={position:"absolute",top:"100%",left:0,right:0,zIndex:200,background:"#fff",border:"1px solid #d1d5db",borderRadius:8,boxShadow:"0 8px 24px rgba(0,0,0,0.12)",maxHeight:200,overflowY:"auto",marginTop:2};
const DI={padding:"9px 14px",cursor:"pointer",borderBottom:"1px solid #f9fafb",background:"#fff"};
const GN={background:"linear-gradient(135deg,#16a34a,#15803d)",color:"#fff",border:"none",borderRadius:8,padding:"9px 20px",cursor:"pointer",fontSize:13,fontWeight:600};
const BG={background:"#fff",color:"#374151",border:"1px solid #d1d5db",borderRadius:8,padding:"9px 18px",cursor:"pointer",fontSize:13,fontWeight:500};
const IB=(color)=>({background:`${color}15`,border:`1px solid ${color}40`,borderRadius:6,color,cursor:"pointer",padding:"6px 8px",display:"inline-flex",alignItems:"center",justifyContent:"center"});