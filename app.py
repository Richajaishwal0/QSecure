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
from predictor import RiskScorePredictor, create_derived_features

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
    # pipeline may be a dict, RiskScorePredictor, or sklearn Pipeline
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
    # numerical
    for col in NUM_FEATURES:
        val = data.get(col)
        row[col] = float(val) if val not in (None, "", "None") else 0.0
    # categorical
    for col in CAT_FEATURES:
        val = data.get(col)
        row[col] = str(val) if val not in (None, "", "None") else ""

    df = pd.DataFrame([row])

    # derived features
    impact_map = {"Low": 1, "Medium": 2, "High": 3, "Critical": 4}
    df["Business_Impact_Score"] = impact_map.get(str(data.get("Business_Impact", "")), 2)
    df["Upgrade_Failure_Rate"]  = 1.0 - float(data.get("Historical_Upgrade_Success_Rate") or 0.85)
    df["Incident_Rate"]         = float(data.get("Historical_Security_Incidents") or 0) / (float(data.get("Confidentiality_Lifetime_Years") or 1) + 1)
    df["Cost_Per_Hour"]         = float(data.get("Estimated_Migration_Cost_USD") or 0) / (float(data.get("Estimated_Downtime_Hours") or 1) + 1)
    df["Strong_Key"]            = int(float(data.get("Current_Key_Size") or 0) > 2048)

    return df


def run_prediction(data: dict):
    """Run ML prediction. Returns (risk_score, risk_category)."""
    if not MODEL_LOADED:
        raise RuntimeError("Model not loaded.")
    if risk_predictor is not None:
        # RiskScorePredictor handles its own feature engineering
        score = risk_predictor.predict(data)
    else:
        df = build_features(data)
        X  = preprocessor.transform(df) if preprocessor else df
        score = float(risk_model.predict(X)[0])
    score = round(max(0.0, min(100.0, float(score))), 2)
    return score, get_risk_category(score)


def get_risk_category(score: float) -> str:
    if score >= 75: return "Critical"
    if score >= 50: return "High"
    if score >= 25: return "Medium"
    return "Low"


def run_prediction_batch(df: pd.DataFrame):
    """Run ML prediction on a DataFrame in batch. Returns list of (risk_score, risk_category)."""
    if not MODEL_LOADED:
        raise RuntimeError("Model not loaded.")
    if df.empty:
        return []

    df_work = df.copy()
    for col in NUM_FEATURES:
        if col not in df_work.columns:
            df_work[col] = 0.0
        else:
            df_work[col] = pd.to_numeric(df_work[col], errors="coerce").fillna(0.0)

    for col in CAT_FEATURES:
        if col not in df_work.columns:
            df_work[col] = ""
        else:
            df_work[col] = df_work[col].fillna("").astype(str)

    if risk_predictor is not None:
        try:
            df_feat = create_derived_features(df_work)
            df_feat = risk_predictor._cap_outliers(df_feat)
            X = risk_predictor.preprocessor.transform(df_feat)
            X = X.toarray() if sp.issparse(X) else np.array(X)

            denom_ir = (pd.to_numeric(df_feat["Confidentiality_Lifetime_Years"], errors="coerce").fillna(1) + 1).values
            denom_ir[denom_ir == 0] = 1
            ir = (pd.to_numeric(df_feat["Historical_Security_Incidents"], errors="coerce").fillna(0).values / denom_ir).reshape(-1, 1)

            denom_cph = (pd.to_numeric(df_feat["Estimated_Downtime_Hours"], errors="coerce").fillna(1) + 1).values
            denom_cph[denom_cph == 0] = 1
            cph = (pd.to_numeric(df_feat["Estimated_Migration_Cost_USD"], errors="coerce").fillna(0).values / denom_cph).reshape(-1, 1)

            sk = (pd.to_numeric(df_feat["Current_Key_Size"], errors="coerce").fillna(0).values > 2048).astype(int).reshape(-1, 1)
            ufr = (1 - pd.to_numeric(df_feat["Historical_Upgrade_Success_Rate"], errors="coerce").fillna(0.85).values).reshape(-1, 1)

            stacked = np.hstack([X, ir, cph, sk, ufr])
            raw_scores = risk_predictor.model.predict(stacked)
            results = []
            for s in raw_scores:
                score = round(max(0.0, min(100.0, float(s))), 2)
                results.append((score, get_risk_category(score)))
            return results
        except Exception as ex:
            print("Batch vector prediction fallback:", ex)

    # Fallback to row-by-row if structure differs
    results = []
    for _, row in df.iterrows():
        try:
            score, cat = run_prediction(row.to_dict())
        except Exception:
            score, cat = 0.0, "Unknown"
        results.append((score, cat))
    return results


# ── Routes ────────────────────────────────────────────────────────────────────
@app.route("/")
def home():
    return render_template("index.html", api_base_url="")


@app.route("/predict", methods=["POST"])
def predict():
    try:
        data  = request.get_json()
        score, category = run_prediction(data)
        print(f"Score: {score} | Category: {category}")
        return jsonify({"success": True, "quantum_risk_score": score, "risk_category": category})
    except Exception as e:
        print("PREDICT ERROR:", e)
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/predict-batch", methods=["POST"])
def predict_batch():
    try:
        if "file" not in request.files:
            return jsonify({"success": False, "error": "No file uploaded."}), 400
        f = request.files["file"]
        df = pd.read_excel(f) if f.filename.endswith((".xlsx", ".xls")) else pd.read_csv(f)

        predictions = run_prediction_batch(df)
        results = [{"quantum_risk_score": s, "risk_category": c} for s, c in predictions]

        return jsonify({"success": True, "results": results})
    except Exception as e:
        print("BATCH ERROR:", e)
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/download-batch", methods=["POST"])
def download_batch():
    try:
        f  = request.files["file"]
        df = pd.read_excel(f) if f.filename.endswith((".xlsx", ".xls")) else pd.read_csv(f)

        predictions = run_prediction_batch(df)
        df["Quantum_Risk_Score"] = [p[0] for p in predictions]
        df["Risk_Category"]      = [p[1] for p in predictions]

        out = io.BytesIO()
        df.to_excel(out, index=False)
        out.seek(0)
        return send_file(out, mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                         as_attachment=True, download_name="qsecure_batch_results.xlsx")
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


# ── Inventory DB ──────────────────────────────────────────────────────────────
DB_PATH = os.path.join(BASE_DIR, "inventory.db")

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db(clear=False):
    conn = get_db()
    try:
        with conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS assets (
                    id            INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset_name    TEXT,
                    asset_type    TEXT,
                    algorithm     TEXT,
                    key_size      INTEGER,
                    purpose       TEXT,
                    expiry_date   TEXT,
                    risk_score    REAL,
                    risk_category TEXT,
                    source        TEXT,
                    file_name     TEXT,
                    details_json  TEXT,
                    created_at    TEXT
                )
            """)
            # Auto-migrate table if missing new columns
            cursor = conn.execute("PRAGMA table_info(assets)")
            cols = [row[1] for row in cursor.fetchall()]
            if "file_name" not in cols:
                conn.execute("ALTER TABLE assets ADD COLUMN file_name TEXT")
            if "details_json" not in cols:
                conn.execute("ALTER TABLE assets ADD COLUMN details_json TEXT")

            conn.execute("CREATE INDEX IF NOT EXISTS idx_assets_algo ON assets(algorithm)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_assets_risk ON assets(risk_category)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_assets_expiry ON assets(expiry_date)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_assets_name ON assets(asset_name)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_assets_source ON assets(source)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_assets_file ON assets(file_name)")
            if clear:
                conn.execute("DELETE FROM assets")
                try:
                    conn.execute("DELETE FROM sqlite_sequence WHERE name='assets'")
                except Exception:
                    pass
        if clear:
            conn.execute("VACUUM")
    finally:
        conn.close()

init_db(clear=False)


@app.route("/inventory")
def inventory():
    q             = request.args.get("q", "").strip()
    filter_algo   = request.args.get("algorithm", "").strip()
    filter_risk   = request.args.get("risk", "").strip()
    filter_expiry = request.args.get("expiry", "").strip()
    filter_source = request.args.get("source", "").strip()
    filter_file   = request.args.get("file", "").strip()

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
        sql_where += " AND (asset_name LIKE ? OR asset_type LIKE ? OR algorithm LIKE ? OR file_name LIKE ?)"
        params += [f"%{q}%", f"%{q}%", f"%{q}%", f"%{q}%"]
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
    if filter_expiry == "soon":
        sql_where += " AND expiry_date IS NOT NULL AND expiry_date != '' AND expiry_date <= date('now', '+90 days') AND expiry_date >= date('now')"

    offset = (page - 1) * per_page

    with get_db() as conn:
        count_row = conn.execute(f"SELECT COUNT(*) FROM assets{sql_where}", params).fetchone()
        total_count = count_row[0] if count_row else 0

        sql_data = f"SELECT * FROM assets{sql_where} ORDER BY id DESC LIMIT ? OFFSET ?"
        assets = [dict(r) for r in conn.execute(sql_data, params + [per_page, offset]).fetchall()]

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
        data = request.get_json() or {}
        raw_input = data.get("target", "").strip()
        if not raw_input:
            return jsonify({"success": False, "error": "Please enter a domain name, hostname, or IP address."}), 400

        classification, target = classify_target(raw_input)

        result = {
            "target": target,
            "classification": classification,
            "resolved_ips": [],
            "reverse_dns": None,
            "https_available": False,
            "tls_version": None,
            "cipher_suite": None,
            "cert": None,
            "asset": None,
            "errors": []
        }

        # 1. DNS Resolution / Reverse DNS
        hostname_for_sni = target
        if classification in ("IPv4 Address", "IPv6 Address"):
            try:
                rev_host, _, _ = socket.gethostbyaddr(target)
                result["reverse_dns"] = rev_host
                hostname_for_sni = rev_host
            except Exception:
                result["reverse_dns"] = None
        else:
            try:
                addr_info = socket.getaddrinfo(target, None)
                ips = list(dict.fromkeys([info[4][0] for info in addr_info if info and info[4]]))
                result["resolved_ips"] = ips
            except Exception as e:
                result["errors"].append(f"DNS lookup note: {str(e)}")

        # 2. TLS Handshake & Certificate Extraction
        connect_host = target
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE  # Safe non-intrusive metadata collection

        sock = None
        ssock = None
        try:
            sock = socket.create_connection((connect_host, 443), timeout=3.5)
            sni = hostname_for_sni if classification not in ("IPv4 Address", "IPv6 Address") else None
            ssock = ctx.wrap_socket(sock, server_hostname=sni)
            result["https_available"] = True
            result["tls_version"] = ssock.version()
            cipher_info = ssock.cipher()
            if cipher_info:
                result["cipher_suite"] = cipher_info[0]

            der_cert = ssock.getpeercert(binary_form=True)
            if der_cert:
                cert = x509.load_der_x509_certificate(der_cert)

                # Extract CN
                try:
                    cn = cert.subject.get_attributes_for_oid(x509.NameOID.COMMON_NAME)[0].value
                except Exception:
                    cn = target

                # Extract Issuer
                try:
                    issuer = cert.issuer.get_attributes_for_oid(x509.NameOID.COMMON_NAME)[0].value
                except Exception:
                    try:
                        issuer = cert.issuer.get_attributes_for_oid(x509.NameOID.ORGANIZATION_NAME)[0].value
                    except Exception:
                        issuer = "Unknown Issuer"

                now = datetime.now(timezone.utc)
                not_before = cert.not_valid_before_utc
                not_after = cert.not_valid_after_utc
                cert_age_days = max((now - not_before).days, 0)
                expiry_days = max((not_after - now).days, 0)
                expiry_str = not_after.strftime("%Y-%m-%d")

                pub = cert.public_key()
                if isinstance(pub, rsa.RSAPublicKey):
                    algo, key_size = "RSA", pub.key_size
                elif isinstance(pub, ec.EllipticCurvePublicKey):
                    algo, key_size = f"ECC {pub.curve.name}", pub.key_size
                elif isinstance(pub, dsa.DSAPublicKey):
                    algo, key_size = "DSA", pub.key_size
                elif isinstance(pub, (ed25519.Ed25519PublicKey, ed448.Ed448PublicKey)):
                    algo, key_size = type(pub).__name__.replace("PublicKey", ""), 256
                else:
                    algo, key_size = "Unknown", 0

                try:
                    sig_algo = getattr(cert.signature_algorithm_oid, "_name", cert.signature_algorithm_oid.dotted_string)
                except Exception:
                    sig_algo = cert.signature_algorithm_oid.dotted_string

                cert_details = {
                    "common_name": cn,
                    "issuer": issuer,
                    "not_before": not_before.strftime("%Y-%m-%d"),
                    "not_after": expiry_str,
                    "cert_age_days": cert_age_days,
                    "expiry_days_left": expiry_days,
                    "algorithm": algo,
                    "key_size": key_size,
                    "signature_algo": sig_algo,
                    "serial_number": hex(cert.serial_number),
                    "tls_version": result["tls_version"],
                    "cipher_suite": result["cipher_suite"],
                    "resolved_ips": result["resolved_ips"],
                    "reverse_dns": result["reverse_dns"],
                    "classification": classification
                }

                result["cert"] = cert_details

                # Build inventory asset
                result["asset"] = {
                    "asset_name": cn or target,
                    "asset_type": f"{classification} TLS",
                    "algorithm": algo,
                    "key_size": key_size,
                    "purpose": "TLS",
                    "expiry_date": expiry_str,
                    "source": "discovery",
                    "file_name": target,
                    "risk_score": None,
                    "risk_category": None,
                    "details": cert_details,
                    "details_json": json.dumps(cert_details)
                }
        except Exception as te:
            result["errors"].append(f"TLS check: {str(te)}")
            basic_details = {
                "classification": classification,
                "resolved_ips": result["resolved_ips"],
                "reverse_dns": result["reverse_dns"],
                "https_available": False,
                "note": "No active TLS certificate detected on port 443"
            }
            result["asset"] = {
                "asset_name": target,
                "asset_type": classification,
                "algorithm": "Unknown",
                "key_size": None,
                "purpose": "Network Endpoint",
                "expiry_date": "",
                "source": "discovery",
                "file_name": target,
                "risk_score": None,
                "risk_category": None,
                "details": basic_details,
                "details_json": json.dumps(basic_details)
            }
        finally:
            if ssock:
                try: ssock.close()
                except Exception: pass
            if sock:
                try: sock.close()
                except Exception: pass

        # Auto-save discovered asset into database
        if result.get("asset"):
            a = result["asset"]
            with get_db() as conn:
                cur = conn.execute("""
                    INSERT INTO assets (asset_name, asset_type, algorithm, key_size, purpose,
                                        expiry_date, risk_score, risk_category, source, file_name, details_json, created_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                """, (
                    a.get("asset_name"), a.get("asset_type"), a.get("algorithm"),
                    a.get("key_size"), a.get("purpose"), a.get("expiry_date"),
                    None, None, "discovery", target,
                    a.get("details_json"),
                    datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
                ))
                a["id"] = cur.lastrowid

        return jsonify({"success": True, "result": result})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/inventory/add", methods=["POST"])
def inventory_add():
    try:
        d = request.get_json()

        risk_score    = d.get("risk_score")
        risk_category = d.get("risk_category")

        # If no risk score provided and model is loaded, try to predict
        if risk_score is None and MODEL_LOADED:
            try:
                risk_score, risk_category = run_prediction(d)
            except Exception:
                pass

        if risk_score is not None and risk_category is None:
            risk_category = get_risk_category(float(risk_score))

        details_json = d.get("details_json")
        if not details_json and "details" in d:
            details_json = json.dumps(d.get("details"))

        with get_db() as conn:
            conn.execute("""
                INSERT INTO assets (asset_name, asset_type, algorithm, key_size, purpose,
                                    expiry_date, risk_score, risk_category, source, file_name, details_json, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
            """, (
                d.get("asset_name"), d.get("asset_type"), d.get("algorithm"),
                d.get("key_size"),   d.get("purpose"),    d.get("expiry_date"),
                risk_score, risk_category, d.get("source", "manual"),
                d.get("file_name"), details_json,
                datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
            ))
        return jsonify({"success": True, "risk_score": risk_score, "risk_category": risk_category})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/inventory/clear", methods=["POST", "DELETE"])
def inventory_clear():
    conn = get_db()
    try:
        with conn:
            conn.execute("DELETE FROM assets")
            try:
                conn.execute("DELETE FROM sqlite_sequence WHERE name='assets'")
            except Exception:
                pass
        conn.execute("VACUUM")
    finally:
        conn.close()
    return jsonify({"success": True, "message": "Inventory cleared."})


@app.route("/inventory/delete/<int:asset_id>", methods=["DELETE"])
def inventory_delete(asset_id):
    with get_db() as conn:
        conn.execute("DELETE FROM assets WHERE id = ?", (asset_id,))
    return jsonify({"success": True})


@app.route("/inventory/export-csv")
def inventory_export_csv():
    try:
        source = request.args.get("source", "").strip()
        file_param = request.args.get("file", "").strip()

        sql = "SELECT id, asset_name, asset_type, algorithm, key_size, purpose, expiry_date, source, file_name, created_at FROM assets WHERE 1=1"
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


@app.route("/inventory/export-excel")
def inventory_export_excel():
    try:
        source = request.args.get("source", "").strip()
        file_param = request.args.get("file", "").strip()

        sql = "SELECT id, asset_name, asset_type, algorithm, key_size, purpose, expiry_date, source, file_name, created_at FROM assets WHERE 1=1"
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
            "source": "Source",
            "file_name": "Source Target / File",
            "created_at": "Discovered / Added Date"
        }
        df.rename(columns={k: v for k, v in rename_map.items() if k in df.columns}, inplace=True)

        out = io.BytesIO()
        sheet_name = 'Discovered Assets' if source == 'discovery' else ('File Assets' if file_param else 'Crypto Inventory')
        with pd.ExcelWriter(out, engine='openpyxl') as writer:
            df.to_excel(writer, index=False, sheet_name=sheet_name[:31])
        out.seek(0)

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


@app.route("/inventory/export-asset/<int:asset_id>")
def inventory_export_single_asset(asset_id):
    try:
        fmt = request.args.get("format", "excel").lower()
        with get_db() as conn:
            row = conn.execute("SELECT id, asset_name, asset_type, algorithm, key_size, purpose, expiry_date, source, file_name, created_at FROM assets WHERE id = ?", (asset_id,)).fetchone()
        if not row:
            return jsonify({"success": False, "error": "Asset not found."}), 404
        
        a = dict(row)
        df = pd.DataFrame([a])
        rename_map = {
            "id": "ID",
            "asset_name": "Asset Name / Common Name",
            "asset_type": "Asset Type",
            "algorithm": "Algorithm",
            "key_size": "Key Size (bits)",
            "purpose": "Purpose",
            "expiry_date": "Expiry Date",
            "source": "Source",
            "file_name": "Source Target / File",
            "created_at": "Discovered / Added Date"
        }
        df.rename(columns={k: v for k, v in rename_map.items() if k in df.columns}, inplace=True)

        safe_name = re.sub(r"[^a-zA-Z0-9_\-\.]", "_", a.get("asset_name") or f"asset_{asset_id}")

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
            out = io.BytesIO()
            with pd.ExcelWriter(out, engine='openpyxl') as writer:
                df.to_excel(writer, index=False, sheet_name='Asset Details')
            out.seek(0)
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
        f    = request.files["file"]
        data = f.read()

        try:
            cert = x509.load_pem_x509_certificate(data)
        except Exception:
            cert = x509.load_der_x509_certificate(data)

        pub = cert.public_key()

        if isinstance(pub, rsa.RSAPublicKey):
            algo, key_size = "RSA", pub.key_size
        elif isinstance(pub, ec.EllipticCurvePublicKey):
            algo, key_size = f"ECC {pub.curve.name}", pub.key_size
        elif isinstance(pub, dsa.DSAPublicKey):
            algo, key_size = "DSA", pub.key_size
        elif isinstance(pub, (ed25519.Ed25519PublicKey, ed448.Ed448PublicKey)):
            algo, key_size = type(pub).__name__.replace("PublicKey", ""), 256
        else:
            algo, key_size = "Unknown", 0

        try:
            cn = cert.subject.get_attributes_for_oid(x509.NameOID.COMMON_NAME)[0].value
        except Exception:
            cn = f.filename

        try:
            issuer = cert.issuer.get_attributes_for_oid(x509.NameOID.COMMON_NAME)[0].value
        except Exception:
            issuer = ""

        now        = datetime.now(timezone.utc)
        not_before = cert.not_valid_before_utc
        not_after  = cert.not_valid_after_utc
        cert_age_days   = max((now - not_before).days, 0)
        expiry_days     = max((not_after - now).days, 0)
        expiry_str      = not_after.strftime("%Y-%m-%d")

        # Map cert algo → ML feature value
        algo_ml_map = {
            "RSA":  f"RSA-{key_size}" if key_size in (2048, 3072, 4096) else "RSA-2048",
            "DSA":  "RSA-2048",
        }
        algo_ml = algo_ml_map.get(algo, algo)  # ECC variants pass through as-is

        # Build ML prediction input from cert metadata
        ml_input = {
            "Current_Cryptographic_Algorithm": algo_ml,
            "Current_Key_Size":                key_size,
            "Crypto_Purpose":                  "TLS",
            "Certificate_Age_Days":            cert_age_days,
            "Certificate_Expiry_Days":         expiry_days,
            "Asset_Type":                      "TLS Certificate",
            "Internet_Facing":                 "Yes",
            "Criticality":                     "High" if key_size < 2048 else "Medium",
            "Business_Impact":                 "High" if key_size < 2048 else "Medium",
            "Data_Sensitivity":                "Confidential",
            "Blast_Radius":                    "High" if expiry_days < 30 else "Medium",
            "Legacy_System":                   "Yes" if key_size < 2048 else "No",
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

        risk_score, risk_category = None, None
        if MODEL_LOADED:
            try:
                risk_score, risk_category = run_prediction(ml_input)
            except Exception as pe:
                print("Cert prediction error:", pe)

        details = {
            "issuer":           issuer,
            "cert_age_days":    cert_age_days,
            "expiry_days_left": expiry_days,
            "signature_algo":   cert.signature_algorithm_oid.dotted_string,
            "not_before":       not_before.strftime("%Y-%m-%d"),
            "not_after":        not_after.strftime("%Y-%m-%d"),
            "serial_number":    hex(cert.serial_number),
        }

        asset = {
            # inventory fields
            "asset_name":    cn,
            "asset_type":    "TLS Certificate",
            "algorithm":     algo,
            "key_size":      key_size,
            "purpose":       "TLS",
            "expiry_date":   expiry_str,
            "source":        "certificate",
            "file_name":     f.filename,
            "risk_score":    risk_score,
            "risk_category": risk_category,
            "details":       details,
            "details_json":  json.dumps(details),
            # display-only metadata
            "issuer":           issuer,
            "cert_age_days":    cert_age_days,
            "expiry_days_left": expiry_days,
            "signature_algo":   cert.signature_algorithm_oid.dotted_string,
        }
        return jsonify({"success": True, "asset": asset})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/upload-csv-inventory", methods=["POST"])
def upload_csv_inventory():
    try:
        f        = request.files["file"]
        filename = f.filename.lower()
        if filename.endswith((".xlsx", ".xls")):
            df = pd.read_excel(f)
        elif filename.endswith(".csv"):
            df = pd.read_csv(f)
        else:
            return jsonify({"success": False, "error": "Unsupported file type. Use .csv, .xlsx, or .xls"}), 400
        df = df.where(pd.notnull(df), None)

        FIELD_MAP = {
            "asset_name":    ["asset_name", "name", "asset"],
            "asset_type":    ["asset_type", "type"],
            "algorithm":     ["algorithm", "current_cryptographic_algorithm", "crypto_algorithm"],
            "key_size":      ["key_size", "current_key_size"],
            "purpose":       ["purpose", "crypto_purpose"],
            "expiry_date":   ["expiry_date", "certificate_expiry", "expiry"],
            "risk_score":    ["risk_score", "quantum_risk_score"],
            "risk_category": ["risk_category"],
        }

        def find_col(df, candidates):
            for c in candidates:
                for col in df.columns:
                    if col.strip().lower() == c.lower():
                        return col
            return None

        assets = []
        for _, row in df.iterrows():
            asset = {"source": "csv", "file_name": f.filename}
            for field, candidates in FIELD_MAP.items():
                col = find_col(df, candidates)
                asset[field] = row[col] if col else None
            # also carry all columns for ML prediction
            asset.update({k: v for k, v in row.to_dict().items()})
            assets.append(asset)

        with get_db() as conn:
            for a in assets:
                risk_score    = a.get("risk_score")
                risk_category = a.get("risk_category")
                if risk_score is None and MODEL_LOADED:
                    try:
                        risk_score, risk_category = run_prediction(a)
                    except Exception:
                        pass
                conn.execute("""
                    INSERT INTO assets (asset_name, asset_type, algorithm, key_size, purpose,
                                        expiry_date, risk_score, risk_category, source, file_name, created_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?)
                """, (
                    a.get("asset_name"), a.get("asset_type"), a.get("algorithm"),
                    a.get("key_size"),   a.get("purpose"),    a.get("expiry_date"),
                    risk_score, risk_category, "csv", f.filename,
                    datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
                ))

        return jsonify({"success": True, "count": len(assets)})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True)
