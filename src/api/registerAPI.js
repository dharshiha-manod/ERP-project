// src/api/registerAPI.js
const BASES = [
  `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api`,
  `${import.meta.env.VITE_API_URL || "http://localhost:3000"}/api`,
  `${import.meta.env.VITE_API_URL || "http://127.0.0.1:5000"}/api`,
];

async function apiFetch(path, opts = {}) {
  const token = localStorage.getItem("manod_token");
  const industryId = localStorage.getItem("manod_active_industry_id");
  let lastErr = null;
  for (const base of BASES) {
    try {
      const r = await fetch(`${base}${path}`, {
        ...opts,
        headers: {
          "Content-Type": "application/json",
          ...(opts.headers || {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(industryId ? { "X-Industry-Id": industryId } : {}),
        },
        signal: AbortSignal.timeout(8000),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(body.message || body.error || `HTTP ${r.status}`);
      }
      return body;
    } catch (e) {
      lastErr = e;
      if (e.message && !e.message.includes("Failed to fetch")) throw e;
      // network-level failure only — try next base
    }
  }
  throw lastErr || new Error("Unable to reach server");
}

const registerAPI = {
  getCurrent: () => apiFetch("/register/current"),
  openRegister: (payload) =>
    apiFetch("/register/open", { method: "POST", body: JSON.stringify(payload) }),
  closeRegister: (id, payload) =>
    apiFetch(`/register/${id}/close`, { method: "POST", body: JSON.stringify(payload) }),
  addCashMovement: (id, payload) =>
    apiFetch(`/register/${id}/cash-movement`, { method: "POST", body: JSON.stringify(payload) }),
};

export default registerAPI;