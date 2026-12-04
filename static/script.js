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

let currentActivePreset = "bank-payment";

function applyPreset(key) {
  currentActivePreset = key;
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
    if (el) {
      el.value = btn.dataset.val;
      currentActivePreset = null;
      document.querySelectorAll(".scenario-card").forEach(c => c.classList.remove("active"));
    }
  });
});

form.addEventListener("input", () => {
  currentActivePreset = null;
  document.querySelectorAll(".scenario-card").forEach(c => c.classList.remove("active"));
});

form.addEventListener("change", () => {
  currentActivePreset = null;
  document.querySelectorAll(".scenario-card").forEach(c => c.classList.remove("active"));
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
  if (currentActivePreset) {
    payload["_preset"] = currentActivePreset;
  }
  return payload;
}

// ── Risk & Priority helpers ──────────────────────────────────────────────────
// Maps model's risk_category output → UI level class
function categoryToLevel(cat) {
  const map = { "critical": "critical", "very high": "critical", "high": "high", "moderate": "medium", "medium": "medium", "low": "low" };
  return map[(cat || "").toLowerCase()] || "medium";
}

function priorityToLevel(pri) {
  const map = { "immediate": "critical", "critical": "critical", "high": "high", "medium": "medium", "moderate": "medium", "low": "low" };
  return map[(pri || "").toLowerCase()] || "medium";
}

function scoreToLevel(score) {
  if (score >= 75) return "critical";
  if (score >= 50) return "high";
  if (score >= 25) return "medium";
  return "low";
}

const RISK_LABELS = { critical: "Critical Risk", high: "High Risk", medium: "Moderate Risk", low: "Low Risk" };

// ── Report renderer ───────────────────────────────────────────────────────────
let _qsecRadarChart = null;
let _qsecBarChart = null;
let lastAssessmentData = null;
let lastAssessmentPayload = null;

function renderReport(data, payload = {}) {
  lastAssessmentData = data;
  lastAssessmentPayload = payload;

  const score = typeof data.quantum_risk_score === "number" ? Math.round(data.quantum_risk_score) : null;
  const category = data.risk_category || "";
  const priority = data.migration_priority || (score !== null ? (score >= 75 ? "Immediate" : score >= 50 ? "High" : score >= 25 ? "Medium" : "Low") : "Medium");
  const duration = data.migration_duration || "1 - 3 Months";
  const pqc = data.pqc_recommendation || "";

  const level = category ? categoryToLevel(category) : (score !== null ? scoreToLevel(score) : "medium");
  const priLevel = priorityToLevel(priority);
  reportTimestamp.textContent = `Generated ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`;

  const priorityDescriptions = {
    critical: "Urgent transition required. Classically weak or high-risk asset exposed to immediate Shor's / SNDL threats.",
    high: "High priority migration. Initiate PQC algorithm upgrade and hybrid deployment within upcoming sprint cycles.",
    medium: "Moderate priority. Plan cryptographic agility and replacement during scheduled infrastructure maintenance.",
    low: "Low urgency. Asset uses quantum-safe cryptography or operates in low-exposure non-critical scope."
  };

  const colorMap = {
    critical: "#ef4444",
    high: "#f97316",
    medium: "#eab308",
    low: "#10b981"
  };

  // Semi-circular gauge computation (radius = 50, arc length = PI * 50 = 157.08)
  const gaugeRadius = 50;
  const gaugeArcLen = Math.PI * gaugeRadius; // ~157.08
  const scoreVal = score !== null ? Math.min(100, Math.max(0, score)) : 0;
  const strokeDashoffset = gaugeArcLen * (1 - scoreVal / 100);
  const strokeColor = colorMap[level] || "#f97316";

  // Visual Breakdown Dimensions
  const breakdown = data.risk_breakdown || {
    crypto_vulnerability: scoreVal,
    data_sensitivity: Math.min(100, scoreVal * 0.9),
    exposure_surface: 60.0,
    operational_complexity: 50.0,
    sndl_threat: scoreVal
  };

  // Explainable AI metrics
  const xai = data.explainable_ai || {
    summary: `The evaluated asset produced a Quantum Risk Score of ${score}/100 (${category} Risk). Cryptographic vulnerability, confidentiality lifetime, and attack surface exposure are the primary determining factors.`,
    priority_rationale: priorityDescriptions[priLevel] || "",
    duration_justification: `Estimated at ${duration} based on asset type architecture and dependency count.`,
    drivers: [
      { feature: "Cryptographic Algorithm", val: "RSA-2048", impact: "+42%", direction: "increase", badge: "Primary Vulnerability", detail: "Vulnerable to Shor's algorithm. Quantum computers will break key exchange and signature authenticity." },
      { feature: "Data Sensitivity & Criticality", val: "Confidential", impact: "+24%", direction: "increase", badge: "High Impact", detail: "Confidential classification elevates data breach severity." },
      { feature: "SNDL Harvest Window", val: "Multi-Year Horizon", impact: "+20%", direction: "increase", badge: "Harvest Risk", detail: "Confidentiality lifespan makes ciphertext vulnerable to Store-Now-Decrypt-Later interception today." },
      { feature: "Attack Surface Exposure", val: "Production Endpoint", impact: "+14%", direction: "increase", badge: "Exposed Surface", detail: "Active endpoint is exposed to network interception and traffic capture." }
    ]
  };

  reportBody.innerHTML = `
    <!-- ── 1. Top Hero Metric Cards ── -->
    <div class="result-hero-grid">
      <!-- 1. Quantum Risk Gauge Card -->
      <div class="risk-card ${level}">
        <div class="risk-label">Quantum Risk Assessment</div>
        <div class="risk-gauge-wrap">
          <svg class="gauge-svg" viewBox="0 0 120 70">
            <!-- Background Arc -->
            <path class="gauge-bg-arc" d="M 10 60 A 50 50 0 0 1 110 60" />
            <!-- Value Arc -->
            <path class="gauge-value-arc" d="M 10 60 A 50 50 0 0 1 110 60"
              style="stroke: ${strokeColor}; stroke-dasharray: ${gaugeArcLen}; stroke-dashoffset: ${strokeDashoffset};" />
          </svg>
          <div class="gauge-center-text">
            <span class="risk-score">${score !== null ? score : "—"}</span>
            ${score !== null ? `<span class="risk-score-max">/100</span>` : ""}
          </div>
        </div>
        <div class="risk-rating">${RISK_LABELS[level]}</div>
        <div class="risk-category-row">
          <span class="risk-cat-label">Risk Category:</span>
          <span class="badge badge-${level}">${category || "—"}</span>
        </div>
      </div>

      <!-- 2. Migration Priority Card -->
      <div class="priority-card ${priLevel}">
        <div class="card-header-tag">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
          </svg>
          Migration Priority
        </div>
        <div class="priority-value-row">
          <span class="priority-badge-lg badge-${priLevel}">
            <span class="pulsing-dot" style="background: ${strokeColor};"></span>
            ${priority}
          </span>
        </div>
        <p class="priority-desc">${priorityDescriptions[priLevel] || ""}</p>
      </div>

      <!-- 3. Migration Duration Card -->
      <div class="duration-card">
        <div class="card-header-tag">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"></circle>
            <polyline points="12 6 12 12 16 14"></polyline>
          </svg>
          Estimated Migration Duration
        </div>
        <div class="duration-value-row">
          <span class="duration-value">${duration}</span>
        </div>
        <p class="duration-desc">Calculated based on asset architecture, operational dependencies, legacy state, and readiness.</p>
      </div>
    </div>

    <!-- ── 2. PQC Recommendation Banner ── -->
    ${pqc ? `
      <div class="pqc-rec-banner">
        <div class="pqc-rec-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          </svg>
        </div>
        <div class="pqc-rec-content">
          <div class="pqc-rec-title">Post-Quantum Cryptography (PQC) Recommendation</div>
          <div class="pqc-rec-text">${pqc}</div>
        </div>
      </div>
    ` : ""}

    <!-- ── 3. Presentation Visual Charts Grid ── -->
    <div class="report-charts-grid">
      <!-- Diagram 1: Multi-Axis Risk Vector Radar Chart -->
      <div class="chart-card">
        <div class="chart-card-header">
          <div class="chart-card-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
            Risk Vector Signature
          </div>
          <span class="chart-card-sub">Multi-Axis Threat Profile</span>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="riskRadarCanvas"></canvas>
        </div>
      </div>

      <!-- Diagram 2: Security Dimension Benchmark Bar Chart -->
      <div class="chart-card">
        <div class="chart-card-header">
          <div class="chart-card-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="20" x2="18" y2="10"></line>
              <line x1="12" y1="20" x2="12" y2="4"></line>
              <line x1="6" y1="20" x2="6" y2="14"></line>
            </svg>
            Security Dimension Breakdown
          </div>
          <span class="chart-card-sub">0–100 Factor Scale</span>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="riskBarCanvas"></canvas>
        </div>
      </div>
    </div>

    <!-- ── 4. Explainable AI (XAI) Attribution & Decision Rationale ── -->
    <div class="xai-card">
      <div class="xai-header">
        <div class="xai-title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
          </svg>
          Explainable AI (XAI) Decision Rationale
        </div>
        <span class="xai-badge-pill">Model Explainability</span>
      </div>
      <div class="xai-summary-box">
        <strong>Assessment Explanation:</strong> ${xai.summary}
      </div>
      <div class="xai-drivers-grid">
        ${xai.drivers.map(d => `
          <div class="xai-driver-card">
            <div class="xai-driver-top">
              <span class="xai-driver-feature">${d.feature}</span>
              <span class="xai-impact-badge ${d.direction}">${d.impact} (${d.badge})</span>
            </div>
            <div class="xai-driver-val">${d.val}</div>
            <p class="xai-driver-desc">${d.detail}</p>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  reportSection.classList.remove("hidden");
  reportSection.scrollIntoView({ behavior: "smooth", block: "start" });

  // Initialize Chart.js diagrams
  try {
    if (_qsecRadarChart) { _qsecRadarChart.destroy(); _qsecRadarChart = null; }
    if (_qsecBarChart) { _qsecBarChart.destroy(); _qsecBarChart = null; }

    const radarCtx = document.getElementById("riskRadarCanvas");
    const barCtx = document.getElementById("riskBarCanvas");

    if (radarCtx && typeof Chart !== "undefined") {
      _qsecRadarChart = new Chart(radarCtx, {
        type: "radar",
        data: {
          labels: ["Crypto Vulnerability", "Data Sensitivity", "Attack Exposure", "Operational Complexity", "SNDL Threat"],
          datasets: [{
            label: "Risk Factor Score",
            data: [
              breakdown.crypto_vulnerability,
              breakdown.data_sensitivity,
              breakdown.exposure_surface,
              breakdown.operational_complexity,
              breakdown.sndl_threat
            ],
            backgroundColor: level === "critical" ? "rgba(239, 68, 68, 0.25)" : level === "high" ? "rgba(249, 115, 22, 0.25)" : level === "medium" ? "rgba(234, 179, 8, 0.25)" : "rgba(16, 185, 129, 0.25)",
            borderColor: strokeColor,
            borderWidth: 2.5,
            pointBackgroundColor: strokeColor,
            pointBorderColor: "#ffffff",
            pointHoverBackgroundColor: "#ffffff",
            pointHoverBorderColor: strokeColor,
            pointRadius: 4,
            pointHoverRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            r: {
              min: 0,
              max: 100,
              ticks: { stepSize: 25, font: { size: 9 }, backdropColor: "transparent" },
              pointLabels: { font: { size: 10, weight: "600" } },
              grid: { color: "rgba(0,0,0,0.06)" }
            }
          },
          plugins: {
            legend: { display: false }
          }
        }
      });
    }

    if (barCtx && typeof Chart !== "undefined") {
      const barLabels = ["Crypto Vuln", "Sensitivity", "Exposure", "Complexity", "SNDL Threat"];
      const barData = [
        breakdown.crypto_vulnerability,
        breakdown.data_sensitivity,
        breakdown.exposure_surface,
        breakdown.operational_complexity,
        breakdown.sndl_threat
      ];
      const barColors = barData.map(v => v >= 75 ? "#ef4444" : v >= 50 ? "#f97316" : v >= 25 ? "#eab308" : "#10b981");

      _qsecBarChart = new Chart(barCtx, {
        type: "bar",
        data: {
          labels: barLabels,
          datasets: [{
            label: "Score",
            data: barData,
            backgroundColor: barColors,
            borderRadius: 6,
            maxBarThickness: 28
          }]
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              min: 0,
              max: 100,
              ticks: { stepSize: 25, font: { size: 10 } },
              grid: { color: "rgba(0,0,0,0.06)" }
            },
            y: {
              ticks: { font: { size: 10, weight: "600" } },
              grid: { display: false }
            }
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => `Score: ${ctx.parsed.x}/100`
              }
            }
          }
        }
      });
    }
  } catch (err) {
    console.warn("Chart rendering error:", err);
  }
}

// ── Executive Audit Report Modal Generator ─────────────────────────────────────
const auditReportModal = document.getElementById("auditReportModal");
const auditReportContent = document.getElementById("auditReportContent");
const openAuditReportBtn = document.getElementById("openAuditReportBtn");
const auditModalCloseBtn = document.getElementById("auditModalCloseBtn");
const auditModalCloseBtn2 = document.getElementById("auditModalCloseBtn2");
const auditPrintBtn = document.getElementById("auditPrintBtn");
const auditCopyMarkdownBtn = document.getElementById("auditCopyMarkdownBtn");

function buildExecutiveReportHTML(data, payload) {
  const score = typeof data.quantum_risk_score === "number" ? Math.round(data.quantum_risk_score) : "—";
  const category = data.risk_category || "—";
  const priority = data.migration_priority || "—";
  const duration = data.migration_duration || "—";
  const pqc = data.pqc_recommendation || "—";
  const level = categoryToLevel(category);
  const xai = data.explainable_ai || {
    summary: "Comprehensive quantum vulnerability assessment based on cryptographic architecture.",
    priority_rationale: "Assigned according to algorithmic resistance and operational scope.",
    duration_justification: "Calculated based on dependency topology and implementation scope.",
    drivers: []
  };

  const algo = payload.Current_Cryptographic_Algorithm || document.getElementById("Current_Cryptographic_Algorithm")?.value || "RSA-2048";
  const keySize = payload.Current_Key_Size || document.getElementById("Current_Key_Size")?.value || "2048";
  const purpose = payload.Crypto_Purpose || document.getElementById("Crypto_Purpose")?.value || "TLS";
  const env = payload.Environment || document.getElementById("Environment")?.value || "Production";
  const sens = payload.Data_Sensitivity || document.getElementById("Data_Sensitivity")?.value || "Confidential";
  const crit = payload.Criticality || document.getElementById("Criticality")?.value || "High";
  const impact = payload.Business_Impact || document.getElementById("Business_Impact")?.value || "High";
  const legacy = payload.Legacy_System || document.getElementById("Legacy_System")?.value || "No";
  const complexity = payload.Migration_Complexity || document.getElementById("Migration_Complexity")?.value || "Medium";
  const docId = `QSEC-AUDIT-${Math.floor(100000 + Math.random() * 900000)}`;

  return `
    <div class="doc-letterhead">
      <div>
        <div class="doc-brand-title">QSecure Quantum Risk Audit &amp; Migration Report</div>
        <div class="doc-brand-sub">Post-Quantum Cryptography (PQC) Readiness Assessment</div>
      </div>
      <div class="doc-meta-right">
        <span class="doc-classification-tag">INTERNAL AUDIT &middot; CONFIDENTIAL</span>
        <div><strong>Document ID:</strong> ${docId}</div>
        <div><strong>Date:</strong> ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</div>
      </div>
    </div>

    <!-- 1. Executive Summary -->
    <div class="doc-section">
      <div class="doc-section-heading">1. Executive Summary &amp; Threat Determination</div>
      <p class="doc-text">${xai.summary}</p>
    </div>

    <!-- 2. Quantum Security Rating Matrix -->
    <div class="doc-section">
      <div class="doc-section-heading">2. Quantum Security Rating &amp; Migration Metrics</div>
      <table class="doc-metrics-table">
        <thead>
          <tr>
            <th style="width: 28%;">Assessment Metric</th>
            <th style="width: 24%;">Evaluated Output</th>
            <th>Technical Impact &amp; Context</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Quantum Risk Score</strong></td>
            <td><strong style="font-size:1.05rem;">${score} / 100</strong> (<span class="badge badge-${level}">${category}</span>)</td>
            <td>Aggregated multi-factor quantum vulnerability rating</td>
          </tr>
          <tr>
            <td><strong>Migration Priority</strong></td>
            <td><strong class="badge badge-${priorityToLevel(priority)}">${priority}</strong></td>
            <td>${xai.priority_rationale}</td>
          </tr>
          <tr>
            <td><strong>Migration Duration</strong></td>
            <td><strong>${duration}</strong></td>
            <td>${xai.duration_justification}</td>
          </tr>
          <tr>
            <td><strong>NIST PQC Target Standard</strong></td>
            <td><strong style="color:#047857;">${pqc}</strong></td>
            <td>NIST FIPS 203 / 204 approved post-quantum cipher suite</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 3. Explainable AI Attribution -->
    <div class="doc-section">
      <div class="doc-section-heading">3. Explainable AI (XAI) Attribution &amp; Key Drivers</div>
      <table class="doc-metrics-table">
        <thead>
          <tr>
            <th style="width: 28%;">Risk Driver</th>
            <th style="width: 24%;">Observed Parameter</th>
            <th style="width: 16%;">Score Impact</th>
            <th>Causal Explanation</th>
          </tr>
        </thead>
        <tbody>
          ${xai.drivers.map(d => `
            <tr>
              <td><strong>${d.feature}</strong></td>
              <td>${d.val}</td>
              <td><span class="xai-impact-badge ${d.direction}">${d.impact}</span></td>
              <td>${d.detail}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>

    <!-- 4. Evaluated Technical Asset Parameters -->
    <div class="doc-section">
      <div class="doc-section-heading">4. Evaluated Asset Technical Parameters</div>
      <table class="doc-metrics-table">
        <tbody>
          <tr>
            <td><strong>Cryptographic Algorithm:</strong> ${algo} (${keySize} bits)</td>
            <td><strong>Crypto Purpose:</strong> ${purpose}</td>
          </tr>
          <tr>
            <td><strong>Environment &amp; Scope:</strong> ${env}</td>
            <td><strong>Data Classification:</strong> ${sens}</td>
          </tr>
          <tr>
            <td><strong>Criticality &amp; Impact:</strong> ${crit} / ${impact}</td>
            <td><strong>Legacy Architecture:</strong> ${legacy} (Complexity: ${complexity})</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 5. Governance & Transition Recommendations -->
    <div class="doc-section">
      <div class="doc-section-heading">5. Governance &amp; Post-Quantum Transition Plan</div>
      <p class="doc-text">
        &bull; <strong>Phase Out Vulnerable Asymmetric Keys:</strong> Classically weak public-key encryption (${algo}) must be scheduled for deprecation prior to cryptanalytic quantum computer milestones.<br/>
        &bull; <strong>Implement Hybrid PQC:</strong> Transition endpoints to dual-mode hybrid cipher suites (Classic + <strong>${pqc}</strong>) to satisfy interoperability standards while securing against Store-Now-Decrypt-Later harvesting.<br/>
        &bull; <strong>Establish Crypto-Agility:</strong> Abstract cryptographic key exchange modules to facilitate seamless algorithmic rotation.
      </p>
    </div>

    <div class="doc-footer-signoff">
      <span>Generated by QSecure Quantum Assessment Engine</span>
      <span>NIST FIPS 203 / 204 Validated Standard</span>
    </div>
  `;
}

function buildMarkdownAuditReport(data, payload) {
  const score = typeof data.quantum_risk_score === "number" ? Math.round(data.quantum_risk_score) : "—";
  const category = data.risk_category || "—";
  const priority = data.migration_priority || "—";
  const duration = data.migration_duration || "—";
  const pqc = data.pqc_recommendation || "—";
  const xai = data.explainable_ai || { summary: "", priority_rationale: "", duration_justification: "", drivers: [] };
  const algo = payload.Current_Cryptographic_Algorithm || "RSA-2048";
  const keySize = payload.Current_Key_Size || "2048";

  return `# QSecure Quantum Risk Audit & Migration Report
**Document ID:** QSEC-AUDIT-${Math.floor(100000 + Math.random() * 900000)}
**Date:** ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
**Classification:** INTERNAL AUDIT · CONFIDENTIAL

---

## 1. Executive Summary & Threat Determination
${xai.summary}

---

## 2. Quantum Security Rating & Migration Metrics
| Metric | Output Value | Context / Rationale |
| :--- | :--- | :--- |
| **Quantum Risk Score** | **${score} / 100** (${category}) | Aggregated multi-factor quantum vulnerability rating |
| **Migration Priority** | **${priority}** | ${xai.priority_rationale} |
| **Estimated Duration** | **${duration}** | ${xai.duration_justification} |
| **NIST PQC Target Standard** | **${pqc}** | FIPS-approved post-quantum cipher suite |

---

## 3. Explainable AI (XAI) Attribution & Key Drivers
| Risk Driver | Parameter Value | Score Impact | Rationale |
| :--- | :--- | :--- | :--- |
${xai.drivers.map(d => `| **${d.feature}** | ${d.val} | ${d.impact} | ${d.detail} |`).join("\n")}

---

## 4. Evaluated Technical Parameters
- **Algorithm & Key Size:** ${algo} (${keySize} bits)
- **Environment:** ${payload.Environment || "Production"}
- **Data Sensitivity:** ${payload.Data_Sensitivity || "Confidential"}
- **Criticality:** ${payload.Criticality || "High"}
- **Legacy System:** ${payload.Legacy_System || "No"}

---

## 5. Post-Quantum Transition Recommendations
1. Decommission classically vulnerable public-key cryptography (${algo}).
2. Deploy **${pqc}** in hybrid configuration for immediate post-quantum security.
3. Establish cryptographic agility across infrastructure endpoints.
`;
}

if (openAuditReportBtn) {
  openAuditReportBtn.addEventListener("click", () => {
    if (!lastAssessmentData) return;
    auditReportContent.innerHTML = buildExecutiveReportHTML(lastAssessmentData, lastAssessmentPayload || {});
    auditReportModal.classList.remove("hidden");
  });
}

function closeAuditModal() {
  if (auditReportModal) auditReportModal.classList.add("hidden");
}

if (auditModalCloseBtn) auditModalCloseBtn.addEventListener("click", closeAuditModal);
if (auditModalCloseBtn2) auditModalCloseBtn2.addEventListener("click", closeAuditModal);
if (auditReportModal) {
  auditReportModal.addEventListener("click", (e) => {
    if (e.target === auditReportModal) closeAuditModal();
  });
}

if (auditPrintBtn) {
  auditPrintBtn.addEventListener("click", () => {
    window.print();
  });
}

if (auditCopyMarkdownBtn) {
  auditCopyMarkdownBtn.addEventListener("click", async () => {
    if (!lastAssessmentData) return;
    const md = buildMarkdownAuditReport(lastAssessmentData, lastAssessmentPayload || {});
    try {
      await navigator.clipboard.writeText(md);
      const originalText = auditCopyMarkdownBtn.innerHTML;
      auditCopyMarkdownBtn.innerHTML = `✓ Copied Report!`;
      setTimeout(() => { auditCopyMarkdownBtn.innerHTML = originalText; }, 2000);
    } catch (err) {
      alert("Failed to copy to clipboard.");
    }
  });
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
    renderReport(data, payload);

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
const bulkDrop = document.getElementById("bulkDrop");
const bulkFile = document.getElementById("bulkFile");
const bulkFileName = document.getElementById("bulkFileName");
const bulkError = document.getElementById("bulkError");
const bulkResults = document.getElementById("bulkResults");
const bulkTable = document.getElementById("bulkTable");
const bulkTableHead = document.getElementById("bulkTableHead");
const bulkTableBody = document.getElementById("bulkTableBody");
const bulkResultCount = document.getElementById("bulkResultCount");
const bulkExport = document.getElementById("bulkExport");

let lastBulkFile = null;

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
  if (!file.name.match(/\.(csv|xlsx|xls)$/i)) {
    showBulkError("Only .csv or .xlsx files are supported.");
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
    <th>Migration Priority</th>
    <th>Migration Duration</th>
  </tr>`;

  bulkTableBody.innerHTML = results.map((r, i) => {
    const catLevel = categoryToLevel(r.risk_category);
    const priLevel = priorityToLevel(r.migration_priority);
    return `<tr>
      <td>${i + 1}</td>
      <td><span class="bulk-score bulk-score-${catLevel}">${r.quantum_risk_score}</span></td>
      <td><span class="badge badge-${catLevel}">${r.risk_category || "—"}</span></td>
      <td><span class="badge badge-${priLevel}">${r.migration_priority || "—"}</span></td>
      <td><span class="duration-pill"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> ${r.migration_duration || "—"}</span></td>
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

// ── Navigation ────────────────────────────────────────────────────────────────
const PAGE_TITLES = {
  assess: "Risk Assessment",
  inventory: "Crypto Inventory",
  monitoring: "Certificate Monitoring",
  history: "Scan History",
  cbom: "CBOM",
};

const PAGE_CRUMBS = {
  assess: "QSecure Workspace",
  inventory: "Crypto Inventory",
  monitoring: "Crypto Inventory / Monitoring",
  history: "Crypto Inventory / Scan History",
  cbom: "Crypto Inventory / CBOM",
};

let currentActiveTab = "assess";

const appShell = document.querySelector(".app-shell");
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const menuToggle = document.getElementById("menuToggle");
const sidebarCollapseBtn = document.getElementById("sidebarCollapseBtn");
const sidebarReopenBtn = document.getElementById("sidebarReopenBtn");

function setDesktopSidebarCollapsed(collapsed) {
  if (!appShell) return;
  appShell.classList.toggle("sidebar-collapsed", collapsed);
  if (sidebarReopenBtn) sidebarReopenBtn.classList.toggle("hidden", !collapsed);
  try { localStorage.setItem("qsecure_sidebar_collapsed", collapsed ? "1" : "0"); } catch (e) { }
}

if (sidebarCollapseBtn) {
  sidebarCollapseBtn.addEventListener("click", () => setDesktopSidebarCollapsed(true));
}
if (sidebarReopenBtn) {
  sidebarReopenBtn.addEventListener("click", () => setDesktopSidebarCollapsed(false));
}
try {
  if (localStorage.getItem("qsecure_sidebar_collapsed") === "1") {
    setDesktopSidebarCollapsed(true);
  }
} catch (e) { }

function closeSidebar() {
  if (sidebar) sidebar.classList.remove("open");
  if (sidebarOverlay) sidebarOverlay.hidden = true;
}

function switchDiscTab(mode) {
  document.querySelectorAll("[data-disctab]").forEach(btn => {
    const active = btn.dataset.disctab === mode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  const domainPane = document.getElementById("discPane-domain");
  const uploadPane = document.getElementById("discPane-upload");
  if (domainPane) domainPane.classList.toggle("hidden", mode !== "domain");
  if (uploadPane) uploadPane.classList.toggle("hidden", mode !== "upload");
}

document.querySelectorAll("[data-disctab]").forEach(btn => {
  btn.addEventListener("click", () => switchDiscTab(btn.dataset.disctab));
});

function switchTab(tabId, updateHash = true) {
  if (tabId === "bulk") tabId = "assess";
  if (tabId === "certupload") {
    tabId = "inventory";
    switchDiscTab("upload");
  }
  if (!PAGE_TITLES[tabId]) tabId = "assess";

  const isInvGroup = ["inventory", "monitoring", "history", "cbom"].includes(tabId);
  document.querySelectorAll(".nav-item").forEach((item) => {
    const t = item.dataset.tab;
    item.classList.toggle("active", t === tabId || (t === "inventory" && isInvGroup));
  });
  document.querySelectorAll(".nav-subitem").forEach((item) => {
    item.classList.toggle("active", item.dataset.tab === tabId);
  });

  document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.add("hidden"));
  const panel = document.getElementById(`tab-${tabId}`);
  if (panel) panel.classList.remove("hidden");

  document.title = `${PAGE_TITLES[tabId]} — QSecure`;

  currentActiveTab = tabId;
  if (tabId === "inventory") {
    loadInventory(currentInvPage);
    loadRecentScans();
    refreshOverviewAndSidebar();
  } else if (tabId === "monitoring") {
    loadMonitoringDashboard();
    refreshOverviewAndSidebar();
  } else if (tabId === "history") {
    loadScanHistory();
    refreshOverviewAndSidebar();
  } else if (tabId === "cbom") {
    enterCbomWorkbench();
    refreshOverviewAndSidebar();
  }
  if (updateHash) history.replaceState(null, "", `#${tabId}`);
  closeSidebar();
}

document.querySelectorAll(".nav-item, .nav-subitem").forEach((item) => {
  item.addEventListener("click", () => switchTab(item.dataset.tab));
});

menuToggle.addEventListener("click", () => {
  const open = sidebar.classList.toggle("open");
  sidebarOverlay.hidden = !open;
});
sidebarOverlay.addEventListener("click", closeSidebar);

window.addEventListener("hashchange", () => {
  switchTab(location.hash.replace("#", "") || "assess", false);
});

// ── Inventory API helpers ─────────────────────────────────────────────────────
function debounce(fn, delay = 250) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

let invAbortController = null;
let currentInvPage = 1;
const INV_PER_PAGE = 50;
let lastAlgorithmsList = [];
let selectedSource = "";
let selectedFile = "";
const currentAssetsMap = new Map();
const selectedAssetIds = new Set();
let currentInvSubtab = "inventory";
let currentCbomExport = null;

function escHtml(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function apiUrl(path) {
  return `${apiBaseUrl}${path}`.replace(/([^:]\/)\/+/g, "$1");
}

function formatUtcShort(isoStr) {
  if (!isoStr) return "—";
  try {
    const d = new Date(isoStr.includes("T") || isoStr.endsWith("Z") ? isoStr : isoStr.replace(" ", "T") + "Z");
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  } catch (e) {
    return isoStr;
  }
}

function expiryCategoryText(a) {
  const s = a.expiry_status || "unknown";
  if (s === "expired") return "Expired";
  if (s === "expiring_soon" || s.startsWith("expiring_")) {
    return a.expiry_days_left != null ? `Expiring (${a.expiry_days_left}d)` : "Expiring Soon";
  }
  if (s === "healthy") return "Healthy";
  return a.expiry_date ? "Recorded" : "Unknown";
}

function statusDotClass(a) {
  const s = a.expiry_status || "unknown";
  if (s === "expired") return "status-expired";
  if (s === "expiring_soon" || s.startsWith("expiring_")) return "status-expiring";
  if (s === "healthy") return "status-healthy";
  return "status-unknown";
}

function expiryBadgeHtml(a) {
  const catText = expiryCategoryText(a);
  const dotCls = statusDotClass(a);
  if (a.expiry_status === "unknown" && !a.expiry_date) return `<span class="status-dot-pill status-unknown">Unavailable</span>`;
  const datePart = a.expiry_date ? `<span class="expiry-date-txt">${escHtml(a.expiry_date)}</span>` : "";
  return `<div class="expiry-stack">${datePart}<span class="status-dot-pill ${dotCls}">${escHtml(catText)}</span></div>`;
}

function showInvFeedback(msg, isError = false) {
  const banner = document.getElementById("invFeedbackBanner");
  if (!banner) return;
  banner.className = isError ? "bulk-error" : "bulk-filename";
  banner.textContent = msg;
  banner.classList.remove("hidden");
  clearTimeout(banner._hideTimer);
  banner._hideTimer = setTimeout(() => banner.classList.add("hidden"), 7000);
}

function updateSelectionUI() {
  const count = selectedAssetIds.size;
  const pill = document.getElementById("invSelectedCountPill");
  const monSelBtn = document.getElementById("monitorSelectedBtn");
  const cbomSelSpan = document.getElementById("cbomSelCount");

  if (pill) {
    pill.textContent = `${count} selected`;
    pill.classList.toggle("hidden", count === 0);
  }
  if (monSelBtn) {
    monSelBtn.classList.toggle("hidden", count === 0);
  }
  if (cbomSelSpan) cbomSelSpan.textContent = String(count);
}

async function refreshOverviewAndSidebar() {
  try {
    const [invRes, monRes] = await Promise.all([
      fetch(apiUrl("/inventory?per_page=200")),
      fetch(apiUrl("/monitoring/dashboard")),
    ]);
    const invData = await invRes.json();
    const monData = await monRes.json();

    if (invData && invData.success) {
      const items = invData.assets || [];
      const total = invData.total ?? items.length;
      let healthy = 0;
      let expiring = 0;
      let expired = 0;
      items.forEach(a => {
        const st = a.expiry_status || "";
        if (st === "healthy") healthy += 1;
        else if (st === "expired") expired += 1;
        else if (st === "expiring_soon" || st.startsWith("expiring_")) expiring += 1;
      });
      const elTotal = document.getElementById("ovStatTotal");
      const elHealthy = document.getElementById("ovStatHealthy");
      const elExp = document.getElementById("ovStatExpiring");
      const elExpired = document.getElementById("ovStatExpired");
      if (elTotal) elTotal.textContent = String(total);
      if (elHealthy) elHealthy.textContent = String(healthy);
      if (elExp) elExp.textContent = String(expiring);
      if (elExpired) elExpired.textContent = String(expired);
    }

    if (monData && monData.success && monData.stats) {
      const badge = document.getElementById("monAlertBadge");
      if (badge) {
        const alerts = (monData.stats.expired || 0) + (monData.stats.expiring_soon || 0) + (monData.stats.failed_scans || 0);
        if (alerts > 0) {
          badge.textContent = String(alerts);
          badge.className = "sidebar-badge";
          badge.classList.remove("hidden");
        } else if ((monData.stats.total_monitored || 0) > 0) {
          badge.textContent = `${monData.stats.total_monitored}`;
          badge.className = "sidebar-badge ok";
          badge.classList.remove("hidden");
        } else {
          badge.classList.add("hidden");
        }
      }
    }
  } catch (e) { }
}

async function refreshMonitoringBadge() {
  return refreshOverviewAndSidebar();
}

async function loadRecentScans() {
  const listEl = document.getElementById("recentScansList");
  if (!listEl) return;
  try {
    const res = await fetch(apiUrl("/monitoring/history"));
    const data = await res.json();
    const snaps = (data && data.snapshots) ? data.snapshots.slice(0, 4) : [];
    if (!snaps.length) {
      listEl.innerHTML = `<div class="recent-scan-empty">No recent scans recorded yet.</div>`;
      return;
    }
    listEl.innerHTML = snaps.map(s => {
      const stCls = s.scan_status === "success" ? "status-healthy" : s.scan_status === "partial" ? "status-expiring" : "status-expired";
      const stTxt = s.scan_status === "success" ? "Completed" : s.scan_status === "partial" ? "Partial" : "Failed";
      return `<div class="recent-scan-row" onclick="openAssetModal(${s.asset_id}, true)" title="Inspect ${escHtml(s.asset_name || s.target)}">
        <div style="min-width:0;flex:1;">
          <div class="recent-scan-host">${escHtml(s.asset_name || s.target)}</div>
          <div class="recent-scan-time">${formatUtcShort(s.scanned_at)}</div>
        </div>
        <span class="status-dot-pill ${stCls}">${stTxt}</span>
      </div>`;
    }).join("");
  } catch (e) {
    listEl.innerHTML = `<div class="recent-scan-empty">Unable to load recent scans.</div>`;
  }
}

const recentScansViewAll = document.getElementById("recentScansViewAll");
if (recentScansViewAll) recentScansViewAll.addEventListener("click", () => switchTab("history"));

function syncOverviewKpiActive(val) {
  document.querySelectorAll(".overview-kpi-card[data-ovfilter]").forEach(card => {
    card.classList.toggle("kpi-active", (card.dataset.ovfilter || "") === val && val !== "");
  });
}

document.querySelectorAll(".overview-kpi-card[data-ovfilter]").forEach(card => {
  card.addEventListener("click", () => {
    const expSel = document.getElementById("invFilterExpiry");
    if (expSel) {
      const nextVal = card.dataset.ovfilter || "";
      expSel.value = expSel.value === nextVal ? "" : nextVal;
      syncOverviewKpiActive(expSel.value);
      loadInventory(1);
    }
  });
});

async function loadInventoryFiles() {
  try {
    const url = `${apiBaseUrl}/inventory/files`.replace(/([^:]\/)\/+/g, "$1");
    const res = await fetch(url);
    const data = await res.json();
    if (!data.success) return;

    // Update source select option counts cleanly
    const srcSel = document.getElementById("invFilterSourceSel");
    if (srcSel && data.counts) {
      const c = data.counts;
      const curSrc = srcSel.value;
      srcSel.innerHTML = `
        <option value="">All Sources (${c.all || 0})</option>
        <option value="discovery">Discovered (${c.discovery || 0})</option>
        <option value="certificate">Certificates (${c.certificate || 0})</option>
        <option value="csv">Spreadsheets (${c.csv || 0})</option>
        <option value="manual">Manual (${c.manual || 0})</option>
      `;
      srcSel.value = curSrc;
    }

    const fileSel = document.getElementById("invFilterFile");
    if (fileSel && data.files) {
      const currentVal = fileSel.value;
      const namedFiles = data.files.filter(f => f.file_id && f.file_id !== "certificate" && f.file_id !== "csv" && f.file_id !== "manual");

      let html = `<option value="">All Targets / Files</option>`;
      namedFiles.forEach(f => {
        const sel = f.file_id === currentVal ? "selected" : "";
        html += `<option value="${escHtml(f.file_id)}" ${sel}>${escHtml(f.display_name)} (${f.asset_count})</option>`;
      });
      fileSel.innerHTML = html;
      fileSel.classList.toggle("hidden", namedFiles.length <= 1);
    }
  } catch (err) {
    console.error("Failed to load inventory files:", err);
  }
}

async function loadInventory(page = 1) {
  if (typeof page === "number") {
    currentInvPage = page;
  } else {
    currentInvPage = 1;
  }

  if (invAbortController) {
    invAbortController.abort();
  }
  invAbortController = new AbortController();

  const q = document.getElementById("invSearch").value.trim();
  const algo = document.getElementById("invFilterAlgo").value;
  const expiry = document.getElementById("invFilterExpiry").value;

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (algo) params.set("algorithm", algo);
  if (expiry) params.set("expiry", expiry);
  if (selectedSource) params.set("source", selectedSource);
  if (selectedFile) params.set("file", selectedFile);
  params.set("page", currentInvPage);
  params.set("per_page", INV_PER_PAGE);

  const url = `${apiBaseUrl}/inventory?${params}`.replace(/([^:]\/)\/+/g, "$1");

  try {
    const res = await fetch(url, { signal: invAbortController.signal });
    const data = await res.json();
    if (!data.success) return;

    // Populate algo filter without rebuilding DOM if list has not changed
    const algoSel = document.getElementById("invFilterAlgo");
    if (algoSel && JSON.stringify(data.algorithms) !== JSON.stringify(lastAlgorithmsList)) {
      lastAlgorithmsList = data.algorithms || [];
      const current = algoSel.value;
      algoSel.innerHTML = `<option value="">All Algorithms</option>` +
        lastAlgorithmsList.map(a => `<option value="${a}" ${a === current ? "selected" : ""}>${a}</option>`).join("");
    }

    renderInventoryTable(data.assets, data.total || 0, data.page || 1, data.pages || 1, data.per_page || INV_PER_PAGE);
    loadInventoryFiles();
    refreshOverviewAndSidebar();
  } catch (err) {
    if (err.name !== "AbortError") {
      console.error("Failed to load inventory:", err);
    }
  }
}

let activeRowMenuAssetId = null;

function getRowActionPortalMenu() {
  let menu = document.getElementById("rowActionPortalMenu");
  if (!menu) {
    menu = document.createElement("div");
    menu.id = "rowActionPortalMenu";
    menu.className = "row-menu-dropdown hidden";
    menu.addEventListener("click", (e) => e.stopPropagation());
    document.body.appendChild(menu);
  }
  return menu;
}

function closeAllRowMenus() {
  activeRowMenuAssetId = null;
  const portal = document.getElementById("rowActionPortalMenu");
  if (portal) portal.classList.add("hidden");
}
document.addEventListener("click", closeAllRowMenus);
window.addEventListener("scroll", closeAllRowMenus, true);
window.addEventListener("resize", closeAllRowMenus);

function toggleRowMenu(evt, assetId) {
  evt.stopPropagation();
  const btn = evt.currentTarget;
  const portal = getRowActionPortalMenu();
  const wasSameOpen = activeRowMenuAssetId === assetId && !portal.classList.contains("hidden");
  closeAllRowMenus();
  if (wasSameOpen) return;

  const asset = currentAssetsMap.get(assetId);
  const canRescan = asset && asset.source === "discovery";
  const monActive = asset && asset.monitored;
  portal.innerHTML = `
    ${canRescan ? `<button type="button" class="row-menu-item" onclick="closeAllRowMenus(); rescanSingleAsset(${assetId})">Rescan Endpoint</button>` : ""}
    <button type="button" class="row-menu-item" onclick="closeAllRowMenus(); toggleAssetMonitoring(${assetId}, ${!monActive})">${monActive ? "Disable Monitoring" : "Enable Monitoring"}</button>
    <button type="button" class="row-menu-item" onclick="closeAllRowMenus(); downloadSingleAsset(${assetId}, 'excel')">Export Excel (.xlsx)</button>
    <button type="button" class="row-menu-item" onclick="closeAllRowMenus(); downloadSingleAsset(${assetId}, 'csv')">Export CSV</button>
    <button type="button" class="row-menu-item" onclick="closeAllRowMenus(); downloadSingleAsset(${assetId}, 'cbom')">Export CBOM (.json)</button>
    <button type="button" class="row-menu-item danger" onclick="closeAllRowMenus(); deleteAsset(${assetId})">Delete Asset</button>
  `;

  portal.style.visibility = "hidden";
  portal.classList.remove("hidden");
  const rect = btn.getBoundingClientRect();
  const menuW = portal.offsetWidth || 170;
  const menuH = portal.offsetHeight || 160;
  const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.right - menuW));
  const fitsBelow = rect.bottom + menuH + 8 <= window.innerHeight;
  const top = fitsBelow ? (rect.bottom + 4) : Math.max(8, rect.top - menuH - 4);
  portal.style.left = `${left}px`;
  portal.style.top = `${top}px`;
  portal.style.visibility = "visible";
  activeRowMenuAssetId = assetId;
}

function sourceDisplayHtml(src, fileName) {
  const map = {
    discovery: { label: "Discovery", icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>` },
    certificate: { label: "Certificate", icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>` },
    csv: { label: "Spreadsheet", icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>` },
    manual: { label: "Manual", icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>` },
  };
  const info = map[src] || map.manual;
  const sub = fileName ? `<span class="cell-sub cell-mono" title="${escHtml(fileName)}">${escHtml(fileName)}</span>` : "";
  return `<span class="source-label-cell">${info.icon}<span>${info.label}</span></span>${sub}`;
}

function renderInventoryTable(assets, total = 0, page = 1, pages = 1, perPage = 50) {
  const tableWrap = document.getElementById("invTableWrap");
  const tbody = document.getElementById("invTableBody");
  const empty = document.getElementById("invEmpty");
  const pagination = document.getElementById("invPagination");
  const pageInfo = document.getElementById("invPageInfo");
  const pageCurrent = document.getElementById("invPageCurrent");
  const prevBtn = document.getElementById("invPrevBtn");
  const nextBtn = document.getElementById("invNextBtn");

  currentAssetsMap.clear();

  if (!assets || !assets.length) {
    tbody.innerHTML = "";
    if (tableWrap) tableWrap.classList.add("hidden");
    if (empty) empty.classList.remove("hidden");
    if (pagination) pagination.classList.add("hidden");
    return;
  }
  if (tableWrap) tableWrap.classList.remove("hidden");
  if (empty) empty.classList.add("hidden");

  const startIndex = (page - 1) * perPage;
  const selectAllEl = document.getElementById("invSelectAll");
  if (selectAllEl) selectAllEl.checked = assets.length > 0 && assets.every(a => selectedAssetIds.has(a.id));

  tbody.innerHTML = assets.map(a => {
    currentAssetsMap.set(a.id, a);
    const src = a.source || "manual";
    const isChecked = selectedAssetIds.has(a.id) ? "checked" : "";
    const tlsCell = a.tls_version
      ? `<span class="tls-ver-pill">${escHtml(a.tls_version)}</span>`
      : `<span class="cell-ellipsis" style="color:var(--text-muted);" title="${escHtml(a.purpose || "")}">${escHtml(a.purpose || "—")}</span>`;
    const algoCell = `<strong>${escHtml(a.algorithm || "—")}</strong>${a.key_size ? `<div class="cell-sub">${escHtml(a.key_size)} bit</div>` : ""}`;
    const domainSub = (a.domain && a.domain !== a.asset_name)
      ? `<div class="cell-sub cell-mono" title="${escHtml(a.domain)}">${escHtml(a.domain)}${a.port && a.port !== 443 ? `:${a.port}` : ""}</div>`
      : "";
    const monTag = a.monitored
      ? `<span class="inv-mon-tag" title="Continuous monitoring enabled (${a.alert_threshold_days || 30}d threshold)">Monitored</span>`
      : "";

    return `<tr>
      <td class="col-check inv-check-col"><input type="checkbox" class="inv-row-check" data-id="${a.id}" ${isChecked} aria-label="Select ${escHtml(a.asset_name || "asset")}" /></td>
      <td class="col-asset">
        <strong class="cell-ellipsis" title="${escHtml(a.asset_name || "")}">${escHtml(a.asset_name || "—")}</strong>
        ${domainSub}
      </td>
      <td class="col-algo">${algoCell}</td>
      <td class="col-tls">${tlsCell}</td>
      <td class="col-expiry">${expiryBadgeHtml(a)}</td>
      <td class="col-source">${sourceDisplayHtml(src, a.file_name)}${monTag}</td>
      <td class="col-actions">
        <div class="inv-action-btns">
          <button type="button" class="act-btn act-btn-primary" onclick="openAssetModal(${a.id}, true)" title="Inspect cryptographic &amp; lifecycle details">Inspect</button>
          <div class="row-menu-wrap">
            <button type="button" class="row-menu-btn" onclick="toggleRowMenu(event, ${a.id})" aria-label="More actions" title="More actions">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
            </button>
          </div>
        </div>
      </td>
    </tr>`;
  }).join("");

  tbody.querySelectorAll(".inv-row-check").forEach(cb => {
    cb.addEventListener("change", () => {
      const id = Number(cb.dataset.id);
      if (cb.checked) selectedAssetIds.add(id);
      else selectedAssetIds.delete(id);
      if (selectAllEl) selectAllEl.checked = assets.length > 0 && assets.every(a => selectedAssetIds.has(a.id));
      updateSelectionUI();
    });
  });
  updateSelectionUI();

  if (pagination) {
    pagination.classList.remove("hidden");
    const endItem = Math.min(startIndex + assets.length, total);
    const startItem = total === 0 ? 0 : startIndex + 1;
    if (pageInfo) pageInfo.textContent = `Showing ${startItem}–${endItem} of ${total} asset${total !== 1 ? "s" : ""}`;
    if (pageCurrent) pageCurrent.textContent = `Page ${page} of ${pages}`;
    if (prevBtn) prevBtn.disabled = page <= 1;
    if (nextBtn) nextBtn.disabled = page >= pages;
  }
}

async function deleteAsset(id) {
  const a = currentAssetsMap.get(id);
  const label = a ? (a.asset_name || `Asset #${id}`) : `Asset #${id}`;
  if (!confirm(`Delete "${label}" from the inventory (including its scan history and change events)?`)) return;
  const url = apiUrl(`/inventory/delete/${id}`);
  await fetch(url, { method: "DELETE" });
  selectedAssetIds.delete(id);
  updateSelectionUI();
  loadInventory(currentInvPage);
  loadRecentScans();
  refreshOverviewAndSidebar();
}

// ── Download Helpers ──────────────────────────────────────────────────────────
async function downloadSingleAsset(id, format = 'excel') {
  const url = `${apiBaseUrl}/inventory/export-asset/${id}?format=${format}`.replace(/([^:]\/)\/+/g, "$1");
  try {
    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Export failed.");
      return;
    }
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const ext = format === 'cbom' ? 'json' : format === 'csv' ? 'csv' : 'xlsx';
    a.download = format === 'cbom' ? `qsecure_asset_${id}_cbom.json` : `qsecure_asset_${id}.${ext}`;
    a.click();
  } catch (e) {
    alert(`Download error: ${e.message}`);
  }
}

async function downloadFileAssets(fileId, format = 'excel') {
  const params = new URLSearchParams();
  if (fileId) params.set("file", fileId);
  const endpoint = format === 'csv' ? 'export-csv' : 'export-excel';
  const url = `${apiBaseUrl}/inventory/${endpoint}?${params}`.replace(/([^:]\/)\/+/g, "$1");
  try {
    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Export failed.");
      return;
    }
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const ext = format === 'csv' ? 'csv' : 'xlsx';
    const safeName = (fileId || 'export').replace(/[^a-zA-Z0-9_\-\.]/g, '_');
    a.download = `qsecure_${safeName}.${ext}`;
    a.click();
  } catch (e) {
    alert(`Download error: ${e.message}`);
  }
}

// ── Asset & Certificate Inspector Modal ───────────────────────────────────────
const assetModal = document.getElementById("assetModal");
const modalAssetName = document.getElementById("modalAssetName");
const modalAssetTypeBadge = document.getElementById("modalAssetTypeBadge");
const modalBody = document.getElementById("modalBody");
const modalCloseBtn = document.getElementById("modalCloseBtn");
const modalCloseBtn2 = document.getElementById("modalCloseBtn2");
const modalExportBtn = document.getElementById("modalExportBtn");
const modalExportCsvBtn = document.getElementById("modalExportCsvBtn");
const modalExportPdfBtn = document.getElementById("modalExportPdfBtn");
let currentInspectedAssetId = null;

function closeAssetModal() {
  if (assetModal) assetModal.classList.add("hidden");
}

if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeAssetModal);
if (modalCloseBtn2) modalCloseBtn2.addEventListener("click", closeAssetModal);
if (modalExportBtn) {
  modalExportBtn.addEventListener("click", () => {
    if (currentInspectedAssetId) downloadSingleAsset(currentInspectedAssetId, "excel");
  });
}
if (modalExportCsvBtn) {
  modalExportCsvBtn.addEventListener("click", () => {
    if (currentInspectedAssetId) downloadSingleAsset(currentInspectedAssetId, "csv");
  });
}
if (modalExportPdfBtn) {
  modalExportPdfBtn.addEventListener("click", async () => {
    if (!currentInspectedAssetId) return;
    const origHtml = modalExportPdfBtn.innerHTML;
    modalExportPdfBtn.disabled = true;
    modalExportPdfBtn.textContent = "Generating PDF…";
    try {
      const res = await fetch(apiUrl(`/inventory/export-asset/${currentInspectedAssetId}?format=pdf`));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "PDF assessment export failed.");
        return;
      }
      const blob = await res.blob();
      const assetObj = currentAssetsMap.get(currentInspectedAssetId);
      const rawName = (assetObj && assetObj.asset_name) ? assetObj.asset_name : `asset_${currentInspectedAssetId}`;
      const safeFile = rawName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${safeFile}_assessment_report.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      alert(`PDF report export error: ${e.message}`);
    } finally {
      modalExportPdfBtn.disabled = false;
      modalExportPdfBtn.innerHTML = origHtml;
    }
  });
}
if (assetModal) {
  assetModal.addEventListener("click", (e) => {
    if (e.target === assetModal) closeAssetModal();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && assetModal && !assetModal.classList.contains("hidden")) {
    closeAssetModal();
  }
});

let currentModalTab = "overview";

function originTag(kind) {
  if (kind === "cert") return `<span class="data-origin-tag origin-cert">Certificate</span>`;
  if (kind === "tls") return `<span class="data-origin-tag origin-observed">Observed TLS</span>`;
  if (kind === "computed") return `<span class="data-origin-tag origin-computed">Computed</span>`;
  return `<span class="data-origin-tag origin-unavail">Unavailable</span>`;
}

function renderAssetModalContent(a, extra = null) {
  let details = a.details || {};
  if (!Object.keys(details).length && a.details_json) {
    try {
      details = typeof a.details_json === "string" ? JSON.parse(a.details_json) : a.details_json;
    } catch (e) { }
  }

  const hasScore = a.risk_score != null;
  const score = hasScore ? Math.round(a.risk_score) : null;
  const cat = a.risk_category || "Unscored";
  const level = a.risk_category ? categoryToLevel(a.risk_category) : "neutral";
  const priority = a.migration_priority || (hasScore ? (score >= 75 ? "Immediate" : score >= 50 ? "High" : score >= 25 ? "Medium" : "Low") : "—");
  const priLevel = priority && priority !== "—" ? priorityToLevel(priority) : "neutral";
  const duration = a.migration_duration || "1 - 3 Months";
  const pqc = a.pqc_recommendation || details.pqc_recommendation || "Evaluate NIST PQC migration (ML-KEM / ML-DSA)";

  const fp = a.cert_fingerprint || details.fingerprint_sha256;
  const serial = a.serial_number || details.serial_number;
  const tlsVer = a.tls_version || details.tls_version;
  const cipher = a.cipher_suite || details.cipher_suite;
  const resolvedIps = details.resolved_ips || (a.resolved_ip ? [a.resolved_ip] : []);
  const chain = details.certificate_chain || [];
  const sanList = details.san || [];
  const prov = details.provenance || null;
  const daysLeft = a.expiry_days_left != null ? `${a.expiry_days_left} days` : "Unavailable";
  const expiryCat = expiryCategoryText(a);
  const expiryStatusHtml = `<span class="status-dot-pill ${statusDotClass(a)}">${escHtml(expiryCat)}</span>`;

  const canRescan = a.source === "discovery";
  const lastChangeText = a.last_change
    ? `${escHtml(a.last_change.change_category)}: ${escHtml(a.last_change.summary)} (${formatUtcShort(a.last_change.detected_at)})`
    : "No changes detected yet";

  const headerMetaEl = document.getElementById("modalHeaderMeta");
  if (headerMetaEl) {
    headerMetaEl.innerHTML = `
      ${a.domain ? `<span class="inspect-domain-sub">${escHtml(a.domain)}${a.port && a.port !== 443 ? `:${a.port}` : ""}</span>` : ""}
      <span class="tag tag-gray">${escHtml(a.source || "manual")}</span>
      ${expiryStatusHtml}
      <span class="tag ${a.monitored ? "tag-green" : "tag-gray"}">${a.monitored ? `Monitored (${a.alert_threshold_days || 30}d)` : "Monitoring Off"}</span>
    `;
  }

  let provenanceHtml = "";
  if (prov) {
    provenanceHtml = `
      <div style="margin-top:12px;">
        <div class="modal-item-label" style="margin-bottom:6px;">Collected Data Provenance</div>
        <div class="provenance-chips">
          ${(prov.from_certificate || []).length ? `<span class="prov-chip prov-cert">Certificate: ${prov.from_certificate.length} fields</span>` : ""}
          ${(prov.from_tls_connection || []).length ? `<span class="prov-chip prov-tls">Observed TLS: ${escHtml(prov.from_tls_connection.join(", "))}</span>` : `<span class="prov-chip prov-na">TLS Connection: Not observed</span>`}
          ${(prov.from_dns || []).length ? `<span class="prov-chip prov-dns">DNS: ${escHtml(prov.from_dns.join(", "))}</span>` : ""}
          ${(prov.unavailable || []).length ? `<span class="prov-chip prov-na">Unavailable: ${escHtml(prov.unavailable.slice(0, 4).join(", "))}${prov.unavailable.length > 4 ? "…" : ""}</span>` : ""}
        </div>
      </div>
    `;
  }

  if (currentModalTab === "history") currentModalTab = "overview";

  const tabBtn = (id, label, count = null) => {
    const active = currentModalTab === id ? "active" : "";
    const countHtml = count != null ? ` <span class="tab-pill-count">${count}</span>` : "";
    return `<button type="button" class="underline-tab-btn ${active}" data-mtab="${id}">${label}${countHtml}</button>`;
  };
  const tabPanel = (id, content) => `<div class="inspect-tabpanel ${currentModalTab === id ? "" : "hidden"}" data-mpanel="${id}">${content}</div>`;

  modalBody.innerHTML = `
    <div id="modalInspectSummary" class="inspect-summary-strip${currentModalTab === "lifecycle" ? " hidden" : ""}">
      <div class="inspect-metric-cell">
        <span class="inspect-metric-lbl">Quantum Risk Score</span>
        <span class="inspect-metric-val">${hasScore ? `${score}<small style="font-size:0.75rem;color:var(--text-dim);font-weight:500">/100</small>` : "—"} <span class="badge badge-${level}">${escHtml(cat)}</span></span>
      </div>
      <div class="inspect-metric-cell">
        <span class="inspect-metric-lbl">Migration Priority</span>
        <span class="inspect-metric-val"><span class="badge badge-${priLevel}">${escHtml(priority)}</span> <span class="cell-sub" style="margin:0;">${escHtml(duration)}</span></span>
      </div>
      <div class="inspect-metric-cell">
        <span class="inspect-metric-lbl">Certificate Expiry</span>
        <span class="inspect-metric-val">${expiryStatusHtml}</span>
        <span class="cell-sub">${a.expiry_date ? `${escHtml(a.expiry_date)} · ${escHtml(daysLeft)}` : "Not recorded"}</span>
      </div>
      <div class="inspect-metric-cell">
        <span class="inspect-metric-lbl">Observed TLS &amp; Monitor</span>
        <span class="inspect-metric-val">${tlsVer ? escHtml(tlsVer) : "Not observed"}</span>
        <span class="cell-sub">${a.monitored ? `Monitored (${a.alert_threshold_days || 30}d alert)` : "Monitoring disabled"}</span>
      </div>
    </div>

    <div class="underline-tabs" role="tablist">
      ${tabBtn("overview", "Overview")}
      ${tabBtn("crypto", "Cryptographic Details")}
      ${tabBtn("lifecycle", "Certificate Lifecycle")}
      ${tabBtn("migration", "Migration Recommendations")}
    </div>

    ${tabPanel("overview", `
      <table class="inspect-kv-table">
        <tr><th>Asset Name</th><td><strong>${escHtml(a.asset_name || "—")}</strong></td><td>${originTag(a.domain ? "cert" : "computed")}</td></tr>
        <tr><th>Domain / Endpoint</th><td class="mono-wrap">${a.domain ? escHtml(`${a.domain}:${a.port || 443}`) : "Not applicable (static/manual asset)"}</td><td>${originTag(a.domain ? "tls" : "na")}</td></tr>
        <tr><th>Resolved IP(s)</th><td class="mono-wrap">${resolvedIps.length ? escHtml(resolvedIps.join(", ")) : "Unavailable"}</td><td>${originTag(resolvedIps.length ? "tls" : "na")}</td></tr>
        <tr><th>TLS Version</th><td>${tlsVer ? `<strong>${escHtml(tlsVer)}</strong>` : "Not observed"}</td><td>${originTag(tlsVer ? "tls" : "na")}</td></tr>
        <tr><th>Negotiated Cipher Suite</th><td class="mono-wrap">${cipher ? escHtml(cipher) : "Not observed"}</td><td>${originTag(cipher ? "tls" : "na")}</td></tr>
        <tr><th>Latest Scan Status</th><td>${escHtml(a.last_scan_status || "manual")}${a.last_scan_error ? ` — ${escHtml(a.last_scan_error)}` : ""}</td><td>${originTag(a.last_scanned_at ? "tls" : "computed")}</td></tr>
        <tr><th>Last Scan Timestamp</th><td>${formatUtcShort(a.last_scanned_at)}</td><td>${originTag(a.last_scanned_at ? "tls" : "na")}</td></tr>
        <tr><th>Ingestion Source</th><td><span class="inv-source-badge src-${escHtml((a.source || "manual").replace(/\s+/g, "-"))}">${escHtml(a.source || "manual")}</span> ${a.file_name ? `(${escHtml(a.file_name)})` : ""}</td><td>${originTag("computed")}</td></tr>
        <tr><th>Ingested At</th><td>${formatUtcShort(a.created_at)}</td><td>${originTag("computed")}</td></tr>
      </table>
      ${provenanceHtml}
    `)}

    ${tabPanel("crypto", `
      <table class="inspect-kv-table">
        <tr><th>Public-Key Algorithm</th><td><strong>${escHtml(a.algorithm || "Unavailable")}</strong></td><td>${originTag(a.algorithm ? "cert" : "na")}</td></tr>
        <tr><th>Public-Key Size</th><td>${a.key_size ? `${escHtml(a.key_size)} bits` : "Unavailable"}</td><td>${originTag(a.key_size ? "cert" : "na")}</td></tr>
        <tr><th>Signature Algorithm</th><td>${details.signature_algo ? escHtml(details.signature_algo) : "Unavailable"}</td><td>${originTag(details.signature_algo ? "cert" : "na")}</td></tr>
        <tr><th>Crypto Purpose</th><td>${escHtml(a.purpose || "TLS")}</td><td>${originTag("computed")}</td></tr>
        <tr><th>Subject DN</th><td class="mono-wrap">${details.subject ? escHtml(details.subject) : "Unavailable"}</td><td>${originTag(details.subject ? "cert" : "na")}</td></tr>
        <tr><th>Issuer DN</th><td class="mono-wrap">${details.issuer ? escHtml(details.issuer) : "Unavailable"}</td><td>${originTag(details.issuer ? "cert" : "na")}</td></tr>
        <tr><th>Serial Number</th><td class="mono-wrap">${serial ? escHtml(serial) : "Unavailable"}</td><td>${originTag(serial ? "cert" : "na")}</td></tr>
        <tr><th>SHA-256 Fingerprint</th><td class="mono-wrap">${fp ? escHtml(fp) : "Unavailable"}</td><td>${originTag(fp ? "cert" : "na")}</td></tr>
        <tr><th>Subject Alternative Names</th><td class="mono-wrap">${sanList.length ? escHtml(sanList.slice(0, 8).join(", ")) + (sanList.length > 8 ? ` (+${sanList.length - 8} more)` : "") : "Unavailable"}</td><td>${originTag(sanList.length ? "cert" : "na")}</td></tr>
        <tr><th>Certificate Chain</th><td>${chain.length ? `${chain.length} cert(s): ${escHtml(chain.map(c => c.common_name || c.issuer || c.role).join(" → "))}` : "Not retrieved"}</td><td>${originTag(chain.length ? "tls" : "na")}</td></tr>
      </table>
    `)}

    ${tabPanel("lifecycle", `
      <table class="inspect-kv-table">
        <tr><th>Valid From</th><td>${details.not_before ? escHtml(String(details.not_before).slice(0, 10)) : "Unavailable"}</td><td>${originTag(details.not_before ? "cert" : "na")}</td></tr>
        <tr><th>Expiry Date</th><td>${escHtml(a.expiry_date || "Unavailable")}</td><td>${originTag(a.expiry_date ? "cert" : "na")}</td></tr>
        <tr><th>Dynamic Expiry Status</th><td>${expiryStatusHtml}</td><td>${originTag(a.expiry_date ? "computed" : "na")}</td></tr>
        <tr><th>Days Remaining (UTC)</th><td>${escHtml(daysLeft)}</td><td>${originTag(a.expiry_days_left != null ? "computed" : "na")}</td></tr>
        ${details.cert_age_days != null ? `<tr><th>Certificate Age</th><td>${escHtml(details.cert_age_days)} days</td><td>${originTag("computed")}</td></tr>` : ""}
        <tr>
          <th>Monitoring Controls</th>
          <td colspan="2">
            <div class="modal-inline-actions">
              <button type="button" class="mon-toggle-btn ${a.monitored ? "active" : "inactive"}" id="modalMonToggleBtn">
                ${a.monitored ? "● Monitoring Enabled" : "○ Monitoring Disabled"}
              </button>
              <select id="modalThresholdSel" style="width:auto;padding:4px 24px 4px 8px;font-size:0.75rem;">
                ${[7, 30, 60, 90].map(d => `<option value="${d}" ${(a.alert_threshold_days || 30) === d ? "selected" : ""}>Alert &le; ${d}d</option>`).join("")}
              </select>
              ${canRescan ? `<button type="button" class="btn btn-primary btn-sm" id="modalRescanBtn">Rescan Now</button>` : ""}
            </div>
          </td>
        </tr>
        <tr><th>Last Detected Change</th><td>${lastChangeText}</td><td>${originTag(a.last_change ? "computed" : "na")}</td></tr>
      </table>
    `)}

    ${tabPanel("migration", `
      <table class="inspect-kv-table">
        <tr><th>Current Algorithm &amp; Key Size</th><td><strong>${escHtml(a.algorithm || "—")}</strong>${a.key_size ? ` (${escHtml(a.key_size)} bits)` : ""}</td><td>${originTag(a.algorithm ? "cert" : "na")}</td></tr>
        <tr><th>Quantum Risk Score &amp; Category</th><td>${hasScore ? `<strong>${score} / 100</strong> <span class="badge badge-${level}">${escHtml(cat)} Risk</span>` : "Not scored"}</td><td>${originTag(hasScore ? "computed" : "na")}</td></tr>
        <tr><th>Recommended PQC Algorithm</th><td style="color:var(--green-text);font-weight:700;">${escHtml(pqc)}</td><td>${originTag("computed")}</td></tr>
        <tr><th>Migration Priority</th><td><span class="badge badge-${priLevel}">${escHtml(priority)}</span></td><td>${originTag("computed")}</td></tr>
        <tr><th>Estimated Migration Duration</th><td>${escHtml(duration)}</td><td>${originTag("computed")}</td></tr>
      </table>
      ${(a.component_recommendations || []).length ? `
        <div style="margin-top:14px;">
          <div class="modal-section-title" style="margin-bottom:6px;">Component-Level PQC Mapping</div>
          <div class="bulk-table-wrap">
            <table class="bulk-table">
              <thead><tr><th>Component</th><th>Current Algorithm</th><th>Purpose</th><th>Recommended PQC Algorithm</th></tr></thead>
              <tbody>
                ${a.component_recommendations.map(cr => `<tr>
                  <td><strong>${escHtml(cr.component)}</strong></td>
                  <td class="mono-wrap">${escHtml(cr.current_algorithm)}</td>
                  <td>${escHtml(cr.purpose)}</td>
                  <td><strong style="color:var(--green-text);">${escHtml(cr.recommended_pqc)}</strong></td>
                </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}
    `)}
  `;

  modalBody.querySelectorAll(".underline-tab-btn[data-mtab]").forEach(btn => {
    btn.addEventListener("click", () => {
      currentModalTab = btn.dataset.mtab;
      const summaryEl = document.getElementById("modalInspectSummary");
      if (summaryEl) summaryEl.classList.toggle("hidden", currentModalTab === "lifecycle");
      modalBody.querySelectorAll(".underline-tab-btn").forEach(b => b.classList.toggle("active", b.dataset.mtab === currentModalTab));
      modalBody.querySelectorAll(".inspect-tabpanel").forEach(p => p.classList.toggle("hidden", p.dataset.mpanel !== currentModalTab));
    });
  });

  const toggleBtn = document.getElementById("modalMonToggleBtn");
  if (toggleBtn) {
    toggleBtn.addEventListener("click", async () => {
      const thresh = Number(document.getElementById("modalThresholdSel")?.value || 30);
      await toggleAssetMonitoring(a.id, !a.monitored, thresh);
      openAssetModal(a.id, false);
    });
  }
  const threshSel = document.getElementById("modalThresholdSel");
  if (threshSel) {
    threshSel.addEventListener("change", async () => {
      await toggleAssetMonitoring(a.id, true, Number(threshSel.value));
      openAssetModal(a.id, false);
    });
  }
  const rescanBtn = document.getElementById("modalRescanBtn");
  if (rescanBtn) {
    rescanBtn.addEventListener("click", async () => {
      rescanBtn.disabled = true;
      rescanBtn.textContent = "Scanning…";
      await rescanSingleAsset(a.id);
      openAssetModal(a.id, false);
    });
  }
}

async function openAssetModal(id, resetTab = false) {
  if (resetTab) currentModalTab = "overview";
  currentInspectedAssetId = id;
  const cached = currentAssetsMap.get(id);
  if (cached) {
    modalAssetName.textContent = cached.asset_name || "Asset Details";
    modalAssetTypeBadge.textContent = cached.asset_type || "Asset";
    renderAssetModalContent(cached, null);
    assetModal.classList.remove("hidden");
  }
  try {
    const res = await fetch(apiUrl(`/inventory/${id}`));
    const data = await res.json();
    if (data.success && data.asset) {
      currentAssetsMap.set(id, data.asset);
      modalAssetName.textContent = data.asset.asset_name || "Asset Details";
      modalAssetTypeBadge.textContent = data.asset.asset_type || "Asset";
      renderAssetModalContent(data.asset, data);
      assetModal.classList.remove("hidden");
    }
  } catch (e) {
    console.error("Failed to fetch full asset details:", e);
  }
}

// ── Event Handlers & Filters ───────────────────────────────────────────────────
const debouncedSearch = debounce(() => loadInventory(1), 250);
const invSearch = document.getElementById("invSearch");
if (invSearch) invSearch.addEventListener("input", debouncedSearch);

const invSelectAll = document.getElementById("invSelectAll");
if (invSelectAll) {
  invSelectAll.addEventListener("change", () => {
    document.querySelectorAll(".inv-row-check").forEach(cb => {
      cb.checked = invSelectAll.checked;
      const id = Number(cb.dataset.id);
      if (invSelectAll.checked) selectedAssetIds.add(id);
      else selectedAssetIds.delete(id);
    });
    updateSelectionUI();
  });
}

const invFilterSourceSel = document.getElementById("invFilterSourceSel");
if (invFilterSourceSel) {
  invFilterSourceSel.addEventListener("change", () => {
    selectedSource = invFilterSourceSel.value || "";
    loadInventory(1);
  });
}

// File dropdown
const invFilterFile = document.getElementById("invFilterFile");
if (invFilterFile) {
  invFilterFile.addEventListener("change", () => {
    selectedFile = invFilterFile.value;
    loadInventory(1);
  });
}

["invFilterAlgo", "invFilterRisk", "invFilterExpiry"].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("change", () => {
    if (id === "invFilterExpiry") syncOverviewKpiActive(el.value);
    loadInventory(1);
  });
});

const invRefresh = document.getElementById("invRefresh");
if (invRefresh) invRefresh.addEventListener("click", () => loadInventory(currentInvPage));

const invClearAll = document.getElementById("invClearAll");
if (invClearAll) {
  invClearAll.addEventListener("click", async () => {
    if (!confirm("Are you sure you want to delete all assets, scan snapshots, and change history? This cannot be undone.")) return;
    try {
      const res = await fetch(apiUrl("/inventory/clear"), { method: "POST" });
      const data = await res.json();
      if (data.success) {
        selectedAssetIds.clear();
        updateSelectionUI();
        loadInventory(1);
        refreshMonitoringBadge();
      }
    } catch (err) {
      console.error("Failed to clear inventory:", err);
    }
  });
}

const invPrevBtn = document.getElementById("invPrevBtn");
if (invPrevBtn) {
  invPrevBtn.addEventListener("click", () => {
    if (currentInvPage > 1) loadInventory(currentInvPage - 1);
  });
}

const invNextBtn = document.getElementById("invNextBtn");
if (invNextBtn) {
  invNextBtn.addEventListener("click", () => {
    loadInventory(currentInvPage + 1);
  });
}

// ── Certificate Upload ────────────────────────────────────────────────────────
let parsedCertAsset = null;

document.getElementById("certFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (file) handleCertFile(file);
});

["certDrop"].forEach(id => {
  const el = document.getElementById(id);
  el.addEventListener("dragover", e => { e.preventDefault(); el.classList.add("drag-over"); });
  el.addEventListener("dragleave", () => el.classList.remove("drag-over"));
  el.addEventListener("drop", e => {
    e.preventDefault(); el.classList.remove("drag-over");
    const file = e.dataTransfer.files[0];
    if (file) handleCertFile(file);
  });
  el.addEventListener("click", () => document.getElementById("certFile").click());
});

async function handleCertFile(file) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(apiUrl("/upload-cert"), { method: "POST", body: formData });
  const data = await res.json();
  const status = document.getElementById("certStatus");
  const preview = document.getElementById("certPreview");

  if (!data.success) {
    status.className = "bulk-error";
    status.textContent = `Error: ${data.error}`;
    status.classList.remove("hidden");
    preview.classList.add("hidden");
    return;
  }

  parsedCertAsset = data.asset;
  status.classList.add("hidden");

  const CERT_LABELS = {
    asset_name: "Common Name",
    issuer: "Issuer",
    algorithm: "Algorithm",
    key_size: "Key Size (bits)",
    expiry_date: "Expiry Date",
    expiry_label: "Expiry Status",
    fingerprint_sha256: "SHA-256 Fingerprint",
    risk_score: "Risk Score",
    risk_category: "Risk Category",
    migration_priority: "Migration Priority",
    migration_duration: "Migration Duration",
  };

  const SHOW_FIELDS = ["asset_name", "issuer", "algorithm", "key_size", "expiry_date", "expiry_label", "fingerprint_sha256", "risk_score", "risk_category", "migration_priority", "migration_duration"];

  const grid = document.getElementById("certPreviewGrid");
  grid.innerHTML = SHOW_FIELDS.map(k => {
    const v = data.asset[k];
    if (v == null || v === "") return "";
    let display = escHtml(v);
    if (k === "risk_category" && v) {
      display = `<span class="badge badge-${categoryToLevel(v)}">${escHtml(v)}</span>`;
    } else if (k === "migration_priority" && v) {
      display = `<span class="badge badge-${priorityToLevel(v)}">${escHtml(v)}</span>`;
    } else if (k === "fingerprint_sha256" && v) {
      display = `${escHtml(String(v).slice(0, 24))}…`;
    }
    return `<span class="cert-field-label">${CERT_LABELS[k] || k}</span><span class="cert-field-value">${display}</span>`;
  }).join("");
  preview.classList.remove("hidden");
}

document.getElementById("certSaveBtn").addEventListener("click", async () => {
  if (!parsedCertAsset) return;
  const res = await fetch(apiUrl("/inventory/add"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsedCertAsset) });
  const data = await res.json();
  const status = document.getElementById("certStatus");
  status.className = data.success ? "bulk-filename" : "bulk-error";
  status.textContent = data.success
    ? (data.deduplicated ? "✓ Certificate already in inventory (deduplicated)" : "✓ Certificate saved to inventory")
    : `Error: ${data.error}`;
  status.classList.remove("hidden");
  if (data.success) {
    document.getElementById("certPreview").classList.add("hidden");
    loadInventory(1);
    refreshOverviewAndSidebar();
  }
});

// ── Quick Asset Discovery ─────────────────────────────────────────────────────
const discoverTarget = document.getElementById("discoverTarget");
const discoverBtn = document.getElementById("discoverBtn");
const discoverSpinner = document.getElementById("discoverSpinner");
const discoverStatus = document.getElementById("discoverStatus");

if (discoverTarget) {
  discoverTarget.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runAssetDiscovery();
    }
  });
}

if (discoverBtn) {
  discoverBtn.addEventListener("click", runAssetDiscovery);
}

async function runAssetDiscovery() {
  const target = (discoverTarget ? discoverTarget.value : "").trim();
  if (!target) {
    if (discoverStatus) {
      discoverStatus.className = "bulk-error";
      discoverStatus.textContent = "Please enter a domain name, host:port, or IP address.";
      discoverStatus.classList.remove("hidden");
    }
    return;
  }

  const enableMonitoring = Boolean(document.getElementById("discoverMonitorCheck")?.checked);
  const thresholdDays = Number(document.getElementById("discoverThresholdSelect")?.value || 30);

  if (discoverSpinner) discoverSpinner.classList.remove("hidden");
  if (discoverBtn) discoverBtn.disabled = true;
  if (discoverStatus) discoverStatus.classList.add("hidden");

  try {
    const res = await fetch(apiUrl("/discover-asset"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target, enable_monitoring: enableMonitoring, threshold_days: thresholdDays })
    });
    const data = await res.json();

    if (!data.success) {
      discoverStatus.className = "bulk-error";
      discoverStatus.textContent = `Discovery failed: ${data.error || "Failed to reach target"}`;
      discoverStatus.classList.remove("hidden");
      return;
    }

    const resData = data.result;
    const cert = resData.cert;
    const changeCount = (resData.changes || []).length;

    if (resData.scan_status === "failed" && resData.retained_last_successful) {
      discoverStatus.className = "bulk-error";
      discoverStatus.textContent = `⚠ Scan failed for "${resData.target}": ${(resData.errors || []).join("; ")}. Last successful record retained and failure logged.`;
    } else {
      discoverStatus.className = "bulk-filename";
      const dedupNote = resData.deduplicated ? " (updated existing record; no duplicate created)" : "";
      const changeNote = changeCount > 0 ? ` · ${changeCount} change(s) detected` : "";
      const epNote = resData.endpoints_count > 1 ? ` · ${resData.endpoints_count} distinct certificates found` : "";
      if (cert) {
        discoverStatus.textContent = `✓ Discovered "${resData.target}" (${cert.algorithm} ${cert.key_size ? cert.key_size + " bit" : ""}, ${cert.tls_version || "TLS"}, ${cert.cipher_suite || "—"})${epNote}${dedupNote}${changeNote}`;
      } else {
        discoverStatus.textContent = `✓ Discovered "${resData.target}" (${resData.classification}, status: ${resData.scan_status})${dedupNote}`;
      }
    }
    discoverStatus.classList.remove("hidden");

    if (discoverTarget) discoverTarget.value = "";
    loadInventory(1);
    loadRecentScans();
    refreshOverviewAndSidebar();
  } catch (err) {
    discoverStatus.className = "bulk-error";
    discoverStatus.textContent = `Network error: ${err.message}`;
    discoverStatus.classList.remove("hidden");
  } finally {
    if (discoverSpinner) discoverSpinner.classList.add("hidden");
    if (discoverBtn) discoverBtn.disabled = false;
  }
}

// ── Monitoring & Rescan Actions ───────────────────────────────────────────────
async function toggleAssetMonitoring(assetId, enabled, thresholdDays = null) {
  try {
    const body = { asset_id: assetId, enabled: Boolean(enabled) };
    if (thresholdDays != null) body.threshold_days = Number(thresholdDays);
    const res = await fetch(apiUrl("/monitoring/configure"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!data.success) {
      alert(data.error || "Failed to update monitoring configuration.");
      return;
    }
    if (currentActiveTab === "monitoring") {
      loadMonitoringDashboard();
    } else {
      loadInventory(currentInvPage);
    }
    refreshOverviewAndSidebar();
  } catch (e) {
    alert(`Monitoring update error: ${e.message}`);
  }
}

const invExportExcelBtn = document.getElementById("invExportExcelBtn");
const invExportCsvBtn = document.getElementById("invExportCsvBtn");
function triggerFilteredInventoryExport(kind) {
  const params = new URLSearchParams();
  const q = (document.getElementById("invSearch")?.value || "").trim();
  if (q) params.set("search", q);
  if (selectedSource) params.set("source", selectedSource);
  if (selectedFile) params.set("file", selectedFile);
  const endpoint = kind === "csv" ? "/inventory/export-csv" : "/inventory/export-excel";
  const qs = params.toString();
  window.location.href = apiUrl(qs ? `${endpoint}?${qs}` : endpoint);
}
if (invExportExcelBtn) invExportExcelBtn.addEventListener("click", () => triggerFilteredInventoryExport("excel"));
if (invExportCsvBtn) invExportCsvBtn.addEventListener("click", () => triggerFilteredInventoryExport("csv"));

const monitorSelectedBtn = document.getElementById("monitorSelectedBtn");
if (monitorSelectedBtn) {
  monitorSelectedBtn.addEventListener("click", async () => {
    const ids = Array.from(selectedAssetIds);
    if (!ids.length) return;
    try {
      const res = await fetch(apiUrl("/monitoring/configure"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asset_ids: ids, enabled: true, threshold_days: 30 }),
      });
      const data = await res.json();
      if (data.success) {
        loadInventory(currentInvPage);
        refreshMonitoringBadge();
      }
    } catch (e) {
      alert(`Bulk monitor error: ${e.message}`);
    }
  });
}

async function rescanSingleAsset(assetId, btnEl = null) {
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.origText = btnEl.textContent;
    btnEl.textContent = "Scanning…";
  }
  try {
    const res = await fetch(apiUrl(`/inventory/${assetId}/rescan`), { method: "POST" });
    const data = await res.json();
    if (!data.success) {
      alert(data.error || "Rescan failed.");
      return;
    }
    const statusBox = document.getElementById("monStatusMsg");
    if (statusBox && currentActiveTab === "monitoring") {
      statusBox.className = data.scan_status === "failed" ? "bulk-error" : "bulk-filename";
      const chCount = (data.changes || []).length;
      statusBox.textContent = data.scan_status === "failed"
        ? `⚠ Rescan failed: ${data.error || "Endpoint unreachable"}. Last successful snapshot retained.`
        : `✓ Rescan completed (${data.scan_status}). ${chCount > 0 ? `${chCount} change event(s) recorded.` : "No changes detected."}`;
      statusBox.classList.remove("hidden");
    } else if (currentActiveTab === "inventory") {
      const chCount = (data.changes || []).length;
      showInvFeedback(
        data.scan_status === "failed"
          ? `⚠ Rescan failed: ${data.error || "Endpoint unreachable"}. Last successful snapshot retained.`
          : `✓ Rescan completed (${data.scan_status}). ${chCount > 0 ? `${chCount} change event(s) recorded.` : "No changes detected."}`,
        data.scan_status === "failed"
      );
    }
    if (currentActiveTab === "monitoring") {
      loadMonitoringDashboard();
    } else if (currentActiveTab === "history") {
      loadScanHistory();
    } else {
      loadInventory(currentInvPage);
    }
    loadRecentScans();
    refreshOverviewAndSidebar();
  } catch (e) {
    alert(`Rescan error: ${e.message}`);
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = btnEl.dataset.origText || "Rescan";
    }
  }
}

let lastMonitoringChanges = [];
let activeMonEventGroup = "all";

function eventMatchesGroup(ev, group) {
  if (group === "all") return true;
  const cat = String(ev.change_category || "").toLowerCase();
  if (group === "cert") {
    return cat.includes("certificate") || cat.includes("expiry") || cat.includes("issuer");
  }
  if (group === "crypto") {
    return cat.includes("tls") || cat.includes("algorithm") || cat.includes("cipher") || cat.includes("key");
  }
  if (group === "failure") {
    return cat.includes("unreachable") || cat.includes("fail") || cat.includes("error");
  }
  return true;
}

function renderMonitoringChangesList() {
  const chBody = document.getElementById("monChangesBody");
  const chEmpty = document.getElementById("monChangesEmpty");
  const chWrap = document.getElementById("monChangesWrap");
  const changesCountEl = document.getElementById("monChangesTabCount");
  if (!chBody || !chEmpty || !chWrap) return;

  const filtered = lastMonitoringChanges.filter(ev => eventMatchesGroup(ev, activeMonEventGroup));
  if (changesCountEl) changesCountEl.textContent = String(filtered.length);

  if (!filtered.length) {
    chBody.innerHTML = "";
    chWrap.classList.add("hidden");
    chEmpty.classList.remove("hidden");
    return;
  }
  chWrap.classList.remove("hidden");
  chEmpty.classList.add("hidden");
  const sevMap = { critical: "badge-critical", high: "badge-high", medium: "badge-medium", low: "badge-low", info: "badge-low" };

  chBody.innerHTML = filtered.map(c => {
    const hasDiff = c.previous_value || c.current_value;
    return `<div class="mon-event-item">
      <div class="mon-event-ts">${formatUtcShort(c.detected_at)}</div>
      <div class="mon-event-body">
        <div class="mon-event-top">
          <button type="button" class="mon-event-asset-btn" onclick="openAssetModal(${c.asset_id}, true)">${escHtml(c.asset_name || c.domain || `#${c.asset_id}`)}</button>
          <span class="tag tag-gray">${escHtml(c.change_category)}</span>
          <span class="badge ${sevMap[c.severity] || "badge-medium"}">${escHtml(c.severity || "info")}</span>
        </div>
        <div style="font-size:0.8rem;color:var(--text);">${escHtml(c.summary || "Change detected")}</div>
        ${hasDiff ? `<div class="mon-event-diff">
          <span class="mon-diff-prev">${escHtml(c.previous_value || "—")}</span>
          <span>&rarr;</span>
          <span class="mon-diff-curr">${escHtml(c.current_value || "—")}</span>
        </div>` : ""}
      </div>
      <div>
        <button type="button" class="act-btn" onclick="openAssetModal(${c.asset_id}, true)">Inspect</button>
      </div>
    </div>`;
  }).join("");
}

function syncMonStatusControls(statusVal) {
  const sel = document.getElementById("monFilterStatus");
  if (sel) sel.value = statusVal;
  document.querySelectorAll("#monQuickChips .cbom-cat-chip").forEach(btn => {
    const m = btn.dataset.monchip || "";
    btn.classList.toggle("active", m === statusVal);
  });
}

async function loadMonitoringDashboard() {
  const q = (document.getElementById("monSearch")?.value || "").trim();
  const status = document.getElementById("monFilterStatus")?.value || "";
  syncMonStatusControls(status);
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);

  try {
    const res = await fetch(apiUrl(`/monitoring/dashboard?${params}`));
    const data = await res.json();
    if (!data.success) return;

    const s = data.stats || {};
    document.getElementById("monStatTotal").textContent = s.total_monitored || 0;
    document.getElementById("monStatHealthy").textContent = s.healthy || 0;
    document.getElementById("monStatExpiring").textContent = s.expiring_soon || 0;
    document.getElementById("monStatExpired").textContent = s.expired || 0;
    document.getElementById("monStatChanges").textContent = s.recent_changes || 0;
    const failedSubEl = document.getElementById("monStatFailedSub");
    if (failedSubEl) failedSubEl.textContent = `${s.failed_scans || 0} failed`;
    const expSubEl = document.getElementById("monStatExpiringSub");
    if (expSubEl) expSubEl.textContent = `${s.threshold_alerts || 0} alert${(s.threshold_alerts || 0) === 1 ? "" : "s"}`;

    const listEl = document.getElementById("monTableBody");
    const empty = document.getElementById("monEmpty");
    const wrap = document.getElementById("monTableWrap");
    const assets = data.assets || [];

    if (!assets.length) {
      listEl.innerHTML = "";
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
    } else {
      wrap.classList.remove("hidden");
      empty.classList.add("hidden");
      listEl.innerHTML = assets.map(a => {
        currentAssetsMap.set(a.id, a);
        const isFailed = a.last_scan_status === "failed";
        const isExpired = a.expiry_status === "expired" || (a.expiry_days_left != null && a.expiry_days_left < 0);
        const isExpiring = !isExpired && ["expiring_7", "expiring_30", "expiring_60", "expiring_90"].includes(a.expiry_status);
        const isAlert = Boolean(a.alert_triggered) || isExpiring;
        const rowTone = isFailed ? "watch-failed" : isExpired ? "watch-expired" : isExpiring ? "watch-alert" : "watch-healthy";
        const scanBadgeClass = isFailed ? "badge-critical" : (a.last_scan_status === "partial" ? "badge-medium" : "badge-low");
        const scanLabel = isFailed ? "Scan Failed" : (a.last_scan_status === "partial" ? "Partial TLS" : (a.source === "discovery" ? "TLS Verified" : "Cert Tracked"));
        const canRescan = a.source === "discovery";
        const thresh = Number(a.alert_threshold_days || 30);
        const expBadge = `<span class="status-dot-pill ${statusDotClass(a)}">${escHtml(expiryCategoryText(a))}</span>`;
        const daysNum = a.expiry_days_left;
        const daysLabel = daysNum != null
          ? (daysNum < 0 ? `${Math.abs(daysNum)}d overdue` : `${daysNum}d left`)
          : "No expiry";
        const barPct = daysNum == null ? 0 : daysNum <= 0 ? 100 : Math.min(100, Math.max(8, Math.round((daysNum / Math.max(thresh * 2, 90)) * 100)));
        const barCls = isExpired ? "tf-expired" : isAlert ? "tf-warn" : "tf-ok";
        const endpointLabel = a.domain ? `${a.domain}:${a.port || 443}` : "Static Certificate";

        return `<div class="mon-watch-row ${rowTone}">
          <div style="min-width:0;">
            <div class="mon-watch-head">
              <span class="mon-watch-host">${escHtml(a.asset_name || "—")}</span>
              <span class="badge ${scanBadgeClass}">${escHtml(scanLabel)}</span>
            </div>
            <div class="mon-watch-meta">
              <span class="cell-mono">${escHtml(endpointLabel)}</span>
              <span>&middot;</span>
              <span>${formatUtcShort(a.last_scanned_at || a.updated_at)}</span>
            </div>
            ${isFailed && a.last_scan_error ? `<div class="mon-watch-error">&#9888; ${escHtml(a.last_scan_error)} (prior snapshot retained)</div>` : ""}
            ${a.last_change ? `<div class="mon-watch-change-pill"><strong>${escHtml(a.last_change.change_category)}</strong> &mdash; ${escHtml(a.last_change.summary)}</div>` : ""}
          </div>

          <div class="mon-watch-window">
            <div class="mon-window-top">
              ${expBadge}
              <span class="mon-days-strong">${escHtml(daysLabel)}</span>
            </div>
            <div class="mon-threshold-track" title="Threshold: ${thresh}d">
              <div class="mon-threshold-fill ${barCls}" style="width:${barPct}%;"></div>
            </div>
            <div class="mon-window-sub">
              <span>${a.expiry_date ? `Exp ${escHtml(a.expiry_date)}` : "—"}</span>
            </div>
          </div>

          <div class="mon-watch-actions">
            <select class="mon-threshold-sel" aria-label="Alert threshold days" onchange="toggleAssetMonitoring(${a.id}, true, this.value)">
              ${[7, 30, 60, 90].map(d => `<option value="${d}" ${thresh === d ? "selected" : ""}>Alert &le; ${d}d</option>`).join("")}
            </select>
            ${canRescan ? `<button type="button" class="act-btn act-btn-primary" onclick="rescanSingleAsset(${a.id}, this)">Rescan</button>` : ""}
            <button type="button" class="act-btn" onclick="openAssetModal(${a.id}, true)">Inspect</button>
            <button type="button" class="mon-stop-btn" title="Stop monitoring this asset" onclick="toggleAssetMonitoring(${a.id}, false)">Stop</button>
          </div>
        </div>`;
      }).join("");
    }

    lastMonitoringChanges = data.recent_changes || [];
    renderMonitoringChangesList();
    refreshMonitoringBadge();
  } catch (e) {
    console.error("Failed to load monitoring dashboard:", e);
  }
}

const monSearch = document.getElementById("monSearch");
if (monSearch) monSearch.addEventListener("input", debounce(loadMonitoringDashboard, 250));
const monFilterStatus = document.getElementById("monFilterStatus");
if (monFilterStatus) monFilterStatus.addEventListener("change", loadMonitoringDashboard);
const monRefreshBtn = document.getElementById("monRefreshBtn");
if (monRefreshBtn) monRefreshBtn.addEventListener("click", loadMonitoringDashboard);
const monEnrollBtn = document.getElementById("monEnrollBtn");
if (monEnrollBtn) monEnrollBtn.addEventListener("click", () => switchTab("inventory"));

document.querySelectorAll("#monQuickChips .cbom-cat-chip").forEach(btn => {
  btn.addEventListener("click", () => {
    syncMonStatusControls(btn.dataset.monchip || "");
    loadMonitoringDashboard();
  });
});

document.querySelectorAll(".mon-kpi-btn[data-monfilter]").forEach(btn => {
  btn.addEventListener("click", () => {
    syncMonStatusControls(btn.dataset.monfilter || "");
    loadMonitoringDashboard();
  });
});

document.querySelectorAll("#monChangeFilterChips .cbom-cat-chip").forEach(btn => {
  btn.addEventListener("click", () => {
    activeMonEventGroup = btn.dataset.evgroup || "all";
    document.querySelectorAll("#monChangeFilterChips .cbom-cat-chip").forEach(b => b.classList.toggle("active", b === btn));
    renderMonitoringChangesList();
  });
});

const monRescanAllBtn = document.getElementById("monRescanAllBtn");
if (monRescanAllBtn) {
  monRescanAllBtn.addEventListener("click", async () => {
    const spinner = document.getElementById("monRescanSpinner");
    const statusBox = document.getElementById("monStatusMsg");
    monRescanAllBtn.disabled = true;
    if (spinner) spinner.classList.remove("hidden");
    try {
      const res = await fetch(apiUrl("/monitoring/rescan-all"), { method: "POST" });
      const data = await res.json();
      if (statusBox) {
        statusBox.className = data.failed_count > 0 ? "bulk-error" : "bulk-filename";
        statusBox.textContent = `Rescanned ${data.scanned_count || 0} monitored asset(s): ${data.total_changes || 0} change(s) detected, ${data.failed_count || 0} failed.`;
        statusBox.classList.remove("hidden");
      }
      loadMonitoringDashboard();
    } catch (e) {
      if (statusBox) {
        statusBox.className = "bulk-error";
        statusBox.textContent = `Rescan all error: ${e.message}`;
        statusBox.classList.remove("hidden");
      }
    } finally {
      monRescanAllBtn.disabled = false;
      if (spinner) spinner.classList.add("hidden");
    }
  });
}

// ── Scan History & Snapshot Comparison ────────────────────────────────────────
async function loadScanHistory() {
  const q = (document.getElementById("histSearch")?.value || "").trim();
  const status = document.getElementById("histFilterStatus")?.value || "";
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);

  try {
    const res = await fetch(apiUrl(`/monitoring/history?${params}`));
    const data = await res.json();
    if (!data.success) return;

    const snaps = data.snapshots || [];
    const histCountEl = document.getElementById("monHistoryTabCount");
    if (histCountEl) histCountEl.textContent = String(snaps.length);
    const tbody = document.getElementById("histTableBody");
    const wrap = document.getElementById("histTableWrap");
    const empty = document.getElementById("histEmpty");

    if (!snaps.length) {
      tbody.innerHTML = "";
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      return;
    }
    wrap.classList.remove("hidden");
    empty.classList.add("hidden");

    // Map snapshots per asset to find previous snapshot for comparison
    const byAsset = new Map();
    snaps.forEach(s => {
      if (!byAsset.has(s.asset_id)) byAsset.set(s.asset_id, []);
      byAsset.get(s.asset_id).push(s);
    });

    tbody.innerHTML = snaps.map(s => {
      const stBadge = s.scan_status === "success" ? "badge-low" : (s.scan_status === "partial" ? "badge-medium" : "badge-critical");
      const assetList = byAsset.get(s.asset_id) || [];
      const idx = assetList.findIndex(x => x.id === s.id);
      const prevSnap = idx >= 0 && idx + 1 < assetList.length ? assetList[idx + 1] : null;
      const expAtScan = s.days_remaining_at_scan != null ? `${s.days_remaining_at_scan}d at scan` : "—";
      const curExp = s.current_expiry_status ? s.current_expiry_status.label : "—";
      return `<tr>
        <td>${formatUtcShort(s.scanned_at)}</td>
        <td><strong>${escHtml(s.asset_name || s.target)}</strong><div style="font-size:0.7rem;color:var(--text-dim);font-family:monospace;">${escHtml(s.target)}:${s.port || 443}</div></td>
        <td><span class="badge ${stBadge}">${escHtml(s.scan_status)}</span>${s.error_message ? `<div style="font-size:0.7rem;color:var(--red-text);max-width:180px;white-space:normal;">${escHtml(s.error_message)}</div>` : ""}</td>
        <td>${escHtml(s.tls_version || "—")}<div style="font-size:0.7rem;color:var(--text-dim);font-family:monospace;">${escHtml(s.cipher_suite || "")}</div></td>
        <td>${escHtml(s.algorithm || "—")} ${s.key_size ? `(${escHtml(s.key_size)}b)` : ""}</td>
        <td class="mono-wrap">${s.cert_fingerprint ? escHtml(s.cert_fingerprint.slice(0, 18)) + "…" : (s.serial_number ? escHtml(s.serial_number) : "—")}</td>
        <td>
          <div>${s.not_after ? escHtml(s.not_after.slice(0, 10)) : "—"}</div>
          <div style="font-size:0.7rem;color:var(--text-muted);">${escHtml(expAtScan)} &rarr; ${escHtml(curExp)}</div>
        </td>
        <td>
          <div class="inv-action-btns">
            ${prevSnap ? `<button type="button" class="act-btn" onclick="compareSnapshotsByIds(${prevSnap.id}, ${s.id})">Compare Prev</button>` : ""}
            <button type="button" class="act-btn act-btn-primary" onclick="openAssetModal(${s.asset_id}, true)">Inspect</button>
          </div>
        </td>
      </tr>`;
    }).join("");
  } catch (e) {
    console.error("Failed to load scan history:", e);
  }
}

async function compareSnapshotsByIds(snapA, snapB) {
  try {
    const res = await fetch(apiUrl(`/monitoring/compare?snap_a=${snapA}&snap_b=${snapB}`));
    const data = await res.json();
    if (!data.success) {
      alert(data.error || "Comparison failed.");
      return;
    }
    renderScanComparison(data);
  } catch (e) {
    alert(`Comparison error: ${e.message}`);
  }
}

async function compareAssetLatest(assetId) {
  switchTab("history");
  try {
    const res = await fetch(apiUrl(`/monitoring/compare?asset_id=${assetId}`));
    const data = await res.json();
    if (!data.success) {
      alert(data.error || "Comparison requires at least 2 scans.");
      return;
    }
    renderScanComparison(data);
  } catch (e) {
    alert(`Comparison error: ${e.message}`);
  }
}

function renderScanComparison(data) {
  const card = document.getElementById("scanCompareCard");
  const body = document.getElementById("scanCompareBody");
  if (!card || !body) return;
  const p = data.previous_snapshot;
  const c = data.current_snapshot;
  body.innerHTML = `
    <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px;">
      Comparing snapshot <strong>#${p.id}</strong> (${formatUtcShort(p.scanned_at)}) vs <strong>#${c.id}</strong> (${formatUtcShort(c.scanned_at)}) — <strong>${data.changed_fields_count}</strong> changed attribute(s).
    </p>
    <div class="bulk-table-wrap">
      <table class="bulk-table">
        <thead><tr><th>Attribute</th><th>Previous</th><th>Current</th><th>Status</th></tr></thead>
        <tbody>
          ${(data.diffs || []).map(d => `<tr class="${d.changed ? "diff-row-changed" : ""}">
            <td><strong>${escHtml(d.label)}</strong></td>
            <td class="mono-wrap" style="max-width:260px;">${escHtml(d.previous || "—")}</td>
            <td class="mono-wrap" style="max-width:260px;">${escHtml(d.current || "—")}</td>
            <td><span class="badge ${d.changed ? "diff-badge-changed" : "diff-badge-same"}">${d.changed ? "Changed" : "Same"}</span></td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;
  card.classList.remove("hidden");
  card.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

const closeCompareBtn = document.getElementById("closeCompareBtn");
if (closeCompareBtn) closeCompareBtn.addEventListener("click", () => document.getElementById("scanCompareCard")?.classList.add("hidden"));
const histSearch = document.getElementById("histSearch");
if (histSearch) histSearch.addEventListener("input", debounce(loadScanHistory, 250));
const histFilterStatus = document.getElementById("histFilterStatus");
if (histFilterStatus) histFilterStatus.addEventListener("change", loadScanHistory);
const histRefreshBtn = document.getElementById("histRefreshBtn");
if (histRefreshBtn) histRefreshBtn.addEventListener("click", loadScanHistory);

// ── CBOM Generation, Interactive Viewer, Dependency Graph & Export History ────
let currentCbomModel = null;
let currentCbomTab = "graph";
let cbomCompFilterCat = "all";
let cbomNavFilterCat = "all";
let cbomRelFilterKind = "all";
let cbomGraphLayout = "radial";
let cbomSelectedRef = null;
let cbomSelectedEdgeKey = null;
let cbomGraphZoom = 1;
let cbomPanX = 0;
let cbomPanY = 0;
let cbomBaseVB = { x: 0, y: 0, w: 960, h: 620 };
let cbomCustomPos = new Map();
let cbomNavCollapsed = true;
let cbomDetailSubtab = "overview";
let cbomSelectedAssetId = "__all__";
let cbomAssetsList = [];

function cbomRoleLabel(n) {
  if (n.isRoot) return "Scope Root";
  if (n.category === "protocol") return "TLS Protocol";
  if (n.category === "certificate") return "X.509 Certificate";
  if (n.category === "application") return "Asset";
  if (n.category === "related-crypto-material") {
    return n.rcmP?.type === "secret-key" ? "Secret Key" : "Public Key";
  }
  if (n.category === "algorithm") {
    const prim = String(n.ap?.primitive || "").toLowerCase();
    const nm = String(n.name || "").toLowerCase();
    if (prim === "ae" || prim === "block-cipher" || prim === "stream-cipher" || nm.includes("aes") || nm.includes("chacha")) {
      return "Symmetric Cipher";
    }
    if (prim === "hash" || nm.startsWith("sha-") || nm.startsWith("sha")) {
      return "Cryptographic Hash";
    }
    if (prim === "signature") return "Digital Signature";
    if (prim === "kem" || prim === "key-agree" || prim === "pke") return "Key Establishment";
    return "Algorithm";
  }
  return cbomCategoryLabel(n.category);
}

function parseCbomModel(bom) {
  const safeBom = bom && typeof bom === "object" ? bom : {};
  const comps = Array.isArray(safeBom.components) ? safeBom.components : [];
  const metaComp = safeBom.metadata && typeof safeBom.metadata.component === "object" ? safeBom.metadata.component : null;
  const rawDeps = Array.isArray(safeBom.dependencies) ? safeBom.dependencies : [];

  const nodesByRef = new Map();
  const orderedRefs = [];

  if (metaComp && metaComp["bom-ref"]) {
    nodesByRef.set(metaComp["bom-ref"], {
      ref: metaComp["bom-ref"],
      name: metaComp.name || metaComp["bom-ref"],
      category: "root",
      raw: metaComp,
      propsMap: {},
      isRoot: true,
      provenanceKind: "inferred",
      provenanceLabel: "Scope Container",
      dependsOn: new Set(),
      usedBy: new Set(),
    });
  }

  for (const c of comps) {
    if (!c || typeof c !== "object") continue;
    const ref = c["bom-ref"] || `anon-${orderedRefs.length + 1}`;
    const cp = c.cryptoProperties && typeof c.cryptoProperties === "object" ? c.cryptoProperties : {};
    let category = cp.assetType || (c.type === "application" ? "application" : "other");
    const propsMap = {};
    for (const p of c.properties || []) {
      if (p && p.name) propsMap[p.name] = p.value;
    }

    const ap = cp.algorithmProperties || {};
    const certP = cp.certificateProperties || {};
    const rcmP = cp.relatedCryptoMaterialProperties || {};
    const protoP = cp.protocolProperties || {};

    nodesByRef.set(ref, {
      ref,
      name: c.name || ref,
      type: c.type || "cryptographic-asset",
      category,
      oid: cp.oid || null,
      raw: c,
      cp,
      ap,
      certP,
      rcmP,
      protoP,
      propsMap,
      isRoot: false,
      dependsOn: new Set(),
      usedBy: new Set(),
    });
    orderedRefs.push(ref);
  }

  // Track which algorithms are directly observed vs decomposed/inferred from cipher suites
  const directAlgoRefs = new Set();
  const cipherAlgoRefs = new Set();
  for (const ref of orderedRefs) {
    const n = nodesByRef.get(ref);
    if (n.certP.signatureAlgorithmRef) directAlgoRefs.add(n.certP.signatureAlgorithmRef);
    if (n.rcmP.algorithmRef) directAlgoRefs.add(n.rcmP.algorithmRef);
    for (const cs of n.protoP.cipherSuites || []) {
      for (const aRef of cs.algorithms || []) cipherAlgoRefs.add(aRef);
    }
  }

  const edges = [];
  const edgeKeys = new Set();
  function addEdge(from, to, label = "depends on", inferred = false) {
    if (!from || !to || !nodesByRef.has(from) || !nodesByRef.has(to)) return;
    const key = `${from}->${to}`;
    nodesByRef.get(from).dependsOn.add(to);
    nodesByRef.get(to).usedBy.add(from);
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push({ from, to, label, inferred });
    }
  }

  // Add explicit CycloneDX references with observed vs inferred semantics
  for (const ref of orderedRefs) {
    const n = nodesByRef.get(ref);
    if (n.certP.subjectPublicKeyRef) addEdge(ref, n.certP.subjectPublicKeyRef, "subject key", false);
    if (n.certP.signatureAlgorithmRef) addEdge(ref, n.certP.signatureAlgorithmRef, "signed by", false);
    if (n.rcmP.algorithmRef) addEdge(ref, n.rcmP.algorithmRef, "algorithm", false);
    for (const cr of n.protoP.cryptoRefArray || []) addEdge(ref, cr, "presents", false);
    for (const cs of n.protoP.cipherSuites || []) {
      for (const aRef of cs.algorithms || []) addEdge(ref, aRef, "cipher algo", true);
    }
  }

  for (const d of rawDeps) {
    if (!d || !d.ref) continue;
    for (const target of d.dependsOn || []) {
      const fromNode = nodesByRef.get(d.ref);
      const toNode = nodesByRef.get(target);
      let lbl = "uses";
      let inf = false;
      if (fromNode && toNode) {
        if (fromNode.isRoot) { lbl = "inventories"; inf = true; }
        else if (fromNode.category === "protocol" && toNode.category === "certificate") { lbl = "presents"; inf = false; }
        else if (fromNode.category === "protocol" && toNode.category === "algorithm") { lbl = "cipher algo"; inf = true; }
        else if (fromNode.category === "certificate" && toNode.category === "related-crypto-material") { lbl = "subject key"; inf = false; }
        else if (fromNode.category === "certificate" && toNode.category === "algorithm") { lbl = "signed by"; inf = false; }
        else if (fromNode.category === "related-crypto-material" && toNode.category === "algorithm") { lbl = "algorithm"; inf = false; }
      }
      addEdge(d.ref, target, lbl, inf);
    }
  }

  const isAlgoVulnerable = (algoNode) => {
    const qLvl = algoNode?.ap?.nistQuantumSecurityLevel;
    if (qLvl === 0) return true;
    if (typeof qLvl === "number" && qLvl > 0) return false;
    const text = `${algoNode?.name || ""} ${algoNode?.ap?.curve || ""}`;
    return /\b(rsa|ecdsa|ecdh|ecc|dsa|dh|secp|ed25519|ed448|sha1|md5)\b/i.test(text);
  };

  for (const ref of orderedRefs) {
    const n = nodesByRef.get(ref);
    n.roleLabel = cbomRoleLabel(n);

    // Provenance classification from actual CycloneDX source & links
    if (n.category === "protocol") {
      n.provenanceKind = "observed";
      n.provenanceLabel = "Observed · TLS Handshake";
    } else if (n.category === "certificate") {
      const src = n.propsMap["qsecure:source"] || "certificate";
      n.provenanceKind = "observed";
      n.provenanceLabel = src === "discovery" ? "Observed · Live X.509 Cert" : "Observed · Uploaded X.509 Cert";
    } else if (n.category === "related-crypto-material") {
      n.provenanceKind = "observed";
      n.provenanceLabel = "Observed · Subject Public Key";
    } else if (n.category === "algorithm") {
      if (directAlgoRefs.has(ref)) {
        n.provenanceKind = "observed";
        n.provenanceLabel = "Observed · Certificate / Key";
      } else if (cipherAlgoRefs.has(ref)) {
        n.provenanceKind = "inferred";
        n.provenanceLabel = "Inferred · Cipher Suite";
      } else {
        n.provenanceKind = "inferred";
        n.provenanceLabel = "Declared · Asset Record";
      }
    } else {
      n.provenanceKind = "inferred";
      n.provenanceLabel = "Declared · Inventory Asset";
    }

    let qStatus = "info";
    let qLabel = "Unspecified";
    if (n.category === "algorithm") {
      const qLvl = n.ap.nistQuantumSecurityLevel;
      if (qLvl === 0) {
        qStatus = "vuln";
        qLabel = "NIST L0";
      } else if (typeof qLvl === "number" && qLvl > 0) {
        qStatus = "safe";
        qLabel = `NIST L${qLvl}`;
      } else if (isAlgoVulnerable(n)) {
        qStatus = "vuln";
        qLabel = "Quantum-Vulnerable";
      }
    } else {
      const visited = new Set();
      const stack = Array.from(n.dependsOn);
      let hasVuln = false;
      let hasSafe = false;
      while (stack.length) {
        const cur = stack.pop();
        if (visited.has(cur)) continue;
        visited.add(cur);
        const target = nodesByRef.get(cur);
        if (!target) continue;
        if (target.category === "algorithm") {
          const qLvl = target.ap.nistQuantumSecurityLevel;
          if (isAlgoVulnerable(target)) hasVuln = true;
          else if (typeof qLvl === "number" && qLvl > 0) hasSafe = true;
        }
        target.dependsOn.forEach(nxt => stack.push(nxt));
      }
      if (hasVuln) {
        qStatus = "vuln";
        qLabel = "Uses L0 Algo";
      } else if (hasSafe) {
        qStatus = "safe";
        qLabel = "Quantum-Safe";
      }
    }
    n.qStatus = qStatus;
    n.qLabel = qLabel;

    // Resolve associated asset/domain
    let assoc = n.propsMap["qsecure:domain"] || (n.category === "certificate" || n.category === "application" ? n.name : "");
    if (!assoc) {
      for (const upRef of n.usedBy) {
        const up = nodesByRef.get(upRef);
        if (up && !up.isRoot) {
          assoc = up.propsMap["qsecure:domain"] || up.name;
          break;
        }
      }
    }
    n.associatedAsset = assoc || "—";
  }

  const nodes = orderedRefs.map(r => nodesByRef.get(r));
  const byCategory = {
    algorithm: nodes.filter(n => n.category === "algorithm"),
    certificate: nodes.filter(n => n.category === "certificate"),
    "related-crypto-material": nodes.filter(n => n.category === "related-crypto-material"),
    protocol: nodes.filter(n => n.category === "protocol"),
    application: nodes.filter(n => n.category === "application"),
  };

  const nonRootEdges = edges.filter(e => !nodesByRef.get(e.from)?.isRoot);
  return {
    bom: safeBom,
    nodesByRef,
    nodes,
    edges,
    nonRootEdges,
    observedEdgesCount: nonRootEdges.filter(e => !e.inferred).length,
    inferredEdgesCount: nonRootEdges.filter(e => e.inferred).length,
    byCategory,
    vulnAlgosCount: byCategory.algorithm.filter(n => n.qStatus === "vuln").length,
    vulnTotalCount: nodes.filter(n => n.qStatus === "vuln").length,
  };
}

function cbomCategoryLabel(cat) {
  const map = {
    algorithm: "Algorithm",
    certificate: "Certificate",
    "related-crypto-material": "Key",
    protocol: "Protocol",
    application: "Asset",
    root: "Scope Root",
  };
  return map[cat] || cat || "Component";
}

function cbomNodeVisual(n) {
  const role = String(n.roleLabel || "");
  if (n.isRoot || n.category === "application") {
    return {
      stroke: "#38bdf8", glow: "#2563eb", fillTop: "#173b7a", fillBot: "#091836",
      pillBg: "#eff6ff", pillColor: "#1d4ed8",
      icon: `<circle cx="12" cy="12" r="9"/><path d="M2 12h20M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>`,
      why: "Represents the root domain or asset inventory scope binding observed TLS endpoints, certificates, keys, and algorithms together.",
    };
  }
  if (n.category === "certificate") {
    return {
      stroke: "#10b981", glow: "#10b981", fillTop: "#0a3b31", fillBot: "#061b18",
      pillBg: "#ecfdf5", pillColor: "#047857",
      icon: `<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 12l2 2 4-4"/>`,
      why: "Provides X.509 cryptographic identity for the endpoint, binding its subject domain to its public key and issuer signature.",
    };
  }
  if (n.category === "related-crypto-material") {
    return {
      stroke: "#8b5cf6", glow: "#8b5cf6", fillTop: "#27175c", fillBot: "#110a29",
      pillBg: "#f5f3ff", pillColor: "#6d28d9",
      icon: `<circle cx="7.5" cy="15.5" r="4.5"/><path d="M11 12l9-9M17 6l2 2"/>`,
      why: "Asymmetric key material extracted from the certificate/handshake used to verify identity or establish TLS session keys.",
    };
  }
  if (n.category === "protocol") {
    return {
      stroke: "#f59e0b", glow: "#f59e0b", fillTop: "#3f2509", fillBot: "#1c1004",
      pillBg: "#fffbeb", pillColor: "#b45309",
      icon: `<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.3 10.8L15.7 7.2M8.3 13.2l7.4 3.6"/>`,
      why: "Negotiated transport security protocol coordinating key exchange, authentication, symmetric encryption, and integrity verification.",
    };
  }
  if (role === "Digital Signature") {
    return {
      stroke: "#ec4899", glow: "#ec4899", fillTop: "#3e112d", fillBot: "#1c0714",
      pillBg: "#fdf2f8", pillColor: "#be185d",
      icon: `<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>`,
      why: "Signs X.509 certificates and TLS handshake transcripts so clients can verify authenticity and detect tampering.",
    };
  }
  if (role === "Key Establishment") {
    return {
      stroke: "#0ea5e9", glow: "#0ea5e9", fillTop: "#0a3252", fillBot: "#051728",
      pillBg: "#f0f9ff", pillColor: "#0369a1",
      icon: `<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`,
      why: "Establishes shared ephemeral session secrets between client and server during the TLS handshake.",
    };
  }
  if (role === "Cryptographic Hash") {
    return {
      stroke: "#6366f1", glow: "#6366f1", fillTop: "#1a1f56", fillBot: "#0a0c26",
      pillBg: "#eef2ff", pillColor: "#4338ca",
      icon: `<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>`,
      why: "Produces fixed-length cryptographic digests for certificate signatures, handshake transcripts, and key derivation.",
    };
  }
  return {
    stroke: "#14b8a6", glow: "#14b8a6", fillTop: "#0a383a", fillBot: "#041a1b",
    pillBg: "#f0fdfa", pillColor: "#0f766e",
    icon: `<rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`,
    why: "Authenticated symmetric encryption cipher protecting application traffic confidentiality and integrity after the handshake.",
  };
}

function switchCbomTab(tabId) {
  currentCbomTab = tabId || "graph";
  document.querySelectorAll("#cbomViewerTabs .underline-tab-btn[data-cbomtab]").forEach(btn => {
    const active = btn.dataset.cbomtab === currentCbomTab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  ["graph", "components", "raw"].forEach(p => {
    document.getElementById(`cbomPane-${p}`)?.classList.toggle("hidden", p !== currentCbomTab);
  });
  if (currentCbomTab === "graph" && currentCbomModel) {
    renderCbomDependencyGraph();
  }
}

document.querySelectorAll("#cbomViewerTabs .underline-tab-btn[data-cbomtab]").forEach(btn => {
  btn.addEventListener("click", () => switchCbomTab(btn.dataset.cbomtab));
});

function clearCbomSelection() {
  cbomSelectedRef = null;
  cbomSelectedEdgeKey = null;
  hideCbomNodeTooltip();
  renderCbomComponentsTable();
  renderCbomDependencyGraph();
  renderCbomComponentDetail(null, "cbomGraphDetailPanel");
}

function selectCbomComponent(ref, targetTab = null, keepEdge = false) {
  cbomSelectedRef = ref;
  if (!keepEdge) cbomSelectedEdgeKey = null;
  if (targetTab) switchCbomTab(targetTab);
  renderCbomComponentsTable();
  renderCbomComponentDetail(ref, "cbomGraphDetailPanel");
  if (currentCbomTab === "graph") renderCbomDependencyGraph();
}

function selectCbomRelationship(fromRef, toRef) {
  cbomSelectedEdgeKey = `${fromRef}->${toRef}`;
  selectCbomComponent(fromRef, "graph", true);
}

function renderCbomComponentDetail(ref, containerId) {
  const container = document.getElementById(containerId);
  if (!container || !currentCbomModel) return;
  const n = ref ? currentCbomModel.nodesByRef.get(ref) : null;

  const headerBar = `
    <div class="cbom-insp-head">
      <span class="cbom-insp-title">Selected Component</span>
      ${n ? `<button type="button" class="cbom-insp-close" onclick="clearCbomSelection()" title="Clear selection" aria-label="Close inspection panel">&times;</button>` : ""}
    </div>
  `;

  if (!n) {
    container.innerHTML = `${headerBar}<div class="cbom-insp-body"><div class="cbom-drawer-empty">Select a node in the graph to inspect its properties, relationships, and provenance.</div></div>`;
    return;
  }

  const provBadge = `<span class="cbom-prov-pill ${n.provenanceKind === "observed" ? "prov-observed" : "prov-inferred"}">${n.provenanceKind === "observed" ? "Observed" : "Inferred"}</span>`;
  const kvRows = [
    ["Role", escHtml(n.roleLabel || cbomCategoryLabel(n.category))],
    ["Provenance", provBadge],
    ["Asset", escHtml(n.associatedAsset || "Inventory Scope")],
  ];
  if (n.oid) kvRows.push(["OID", `<span class="cell-mono">${escHtml(n.oid)}</span>`]);

  if (n.category === "algorithm") {
    kvRows.push(["Primitive", escHtml(n.ap.primitive || "—")]);
    if (n.ap.mode) kvRows.push(["Mode", escHtml(n.ap.mode)]);
    if (n.ap.curve) kvRows.push(["Curve", escHtml(n.ap.curve)]);
    if (n.ap.classicalSecurityLevel != null) kvRows.push(["Strength", `${n.ap.classicalSecurityLevel} bits`]);
    if (n.ap.nistQuantumSecurityLevel != null) kvRows.push(["NIST Q-Level", `Level ${n.ap.nistQuantumSecurityLevel}`]);
    if (Array.isArray(n.ap.cryptoFunctions) && n.ap.cryptoFunctions.length) {
      kvRows.push(["Functions", escHtml(n.ap.cryptoFunctions.join(", "))]);
    }
  } else if (n.category === "certificate") {
    kvRows.push(["Subject", `<span class="mono-wrap">${escHtml(n.certP.subjectName || n.name)}</span>`]);
    kvRows.push(["Issuer", `<span class="mono-wrap">${escHtml(n.certP.issuerName || "—")}</span>`]);
    if (n.certP.notValidAfter) kvRows.push(["Expires", escHtml(String(n.certP.notValidAfter).slice(0, 10))]);
    if (n.certP.signatureAlgorithmRef) {
      const sigN = currentCbomModel.nodesByRef.get(n.certP.signatureAlgorithmRef);
      kvRows.push(["Signature", escHtml(sigN ? sigN.name : n.certP.signatureAlgorithmRef)]);
    }
  } else if (n.category === "related-crypto-material") {
    kvRows.push(["Key Type", escHtml(n.rcmP.type || "—")]);
    kvRows.push(["Key Size", n.rcmP.size != null ? `${n.rcmP.size} bits` : "—"]);
    if (n.rcmP.state) kvRows.push(["State", escHtml(n.rcmP.state)]);
  } else if (n.category === "protocol") {
    kvRows.push(["Protocol", `${escHtml((n.protoP.type || "tls").toUpperCase())} ${escHtml(n.protoP.version || "—")}`]);
    const csNames = (n.protoP.cipherSuites || []).map(cs => cs.name).filter(Boolean);
    if (csNames.length) kvRows.push(["Cipher Suite", `<span class="mono-wrap">${escHtml(csNames.join(", "))}</span>`]);
  }

  const outEdges = currentCbomModel.edges.filter(e => e.from === n.ref);
  const inEdges = currentCbomModel.edges.filter(e => e.to === n.ref && !currentCbomModel.nodesByRef.get(e.from)?.isRoot);

  const depChips = outEdges.map(edge => {
    const target = currentCbomModel.nodesByRef.get(edge.to);
    const kindTag = edge.inferred ? "Inferred" : "Observed";
    return `<button type="button" class="cbom-dep-chip" onclick="selectCbomComponent('${escHtml(edge.to)}')" title="${escHtml(edge.label)} (${kindTag})">
      <span>${escHtml(target ? target.name : edge.to)}</span>
      <span style="font-size:0.65rem;color:var(--text-dim);font-weight:500;">${escHtml(edge.label)}</span>
    </button>`;
  }).join("");

  const usedByChips = inEdges.map(edge => {
    const src = currentCbomModel.nodesByRef.get(edge.from);
    return `<button type="button" class="cbom-dep-chip" onclick="selectCbomComponent('${escHtml(edge.from)}')" title="${escHtml(edge.label)}">
      <span>${escHtml(src ? src.name : edge.from)}</span>
      <span style="font-size:0.65rem;color:var(--text-dim);font-weight:500;">${escHtml(edge.label)}</span>
    </button>`;
  }).join("");

  container.innerHTML = `
    ${headerBar}
    <div class="cbom-insp-body">
      <div>
        <div class="cbom-drawer-title">${escHtml(n.name)}</div>
        <div class="cbom-drawer-ref">${escHtml(n.ref)}</div>
      </div>

      <div class="cbom-drawer-kv">
        ${kvRows.map(([k, v]) => `<div class="cbom-drawer-k">${escHtml(k)}</div><div class="cbom-drawer-v">${v}</div>`).join("")}
      </div>

      <div class="cbom-drawer-block">
        <div class="cbom-drawer-block-lbl">Depends On (${outEdges.length})</div>
        <div>${depChips || `<span style="font-size:0.74rem;color:var(--text-dim);">None</span>`}</div>
      </div>

      <div class="cbom-drawer-block">
        <div class="cbom-drawer-block-lbl">Used By (${inEdges.length})</div>
        <div>${usedByChips || `<span style="font-size:0.74rem;color:var(--text-dim);">None</span>`}</div>
      </div>
    </div>
  `;
}

function filterCbomComponentsByCat(cat) {
  cbomCompFilterCat = cat || "all";
  document.querySelectorAll("#cbomCompCatChips .cbom-cat-chip").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.cbomcat === cbomCompFilterCat);
  });
  renderCbomComponentsTable();
}

function renderCbomComponentsTable() {
  const grid = document.getElementById("cbomCompTableBody");
  const empty = document.getElementById("cbomCompEmpty");
  if (!grid || !currentCbomModel) return;

  const q = (document.getElementById("cbomCompSearch")?.value || "").trim().toLowerCase();
  const filtered = currentCbomModel.nodes.filter(n => {
    if (cbomCompFilterCat === "observed" && n.provenanceKind !== "observed") return false;
    if (cbomCompFilterCat === "inferred" && n.provenanceKind !== "inferred") return false;
    if (!["all", "observed", "inferred"].includes(cbomCompFilterCat) && n.category !== cbomCompFilterCat) return false;
    if (!q) return true;
    const blob = [
      n.name, n.ref, n.roleLabel, n.category, n.associatedAsset, n.provenanceLabel,
      n.ap?.primitive, n.ap?.curve, n.certP?.issuerName, n.certP?.subjectName, n.protoP?.version,
      ...(n.protoP?.cipherSuites || []).map(x => x.name),
    ].filter(Boolean).join(" ").toLowerCase();
    return blob.includes(q);
  });

  if (!filtered.length) {
    grid.innerHTML = "";
    if (empty) empty.classList.remove("hidden");
    return;
  }
  if (empty) empty.classList.add("hidden");

  const headHtml = `
    <div class="cbom-exp-table-head">
      <span>Component</span>
      <span>Type</span>
      <span>Role</span>
      <span>Status</span>
    </div>
  `;

  grid.innerHTML = headHtml + filtered.map(n => {
    const activeCls = cbomSelectedRef === n.ref ? "active" : "";
    const provCls = n.provenanceKind === "observed" ? "prov-observed" : "prov-inferred";
    const provTxt = n.provenanceKind === "observed" ? "Observed" : "Inferred";
    return `<button type="button" class="cbom-explorer-row ${activeCls}" onclick="selectCbomComponent('${escHtml(n.ref)}', 'graph')">
      <span class="cbom-exp-name" title="${escHtml(n.name)}">${escHtml(n.name)}</span>
      <span style="font-size:0.78rem;color:var(--text-muted);">${escHtml(cbomCategoryLabel(n.category))}</span>
      <span style="font-size:0.78rem;color:var(--text);">${escHtml(n.roleLabel)}</span>
      <span><span class="cbom-prov-pill ${provCls}">${provTxt}</span></span>
    </button>`;
  }).join("");
}

function applyCbomSvgViewBox() {
  const svg = document.getElementById("cbomGraphSvg");
  if (!svg) return;
  const vb = cbomBaseVB;
  const zw = vb.w / cbomGraphZoom;
  const zh = vb.h / cbomGraphZoom;
  const vx = vb.x + (vb.w - zw) / 2 + cbomPanX;
  const vy = vb.y + (vb.h - zh) / 2 + cbomPanY;
  svg.setAttribute("viewBox", `${vx.toFixed(1)} ${vy.toFixed(1)} ${zw.toFixed(1)} ${zh.toFixed(1)}`);
}

function fitCbomGraphToScreen() {
  cbomGraphZoom = 1;
  cbomPanX = 0;
  cbomPanY = 0;
  applyCbomSvgViewBox();
}

function boxEdgeAnchor(cx, cy, w, h, tx, ty) {
  const dx = tx - cx;
  const dy = ty - cy;
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return { x: cx, y: cy };
  const hx = w / 2 + 2;
  const hy = h / 2 + 2;
  const s = Math.min(hx / (Math.abs(dx) || 1e-6), hy / (Math.abs(dy) || 1e-6));
  return { x: cx + dx * s, y: cy + dy * s };
}

function circleAnchor(cx, cy, r, tx, ty) {
  const dx = tx - cx;
  const dy = ty - cy;
  const dist = Math.hypot(dx, dy) || 1;
  return { x: cx + (dx / dist) * (r + 3), y: cy + (dy / dist) * (r + 3) };
}

function computeCbomEdgeGeometry(p1, p2, layoutMode) {
  if (layoutMode === "layered") {
    const x1 = p1.cx + p1.w / 2;
    const y1 = p1.cy;
    const x2 = p2.cx - p2.w / 2;
    const y2 = p2.cy;
    const dx = Math.max(38, Math.abs(x2 - x1) * 0.45);
    return {
      d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      lx: (x1 + x2) / 2,
      ly: (y1 + y2) / 2 - 5,
    };
  }
  const a1 = p1.r ? circleAnchor(p1.cx, p1.cy, p1.r, p2.cx, p2.cy) : boxEdgeAnchor(p1.cx, p1.cy, p1.w, p1.h, p2.cx, p2.cy);
  const a2 = p2.r ? circleAnchor(p2.cx, p2.cy, p2.r, p1.cx, p1.cy) : boxEdgeAnchor(p2.cx, p2.cy, p2.w, p2.h, p1.cx, p1.cy);
  const dx = a2.x - a1.x;
  const dy = a2.y - a1.y;
  const dist = Math.hypot(dx, dy) || 1;
  const bend = Math.min(26, dist * 0.11);
  const nx = -dy / dist;
  const ny = dx / dist;
  const qx = (a1.x + a2.x) / 2 + nx * bend;
  const qy = (a1.y + a2.y) / 2 + ny * bend;
  return {
    d: `M ${a1.x.toFixed(1)} ${a1.y.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)}, ${a2.x.toFixed(1)} ${a2.y.toFixed(1)}`,
    lx: 0.25 * a1.x + 0.5 * qx + 0.25 * a2.x,
    ly: 0.25 * a1.y + 0.5 * qy + 0.25 * a2.y - 4,
  };
}

function showCbomNodeTooltip(evt, n) {
  const tip = document.getElementById("cbomGraphTooltip");
  const stage = document.getElementById("cbomGraphStage");
  if (!tip || !stage) return;
  let spec = n.associatedAsset && n.associatedAsset !== "—" ? n.associatedAsset : "";
  if (n.category === "algorithm") spec = `${n.ap.primitive || "algo"}${n.ap.classicalSecurityLevel != null ? ` · ${n.ap.classicalSecurityLevel}-bit` : ""}`;
  else if (n.category === "certificate") spec = n.certP.issuerName ? `Issuer: ${n.certP.issuerName}` : "X.509 Certificate";
  else if (n.category === "related-crypto-material") spec = `${n.rcmP.type || "key"}${n.rcmP.size ? ` · ${n.rcmP.size}-bit` : ""}`;
  else if (n.category === "protocol") spec = `${(n.protoP.type || "tls").toUpperCase()} ${n.protoP.version || ""}`;

  const inC = currentCbomModel.edges.filter(e => e.to === n.ref && !currentCbomModel.nodesByRef.get(e.from)?.isRoot).length;
  const outC = currentCbomModel.edges.filter(e => e.from === n.ref).length;
  tip.innerHTML = `
    <div style="font-weight:700;color:#f8fafc;margin-bottom:2px;">${escHtml(n.name)}</div>
    <div style="color:#60a5fa;font-size:0.68rem;font-weight:600;">${escHtml(n.roleLabel)} · ${n.provenanceKind === "observed" ? "Observed" : "Inferred"}</div>
    ${spec ? `<div style="color:#cbd5e1;margin-top:3px;">${escHtml(spec)}</div>` : ""}
    <div style="color:#94a3b8;font-size:0.67rem;margin-top:3px;">${inC} incoming · ${outC} outbound</div>
  `;
  const rect = stage.getBoundingClientRect();
  const left = Math.min(rect.width - 260, Math.max(10, evt.clientX - rect.left + 14));
  const top = Math.min(rect.height - 95, Math.max(10, evt.clientY - rect.top + 14));
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
  tip.classList.remove("hidden");
}

function hideCbomNodeTooltip() {
  document.getElementById("cbomGraphTooltip")?.classList.add("hidden");
}

function renderCbomDependencyGraph() {
  const svg = document.getElementById("cbomGraphSvg");
  const empty = document.getElementById("cbomGraphEmpty");
  if (!svg || !currentCbomModel) return;

  const showRoot = Boolean(document.getElementById("cbomGraphShowRoot")?.checked);
  const highlightVuln = Boolean(document.getElementById("cbomGraphHighlightVuln")?.checked);
  const searchQ = (document.getElementById("cbomGraphSearch")?.value || "").trim().toLowerCase();

  const visibleNodes = [];
  if (showRoot) {
    currentCbomModel.nodesByRef.forEach(n => { if (n.isRoot) visibleNodes.push(n); });
  }
  visibleNodes.push(...currentCbomModel.nodes);

  if (!visibleNodes.length) {
    svg.innerHTML = "";
    svg.classList.add("hidden");
    empty?.classList.remove("hidden");
    return;
  }
  svg.classList.remove("hidden");
  empty?.classList.add("hidden");

  const visSet = new Set(visibleNodes.map(n => n.ref));
  const visEdges = currentCbomModel.edges.filter(e => visSet.has(e.from) && visSet.has(e.to));

  const nodeW = 186;
  const nodeH = 56;
  const posMap = new Map();
  const ringRadii = [];

  if (cbomGraphLayout === "layered") {
    const rankMap = new Map();
    for (const n of visibleNodes) {
      if (n.isRoot) rankMap.set(n.ref, 0);
      else if (n.category === "protocol" || n.category === "application") rankMap.set(n.ref, showRoot ? 1 : 0);
      else if (n.category === "certificate") rankMap.set(n.ref, showRoot ? 2 : 1);
      else if (n.category === "related-crypto-material") rankMap.set(n.ref, showRoot ? 3 : 2);
      else rankMap.set(n.ref, showRoot ? 4 : 3);
    }
    const columns = new Map();
    for (const n of visibleNodes) {
      const r = rankMap.get(n.ref);
      if (!columns.has(r)) columns.set(r, []);
      columns.get(r).push(n);
    }
    const colRanks = Array.from(columns.keys()).sort((a, b) => a - b);
    const colGap = 96;
    const rowGap = 22;
    const maxRows = Math.max(...colRanks.map(r => columns.get(r).length), 1);
    const totalH = maxRows * nodeH + Math.max(0, maxRows - 1) * rowGap;
    colRanks.forEach((r, colIdx) => {
      const colNodes = columns.get(r);
      const colH = colNodes.length * nodeH + Math.max(0, colNodes.length - 1) * rowGap;
      const startY = (totalH - colH) / 2;
      colNodes.forEach((n, i) => {
        posMap.set(n.ref, {
          cx: 40 + colIdx * (nodeW + colGap) + nodeW / 2,
          cy: 36 + startY + i * (nodeH + rowGap) + nodeH / 2,
          w: nodeW,
          h: nodeH,
        });
      });
    });
  } else {
    // Circular Radial Topology Layout
    const rootCandidate = visibleNodes.find(n => n.isRoot);
    const layer1 = visibleNodes.filter(n => !n.isRoot && (n.category === "protocol" || n.category === "application"));
    const layer2 = visibleNodes.filter(n => !n.isRoot && (n.category === "certificate" || n.category === "related-crypto-material"));
    const layer3 = visibleNodes.filter(n => !n.isRoot && n.category !== "protocol" && n.category !== "application" && n.category !== "certificate" && n.category !== "related-crypto-material");

    let centerNode = rootCandidate || null;
    let ring1 = layer1;
    let ring2 = layer2;
    let ring3 = layer3;

    if (!centerNode) {
      if (layer1.length === 1) {
        centerNode = layer1[0];
        ring1 = [];
      } else if (!layer1.length && layer2.length === 1) {
        centerNode = layer2[0];
        ring2 = [];
      }
    }

    const activeRings = [];
    const nonCenterNodes = visibleNodes.filter(n => !centerNode || n.ref !== centerNode.ref);
    if (nonCenterNodes.length <= 10) {
      if (nonCenterNodes.length) activeRings.push(nonCenterNodes);
    } else {
      if (ring1.length) activeRings.push(ring1);
      if (ring2.length) activeRings.push(ring2);
      if (ring3.length) activeRings.push(ring3);
    }

    if (centerNode) {
      posMap.set(centerNode.ref, { cx: 0, cy: 0, r: 54, w: 112, h: 112 });
    }

    const angleOfRef = new Map();
    if (centerNode) angleOfRef.set(centerNode.ref, 0);

    let prevRadius = centerNode ? 54 : 0;
    activeRings.forEach((nodes, idx) => {
      const orbR = nodes.length <= 8 ? 44 : (nodes.length <= 12 ? 38 : 32);
      const minCirc = nodes.length * (orbR * 2.55);
      const r = Math.max(prevRadius + orbR + 72, Math.ceil(minCirc / (2 * Math.PI)), 176 + idx * 108);
      prevRadius = r;
      ringRadii.push(r);

      // Sort nodes loosely by parent angle to minimize edge crossings
      const scored = nodes.map((n, origIdx) => {
        const parentAngles = [];
        n.usedBy.forEach(pRef => {
          if (angleOfRef.has(pRef)) parentAngles.push(angleOfRef.get(pRef));
        });
        const avgAng = parentAngles.length
          ? parentAngles.reduce((a, b) => a + b, 0) / parentAngles.length
          : (origIdx / Math.max(nodes.length, 1)) * Math.PI * 2 - Math.PI / 2;
        return { n, avgAng, origIdx };
      }).sort((a, b) => a.avgAng - b.avgAng || a.origIdx - b.origIdx);

      const offset = (idx % 2 === 1 ? Math.PI / Math.max(nodes.length, 2) : 0) - Math.PI / 2;
      scored.forEach((item, i) => {
        const theta = nodes.length === 1 ? offset : offset + (i / nodes.length) * Math.PI * 2;
        angleOfRef.set(item.n.ref, theta);
        posMap.set(item.n.ref, {
          cx: Math.cos(theta) * r,
          cy: Math.sin(theta) * r,
          r: orbR,
          w: orbR * 2 + 6,
          h: orbR * 2 + 6,
        });
      });
    });
  }

  // Apply user-dragged custom coordinates if any
  for (const n of visibleNodes) {
    if (cbomCustomPos.has(n.ref) && posMap.has(n.ref)) {
      const cur = posMap.get(n.ref);
      const custom = cbomCustomPos.get(n.ref);
      posMap.set(n.ref, { ...cur, cx: custom.cx, cy: custom.cy });
    }
  }

  // Compute dynamic Base ViewBox framing all nodes
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  posMap.forEach(p => {
    minX = Math.min(minX, p.cx - p.w / 2);
    minY = Math.min(minY, p.cy - p.h / 2);
    maxX = Math.max(maxX, p.cx + p.w / 2);
    maxY = Math.max(maxY, p.cy + p.h / 2);
  });
  if (!isFinite(minX)) { minX = -300; maxX = 300; minY = -200; maxY = 200; }
  const pad = 34;
  cbomBaseVB = {
    x: minX - pad,
    y: minY - pad,
    w: Math.max(540, (maxX - minX) + pad * 2),
    h: Math.max(420, (maxY - minY) + pad * 2),
  };

  let connectedSet = null;
  let edgeFocusPair = null;
  if (cbomSelectedEdgeKey) {
    const [ef, et] = cbomSelectedEdgeKey.split("->");
    if (ef && et && visSet.has(ef) && visSet.has(et)) {
      connectedSet = new Set([ef, et]);
      edgeFocusPair = `${ef}->${et}`;
    }
  } else if (cbomSelectedRef && currentCbomModel.nodesByRef.has(cbomSelectedRef)) {
    connectedSet = new Set([cbomSelectedRef]);
    const walk = (ref, dirKey) => {
      const stack = [ref];
      const seen = new Set();
      while (stack.length) {
        const cur = stack.pop();
        if (seen.has(cur)) continue;
        seen.add(cur);
        connectedSet.add(cur);
        const node = currentCbomModel.nodesByRef.get(cur);
        if (node) node[dirKey].forEach(nxt => { if (visSet.has(nxt)) stack.push(nxt); });
      }
    };
    walk(cbomSelectedRef, "dependsOn");
    walk(cbomSelectedRef, "usedBy");
  }

  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}) => {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    return node;
  };

  svg.innerHTML = "";
  applyCbomSvgViewBox();

  const defs = el("defs");
  const marker = el("marker", { id: "cbomArrow", markerWidth: "7", markerHeight: "6", refX: "6", refY: "3", orient: "auto" });
  marker.appendChild(el("path", { d: "M0,0 L7,3 L0,6 Z", fill: "#64748b" }));
  const markerActive = el("marker", { id: "cbomArrowActive", markerWidth: "8", markerHeight: "6", refX: "7", refY: "3", orient: "auto" });
  markerActive.appendChild(el("path", { d: "M0,0 L8,3 L0,6 Z", fill: "#3b82f6" }));

  const glow = el("filter", { id: "cbomNodeGlow", x: "-35%", y: "-35%", width: "170%", height: "170%" });
  glow.appendChild(el("feDropShadow", { dx: "0", dy: "0", stdDeviation: "4.5", "flood-color": "#3b82f6", "flood-opacity": "0.5" }));

  defs.appendChild(marker);
  defs.appendChild(markerActive);
  defs.appendChild(glow);
  svg.appendChild(defs);

  // Minimal concentric orbital rings in radial mode
  if (cbomGraphLayout === "radial") {
    const orbitLayer = el("g", { "pointer-events": "none" });
    for (const r of ringRadii) {
      orbitLayer.appendChild(el("circle", {
        cx: 0, cy: 0, r: r,
        fill: "none",
        stroke: "rgba(148, 163, 184, 0.18)",
        "stroke-width": "1",
        "stroke-dasharray": "4,5",
      }));
    }
    svg.appendChild(orbitLayer);
  }

  const edgeRefs = [];
  const labelLayer = el("g", { "pointer-events": "none" });
  const edgesLayer = el("g");
  const nodesLayer = el("g");

  for (const edge of visEdges) {
    const p1 = posMap.get(edge.from);
    const p2 = posMap.get(edge.to);
    if (!p1 || !p2) continue;

    const geom = computeCbomEdgeGeometry(p1, p2, cbomGraphLayout);
    const edgeId = `${edge.from}->${edge.to}`;
    const isHighlighted = edgeFocusPair
      ? edgeFocusPair === edgeId
      : Boolean(connectedSet && connectedSet.has(edge.from) && connectedSet.has(edge.to));
    const isDimmed = connectedSet && !isHighlighted;

    const cls = `g-edge${edge.inferred ? " edge-inferred" : ""}${isHighlighted ? " edge-flow-active" : ""}${isDimmed ? " dimmed" : ""}`;
    const path = el("path", {
      d: geom.d,
      fill: "none",
      stroke: isHighlighted ? "#3b82f6" : (edge.inferred ? "rgba(148, 163, 184, 0.42)" : "rgba(148, 163, 184, 0.65)"),
      "stroke-width": isHighlighted ? "2.1" : "1.35",
      "marker-end": isHighlighted ? "url(#cbomArrowActive)" : "url(#cbomArrow)",
      class: cls,
    });
    const title = el("title");
    title.textContent = `${edge.from} --(${edge.label} · ${edge.inferred ? "Inferred" : "Observed"})--> ${edge.to}`;
    path.appendChild(title);
    edgesLayer.appendChild(path);

    let lblGroup = null;
    if (isHighlighted && edge.label) {
      lblGroup = el("g");
      const pillW = Math.max(54, edge.label.length * 6.1 + 12);
      const pillRect = el("rect", {
        x: geom.lx - pillW / 2, y: geom.ly - 10, width: pillW, height: 15, rx: 4,
        fill: "#0f172a", stroke: "#3b82f6", "stroke-width": "1",
      });
      const t = el("text", {
        x: geom.lx, y: geom.ly + 1, "text-anchor": "middle",
        fill: "#93c5fd", "font-size": "9", "font-weight": "600", "font-family": "Inter, sans-serif",
      });
      t.textContent = edge.label;
      lblGroup.appendChild(pillRect);
      lblGroup.appendChild(t);
      labelLayer.appendChild(lblGroup);
    }

    edgeRefs.push({ edge, path, lblGroup, pillW: edge.label ? Math.max(54, edge.label.length * 6.1 + 12) : 0 });
  }

  const refreshConnectedEdges = (movedRef) => {
    for (const item of edgeRefs) {
      if (item.edge.from !== movedRef && item.edge.to !== movedRef) continue;
      const p1 = posMap.get(item.edge.from);
      const p2 = posMap.get(item.edge.to);
      if (!p1 || !p2) continue;
      const geom = computeCbomEdgeGeometry(p1, p2, cbomGraphLayout);
      item.path.setAttribute("d", geom.d);
      if (item.lblGroup) {
        const rect = item.lblGroup.querySelector("rect");
        const txt = item.lblGroup.querySelector("text");
        if (rect) {
          rect.setAttribute("x", String(geom.lx - item.pillW / 2));
          rect.setAttribute("y", String(geom.ly - 10));
        }
        if (txt) {
          txt.setAttribute("x", String(geom.lx));
          txt.setAttribute("y", String(geom.ly + 1));
        }
      }
    }
  };

  const nodeElemMap = new Map();
  const applyHoverHighlight = (hoverRef) => {
    const neighborSet = new Set();
    for (const item of edgeRefs) {
      const lit = Boolean(hoverRef && (item.edge.from === hoverRef || item.edge.to === hoverRef));
      item.path.classList.toggle("edge-hover-lit", lit);
      if (lit) {
        item.path.setAttribute("marker-end", "url(#cbomArrowActive)");
        neighborSet.add(item.edge.from);
        neighborSet.add(item.edge.to);
      } else {
        const eid = `${item.edge.from}->${item.edge.to}`;
        const stayed = edgeFocusPair
          ? edgeFocusPair === eid
          : Boolean(connectedSet && connectedSet.has(item.edge.from) && connectedSet.has(item.edge.to));
        item.path.setAttribute("marker-end", stayed ? "url(#cbomArrowActive)" : "url(#cbomArrow)");
      }
    }
    nodeElemMap.forEach((nodeEl, nRef) => {
      nodeEl.classList.toggle("node-hover-lit", Boolean(hoverRef && neighborSet.has(nRef)));
    });
  };

  for (const n of visibleNodes) {
    const pos = posMap.get(n.ref);
    if (!pos) continue;
    const isSelected = cbomSelectedRef === n.ref;
    const isSearchHit = Boolean(searchQ && [n.name, n.roleLabel, n.associatedAsset, n.ref].join(" ").toLowerCase().includes(searchQ));
    const isVulnMatch = highlightVuln && n.qStatus === "vuln";
    const isDimmed = (connectedSet && !connectedSet.has(n.ref))
      || (highlightVuln && !isVulnMatch && !connectedSet)
      || (searchQ && !isSearchHit && !connectedSet);

    const vis = cbomNodeVisual(n);
    const strokeCol = isVulnMatch ? "#ef4444" : (isSelected || isSearchHit ? "#60a5fa" : vis.stroke);
    const useRadialOrb = cbomGraphLayout === "radial" && pos.r;

    const g = el("g", {
      transform: useRadialOrb
        ? `translate(${pos.cx.toFixed(1)}, ${pos.cy.toFixed(1)})`
        : `translate(${(pos.cx - pos.w / 2).toFixed(1)}, ${(pos.cy - pos.h / 2).toFixed(1)})`,
      class: `g-node${isDimmed ? " dimmed" : ""}`,
      tabindex: "0",
      role: "button",
      "aria-label": `${n.name} (${n.roleLabel})`,
    });
    nodeElemMap.set(n.ref, g);
    if (isSelected || isSearchHit) {
      g.setAttribute("filter", "url(#cbomNodeGlow)");
    }

    if (useRadialOrb) {
      const r = pos.r;
      if (n.isRoot) {
        g.appendChild(el("circle", {
          cx: 0, cy: 0, r: r + 7,
          fill: "none",
          stroke: "#38bdf8",
          "stroke-width": "1.2",
          class: "cbom-hub-pulse",
        }));
      }
      if (isSelected || isSearchHit || isVulnMatch) {
        g.appendChild(el("circle", {
          cx: 0, cy: 0, r: r + 5,
          fill: "none",
          stroke: isVulnMatch ? "#ef4444" : "#60a5fa",
          "stroke-width": "1.6",
          "stroke-opacity": "0.6",
        }));
      }

      const orbCircle = el("circle", {
        cx: 0, cy: 0, r: r,
        fill: isSelected ? "#172554" : vis.fillTop,
        "fill-opacity": "0.94",
        stroke: strokeCol,
        "stroke-width": isSelected || isSearchHit || isVulnMatch || n.isRoot ? "2.2" : "1.7",
        class: "cbom-orb-main",
      });
      if (n.provenanceKind === "inferred" && !isSelected && !n.isRoot) {
        orbCircle.setAttribute("stroke-dasharray", "4,3");
      }
      g.appendChild(orbCircle);

      g.appendChild(el("circle", {
        cx: 0, cy: 0, r: r - 4,
        fill: "none",
        stroke: "rgba(255,255,255,0.08)",
        "stroke-width": "1",
      }));

      const iconScale = n.isRoot ? 0.88 : 0.7;
      const iconY = n.isRoot ? -r * 0.62 : -r * 0.64;
      const iconG = el("g", {
        transform: `translate(${(-12 * iconScale).toFixed(1)}, ${iconY.toFixed(1)}) scale(${iconScale})`,
        fill: "none",
        stroke: "#f8fafc",
        "stroke-width": "1.9",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      iconG.innerHTML = vis.icon;
      g.appendChild(iconG);

      const labelPrimary = n.isRoot
        ? (currentCbomModel.byCategory.certificate[0]?.associatedAsset || n.name)
        : (n.category === "certificate" ? "Certificate"
          : n.category === "related-crypto-material" ? "Public Key"
          : n.category === "protocol" ? "TLS Protocol"
          : (n.roleLabel === "Algorithm" ? n.name : n.roleLabel));
      const maxChars = n.isRoot ? 17 : 14;
      const primaryStr = labelPrimary.length > maxChars ? `${labelPrimary.slice(0, maxChars - 1)}…` : labelPrimary;

      const t1 = el("text", {
        x: 0,
        y: n.isRoot ? 10 : 8,
        "text-anchor": "middle",
        fill: "#f8fafc",
        "font-size": n.isRoot ? "12" : "10",
        "font-weight": "700",
        "font-family": "Inter, sans-serif",
      });
      t1.textContent = primaryStr;
      g.appendChild(t1);

      let subRaw = "";
      if (n.isRoot) subRaw = "(Scope Root)";
      else if (n.category === "certificate" || n.category === "related-crypto-material" || n.category === "protocol") subRaw = n.name;
      else if (n.category === "algorithm") subRaw = `(${n.name})`;
      else subRaw = n.associatedAsset || "";

      const subMax = n.isRoot ? 18 : 15;
      const subStr = subRaw.length > subMax ? `${subRaw.slice(0, subMax - 1)}…` : subRaw;
      const t2 = el("text", {
        x: 0,
        y: n.isRoot ? 26 : 21,
        "text-anchor": "middle",
        fill: "#cbd5e1",
        "font-size": n.isRoot ? "9.5" : "8",
        "font-weight": "500",
        "font-family": "Inter, sans-serif",
      });
      t2.textContent = subStr;
      g.appendChild(t2);
    } else {
      const cardRect = el("rect", {
        x: 0, y: 0, width: pos.w, height: pos.h, rx: 8, ry: 8,
        fill: isSelected ? "#172554" : vis.fillTop,
        stroke: strokeCol,
        "stroke-width": isSelected || isSearchHit || isVulnMatch ? "2" : "1.3",
        class: "cbom-orb-main",
      });
      if (n.provenanceKind === "inferred" && !isSelected && !n.isRoot) {
        cardRect.setAttribute("stroke-dasharray", "4,3");
      }
      g.appendChild(cardRect);

      const catTxt = el("text", {
        x: 12, y: 17,
        fill: strokeCol,
        "font-size": "8.5", "font-weight": "700", "font-family": "Inter, sans-serif",
      });
      catTxt.textContent = (n.roleLabel || cbomCategoryLabel(n.category)).toUpperCase();
      g.appendChild(catTxt);

      const provTag = el("text", {
        x: pos.w - 10, y: 17, "text-anchor": "end",
        fill: n.provenanceKind === "observed" ? "#cbd5e1" : "#64748b",
        "font-size": "8", "font-weight": "700", "font-family": "Inter, sans-serif",
      });
      provTag.textContent = n.isRoot ? "ROOT" : (n.provenanceKind === "observed" ? "OBS" : "INF");
      g.appendChild(provTag);

      const maxChars = Math.floor((pos.w - 22) / 6.9);
      const nameStr = n.name.length > maxChars ? `${n.name.slice(0, maxChars - 1)}…` : n.name;
      const titleTxt = el("text", {
        x: 12, y: 36,
        fill: "#f8fafc",
        "font-size": "11.5", "font-weight": "600", "font-family": "Inter, sans-serif",
      });
      titleTxt.textContent = nameStr;
      g.appendChild(titleTxt);

      let sub = "";
      if (n.category === "algorithm") sub = `${n.ap.primitive || "algo"}${n.ap.classicalSecurityLevel != null ? ` · ${n.ap.classicalSecurityLevel}-bit` : ""}`;
      else if (n.category === "certificate") sub = n.certP.issuerName ? `Issuer: ${n.certP.issuerName}` : "X.509 Certificate";
      else if (n.category === "related-crypto-material") sub = `${n.rcmP.type || "key"}${n.rcmP.size ? ` · ${n.rcmP.size}-bit` : ""}`;
      else if (n.category === "protocol") sub = `${(n.protoP.type || "tls").toUpperCase()} ${n.protoP.version || ""}`;
      else sub = n.associatedAsset || n.ref;

      const subTxt = el("text", {
        x: 12, y: 49,
        fill: "#94a3b8",
        "font-size": "9.2", "font-family": "Inter, sans-serif",
      });
      subTxt.textContent = sub.length > 26 ? `${sub.slice(0, 25)}…` : sub;
      g.appendChild(subTxt);
    }

    let dragging = false;
    let moved = false;
    let startClientX = 0;
    let startClientY = 0;
    let startCx = pos.cx;
    let startCy = pos.cy;

    g.addEventListener("pointerenter", (evt) => {
      if (!dragging) {
        showCbomNodeTooltip(evt, n);
        applyHoverHighlight(n.ref);
      }
    });
    g.addEventListener("pointermove", (evt) => { if (!dragging) showCbomNodeTooltip(evt, n); });
    g.addEventListener("pointerleave", () => {
      hideCbomNodeTooltip();
      applyHoverHighlight(null);
    });

    g.addEventListener("pointerdown", (evt) => {
      if (evt.button !== 0) return;
      evt.stopPropagation();
      dragging = true;
      moved = false;
      startClientX = evt.clientX;
      startClientY = evt.clientY;
      const curP = posMap.get(n.ref);
      startCx = curP.cx;
      startCy = curP.cy;
      try { g.setPointerCapture(evt.pointerId); } catch (_) { }
      hideCbomNodeTooltip();
    });

    g.addEventListener("pointermove", (evt) => {
      if (!dragging) return;
      const rect = svg.getBoundingClientRect();
      const zw = cbomBaseVB.w / cbomGraphZoom;
      const zh = cbomBaseVB.h / cbomGraphZoom;
      const dxPx = evt.clientX - startClientX;
      const dyPx = evt.clientY - startClientY;
      if (Math.hypot(dxPx, dyPx) > 4) moved = true;
      if (!moved) return;

      const newCx = startCx + dxPx * (zw / Math.max(rect.width, 1));
      const newCy = startCy + dyPx * (zh / Math.max(rect.height, 1));
      const curP = posMap.get(n.ref);
      curP.cx = newCx;
      curP.cy = newCy;
      cbomCustomPos.set(n.ref, { cx: newCx, cy: newCy });
      g.setAttribute(
        "transform",
        useRadialOrb
          ? `translate(${newCx.toFixed(1)}, ${newCy.toFixed(1)})`
          : `translate(${(newCx - curP.w / 2).toFixed(1)}, ${(newCy - curP.h / 2).toFixed(1)})`
      );
      refreshConnectedEdges(n.ref);
    });

    const endDrag = (evt) => {
      if (!dragging) return;
      dragging = false;
      try { g.releasePointerCapture(evt.pointerId); } catch (_) { }
      if (!moved) {
        selectCbomComponent(n.ref);
      }
    };
    g.addEventListener("pointerup", endDrag);
    g.addEventListener("pointercancel", () => { dragging = false; });

    g.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter" || evt.key === " ") {
        evt.preventDefault();
        selectCbomComponent(n.ref);
      }
    });

    nodesLayer.appendChild(g);
  }

  svg.appendChild(edgesLayer);
  svg.appendChild(labelLayer);
  svg.appendChild(nodesLayer);
}

function highlightJsonHtml(jsonStr) {
  const escaped = escHtml(jsonStr);
  return escaped.replace(
    /(&quot;(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\&]|&(?!quot;))*&quot;(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      if (match.startsWith("&quot;")) {
        if (match.endsWith(":")) {
          const colonIdx = match.lastIndexOf(":");
          return `<span class="json-k">${match.slice(0, colonIdx)}</span>${match.slice(colonIdx)}`;
        }
        return `<span class="json-s">${match}</span>`;
      }
      if (/true|false/.test(match)) return `<span class="json-b">${match}</span>`;
      if (/null/.test(match)) return `<span class="json-null">${match}</span>`;
      return `<span class="json-n">${match}</span>`;
    }
  );
}

async function populateCbomAssetSelector() {
  const sel = document.getElementById("cbomAssetSelect");
  if (!sel) return;
  try {
    const res = await fetch(apiUrl("/inventory?per_page=200"));
    const data = await res.json();
    if (!data.success) return;
    cbomAssetsList = data.assets || [];
    const curVal = cbomSelectedAssetId || "__all__";
    const opts = [`<option value="__all__">Aggregate CBOM (${cbomAssetsList.length} asset${cbomAssetsList.length === 1 ? "" : "s"})</option>`];
    cbomAssetsList.forEach(a => {
      const domainLabel = a.domain && a.domain !== a.asset_name ? ` (${a.domain})` : "";
      opts.push(`<option value="${a.id}">${escHtml(a.asset_name || `Asset #${a.id}`)}${escHtml(domainLabel)}</option>`);
    });
    sel.innerHTML = opts.join("");
    sel.value = cbomAssetsList.some(a => String(a.id) === curVal) ? curVal : "__all__";
    cbomSelectedAssetId = sel.value;
  } catch (e) { }
}

async function enterCbomWorkbench() {
  await populateCbomAssetSelector();
  await loadCbomHistory();
  if (!currentCbomExport) {
    try {
      const res = await fetch(apiUrl("/cbom/exports"));
      const data = await res.json();
      const list = (data && data.exports) || [];
      if (list.length > 0) {
        await viewSavedCbom(list[0].id);
        return;
      }
    } catch (e) { }
    if (cbomAssetsList.length > 0) {
      await generateCbom(false);
    }
  }
}

async function generateCbom(useSelected = false, specificAssetIds = null) {
  const ids = specificAssetIds || (useSelected ? Array.from(selectedAssetIds) : null);
  if (useSelected && (!ids || ids.length === 0)) {
    alert("Select at least one asset first.");
    return;
  }

  switchTab("cbom");
  const alertEl = document.getElementById("cbomValidationAlert");
  const previewEl = document.getElementById("cbomPreviewSection");
  if (alertEl) alertEl.classList.add("hidden");

  try {
    const isSingleScope = Boolean(ids && ids.length > 0);
    const payload = isSingleScope ? { scope: "selected", asset_ids: ids } : { scope: "all" };
    const res = await fetch(apiUrl("/cbom/generate"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok || !data.valid) {
      const errs = (data.validation && data.validation.errors) || [data.error || "CBOM generation failed"];
      if (alertEl) {
        alertEl.className = "bulk-error";
        alertEl.innerHTML = `<strong>CBOM Validation Failed:</strong> ${escHtml(errs.join(" | "))}`;
        alertEl.classList.remove("hidden");
      }
      if (data.cbom) {
        renderCbomPreview(data.export_id || null, data.summary || {}, data.validation || { valid: false, spec_version: "1.6", errors: errs }, data.cbom);
      } else if (previewEl) {
        previewEl.classList.add("hidden");
      }
      return;
    }

    renderCbomPreview(data.export_id, data.summary, data.validation, data.cbom);
    loadCbomHistory();
  } catch (e) {
    if (alertEl) {
      alertEl.className = "bulk-error";
      alertEl.textContent = `CBOM error: ${e.message}`;
      alertEl.classList.remove("hidden");
    }
  }
}

function renderCbomPreview(exportId, summary, validation, bom) {
  currentCbomExport = { exportId, summary, validation, bom };
  currentCbomModel = parseCbomModel(bom);
  cbomSelectedRef = null;
  cbomSelectedEdgeKey = null;
  cbomCustomPos = new Map();
  cbomGraphZoom = 1;
  cbomPanX = 0;
  cbomPanY = 0;

  const alertEl = document.getElementById("cbomValidationAlert");
  const previewEl = document.getElementById("cbomPreviewSection");
  const metaEl = document.getElementById("cbomMetaBar");
  const preEl = document.getElementById("cbomJsonPre");

  const isValid = Boolean(validation && validation.valid);
  const specVer = (validation && validation.spec_version) || summary?.spec_version || bom?.specVersion || "1.6";
  const m = currentCbomModel;

  if (alertEl) {
    if (isValid) {
      alertEl.classList.add("hidden");
    } else {
      alertEl.className = "bulk-error";
      alertEl.innerHTML = `✕ <strong>Validation Failed:</strong> ${escHtml(((validation && validation.errors) || ["Invalid CBOM structure"]).join("; "))}`;
      alertEl.classList.remove("hidden");
    }
  }

  cbomSelectedRef = null;

  if (metaEl) {
    metaEl.innerHTML = `
      <div class="cbom-sum-cell">
        <span class="cbom-sum-lbl">Total Components</span>
        <span class="cbom-sum-val">${m.nodes.length}</span>
      </div>
      <div class="cbom-sum-cell">
        <span class="cbom-sum-lbl">Algorithms</span>
        <span class="cbom-sum-val">${m.byCategory.algorithm.length}</span>
      </div>
      <div class="cbom-sum-cell">
        <span class="cbom-sum-lbl">Dependencies</span>
        <span class="cbom-sum-val">${m.nonRootEdges.length}</span>
      </div>
      <div class="cbom-sum-cell">
        <span class="cbom-sum-lbl">Schema Validation</span>
        <span class="cbom-sum-val"><span class="status-dot-pill ${isValid ? "status-healthy" : "status-expired"}">${isValid ? `Valid · CycloneDX ${escHtml(specVer)}` : "Invalid CBOM"}</span></span>
      </div>
    `;
  }

  if (preEl) {
    const rawStr = JSON.stringify(bom, null, 2);
    preEl.innerHTML = highlightJsonHtml(rawStr);
    const rawMeta = document.getElementById("cbomRawMetaText");
    if (rawMeta) rawMeta.textContent = `CycloneDX ${specVer} JSON · ${(rawStr.length / 1024).toFixed(1)} KB`;
  }

  const dlBtn = document.getElementById("cbomDownloadBtn");
  const rawDlBtn = document.getElementById("cbomRawDownloadBtn");
  const valBtn = document.getElementById("cbomValidateBtn");
  if (dlBtn) dlBtn.disabled = !isValid;
  if (rawDlBtn) rawDlBtn.disabled = !isValid;
  if (valBtn) valBtn.disabled = false;

  if (previewEl) previewEl.classList.remove("hidden");
  document.getElementById("cbomPlaceholderNote")?.classList.add("hidden");

  renderCbomComponentsTable();
  renderCbomComponentDetail(null, "cbomGraphDetailPanel");
  renderCbomDependencyGraph();
  switchCbomTab(currentCbomTab || "graph");
}

async function validateActiveCbom() {
  if (!currentCbomExport || !currentCbomExport.bom) return;
  const alertEl = document.getElementById("cbomValidationAlert");
  try {
    const res = await fetch(apiUrl("/cbom/validate"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(currentCbomExport.bom),
    });
    const data = await res.json();
    const validation = { valid: Boolean(data.valid), spec_version: data.spec_version || "1.6", errors: data.errors || [] };
    renderCbomPreview(currentCbomExport.exportId, currentCbomExport.summary || {}, validation, currentCbomExport.bom);
    if (alertEl && validation.valid) {
      alertEl.className = "bulk-filename";
      alertEl.innerHTML = `✓ <strong>CycloneDX ${escHtml(validation.spec_version)} Schema Valid</strong> — Passed schema and dependency reference integrity checks.`;
      alertEl.classList.remove("hidden");
    }
  } catch (e) {
    if (alertEl) {
      alertEl.className = "bulk-error";
      alertEl.textContent = `Validation request error: ${e.message}`;
      alertEl.classList.remove("hidden");
    }
  }
}

function downloadActiveCbom() {
  if (!currentCbomExport || !currentCbomExport.bom) return;
  if (!currentCbomExport.validation?.valid) {
    alert("Cannot download an invalid CBOM. Resolve validation errors first.");
    return;
  }
  if (currentCbomExport.exportId) {
    downloadSavedCbom(currentCbomExport.exportId);
    return;
  }
  const blob = new Blob([JSON.stringify(currentCbomExport.bom, null, 2)], { type: "application/vnd.cyclonedx+json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "qsecure_cbom_v1.6.json";
  a.click();
}

async function openCbomViewerFromInventory() {
  if (currentCbomExport && currentCbomExport.bom) {
    switchTab("cbom");
    return;
  }
  try {
    const res = await fetch(apiUrl("/cbom/exports"));
    const data = await res.json();
    const list = (data && data.exports) || [];
    if (list.length > 0) {
      switchTab("cbom");
      await viewSavedCbom(list[0].id);
      return;
    }
  } catch (e) { }
  await generateCbom(selectedAssetIds.size > 0);
}

async function loadCbomHistory() {
  try {
    const res = await fetch(apiUrl("/cbom/exports"));
    const data = await res.json();
    if (!data.success) return;
    const exportsList = data.exports || [];
    const tbody = document.getElementById("cbomHistoryBody");
    const wrap = document.getElementById("cbomHistoryWrap");
    const empty = document.getElementById("cbomHistoryEmpty");

    if (!exportsList.length) {
      tbody.innerHTML = "";
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      return;
    }
    wrap.classList.remove("hidden");
    empty.classList.add("hidden");

    tbody.innerHTML = exportsList.map(ex => {
      const scopeLabel = ex.scope === "all"
        ? `Aggregate (${ex.asset_count})`
        : (ex.scope === "selected" ? `Selected (${ex.asset_count})` : ex.scope);
      return `<tr>
        <td>${formatUtcShort(ex.exported_at)}</td>
        <td title="CycloneDX ${escHtml(ex.spec_version)} · ${escHtml(ex.bom_serial_number)}"><span class="tag tag-gray">${escHtml(scopeLabel)}</span></td>
        <td>${escHtml(ex.component_count)}</td>
        <td><span class="badge ${ex.validation_status === "valid" ? "badge-low" : "badge-critical"}">${escHtml(ex.validation_status)}</span></td>
        <td>
          <div class="inv-action-btns">
            <button type="button" class="act-btn act-btn-primary" onclick="viewSavedCbom(${ex.id})">View</button>
            ${ex.validation_status === "valid" ? `<button type="button" class="act-btn" onclick="downloadSavedCbom(${ex.id})">Download</button>` : ""}
          </div>
        </td>
      </tr>`;
    }).join("");
  } catch (e) {
    console.error("Failed to load CBOM history:", e);
  }
}

async function viewSavedCbom(exportId) {
  try {
    const res = await fetch(apiUrl(`/cbom/exports/${exportId}`));
    const data = await res.json();
    if (!data.success) return;
    const ex = data.export;
    const bom = data.cbom;
    const comps = bom.components || [];
    const breakdown = {
      certificates: comps.filter(c => c.cryptoProperties?.assetType === "certificate").length,
      keys: comps.filter(c => c.cryptoProperties?.assetType === "related-crypto-material").length,
      algorithms: comps.filter(c => c.cryptoProperties?.assetType === "algorithm").length,
      protocols: comps.filter(c => c.cryptoProperties?.assetType === "protocol").length,
    };
    renderCbomPreview(
      ex.id,
      { ...ex, breakdown },
      { valid: ex.validation_status === "valid", spec_version: ex.spec_version, errors: ex.validation_errors || [] },
      bom
    );
    document.getElementById("cbomPreviewSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    alert(`Failed to load CBOM: ${e.message}`);
  }
}

function downloadSavedCbom(exportId) {
  window.location.href = apiUrl(`/cbom/exports/${exportId}/download`);
}

// CBOM Event Wiring
const viewCbomBtn = document.getElementById("viewCbomBtn");
if (viewCbomBtn) viewCbomBtn.addEventListener("click", () => switchTab("cbom"));

const cbomAssetSelect = document.getElementById("cbomAssetSelect");
if (cbomAssetSelect) {
  cbomAssetSelect.addEventListener("change", () => {
    cbomSelectedAssetId = cbomAssetSelect.value || "__all__";
    if (cbomSelectedAssetId === "__all__") {
      generateCbom(false);
    } else {
      generateCbom(true, [Number(cbomSelectedAssetId)]);
    }
  });
}

const cbomGenAllBtn = document.getElementById("cbomGenAllBtn");
if (cbomGenAllBtn) {
  cbomGenAllBtn.addEventListener("click", () => {
    if (cbomSelectedAssetId && cbomSelectedAssetId !== "__all__") {
      generateCbom(true, [Number(cbomSelectedAssetId)]);
    } else {
      generateCbom(false);
    }
  });
}
const cbomGenSelectedBtn = document.getElementById("cbomGenSelectedBtn");
if (cbomGenSelectedBtn) cbomGenSelectedBtn.addEventListener("click", () => generateCbom(true));

const cbomValidateBtn = document.getElementById("cbomValidateBtn");
if (cbomValidateBtn) cbomValidateBtn.addEventListener("click", validateActiveCbom);
const cbomHistoryRefreshBtn = document.getElementById("cbomHistoryRefreshBtn");
if (cbomHistoryRefreshBtn) cbomHistoryRefreshBtn.addEventListener("click", loadCbomHistory);
const cbomDownloadBtn = document.getElementById("cbomDownloadBtn");
if (cbomDownloadBtn) cbomDownloadBtn.addEventListener("click", downloadActiveCbom);
const cbomRawDownloadBtn = document.getElementById("cbomRawDownloadBtn");
if (cbomRawDownloadBtn) cbomRawDownloadBtn.addEventListener("click", downloadActiveCbom);

const cbomCopyBtn = document.getElementById("cbomCopyBtn");
if (cbomCopyBtn) {
  cbomCopyBtn.addEventListener("click", async () => {
    if (!currentCbomExport || !currentCbomExport.bom) return;
    await navigator.clipboard.writeText(JSON.stringify(currentCbomExport.bom, null, 2));
    const orig = cbomCopyBtn.textContent;
    cbomCopyBtn.textContent = "✓ Copied!";
    setTimeout(() => { cbomCopyBtn.textContent = orig; }, 1500);
  });
}

const cbomUploadFile = document.getElementById("cbomUploadFile");
if (cbomUploadFile) {
  cbomUploadFile.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const res = await fetch(apiUrl("/cbom/validate"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed),
        });
        const vData = await res.json();
        const comps = Array.isArray(parsed.components) ? parsed.components : [];
        renderCbomPreview(
          null,
          { spec_version: parsed.specVersion || "1.6", scope: `uploaded:${file.name}`, asset_count: comps.length, component_count: comps.length, exported_at: parsed.metadata?.timestamp },
          { valid: Boolean(vData.valid), spec_version: vData.spec_version || "1.6", errors: vData.errors || [] },
          parsed
        );
      } catch (err) {
        const alertEl = document.getElementById("cbomValidationAlert");
        if (alertEl) {
          alertEl.className = "bulk-error";
          alertEl.textContent = `Invalid JSON file "${file.name}": ${err.message}`;
          alertEl.classList.remove("hidden");
        }
      } finally {
        cbomUploadFile.value = "";
      }
    };
    reader.readAsText(file);
  });
}

const cbomCompSearch = document.getElementById("cbomCompSearch");
if (cbomCompSearch) cbomCompSearch.addEventListener("input", debounce(renderCbomComponentsTable, 150));

document.querySelectorAll("#cbomCompCatChips .cbom-cat-chip").forEach(btn => {
  btn.addEventListener("click", () => filterCbomComponentsByCat(btn.dataset.cbomcat));
});

const cbomGraphSearch = document.getElementById("cbomGraphSearch");
if (cbomGraphSearch) {
  cbomGraphSearch.addEventListener("input", debounce(renderCbomDependencyGraph, 120));
  cbomGraphSearch.addEventListener("keydown", (evt) => {
    if (evt.key === "Enter" && currentCbomModel) {
      const q = cbomGraphSearch.value.trim().toLowerCase();
      if (!q) return;
      const match = currentCbomModel.nodes.find(n => [n.name, n.roleLabel, n.associatedAsset, n.ref].join(" ").toLowerCase().includes(q));
      if (match) selectCbomComponent(match.ref);
    }
  });
}

const cbomGraphLayoutSel = document.getElementById("cbomGraphLayoutSel");
if (cbomGraphLayoutSel) {
  cbomGraphLayoutSel.addEventListener("change", () => {
    cbomGraphLayout = cbomGraphLayoutSel.value || "radial";
    cbomCustomPos = new Map();
    cbomPanX = 0;
    cbomPanY = 0;
    renderCbomDependencyGraph();
  });
}

const cbomGraphHighlightVuln = document.getElementById("cbomGraphHighlightVuln");
if (cbomGraphHighlightVuln) cbomGraphHighlightVuln.addEventListener("change", renderCbomDependencyGraph);
const cbomGraphShowRoot = document.getElementById("cbomGraphShowRoot");
if (cbomGraphShowRoot) cbomGraphShowRoot.addEventListener("change", renderCbomDependencyGraph);

const cbomZoomInBtn = document.getElementById("cbomZoomInBtn");
if (cbomZoomInBtn) cbomZoomInBtn.addEventListener("click", () => {
  cbomGraphZoom = Math.min(2.4, +(cbomGraphZoom + 0.2).toFixed(2));
  applyCbomSvgViewBox();
});
const cbomZoomOutBtn = document.getElementById("cbomZoomOutBtn");
if (cbomZoomOutBtn) cbomZoomOutBtn.addEventListener("click", () => {
  cbomGraphZoom = Math.max(0.5, +(cbomGraphZoom - 0.2).toFixed(2));
  applyCbomSvgViewBox();
});
const cbomFitBtn = document.getElementById("cbomFitBtn");
if (cbomFitBtn) cbomFitBtn.addEventListener("click", fitCbomGraphToScreen);

const cbomZoomResetBtn = document.getElementById("cbomZoomResetBtn");
if (cbomZoomResetBtn) cbomZoomResetBtn.addEventListener("click", () => {
  cbomGraphZoom = 1;
  cbomPanX = 0;
  cbomPanY = 0;
  cbomCustomPos = new Map();
  cbomSelectedRef = null;
  cbomSelectedEdgeKey = null;
  if (cbomGraphSearch) cbomGraphSearch.value = "";
  renderCbomComponentsTable();
  renderCbomDependencyGraph();
  renderCbomComponentDetail(null, "cbomGraphDetailPanel");
});

// Background Panning & Wheel Zoom on CBOM Stage
const cbomGraphStage = document.getElementById("cbomGraphStage");
if (cbomGraphStage) {
  let stagePanning = false;
  let panMoved = false;
  let panStartX = 0;
  let panStartY = 0;
  let origPanX = 0;
  let origPanY = 0;

  cbomGraphStage.addEventListener("pointerdown", (evt) => {
    if (evt.button !== 0) return;
    if (evt.target.closest(".g-node")) return;
    stagePanning = true;
    panMoved = false;
    panStartX = evt.clientX;
    panStartY = evt.clientY;
    origPanX = cbomPanX;
    origPanY = cbomPanY;
    cbomGraphStage.classList.add("panning");
    try { cbomGraphStage.setPointerCapture(evt.pointerId); } catch (_) { }
  });

  cbomGraphStage.addEventListener("pointermove", (evt) => {
    if (!stagePanning) return;
    const svg = document.getElementById("cbomGraphSvg");
    const rect = svg ? svg.getBoundingClientRect() : cbomGraphStage.getBoundingClientRect();
    const dxPx = evt.clientX - panStartX;
    const dyPx = evt.clientY - panStartY;
    if (Math.hypot(dxPx, dyPx) > 4) panMoved = true;
    if (!panMoved) return;
    const zw = cbomBaseVB.w / cbomGraphZoom;
    const zh = cbomBaseVB.h / cbomGraphZoom;
    cbomPanX = origPanX - dxPx * (zw / Math.max(rect.width, 1));
    cbomPanY = origPanY - dyPx * (zh / Math.max(rect.height, 1));
    applyCbomSvgViewBox();
  });

  const endStagePan = (evt) => {
    if (!stagePanning) return;
    stagePanning = false;
    cbomGraphStage.classList.remove("panning");
    try { cbomGraphStage.releasePointerCapture(evt.pointerId); } catch (_) { }
    if (!panMoved && (cbomSelectedRef || cbomSelectedEdgeKey)) {
      cbomSelectedRef = null;
      cbomSelectedEdgeKey = null;
      renderCbomComponentsTable();
      renderCbomDependencyGraph();
      renderCbomComponentDetail(null, "cbomGraphDetailPanel");
    }
  };
  cbomGraphStage.addEventListener("pointerup", endStagePan);
  cbomGraphStage.addEventListener("pointercancel", () => {
    stagePanning = false;
    cbomGraphStage.classList.remove("panning");
  });

  cbomGraphStage.addEventListener("wheel", (evt) => {
    if (!currentCbomModel) return;
    evt.preventDefault();
    const factor = evt.deltaY < 0 ? 0.12 : -0.12;
    cbomGraphZoom = Math.min(2.4, Math.max(0.5, +(cbomGraphZoom + factor).toFixed(2)));
    applyCbomSvgViewBox();
  }, { passive: false });

  cbomGraphStage.addEventListener("dblclick", (evt) => {
    if (!evt.target.closest(".g-node")) fitCbomGraphToScreen();
  });
}

document.addEventListener("keydown", (evt) => {
  if (evt.key === "Escape" && currentCbomModel && (cbomSelectedRef || cbomSelectedEdgeKey)) {
    const activePane = document.getElementById("tab-cbom");
    if (activePane && !activePane.classList.contains("hidden")) {
      cbomSelectedRef = null;
      cbomSelectedEdgeKey = null;
      hideCbomNodeTooltip();
      renderCbomComponentsTable();
      renderCbomDependencyGraph();
      renderCbomComponentDetail(null, "cbomGraphDetailPanel");
    }
  }
});

switchTab(location.hash.replace("#", "") || "assess", false);
refreshOverviewAndSidebar();
