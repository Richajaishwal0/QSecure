import json
from datetime import datetime, timezone

from crypto_discovery import discover_target
from predictor import compute_quantum_risk, select_single_pqc_replacement
from db_models import (
    classify_expiry_status,
    compute_days_remaining,
    parse_dt_utc,
    to_iso_utc,
    utc_now_iso,
)


def _safe_json_loads(raw, default=None):
    if not raw:
        return default
    if isinstance(raw, (dict, list)):
        return raw
    try:
        return json.loads(raw)
    except Exception:
        return default


def _tls_rank(ver: str) -> int:
    if not ver:
        return 0
    v = ver.upper()
    if "1.3" in v:
        return 4
    if "1.2" in v:
        return 3
    if "1.1" in v:
        return 2
    if "1.0" in v:
        return 1
    return 0


def _is_unreachable_error(err: str) -> bool:
    if not err:
        return False
    low = err.lower()
    return any(k in low for k in (
        "timed out", "timeout", "refused", "unreachable", "name or service not known",
        "getaddrinfo", "dns", "nodename nor servname", "no route", "reset by peer",
        "11001", "10061", "10060", "10054",
    ))


def _normalize_single_pqc(stored_rec: str, algo: str, key_size=None, purpose: str = "TLS", is_signature: bool = False) -> str:
    """
    Ensure a single purpose-specific PQC replacement algorithm (never combined or alternative lists).
    """
    raw = (stored_rec or "").strip()
    if raw and not any(sep in raw.lower() for sep in ("/", ";", " or ", " - ", "no change needed", "validated", "hybrid tls", "hybrid pqc")):
        return raw
    return select_single_pqc_replacement(algo, key_size=key_size, purpose=purpose, is_signature=is_signature)


def build_component_pqc_recommendations(asset: dict) -> list:
    """
    Map each distinct discovered cryptographic component (TLS Key Establishment,
    Certificate Public Key, Certificate Signature, TLS Symmetric Cipher/Hash)
    to exactly one appropriate PQC or quantum-safe replacement.
    """
    details = asset.get("details") if isinstance(asset.get("details"), dict) else {}
    algo = (asset.get("algorithm") or details.get("algorithm") or "").strip()
    key_size = asset.get("key_size") if asset.get("key_size") not in (None, "") else details.get("key_size")
    try:
        ks_num = int(key_size) if key_size not in (None, "", 0, "0") else None
    except (ValueError, TypeError):
        ks_num = None

    tls_ver = asset.get("tls_version") or details.get("tls_version")
    cipher = asset.get("cipher_suite") or details.get("cipher_suite")
    sig_algo = details.get("signature_algo")
    purpose = asset.get("purpose") or "TLS"
    src = (asset.get("source") or "manual").lower()

    mappings = []

    # 1. TLS Key Establishment component (when TLS session observed)
    if tls_ver:
        c_upper = (cipher or "").upper()
        if "ECDHE" in c_upper or "1.3" in str(tls_ver):
            kex_current = f"ECDHE ({tls_ver})"
            kex_algo = "ECDHE"
        elif "DHE" in c_upper:
            kex_current = f"DHE ({tls_ver})"
            kex_algo = "DHE"
        else:
            kex_current = f"{algo} ({ks_num}-bit, {tls_ver})" if (algo and ks_num) else f"{algo or 'TLS'} ({tls_ver})"
            kex_algo = algo or "RSA"
        mappings.append({
            "component": "TLS Key Establishment",
            "current_algorithm": kex_current,
            "purpose": "Key Establishment",
            "recommended_pqc": select_single_pqc_replacement(kex_algo, key_size=ks_num, purpose="Key Establishment"),
        })

    # 2. Public-Key / Asset Algorithm component
    if algo and algo.lower() != "unknown":
        cur_label = f"{algo} ({ks_num}-bit)" if ks_num else algo
        if src in ("discovery", "certificate") and tls_ver:
            # In TLS 1.3 or ECDSA/Ed25519 certs, leaf public key performs endpoint signature authentication
            is_sig_key = any(k in algo.upper() for k in ("ECDSA", "ED25519", "ED448", "DSA")) or "1.3" in str(tls_ver) or "ECDHE" in (cipher or "").upper()
            key_purpose = "Digital Signature" if is_sig_key else "Key Establishment"
            comp_label = "Certificate Public Key"
        else:
            is_sig_key = any(k in purpose.lower() for k in ("sign", "signature", "pki", "identity")) or any(
                k in algo.upper() for k in ("ECDSA", "ED25519", "ED448", "DSA")
            )
            key_purpose = purpose or ("Digital Signature" if is_sig_key else "Key Establishment")
            comp_label = "Certificate Public Key" if src in ("discovery", "certificate") else "Primary Cryptographic Key"

        mappings.append({
            "component": comp_label,
            "current_algorithm": cur_label,
            "purpose": key_purpose,
            "recommended_pqc": select_single_pqc_replacement(
                algo,
                key_size=ks_num,
                purpose=key_purpose,
                is_signature=is_sig_key,
            ),
        })

    # 3. Certificate Signature Algorithm component
    if sig_algo:
        mappings.append({
            "component": "Certificate Signature",
            "current_algorithm": sig_algo,
            "purpose": "Digital Signature",
            "recommended_pqc": select_single_pqc_replacement(sig_algo, purpose="Digital Signature", is_signature=True),
        })

    # 4. TLS Cipher Suite constituent symmetric cipher & hash
    if cipher:
        u = cipher.upper()
        if "AES_256_GCM" in u or "AES256-GCM" in u:
            mappings.append({"component": "TLS Symmetric Cipher", "current_algorithm": "AES-256-GCM", "purpose": "Symmetric Encryption", "recommended_pqc": "AES-256-GCM"})
        elif "AES_128_GCM" in u or "AES128-GCM" in u:
            mappings.append({"component": "TLS Symmetric Cipher", "current_algorithm": "AES-128-GCM", "purpose": "Symmetric Encryption", "recommended_pqc": "AES-256-GCM"})
        elif "CHACHA20_POLY1305" in u or "CHACHA20-POLY1305" in u:
            mappings.append({"component": "TLS Symmetric Cipher", "current_algorithm": "ChaCha20-Poly1305", "purpose": "Symmetric Encryption", "recommended_pqc": "ChaCha20-Poly1305"})
        elif "AES_256_CBC" in u:
            mappings.append({"component": "TLS Symmetric Cipher", "current_algorithm": "AES-256-CBC", "purpose": "Symmetric Encryption", "recommended_pqc": "AES-256-GCM"})
        elif "AES_128_CBC" in u:
            mappings.append({"component": "TLS Symmetric Cipher", "current_algorithm": "AES-128-CBC", "purpose": "Symmetric Encryption", "recommended_pqc": "AES-256-GCM"})

        if "SHA384" in u:
            mappings.append({"component": "TLS Transcript Hash", "current_algorithm": "SHA-384", "purpose": "Cryptographic Hash", "recommended_pqc": "SHA-384"})
        elif "SHA256" in u:
            mappings.append({"component": "TLS Transcript Hash", "current_algorithm": "SHA-256", "purpose": "Cryptographic Hash", "recommended_pqc": "SHA-256"})

    return mappings


def build_asset_recommendation_context(asset: dict) -> dict:
    """
    Reuse existing ML/risk prediction logic (predictor.py) without modifying model behavior,
    returning normalized risk metrics, a single primary PQC target, and separate component mappings.
    """
    details = asset.get("details") if isinstance(asset.get("details"), dict) else {}
    algo = (asset.get("algorithm") or details.get("algorithm") or "Unknown").strip()
    key_size = asset.get("key_size") if asset.get("key_size") not in (None, "") else details.get("key_size")
    try:
        ks_num = int(key_size) if key_size not in (None, "", 0, "0") else None
    except (ValueError, TypeError):
        ks_num = None

    algo_ml = algo
    if algo.upper() == "RSA":
        algo_ml = f"RSA-{ks_num}" if ks_num in (1024, 2048, 3072, 4096) else "RSA-2048"

    expiry_days = asset.get("expiry_days_left")
    cert_age = details.get("cert_age_days") or 0
    src = (asset.get("source") or "manual").lower()
    is_internet = "Yes" if src in ("discovery", "certificate") else "No"

    ml_input = {
        "Current_Cryptographic_Algorithm": algo_ml,
        "Current_Key_Size": ks_num if ks_num else 2048,
        "Crypto_Purpose": asset.get("purpose") or "TLS",
        "Certificate_Age_Days": cert_age,
        "Certificate_Expiry_Days": expiry_days if expiry_days is not None else 90,
        "Asset_Type": asset.get("asset_type") or "TLS Certificate",
        "Internet_Facing": is_internet,
        "Criticality": "High" if (ks_num and ks_num < 2048) or (expiry_days is not None and expiry_days <= 30) else "Medium",
        "Business_Impact": "Medium",
        "Data_Sensitivity": "Confidential",
        "Blast_Radius": "High" if (expiry_days is not None and expiry_days < 30) else "Medium",
        "Legacy_System": "Yes" if (ks_num and ks_num < 2048) else "No",
        "Environment": "Production",
    }

    try:
        c_score, c_cat, c_pqc, c_pri, c_dur = compute_quantum_risk(ml_input)
    except Exception:
        c_score, c_cat, c_pqc, c_pri, c_dur = 50.0, "Medium", "ML-KEM-768", "Medium", "1 - 3 Months"

    score = asset.get("risk_score") if asset.get("risk_score") is not None else c_score
    cat = asset.get("risk_category") or c_cat
    priority = asset.get("migration_priority") or c_pri
    duration = asset.get("migration_duration") or c_dur

    raw_pqc = asset.get("pqc_recommendation") or details.get("pqc_recommendation") or c_pqc
    pqc_rec = _normalize_single_pqc(raw_pqc, algo, key_size=ks_num, purpose=asset.get("purpose") or "TLS")
    component_recs = build_component_pqc_recommendations(asset)

    return {
        "risk_score": score,
        "risk_category": cat,
        "pqc_recommendation": pqc_rec,
        "migration_priority": priority,
        "migration_duration": duration,
        "component_recommendations": component_recs,
    }


def enrich_asset_dict(asset: dict, conn=None) -> dict:
    """Add dynamically computed expiry fields, monitoring config, latest change info, and ML recommendation context."""
    a = dict(asset)
    details = _safe_json_loads(a.get("details_json"), {})
    threshold = int(a.get("alert_threshold_days") or 30)
    not_after_ref = details.get("not_after_iso") or a.get("expiry_date") or details.get("not_after")
    expiry_info = classify_expiry_status(not_after_ref, threshold_days=threshold)

    a["details"] = details
    a["expiry_days_left"] = expiry_info["days_remaining"]
    a["expiry_status"] = expiry_info["status"]
    a["expiry_label"] = expiry_info["label"]
    a["alert_triggered"] = expiry_info["alert_triggered"]
    a["monitored"] = bool(a.get("monitored"))
    a["alert_threshold_days"] = threshold

    rec_ctx = build_asset_recommendation_context(a)
    a.update(rec_ctx)

    if conn is not None:
        last_change = conn.execute(
            "SELECT * FROM change_events WHERE asset_id = ? ORDER BY id DESC LIMIT 1",
            (a["id"],),
        ).fetchone()
        a["last_change"] = dict(last_change) if last_change else None
        snap_cnt = conn.execute(
            "SELECT COUNT(*) FROM scan_snapshots WHERE asset_id = ?",
            (a["id"],),
        ).fetchone()
        a["scan_count"] = snap_cnt[0] if snap_cnt else 0
    return a


def _insert_scan_snapshot(conn, asset_id: int, target: str, scanned_at: str, scan_status: str,
                          error_message: str = None, resolved_ips: list = None, reverse_dns: str = None,
                          port: int = 443, https_available: bool = False, tls_version: str = None,
                          cipher_suite: str = None, cert_meta: dict = None, chain: list = None,
                          provenance: dict = None, raw_details: dict = None) -> int:
    cert_meta = cert_meta or {}
    not_after_val = cert_meta.get("not_after_iso") or cert_meta.get("not_after")
    ref_dt = parse_dt_utc(scanned_at)
    days_at_scan = compute_days_remaining(not_after_val, reference_dt=ref_dt) if not_after_val else None

    cur = conn.execute("""
        INSERT INTO scan_snapshots (
            asset_id, target, scanned_at, scan_status, error_message,
            resolved_ips_json, reverse_dns, port, https_available,
            tls_version, cipher_suite, cert_fingerprint, serial_number,
            common_name, subject, issuer, not_before, not_after,
            days_remaining_at_scan, algorithm, key_size, signature_algorithm,
            chain_json, provenance_json, raw_details_json
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    """, (
        asset_id,
        target,
        scanned_at,
        scan_status,
        error_message,
        json.dumps(resolved_ips or []),
        reverse_dns,
        port,
        1 if https_available else 0,
        tls_version,
        cipher_suite,
        cert_meta.get("fingerprint_sha256"),
        cert_meta.get("serial_number"),
        cert_meta.get("common_name"),
        cert_meta.get("subject"),
        cert_meta.get("issuer"),
        cert_meta.get("not_before_iso") or to_iso_utc(cert_meta.get("not_before")),
        not_after_val,
        days_at_scan,
        cert_meta.get("algorithm"),
        cert_meta.get("key_size"),
        cert_meta.get("signature_algo"),
        json.dumps(chain) if chain else None,
        json.dumps(provenance) if provenance else None,
        json.dumps(raw_details) if raw_details else None,
    ))
    return cur.lastrowid


def _upsert_certificate_record(conn, asset_id: int, cert_meta: dict, chain: list,
                               source_origin: str, seen_at: str):
    if not cert_meta:
        return
    fp = cert_meta.get("fingerprint_sha256")
    serial = cert_meta.get("serial_number")
    if not fp and not serial:
        return

    # Mark older certificates for this asset as non-current when a different fingerprint/serial is seen
    if fp:
        conn.execute(
            "UPDATE certificates SET is_current = 0 WHERE asset_id = ? AND (fingerprint_sha256 IS NULL OR fingerprint_sha256 != ?)",
            (asset_id, fp),
        )
        existing = conn.execute(
            "SELECT id FROM certificates WHERE asset_id = ? AND fingerprint_sha256 = ? LIMIT 1",
            (asset_id, fp),
        ).fetchone()
    else:
        conn.execute(
            "UPDATE certificates SET is_current = 0 WHERE asset_id = ? AND (serial_number IS NULL OR serial_number != ?)",
            (asset_id, serial),
        )
        existing = conn.execute(
            "SELECT id FROM certificates WHERE asset_id = ? AND serial_number = ? LIMIT 1",
            (asset_id, serial),
        ).fetchone()

    if existing:
        conn.execute("""
            UPDATE certificates
               SET is_current = 1,
                   last_seen_at = ?,
                   chain_json = COALESCE(?, chain_json)
             WHERE id = ?
        """, (seen_at, json.dumps(chain) if chain else None, existing[0]))
    else:
        conn.execute("""
            INSERT INTO certificates (
                asset_id, fingerprint_sha256, fingerprint_sha1, serial_number,
                subject, common_name, issuer, issuer_dn, san_json,
                not_before, not_after, public_key_algorithm, public_key_size,
                signature_algorithm, signature_algo_oid, chain_json, source_origin,
                first_seen_at, last_seen_at, is_current
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)
        """, (
            asset_id,
            fp,
            cert_meta.get("fingerprint_sha1"),
            serial,
            cert_meta.get("subject"),
            cert_meta.get("common_name"),
            cert_meta.get("issuer"),
            cert_meta.get("issuer_dn"),
            json.dumps(cert_meta.get("san")) if cert_meta.get("san") else None,
            cert_meta.get("not_before_iso") or to_iso_utc(cert_meta.get("not_before")),
            cert_meta.get("not_after_iso") or to_iso_utc(cert_meta.get("not_after")),
            cert_meta.get("algorithm"),
            cert_meta.get("key_size"),
            cert_meta.get("signature_algo"),
            cert_meta.get("signature_algo_oid"),
            json.dumps(chain) if chain else None,
            source_origin,
            seen_at,
            seen_at,
        ))


def detect_and_record_changes(conn, asset_id: int, new_snap_id: int, prev_snap: dict, prev_ok_snap: dict) -> list:
    """
    Compare new_snap against prev_snap (and prev_ok_snap if prev_snap failed) and
    persist non-duplicate change events.
    """
    new_snap = dict(conn.execute("SELECT * FROM scan_snapshots WHERE id = ?", (new_snap_id,)).fetchone())
    detected_at = new_snap["scanned_at"]
    changes = []

    def add_change(category: str, field_name: str, prev_val, curr_val, severity: str, summary: str):
        # Avoid duplicate category within same snapshot
        exists = conn.execute(
            "SELECT 1 FROM change_events WHERE snapshot_id = ? AND change_category = ? LIMIT 1",
            (new_snap_id, category),
        ).fetchone()
        if exists:
            return
        prev_id = prev_snap["id"] if prev_snap else None
        cur = conn.execute("""
            INSERT INTO change_events (
                asset_id, snapshot_id, previous_snapshot_id, detected_at,
                change_category, field_name, previous_value, current_value,
                severity, summary
            ) VALUES (?,?,?,?,?,?,?,?,?,?)
        """, (
            asset_id,
            new_snap_id,
            prev_id,
            detected_at,
            category,
            field_name,
            None if prev_val is None else str(prev_val),
            None if curr_val is None else str(curr_val),
            severity,
            summary,
        ))
        changes.append({
            "id": cur.lastrowid,
            "asset_id": asset_id,
            "snapshot_id": new_snap_id,
            "previous_snapshot_id": prev_id,
            "detected_at": detected_at,
            "change_category": category,
            "field_name": field_name,
            "previous_value": None if prev_val is None else str(prev_val),
            "current_value": None if curr_val is None else str(curr_val),
            "severity": severity,
            "summary": summary,
        })

    if not prev_snap:
        return changes

    # 1. Availability / Scan status transitions
    if new_snap["scan_status"] == "failed":
        err = new_snap.get("error_message") or "Scan failed"
        cat = "endpoint_unreachable" if _is_unreachable_error(err) else "scan_failed"
        sev = "high" if prev_snap["scan_status"] != "failed" else "medium"
        add_change(
            cat,
            "scan_status",
            prev_snap["scan_status"],
            f"failed ({err})",
            sev,
            f"Endpoint scan failed: {err}. Last successful cryptographic record retained.",
        )
        return changes

    if prev_snap["scan_status"] == "failed" and new_snap["scan_status"] in ("success", "partial"):
        add_change(
            "endpoint_recovered",
            "scan_status",
            "failed",
            new_snap["scan_status"],
            "info",
            "Endpoint became reachable again and TLS inspection succeeded.",
        )

    # Use last successful snapshot for cryptographic attribute comparison
    base = prev_ok_snap or prev_snap
    if not base or base["scan_status"] == "failed":
        return changes

    prev_fp = base.get("cert_fingerprint") or base.get("serial_number")
    curr_fp = new_snap.get("cert_fingerprint") or new_snap.get("serial_number")

    # 2. Certificate presence / replacement / renewal
    if not prev_fp and curr_fp:
        add_change(
            "new_certificate",
            "cert_fingerprint",
            None,
            curr_fp,
            "info",
            f"New certificate discovered (CN: {new_snap.get('common_name') or 'N/A'}, Issuer: {new_snap.get('issuer') or 'N/A'}).",
        )
    elif prev_fp and not curr_fp and new_snap["scan_status"] in ("success", "partial"):
        add_change(
            "certificate_removed",
            "cert_fingerprint",
            prev_fp,
            None,
            "high",
            "Previously observed certificate was no longer presented during TLS handshake.",
        )
    elif prev_fp and curr_fp and prev_fp != curr_fp:
        same_subject = (base.get("common_name") or "").lower() == (new_snap.get("common_name") or "").lower()
        same_issuer = (base.get("issuer") or "").lower() == (new_snap.get("issuer") or "").lower()
        prev_exp = parse_dt_utc(base.get("not_after"))
        curr_exp = parse_dt_utc(new_snap.get("not_after"))
        extended = bool(prev_exp and curr_exp and curr_exp > prev_exp)

        if same_subject and same_issuer and extended:
            add_change(
                "certificate_renewed",
                "cert_fingerprint",
                prev_fp,
                curr_fp,
                "info",
                f"Certificate renewed: fingerprint updated and validity extended to {new_snap.get('not_after')}.",
            )
        else:
            add_change(
                "certificate_replaced",
                "cert_fingerprint",
                prev_fp,
                curr_fp,
                "medium",
                "Certificate replaced: a different certificate fingerprint was observed (not inherently a security vulnerability).",
            )

    # 3. Granular certificate & TLS field changes
    if base.get("issuer") and new_snap.get("issuer") and base["issuer"] != new_snap["issuer"]:
        add_change(
            "issuer_changed",
            "issuer",
            base["issuer"],
            new_snap["issuer"],
            "medium",
            f"Certificate issuer changed from '{base['issuer']}' to '{new_snap['issuer']}'.",
        )

    if base.get("not_after") and new_snap.get("not_after") and base["not_after"][:10] != new_snap["not_after"][:10]:
        p_dt = parse_dt_utc(base["not_after"])
        c_dt = parse_dt_utc(new_snap["not_after"])
        sev = "info" if (p_dt and c_dt and c_dt > p_dt) else "medium"
        add_change(
            "expiry_changed",
            "not_after",
            base["not_after"][:10],
            new_snap["not_after"][:10],
            sev,
            f"Certificate expiry date changed from {base['not_after'][:10]} to {new_snap['not_after'][:10]}.",
        )

    if base.get("algorithm") and new_snap.get("algorithm") and base["algorithm"] != new_snap["algorithm"]:
        add_change(
            "algorithm_changed",
            "algorithm",
            base["algorithm"],
            new_snap["algorithm"],
            "medium",
            f"Public-key algorithm changed from {base['algorithm']} to {new_snap['algorithm']}.",
        )

    if base.get("key_size") and new_snap.get("key_size") and int(base["key_size"]) != int(new_snap["key_size"]):
        old_ks = int(base["key_size"])
        new_ks = int(new_snap["key_size"])
        same_family = (base.get("algorithm") or "").split()[0] == (new_snap.get("algorithm") or "").split()[0]
        sev = "high" if (same_family and new_ks < old_ks) else "info"
        add_change(
            "key_size_changed",
            "key_size",
            f"{old_ks} bit",
            f"{new_ks} bit",
            sev,
            f"Public-key size changed from {old_ks} bits to {new_ks} bits.",
        )

    if base.get("signature_algorithm") and new_snap.get("signature_algorithm") and base["signature_algorithm"] != new_snap["signature_algorithm"]:
        new_sig_u = new_snap["signature_algorithm"].upper()
        sev = "high" if ("SHA1" in new_sig_u or "MD5" in new_sig_u) else "info"
        add_change(
            "signature_algorithm_changed",
            "signature_algorithm",
            base["signature_algorithm"],
            new_snap["signature_algorithm"],
            sev,
            f"Signature algorithm changed from {base['signature_algorithm']} to {new_snap['signature_algorithm']}.",
        )

    if base.get("tls_version") and new_snap.get("tls_version") and base["tls_version"] != new_snap["tls_version"]:
        downgraded = _tls_rank(new_snap["tls_version"]) < _tls_rank(base["tls_version"])
        add_change(
            "tls_version_changed",
            "tls_version",
            base["tls_version"],
            new_snap["tls_version"],
            "high" if downgraded else "info",
            f"Negotiated TLS version {'downgraded' if downgraded else 'updated'} from {base['tls_version']} to {new_snap['tls_version']}.",
        )

    if base.get("cipher_suite") and new_snap.get("cipher_suite") and base["cipher_suite"] != new_snap["cipher_suite"]:
        add_change(
            "cipher_suite_changed",
            "cipher_suite",
            base["cipher_suite"],
            new_snap["cipher_suite"],
            "info",
            f"Negotiated cipher suite changed from {base['cipher_suite']} to {new_snap['cipher_suite']}.",
        )

    return changes


def persist_discovery_scan(conn, discovery_result: dict, enable_monitoring: bool = False,
                           threshold_days: int = 30, target_asset_id: int = None) -> dict:
    """
    Persist a discovery_result into `assets`, `certificates`, `scan_snapshots`,
    `monitoring_configs`, and `change_events`.
    Handles deduplication, multi-certificate endpoints, and failed scan retention.
    """
    target = discovery_result["target"]
    port = discovery_result.get("port") or 443
    scanned_at = discovery_result.get("scanned_at") or utc_now_iso()
    scan_status = discovery_result.get("scan_status") or "failed"
    errors = discovery_result.get("errors") or []
    error_text = "; ".join(errors) if errors else None
    resolved_ips = discovery_result.get("resolved_ips") or []
    reverse_dns = discovery_result.get("reverse_dns")

    # Case A: Scan failed (DNS or TLS failure)
    if scan_status == "failed" or not discovery_result.get("endpoints"):
        existing_rows = []
        if target_asset_id:
            row = conn.execute("SELECT * FROM assets WHERE id = ?", (target_asset_id,)).fetchone()
            if row:
                existing_rows = [dict(row)]
        else:
            existing_rows = [
                dict(r) for r in conn.execute(
                    "SELECT * FROM assets WHERE source = 'discovery' AND domain = ? AND COALESCE(port, 443) = ?",
                    (target, port),
                ).fetchall()
            ]

        updated_assets = []
        all_changes = []
        for ex in existing_rows:
            aid = ex["id"]
            prev_snap_row = conn.execute(
                "SELECT * FROM scan_snapshots WHERE asset_id = ? ORDER BY id DESC LIMIT 1",
                (aid,),
            ).fetchone()
            prev_ok_row = conn.execute(
                "SELECT * FROM scan_snapshots WHERE asset_id = ? AND scan_status IN ('success', 'partial') ORDER BY id DESC LIMIT 1",
                (aid,),
            ).fetchone()

            snap_id = _insert_scan_snapshot(
                conn, aid, target, scanned_at, "failed",
                error_message=error_text or "Discovery scan failed",
                resolved_ips=resolved_ips, reverse_dns=reverse_dns, port=port,
                https_available=False,
            )
            changes = detect_and_record_changes(
                conn, aid, snap_id,
                dict(prev_snap_row) if prev_snap_row else None,
                dict(prev_ok_row) if prev_ok_row else None,
            )
            all_changes.extend(changes)

            # Retain last successful crypto attributes; update scan status/timestamp only
            conn.execute("""
                UPDATE assets
                   SET last_scanned_at = ?,
                       last_scan_status = 'failed',
                       last_scan_error = ?,
                       updated_at = ?
                 WHERE id = ?
            """, (scanned_at, error_text, scanned_at, aid))

            if ex.get("monitored"):
                conn.execute(
                    "UPDATE monitoring_configs SET last_checked_at = ?, updated_at = ? WHERE asset_id = ?",
                    (scanned_at, scanned_at, aid),
                )
            updated_assets.append(enrich_asset_dict(
                dict(conn.execute("SELECT * FROM assets WHERE id = ?", (aid,)).fetchone()),
                conn=conn,
            ))

        return {
            "scan_status": "failed",
            "assets": updated_assets,
            "changes": all_changes,
            "deduplicated": False,
            "retained_last_successful": len(updated_assets) > 0,
            "error": error_text,
        }

    # Case B: Success or Partial with >=1 endpoint
    saved_assets = []
    all_changes = []
    deduplicated_any = False

    for ep in discovery_result["endpoints"]:
        ap = ep["asset_payload"]
        cert_meta = ep.get("cert")
        chain = cert_meta.get("certificate_chain") if cert_meta else []
        provenance = ep.get("provenance")
        fp = ap.get("cert_fingerprint")
        serial = ap.get("serial_number")
        algo = ap.get("algorithm")
        asset_name = ap.get("asset_name")

        existing = None
        if target_asset_id and len(discovery_result["endpoints"]) == 1:
            row = conn.execute("SELECT * FROM assets WHERE id = ?", (target_asset_id,)).fetchone()
            existing = dict(row) if row else None

        if not existing and fp:
            # 1. Exact fingerprint match on same domain & port -> deduplicate repeated scan
            row = conn.execute("""
                SELECT * FROM assets
                 WHERE source = 'discovery' AND domain = ? AND COALESCE(port, 443) = ? AND cert_fingerprint = ?
                 ORDER BY id DESC LIMIT 1
            """, (target, port, fp)).fetchone()
            existing = dict(row) if row else None

        if not existing and fp:
            # 2. Same domain, port, and asset_name (CN) or same resolved_ip & algorithm -> renewal/replacement of same endpoint cert
            row = conn.execute("""
                SELECT * FROM assets
                 WHERE source = 'discovery' AND domain = ? AND COALESCE(port, 443) = ?
                   AND (
                       (asset_name = ? AND algorithm = ?)
                       OR (resolved_ip = ? AND algorithm = ?)
                       OR cert_fingerprint IS NULL
                   )
                 ORDER BY id DESC LIMIT 1
            """, (target, port, asset_name, algo, ap.get("resolved_ip"), algo)).fetchone()
            existing = dict(row) if row else None

        if existing:
            aid = existing["id"]
            if existing.get("cert_fingerprint") == fp and fp is not None:
                deduplicated_any = True

            prev_snap_row = conn.execute(
                "SELECT * FROM scan_snapshots WHERE asset_id = ? ORDER BY id DESC LIMIT 1",
                (aid,),
            ).fetchone()
            prev_ok_row = conn.execute(
                "SELECT * FROM scan_snapshots WHERE asset_id = ? AND scan_status IN ('success', 'partial') ORDER BY id DESC LIMIT 1",
                (aid,),
            ).fetchone()

            conn.execute("""
                UPDATE assets
                   SET asset_name = ?,
                       asset_type = ?,
                       algorithm = ?,
                       key_size = ?,
                       purpose = ?,
                       expiry_date = ?,
                       risk_score = ?,
                       risk_category = ?,
                       migration_priority = ?,
                       migration_duration = ?,
                       pqc_recommendation = ?,
                       resolved_ip = ?,
                       port = ?,
                       cert_fingerprint = ?,
                       serial_number = ?,
                       tls_version = ?,
                       cipher_suite = ?,
                       details_json = ?,
                       last_scanned_at = ?,
                       last_scan_status = ?,
                       last_scan_error = ?,
                       updated_at = ?
                 WHERE id = ?
            """, (
                ap["asset_name"], ap["asset_type"], ap["algorithm"], ap["key_size"],
                ap["purpose"], ap["expiry_date"], ap["risk_score"], ap["risk_category"],
                ap["migration_priority"], ap["migration_duration"], ap["pqc_recommendation"],
                ap["resolved_ip"], port, fp, serial, ap["tls_version"], ap["cipher_suite"],
                json.dumps(ap["details"]), scanned_at, scan_status, error_text, scanned_at, aid,
            ))

            if enable_monitoring:
                set_asset_monitoring(conn, aid, enabled=True, threshold_days=threshold_days)

            _upsert_certificate_record(conn, aid, cert_meta, chain, "tls_handshake", scanned_at)
            snap_id = _insert_scan_snapshot(
                conn, aid, target, scanned_at, scan_status,
                error_message=error_text,
                resolved_ips=resolved_ips, reverse_dns=reverse_dns, port=port,
                https_available=ep["https_available"],
                tls_version=ap["tls_version"], cipher_suite=ap["cipher_suite"],
                cert_meta=cert_meta, chain=chain, provenance=provenance, raw_details=ap["details"],
            )
            changes = detect_and_record_changes(
                conn, aid, snap_id,
                dict(prev_snap_row) if prev_snap_row else None,
                dict(prev_ok_row) if prev_ok_row else None,
            )
            all_changes.extend(changes)
        else:
            cur = conn.execute("""
                INSERT INTO assets (
                    asset_name, asset_type, algorithm, key_size, purpose, expiry_date,
                    risk_score, risk_category, migration_priority, migration_duration,
                    pqc_recommendation, source, file_name, details_json, created_at,
                    domain, resolved_ip, port, cert_fingerprint, serial_number,
                    tls_version, cipher_suite, last_scanned_at, last_scan_status,
                    last_scan_error, monitored, alert_threshold_days, updated_at
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """, (
                ap["asset_name"], ap["asset_type"], ap["algorithm"], ap["key_size"],
                ap["purpose"], ap["expiry_date"], ap["risk_score"], ap["risk_category"],
                ap["migration_priority"], ap["migration_duration"], ap["pqc_recommendation"],
                "discovery", ap["file_name"], json.dumps(ap["details"]), scanned_at,
                target, ap["resolved_ip"], port, fp, serial,
                ap["tls_version"], ap["cipher_suite"], scanned_at, scan_status,
                error_text, 1 if enable_monitoring else 0, int(threshold_days), scanned_at,
            ))
            aid = cur.lastrowid

            if enable_monitoring:
                set_asset_monitoring(conn, aid, enabled=True, threshold_days=threshold_days)

            _upsert_certificate_record(conn, aid, cert_meta, chain, "tls_handshake", scanned_at)
            _insert_scan_snapshot(
                conn, aid, target, scanned_at, scan_status,
                error_message=error_text,
                resolved_ips=resolved_ips, reverse_dns=reverse_dns, port=port,
                https_available=ep["https_available"],
                tls_version=ap["tls_version"], cipher_suite=ap["cipher_suite"],
                cert_meta=cert_meta, chain=chain, provenance=provenance, raw_details=ap["details"],
            )

        if existing and existing.get("monitored"):
            conn.execute(
                "UPDATE monitoring_configs SET last_checked_at = ?, updated_at = ? WHERE asset_id = ?",
                (scanned_at, scanned_at, aid),
            )

        saved_row = conn.execute("SELECT * FROM assets WHERE id = ?", (aid,)).fetchone()
        saved_assets.append(enrich_asset_dict(dict(saved_row), conn=conn))

    return {
        "scan_status": scan_status,
        "assets": saved_assets,
        "changes": all_changes,
        "deduplicated": deduplicated_any,
        "retained_last_successful": False,
        "error": error_text,
    }


def set_asset_monitoring(conn, asset_id: int, enabled: bool, threshold_days: int = None):
    now_iso = utc_now_iso()
    row = conn.execute("SELECT alert_threshold_days FROM assets WHERE id = ?", (asset_id,)).fetchone()
    if not row:
        raise ValueError(f"Asset {asset_id} not found.")

    eff_threshold = int(threshold_days) if threshold_days is not None else int(row["alert_threshold_days"] or 30)
    eff_threshold = max(1, min(3650, eff_threshold))

    conn.execute("""
        UPDATE assets
           SET monitored = ?,
               alert_threshold_days = ?,
               updated_at = ?
         WHERE id = ?
    """, (1 if enabled else 0, eff_threshold, now_iso, asset_id))

    existing_cfg = conn.execute("SELECT id FROM monitoring_configs WHERE asset_id = ?", (asset_id,)).fetchone()
    if existing_cfg:
        conn.execute("""
            UPDATE monitoring_configs
               SET enabled = ?,
                   expiry_threshold_days = ?,
                   updated_at = ?
             WHERE asset_id = ?
        """, (1 if enabled else 0, eff_threshold, now_iso, asset_id))
    else:
        conn.execute("""
            INSERT INTO monitoring_configs (asset_id, enabled, expiry_threshold_days, created_at, updated_at)
            VALUES (?,?,?,?,?)
        """, (asset_id, 1 if enabled else 0, eff_threshold, now_iso, now_iso))


def rescan_asset(conn, asset_id: int, timeout: float = 4.0) -> dict:
    """Rescan a specific asset and detect lifecycle/TLS/certificate changes."""
    row = conn.execute("SELECT * FROM assets WHERE id = ?", (asset_id,)).fetchone()
    if not row:
        raise ValueError(f"Asset {asset_id} not found.")
    asset = dict(row)

    target_host = asset.get("domain") or (asset.get("file_name") if asset.get("source") == "discovery" else None)
    if not target_host:
        raise ValueError("This asset has no domain or network target for automated TLS rescanning.")

    port = int(asset.get("port") or 443)
    disc = discover_target(target_host, port_override=port, probe_all_ips=False, timeout=timeout)
    return persist_discovery_scan(
        conn,
        disc,
        enable_monitoring=bool(asset.get("monitored")),
        threshold_days=int(asset.get("alert_threshold_days") or 30),
        target_asset_id=asset_id,
    )


def compare_snapshots(snap_prev: dict, snap_curr: dict) -> dict:
    """Produce a field-by-field comparison between two scan snapshots."""
    fields = [
        ("scan_status", "Scan Status"),
        ("tls_version", "TLS Version"),
        ("cipher_suite", "Cipher Suite"),
        ("common_name", "Common Name"),
        ("issuer", "Issuer"),
        ("algorithm", "Public-Key Algorithm"),
        ("key_size", "Key Size (bits)"),
        ("signature_algorithm", "Signature Algorithm"),
        ("not_before", "Valid From"),
        ("not_after", "Valid Until"),
        ("serial_number", "Serial Number"),
        ("cert_fingerprint", "SHA-256 Fingerprint"),
        ("resolved_ips_json", "Resolved IPs"),
    ]

    diffs = []
    changed_count = 0
    for key, label in fields:
        v1 = snap_prev.get(key) if snap_prev else None
        v2 = snap_curr.get(key) if snap_curr else None
        if key == "resolved_ips_json":
            v1 = ", ".join(_safe_json_loads(v1, []) or []) or None
            v2 = ", ".join(_safe_json_loads(v2, []) or []) or None
        is_changed = (v1 != v2)
        if is_changed:
            changed_count += 1
        diffs.append({
            "field": key,
            "label": label,
            "previous": v1,
            "current": v2,
            "changed": is_changed,
        })

    return {
        "previous_snapshot": snap_prev,
        "current_snapshot": snap_curr,
        "changed_fields_count": changed_count,
        "diffs": diffs,
    }


def get_monitoring_dashboard(conn, status_filter: str = "", q: str = "") -> dict:
    """Compute summary stats, monitored assets, and recent change events."""
    rows = [dict(r) for r in conn.execute("SELECT * FROM assets WHERE monitored = 1 ORDER BY id DESC").fetchall()]
    enriched = [enrich_asset_dict(r, conn=conn) for r in rows]

    stats = {
        "total_monitored": len(enriched),
        "healthy": 0,
        "expiring_soon": 0,
        "expired": 0,
        "threshold_alerts": 0,
        "failed_scans": 0,
        "recent_changes": 0,
    }

    for a in enriched:
        st = a.get("expiry_status")
        if st == "expired":
            stats["expired"] += 1
        elif st in ("expiring_7", "expiring_30", "expiring_60", "expiring_90"):
            stats["expiring_soon"] += 1
        elif st == "healthy":
            stats["healthy"] += 1

        if a.get("alert_triggered"):
            stats["threshold_alerts"] += 1
        if a.get("last_scan_status") == "failed":
            stats["failed_scans"] += 1

    recent_changes = [
        dict(r) for r in conn.execute("""
            SELECT ce.*, a.asset_name, a.domain, a.port
              FROM change_events ce
              JOIN assets a ON a.id = ce.asset_id
             ORDER BY ce.id DESC
             LIMIT 50
        """).fetchall()
    ]
    stats["recent_changes"] = conn.execute("SELECT COUNT(*) FROM change_events").fetchone()[0]

    filtered = enriched
    if q:
        ql = q.lower()
        filtered = [
            a for a in filtered
            if ql in (a.get("asset_name") or "").lower()
            or ql in (a.get("domain") or "").lower()
            or ql in (a.get("algorithm") or "").lower()
            or ql in (a.get("tls_version") or "").lower()
        ]

    if status_filter:
        if status_filter == "expired":
            filtered = [a for a in filtered if a.get("expiry_status") == "expired"]
        elif status_filter == "expiring_soon":
            filtered = [a for a in filtered if a.get("expiry_status") in ("expiring_7", "expiring_30", "expiring_60", "expiring_90")]
        elif status_filter == "threshold_alerts":
            filtered = [a for a in filtered if a.get("alert_triggered")]
        elif status_filter == "expiring_7":
            filtered = [a for a in filtered if a.get("expiry_days_left") is not None and 0 <= a["expiry_days_left"] <= 7]
        elif status_filter == "expiring_30":
            filtered = [a for a in filtered if a.get("expiry_days_left") is not None and 0 <= a["expiry_days_left"] <= 30]
        elif status_filter == "expiring_60":
            filtered = [a for a in filtered if a.get("expiry_days_left") is not None and 0 <= a["expiry_days_left"] <= 60]
        elif status_filter == "expiring_90":
            filtered = [a for a in filtered if a.get("expiry_days_left") is not None and 0 <= a["expiry_days_left"] <= 90]
        elif status_filter == "healthy":
            filtered = [a for a in filtered if a.get("expiry_status") == "healthy"]
        elif status_filter == "failed":
            filtered = [a for a in filtered if a.get("last_scan_status") == "failed"]

    return {
        "stats": stats,
        "assets": filtered,
        "recent_changes": recent_changes,
    }
