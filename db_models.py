import json
import os
import sqlite3
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "inventory.db")


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format ending with Z."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_dt_utc(value: str):
    """Parse date or ISO datetime string into a timezone-aware UTC datetime, or None."""
    if not value or not isinstance(value, str):
        return None
    s = value.strip()
    if not s:
        return None
    try:
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        if "T" in s or " " in s:
            dt = datetime.fromisoformat(s)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        # Date-only string YYYY-MM-DD
        dt = datetime.strptime(s[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def to_iso_utc(value: str):
    """Normalize a stored timestamp/date to ISO-8601 UTC string if parseable."""
    dt = parse_dt_utc(value)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def compute_days_remaining(expiry_str: str, reference_dt: datetime = None):
    """
    Dynamically compute signed days remaining until expiry_str from reference_dt (default: now UTC).
    Returns None if expiry_str is empty or unparseable.
    Negative values indicate days elapsed since expiration.
    """
    if not expiry_str or not isinstance(expiry_str, str):
        return None
    s = expiry_str.strip()
    if not s:
        return None

    ref = reference_dt or datetime.now(timezone.utc)
    if ref.tzinfo is None:
        ref = ref.replace(tzinfo=timezone.utc)

    exp_dt = parse_dt_utc(s)
    if not exp_dt:
        return None

    # Compare calendar dates in UTC when date-only or full timestamp
    # Using exact date difference when both dates matter, or timedelta seconds for exact timestamp
    if "T" in s or ":" in s:
        delta_days = (exp_dt.date() - ref.date()).days
        # If same day but already past expiry time, mark -1 or 0; if expired by timestamp on same day:
        if delta_days == 0 and exp_dt < ref:
            return -1
        return delta_days
    return (exp_dt.date() - ref.date()).days


def classify_expiry_status(expiry_str: str, threshold_days: int = 30, reference_dt: datetime = None) -> dict:
    """
    Compute dynamic expiry status details from expiry_str and threshold_days.
    """
    days = compute_days_remaining(expiry_str, reference_dt=reference_dt)
    if days is None:
        return {
            "days_remaining": None,
            "status": "unknown",
            "label": "No Expiry Date",
            "alert_triggered": False,
        }
    if days < 0:
        return {
            "days_remaining": days,
            "status": "expired",
            "label": f"Expired ({abs(days)}d ago)",
            "alert_triggered": True,
        }
    if days <= 7:
        return {
            "days_remaining": days,
            "status": "expiring_7",
            "label": f"Expires in {days}d" if days > 0 else "Expires today",
            "alert_triggered": days <= threshold_days,
        }
    if days <= 30:
        return {
            "days_remaining": days,
            "status": "expiring_30",
            "label": f"Expires in {days}d",
            "alert_triggered": days <= threshold_days,
        }
    if days <= 60:
        return {
            "days_remaining": days,
            "status": "expiring_60",
            "label": f"Expires in {days}d",
            "alert_triggered": days <= threshold_days,
        }
    if days <= 90:
        return {
            "days_remaining": days,
            "status": "expiring_90",
            "label": f"Expires in {days}d",
            "alert_triggered": days <= threshold_days,
        }
    return {
        "days_remaining": days,
        "status": "healthy",
        "label": f"Healthy ({days}d left)",
        "alert_triggered": days <= threshold_days,
    }


def get_db_connection(db_path: str = DEFAULT_DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_database(db_path: str = DEFAULT_DB_PATH, clear: bool = False):
    conn = get_db_connection(db_path)
    try:
        with conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS assets (
                    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset_name          TEXT,
                    asset_type          TEXT,
                    algorithm           TEXT,
                    key_size            INTEGER,
                    purpose             TEXT,
                    expiry_date         TEXT,
                    risk_score          REAL,
                    risk_category       TEXT,
                    migration_priority  TEXT,
                    migration_duration  TEXT,
                    source              TEXT,
                    file_name           TEXT,
                    details_json        TEXT,
                    created_at          TEXT
                )
            """)

            existing_cols = {row[1] for row in conn.execute("PRAGMA table_info(assets)").fetchall()}
            migrations = [
                ("file_name", "TEXT"),
                ("details_json", "TEXT"),
                ("migration_priority", "TEXT"),
                ("migration_duration", "TEXT"),
                ("domain", "TEXT"),
                ("resolved_ip", "TEXT"),
                ("port", "INTEGER DEFAULT 443"),
                ("cert_fingerprint", "TEXT"),
                ("serial_number", "TEXT"),
                ("tls_version", "TEXT"),
                ("cipher_suite", "TEXT"),
                ("pqc_recommendation", "TEXT"),
                ("last_scanned_at", "TEXT"),
                ("last_scan_status", "TEXT"),
                ("last_scan_error", "TEXT"),
                ("monitored", "INTEGER DEFAULT 0"),
                ("alert_threshold_days", "INTEGER DEFAULT 30"),
                ("updated_at", "TEXT"),
            ]
            for col_name, col_type in migrations:
                if col_name not in existing_cols:
                    conn.execute(f"ALTER TABLE assets ADD COLUMN {col_name} {col_type}")

            conn.execute("""
                CREATE TABLE IF NOT EXISTS certificates (
                    id                    INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset_id              INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
                    fingerprint_sha256    TEXT,
                    fingerprint_sha1      TEXT,
                    serial_number         TEXT,
                    subject               TEXT,
                    common_name           TEXT,
                    issuer                TEXT,
                    issuer_dn             TEXT,
                    san_json              TEXT,
                    not_before            TEXT,
                    not_after             TEXT,
                    public_key_algorithm  TEXT,
                    public_key_size       INTEGER,
                    signature_algorithm   TEXT,
                    signature_algo_oid    TEXT,
                    chain_json            TEXT,
                    source_origin         TEXT,
                    first_seen_at         TEXT,
                    last_seen_at          TEXT,
                    is_current            INTEGER DEFAULT 1
                )
            """)

            conn.execute("""
                CREATE TABLE IF NOT EXISTS scan_snapshots (
                    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset_id                INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
                    target                  TEXT NOT NULL,
                    scanned_at              TEXT NOT NULL,
                    scan_status             TEXT NOT NULL,
                    error_message           TEXT,
                    resolved_ips_json       TEXT,
                    reverse_dns             TEXT,
                    port                    INTEGER DEFAULT 443,
                    https_available         INTEGER DEFAULT 0,
                    tls_version             TEXT,
                    cipher_suite            TEXT,
                    cert_fingerprint        TEXT,
                    serial_number           TEXT,
                    common_name             TEXT,
                    subject                 TEXT,
                    issuer                  TEXT,
                    not_before              TEXT,
                    not_after               TEXT,
                    days_remaining_at_scan  INTEGER,
                    algorithm               TEXT,
                    key_size                INTEGER,
                    signature_algorithm     TEXT,
                    chain_json              TEXT,
                    provenance_json         TEXT,
                    raw_details_json        TEXT
                )
            """)

            conn.execute("""
                CREATE TABLE IF NOT EXISTS monitoring_configs (
                    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset_id                INTEGER UNIQUE NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
                    enabled                 INTEGER NOT NULL DEFAULT 1,
                    expiry_threshold_days   INTEGER NOT NULL DEFAULT 30,
                    alert_thresholds_json   TEXT DEFAULT '[7, 30, 60, 90]',
                    last_checked_at         TEXT,
                    created_at              TEXT,
                    updated_at              TEXT
                )
            """)

            conn.execute("""
                CREATE TABLE IF NOT EXISTS change_events (
                    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
                    asset_id                INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
                    snapshot_id             INTEGER REFERENCES scan_snapshots(id) ON DELETE SET NULL,
                    previous_snapshot_id    INTEGER REFERENCES scan_snapshots(id) ON DELETE SET NULL,
                    detected_at             TEXT NOT NULL,
                    change_category         TEXT NOT NULL,
                    field_name              TEXT,
                    previous_value          TEXT,
                    current_value           TEXT,
                    severity                TEXT NOT NULL,
                    summary                 TEXT NOT NULL,
                    acknowledged            INTEGER DEFAULT 0
                )
            """)

            conn.execute("""
                CREATE TABLE IF NOT EXISTS cbom_exports (
                    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
                    bom_serial_number       TEXT NOT NULL,
                    spec_version            TEXT NOT NULL DEFAULT '1.6',
                    scope                   TEXT NOT NULL,
                    asset_ids_json          TEXT,
                    asset_count             INTEGER NOT NULL,
                    component_count         INTEGER NOT NULL,
                    validation_status       TEXT NOT NULL,
                    validation_errors_json  TEXT,
                    exported_at             TEXT NOT NULL,
                    cbom_json               TEXT NOT NULL
                )
            """)

            # Indexes
            indexes = [
                "CREATE INDEX IF NOT EXISTS idx_assets_algo ON assets(algorithm)",
                "CREATE INDEX IF NOT EXISTS idx_assets_risk ON assets(risk_category)",
                "CREATE INDEX IF NOT EXISTS idx_assets_pri ON assets(migration_priority)",
                "CREATE INDEX IF NOT EXISTS idx_assets_expiry ON assets(expiry_date)",
                "CREATE INDEX IF NOT EXISTS idx_assets_name ON assets(asset_name)",
                "CREATE INDEX IF NOT EXISTS idx_assets_source ON assets(source)",
                "CREATE INDEX IF NOT EXISTS idx_assets_file ON assets(file_name)",
                "CREATE INDEX IF NOT EXISTS idx_assets_domain ON assets(domain)",
                "CREATE INDEX IF NOT EXISTS idx_assets_fp ON assets(cert_fingerprint)",
                "CREATE INDEX IF NOT EXISTS idx_assets_monitored ON assets(monitored)",
                "CREATE INDEX IF NOT EXISTS idx_certs_asset ON certificates(asset_id)",
                "CREATE INDEX IF NOT EXISTS idx_certs_fp ON certificates(fingerprint_sha256)",
                "CREATE INDEX IF NOT EXISTS idx_snaps_asset ON scan_snapshots(asset_id, scanned_at)",
                "CREATE INDEX IF NOT EXISTS idx_changes_asset ON change_events(asset_id, detected_at)",
                "CREATE INDEX IF NOT EXISTS idx_cbom_exported ON cbom_exports(exported_at)",
            ]
            for idx_sql in indexes:
                conn.execute(idx_sql)

            if clear:
                for tbl in ("change_events", "scan_snapshots", "certificates", "monitoring_configs", "assets", "cbom_exports"):
                    conn.execute(f"DELETE FROM {tbl}")
                    try:
                        conn.execute("DELETE FROM sqlite_sequence WHERE name=?", (tbl,))
                    except Exception:
                        pass
            else:
                _backfill_legacy_assets(conn)

        if clear:
            conn.execute("VACUUM")
    finally:
        conn.close()


def _backfill_legacy_assets(conn: sqlite3.Connection):
    """
    Idempotently backfill normalized metadata, certificate records, and initial scan snapshots
    for pre-existing rows in `assets` without fabricating missing attributes.
    """
    rows = conn.execute("SELECT * FROM assets").fetchall()
    for row in rows:
        a = dict(row)
        aid = a["id"]
        details = {}
        if a.get("details_json"):
            try:
                details = json.loads(a["details_json"])
            except Exception:
                details = {}

        source = a.get("source") or "manual"
        domain = a.get("domain")
        if not domain:
            if source == "discovery":
                domain = a.get("file_name") or a.get("asset_name")

        resolved_ips = details.get("resolved_ips") or []
        resolved_ip = a.get("resolved_ip") or (resolved_ips[0] if resolved_ips else None)
        serial_number = a.get("serial_number") or details.get("serial_number")
        cert_fp = a.get("cert_fingerprint") or details.get("fingerprint_sha256")
        tls_ver = a.get("tls_version") or details.get("tls_version")
        cipher = a.get("cipher_suite") or details.get("cipher_suite")
        scanned_at = a.get("last_scanned_at") or to_iso_utc(a.get("created_at"))
        scan_status = a.get("last_scan_status")
        if not scan_status:
            if source == "discovery":
                if details.get("https_available") is False:
                    scan_status = "failed"
                elif cert_fp or serial_number or tls_ver:
                    scan_status = "success"
                else:
                    scan_status = "partial"
            else:
                scan_status = "manual"

        conn.execute("""
            UPDATE assets
               SET domain = COALESCE(domain, ?),
                   resolved_ip = COALESCE(resolved_ip, ?),
                   port = COALESCE(port, 443),
                   cert_fingerprint = COALESCE(cert_fingerprint, ?),
                   serial_number = COALESCE(serial_number, ?),
                   tls_version = COALESCE(tls_version, ?),
                   cipher_suite = COALESCE(cipher_suite, ?),
                   last_scanned_at = COALESCE(last_scanned_at, ?),
                   last_scan_status = COALESCE(last_scan_status, ?),
                   updated_at = COALESCE(updated_at, ?)
             WHERE id = ?
        """, (
            domain, resolved_ip, cert_fp, serial_number, tls_ver, cipher,
            scanned_at, scan_status, scanned_at or utc_now_iso(), aid
        ))

        # Backfill certificate row if cert metadata exists and no certificate row yet
        has_cert_row = conn.execute("SELECT 1 FROM certificates WHERE asset_id = ? LIMIT 1", (aid,)).fetchone()
        if not has_cert_row and (serial_number or cert_fp or details.get("issuer") or a.get("expiry_date")):
            not_before_iso = to_iso_utc(details.get("not_before"))
            not_after_iso = to_iso_utc(details.get("not_after") or a.get("expiry_date"))
            conn.execute("""
                INSERT INTO certificates (
                    asset_id, fingerprint_sha256, fingerprint_sha1, serial_number,
                    subject, common_name, issuer, issuer_dn, san_json,
                    not_before, not_after, public_key_algorithm, public_key_size,
                    signature_algorithm, signature_algo_oid, chain_json, source_origin,
                    first_seen_at, last_seen_at, is_current
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)
            """, (
                aid,
                cert_fp,
                details.get("fingerprint_sha1"),
                serial_number,
                details.get("subject"),
                details.get("common_name") or a.get("asset_name"),
                details.get("issuer"),
                details.get("issuer_dn"),
                json.dumps(details.get("san")) if details.get("san") else None,
                not_before_iso,
                not_after_iso,
                a.get("algorithm"),
                a.get("key_size"),
                details.get("signature_algo"),
                details.get("signature_algo_oid"),
                json.dumps(details.get("certificate_chain")) if details.get("certificate_chain") else None,
                "tls_handshake" if source == "discovery" else ("certificate_upload" if source == "certificate" else "legacy_backfill"),
                scanned_at or utc_now_iso(),
                scanned_at or utc_now_iso(),
            ))

        # Backfill initial scan snapshot for discovery assets
        if source == "discovery":
            has_snap = conn.execute("SELECT 1 FROM scan_snapshots WHERE asset_id = ? LIMIT 1", (aid,)).fetchone()
            if not has_snap:
                ref_dt = parse_dt_utc(scanned_at)
                not_after_val = details.get("not_after") or a.get("expiry_date")
                days_at_scan = compute_days_remaining(not_after_val, reference_dt=ref_dt) if not_after_val else details.get("expiry_days_left")
                provenance = {
                    "from_certificate": [k for k in ("common_name", "issuer", "not_before", "not_after", "algorithm", "key_size", "signature_algo", "serial_number") if details.get(k) is not None],
                    "from_tls_connection": [k for k in ("tls_version", "cipher_suite") if details.get(k) is not None],
                    "from_dns": [k for k in ("resolved_ips", "reverse_dns") if details.get(k)],
                    "unavailable": [k for k in ("fingerprint_sha256", "certificate_chain", "alpn_protocol") if not details.get(k)],
                }
                conn.execute("""
                    INSERT INTO scan_snapshots (
                        asset_id, target, scanned_at, scan_status, error_message,
                        resolved_ips_json, reverse_dns, port, https_available,
                        tls_version, cipher_suite, cert_fingerprint, serial_number,
                        common_name, subject, issuer, not_before, not_after,
                        days_remaining_at_scan, algorithm, key_size, signature_algorithm,
                        chain_json, provenance_json, raw_details_json
                    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, (
                    aid,
                    domain or a.get("asset_name") or "unknown",
                    scanned_at or utc_now_iso(),
                    scan_status,
                    None if scan_status == "success" else details.get("note"),
                    json.dumps(resolved_ips),
                    details.get("reverse_dns"),
                    a.get("port") or 443,
                    1 if (tls_ver or cert_fp or serial_number) else 0,
                    tls_ver,
                    cipher,
                    cert_fp,
                    serial_number,
                    details.get("common_name") or a.get("asset_name"),
                    details.get("subject"),
                    details.get("issuer"),
                    to_iso_utc(details.get("not_before")),
                    to_iso_utc(not_after_val),
                    days_at_scan,
                    a.get("algorithm"),
                    a.get("key_size"),
                    details.get("signature_algo"),
                    json.dumps(details.get("certificate_chain")) if details.get("certificate_chain") else None,
                    json.dumps(provenance),
                    json.dumps(details),
                ))
