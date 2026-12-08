/**
 * src/api/manufacturingAPI.js
 * ─────────────────────────────────────────────────────────────────
 * All frontend API calls for the Manufacturing module.
 * ─────────────────────────────────────────────────────────────────
 */
const BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : "http://localhost:5000/api";
const MFG  = `${BASE}/manufacturing`;

// NEW
const headers = () => {
  const industryId = localStorage.getItem("manod_active_industry_id");
  return {
    "Content-Type": "application/json",
    Authorization:  `Bearer ${localStorage.getItem("manod_token") || ""}`,
    ...(industryId ? { "X-Industry-Id": industryId } : {}),
  };
};
async function request(url, options = {}) {
  const res = await fetch(url, { headers: headers(), ...options });
  let body;
  try { body = await res.json(); } catch { body = {}; }
  if (!res.ok) {
    const msg = body?.message || body?.error || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return body;
}

// ══════════════════════════════════════════════════════════════════════════════
// PRODUCTS — used to populate dropdowns in BOM / Production / Work Orders
// ══════════════════════════════════════════════════════════════════════════════
export const fetchProductsList = (params = {}) => {
  const qs = new URLSearchParams({ limit: 1000, ...params }).toString();
  return request(`${BASE}/products?${qs}`);
};

// ══════════════════════════════════════════════════════════════════════════════
// PRODUCTION PLANS
// ══════════════════════════════════════════════════════════════════════════════
export const fetchPlans  = () => request(`${MFG}/plans`);
export const createPlan  = (data) => request(`${MFG}/plans`, { method: "POST", body: JSON.stringify(data) });
export const updatePlan  = (id, data) => request(`${MFG}/plans/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deletePlan  = (id) => request(`${MFG}/plans/${id}`, { method: "DELETE" });

// ══════════════════════════════════════════════════════════════════════════════
// BILL OF MATERIALS
// ══════════════════════════════════════════════════════════════════════════════
export const fetchBOMs = () => request(`${MFG}/bom`);
export const createBOM = (data) => request(`${MFG}/bom`, { method: "POST", body: JSON.stringify(data) });
export const updateBOM = (id, data) => request(`${MFG}/bom/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteBOM = (id) => request(`${MFG}/bom/${id}`, { method: "DELETE" });

// Size-wise fabric consumption + cutting efficiency for a BOM.
// sizes: [{ size: "M", consumption_per_unit: 1.2 }, ...] (same unit as the BOM, e.g. metres/kg)
export const fetchBomSizes = (bomId) => request(`${MFG}/bom/${bomId}/sizes`);
export const saveBomSizes  = (bomId, data) => request(`${MFG}/bom/${bomId}/sizes`, { method: "PUT", body: JSON.stringify(data) });

// Expected-quantity calculator:
//   Available Fabric ÷ Consumption per Size × Cutting Efficiency = Expected Qty
// Pass { available_fabric, size } for one size, or omit size for every configured size.
export const calculateExpectedQuantity = (bomId, data) =>
  request(`${MFG}/bom/${bomId}/calculate`, { method: "POST", body: JSON.stringify(data) });

// ══════════════════════════════════════════════════════════════════════════════
// WORK ORDERS
// ══════════════════════════════════════════════════════════════════════════════
export const fetchWorkOrders = () => request(`${MFG}/work-orders`);
export const createWorkOrder = (data) => request(`${MFG}/work-orders`, { method: "POST", body: JSON.stringify(data) });
export const updateWorkOrder = (id, data) => request(`${MFG}/work-orders/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteWorkOrder = (id) => request(`${MFG}/work-orders/${id}`, { method: "DELETE" });

// Purchases module integration: check this Work Order's BOM against real
// stock and auto-raise Purchase Order(s) for any shortfall (grouped by each
// component's default supplier on the Products table).
export const createPOForShortfall = (woId) => request(`${MFG}/work-orders/${woId}/create-po`, { method: "POST" });

// ══════════════════════════════════════════════════════════════════════════════
// PRODUCTION RUNS
// ══════════════════════════════════════════════════════════════════════════════
export const fetchProduction = () => request(`${MFG}/production`);
export const createProduction = (data) => request(`${MFG}/production`, { method: "POST", body: JSON.stringify(data) });
export const updateProduction = (id, data) => request(`${MFG}/production/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteProduction = (id) => request(`${MFG}/production/${id}`, { method: "DELETE" });

// ══════════════════════════════════════════════════════════════════════════════
// RESOURCES
// ══════════════════════════════════════════════════════════════════════════════
export const fetchResources = () => request(`${MFG}/resources`);
export const createResource = (data) => request(`${MFG}/resources`, { method: "POST", body: JSON.stringify(data) });
export const updateResource = (id, data) => request(`${MFG}/resources/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteResource = (id) => request(`${MFG}/resources/${id}`, { method: "DELETE" });

// ══════════════════════════════════════════════════════════════════════════════
// MACHINES
// ══════════════════════════════════════════════════════════════════════════════
export const fetchMachines = () => request(`${MFG}/machines`);
export const createMachine = (data) => request(`${MFG}/machines`, { method: "POST", body: JSON.stringify(data) });
export const updateMachine = (id, data) => request(`${MFG}/machines/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteMachine = (id) => request(`${MFG}/machines/${id}`, { method: "DELETE" });

export const fetchFleetOEE = (from, to) => request(`${MFG}/machines/oee?from=${from}&to=${to}`);
export const fetchMachineDetail = (id) => request(`${MFG}/machines/${id}/detail`);
export const fetchMachineOEE = (id, from, to) => request(`${MFG}/machines/${id}/oee?from=${from}&to=${to}`);

export const fetchMachineLogs = (machineId) => request(`${MFG}/machines/${machineId}/logs`);
export const createMachineLog = (machineId, data) => request(`${MFG}/machines/${machineId}/logs`, { method: "POST", body: JSON.stringify(data) });
export const updateMachineLog = (logId, data) => request(`${MFG}/machines/logs/${logId}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteMachineLog = (logId) => request(`${MFG}/machines/logs/${logId}`, { method: "DELETE" });

export const fetchMachineDocuments = (machineId) => request(`${MFG}/machines/${machineId}/documents`);
export const createMachineDocument = (machineId, data) => request(`${MFG}/machines/${machineId}/documents`, { method: "POST", body: JSON.stringify(data) });
export const deleteMachineDocument = (docId) => request(`${MFG}/machines/documents/${docId}`, { method: "DELETE" });

// ══════════════════════════════════════════════════════════════════════════════
// QUALITY CHECKS
// ══════════════════════════════════════════════════════════════════════════════
export const fetchQualityChecks = () => request(`${MFG}/quality-checks`);
export const createQualityCheck = (data) => request(`${MFG}/quality-checks`, { method: "POST", body: JSON.stringify(data) });
export const updateQualityCheck = (id, data) => request(`${MFG}/quality-checks/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteQualityCheck = (id) => request(`${MFG}/quality-checks/${id}`, { method: "DELETE" });

// ══════════════════════════════════════════════════════════════════════════════
// MAINTENANCE
// ══════════════════════════════════════════════════════════════════════════════
export const fetchMaintenance = () => request(`${MFG}/maintenance`);
export const createMaintenance = (data) => request(`${MFG}/maintenance`, { method: "POST", body: JSON.stringify(data) });
export const updateMaintenance = (id, data) => request(`${MFG}/maintenance/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteMaintenance = (id) => request(`${MFG}/maintenance/${id}`, { method: "DELETE" });

// ══════════════════════════════════════════════════════════════════════════════
// SCHEDULE
// ══════════════════════════════════════════════════════════════════════════════
export const fetchSchedule = () => request(`${MFG}/schedule`);
export const createSchedule = (data) => request(`${MFG}/schedule`, { method: "POST", body: JSON.stringify(data) });
export const updateSchedule = (id, data) => request(`${MFG}/schedule/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteSchedule = (id) => request(`${MFG}/schedule/${id}`, { method: "DELETE" });

// ══════════════════════════════════════════════════════════════════════════════
// REPORTS
// ══════════════════════════════════════════════════════════════════════════════
export const fetchReportsSummary = (from, to) => request(`${MFG}/reports/summary?from=${from}&to=${to}`);

// ══════════════════════════════════════════════════════════════════════════════
// MANUFACTURING ENGINE — operations, routings, reasons, templates
// ══════════════════════════════════════════════════════════════════════════════
const ENG = `${MFG}/engine`;
const post = (url, data = {}) => request(url, { method: "POST", body: JSON.stringify(data) });
const put  = (url, data = {}) => request(url, { method: "PUT",  body: JSON.stringify(data) });
const del  = (url)            => request(url, { method: "DELETE" });

export const fetchEngineSettings   = () => request(`${ENG}/settings`);
export const fetchEngineTemplates  = () => request(`${ENG}/templates`);
export const applyEngineTemplate   = (code) => post(`${ENG}/templates/${code}/apply`);

export const fetchEngineOperations = () => request(`${ENG}/operations`);
export const createEngineOperation = (data) => post(`${ENG}/operations`, data);
export const updateEngineOperation = (id, data) => put(`${ENG}/operations/${id}`, data);
export const deleteEngineOperation = (id) => del(`${ENG}/operations/${id}`);

export const fetchRejectReasons    = () => request(`${ENG}/reject-reasons`);
export const createRejectReason    = (data) => post(`${ENG}/reject-reasons`, data);
export const deleteRejectReason    = (id) => del(`${ENG}/reject-reasons/${id}`);

export const fetchEngineRoutings   = () => request(`${ENG}/routings`);
export const fetchEngineRouting    = (id) => request(`${ENG}/routings/${id}`);
export const createEngineRouting   = (data) => post(`${ENG}/routings`, data);
export const updateEngineRouting   = (id, data) => put(`${ENG}/routings/${id}`, data);
export const deleteEngineRouting   = (id) => del(`${ENG}/routings/${id}`);

// ══════════════════════════════════════════════════════════════════════════════
// MANUFACTURING ENGINE — routed work orders, stages, WIP, QC, FG, reports
// ══════════════════════════════════════════════════════════════════════════════
export const createRoutedWorkOrder = (data) => post(`${ENG}/work-orders`, data);
export const fetchRoutedWorkOrder  = (id) => request(`${ENG}/work-orders/${id}`);
export const attachWoRouting       = (id, data) => post(`${ENG}/work-orders/${id}/attach-routing`, data);
export const issueWoMaterials      = (id, data = {}) => post(`${ENG}/work-orders/${id}/issue-materials`, data);
export const returnWoMaterial      = (id, data) => post(`${ENG}/work-orders/${id}/return-material`, data);
export const postWoFinishedGoods   = (id) => post(`${ENG}/work-orders/${id}/post-fg`);
export const fetchWoAudit          = (id) => request(`${ENG}/work-orders/${id}/audit`);
export const fetchWoLedger         = (id) => request(`${ENG}/work-orders/${id}/ledger`);

export const startWoStage          = (opId, data = {}) => post(`${ENG}/wo-operations/${opId}/start`, data);
export const updateWoStage         = (opId, data) => post(`${ENG}/wo-operations/${opId}/update`, data);
export const recordStageQC         = (opId, data) => post(`${ENG}/wo-operations/${opId}/qc`, data);
export const fetchStageLogs        = (opId) => request(`${ENG}/wo-operations/${opId}/logs`);

export const fetchWipBoard         = () => request(`${ENG}/wip-board`);
export const fetchEngineReports    = (from = "", to = "") =>
  request(`${ENG}/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);

// ══════════════════════════════════════════════════════════════════════════════
// JOB ORDERS + DESIGN APPROVAL (Printing & Packaging)
// ══════════════════════════════════════════════════════════════════════════════
const JOBS = `${MFG}/jobs`;
export const fetchJobs          = () => request(JOBS);
export const fetchJob           = (id) => request(`${JOBS}/${id}`);
export const planJob            = (data) => post(`${JOBS}/plan`, data);
export const createJob          = (data) => post(JOBS, data);
export const updateJob          = (id, data) => put(`${JOBS}/${id}`, data);
export const cancelJob          = (id, data = {}) => post(`${JOBS}/${id}/cancel`, data);
export const sendJobForApproval = (id) => post(`${JOBS}/${id}/send`);
export const decideJobDesign    = (id, data) => post(`${JOBS}/${id}/decision`, data);
export const releaseJob         = (id, data = {}) => post(`${JOBS}/${id}/release`, data);
// stage time + wastage plan
export const fetchOpPlanDefaults = () => request(`${ENG}/op-plan-defaults`);
export const saveOpPlanDefaults  = (rows) => put(`${ENG}/op-plan-defaults`, { rows });
export const fetchWoPlan         = (woId) => request(`${ENG}/work-orders/${woId}/plan`);
export const rebuildWoPlan       = (woId) => post(`${ENG}/work-orders/${woId}/plan/rebuild`);

// multipart upload — must NOT send the JSON Content-Type header
export const addJobDesign = async (id, { file, notes }) => {
  const fd = new FormData();
  if (file)  fd.append("file", file);
  if (notes) fd.append("notes", notes);
  const h = headers(); delete h["Content-Type"];
  const res = await fetch(`${JOBS}/${id}/designs`, { method: "POST", headers: h, body: fd });
  let body; try { body = await res.json(); } catch { body = {}; }
  if (!res.ok) throw new Error(body?.message || body?.error || `Upload failed (${res.status})`);
  return body;
};
// stored as "/uploads/job-designs/…" → absolute URL on the backend origin
export const jobFileUrl = (u) => (u ? `${BASE.replace(/\/api$/, "")}${u}` : null);