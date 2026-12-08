// src/lib/cartonSpec.js
// Carton / box spec for Printing & Packaging products. Lives in products.custom_fields (no DB migration).
// Segments follow the product collections customers see on a packaging maker's website.
export const SEGMENTS = [
  "Garment & Textile", "QSR & Takeaway", "Dairy", "Food & Spices",
  "Electronics", "Perfume & Cosmetics", "Pharma & Healthcare", "Other",
];
export const BOX_STYLES = [
  "Tuck-end carton", "Lock-bottom carton", "Sleeve", "Pizza box", "Burger / meal box",
  "Rigid / setup box", "Window box", "Corrugated shipper", "Label / leaflet", "Other",
];
export const CARTON_KEYS = ["segment", "box_style", "box_l_cm", "box_w_cm", "box_h_cm", "colours", "finishing", "ups", "die_no", "board_spec"];

const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };

export const isPaperProduct = (cf) => num(cf?.pack_sheets) > 0;
export const isCartonProduct = (cf) => !!(cf?.segment || cf?.box_style);

// "9 × 5 × 3 cm"  (same text style the Job Order form uses)
export const boxSizeLabel = (cf) => {
  const l = num(cf?.box_l_cm), w = num(cf?.box_w_cm), h = num(cf?.box_h_cm);
  if (!(l > 0) || !(w > 0)) return "";
  return `${l} × ${w}${h > 0 ? ` × ${h}` : ""} cm`;
};