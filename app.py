from flask import Flask, render_template, request, jsonify, send_file
from flask_cors import CORS
import joblib
import pandas as pd
import numpy as np
import os
import io
import sqlite3
import json
import socket
import ssl
import ipaddress
import re
from datetime import datetime, timezone
from cryptography import x509
from cryptography.hazmat.primitives.asymmetric import rsa, ec, dsa, ed25519, ed448
import scipy.sparse as sp
from predictor import RiskScorePredictor, create_derived_features, compute_quantum_risk, get_full_assessment
from db_models import (
    DEFAULT_DB_PATH,
    classify_expiry_status,
    get_db_connection,
    init_database,
    to_iso_utc,
    utc_now_iso,
)
from crypto_discovery import discover_target, extract_certificate_metadata, parse_target
from cbom_service import generate_cbom, validate_cbom
from monitoring_service import (
    compare_snapshots,
    enrich_asset_dict,
    get_monitoring_dashboard,
    persist_discovery_scan,
    rescan_asset,
    set_asset_monitoring,
    _upsert_certificate_record,
)

app = Flask(__name__)
CORS(app)

BASE_DIR  = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(BASE_DIR, "model1")

# ── Load model + feature columns ─────────────────────────────────────────────
with open(os.path.join(MODEL_DIR, "feature_columns.json")) as f:
    _fc = json.load(f)

NUM_FEATURES     = _fc["numerical_features"]
CAT_FEATURES     = _fc["categorical_features"]
SELECTED_FEATURES = _fc["selected_features"]

try:
    _pipeline    = joblib.load(os.path.join(MODEL_DIR, "risk_Score_complete_prediction_pipeline.pkl"))
    if isinstance(_pipeline, RiskScorePredictor):
        risk_predictor = _pipeline
        preprocessor   = None
        risk_model     = None
    elif isinstance(_pipeline, dict):
        preprocessor   = _pipeline.get("preprocessor")
        risk_model     = _pipeline.get("model")
        risk_predictor = None
    else:
        preprocessor   = None
        risk_model     = _pipeline
        risk_predictor = None
    MODEL_LOADED = True
    print("Model loaded.")
except Exception as e:
    print(f"Model load failed: {e}")
    MODEL_LOADED = False
    preprocessor   = None
    risk_model     = None
    risk_predictor = None


# ── Feature engineering (mirrors predictor.py) ───────────────────────────────
def build_features(data: dict) -> pd.DataFrame:
    """Accept raw input dict, return feature-engineered DataFrame ready for prediction."""
    row = {}
    for col in NUM_FEATURES:
        val = data.get(col)
        row[col] = float(val) if val not in (None, "", "None") else 0.0
    for col in CAT_FEATURES:
        val = data.get(col)
        row[col] = str(val) if val not in (None, "", "None") else ""

    df = pd.DataFrame([row])

    impact_map = {"Low": 1, "Medium": 2, "High": 3, "Critical": 4}
    df["Business_Impact_Score"] = impact_map.get(str(data.get("Business_Impact", "")), 2)
    df["Upgrade_Failure_Rate"]  = 1.0 - float(data.get("Historical_Upgrade_Success_Rate") or 0.85)
    df["Incident_Rate"]         = float(data.get("Historical_Security_Incidents") or 0) / (float(data.get("Confidentiality_Lifetime_Years") or 1) + 1)
    df["Cost_Per_Hour"]         = float(data.get("Estimated_Migration_Cost_USD") or 0) / (float(data.get("Estimated_Downtime_Hours") or 1) + 1)
    df["Strong_Key"]            = int(float(data.get("Current_Key_Size") or 0) > 2048)

    return df


def run_prediction(data: dict):
    """Run ML / Quantum Risk prediction. Returns (risk_score, risk_category, pqc_rec, migration_priority, migration_duration)."""
    if not isinstance(data, dict):
        data = dict(data) if data is not None else {}
    res = compute_quantum_risk(data)
    return res[0], res[1], res[2], res[3], res[4]


def get_risk_category(score: float) -> str:
    if score >= 75: return "Critical"
    if score >= 50: return "High"
    if score >= 25: return "Medium"
    return "Low"


def run_prediction_batch(df: pd.DataFrame):
    """Run ML prediction on a DataFrame in batch. Returns list of (risk_score, risk_category, migration_priority, migration_duration)."""
    if df.empty:
        return []
    results = []
    for _, row in df.iterrows():
        try:
            row_dict = row.to_dict()
            res = compute_quantum_risk(row_dict)
            score, cat, _, priority, duration = res[0], res[1], res[2], res[3], res[4]
        except Exception:
            score, cat, priority, duration = 50.0, "Medium", "Medium", "1 - 3 Months"
        results.append((score, cat, priority, duration))
    return results


# ── Routes ────────────────────────────────────────────────────────────────────
@app.route("/")
def home():
    return render_template("index.html", api_base_url="")


@app.route("/predict", methods=["POST"])
def predict():
    try:
        data  = request.get_json(silent=True)
        if data is None or not isinstance(data, dict):
            data = {}
        result = get_full_assessment(data)
        print(f"Score: {result.get('quantum_risk_score')} | Category: {result.get('risk_category')} | Priority: {result.get('migration_priority')}")
        return jsonify(result)
    except Exception as e:
        print("PREDICT ERROR:", e)
        return jsonify({"success": False, "error": f"Assessment calculation error: {str(e)}"}), 400


@app.route("/predict-batch", methods=["POST"])
def predict_batch():
    try:
        if "file" not in request.files:
            return jsonify({"success": False, "error": "No file uploaded. Please select a .csv or .xlsx file."}), 400
        f = request.files["file"]
        if not f or not f.filename or f.filename.strip() == "":
            return jsonify({"success": False, "error": "No file selected."}), 400

        filename = f.filename.lower()
        if not filename.endswith((".xlsx", ".xls", ".csv")):
            return jsonify({"success": False, "error": "Unsupported file format. Please upload a .csv or .xlsx file."}), 400

        try:
            df = pd.read_excel(f) if filename.endswith((".xlsx", ".xls")) else pd.read_csv(f)
        except Exception as pe:
            return jsonify({"success": False, "error": f"Failed to parse spreadsheet: {str(pe)}"}), 400

        if df is None or df.empty:
            return jsonify({"success": False, "error": "The uploaded spreadsheet contains no data rows."}), 400

        df = df.where(pd.notnull(df), None)
        predictions = run_prediction_batch(df)
        results = [
            {
                "quantum_risk_score": s,
                "risk_category": c,
                "migration_priority": p,
                "migration_duration": d
            }
            for s, c, p, d in predictions
        ]

        return jsonify({"success": True, "results": results})
    except Exception as e:
        print("BATCH ERROR:", e)
        return jsonify({"success": False, "error": str(e)}), 400


@app.route("/download-batch", methods=["POST"])
def download_batch():
    try:
        if "file" not in request.files:
            return jsonify({"success": False, "error": "No file uploaded."}), 400
        f = request.files["file"]
        if not f or not f.filename or f.filename.strip() == "":
            return jsonify({"success": False, "error": "No file selected."}), 400

        filename = f.filename.lower()
        if not filename.endswith((".xlsx", ".xls", ".csv")):
            return jsonify({"success": False, "error": "Unsupported file format. Use .csv or .xlsx."}), 400

        try:
            df = pd.read_excel(f) if filename.endswith((".xlsx", ".xls")) else pd.read_csv(f)
        except Exception as pe:
            return jsonify({"success": False, "error": f"Failed to parse spreadsheet: {str(pe)}"}), 400

        if df is None or df.empty:
            return jsonify({"success": False, "error": "The uploaded spreadsheet is empty."}), 400

        df = df.where(pd.notnull(df), None)
        predictions = run_prediction_batch(df)
        df["Quantum_Risk_Score"] = [p[0] for p in predictions]
        df["Risk_Category"]      = [p[1] for p in predictions]
        df["Migration_Priority"] = [p[2] for p in predictions]
        df["Migration_Duration"] = [p[3] for p in predictions]

        out = io.BytesIO()
        df.to_excel(out, index=False)
        out.seek(0)
        return send_file(out, mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                         as_attachment=True, download_name="qsecure_batch_results.xlsx")
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


# ── Inventory DB ──────────────────────────────────────────────────────────────
DB_PATH = DEFAULT_DB_PATH

def get_db():
    return get_db_connection(DB_PATH)

def init_db(clear=False):
    init_database(DB_PATH, clear=clear)

init_db(clear=False)


@app.route("/inventory")
def inventory():
    q             = request.args.get("q", "").strip()
    filter_algo   = request.args.get("algorithm", "").strip()
    filter_risk   = request.args.get("risk", "").strip()
    filter_expiry = request.args.get("expiry", "").strip()
    filter_source = request.args.get("source", "").strip()
    filter_file   = request.args.get("file", "").strip()
    filter_mon    = request.args.get("monitored", "").strip()

    try:
        page = max(1, int(request.args.get("page", 1)))
    except (ValueError, TypeError):
        page = 1

    try:
        per_page = max(1, min(200, int(request.args.get("per_page", 50))))
    except (ValueError, TypeError):
        per_page = 50

    sql_where = " WHERE 1=1"
    params = []

    if q:
        sql_where += " AND (asset_name LIKE ? OR asset_type LIKE ? OR algorithm LIKE ? OR file_name LIKE ? OR domain LIKE ? OR cert_fingerprint LIKE ?)"
        params += [f"%{q}%", f"%{q}%", f"%{q}%", f"%{q}%", f"%{q}%", f"%{q}%"]
    if filter_algo:
        sql_where += " AND algorithm = ?"
        params.append(filter_algo)
    if filter_risk:
        sql_where += " AND risk_category = ?"
        params.append(filter_risk)
    if filter_source:
        sql_where += " AND source = ?"
        params.append(filter_source)
    if filter_file:
        sql_where += " AND file_name = ?"
        params.append(filter_file)
    if filter_mon in ("1", "true", "yes"):
        sql_where += " AND monitored = 1"
    elif filter_mon in ("0", "false", "no"):
        sql_where += " AND COALESCE(monitored, 0) = 0"

    with get_db() as conn:
        raw_rows = [dict(r) for r in conn.execute(f"SELECT * FROM assets{sql_where} ORDER BY id DESC", params).fetchall()]
        enriched = [enrich_asset_dict(r, conn=conn) for r in raw_rows]

        if filter_expiry:
            if filter_expiry == "expired":
                enriched = [a for a in enriched if a.get("expiry_status") == "expired"]
            elif filter_expiry == "soon":
                enriched = [a for a in enriched if a.get("expiry_days_left") is not None and 0 <= a["expiry_days_left"] <= 90]
            elif filter_expiry in ("7", "30", "60", "90"):
                days_cap = int(filter_expiry)
                enriched = [a for a in enriched if a.get("expiry_days_left") is not None and 0 <= a["expiry_days_left"] <= days_cap]
            elif filter_expiry == "healthy":
                enriched = [a for a in enriched if a.get("expiry_status") == "healthy"]

        total_count = len(enriched)
        offset = (page - 1) * per_page
        assets = enriched[offset:offset + per_page]

        algos = [r[0] for r in conn.execute("SELECT DISTINCT algorithm FROM assets WHERE algorithm IS NOT NULL AND algorithm != '' ORDER BY algorithm ASC").fetchall()]

    total_pages = max(1, (total_count + per_page - 1) // per_page)
    return jsonify({
        "success": True,
        "assets": assets,
        "algorithms": algos,
        "total": total_count,
        "page": page,
        "per_page": per_page,
        "pages": total_pages
    })


@app.route("/inventory/files")
def inventory_files():
    with get_db() as conn:
        rows = conn.execute("""
            SELECT 
                COALESCE(NULLIF(file_name, ''), source, 'manual') as file_id,
                COALESCE(NULLIF(file_name, ''), 
                         CASE WHEN source = 'certificate' THEN 'Certificate Upload' 
                              WHEN source = 'csv' THEN 'Spreadsheet Import' 
                              WHEN source = 'discovery' THEN 'Discovered Asset'
                              ELSE 'Manual Entry' END) as display_name,
                COALESCE(source, 'manual') as source,
                COUNT(*) as asset_count,
                MAX(created_at) as last_uploaded
            FROM assets
            GROUP BY file_id, source
            ORDER BY last_uploaded DESC
        """).fetchall()

        source_counts = {
            "all": conn.execute("SELECT COUNT(*) FROM assets").fetchone()[0],
            "certificate": conn.execute("SELECT COUNT(*) FROM assets WHERE source = 'certificate'").fetchone()[0],
            "csv": conn.execute("SELECT COUNT(*) FROM assets WHERE source = 'csv'").fetchone()[0],
            "discovery": conn.execute("SELECT COUNT(*) FROM assets WHERE source = 'discovery'").fetchone()[0],
            "manual": conn.execute("SELECT COUNT(*) FROM assets WHERE source = 'manual' OR (source NOT IN ('certificate', 'csv', 'discovery') AND source IS NOT NULL)").fetchone()[0],
        }

    return jsonify({"success": True, "files": [dict(r) for r in rows], "counts": source_counts})


def classify_target(target: str):
    target = target.strip()
    # Strip URL scheme and trailing paths/ports if provided
    target = re.sub(r"^https?://", "", target, flags=re.I)
    target = target.split("/")[0].split(":")[0].strip()

    try:
        ip = ipaddress.ip_address(target)
        if isinstance(ip, ipaddress.IPv4Address):
            return "IPv4 Address", target
        elif isinstance(ip, ipaddress.IPv6Address):
            return "IPv6 Address", target
    except ValueError:
        pass

    if "." in target:
        parts = target.split(".")
        if len(parts) >= 2 and all(p for p in parts):
            return "Domain", target
    return "Hostname", target


@app.route("/discover-asset", methods=["POST"])
def discover_asset():
    try:
        data = request.get_json(silent=True) or {}
        raw_input = (data.get("target") or "").strip()
        port_override = data.get("port")
        enable_monitoring = bool(data.get("enable_monitoring", False))
        try:
            threshold_days = int(data.get("threshold_days") or 30)
        except (ValueError, TypeError):
            threshold_days = 30

        try:
            disc = discover_target(raw_input, port_override=port_override, probe_all_ips=True, timeout=4.0)
        except ValueError as ve:
            return jsonify({"success": False, "error": str(ve)}), 400

        with get_db() as conn:
            persisted = persist_discovery_scan(
                conn,
                disc,
                enable_monitoring=enable_monitoring,
                threshold_days=threshold_days,
            )

        primary_ep = disc["endpoints"][0] if disc.get("endpoints") else None
        primary_asset = persisted["assets"][0] if persisted.get("assets") else None

        compat_result = {
            "target": disc["target"],
            "port": disc["port"],
            "classification": disc["classification"],
            "scanned_at": disc["scanned_at"],
            "scan_status": disc["scan_status"],
            "resolved_ips": disc["resolved_ips"],
            "reverse_dns": disc["reverse_dns"],
            "https_available": disc["https_available"],
            "tls_version": primary_ep.get("tls_version") if primary_ep else None,
            "cipher_suite": primary_ep.get("cipher_suite") if primary_ep else None,
            "cert": primary_ep.get("cert") if primary_ep else None,
            "asset": primary_asset,
            "endpoints_count": len(disc.get("endpoints") or []),
            "assets": persisted.get("assets", []),
            "changes": persisted.get("changes", []),
            "deduplicated": persisted.get("deduplicated", False),
            "retained_last_successful": persisted.get("retained_last_successful", False),
            "errors": disc.get("errors", []),
        }

        if disc["scan_status"] == "failed" and not persisted.get("retained_last_successful"):
            err_msg = "; ".join(disc.get("errors") or []) or "Target unreachable or TLS connection failed."
            return jsonify({
                "success": False,
                "error": err_msg,
                "scan_status": "failed",
                "result": compat_result,
            }), 422

        return jsonify({"success": True, "result": compat_result})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/inventory/add", methods=["POST"])
def inventory_add():
    try:
        d = request.get_json() or {}

        risk_score         = d.get("risk_score")
        risk_category      = d.get("risk_category")
        migration_priority = d.get("migration_priority")
        migration_duration = d.get("migration_duration")
        pqc_rec            = d.get("pqc_recommendation")

        if risk_score is None or migration_priority is None or migration_duration is None or pqc_rec is None:
            try:
                res = compute_quantum_risk(d)
                if risk_score is None:
                    risk_score = res[0]
                if risk_category is None:
                    risk_category = res[1]
                if pqc_rec is None:
                    pqc_rec = res[2]
                if migration_priority is None:
                    migration_priority = res[3]
                if migration_duration is None:
                    migration_duration = res[4]
            except Exception:
                pass

        if risk_score is not None and risk_category is None:
            risk_category = get_risk_category(float(risk_score))

        details_obj = d.get("details") if isinstance(d.get("details"), dict) else {}
        details_json = d.get("details_json")
        if not details_json and details_obj:
            details_json = json.dumps(details_obj)
        elif details_json and not details_obj:
            try:
                details_obj = json.loads(details_json)
            except Exception:
                details_obj = {}

        source = d.get("source", "manual")
        file_name = d.get("file_name")
        cert_fp = d.get("cert_fingerprint") or details_obj.get("fingerprint_sha256")
        serial_no = d.get("serial_number") or details_obj.get("serial_number")
        domain = d.get("domain")
        now_iso = utc_now_iso()

        with get_db() as conn:
            # Prevent blind duplicates on repeated certificate upload save of the exact same file & fingerprint
            if cert_fp and source == "certificate":
                existing = conn.execute(
                    "SELECT id FROM assets WHERE source = 'certificate' AND cert_fingerprint = ? AND COALESCE(file_name, '') = ? LIMIT 1",
                    (cert_fp, file_name or ""),
                ).fetchone()
                if existing:
                    aid = existing[0]
                    conn.execute("UPDATE assets SET updated_at = ? WHERE id = ?", (now_iso, aid))
                    return jsonify({
                        "success": True,
                        "id": aid,
                        "deduplicated": True,
                        "risk_score": risk_score,
                        "risk_category": risk_category,
                        "migration_priority": migration_priority,
                        "migration_duration": migration_duration,
                    })

            cur = conn.execute("""
                INSERT INTO assets (
                    asset_name, asset_type, algorithm, key_size, purpose,
                    expiry_date, risk_score, risk_category, migration_priority, migration_duration,
                    pqc_recommendation, source, file_name, details_json, created_at,
                    domain, cert_fingerprint, serial_number, last_scanned_at, last_scan_status, updated_at
                )
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """, (
                d.get("asset_name"), d.get("asset_type"), d.get("algorithm"),
                d.get("key_size"), d.get("purpose"), d.get("expiry_date"),
                risk_score, risk_category, migration_priority, migration_duration,
                pqc_rec, source, file_name, details_json, now_iso,
                domain, cert_fp, serial_no,
                now_iso if source == "certificate" else None,
                "manual", now_iso,
            ))
            aid = cur.lastrowid

            if source == "certificate" and (cert_fp or serial_no or details_obj):
                cert_meta = {
                    **details_obj,
                    "common_name": d.get("asset_name"),
                    "algorithm": d.get("algorithm"),
                    "key_size": d.get("key_size"),
                    "fingerprint_sha256": cert_fp,
                    "serial_number": serial_no,
                }
                _upsert_certificate_record(conn, aid, cert_meta, [], "certificate_upload", now_iso)

        return jsonify({
            "success": True,
            "id": aid,
            "deduplicated": False,
            "risk_score": risk_score,
            "risk_category": risk_category,
            "migration_priority": migration_priority,
            "migration_duration": migration_duration,
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/inventory/clear", methods=["POST", "DELETE"])
def inventory_clear():
    init_db(clear=True)
    return jsonify({"success": True, "message": "Inventory cleared."})


@app.route("/inventory/delete/<int:asset_id>", methods=["DELETE"])
def inventory_delete(asset_id):
    try:
        with get_db() as conn:
            cur = conn.execute("DELETE FROM assets WHERE id = ?", (asset_id,))
            if cur.rowcount == 0:
                return jsonify({"success": False, "error": "Asset not found."}), 404
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


@app.route("/inventory/export-csv")
def inventory_export_csv():
    try:
        source = request.args.get("source", "").strip()
        file_param = request.args.get("file", "").strip()

        sql = "SELECT id, asset_name, asset_type, algorithm, key_size, purpose, expiry_date, risk_score, risk_category, migration_priority, migration_duration, source, file_name, created_at FROM assets WHERE 1=1"
        params = []
        if source:
            sql += " AND source = ?"
            params.append(source)
        if file_param:
            sql += " AND file_name = ?"
            params.append(file_param)
        sql += " ORDER BY id DESC"

        with get_db() as conn:
            assets = [dict(r) for r in conn.execute(sql, params).fetchall()]
        if not assets:
            return jsonify({"success": False, "error": "No assets to export."}), 400
        df = pd.DataFrame(assets)
        rename_map = {
            "id": "ID",
            "asset_name": "Asset Name / Common Name",
            "asset_type": "Asset Type",
            "algorithm": "Algorithm",
            "key_size": "Key Size (bits)",
            "purpose": "Purpose",
            "expiry_date": "Expiry Date",
            "risk_score": "Quantum Risk Score",
            "risk_category": "Risk Category",
            "migration_priority": "Migration Priority",
            "migration_duration": "Migration Duration",
            "source": "Source",
            "file_name": "Source Target / File",
            "created_at": "Discovered / Added Date"
        }
        df.rename(columns={k: v for k, v in rename_map.items() if k in df.columns}, inplace=True)
        out = io.StringIO()
        df.to_csv(out, index=False)
        out.seek(0)
        
        safe_tag = re.sub(r"[^a-zA-Z0-9_\-\.]", "_", file_param) if file_param else ("discovered_assets" if source == "discovery" else "crypto_inventory")
        filename = f"qsecure_{safe_tag}.csv"

        return send_file(
            io.BytesIO(out.getvalue().encode("utf-8")),
            mimetype="text/csv",
            as_attachment=True,
            download_name=filename
        )
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


def _build_inventory_export_df(enriched_assets: list) -> pd.DataFrame:
    """Build structured DataFrame matching Inspect -> Migration Recommendations (without lengthy explanation text)."""
    rows = []
    for a in enriched_assets:
        algo = a.get("algorithm") or ""
        ks = a.get("key_size")
        algo_ks = f"{algo} ({int(ks)} bits)" if algo and ks else (str(algo) if algo else (f"{int(ks)} bits" if ks else "—"))
        score = a.get("risk_score")
        cat = a.get("risk_category") or ""
        score_fmt = f"{int(round(score))}" if score is not None else "—"
        score_cat = f"{score_fmt} / 100 ({cat})" if score is not None and cat else (score_fmt if score is not None else "—")
        rows.append({
            "ID": a.get("id"),
            "Asset Name / Common Name": a.get("asset_name") or "",
            "Domain / Host": a.get("domain") or "",
            "Asset Type": a.get("asset_type") or "",
            "Algorithm": algo,
            "Key Size (bits)": ks,
            "Current Cryptographic Algorithm and Key Size": algo_ks,
            "Purpose": a.get("purpose") or "",
            "TLS Version": a.get("tls_version") or "",
            "Cipher Suite": a.get("cipher_suite") or "",
            "Expiry Date": a.get("expiry_date") or "",
            "Days Remaining": a.get("expiry_days_left"),
            "Expiry Status": a.get("expiry_status") or "",
            "Quantum Risk Score": round(float(score), 1) if score is not None else None,
            "Risk Category": cat,
            "Quantum Risk Score and Category": score_cat,
            "Recommended PQC Algorithm": a.get("pqc_recommendation") or "",
            "Migration Priority": a.get("migration_priority") or "",
            "Estimated Migration Duration": a.get("migration_duration") or "",
            "Monitored": "Yes" if a.get("monitored") else "No",
            "Last Scan Timestamp": a.get("last_scanned_at") or "",
            "Last Scan Status": a.get("last_scan_status") or "",
            "Source": a.get("source") or "",
            "Source Target / File": a.get("file_name") or "",
            "Discovered / Added Date": a.get("created_at") or "",
        })
    return pd.DataFrame(rows)


def _build_component_export_df(enriched_assets: list) -> pd.DataFrame:
    """Build per-component PQC mapping rows so hybrid/multi-purpose assets map each component separately."""
    comp_rows = []
    for a in enriched_assets:
        for cr in a.get("component_recommendations") or []:
            comp_rows.append({
                "Asset ID": a.get("id"),
                "Asset Name / Common Name": a.get("asset_name") or "",
                "Domain / Host": a.get("domain") or "",
                "Cryptographic Component": cr.get("component") or "",
                "Current Algorithm": cr.get("current_algorithm") or "",
                "Cryptographic Purpose": cr.get("purpose") or "",
                "Recommended PQC Algorithm": cr.get("recommended_pqc") or "",
            })
    return pd.DataFrame(comp_rows)


def _style_worksheet(ws, df: pd.DataFrame):
    from openpyxl.styles import Alignment, Font, PatternFill

    header_fill = PatternFill(start_color="0C1629", end_color="0C1629", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF", size=10)
    cell_align = Alignment(vertical="center")

    for col_idx, col_name in enumerate(df.columns, start=1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(vertical="center")
        col_letter = cell.column_letter
        max_len = max([len(str(col_name))] + [len(str(v)) for v in df[col_name].tolist() if v is not None] + [10])
        ws.column_dimensions[col_letter].width = min(max_len + 4, 40)

    for row_idx in range(2, len(df) + 2):
        for col_idx in range(1, len(df.columns) + 1):
            ws.cell(row=row_idx, column=col_idx).alignment = cell_align


def _write_styled_excel_bytes(df: pd.DataFrame, sheet_name: str, component_df: pd.DataFrame = None) -> io.BytesIO:
    """Write an enterprise-formatted .xlsx workbook with asset overview and per-component PQC mapping sheets."""
    out = io.BytesIO()
    clean_sheet = sheet_name[:31]
    with pd.ExcelWriter(out, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name=clean_sheet)
        _style_worksheet(writer.sheets[clean_sheet], df)

        if component_df is not None and not component_df.empty:
            comp_sheet = "Component PQC Mapping"
            component_df.to_excel(writer, index=False, sheet_name=comp_sheet)
            _style_worksheet(writer.sheets[comp_sheet], component_df)

    out.seek(0)
    return out


@app.route("/inventory/export-excel")
def inventory_export_excel():
    try:
        source = request.args.get("source", "").strip()
        file_param = request.args.get("file", "").strip()

        sql = "SELECT * FROM assets WHERE 1=1"
        params = []
        if source:
            sql += " AND source = ?"
            params.append(source)
        if file_param:
            sql += " AND file_name = ?"
            params.append(file_param)
        sql += " ORDER BY id DESC"

        with get_db() as conn:
            enriched = [enrich_asset_dict(dict(r), conn=conn) for r in conn.execute(sql, params).fetchall()]
        if not enriched:
            return jsonify({"success": False, "error": "No assets to export."}), 400

        df = _build_inventory_export_df(enriched)
        comp_df = _build_component_export_df(enriched)
        sheet_name = 'Discovered Assets' if source == 'discovery' else ('File Assets' if file_param else 'Crypto Inventory')
        out = _write_styled_excel_bytes(df, sheet_name, component_df=comp_df)

        safe_tag = re.sub(r"[^a-zA-Z0-9_\-\.]", "_", file_param) if file_param else ("discovered_assets" if source == "discovery" else "crypto_inventory")
        filename = f"qsecure_{safe_tag}.xlsx"

        return send_file(
            out,
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            as_attachment=True,
            download_name=filename
        )
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


def _pdf_escape(text):
    """Escape text into clean ASCII suitable for standard PDF Type1 streams."""
    raw = str(text if text is not None else "-")
    replacements = {
        "\u2014": "-",
        "\u2013": "-",
        "\u2192": "->",
        "\u2022": "*",
        "\u2265": ">=",
        "\u2264": "<=",
    }
    for src, dst in replacements.items():
        raw = raw.replace(src, dst)
    ascii_str = raw.encode("ascii", "replace").decode("ascii")
    return ascii_str.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _pdf_wrap(text, max_chars=78):
    """Wrap a string cleanly at word boundaries or hard-wrap long tokens."""
    val = str(text if text is not None and str(text).strip() else "-")
    lines = []
    for para in val.splitlines() or ["-"]:
        words = para.split(" ")
        cur = ""
        for word in words:
            if len(word) > max_chars:
                if cur:
                    lines.append(cur)
                    cur = ""
                for idx in range(0, len(word), max_chars):
                    lines.append(word[idx : idx + max_chars])
                continue
            cand = f"{cur} {word}".strip() if cur else word
            if len(cand) <= max_chars:
                cur = cand
            else:
                if cur:
                    lines.append(cur)
                cur = word
        if cur:
            lines.append(cur)
    return lines or ["-"]


def _build_asset_pdf_bytes(asset):
    """Build a multi-page, well-organized PDF 1.4 Asset Assessment Report."""
    details = asset.get("details") or {}
    if isinstance(details, str):
        try:
            details = json.loads(details)
        except Exception:
            details = {}

    asset_name = asset.get("asset_name") or "Unknown Asset"
    endpoint = asset.get("domain") or asset.get("target_endpoint") or asset_name
    if asset.get("domain") and asset.get("port") and ":" not in str(endpoint):
        endpoint = f"{asset['domain']}:{asset.get('port', 443)}"
    asset_type = asset.get("asset_type") or "-"
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    risk_score = asset.get("risk_score")
    risk_score_str = f"{float(risk_score):.1f} / 100" if risk_score is not None else "N/A"
    risk_cat = asset.get("risk_category") or "Unknown"
    priority = asset.get("migration_priority") or "Not Assigned"
    duration = asset.get("migration_duration") or "Not Estimated"
    pqc_primary = asset.get("pqc_recommendation") or details.get("pqc_recommendation") or "-"

    not_before = details.get("not_before") or asset.get("valid_from") or "-"
    not_after = asset.get("expiry_date") or details.get("not_after") or "-"
    cert_age_str = "-"
    try:
        if details.get("cert_age_days") is not None:
            cert_age_str = f"{details.get('cert_age_days')} days"
        elif not_before and not_before != "-":
            nb_dt = datetime.fromisoformat(str(not_before).replace("Z", "+00:00"))
            if nb_dt.tzinfo is None:
                nb_dt = nb_dt.replace(tzinfo=timezone.utc)
            cert_age_str = f"{max(0, (datetime.now(timezone.utc) - nb_dt).days)} days"
    except Exception:
        cert_age_str = "-"

    days_rem = asset.get("expiry_days_left") if asset.get("expiry_days_left") is not None else asset.get("days_remaining")
    days_rem_str = f"{days_rem} days" if days_rem is not None else "-"
    expiry_status = asset.get("expiry_status_label") or asset.get("expiry_status") or "Unknown"
    mon_enabled = "Enabled" if asset.get("monitored", asset.get("monitoring_enabled", True)) else "Disabled"
    threshold_days = asset.get("alert_threshold_days") or 30
    san_list = details.get("san") or details.get("sans") or []
    san_str = ", ".join(str(x) for x in san_list) if isinstance(san_list, list) and san_list else (str(san_list) if san_list else "-")
    resolved_ips = details.get("resolved_ips") or ([asset["resolved_ip"]] if asset.get("resolved_ip") else [])
    ip_str = ", ".join(str(x) for x in resolved_ips) if resolved_ips else "-"
    comps = asset.get("component_recommendations") or []

    # Plain-language executive summary grounded strictly in asset values
    algo_desc = f"{asset.get('algorithm') or 'Unknown'}"
    if asset.get("key_size"):
        algo_desc += f" ({asset.get('key_size')}-bit)"
    exec_summary = (
        f"This asset ({asset_name}) uses {algo_desc} for {asset.get('purpose') or 'TLS'} and carries a "
        f"{risk_cat} quantum risk rating ({risk_score_str}). To stay protected against future quantum "
        f"attacks and harvest-now-decrypt-later threats, QSecure recommends {priority} migration "
        f"(estimated effort: {duration}), targeting {pqc_primary}."
    )
    if days_rem is not None:
        exec_summary += f" Certificate validity status is {expiry_status} with {days_rem} day(s) remaining (expires {not_after})."

    pages = []
    cmds = []
    y = 750.0
    margin_x = 48.0
    content_w = 516.0

    def draw_header(continued=False):
        nonlocal y
        cmds.append("0.047 0.086 0.161 rg")
        cmds.append("0 732 612 60 re f")
        cmds.append("0.145 0.388 0.922 rg")
        cmds.append("0 730 612 2 re f")
        cmds.append("1 1 1 rg")
        title = "QSecure Cryptographic Asset Assessment Report" + (" (Continued)" if continued else "")
        cmds.append(f"BT /F2 14 Tf 48 763 Td ({_pdf_escape(title)}) Tj ET")
        sub = f"Asset: {asset_name}   |   Generated: {generated_at}"
        cmds.append(f"BT /F1 9 Tf 48 746 Td ({_pdf_escape(sub)}) Tj ET")
        y = 708.0

    def ensure_space(needed_h):
        nonlocal cmds, y
        if y - needed_h < 54.0:
            pages.append("\n".join(cmds))
            cmds = []
            draw_header(continued=True)

    def draw_callout_box(heading, body_text):
        nonlocal y
        wrapped = _pdf_wrap(body_text, max_chars=88)
        box_h = 26.0 + len(wrapped) * 12.5
        ensure_space(box_h + 8.0)
        top_y = y + 8.0
        bot_y = top_y - box_h
        cmds.append("0.937 0.965 1.000 rg")
        cmds.append(f"{margin_x:.1f} {bot_y:.1f} {content_w:.1f} {box_h:.1f} re f")
        cmds.append("0.749 0.859 0.996 RG 0.8 w")
        cmds.append(f"{margin_x:.1f} {bot_y:.1f} {content_w:.1f} {box_h:.1f} re S")
        cmds.append("0.114 0.306 0.847 rg")
        cmds.append(f"BT /F2 9.5 Tf {margin_x + 12:.1f} {top_y - 16:.1f} Td ({_pdf_escape(heading)}) Tj ET")
        cmds.append("0.118 0.161 0.231 rg")
        ly = top_y - 31.0
        for line in wrapped:
            cmds.append(f"BT /F1 9 Tf {margin_x + 12:.1f} {ly:.1f} Td ({_pdf_escape(line)}) Tj ET")
            ly -= 12.5
        y = bot_y - 14.0

    def draw_section_title(title):
        nonlocal y
        ensure_space(34.0)
        y -= 4.0
        cmds.append("0.945 0.961 0.980 rg")
        cmds.append(f"{margin_x:.1f} {y - 5:.1f} {content_w:.1f} 20 re f")
        cmds.append("0.145 0.388 0.922 rg")
        cmds.append(f"{margin_x:.1f} {y - 5:.1f} 3 20 re f")
        cmds.append("0.059 0.090 0.165 rg")
        cmds.append(f"BT /F2 10.5 Tf {margin_x + 10:.1f} {y + 1:.1f} Td ({_pdf_escape(title)}) Tj ET")
        y -= 24.0

    def draw_kv_rows(rows):
        nonlocal y
        label_w = 165.0
        val_x = margin_x + label_w
        for label, value in rows:
            wrapped = _pdf_wrap(value, max_chars=64)
            row_h = max(15.0, len(wrapped) * 12.5 + 3.0)
            ensure_space(row_h)
            cmds.append("0.392 0.455 0.545 rg")
            cmds.append(f"BT /F2 9 Tf {margin_x + 4:.1f} {y:.1f} Td ({_pdf_escape(label)}) Tj ET")
            cmds.append("0.059 0.090 0.165 rg")
            line_y = y
            for line in wrapped:
                cmds.append(f"BT /F1 9 Tf {val_x:.1f} {line_y:.1f} Td ({_pdf_escape(line)}) Tj ET")
                line_y -= 12.5
            y -= row_h
            cmds.append("0.886 0.910 0.941 RG 0.5 w")
            cmds.append(f"{margin_x:.1f} {y + 11:.1f} m {margin_x + content_w:.1f} {y + 11:.1f} l S")

    draw_header(continued=False)
    draw_callout_box("Executive Assessment Summary", exec_summary)

    draw_section_title("1. Asset Overview")
    draw_kv_rows([
        ("Asset / Domain", asset_name),
        ("Target Endpoint", endpoint),
        ("Asset Type", asset_type),
        ("Discovery Source", asset.get("source") or "-"),
        ("Resolved IP(s)", ip_str),
        ("Last Verified (UTC)", asset.get("last_scanned_at") or asset.get("created_at") or "-"),
    ])

    draw_section_title("2. Risk Assessment & Migration Plan")
    draw_kv_rows([
        ("Quantum Risk Score", risk_score_str),
        ("Risk Category", risk_cat),
        ("Migration Priority", priority),
        ("Estimated Migration Duration", duration),
        ("Primary PQC Recommendation", pqc_primary),
    ])

    draw_section_title("3. Cryptographic Configuration")
    draw_kv_rows([
        ("Public Key Algorithm", asset.get("algorithm") or "-"),
        ("Key Size", f"{asset.get('key_size')} bits" if asset.get("key_size") else "-"),
        ("Certificate Signature Algorithm", details.get("signature_algo") or details.get("signature_algorithm") or "-"),
        ("TLS Version", asset.get("tls_version") or details.get("tls_version") or "-"),
        ("Negotiated Cipher Suite", asset.get("cipher_suite") or details.get("cipher_suite") or "-"),
        ("Subject", details.get("subject") or "-"),
        ("Issuer", details.get("issuer") or "-"),
        ("Serial Number", asset.get("serial_number") or details.get("serial_number") or "-"),
        ("SHA-256 Fingerprint", asset.get("cert_fingerprint") or details.get("fingerprint_sha256") or "-"),
        ("Subject Alternative Names", san_str),
    ])

    draw_section_title("4. Certificate Lifecycle & Monitoring")
    draw_kv_rows([
        ("Valid From (UTC)", str(not_before)),
        ("Expiry Date (UTC)", str(not_after)),
        ("Remaining Days", days_rem_str),
        ("Certificate Age", cert_age_str),
        ("Expiry Status", expiry_status),
        ("Continuous Monitoring", f"{mon_enabled} (Alert threshold: {threshold_days} days)"),
    ])

    draw_section_title("5. Component-Wise Post-Quantum Migration Mapping")
    if comps:
        col_x = [margin_x + 4, margin_x + 128, margin_x + 256, margin_x + 374]
        ensure_space(24.0)
        cmds.append("0.910 0.933 0.969 rg")
        cmds.append(f"{margin_x:.1f} {y - 4:.1f} {content_w:.1f} 16 re f")
        cmds.append("0.118 0.161 0.231 rg")
        for idx, hdr in enumerate(["Component", "Current Algorithm", "Purpose", "Recommended PQC"]):
            cmds.append(f"BT /F2 8.5 Tf {col_x[idx]:.1f} {y + 1:.1f} Td ({_pdf_escape(hdr)}) Tj ET")
        y -= 18.0
        for comp in comps:
            c_cols = [
                _pdf_wrap(comp.get("component") or "-", 22),
                _pdf_wrap(comp.get("current_algorithm") or "-", 22),
                _pdf_wrap(comp.get("purpose") or "-", 20),
                _pdf_wrap(comp.get("recommended_pqc") or "-", 24),
            ]
            max_lines = max(len(c) for c in c_cols)
            row_h = max(14.0, max_lines * 11.5 + 4.0)
            ensure_space(row_h)
            cmds.append("0.059 0.090 0.165 rg")
            for idx, lines in enumerate(c_cols):
                ly = y
                font_name = "/F2" if idx == 3 else "/F1"
                for line in lines:
                    cmds.append(f"BT {font_name} 8.5 Tf {col_x[idx]:.1f} {ly:.1f} Td ({_pdf_escape(line)}) Tj ET")
                    ly -= 11.5
            y -= row_h
            cmds.append("0.886 0.910 0.941 RG 0.5 w")
            cmds.append(f"{margin_x:.1f} {y + 9:.1f} m {margin_x + content_w:.1f} {y + 9:.1f} l S")
    else:
        draw_kv_rows([("Component Mapping", f"Primary component recommends {pqc_primary}.")])

    if cmds:
        pages.append("\n".join(cmds))

    total_pages = len(pages)
    final_pages = []
    for pno, body_stream in enumerate(pages, start=1):
        footer = (
            "\n0.475 0.533 0.620 rg\n"
            "BT /F1 8 Tf 48 28 Td (QSecure Enterprise Cryptographic Assessment Report) Tj ET\n"
            f"BT /F1 8 Tf 515 28 Td (Page {pno} of {total_pages}) Tj ET"
        )
        final_pages.append(body_stream + footer)

    objs = []
    page_obj_nums = []
    next_id = 5
    page_entries = []
    for stream_txt in final_pages:
        content_id = next_id
        page_id = next_id + 1
        next_id += 2
        page_obj_nums.append(page_id)
        page_entries.append((content_id, page_id, stream_txt.encode("latin-1", "replace")))

    kids_str = " ".join(f"{pid} 0 R" for pid in page_obj_nums)
    objs.append((1, b"<< /Type /Catalog /Pages 2 0 R >>"))
    objs.append((2, f"<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_nums)} >>".encode("ascii")))
    objs.append((3, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"))
    objs.append((4, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"))
    for content_id, page_id, stream_bytes in page_entries:
        c_obj = (
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream"
        )
        p_obj = (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_id} 0 R >>"
        ).encode("ascii")
        objs.append((content_id, c_obj))
        objs.append((page_id, p_obj))

    objs.sort(key=lambda item: item[0])
    buf = io.BytesIO()
    buf.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = {0: 0}
    for obj_id, body in objs:
        offsets[obj_id] = buf.tell()
        buf.write(f"{obj_id} 0 obj\n".encode("ascii"))
        buf.write(body)
        buf.write(b"\nendobj\n")

    xref_pos = buf.tell()
    max_id = objs[-1][0]
    buf.write(f"xref\n0 {max_id + 1}\n".encode("ascii"))
    buf.write(b"0000000000 65535 f \n")
    for idx in range(1, max_id + 1):
        buf.write(f"{offsets[idx]:010d} 00000 n \n".encode("ascii"))
    buf.write(f"trailer\n<< /Size {max_id + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii"))
    buf.seek(0)
    return buf


@app.route("/inventory/export-asset/<int:asset_id>")
def inventory_export_single_asset(asset_id):
    try:
        fmt = request.args.get("format", "excel").lower()
        with get_db() as conn:
            row = conn.execute("SELECT * FROM assets WHERE id = ?", (asset_id,)).fetchone()
            if not row:
                return jsonify({"success": False, "error": "Asset not found."}), 404
            enriched = enrich_asset_dict(dict(row), conn=conn)

        safe_name = re.sub(r"[^a-zA-Z0-9_\-\.]", "_", enriched.get("asset_name") or f"asset_{asset_id}")

        if fmt == "pdf":
            pdf_bytes = _build_asset_pdf_bytes(enriched)
            return send_file(
                pdf_bytes,
                mimetype="application/pdf",
                as_attachment=True,
                download_name=f"{safe_name}_assessment_report.pdf",
            )

        if fmt == "cbom":
            res = generate_cbom([enriched], scope="single")
            if not res["validation"]["valid"]:
                return jsonify({
                    "success": False,
                    "error": "Generated CBOM failed CycloneDX 1.6 schema validation.",
                    "validation": res["validation"],
                }), 422
            out_bytes = json.dumps(res["bom"], indent=2).encode("utf-8")
            return send_file(
                io.BytesIO(out_bytes),
                mimetype="application/vnd.cyclonedx+json",
                as_attachment=True,
                download_name=f"{safe_name}_cbom.json",
            )

        df = _build_inventory_export_df([enriched])

        if fmt == "csv":
            out = io.StringIO()
            df.to_csv(out, index=False)
            out.seek(0)
            return send_file(
                io.BytesIO(out.getvalue().encode("utf-8")),
                mimetype="text/csv",
                as_attachment=True,
                download_name=f"{safe_name}.csv"
            )
        else:
            comp_df = _build_component_export_df([enriched])
            out = _write_styled_excel_bytes(df, "Asset Details", component_df=comp_df)
            return send_file(
                out,
                mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                as_attachment=True,
                download_name=f"{safe_name}.xlsx"
            )
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/upload-cert", methods=["POST"])
def upload_cert():
    try:
        if "file" not in request.files:
            return jsonify({"success": False, "error": "No certificate file provided."}), 400
        f = request.files["file"]
        if not f or not f.filename or f.filename.strip() == "":
            return jsonify({"success": False, "error": "No file selected."}), 400

        data = f.read()
        if not data or len(data) == 0:
            return jsonify({"success": False, "error": "The uploaded certificate file is empty."}), 400

        cert = None
        try:
            cert = x509.load_pem_x509_certificate(data)
        except Exception:
            try:
                cert = x509.load_der_x509_certificate(data)
            except Exception:
                return jsonify({
                    "success": False,
                    "error": "Could not parse X.509 certificate. Please upload a valid .pem, .crt, .cer, or .der file."
                }), 400

        cert_meta = extract_certificate_metadata(cert, source_origin="certificate_upload", fallback_cn=f.filename)
        algo = cert_meta.get("algorithm") or "Unknown"
        key_size = cert_meta.get("key_size") or 0
        cert_age_days = cert_meta.get("cert_age_days") or 0
        expiry_days = cert_meta.get("expiry_days_left")
        expiry_str = cert_meta.get("not_after") or ""

        algo_ml_map = {
            "RSA":  f"RSA-{key_size}" if key_size in (1024, 2048, 3072, 4096) else "RSA-2048",
            "DSA":  "RSA-2048",
        }
        algo_ml = algo_ml_map.get(algo, algo)

        ml_input = {
            "Current_Cryptographic_Algorithm": algo_ml,
            "Current_Key_Size":                key_size if key_size else 2048,
            "Crypto_Purpose":                  "TLS",
            "Certificate_Age_Days":            cert_age_days,
            "Certificate_Expiry_Days":         expiry_days if expiry_days is not None else 90,
            "Asset_Type":                      "TLS Certificate",
            "Internet_Facing":                 "Yes",
            "Criticality":                     "High" if (key_size and key_size < 2048) or (expiry_days is not None and expiry_days <= 30) else "Medium",
            "Business_Impact":                 "High" if (key_size and key_size < 2048) else "Medium",
            "Data_Sensitivity":                "Confidential",
            "Blast_Radius":                    "High" if (expiry_days is not None and expiry_days < 30) else "Medium",
            "Legacy_System":                   "Yes" if (key_size and key_size < 2048) else "No",
            "Performance_Constraint":          "Low",
            "Migration_Complexity":            "Medium",
            "Dependency_Count":                1,
            "Confidentiality_Lifetime_Years":  5,
            "Historical_Security_Incidents":   0,
            "Historical_Upgrade_Success_Rate": 0.9,
            "Estimated_Downtime_Hours":        2,
            "Estimated_Migration_Cost_USD":    10000,
            "Business_Unit":                   "Security",
            "Environment":                     "Production",
        }

        risk_score, risk_category, pqc_rec, mig_pri, mig_dur = compute_quantum_risk(ml_input)

        details = {
            **cert_meta,
            "provenance": {
                "from_certificate": [k for k in ("common_name", "subject", "issuer", "issuer_dn", "san", "not_before", "not_after", "algorithm", "key_size", "signature_algo", "serial_number", "fingerprint_sha256", "fingerprint_sha1") if cert_meta.get(k) not in (None, "", [])],
                "from_tls_connection": [],
                "from_dns": [],
                "unavailable": ["tls.tls_version", "tls.cipher_suite", "dns.resolved_ips"],
            },
        }

        asset = {
            "asset_name":         cert_meta.get("common_name") or f.filename,
            "asset_type":         "TLS Certificate",
            "algorithm":          algo,
            "key_size":           cert_meta.get("key_size"),
            "purpose":            "TLS",
            "expiry_date":        expiry_str,
            "source":             "certificate",
            "file_name":          f.filename,
            "cert_fingerprint":   cert_meta.get("fingerprint_sha256"),
            "serial_number":      cert_meta.get("serial_number"),
            "risk_score":         risk_score,
            "risk_category":      risk_category,
            "migration_priority": mig_pri,
            "migration_duration": mig_dur,
            "pqc_recommendation": pqc_rec,
            "details":            details,
            "details_json":       json.dumps(details),
            "issuer":             cert_meta.get("issuer"),
            "cert_age_days":      cert_age_days,
            "expiry_days_left":   expiry_days,
            "expiry_status":      cert_meta.get("expiry_status"),
            "expiry_label":       cert_meta.get("expiry_label"),
            "signature_algo":     cert_meta.get("signature_algo"),
            "fingerprint_sha256": cert_meta.get("fingerprint_sha256"),
        }
        return jsonify({"success": True, "asset": asset})
    except Exception as e:
        return jsonify({"success": False, "error": f"Certificate processing error: {str(e)}"}), 400
        return jsonify({"success": False, "error": f"Certificate processing error: {str(e)}"}), 400


@app.route("/upload-csv-inventory", methods=["POST"])
def upload_csv_inventory():
    try:
        if "file" not in request.files:
            return jsonify({"success": False, "error": "No file uploaded. Please select a .csv or .xlsx file."}), 400
        f = request.files["file"]
        if not f or not f.filename or f.filename.strip() == "":
            return jsonify({"success": False, "error": "No file selected."}), 400

        filename = f.filename.lower()
        if not filename.endswith((".xlsx", ".xls", ".csv")):
            return jsonify({"success": False, "error": "Unsupported file type. Use .csv, .xlsx, or .xls"}), 400

        try:
            df = pd.read_excel(f) if filename.endswith((".xlsx", ".xls")) else pd.read_csv(f)
        except Exception as pe:
            return jsonify({"success": False, "error": f"Could not parse spreadsheet: {str(pe)}"}), 400

        if df is None or df.empty:
            return jsonify({"success": False, "error": "The uploaded spreadsheet contains no data rows."}), 400

        df = df.where(pd.notnull(df), None)

        FIELD_MAP = {
            "asset_name":         ["asset_name", "name", "asset", "common_name"],
            "asset_type":         ["asset_type", "type"],
            "algorithm":          ["algorithm", "current_cryptographic_algorithm", "crypto_algorithm", "algo"],
            "key_size":           ["key_size", "current_key_size", "keysize", "bits"],
            "purpose":            ["purpose", "crypto_purpose"],
            "expiry_date":        ["expiry_date", "certificate_expiry", "expiry", "not_after"],
            "risk_score":         ["risk_score", "quantum_risk_score"],
            "risk_category":      ["risk_category"],
            "migration_priority": ["migration_priority", "priority"],
            "migration_duration": ["migration_duration", "duration", "timeline"]
        }

        def find_col(df, candidates):
            for c in candidates:
                for col in df.columns:
                    if str(col).strip().lower() == c.lower():
                        return col
            return None

        assets = []
        for _, row in df.iterrows():
            row_dict = row.to_dict()
            asset = {"source": "csv", "file_name": f.filename}
            for field, candidates in FIELD_MAP.items():
                col = find_col(df, candidates)
                asset[field] = row[col] if col else None
            # Also carry all other fields
            asset.update({k: v for k, v in row_dict.items() if v is not None})
            
            if not asset.get("asset_name"):
                asset["asset_name"] = f"Asset_{len(assets) + 1}"
            assets.append(asset)

        with get_db() as conn:
            for a in assets:
                risk_score         = a.get("risk_score")
                risk_category      = a.get("risk_category")
                migration_priority = a.get("migration_priority")
                migration_duration = a.get("migration_duration")

                if risk_score is None or migration_priority is None or migration_duration is None:
                    try:
                        res = compute_quantum_risk(a)
                        if risk_score is None:
                            risk_score = res[0]
                        if risk_category is None:
                            risk_category = res[1]
                        if migration_priority is None:
                            migration_priority = res[3]
                        if migration_duration is None:
                            migration_duration = res[4]
                    except Exception:
                        risk_score, risk_category, migration_priority, migration_duration = 50.0, "Medium", "Medium", "1 - 3 Months"

                conn.execute("""
                    INSERT INTO assets (asset_name, asset_type, algorithm, key_size, purpose,
                                        expiry_date, risk_score, risk_category, migration_priority, migration_duration, source, file_name, created_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, (
                    str(a.get("asset_name") or "Asset"),
                    str(a.get("asset_type") or "Generic Asset"),
                    str(a.get("algorithm") or "RSA-2048"),
                    a.get("key_size"),
                    str(a.get("purpose") or "TLS"),
                    str(a.get("expiry_date") or ""),
                    risk_score, risk_category, migration_priority, migration_duration,
                    "csv", f.filename,
                    datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
                ))

        return jsonify({"success": True, "count": len(assets)})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


# ── Asset Detail, Rescan & Lifecycle History APIs ─────────────────────────────
@app.route("/inventory/<int:asset_id>", methods=["GET"])
def inventory_get_asset(asset_id):
    try:
        with get_db() as conn:
            row = conn.execute("SELECT * FROM assets WHERE id = ?", (asset_id,)).fetchone()
            if not row:
                return jsonify({"success": False, "error": "Asset not found."}), 404
            asset = enrich_asset_dict(dict(row), conn=conn)

            certs = [
                dict(r) for r in conn.execute(
                    "SELECT * FROM certificates WHERE asset_id = ? ORDER BY is_current DESC, id DESC",
                    (asset_id,),
                ).fetchall()
            ]
            snapshots = [
                dict(r) for r in conn.execute(
                    "SELECT * FROM scan_snapshots WHERE asset_id = ? ORDER BY id DESC LIMIT 50",
                    (asset_id,),
                ).fetchall()
            ]
            changes = [
                dict(r) for r in conn.execute(
                    "SELECT * FROM change_events WHERE asset_id = ? ORDER BY id DESC LIMIT 50",
                    (asset_id,),
                ).fetchall()
            ]
            mon_row = conn.execute(
                "SELECT * FROM monitoring_configs WHERE asset_id = ?",
                (asset_id,),
            ).fetchone()

        comparison = None
        if len(snapshots) >= 2:
            comparison = compare_snapshots(snapshots[1], snapshots[0])

        return jsonify({
            "success": True,
            "asset": asset,
            "certificates": certs,
            "snapshots": snapshots,
            "changes": changes,
            "monitoring_config": dict(mon_row) if mon_row else None,
            "comparison": comparison,
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/inventory/<int:asset_id>/rescan", methods=["POST"])
def inventory_rescan_asset(asset_id):
    try:
        with get_db() as conn:
            res = rescan_asset(conn, asset_id, timeout=4.0)
        return jsonify({
            "success": True,
            "scan_status": res["scan_status"],
            "asset": res["assets"][0] if res.get("assets") else None,
            "changes": res.get("changes", []),
            "deduplicated": res.get("deduplicated", False),
            "retained_last_successful": res.get("retained_last_successful", False),
            "error": res.get("error"),
        })
    except ValueError as ve:
        return jsonify({"success": False, "error": str(ve)}), 400
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


# ── CBOM Generation, Validation & Export APIs ─────────────────────────────────
@app.route("/cbom/generate", methods=["POST"])
def cbom_generate():
    try:
        data = request.get_json(silent=True) or {}
        asset_ids = data.get("asset_ids")
        scope = data.get("scope") or ("selected" if asset_ids else "all")

        with get_db() as conn:
            if asset_ids is not None:
                if not isinstance(asset_ids, list) or len(asset_ids) == 0:
                    return jsonify({
                        "success": False,
                        "valid": False,
                        "error": "No assets selected for CBOM generation.",
                        "validation": {"valid": False, "spec_version": "1.6", "errors": ["Select at least one asset to generate a CBOM."]},
                    }), 400
                placeholders = ",".join("?" for _ in asset_ids)
                rows = [
                    enrich_asset_dict(dict(r), conn=conn)
                    for r in conn.execute(f"SELECT * FROM assets WHERE id IN ({placeholders}) ORDER BY id DESC", asset_ids).fetchall()
                ]
            else:
                rows = [
                    enrich_asset_dict(dict(r), conn=conn)
                    for r in conn.execute("SELECT * FROM assets ORDER BY id DESC").fetchall()
                ]

        if not rows:
            res = generate_cbom([], scope=scope)
            return jsonify({
                "success": False,
                "valid": False,
                "error": "Inventory is empty or selected assets were not found. Cannot generate a valid CBOM.",
                "validation": res["validation"],
                "summary": res["summary"],
            }), 400

        res = generate_cbom(rows, scope=scope)
        validation = res["validation"]
        summary = res["summary"]
        bom = res["bom"]

        asset_ids_str = json.dumps(sorted(r["id"] for r in rows))
        val_status = "valid" if validation["valid"] else "invalid"
        new_sig = json.dumps(
            {
                "components": bom.get("components", []),
                "dependencies": bom.get("dependencies", []),
                "valid": validation["valid"],
            },
            sort_keys=True,
        )
        deduplicated = False

        with get_db() as conn:
            prev = conn.execute("""
                SELECT id, bom_serial_number, cbom_json
                  FROM cbom_exports
                 WHERE scope = ? AND asset_ids_json = ? AND validation_status = ?
                 ORDER BY id DESC
                 LIMIT 1
            """, (scope, asset_ids_str, val_status)).fetchone()

            if prev is not None:
                try:
                    prev_bom = json.loads(prev["cbom_json"] or "{}")
                    prev_sig = json.dumps(
                        {
                            "components": prev_bom.get("components", []),
                            "dependencies": prev_bom.get("dependencies", []),
                            "valid": val_status == "valid",
                        },
                        sort_keys=True,
                    )
                    if prev_sig == new_sig:
                        export_id = prev["id"]
                        summary["bom_serial_number"] = prev["bom_serial_number"]
                        bom["serialNumber"] = prev["bom_serial_number"]
                        conn.execute(
                            "UPDATE cbom_exports SET exported_at = ?, cbom_json = ? WHERE id = ?",
                            (summary["exported_at"], json.dumps(bom, indent=2), export_id),
                        )
                        deduplicated = True
                except Exception:
                    deduplicated = False

            if not deduplicated:
                cur = conn.execute("""
                    INSERT INTO cbom_exports (
                        bom_serial_number, spec_version, scope, asset_ids_json,
                        asset_count, component_count, validation_status,
                        validation_errors_json, exported_at, cbom_json
                    ) VALUES (?,?,?,?,?,?,?,?,?,?)
                """, (
                    summary["bom_serial_number"],
                    summary["spec_version"],
                    scope,
                    asset_ids_str,
                    summary["asset_count"],
                    summary["component_count"],
                    val_status,
                    json.dumps(validation["errors"]),
                    summary["exported_at"],
                    json.dumps(bom, indent=2),
                ))
                export_id = cur.lastrowid

        if not validation["valid"]:
            return jsonify({
                "success": False,
                "valid": False,
                "export_id": export_id,
                "deduplicated": deduplicated,
                "error": "Generated CBOM failed CycloneDX 1.6 schema validation.",
                "validation": validation,
                "summary": summary,
                "cbom": bom,
            }), 422

        return jsonify({
            "success": True,
            "valid": True,
            "export_id": export_id,
            "deduplicated": deduplicated,
            "validation": validation,
            "summary": summary,
            "cbom": bom,
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/cbom/exports", methods=["GET"])
def cbom_list_exports():
    try:
        with get_db() as conn:
            rows = [
                dict(r) for r in conn.execute("""
                    SELECT id, bom_serial_number, spec_version, scope, asset_ids_json,
                           asset_count, component_count, validation_status,
                           validation_errors_json, exported_at
                      FROM cbom_exports
                     ORDER BY id DESC
                     LIMIT 50
                """).fetchall()
            ]
        for r in rows:
            try:
                r["validation_errors"] = json.loads(r.get("validation_errors_json") or "[]")
            except Exception:
                r["validation_errors"] = []
        return jsonify({"success": True, "exports": rows})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/cbom/exports/<int:export_id>", methods=["GET"])
def cbom_get_export(export_id):
    try:
        with get_db() as conn:
            row = conn.execute("SELECT * FROM cbom_exports WHERE id = ?", (export_id,)).fetchone()
        if not row:
            return jsonify({"success": False, "error": "CBOM export not found."}), 404
        rec = dict(row)
        bom = json.loads(rec["cbom_json"])
        errors = json.loads(rec.get("validation_errors_json") or "[]")
        return jsonify({
            "success": True,
            "export": {
                "id": rec["id"],
                "bom_serial_number": rec["bom_serial_number"],
                "spec_version": rec["spec_version"],
                "scope": rec["scope"],
                "asset_count": rec["asset_count"],
                "component_count": rec["component_count"],
                "validation_status": rec["validation_status"],
                "validation_errors": errors,
                "exported_at": rec["exported_at"],
            },
            "cbom": bom,
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/cbom/exports/<int:export_id>/download", methods=["GET"])
def cbom_download_export(export_id):
    try:
        with get_db() as conn:
            row = conn.execute("SELECT * FROM cbom_exports WHERE id = ?", (export_id,)).fetchone()
        if not row:
            return jsonify({"success": False, "error": "CBOM export not found."}), 404
        rec = dict(row)
        if rec["validation_status"] != "valid":
            return jsonify({
                "success": False,
                "error": "Cannot download an invalid CBOM export.",
                "validation_errors": json.loads(rec.get("validation_errors_json") or "[]"),
            }), 422
        return send_file(
            io.BytesIO(rec["cbom_json"].encode("utf-8")),
            mimetype="application/vnd.cyclonedx+json",
            as_attachment=True,
            download_name=f"qsecure_cbom_v{rec['spec_version']}_{export_id}.json",
        )
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/cbom/validate", methods=["POST"])
def cbom_validate_endpoint():
    try:
        payload = request.get_json(silent=True)
        if payload is None:
            return jsonify({"success": False, "valid": False, "errors": ["Invalid or empty JSON payload."]}), 400
        validation = validate_cbom(payload)
        return jsonify({"success": validation["valid"], **validation}), (200 if validation["valid"] else 422)
    except Exception as e:
        return jsonify({"success": False, "valid": False, "errors": [str(e)]}), 400


# ── Certificate Lifecycle Monitoring & Change History APIs ────────────────────
@app.route("/monitoring/dashboard", methods=["GET"])
def monitoring_dashboard_route():
    try:
        status_filter = request.args.get("status", "").strip()
        q = request.args.get("q", "").strip()
        with get_db() as conn:
            data = get_monitoring_dashboard(conn, status_filter=status_filter, q=q)
        return jsonify({"success": True, **data})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/monitoring/configure", methods=["POST"])
def monitoring_configure_route():
    try:
        data = request.get_json(silent=True) or {}
        enabled = bool(data.get("enabled", True))
        threshold_days = data.get("threshold_days")
        if threshold_days is not None:
            threshold_days = int(threshold_days)

        asset_ids = data.get("asset_ids")
        if asset_ids is None and data.get("asset_id") is not None:
            asset_ids = [int(data["asset_id"])]

        if not asset_ids:
            return jsonify({"success": False, "error": "Please provide asset_id or asset_ids."}), 400

        with get_db() as conn:
            for aid in asset_ids:
                set_asset_monitoring(conn, int(aid), enabled=enabled, threshold_days=threshold_days)

        return jsonify({
            "success": True,
            "updated_count": len(asset_ids),
            "enabled": enabled,
            "threshold_days": threshold_days,
        })
    except ValueError as ve:
        return jsonify({"success": False, "error": str(ve)}), 404
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


@app.route("/monitoring/rescan-all", methods=["POST"])
def monitoring_rescan_all():
    try:
        with get_db() as conn:
            rows = conn.execute(
                "SELECT id, asset_name, domain FROM assets WHERE monitored = 1 AND source = 'discovery' AND domain IS NOT NULL ORDER BY id DESC"
            ).fetchall()

        results = []
        total_changes = 0
        failed_count = 0
        for row in rows:
            aid = row["id"]
            try:
                with get_db() as conn:
                    res = rescan_asset(conn, aid, timeout=4.0)
                if res["scan_status"] == "failed":
                    failed_count += 1
                total_changes += len(res.get("changes") or [])
                results.append({
                    "asset_id": aid,
                    "asset_name": row["asset_name"],
                    "scan_status": res["scan_status"],
                    "changes_count": len(res.get("changes") or []),
                    "error": res.get("error"),
                })
            except Exception as ex:
                failed_count += 1
                results.append({
                    "asset_id": aid,
                    "asset_name": row["asset_name"],
                    "scan_status": "failed",
                    "changes_count": 0,
                    "error": str(ex),
                })

        return jsonify({
            "success": True,
            "scanned_count": len(results),
            "failed_count": failed_count,
            "total_changes": total_changes,
            "results": results,
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/monitoring/history", methods=["GET"])
def monitoring_history():
    try:
        asset_id = request.args.get("asset_id", "").strip()
        status = request.args.get("status", "").strip()
        q = request.args.get("q", "").strip()
        try:
            limit = max(1, min(200, int(request.args.get("limit", 100))))
        except (ValueError, TypeError):
            limit = 100

        sql = """
            SELECT ss.*, a.asset_name, a.domain, a.source
              FROM scan_snapshots ss
              JOIN assets a ON a.id = ss.asset_id
             WHERE 1=1
        """
        params = []
        if asset_id:
            sql += " AND ss.asset_id = ?"
            params.append(int(asset_id))
        if status:
            sql += " AND ss.scan_status = ?"
            params.append(status)
        if q:
            sql += " AND (a.asset_name LIKE ? OR ss.target LIKE ? OR ss.cert_fingerprint LIKE ? OR ss.issuer LIKE ?)"
            params += [f"%{q}%", f"%{q}%", f"%{q}%", f"%{q}%"]
        sql += " ORDER BY ss.id DESC LIMIT ?"
        params.append(limit)

        with get_db() as conn:
            snaps = [dict(r) for r in conn.execute(sql, params).fetchall()]
        for s in snaps:
            exp_ref = s.get("not_after")
            if exp_ref:
                s["current_expiry_status"] = classify_expiry_status(exp_ref)
        return jsonify({"success": True, "snapshots": snaps})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/monitoring/changes", methods=["GET"])
def monitoring_changes():
    try:
        asset_id = request.args.get("asset_id", "").strip()
        category = request.args.get("category", "").strip()
        severity = request.args.get("severity", "").strip()

        sql = """
            SELECT ce.*, a.asset_name, a.domain, a.port
              FROM change_events ce
              JOIN assets a ON a.id = ce.asset_id
             WHERE 1=1
        """
        params = []
        if asset_id:
            sql += " AND ce.asset_id = ?"
            params.append(int(asset_id))
        if category:
            sql += " AND ce.change_category = ?"
            params.append(category)
        if severity:
            sql += " AND ce.severity = ?"
            params.append(severity)
        sql += " ORDER BY ce.id DESC LIMIT 100"

        with get_db() as conn:
            changes = [dict(r) for r in conn.execute(sql, params).fetchall()]
        return jsonify({"success": True, "changes": changes})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/monitoring/compare", methods=["GET"])
def monitoring_compare():
    try:
        snap_a_id = request.args.get("snap_a", "").strip()
        snap_b_id = request.args.get("snap_b", "").strip()
        asset_id = request.args.get("asset_id", "").strip()

        with get_db() as conn:
            if snap_a_id and snap_b_id:
                row_a = conn.execute("SELECT * FROM scan_snapshots WHERE id = ?", (int(snap_a_id),)).fetchone()
                row_b = conn.execute("SELECT * FROM scan_snapshots WHERE id = ?", (int(snap_b_id),)).fetchone()
                if not row_a or not row_b:
                    return jsonify({"success": False, "error": "Requested scan snapshot not found."}), 404
                comp = compare_snapshots(dict(row_a), dict(row_b))
            elif asset_id:
                rows = conn.execute(
                    "SELECT * FROM scan_snapshots WHERE asset_id = ? ORDER BY id DESC LIMIT 2",
                    (int(asset_id),),
                ).fetchall()
                if len(rows) < 2:
                    return jsonify({"success": False, "error": "At least two scan snapshots are required for comparison."}), 400
                comp = compare_snapshots(dict(rows[1]), dict(rows[0]))
            else:
                return jsonify({"success": False, "error": "Provide snap_a & snap_b or asset_id."}), 400

        return jsonify({"success": True, **comp})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True)
