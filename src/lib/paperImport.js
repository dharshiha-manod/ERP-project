// src/lib/paperImport.js
// Parses a Tally "Stock Summary" Excel export (name | closing qty | rate | value)
// into product rows for POST /api/products/import. Pure functions, no React / no API.
//
// Stock is kept in SHEETS. Pack (Pkt / Grs) and Kgs live in products.custom_fields
// using the same keys as lib/packQty.js: pack_label, pack_sheets, pack_kg, size_l_cm, size_w_cm, gsm.

const STD_PACKS = [50, 72, 100, 125, 144, 250, 500];
const num = (v) => {
  if (typeof v === "number") return v;
  const x = parseFloat(String(v ?? "").replace(/,/g, "").replace(/[^\d.\-]/g, ""));
  return Number.isFinite(x) ? x : 0;
};
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

// kg of a whole pack = L(cm) x W(cm) x GSM x sheets / 1e7   (same formula as calcKgPerPack)
const kgOfPack = (l, w, gsm, sheets) => (l * w * gsm * sheets) / 1e7;

// ── Name:  "58.5 x 91.0 Cm - 350Gsm - Cartelumina 18.6 Kgs"  ─────────────────────────
export function parseTallyPaperName(raw) {
  const name = String(raw || "").trim();
  const size = name.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(cm|mm)?/i);
  const gsmM = name.match(/(\d{2,4})\s*gsm/i);
  if (!size || !gsmM || /\bmm\b/i.test(size[3] || "")) return { isPaper: false };

  const kgAll = [...name.matchAll(/(\d+(?:\.\d+)?)\s*kgs?\b/gi)];
  const kg = kgAll.length ? num(kgAll[kgAll.length - 1][1]) : 0;
  const explicit = name.match(/(\d+)\s*sheets?/i);

  // brand / material = first segment that is not size, gsm, kg or a sheet count
  const segs = name.replace(/\([^)]*\)/g, " ").split(/\s-\s|\|/).map(s => s.trim()).filter(Boolean);
  const junk = /^(\d+(?:\.\d+)?\s*[x×]\s*\d|\d{2,4}\s*gsm|\d+(?:\.\d+)?\s*kgs?$)/i;
  const brandSegs = segs.filter(s => !junk.test(s) && !/\bcm\b/i.test(s) && !/^\d+(?:\.\d+)?\s*kgs?\b/i.test(s));
  const brand = (brandSegs[0] || "").replace(/\s*\d+(?:\.\d+)?\s*kgs?\b.*$/i, "").trim();

  return {
    isPaper: true,
    l: num(size[1]), w: num(size[2]), gsm: num(gsmM[1]),
    kg, explicitSheets: explicit ? num(explicit[1]) : 0, brand,
  };
}

// Sheets per pack: explicit "(72 Sheets Pkg)" wins, else derived from Kgs (snapped to std packs).
export function resolvePackSheets(p) {
  if (p.explicitSheets > 0) return { sheets: p.explicitSheets, how: "name" };
  if (!(p.kg > 0)) return { sheets: 0, how: "none" };
  const d = (p.kg * 1e7) / (p.l * p.w * p.gsm);
  const snap = STD_PACKS.find(s => Math.abs(d - s) / s <= 0.02);
  return { sheets: snap || Math.round(d), how: snap ? "kg" : "kg-odd" };
}

// ── Qty:  "10 Grs 94 Sheet" | "4 Pkt" | "(-)4.00 Nos" | "244 Grs" ───────────────────────
export function parseTallyQty(text) {
  const t = String(text ?? "").trim();
  const neg = /^\(-\)|^-/.test(t);
  const parts = [...t.replace(/^\(-\)|^-/, "").matchAll(/(\d+(?:[.,]\d+)*)\s*([A-Za-z]+)/g)]
    .map(m => ({ n: num(m[1]), unit: m[2] }));
  return { neg, parts, ok: parts.length > 0 };
}

const looksLikeQty = (v) => typeof v === "string" && /^\(?-?\)?\s*\d[\d.,]*\s*[A-Za-z]+/.test(v.trim());

// ── Sheet rows (array of arrays from XLSX.utils.sheet_to_json({header:1})) → import rows ──
export function parseTallyStockSheet(aoa) {
  const out = [];
  for (const row of aoa) {
    const cells = (row || []).map(c => (c === null || c === undefined ? "" : c)).filter(c => String(c).trim() !== "");
    if (cells.length < 2) continue;
    const name = String(cells[0]).trim();
    if (!name || /^(particulars|name|grand total|total|stock summary)/i.test(name)) continue;
    if (!looksLikeQty(cells[1]) && !/^\d/.test(String(cells[1]))) continue;
    out.push(buildRow(name, String(cells[1]), num(cells[2]), num(cells[3])));
  }
  return out;
}

function buildRow(name, qtyText, rate, value) {
  const pn = parseTallyPaperName(name);
  const q = parseTallyQty(qtyText);
  const warnings = [];
  const base = { name, qtyText, rate, value, warnings };

  // ---------- non-paper (bearing, CTP plate, ...) → plain product ----------
  if (!pn.isPaper) {
    const qty = q.parts[0]?.n || 0;
    const unit = q.parts[0]?.unit || "Nos";
    if (q.neg) warnings.push("Negative stock in Tally — opening stock set to 0");
    return { ...base, kind: "other", status: q.neg ? "check" : "ok", unit,
      openingStock: q.neg ? 0 : qty, purchasePrice: rate, customFields: { source: "tally_import" } };
  }

  // ---------- paper / board ----------
  const label = (q.parts.find(p => !/^sheets?$/i.test(p.unit))?.unit) || "Pkt";
  const lab = /^grs$/i.test(label) ? "Grs" : /^ream/i.test(label) ? "Ream" : /^pk/i.test(label) ? "Pkt" : label;
  const pack = resolvePackSheets(pn);
  let status = "ok";

  if (pack.sheets <= 0) { status = "check"; warnings.push("Sheets per pack unknown — enter it"); }
  else {
    if (pack.how === "kg-odd") { status = "check"; warnings.push(`Sheets/pack derived from Kgs = ${pack.sheets} (not a standard pack) — confirm sheets/pack, or the size in the name may be wrong`); }
    if (pn.kg > 0) {
      const exp = kgOfPack(pn.l, pn.w, pn.gsm, pack.sheets);
      const diff = (Math.abs(exp - pn.kg) / pn.kg) * 100;
      if (diff > 3) { status = "check"; warnings.push(`Kg mismatch: name says ${pn.kg} Kg, size×GSM×${pack.sheets} sheets = ${round(exp, 2)} Kg — check size in name`); }
    }
  }
  if (q.neg) { status = "check"; warnings.push("Negative stock in Tally — opening stock set to 0"); }

  return { ...base, kind: "paper", status, unit: "Sheet", packLabel: lab, packSheets: pack.sheets, packHow: pack.how,
    l: pn.l, w: pn.w, gsm: pn.gsm, kg: pn.kg, brand: pn.brand, qtyParts: q.parts, neg: q.neg };
}

// Recalculate stock + prices after the user edits sheets-per-pack in the preview.
export function finalizeRow(r) {
  if (r.kind !== "paper") return r;
  const sheets = Math.round(num(r.packSheets));
  let total = 0;
  for (const p of r.qtyParts || []) total += /^sheets?$/i.test(p.unit) ? p.n : p.n * sheets;
  if (r.neg || sheets <= 0) total = 0;
  const kg = r.kg > 0 ? r.kg : round(kgOfPack(r.l, r.w, r.gsm, sheets), 1);
  // Cost per sheet. Best source = Tally's own closing VALUE ÷ sheets, because it is right whether the
  // client prices per Kg, per Grs/Pkt or per sheet. Without a value, the Rate column is taken as per pack.
  let perSheet = 0;
  if (sheets > 0) perSheet = (total > 0 && num(r.value) > 0) ? num(r.value) / total : r.rate / sheets;
  return {
    ...r,
    openingStock: Math.round(total),
    purchasePrice: round(perSheet, 4),
    ratePerKg: sheets > 0 && kg > 0 ? round((perSheet * sheets) / kg, 2) : 0,
    customFields: {
      source: "tally_import", pack_label: r.packLabel, pack_sheets: sheets, pack_kg: kg,
      size_l_cm: r.l, size_w_cm: r.w, gsm: r.gsm, paper_brand: r.brand,
    },
  };
}

// Final payload for POST /api/products/import
export const toImportPayload = (rows) => rows.map(finalizeRow).map(r => ({
  name: r.name, unit: r.unit, openingStock: r.openingStock, purchasePrice: r.purchasePrice, customFields: r.customFields,
}));