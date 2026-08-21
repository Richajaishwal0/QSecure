const form = document.getElementById("predictionForm");
const predictButton = document.getElementById("predictButton");
const reportSection = document.getElementById("reportSection");
const reportBody = document.getElementById("reportBody");
const reportTimestamp = document.getElementById("reportTimestamp");
const statusPanel = document.getElementById("statusPanel");
const apiBaseUrl = (window.APP_CONFIG && window.APP_CONFIG.apiBaseUrl) || "";

// ── Presets ───────────────────────────────────────────────────────────────────
const PRESETS = {
  // Score=63 | Cat=High | PQC=ML-KEM
  "bank-payment": {
    Current_Key_Size: 2048, Current_Cryptographic_Algorithm: "RSA-2048", Crypto_Purpose: "TLS",
    Certificate_Age_Days: 365, Certificate_Expiry_Days: 90, Asset_Type: "Web Server",
    Environment: "Production", Cloud_Provider: "AWS", Region: "us-east-1",
    Operating_System: "Linux (Ubuntu)", Internet_Facing: "Yes", Dependency_Count: 8,
    Daily_Connections: 30000, Daily_Transactions: 10000, Business_Unit: "Payments",
    Criticality: "High", Business_Impact: "High", Data_Sensitivity: "Confidential",
    Compliance: "PCI-DSS", Historical_Security_Incidents: 1, Historical_Upgrade_Success_Rate: 0.85,
    Confidentiality_Lifetime_Years: 5, Estimated_Downtime_Hours: 2, Estimated_Migration_Cost_USD: 15000,
    Blast_Radius: "Medium", Legacy_System: "No", Performance_Constraint: "Low",
    Migration_Complexity: "Low", Team_Readiness: "High",
  },
  // Score=87 | Cat=Critical | PQC=ML-DSA
  "app-signing": {
    Current_Key_Size: 2048, Current_Cryptographic_Algorithm: "RSA-2048", Crypto_Purpose: "Code Signing",
    Certificate_Age_Days: 365, Certificate_Expiry_Days: 90, Asset_Type: "Code Signing Server",
    Environment: "Production", Cloud_Provider: "AWS", Region: "us-east-1",
    Operating_System: "Linux (Ubuntu)", Internet_Facing: "Yes", Dependency_Count: 10,
    Daily_Connections: 50000, Daily_Transactions: 20000, Business_Unit: "Security",
    Criticality: "High", Business_Impact: "High", Data_Sensitivity: "Restricted",
    Compliance: "ISO27001", Historical_Security_Incidents: 2, Historical_Upgrade_Success_Rate: 0.75,
    Confidentiality_Lifetime_Years: 8, Estimated_Downtime_Hours: 4, Estimated_Migration_Cost_USD: 20000,
    Blast_Radius: "High", Legacy_System: "No", Performance_Constraint: "Medium",
    Migration_Complexity: "Medium", Team_Readiness: "Medium",
  },
  // Score=63 | Cat=Very High | PQC=Hybrid
  "hospital-records": {
    Current_Key_Size: 2048, Current_Cryptographic_Algorithm: "ECC P-256", Crypto_Purpose: "Data-at-Rest",
    Certificate_Age_Days: 365, Certificate_Expiry_Days: 90, Asset_Type: "Database",
    Environment: "Production", Cloud_Provider: "AWS", Region: "us-east-1",
    Operating_System: "Linux (Ubuntu)", Internet_Facing: "No", Dependency_Count: 10,
    Daily_Connections: 50000, Daily_Transactions: 20000, Business_Unit: "Data Platform",
    Criticality: "High", Business_Impact: "High", Data_Sensitivity: "Restricted",
    Compliance: "HIPAA", Historical_Security_Incidents: 2, Historical_Upgrade_Success_Rate: 0.75,
    Confidentiality_Lifetime_Years: 8, Estimated_Downtime_Hours: 4, Estimated_Migration_Cost_USD: 20000,
    Blast_Radius: "High", Legacy_System: "Yes", Performance_Constraint: "Medium",
    Migration_Complexity: "Low", Team_Readiness: "Low",
  },
  // Score=37 | Cat=Moderate | PQC=ML-KEM
  "online-shop": {
    Current_Key_Size: 256, Current_Cryptographic_Algorithm: "AES-256", Crypto_Purpose: "TLS",
    Certificate_Age_Days: 90, Certificate_Expiry_Days: 275, Asset_Type: "Web Server",
    Environment: "Production", Cloud_Provider: "AWS", Region: "us-east-1",
    Operating_System: "Linux (Ubuntu)", Internet_Facing: "Yes", Dependency_Count: 5,
    Daily_Connections: 10000, Daily_Transactions: 2500, Business_Unit: "Retail",
    Criticality: "Low", Business_Impact: "Low", Data_Sensitivity: "Confidential",
    Compliance: "PCI-DSS", Historical_Security_Incidents: 0, Historical_Upgrade_Success_Rate: 0.9,
    Confidentiality_Lifetime_Years: 3, Estimated_Downtime_Hours: 1, Estimated_Migration_Cost_USD: 5000,
    Blast_Radius: "Low", Legacy_System: "No", Performance_Constraint: "Low",
    Migration_Complexity: "Low", Team_Readiness: "High",
  },
  // Score=13 | Cat=Low | PQC=No Change
  "school-portal": {
    Current_Key_Size: 256, Current_Cryptographic_Algorithm: "AES-256", Crypto_Purpose: "Data-at-Rest",
    Certificate_Age_Days: 30, Certificate_Expiry_Days: 335, Asset_Type: "Web Server",
    Environment: "Production", Cloud_Provider: "AWS", Region: "us-east-1",
    Operating_System: "Linux (Ubuntu)", Internet_Facing: "Yes", Dependency_Count: 3,
    Daily_Connections: 5000, Daily_Transactions: 2000, Business_Unit: "Engineering",
    Criticality: "Low", Business_Impact: "Low", Data_Sensitivity: "Internal",
    Compliance: "ISO27001", Historical_Security_Incidents: 0, Historical_Upgrade_Success_Rate: 0.98,
    Confidentiality_Lifetime_Years: 3, Estimated_Downtime_Hours: 0.5, Estimated_Migration_Cost_USD: 2000,
    Blast_Radius: "Low", Legacy_System: "No", Performance_Constraint: "Low",
    Migration_Complexity: "Low", Team_Readiness: "High",
  },
};

function applyPreset(key) {
  const data = PRESETS[key];
  if (!data) return;
  Object.entries(data).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  });
}

applyPreset("bank-payment");

document.querySelectorAll(".scenario-card[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".scenario-card").forEach(c => c.classList.remove("active"));
    btn.classList.add("active");
    applyPreset(btn.dataset.preset);
  });
});

document.querySelectorAll(".chip-btn[data-field]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const el = document.getElementById(btn.dataset.field);
    if (el) el.value = btn.dataset.val;
  });
});

document.getElementById("resetButton").addEventListener("click", () => {
  form.reset();
  document.querySelectorAll(".scenario-card").forEach(c => c.classList.remove("active"));
  document.querySelector(".scenario-card[data-preset='bank-payment']").classList.add("active");
  applyPreset("bank-payment");
  reportSection.classList.add("hidden");
  showIdle();
});

function showIdle() {
  statusPanel.className = "status-panel";
  statusPanel.innerHTML = `
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
    <p>Fill in the form above and click <strong>Run Assessment</strong> to generate a quantum risk prediction.</p>`;
}

// ── Payload ───────────────────────────────────────────────────────────────────
function buildPayload() {
  const payload = {};
  form.querySelectorAll("input[id], select[id]").forEach((field) => {
    const raw = field.value.trim();
    payload[field.id] = field.type === "number" ? (raw === "" ? null : Number(raw)) : (raw === "" ? null : raw);
  });
  return payload;
}

// ── Risk helpers ──────────────────────────────────────────────────────────────
// Maps model's risk_category output → UI level class
function categoryToLevel(cat) {
  const map = { "critical": "critical", "very high": "critical", "high": "high", "moderate": "medium", "low": "low" };
  return map[(cat || "").toLowerCase()] || "medium";
}

function scoreToLevel(score) {
  if (score >= 75) return "critical";
  if (score >= 50) return "high";
  if (score >= 25) return "medium";
  return "low";
}

const RISK_LABELS = { critical: "Critical Risk", high: "High Risk", medium: "Moderate Risk", low: "Low Risk" };

// Maps model's pqc_algorithm output → display info
// Model classes: 'Hybrid', 'ML-DSA', 'ML-KEM', 'No Change'


// ── Report renderer ───────────────────────────────────────────────────────────
function renderReport(data) {
  const score    = typeof data.quantum_risk_score === "number" ? Math.round(data.quantum_risk_score) : null;
  const category = data.risk_category || "";
  const pqcAlgo  = data.recommended_pqc_algorithm || "";
  // Determine display level — prefer model's category, fallback to score
  const level = category ? categoryToLevel(category) : (score !== null ? scoreToLevel(score) : "medium");

  // Score bar width
  const barWidth = score !== null ? score : 0;

  reportTimestamp.textContent = `Generated ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`;

  reportBody.innerHTML = `
    <div class="result-hero">

      <div class="risk-card ${level}">
        <div class="risk-label">Quantum Risk Score</div>
        <div class="risk-score-row">
          <span class="risk-score">${score !== null ? score : "—"}</span>
          ${score !== null ? `<span class="risk-score-max">/100</span>` : ""}
        </div>
        <div class="risk-bar-track">
          <div class="risk-bar-fill ${level}" style="width:${barWidth}%"></div>
        </div>
        <div class="risk-rating">${RISK_LABELS[level]}</div>
        <div class="risk-category-row">
          <span class="risk-cat-label">Model Category:</span>
          <span class="badge badge-${level}">${category || "—"}</span>
        </div>
      </div>

      <div class="pqc-card">
        <div class="pqc-label">Recommended PQC Algorithm</div>
        <div class="pqc-name">${pqcAlgo || "—"}</div>
      </div>

    </div>
  `;

  reportSection.classList.remove("hidden");
  reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ── Submit ────────────────────────────────────────────────────────────────────
form.addEventListener("submit", async (e) => {
  e.preventDefault();

  predictButton.disabled = true;
  predictButton.classList.add("loading");
  reportSection.classList.add("hidden");
  statusPanel.className = "status-panel";
  statusPanel.innerHTML = `
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
    <p>Running assessment…</p>`;

  try {
    const payload = buildPayload();
    const url = `${apiBaseUrl}/predict`.replace(/([^:]\/)\/+/g, "$1");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || "Prediction request failed.");

    statusPanel.classList.add("hidden");
    renderReport(data);

  } catch (err) {
    statusPanel.className = "status-panel error";
    statusPanel.innerHTML = `
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      <p><strong>Error:</strong> ${err.message}</p>`;
    console.error(err);
  } finally {
    predictButton.disabled = false;
    predictButton.classList.remove("loading");
  }
});

// ── Bulk Upload ───────────────────────────────────────────────────────────────
const bulkDrop     = document.getElementById("bulkDrop");
const bulkFile     = document.getElementById("bulkFile");
const bulkFileName = document.getElementById("bulkFileName");
const bulkError    = document.getElementById("bulkError");
const bulkResults  = document.getElementById("bulkResults");
const bulkTable    = document.getElementById("bulkTable");
const bulkTableHead = document.getElementById("bulkTableHead");
const bulkTableBody = document.getElementById("bulkTableBody");
const bulkResultCount = document.getElementById("bulkResultCount");
const bulkExport   = document.getElementById("bulkExport");

let lastBulkFile = null;

const OUTPUT_COLS = ["Quantum_Risk_Score", "Risk_Category", "Recommended_PQC_Algorithm"];

bulkDrop.addEventListener("dragover", e => { e.preventDefault(); bulkDrop.classList.add("drag-over"); });
bulkDrop.addEventListener("dragleave", () => bulkDrop.classList.remove("drag-over"));
bulkDrop.addEventListener("drop", e => {
  e.preventDefault();
  bulkDrop.classList.remove("drag-over");
  const file = e.dataTransfer.files[0];
  if (file) handleBulkFile(file);
});

bulkFile.addEventListener("change", () => {
  if (bulkFile.files[0]) handleBulkFile(bulkFile.files[0]);
});

async function handleBulkFile(file) {
  if (!file.name.endsWith(".xlsx")) {
    showBulkError("Only .xlsx files are supported.");
    return;
  }
  lastBulkFile = file;
  bulkFileName.textContent = `📄 ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  bulkFileName.classList.remove("hidden");
  bulkError.classList.add("hidden");
  bulkResults.classList.add("hidden");

  const formData = new FormData();
  formData.append("file", file);

  bulkDrop.classList.add("loading");
  try {
    const url = `${apiBaseUrl}/predict-batch`.replace(/([^:]\/)\/+/g, "$1");
    const res = await fetch(url, { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || "Batch prediction failed.");
    renderBulkResults(data.results);
  } catch (err) {
    showBulkError(err.message);
  } finally {
    bulkDrop.classList.remove("loading");
  }
}

function renderBulkResults(results) {
  bulkResultCount.textContent = `${results.length} asset${results.length !== 1 ? "s" : ""} assessed`;

  // Header: output columns only
  bulkTableHead.innerHTML = `<tr>
    <th>#</th>
    <th>Risk Score</th>
    <th>Risk Category</th>
    <th>Recommended PQC</th>
  </tr>`;

  bulkTableBody.innerHTML = results.map((r, i) => {
    const level = categoryToLevel(r.risk_category);
    return `<tr>
      <td>${i + 1}</td>
      <td><span class="bulk-score bulk-score-${level}">${r.quantum_risk_score}</span></td>
      <td><span class="badge badge-${level}">${r.risk_category}</span></td>
      <td><span class="bulk-pqc">${r.recommended_pqc_algorithm}</span></td>
    </tr>`;
  }).join("");

  bulkResults.classList.remove("hidden");
}

function showBulkError(msg) {
  bulkError.textContent = `Error: ${msg}`;
  bulkError.classList.remove("hidden");
}

bulkExport.addEventListener("click", async () => {
  if (!lastBulkFile) return;
  const formData = new FormData();
  formData.append("file", lastBulkFile);
  const url = `${apiBaseUrl}/download-batch`.replace(/([^:]\/)\/+/g, "$1");
  const res = await fetch(url, { method: "POST", body: formData });
  if (!res.ok) { showBulkError("Export failed."); return; }
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "qsecure_batch_results.xlsx";
  a.click();
});
