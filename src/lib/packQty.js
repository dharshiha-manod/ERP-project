// src/lib/packQty.js
// Paper / sheet-pack helpers.
// Pack spec lives in products.custom_fields (no DB migration).
// STOCK IS KEPT IN SHEETS (integer-safe). Pack (Grs/Pkt) and Kgs are display / entry conversions.
const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };

export const getPackSpec = (cf) => {
  const sheets = num(cf?.pack_sheets);
  if (!(sheets > 0)) return null;
  return { sheets, kg: num(cf?.pack_kg), l: num(cf?.size_l_cm), w: num(cf?.size_w_cm), gsm: num(cf?.gsm), label: cf?.pack_label || "Pkt" };
};

// kg per pack = L(cm) x W(cm) x GSM x sheets / 10,000,000   (1 decimal, like Tally)
export const calcKgPerPack = (l, w, gsm, sheets) => {
  const v = (num(l) * num(w) * num(gsm) * num(sheets)) / 1e7;
  return v > 0 ? Math.round(v * 10) / 10 : 0;
};

// entry -> sheets (what gets stored)
export const packsToSheets = ({ packs = 0, sheets = 0 } = {}, spec) =>
  Math.round(num(packs) * (spec ? spec.sheets : 1) + num(sheets));
export const kgToSheets = (kg, spec) =>
  spec && spec.kg > 0 ? Math.round((num(kg) / spec.kg) * spec.sheets) : 0;

// sheets -> display
export const sheetsToKg = (sheets, spec) =>
  spec && spec.kg > 0 ? Math.round((num(sheets) / spec.sheets) * spec.kg * 100) / 100 : 0;
export const fmtPackQty = (sheets, cf) => {
  const spec = getPackSpec(cf);
  if (!spec) return String(sheets ?? 0);               // non-paper products: unchanged
  const total = Math.round(num(sheets));
  const a = Math.abs(total);
  const packs = Math.floor(a / spec.sheets);
  const loose = a - packs * spec.sheets;
  const parts = [];
  if (packs || !loose) parts.push(`${packs} ${spec.label}`);
  if (loose) parts.push(`${loose} Sheet`);
  return (total < 0 ? "(-)" : "") + parts.join(" ");
};

// "10 Grs 94 Sheet · 288.4 Kg"  (all three units at once)
export const fmtPackQtyKg = (sheets, cf) => {
  const spec = getPackSpec(cf);
  const base = fmtPackQty(sheets, cf);
  if (!spec || !(spec.kg > 0)) return base;
  return `${base} · ${sheetsToKg(sheets, spec)} Kg`;
};

// Tally-style product name: "58.5 x 91.0 Cm - 350Gsm - Brand - 18.6 Kgs"
export const buildPaperName = (cf, brand) => {
  const f1 = (x) => num(x).toFixed(1);
  return `${f1(cf?.size_l_cm)} x ${f1(cf?.size_w_cm)} Cm - ${num(cf?.gsm)}Gsm${brand ? ` - ${brand}` : ""} - ${f1(cf?.pack_kg)} Kgs`;
};