import { useState, useEffect } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import {
  fetchAllUsers,
  fetchUserById,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
} from "../api/userApi";
import { fetchAllRoles } from "../api/roleApi";
import { usePermissions } from "../context/PermissionsContext";  // ← NEW: permission checking
import * as hrmAPI from "../api/hrmAPI";
import { useBusiness } from "../context/BusinessContext"; // company name for the PDF report

const emptyForm = {
  prefix: "", firstName: "", lastName: "", email: "", isActive: true,
  servicePinEnabled: false, allowLogin: true, username: "", password: "",
  confirmPassword: "", role: "admin",
  accessLocations: "All Locations",
  salesCommission: "", maxDiscount: "", allowContacts: "",
  dob: "", gender: "", maritalStatus: "", bloodGroup: "",
  mobile: "", altContact: "", familyContact: "",
  facebook: "", twitter: "",
  guardianName: "", idProofName: "", idProofNumber: "",
  permanentAddress: "", currentAddress: "",
  accountHolder: "", accountNumber: "", bankName: "", bankCode: "", branch: "", taxPayerId: "",
  department: "", designation: "", salaryPeriod: "Per Month",
  primaryWorkLocation: "", basicSalary: "",
};

const TABS = ["basic", "sales", "personal", "bank", "hrm"];
const TAB_LABELS = { basic: "Basic Info", sales: "Sales", personal: "Personal", bank: "Bank Details", hrm: "HRM" };

export default function Users() {
  // ← NEW: Get permissions
  const { hasPermission, loaded: permsLoaded, isAdmin } = usePermissions();
  const { business } = useBusiness();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("add");
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});
  const [showDelete, setShowDelete] = useState(null);
  const [activeTab, setActiveTab] = useState("basic");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [viewUser, setViewUser] = useState(null); // read-only profile card

 // Reset password states
  const [showReset, setShowReset] = useState(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetSaving, setResetSaving] = useState(false);

  // Departments (from HRM module — real data, not hardcoded)
  const [departments, setDepartments] = useState([]);

  const currentTabIndex = TABS.indexOf(activeTab);
  const isFirstTab = currentTabIndex === 0;
  const isLastTab = currentTabIndex === TABS.length - 1;

  // ← NEW: Helper to check if user has a specific permission
  const canView = () => isAdmin || hasPermission("User", "View user");
  const canAdd = () => isAdmin || hasPermission("User", "Add user");
  const canEdit = () => isAdmin || hasPermission("User", "Edit user");
  const canDelete = () => isAdmin || hasPermission("User", "Delete user");
  const canResetPassword = () => isAdmin || hasPermission("User", "Edit user"); // Uses same perm as edit (or could be separate)

useEffect(() => { loadUsers(); loadRoles(); loadDepartments(); }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      setApiError("");
      const data = await fetchAllUsers();
      setUsers(data);
    } catch (err) {
      setApiError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadRoles = async () => {
    try {
      const data = await fetchAllRoles();
      setRoles(data || []);
    } catch (err) {
      console.error("Failed to load roles:", err.message);
    }
  };

  const loadDepartments = async () => {
    try {
      const data = await hrmAPI.getDepartments();
      setDepartments(data.departments || []);
    } catch (err) {
      console.error("Failed to load departments:", err.message);
    }
  };

  const goNext = () => { if (!isLastTab) setActiveTab(TABS[currentTabIndex + 1]); };
  const goPrev = () => { if (!isFirstTab) setActiveTab(TABS[currentTabIndex - 1]); };

  const openAdd = () => {
    setForm(emptyForm); setErrors({}); setModalMode("add");
    setActiveTab("basic"); setShowModal(true); setApiError("");
  };
const PREFIXES = ["Mr", "Mrs", "Ms", "Dr", "Er"];
const userToForm = (user) => {
  const nameParts = (user.full_name || "").trim().split(/\s+/).filter(Boolean);
  const hasPrefix = nameParts.length > 1 && PREFIXES.includes(nameParts[0]);
  const prefix = hasPrefix ? nameParts[0] : "";
  const rest = hasPrefix ? nameParts.slice(1) : nameParts;
  return {
    ...emptyForm,
    prefix,
    firstName: rest[0] || "",
    lastName: rest.slice(1).join(" "),
    email: user.email,
    isActive: user.status !== "inactive", // was always true → Edit showed inactive users as Active
    username: user.email,
    role: user.role || "",
    department: user.department || "",
    mobile: user.phone || "",
    designation: user.designation || "",
    basicSalary: user.basic_salary != null ? String(user.basic_salary) : "",
    salaryPeriod: user.salary_period || "Per Month",
    dob: user.dob ? String(user.dob).slice(0, 10) : "",
    gender: user.gender || "",
    maritalStatus: user.marital_status || "",
    permanentAddress: user.permanent_address || "",
    currentAddress: user.current_address || "",
    accountHolder: user.account_holder || "",
    accountNumber: user.account_number || "",
    bankName: user.bank_name || "",
    bankCode: user.bank_code || "",
    branch: user.branch || "",
    salesCommission: user.sales_commission_pct != null ? String(user.sales_commission_pct) : "",
    maxDiscount: user.max_discount_pct != null ? String(user.max_discount_pct) : "",
  };
};

const openEdit = async (user) => {
  try {
    const full = await fetchUserById(user.id);
    setForm(userToForm(full));
  } catch {
    setForm(userToForm(user));
  }
  setEditId(user.id); setErrors({}); setModalMode("edit");
  setActiveTab("basic"); setShowModal(true); setApiError("");
};

const openView = async (user) => {
  try {
    const full = await fetchUserById(user.id);
    setViewUser(full);
  } catch {
    setViewUser(user);
  }
};


  const validate = () => {
    const e = {};
    if (!form.firstName.trim()) e.firstName = "First Name is required";
    if (!form.email.trim()) e.email = "Email is required";
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = "Invalid email";
    if (modalMode === "add") {
      if (!form.password) e.password = "Password is required";
      if (!form.confirmPassword) e.confirmPassword = "Please confirm password";
      else if (form.password !== form.confirmPassword) e.confirmPassword = "Passwords do not match";
    }
    if (!form.role) e.role = "Role is required";
    if (form.salesCommission !== "" && (Number(form.salesCommission) < 0 || Number(form.salesCommission) > 100)) e.salesCommission = "Enter a value between 0 and 100";
    if (form.maxDiscount !== "" && (Number(form.maxDiscount) < 0 || Number(form.maxDiscount) > 100)) e.maxDiscount = "Enter a value between 0 and 100";
    return e;
  };
const handleSave = async () => {
  const e = validate();
  if (Object.keys(e).length) {
    setErrors(e);
    if (e.firstName || e.email || e.password || e.confirmPassword || e.role) setActiveTab("basic");
    else if (e.salesCommission || e.maxDiscount) setActiveTab("sales");
    return;
  }
  try {
    setSaving(true);
    setApiError("");
    const fullName = [form.prefix, form.firstName, form.lastName].filter(Boolean).join(" ");

    const payload = {
      full_name: fullName,
      phone: form.mobile || null,
      role: form.role,
      status: form.isActive ? "active" : "inactive", // Edit now actually saves Active/Inactive
      department: form.department || null,
      designation: form.designation || null,
      basic_salary: form.basicSalary ? parseFloat(form.basicSalary) : null,
      salary_period: form.salaryPeriod || "Per Month",
      dob: form.dob || null,
      gender: form.gender || null,
      marital_status: form.maritalStatus || null,
      permanent_address: form.permanentAddress || null,
      current_address: form.currentAddress || null,
      account_holder: form.accountHolder || null,
      account_number: form.accountNumber || null,
      bank_name: form.bankName || null,
      bank_code: form.bankCode || null,
      branch: form.branch || null,
      sales_commission_pct: form.salesCommission ? parseFloat(form.salesCommission) : null,
      max_discount_pct: form.maxDiscount ? parseFloat(form.maxDiscount) : null,
    };

    if (modalMode === "add") {
      await createUser({ ...payload, email: form.email, password: form.password });
    } else {
      await updateUser(editId, { ...payload, email: form.email });
    }

    await loadUsers();
    setShowModal(false);
  } catch (err) {
    setApiError(err.message);
  } finally {
    setSaving(false);
  }
};

  const handleDelete = async (id) => {
    try {
      const result = await deleteUser(id);
      await loadUsers();
      setShowDelete(null);
      if (result?.softDeleted) {
        alert(`ℹ️ ${result.message}`);
      }
    } catch (err) {
      setApiError(err.message);
      setShowDelete(null);
    }
  };

  const handleResetPassword = async () => {
    if (!resetPassword || resetPassword.length < 6) {
      setResetError("Password must be at least 6 characters");
      return;
    }
    if (resetPassword !== resetConfirm) {
      setResetError("Passwords do not match");
      return;
    }
    try {
      setResetSaving(true);
      setResetError("");
      await resetUserPassword(showReset.id, resetPassword);
      setShowReset(null);
      setResetPassword("");
      setResetConfirm("");
      alert(`✅ Password reset successfully for ${showReset.full_name || showReset.email}`);
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetSaving(false);
    }
  };

  const [showInactive, setShowInactive] = useState(false);

  const filtered = users
    .filter(u => showInactive || u.status !== "inactive")
    .filter(u =>
      (u.full_name || "").toLowerCase().includes(search.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(search.toLowerCase()) ||
      (u.role || "").toLowerCase().includes(search.toLowerCase())
    );
  // ────────── EXPORT CSV ──────────
  const exportCSV = () => {
    const headers = ["Full Name", "Email", "Role", "Department", "Status"];
    const csvContent = [
      headers.join(","),
      ...users.map(u => [
        `"${u.full_name || ""}"`,
        `"${u.email || ""}"`,
        `"${u.role || ""}"`,
        `"${u.department || ""}"`,
        `"${u.status || ""}"`,
      ].join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "users.csv");
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ────────── EXPORT EXCEL ──────────
  const exportExcel = () => {
    const data = users.map(u => ({
      "Full Name": u.full_name || "-",
      "Email": u.email || "-",
      "Role": u.role || "-",
      "Department": u.department || "-",
      "Status": u.status || "-",
      "Phone": u.phone || "-",
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet["!cols"] = [
      { wch: 20 },
      { wch: 25 },
      { wch: 12 },
      { wch: 15 },
      { wch: 10 },
      { wch: 15 }
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Users");
    XLSX.writeFile(workbook, "users.xlsx");
  };

  // ────────── PRINT ──────────
  const handlePrint = () => {
    const printWindow = window.open("", "", "height=600,width=800");
    const htmlContent = `
      <html>
        <head>
          <title>Users List</title>
          <style>
            body { font-family: 'Segoe UI', sans-serif; margin: 20px; }
            h2 { color: #1e2d1e; margin-bottom: 20px; }
            table { width: 100%; border-collapse: collapse; }
            th { background-color: #f8fdf9; color: #374151; padding: 12px; text-align: left; border-bottom: 2px solid #eaf1ec; }
            td { padding: 12px; border-bottom: 1px solid #f0f4f1; }
            tr:nth-child(even) { background-color: #fafcfa; }
            .status-active { background-color: #dcfce7; color: #166534; padding: 4px 8px; border-radius: 4px; }
            .status-inactive { background-color: #fef2f2; color: #dc2626; padding: 4px 8px; border-radius: 4px; }
            .role-badge { padding: 4px 8px; border-radius: 4px; font-weight: bold; }
            .role-admin { background-color: #dcfce7; color: #166534; }
            .role-manager { background-color: #dbeafe; color: #1d4ed8; }
            .role-employee { background-color: #fef9c3; color: #854d0e; }
            @media print {
              body { margin: 0; }
              table { page-break-inside: auto; }
              tr { page-break-inside: avoid; }
            }
          </style>
        </head>
        <body>
          <h2>Users List - ${new Date().toLocaleDateString()}</h2>
          <table>
            <thead>
              <tr>
                <th>Full Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Department</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${users.map(u => `
                <tr>
                  <td>${u.full_name || "-"}</td>
                  <td>${u.email || "-"}</td>
                  <td><span class="role-badge role-${u.role || "employee"}">${u.role || "-"}</span></td>
                  <td>${u.department || "-"}</td>
                  <td><span class="status-${u.status || "active"}">${u.status || "-"}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </body>
      </html>
    `;
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.print();
  };

  // ────────── EXPORT PDF ──────────
  const exportPDF = () => {
    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 40;
    const company = business?.business_name || "Manod ERP";
    const now = new Date();
    const printedOn =
      now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) + ", " +
      now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    const activeCount = users.filter(u => u.status === "active").length;
    const inactiveCount = users.length - activeCount;

    // ── Header band (first page) ──
    doc.setFillColor(26, 71, 49);
    doc.rect(0, 0, pageW, 78, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(company, margin, 34);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("Users Report", margin, 54);
    doc.setFontSize(9);
    doc.text(`Generated: ${printedOn}`, pageW - margin, 34, { align: "right" });
    doc.text(`Total: ${users.length}   Active: ${activeCount}   Inactive: ${inactiveCount}`, pageW - margin, 54, { align: "right" });

    // ── Table ──
    autoTable(doc, {
      startY: 98,
      margin: { left: margin, right: margin, bottom: 40 },
      head: [["#", "Name", "Email", "Role", "Department", "Status"]],
      body: users.map((u, i) => [
        i + 1,
        u.full_name || "-",
        u.email || "-",
        u.role || "-",
        u.department || "-",
        (u.status || "-").charAt(0).toUpperCase() + (u.status || "-").slice(1),
      ]),
      theme: "striped",
      styles: { font: "helvetica", fontSize: 9, cellPadding: 6, textColor: [31, 41, 55], overflow: "linebreak" },
      headStyles: { fillColor: [45, 106, 79], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [244, 249, 246] },
      columnStyles: { 0: { cellWidth: 28, halign: "center" }, 5: { cellWidth: 55 } },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 5) {
          const isActive = String(data.cell.raw).toLowerCase() === "active";
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.textColor = isActive ? [22, 101, 52] : [220, 38, 38];
        }
      },
    });

    // ── Footer with page numbers on every page ──
    const pages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setDrawColor(220, 228, 223);
      doc.line(margin, pageH - 32, pageW - margin, pageH - 32);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120, 130, 125);
      doc.text(`${company}  |  Confidential`, margin, pageH - 18);
      doc.text(`Page ${p} of ${pages}`, pageW - margin, pageH - 18, { align: "right" });
    }

    doc.save(`Users_Report_${now.toISOString().slice(0, 10)}.pdf`);
  };

  const f = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // ← NEW: Show "No Permission" message instead of disabled page
  if (permsLoaded && !canView()) {
    return (
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", minHeight: "60vh", gap: 16,
        fontFamily: "'Segoe UI', sans-serif",
      }}>
        <div style={{ fontSize: 64 }}>🔒</div>
        <h2 style={{ fontSize: 24, fontWeight: 700, color: "#1a202c", margin: 0 }}>
          Access Denied
        </h2>
        <p style={{ color: "#718096", fontSize: 15, textAlign: "center", maxWidth: 400 }}>
          You don't have permission to view the Users page.
          Contact your administrator if you need access.
        </p>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "'Segoe UI', sans-serif" }}>
      {/* Page Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "24px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "24px", fontWeight: 700, color: "#1e2d1e" }}>Users</h2>
          <p style={{ margin: "4px 0 0", color: "#6b7280", fontSize: "14px" }}>Manage users</p>
        </div>
        {/* ← NEW: Add User button only shows if user has permission */}
        {canAdd() && (
          <button onClick={openAdd} style={{
            background: "linear-gradient(135deg, #2d6a4f, #40916c)",
            color: "#fff", border: "none", borderRadius: "10px",
            padding: "10px 22px", fontWeight: 700, fontSize: "14px",
            cursor: "pointer", display: "flex", alignItems: "center", gap: "8px",
            boxShadow: "0 3px 10px rgba(45,106,79,0.3)",
          }}>
            <span style={{ fontSize: "18px" }}>+</span> Add User
          </button>
        )}
      </div>

      {/* API Error Banner */}
      {apiError && (
        <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px", color: "#dc2626", fontSize: "14px" }}>
          ⚠️ {apiError}
        </div>
      )}

      {/* Table Card */}
      <div style={{ background: "#fff", borderRadius: "14px", boxShadow: "0 2px 10px rgba(0,0,0,0.06)", border: "1px solid #eaf1ec", overflow: "hidden" }}>
        <div style={{ padding: "16px 22px", borderBottom: "1px solid #f0f4f1", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ fontWeight: 700, fontSize: "16px", color: "#1e2d1e" }}>All Users ({users.length})</div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button onClick={exportCSV}
              style={{ padding: "6px 12px", borderRadius: "7px", border: "1px solid #d1fae5", background: "#f0fdf4", color: "#2d6a4f", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
              📊 Export CSV
            </button>
            <button onClick={exportExcel}
              style={{ padding: "6px 12px", borderRadius: "7px", border: "1px solid #d1fae5", background: "#f0fdf4", color: "#2d6a4f", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
              📑 Export Excel
            </button>
            <button onClick={handlePrint}
              style={{ padding: "6px 12px", borderRadius: "7px", border: "1px solid #d1fae5", background: "#f0fdf4", color: "#2d6a4f", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
              🖨️ Print
            </button>
            <button onClick={exportPDF}
              style={{ padding: "6px 12px", borderRadius: "7px", border: "1px solid #d1fae5", background: "#f0fdf4", color: "#2d6a4f", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
              📄 Export PDF
            </button>
         <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search..."
              style={{ padding: "7px 12px", borderRadius: "8px", border: "1px solid #d1d5db", fontSize: "13px", outline: "none", width: "180px" }} />
            <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px", color: "#6b7280", cursor: "pointer", whiteSpace: "nowrap" }}>
              <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} />
              Show inactive
            </label>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          {loading ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#6b7280" }}>⏳ Loading users...</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
              <thead>
                <tr style={{ background: "#f8fdf9" }}>
                  {["Full Name", "Email", "Role", "Department", "Status", "Action"].map(h => (
                    <th key={h} style={{ padding: "12px 18px", textAlign: "left", color: "#374151", fontWeight: 600, fontSize: "13px", borderBottom: "2px solid #eaf1ec" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((u, i) => (
                  <tr key={u.id} style={{ borderBottom: "1px solid #f0f4f1", background: i % 2 === 0 ? "#fff" : "#fafcfa" }}>
                    <td style={{ padding: "13px 18px", fontWeight: 600, color: "#1e2d1e" }}>{u.full_name || "-"}</td>
                    <td style={{ padding: "13px 18px", color: "#6b7280", fontSize: "13px" }}>{u.email}</td>
                    <td style={{ padding: "13px 18px" }}>
                      <span style={{
                        padding: "3px 12px", borderRadius: "20px", fontSize: "12px", fontWeight: 600,
                        background: u.role === "admin" ? "#dcfce7" : u.role === "manager" ? "#dbeafe" : "#fef9c3",
                        color: u.role === "admin" ? "#166534" : u.role === "manager" ? "#1d4ed8" : "#854d0e",
                      }}>{u.role}</span>
                    </td>
                    <td style={{ padding: "13px 18px", color: "#374151" }}>{u.department || "-"}</td>
                    <td style={{ padding: "13px 18px" }}>
                      <span style={{
                        padding: "3px 12px", borderRadius: "20px", fontSize: "12px", fontWeight: 600,
                        background: u.status === "active" ? "#dcfce7" : "#fef2f2",
                        color: u.status === "active" ? "#166534" : "#dc2626",
                      }}>{u.status}</span>
                    </td>
                    <td style={{ padding: "13px 18px" }}>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {/* ← NEW: Show buttons ONLY if user has permission */}
                        {canView() && (
                          <button onClick={() => openView(u)} style={actionBtn("#2563eb", "#eff6ff")}>👁 View</button>
                        )}
                        {canEdit() && (
                          <button onClick={() => openEdit(u)} style={actionBtn("#2d6a4f", "#f0fdf4")}>✏️ Edit</button>
                        )}
                        {canResetPassword() && (
                          <button onClick={() => { setShowReset(u); setResetPassword(""); setResetConfirm(""); setResetError(""); }}
                            style={actionBtn("#d97706", "#fffbeb")}>🔑 Reset</button>
                        )}
                        {canDelete() && (
                          <button onClick={() => setShowDelete(u.id)} style={actionBtn("#dc2626", "#fef2f2")}>🗑 Delete</button>
                        )}
                        {!canView() && !canEdit() && !canDelete() && !canResetPassword() && (
                          <span style={{ fontSize: "12px", color: "#9ca3af" }}>No permissions</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && !loading && (
                  <tr><td colSpan={6} style={{ padding: "32px", textAlign: "center", color: "#9ca3af" }}>No users found</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        <div style={{ padding: "12px 20px", borderTop: "1px solid #f0f4f1", color: "#6b7280", fontSize: "13px" }}>
          Showing 1 to {filtered.length} of {filtered.length} entries
        </div>
      </div>

      {/* Footer */}
      <div style={{ textAlign: "center", marginTop: "28px", color: "#9ca3af", fontSize: "12px" }}>
        manod tecnologies - V7.0 | Copyright © 2026 All rights reserved.
      </div>

      {/* ── Delete Confirm Modal ── */}
      {showDelete && (
        <div style={overlay}>
          <div style={{ ...modalBox, maxWidth: "380px", textAlign: "center" }}>
            <div style={{ fontSize: "40px", marginBottom: "12px" }}>⚠️</div>
            <h3 style={{ margin: "0 0 8px", color: "#1e2d1e" }}>Delete User?</h3>
            <p style={{ color: "#6b7280", margin: "0 0 22px", fontSize: "14px" }}>This action cannot be undone.</p>
            <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
              <button onClick={() => setShowDelete(null)} style={secondaryBtnStyle}>Cancel</button>
              <button onClick={() => handleDelete(showDelete)} style={{ ...primaryBtnStyle, background: "#dc2626" }}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Reset Password Modal ── */}
      {showReset && (
        <div style={overlay}>
          <div style={{ ...modalBox, maxWidth: "420px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#1e2d1e" }}>🔑 Reset Password</h3>
              <button onClick={() => setShowReset(null)} style={{ border: "none", background: "none", fontSize: "22px", cursor: "pointer", color: "#6b7280" }}>×</button>
            </div>

            <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "8px", padding: "12px 16px", marginBottom: "20px" }}>
              <p style={{ margin: 0, fontSize: "13px", color: "#166534" }}>
                Setting new password for: <strong>{showReset.full_name || showReset.email}</strong>
              </p>
              <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#6b7280" }}>{showReset.email}</p>
            </div>

            {resetError && (
              <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "10px 14px", marginBottom: "14px", color: "#dc2626", fontSize: "13px" }}>
                ⚠️ {resetError}
              </div>
            )}

            <div style={{ marginBottom: "14px" }}>
              <label style={lbl}>New Password <span style={{ color: "#dc2626" }}>*</span></label>
              <input
                type="password"
                value={resetPassword}
                onChange={e => setResetPassword(e.target.value)}
                style={{ ...inp, marginTop: "5px" }}
                placeholder="Minimum 6 characters"
              />
            </div>

            <div style={{ marginBottom: "24px" }}>
              <label style={lbl}>Confirm New Password <span style={{ color: "#dc2626" }}>*</span></label>
              <input
                type="password"
                value={resetConfirm}
                onChange={e => setResetConfirm(e.target.value)}
                style={{ ...inp, marginTop: "5px" }}
                placeholder="Re-enter new password"
              />
            </div>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button onClick={() => setShowReset(null)} style={secondaryBtnStyle}>Cancel</button>
              <button onClick={handleResetPassword} disabled={resetSaving}
                style={{ ...primaryBtnStyle, background: "linear-gradient(135deg, #d97706, #b45309)" }}>
                {resetSaving ? "⏳ Saving..." : "🔑 Reset Password"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── View User (read-only profile card) ── */}
      {viewUser && (
        <UserViewModal
          user={viewUser}
          onClose={() => setViewUser(null)}
          onEdit={canEdit() ? () => { const target = viewUser; setViewUser(null); openEdit(target); } : null}
        />
      )}

      {/* ── Add / Edit Modal ── */}
      {showModal && (
        <div style={overlay}>
          <div style={{ ...modalBox, maxWidth: "700px", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#1e2d1e" }}>
                {modalMode === "add" ? "Add User" : modalMode === "edit" ? "Edit User" : "View User"}
              </h3>
              <button onClick={() => setShowModal(false)} style={{ border: "none", background: "none", fontSize: "22px", cursor: "pointer", color: "#6b7280" }}>×</button>
            </div>

            {apiError && (
              <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "10px 14px", marginBottom: "16px", color: "#dc2626", fontSize: "13px" }}>
                ⚠️ {apiError}
              </div>
            )}

            {/* Step Progress Bar */}
            <div style={{ display: "flex", alignItems: "center", marginBottom: "24px" }}>
              {TABS.map((tab, idx) => {
                const isDone = idx < currentTabIndex;
                const isActive = idx === currentTabIndex;
                return (
                  <div key={tab} style={{ display: "flex", alignItems: "center", flex: idx < TABS.length - 1 ? 1 : "unset" }}>
                    <div
                      onClick={() => (modalMode === "view" || idx <= currentTabIndex) && setActiveTab(tab)}
                      style={{
                        width: 32, height: 32, borderRadius: "50%",
                        background: isDone ? "#2d6a4f" : isActive ? "linear-gradient(135deg,#2d6a4f,#40916c)" : "#e5e7eb",
                        color: isDone || isActive ? "#fff" : "#9ca3af",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: isDone ? "14px" : "13px", fontWeight: 700,
                        cursor: (modalMode === "view" || idx <= currentTabIndex) ? "pointer" : "default",
                        boxShadow: isActive ? "0 3px 10px rgba(45,106,79,0.35)" : "none",
                        flexShrink: 0, transition: "all .2s",
                        border: isActive ? "2px solid #2d6a4f" : "2px solid transparent",
                      }}>
                      {isDone ? "✓" : idx + 1}
                    </div>
                    <div style={{ position: "relative" }}>
                      <span style={{
                        position: "absolute", top: 36, left: "50%", transform: "translateX(-50%)",
                        fontSize: "10px", fontWeight: isActive ? 700 : 500,
                        color: isActive ? "#2d6a4f" : isDone ? "#374151" : "#9ca3af",
                        whiteSpace: "nowrap",
                      }}>{TAB_LABELS[tab]}</span>
                    </div>
                    {idx < TABS.length - 1 && (
                      <div style={{ flex: 1, height: 3, margin: "0 6px", background: isDone ? "#2d6a4f" : "#e5e7eb", borderRadius: 2, transition: "background .2s" }} />
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ height: 20 }} />

            {/* ── BASIC TAB ── */}
            {activeTab === "basic" && (
              <div>
                <div style={row3}>
                  <div style={fieldWrap}>
                    <label style={lbl}>Prefix</label>
                    <select disabled={modalMode === "view"} value={form.prefix} onChange={f("prefix")} style={inp}>
                      <option value="">Select</option>
                      {["Mr", "Mrs", "Ms", "Dr", "Er"].map(p => <option key={p}>{p}</option>)}
                    </select>
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>First Name <span style={{ color: "#dc2626" }}>*</span></label>
                    <input disabled={modalMode === "view"} value={form.firstName} onChange={f("firstName")}
                      style={{ ...inp, borderColor: errors.firstName ? "#dc2626" : "#d1d5db" }} placeholder="First Name" />
                    {errors.firstName && <span style={errTxt}>{errors.firstName}</span>}
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Last Name</label>
                    <input disabled={modalMode === "view"} value={form.lastName} onChange={f("lastName")} style={inp} placeholder="Last Name" />
                  </div>
                </div>
                <div style={row2}>
                  <div style={fieldWrap}>
                    <label style={lbl}>Email <span style={{ color: "#dc2626" }}>*</span></label>
                    <input disabled={modalMode === "view"} type="email" value={form.email} onChange={f("email")}
                      style={{ ...inp, borderColor: errors.email ? "#dc2626" : "#d1d5db" }} placeholder="Email" />
                    {errors.email && <span style={errTxt}>{errors.email}</span>}
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Mobile Number</label>
                    <input disabled={modalMode === "view"} value={form.mobile} onChange={f("mobile")} style={inp} placeholder="+91" />
                  </div>
                </div>
                {modalMode !== "view" && (
                  <div style={row2}>
                    <div style={fieldWrap}>
                      <label style={lbl}>Password {modalMode === "add" && <span style={{ color: "#dc2626" }}>*</span>}</label>
                      <input type="password" value={form.password} onChange={f("password")}
                        style={{ ...inp, borderColor: errors.password ? "#dc2626" : "#d1d5db" }}
                        placeholder={modalMode === "edit" ? "Leave blank to keep current" : "Password"} />
                      {errors.password && <span style={errTxt}>{errors.password}</span>}
                    </div>
                    <div style={fieldWrap}>
                      <label style={lbl}>Confirm Password {modalMode === "add" && <span style={{ color: "#dc2626" }}>*</span>}</label>
                      <input type="password" value={form.confirmPassword} onChange={f("confirmPassword")}
                        style={{ ...inp, borderColor: errors.confirmPassword ? "#dc2626" : "#d1d5db" }} placeholder="Confirm Password" />
                      {errors.confirmPassword && <span style={errTxt}>{errors.confirmPassword}</span>}
                    </div>
                  </div>
                )}
                <div style={row2}>
                  <div style={fieldWrap}>
                    <label style={lbl}>Role <span style={{ color: "#dc2626" }}>*</span></label>
                               <select disabled={modalMode === "view"} value={form.role} onChange={f("role")}
                      style={{ ...inp, borderColor: errors.role ? "#dc2626" : "#d1d5db" }}>
                      <option value="">Select Role</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.name}>{r.name}</option>
                      ))}
                      {/* If this user's saved role doesn't exist in the current
                          industry's roles list (e.g. it was assigned under a
                          different workspace, or the role row was deleted),
                          show it anyway so the field isn't silently blanked out
                          and admin doesn't accidentally overwrite it. */}
                      {form.role && !roles.some(r => r.name === form.role) && (
                        <option value={form.role}>{form.role} (not in this industry)</option>
                      )}
                    </select>
                    {errors.role && <span style={errTxt}>{errors.role}</span>}
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Status</label>
                    <select disabled={modalMode === "view"} value={form.isActive ? "active" : "inactive"}
                      onChange={e => setForm({ ...form, isActive: e.target.value === "active" })} style={inp}>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* ── SALES TAB ── */}
            {activeTab === "sales" && (
              <div>
                <div style={row2}>
                  <div style={fieldWrap}>
                    <label style={lbl}>Sales Commission Percentage (%)</label>
                    <input disabled={modalMode === "view"} type="number" min="0" max="100" value={form.salesCommission} onChange={f("salesCommission")} style={{ ...inp, borderColor: errors.salesCommission ? "#dc2626" : "#d1d5db" }} placeholder="0.00" />
                    {errors.salesCommission && <span style={errTxt}>{errors.salesCommission}</span>}
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Max Sales Discount Percent</label>
                    <input disabled={modalMode === "view"} type="number" min="0" max="100" value={form.maxDiscount} onChange={f("maxDiscount")} style={{ ...inp, borderColor: errors.maxDiscount ? "#dc2626" : "#d1d5db" }} placeholder="0.00" />
                    {errors.maxDiscount && <span style={errTxt}>{errors.maxDiscount}</span>}
                  </div>
                </div>
                <div style={fieldWrap}>
                  <label style={lbl}>Allow Selected Contacts</label>
                  <textarea disabled={modalMode === "view"} value={form.allowContacts} onChange={f("allowContacts")}
                    style={{ ...inp, height: "80px", resize: "vertical" }} placeholder="Enter contact names..." />
                </div>
              </div>
            )}

            {/* ── PERSONAL TAB ── */}
            {activeTab === "personal" && (
              <div>
                <div style={row3}>
                  <div style={fieldWrap}>
                    <label style={lbl}>Date of Birth</label>
                    <input disabled={modalMode === "view"} type="date" value={form.dob} onChange={f("dob")} style={inp} />
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Gender</label>
                    <select disabled={modalMode === "view"} value={form.gender} onChange={f("gender")} style={inp}>
                      <option value="">Please Select</option>
                      <option>Male</option><option>Female</option><option>Others</option>
                    </select>
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Marital Status</label>
                    <select disabled={modalMode === "view"} value={form.maritalStatus} onChange={f("maritalStatus")} style={inp}>
                      <option value="">Marital Status</option>
                      <option>Married</option><option>Unmarried</option><option>Divorced</option>
                    </select>
                  </div>
                </div>
                <div style={row2}>
                  <div style={fieldWrap}>
                    <label style={lbl}>Permanent Address</label>
                    <textarea disabled={modalMode === "view"} value={form.permanentAddress} onChange={f("permanentAddress")}
                      style={{ ...inp, height: "70px", resize: "vertical" }} />
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Current Address</label>
                    <textarea disabled={modalMode === "view"} value={form.currentAddress} onChange={f("currentAddress")}
                      style={{ ...inp, height: "70px", resize: "vertical" }} />
                  </div>
                </div>
              </div>
            )}

            {/* ── BANK TAB ── */}
            {activeTab === "bank" && (
              <div>
                <div style={row2}>
                  <div style={fieldWrap}>
                    <label style={lbl}>Account Holder's Name</label>
                    <input disabled={modalMode === "view"} value={form.accountHolder} onChange={f("accountHolder")} style={inp} />
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Account Number</label>
                    <input disabled={modalMode === "view"} value={form.accountNumber} onChange={f("accountNumber")} style={inp} />
                  </div>
                </div>
                <div style={row3}>
                  <div style={fieldWrap}>
                    <label style={lbl}>Bank Name</label>
                    <input disabled={modalMode === "view"} value={form.bankName} onChange={f("bankName")} style={inp} />
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Bank Identifier Code</label>
                    <input disabled={modalMode === "view"} value={form.bankCode} onChange={f("bankCode")} style={inp} />
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Branch</label>
                    <input disabled={modalMode === "view"} value={form.branch} onChange={f("branch")} style={inp} />
                  </div>
                </div>
              </div>
            )}

            {/* ── HRM TAB ── */}
            {activeTab === "hrm" && (
              <div>
                <div style={row2}>
                <div style={fieldWrap}>
                    <label style={lbl}>Department</label>
                    <select disabled={modalMode === "view"} value={form.department} onChange={f("department")} style={inp}>
                      <option value="">Please Select</option>
                      {departments.length === 0
                        ? <option value="" disabled>No departments added yet — add one in HRM → Departments</option>
                        : departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                    </select>
                  </div>
                  <div style={fieldWrap}>
                    <label style={lbl}>Basic Salary</label>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <input disabled={modalMode === "view"} type="number" value={form.basicSalary} onChange={f("basicSalary")}
                        style={{ ...inp, flex: 1 }} placeholder="0.00" />
                      <select disabled={modalMode === "view"} value={form.salaryPeriod} onChange={f("salaryPeriod")} style={{ ...inp, width: "120px" }}>
                        <option>Per Month</option>
                        <option>Per Week</option>
                        <option>Per Day</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Footer Navigation */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "28px", paddingTop: "16px", borderTop: "1px solid #eaf1ec" }}>
              <div>
                {isFirstTab ? (
                  <button onClick={() => setShowModal(false)} style={secondaryBtnStyle}>✕ Close</button>
                ) : (
                  <button onClick={goPrev} style={secondaryBtnStyle}>← Back</button>
                )}
              </div>
              <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <span style={{ fontSize: "12px", color: "#9ca3af" }}>Step {currentTabIndex + 1} of {TABS.length}</span>
                {modalMode === "view" ? (
                  isLastTab ? (
                    <button onClick={() => setShowModal(false)} style={secondaryBtnStyle}>Close</button>
                  ) : (
                    <button onClick={goNext} style={primaryBtnStyle}>Next →</button>
                  )
                ) : isLastTab ? (
                  <button onClick={handleSave} style={primaryBtnStyle} disabled={saving}>
                    {saving ? "⏳ Saving..." : `💾 ${modalMode === "add" ? "Save User" : "Update User"}`}
                  </button>
                ) : (
                  <button onClick={goNext} style={primaryBtnStyle}>Next →</button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

// ── Style helpers ──────────────────────────────────────────────────
const actionBtn = (color, bg) => ({
  padding: "5px 10px", borderRadius: "7px", border: `1px solid ${color}20`,
  background: bg, color, fontSize: "12px", fontWeight: 600, cursor: "pointer",
});
const overlay = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" };
const modalBox = { background: "#fff", borderRadius: "16px", padding: "28px", width: "100%", boxShadow: "0 20px 60px rgba(0,0,0,0.2)" };
const primaryBtnStyle = { background: "linear-gradient(135deg, #2d6a4f, #40916c)", color: "#fff", border: "none", borderRadius: "9px", padding: "10px 24px", fontWeight: 700, fontSize: "14px", cursor: "pointer" };
const secondaryBtnStyle = { background: "#f3f4f6", color: "#374151", border: "1px solid #d1d5db", borderRadius: "9px", padding: "10px 20px", fontWeight: 600, fontSize: "14px", cursor: "pointer" };
const fieldWrap = { display: "flex", flexDirection: "column", gap: "5px", flex: 1 };
const lbl = { fontSize: "12px", fontWeight: 600, color: "#374151" };
const inp = { padding: "8px 12px", borderRadius: "8px", border: "1px solid #d1d5db", fontSize: "13px", outline: "none", width: "100%", boxSizing: "border-box", background: "#fff" };
const row2 = { display: "flex", gap: "14px", marginBottom: "14px" };
const row3 = { display: "flex", gap: "14px", marginBottom: "14px" };
const errTxt = { fontSize: "11px", color: "#dc2626" };

// ── Read-only user profile card (used by the "View" button) ──────────
const dash = (v) => (v === null || v === undefined || String(v).trim() === "" ? "—" : v);
const fmtDate = (v) => {
  if (!v) return "—";
  const d = new Date(String(v).slice(0, 10) + "T00:00:00");
  return isNaN(d) ? "—" : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
const maskAcc = (n) => (n ? "•••• " + String(n).slice(-4) : "—");
const initialsOf = (name) =>
  (name || "?").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();

function ViewField({ label, value }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: "11px", fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: "3px" }}>{label}</div>
      <div style={{ fontSize: "14px", color: "#1e2d1e", fontWeight: 500, wordBreak: "break-word" }}>{value}</div>
    </div>
  );
}

function ViewSection({ title, children }) {
  return (
    <div style={{ border: "1px solid #eaf1ec", borderRadius: "12px", padding: "16px 18px", background: "#fff" }}>
      <div style={{ fontSize: "13px", fontWeight: 700, color: "#2d6a4f", marginBottom: "14px", paddingBottom: "8px", borderBottom: "1px solid #f0f4f1" }}>{title}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 18px" }}>{children}</div>
    </div>
  );
}

function UserViewModal({ user, onClose, onEdit }) {
  const isActive = user.status !== "inactive";
  const roleColors = user.role === "admin" ? ["#dcfce7", "#166534"] : user.role === "manager" ? ["#dbeafe", "#1d4ed8"] : ["#fef9c3", "#854d0e"];
  const pct = (v) => (v === null || v === undefined || v === "" ? "—" : `${Number(v)}%`);
  const salary = user.basic_salary != null && user.basic_salary !== ""
    ? `₹ ${Number(user.basic_salary).toLocaleString("en-IN")} / ${(user.salary_period || "Per Month").replace("Per ", "")}`
    : "—";

  return (
    <div style={overlay} onClick={onClose}>
      <div style={{ ...modalBox, padding: 0, maxWidth: "780px", maxHeight: "90vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{ background: "linear-gradient(135deg,#1a4731,#2d6a4f)", padding: "26px 30px", borderRadius: "16px 16px 0 0", display: "flex", alignItems: "center", gap: "18px", position: "relative" }}>
          <div style={{ width: 66, height: 66, borderRadius: "50%", background: "rgba(255,255,255,0.18)", border: "2px solid rgba(255,255,255,0.45)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "24px", fontWeight: 800, flexShrink: 0 }}>
            {initialsOf(user.full_name || user.email)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: "#fff", fontSize: "22px", fontWeight: 800 }}>{user.full_name || user.email}</div>
            <div style={{ color: "rgba(255,255,255,0.8)", fontSize: "13px", marginTop: "2px" }}>{user.email}</div>
            <div style={{ display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" }}>
              <span style={{ padding: "3px 12px", borderRadius: "20px", fontSize: "12px", fontWeight: 700, background: roleColors[0], color: roleColors[1] }}>{user.role || "-"}</span>
              <span style={{ padding: "3px 12px", borderRadius: "20px", fontSize: "12px", fontWeight: 700, background: isActive ? "#dcfce7" : "#fef2f2", color: isActive ? "#166534" : "#dc2626" }}>{isActive ? "Active" : "Inactive"}</span>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ position: "absolute", top: 14, right: 18, border: "none", background: "rgba(255,255,255,0.15)", color: "#fff", width: 32, height: 32, borderRadius: "50%", fontSize: "18px", cursor: "pointer" }}>×</button>
        </div>

        <div style={{ padding: "22px 30px 26px", background: "#f8fbf9", borderRadius: "0 0 16px 16px" }}>
          {/* Quick stats */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px", marginBottom: "18px" }}>
            {[
              { label: "Sales Commission", value: pct(user.sales_commission_pct) },
              { label: "Max Sales Discount", value: pct(user.max_discount_pct) },
              { label: "Basic Salary", value: salary },
            ].map((s) => (
              <div key={s.label} style={{ background: "#fff", border: "1px solid #eaf1ec", borderRadius: "12px", padding: "14px 16px" }}>
                <div style={{ fontSize: "11px", fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.4px" }}>{s.label}</div>
                <div style={{ fontSize: "18px", fontWeight: 800, color: "#1e2d1e", marginTop: "4px" }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gap: "14px" }}>
            <ViewSection title="Contact & Employment">
              <ViewField label="Email" value={dash(user.email)} />
              <ViewField label="Mobile" value={dash(user.phone)} />
              <ViewField label="Department" value={dash(user.department)} />
              <ViewField label="Designation" value={dash(user.designation)} />
              <ViewField label="Member Since" value={fmtDate(user.created_at)} />
            </ViewSection>

            <ViewSection title="Personal Details">
              <ViewField label="Date of Birth" value={fmtDate(user.dob)} />
              <ViewField label="Gender" value={dash(user.gender)} />
              <ViewField label="Marital Status" value={dash(user.marital_status)} />
              <div />
              <ViewField label="Permanent Address" value={dash(user.permanent_address)} />
              <ViewField label="Current Address" value={dash(user.current_address)} />
            </ViewSection>

            <ViewSection title="Bank Details">
              <ViewField label="Account Holder" value={dash(user.account_holder)} />
              <ViewField label="Account Number" value={maskAcc(user.account_number)} />
              <ViewField label="Bank Name" value={dash(user.bank_name)} />
              <ViewField label="Bank Identifier Code" value={dash(user.bank_code)} />
              <ViewField label="Branch" value={dash(user.branch)} />
            </ViewSection>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
            {onEdit && <button onClick={onEdit} style={secondaryBtnStyle}>✏️ Edit User</button>}
            <button onClick={onClose} style={primaryBtnStyle}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}