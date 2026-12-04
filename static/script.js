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

  const score    = typeof data.quantum_risk_score === "number" ? Math.round(data.quantum_risk_score) : null;
  const category = data.risk_category || "";
  const priority = data.migration_priority || (score !== null ? (score >= 75 ? "Immediate" : score >= 50 ? "High" : score >= 25 ? "Medium" : "Low") : "Medium");
  const duration = data.migration_duration || "1 - 3 Months";
  const pqc      = data.pqc_recommendation || "";

  const level    = category ? categoryToLevel(category) : (score !== null ? scoreToLevel(score) : "medium");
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
    if (_qsecBarChart)   { _qsecBarChart.destroy();   _qsecBarChart = null; }

    const radarCtx = document.getElementById("riskRadarCanvas");
    const barCtx   = document.getElementById("riskBarCanvas");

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
const auditReportModal      = document.getElementById("auditReportModal");
const auditReportContent    = document.getElementById("auditReportContent");
const openAuditReportBtn    = document.getElementById("openAuditReportBtn");
const auditModalCloseBtn    = document.getElementById("auditModalCloseBtn");
const auditModalCloseBtn2   = document.getElementById("auditModalCloseBtn2");
const auditPrintBtn         = document.getElementById("auditPrintBtn");
const auditCopyMarkdownBtn  = document.getElementById("auditCopyMarkdownBtn");

function buildExecutiveReportHTML(data, payload) {
  const score    = typeof data.quantum_risk_score === "number" ? Math.round(data.quantum_risk_score) : "—";
  const category = data.risk_category || "—";
  const priority = data.migration_priority || "—";
  const duration = data.migration_duration || "—";
  const pqc      = data.pqc_recommendation || "—";
  const level    = categoryToLevel(category);
  const xai      = data.explainable_ai || {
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
  const score    = typeof data.quantum_risk_score === "number" ? Math.round(data.quantum_risk_score) : "—";
  const category = data.risk_category || "—";
  const priority = data.migration_priority || "—";
  const duration = data.migration_duration || "—";
  const pqc      = data.pqc_recommendation || "—";
  const xai      = data.explainable_ai || { summary: "", priority_rationale: "", duration_justification: "", drivers: [] };
  const algo     = payload.Current_Cryptographic_Algorithm || "RSA-2048";
  const keySize  = payload.Current_Key_Size || "2048";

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

if (auditModalCloseBtn)  auditModalCloseBtn.addEventListener("click", closeAuditModal);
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
};

const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const menuToggle = document.getElementById("menuToggle");
const pageTitle = document.getElementById("pageTitle");

function closeSidebar() {
  sidebar.classList.remove("open");
  sidebarOverlay.hidden = true;
}

function switchTab(tabId, updateHash = true) {
  if (tabId === "bulk") tabId = "assess";
  if (!PAGE_TITLES[tabId]) tabId = "assess";

  document.querySelectorAll(".nav-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.tab === tabId);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.add("hidden"));
  const panel = document.getElementById(`tab-${tabId}`);
  if (panel) panel.classList.remove("hidden");

  if (pageTitle) pageTitle.textContent = PAGE_TITLES[tabId];
  document.title = `${PAGE_TITLES[tabId]} — QSecure`;

  if (tabId === "inventory") loadInventory();
  if (updateHash) history.replaceState(null, "", `#${tabId}`);
  closeSidebar();
}

document.querySelectorAll(".nav-item").forEach((item) => {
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

async function loadInventoryFiles() {
  try {
    const url = `${apiBaseUrl}/inventory/files`.replace(/([^:]\/)\/+/g, "$1");
    const res = await fetch(url);
    const data = await res.json();
    if (!data.success) return;

    // Update count badges
    if (data.counts) {
      const elAll = document.getElementById("countAll");
      const elDiscovery = document.getElementById("countDiscovery");
      const elCert = document.getElementById("countCert");
      const elCsv = document.getElementById("countCsv");
      const elManual = document.getElementById("countManual");
      if (elAll) elAll.textContent = data.counts.all || 0;
      if (elDiscovery) elDiscovery.textContent = data.counts.discovery || 0;
      if (elCert) elCert.textContent = data.counts.certificate || 0;
      if (elCsv) elCsv.textContent = data.counts.csv || 0;
      if (elManual) elManual.textContent = data.counts.manual || 0;
    }

    // Populate file dropdown
    const fileSel = document.getElementById("invFilterFile");
    if (fileSel && data.files) {
      const currentVal = fileSel.value;
      const namedFiles = data.files.filter(f => f.file_id && f.file_id !== "certificate" && f.file_id !== "csv" && f.file_id !== "manual");
      
      let html = `<option value="">All Uploaded Files (${data.counts ? data.counts.all : 0})</option>`;
      namedFiles.forEach(f => {
        const sel = f.file_id === currentVal ? "selected" : "";
        html += `<option value="${f.file_id}" ${sel}>${f.display_name} (${f.asset_count} asset${f.asset_count !== 1 ? 's' : ''})</option>`;
      });
      fileSel.innerHTML = html;

      // Populate quick file tags
      // Populate quick file tags
      const tagsWrap = document.getElementById("invFileTagsWrap");
      const tagsContainer = document.getElementById("invFileTags");
      if (tagsWrap && tagsContainer) {
        if (namedFiles.length > 0) {
          tagsWrap.classList.remove("hidden");
          tagsContainer.innerHTML = namedFiles.slice(0, 8).map(f => {
            const isActive = selectedFile === f.file_id ? "active" : "";
            return `
              <div class="file-tag-group ${isActive}">
                <button type="button" class="file-tag-btn" data-file="${f.file_id}" title="Filter by ${f.display_name}">${f.display_name} (${f.asset_count})</button>
                <button type="button" class="file-tag-dl-btn" data-dlfile="${f.file_id}" title="Download ${f.display_name} in Excel (.xlsx)">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                </button>
              </div>
            `;
          }).join("");

          tagsContainer.querySelectorAll(".file-tag-btn").forEach(btn => {
            btn.addEventListener("click", () => {
              const fileId = btn.dataset.file;
              if (selectedFile === fileId) {
                selectedFile = "";
              } else {
                selectedFile = fileId;
              }
              fileSel.value = selectedFile;
              loadInventory(1);
            });
          });

          tagsContainer.querySelectorAll(".file-tag-dl-btn").forEach(btn => {
            btn.addEventListener("click", (e) => {
              e.stopPropagation();
              const fileId = btn.dataset.dlfile;
              downloadFileAssets(fileId, 'excel');
            });
          });
        } else {
          tagsWrap.classList.add("hidden");
        }
      }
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

  const q      = document.getElementById("invSearch").value.trim();
  const algo   = document.getElementById("invFilterAlgo").value;
  const expiry = document.getElementById("invFilterExpiry").value;

  const params = new URLSearchParams();
  if (q)                  params.set("q", q);
  if (algo)               params.set("algorithm", algo);
  if (expiry)             params.set("expiry", expiry);
  if (selectedSource)     params.set("source", selectedSource);
  if (selectedFile)       params.set("file", selectedFile);
  params.set("page", currentInvPage);
  params.set("per_page", INV_PER_PAGE);

  const url = `${apiBaseUrl}/inventory?${params}`.replace(/([^:]\/)\/+/g, "$1");

  try {
    const res  = await fetch(url, { signal: invAbortController.signal });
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
  } catch (err) {
    if (err.name !== "AbortError") {
      console.error("Failed to load inventory:", err);
    }
  }
}

function renderInventoryTable(assets, total = 0, page = 1, pages = 1, perPage = 50) {
  const tableWrap   = document.getElementById("invTableWrap");
  const tbody       = document.getElementById("invTableBody");
  const empty       = document.getElementById("invEmpty");
  const pagination  = document.getElementById("invPagination");
  const pageInfo    = document.getElementById("invPageInfo");
  const pageCurrent = document.getElementById("invPageCurrent");
  const prevBtn     = document.getElementById("invPrevBtn");
  const nextBtn     = document.getElementById("invNextBtn");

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
  tbody.innerHTML = assets.map((a, i) => {
    currentAssetsMap.set(a.id, a);
    const src = a.source || "manual";
    const srcClass = `src-${src.replace(" ", "-")}`;
    const expiry = a.expiry_date || "—";
    const expirySoon = a.expiry_date && new Date(a.expiry_date) <= new Date(Date.now() + 90 * 86400000);
    const fileNameDisplay = a.file_name ? `<span class="inv-file-name" title="${a.file_name}">${a.file_name}</span>` : "";

    return `<tr>
      <td>${startIndex + i + 1}</td>
      <td><strong>${a.asset_name || "—"}</strong></td>
      <td>${a.asset_type || "—"}</td>
      <td><strong>${a.algorithm || "—"}</strong></td>
      <td>${a.key_size ? `${a.key_size} bit` : "—"}</td>
      <td>${a.purpose || "—"}</td>
      <td style="${expirySoon ? "color:var(--red-text);font-weight:700" : ""}">${expiry}</td>
      <td>
        <div class="inv-file-badge-wrap">
          <span class="inv-source-badge ${srcClass}">${src}</span>
          ${fileNameDisplay}
        </div>
      </td>
      <td>
        <div class="inv-action-btns">
          <button type="button" class="inv-view-btn" onclick="openAssetModal(${a.id})" title="Inspect full parameters">Inspect</button>
          <button type="button" class="inv-dl-row-btn" onclick="downloadSingleAsset(${a.id}, 'excel')" title="Download Excel (.xlsx) for this asset">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Excel
          </button>
          <button type="button" class="inv-del-btn" title="Delete asset" onclick="deleteAsset(${a.id})">✕</button>
        </div>
      </td>
    </tr>`;
  }).join("");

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
  const url = `${apiBaseUrl}/inventory/delete/${id}`.replace(/([^:]\/)\/+/g, "$1");
  await fetch(url, { method: "DELETE" });
  loadInventory(currentInvPage);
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
    const ext = format === 'csv' ? 'csv' : 'xlsx';
    a.download = `qsecure_asset_${id}.${ext}`;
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
let currentInspectedAssetId = null;

function closeAssetModal() {
  if (assetModal) assetModal.classList.add("hidden");
}

if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeAssetModal);
if (modalCloseBtn2) modalCloseBtn2.addEventListener("click", closeAssetModal);
if (modalExportBtn) {
  modalExportBtn.addEventListener("click", () => {
    if (currentInspectedAssetId) {
      downloadSingleAsset(currentInspectedAssetId, "excel");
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

function openAssetModal(id) {
  currentInspectedAssetId = id;
  const a = currentAssetsMap.get(id);
  if (!a) return;

  modalAssetName.textContent = a.asset_name || "Asset Details";
  modalAssetTypeBadge.textContent = a.asset_type || "Asset";

  let details = {};
  if (a.details_json) {
    try {
      details = typeof a.details_json === "string" ? JSON.parse(a.details_json) : a.details_json;
    } catch (e) {}
  }

  const hasScore = a.risk_score != null;
  const score = hasScore ? Math.round(a.risk_score) : null;
  const cat = a.risk_category;
  const level = cat ? categoryToLevel(cat) : "neutral";
  const priority = a.migration_priority || (hasScore ? (score >= 75 ? "Immediate" : score >= 50 ? "High" : score >= 25 ? "Medium" : "Low") : null);
  const priLevel = priority ? priorityToLevel(priority) : "neutral";
  const duration = a.migration_duration || "1 - 3 Months";

  const riskBannerHtml = hasScore ? `
    <div class="modal-risk-banner ${level}">
      <div class="modal-risk-left">
        <span class="modal-risk-label">Quantum Risk Assessment</span>
        <span class="modal-risk-score">${score} <span style="font-size:1rem;color:var(--text-dim);font-weight:600">/100</span></span>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
        <span class="badge badge-${level}" style="font-size:0.82rem">${cat} Risk</span>
        ${priority ? `<span class="badge badge-${priLevel}" style="font-size:0.75rem">Priority: ${priority}</span>` : ""}
      </div>
    </div>
  ` : "";

  modalBody.innerHTML = `
    ${riskBannerHtml}

    <div class="modal-grid-section">
      <div class="modal-section-title">Cryptographic Parameters</div>
      <div class="modal-key-val-grid">
        <div><span class="modal-item-label">Algorithm:</span></div>
        <div><span class="modal-item-val">${a.algorithm || "—"}</span></div>
        <div><span class="modal-item-label">Key Size:</span></div>
        <div><span class="modal-item-val">${a.key_size ? `${a.key_size} bits` : "—"}</span></div>
        <div><span class="modal-item-label">Crypto Purpose:</span></div>
        <div><span class="modal-item-val">${a.purpose || "TLS"}</span></div>
        <div><span class="modal-item-label">Asset Type:</span></div>
        <div><span class="modal-item-val">${a.asset_type || "TLS Certificate"}</span></div>
      </div>
    </div>

    <div class="modal-grid-section">
      <div class="modal-section-title">Migration &amp; Timeline</div>
      <div class="modal-key-val-grid">
        <div><span class="modal-item-label">Migration Priority:</span></div>
        <div><span class="modal-item-val"><span class="badge badge-${priLevel}">${priority || "—"}</span></span></div>
        <div><span class="modal-item-label">Estimated Duration:</span></div>
        <div><span class="modal-item-val">⏱️ ${duration}</span></div>
      </div>
    </div>

    ${details.issuer || details.signature_algo || details.cert_age_days ? `
    <div class="modal-grid-section">
      <div class="modal-section-title">Certificate Lifecycle &amp; Issuer</div>
      <div class="modal-key-val-grid">
        ${details.issuer ? `<div><span class="modal-item-label">Issuer:</span></div><div><span class="modal-item-val">${details.issuer}</span></div>` : ""}
        <div><span class="modal-item-label">Expiry Date:</span></div><div><span class="modal-item-val">${a.expiry_date || "—"}</span></div>
        ${details.expiry_days_left != null ? `<div><span class="modal-item-label">Days Until Expiry:</span></div><div><span class="modal-item-val">${details.expiry_days_left} days</span></div>` : ""}
        ${details.cert_age_days != null ? `<div><span class="modal-item-label">Certificate Age:</span></div><div><span class="modal-item-val">${details.cert_age_days} days</span></div>` : ""}
        ${details.signature_algo ? `<div><span class="modal-item-label">Signature Algo:</span></div><div><span class="modal-item-val">${details.signature_algo}</span></div>` : ""}
        ${details.serial_number ? `<div><span class="modal-item-label">Serial Number:</span></div><div><span class="modal-item-val" style="font-size:0.7rem">${details.serial_number}</span></div>` : ""}
      </div>
    </div>
    ` : `
    <div class="modal-grid-section">
      <div class="modal-section-title">Lifecycle</div>
      <div class="modal-key-val-grid">
        <div><span class="modal-item-label">Expiry Date:</span></div><div><span class="modal-item-val">${a.expiry_date || "—"}</span></div>
      </div>
    </div>
    `}

    <div class="modal-grid-section">
      <div class="modal-section-title">Ingestion &amp; Source File</div>
      <div class="modal-key-val-grid">
        <div><span class="modal-item-label">Source Type:</span></div>
        <div><span class="modal-item-val"><span class="inv-source-badge src-${(a.source || "manual").replace(" ", "-")}">${a.source || "manual"}</span></span></div>
        <div><span class="modal-item-label">Source File:</span></div>
        <div><span class="modal-item-val">${a.file_name ? `📄 ${a.file_name}` : "Direct entry"}</span></div>
        <div><span class="modal-item-label">Ingested At:</span></div>
        <div><span class="modal-item-val">${a.created_at || "—"}</span></div>
      </div>
    </div>
  `;

  assetModal.classList.remove("hidden");
}

// ── Event Handlers & Filters ───────────────────────────────────────────────────
const debouncedSearch = debounce(() => loadInventory(1), 250);
const invSearch = document.getElementById("invSearch");
if (invSearch) invSearch.addEventListener("input", debouncedSearch);

// Source chips
const invSourceChips = document.getElementById("invSourceChips");
if (invSourceChips) {
  invSourceChips.querySelectorAll(".source-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      invSourceChips.querySelectorAll(".source-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      selectedSource = chip.dataset.source || "";
      loadInventory(1);
    });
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
  if (el) el.addEventListener("change", () => loadInventory(1));
});

const invRefresh = document.getElementById("invRefresh");
if (invRefresh) invRefresh.addEventListener("click", () => loadInventory(currentInvPage));

const invClearAll = document.getElementById("invClearAll");
if (invClearAll) {
  invClearAll.addEventListener("click", async () => {
    if (!confirm("Are you sure you want to delete all assets from the inventory? This cannot be undone.")) return;
    const url = `${apiBaseUrl}/inventory/clear`.replace(/([^:]\/)\/+/g, "$1");
    try {
      const res = await fetch(url, { method: "POST" });
      const data = await res.json();
      if (data.success) {
        loadInventory(1);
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
  const url = `${apiBaseUrl}/upload-cert`.replace(/([^:]\/)\/+/g, "$1");
  const res  = await fetch(url, { method: "POST", body: formData });
  const data = await res.json();
  const status  = document.getElementById("certStatus");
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
    asset_name:         "Common Name",
    issuer:             "Issuer",
    algorithm:          "Algorithm",
    key_size:           "Key Size (bits)",
    purpose:            "Purpose",
    expiry_date:        "Expiry Date",
    cert_age_days:      "Certificate Age (days)",
    expiry_days_left:   "Days Until Expiry",
    risk_score:         "Risk Score",
    risk_category:      "Risk Category",
    migration_priority: "Migration Priority",
    migration_duration: "Migration Duration",
  };

  const SHOW_FIELDS = ["asset_name","issuer","algorithm","key_size","expiry_date","cert_age_days","expiry_days_left","risk_score","risk_category","migration_priority","migration_duration"];

  const grid = document.getElementById("certPreviewGrid");
  grid.innerHTML = SHOW_FIELDS.map(k => {
    const v = data.asset[k];
    if (v == null || v === "") return "";
    let display = v;
    if (k === "risk_category" && v) {
      const level = categoryToLevel(v);
      display = `<span class="badge badge-${level}">${v}</span>`;
    } else if (k === "migration_priority" && v) {
      const level = priorityToLevel(v);
      display = `<span class="badge badge-${level}">${v}</span>`;
    }
    return `<span class="cert-field-label">${CERT_LABELS[k] || k}</span><span class="cert-field-value">${display}</span>`;
  }).join("");
  preview.classList.remove("hidden");
}

document.getElementById("certSaveBtn").addEventListener("click", async () => {
  if (!parsedCertAsset) return;
  const url = `${apiBaseUrl}/inventory/add`.replace(/([^:]\/)\/+/g, "$1");
  const res  = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsedCertAsset) });
  const data = await res.json();
  const status = document.getElementById("certStatus");
  status.className = data.success ? "bulk-filename" : "bulk-error";
  status.textContent = data.success ? "✓ Certificate saved to inventory" : `Error: ${data.error}`;
  status.classList.remove("hidden");
  if (data.success) { document.getElementById("certPreview").classList.add("hidden"); loadInventory(); }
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
      discoverStatus.textContent = "Please enter a domain name or IP address.";
      discoverStatus.classList.remove("hidden");
    }
    return;
  }

  if (discoverSpinner) discoverSpinner.classList.remove("hidden");
  if (discoverBtn) discoverBtn.disabled = true;
  if (discoverStatus) discoverStatus.classList.add("hidden");

  try {
    const url = `${apiBaseUrl}/discover-asset`.replace(/([^:]\/)\/+/g, "$1");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target })
    });
    const data = await res.json();

    if (!data.success) {
      discoverStatus.className = "bulk-error";
      discoverStatus.textContent = `Discovery error: ${data.error || 'Failed to reach target'}`;
      discoverStatus.classList.remove("hidden");
      return;
    }

    const resData = data.result;
    const cert = resData.cert;

    discoverStatus.className = "bulk-filename";
    if (cert) {
      discoverStatus.textContent = `✓ Discovered "${resData.target}" (${cert.algorithm} ${cert.key_size ? cert.key_size + 'bit' : ''}, ${cert.tls_version || 'TLS'}) — Added to Inventory`;
    } else {
      discoverStatus.textContent = `✓ Discovered "${resData.target}" (${resData.classification}) — Added to Inventory`;
    }
    discoverStatus.classList.remove("hidden");

    if (discoverTarget) discoverTarget.value = "";
    loadInventory(1);
  } catch (err) {
    discoverStatus.className = "bulk-error";
    discoverStatus.textContent = `Network error: ${err.message}`;
    discoverStatus.classList.remove("hidden");
  } finally {
    if (discoverSpinner) discoverSpinner.classList.add("hidden");
    if (discoverBtn) discoverBtn.disabled = false;
  }
}

// ── Inventory Excel / CSV Export ──────────────────────────────────────────────
const invExportExcelBtn = document.getElementById("invExportExcel");
if (invExportExcelBtn) {
  invExportExcelBtn.addEventListener("click", async () => {
    const params = new URLSearchParams();
    if (selectedSource) params.set("source", selectedSource);
    if (selectedFile)   params.set("file", selectedFile);
    const url = `${apiBaseUrl}/inventory/export-excel?${params}`.replace(/([^:]\/)\/+/g, "$1");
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
      a.download = selectedSource === "discovery" ? "qsecure_discovered_assets.xlsx" : "qsecure_crypto_inventory.xlsx";
      a.click();
    } catch (e) {
      alert(`Export error: ${e.message}`);
    }
  });
}

const invExportCsvBtn = document.getElementById("invExportCsv");
if (invExportCsvBtn) {
  invExportCsvBtn.addEventListener("click", async () => {
    const params = new URLSearchParams();
    if (selectedSource) params.set("source", selectedSource);
    if (selectedFile)   params.set("file", selectedFile);
    const url = `${apiBaseUrl}/inventory/export-csv?${params}`.replace(/([^:]\/)\/+/g, "$1");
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
      a.download = selectedSource === "discovery" ? "qsecure_discovered_assets.csv" : "qsecure_inventory.csv";
      a.click();
    } catch (e) {
      alert(`Export error: ${e.message}`);
    }
  });
}

switchTab(location.hash.replace("#", "") || "assess", false);
