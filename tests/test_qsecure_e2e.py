import io
import json
import os
import socket
import ssl
import sys
import tempfile
import threading
from datetime import datetime, timedelta, timezone

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.x509.oid import NameOID

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as qapp
from cbom_service import validate_cbom
from db_models import classify_expiry_status, compute_days_remaining, init_database, parse_dt_utc


def _create_self_signed_cert(
    cn="test-endpoint.local",
    issuer_cn="QSecure Test CA",
    days_before=10,
    days_after=120,
    key_type="rsa",
    key_size=2048,
):
    if key_type == "ec":
        key = ec.generate_private_key(ec.SECP256R1())
    else:
        key = rsa.generate_private_key(public_exponent=65537, key_size=key_size)

    now = datetime.now(timezone.utc)
    subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, cn)])
    issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, issuer_cn)])

    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(days=days_before))
        .not_valid_after(now + timedelta(days=days_after))
        .add_extension(
            x509.SubjectAlternativeName([x509.DNSName(cn), x509.IPAddress(__import__("ipaddress").ip_address("127.0.0.1"))]),
            critical=False,
        )
        .sign(key, hashes.SHA256())
    )

    cert_pem = cert.public_bytes(serialization.Encoding.PEM)
    key_pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.TraditionalOpenSSL,
        serialization.NoEncryption(),
    )
    return cert, cert_pem, key_pem


class EphemeralTLSServer:
    """Real local TLS server supporting live certificate & TLS-version rotation."""

    def __init__(self, cert_pem: bytes, key_pem: bytes, max_tls=None):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.cert_path = os.path.join(self.tmpdir.name, "cert.pem")
        self.key_path = os.path.join(self.tmpdir.name, "key.pem")
        self.max_tls = max_tls
        self._lock = threading.Lock()
        self._write_cert(cert_pem, key_pem)

        self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.sock.bind(("127.0.0.1", 0))
        self.sock.listen(16)
        self.sock.settimeout(0.2)
        self.port = self.sock.getsockname()[1]
        self._stop = False
        self._thread = threading.Thread(target=self._serve, daemon=True)
        self._thread.start()

    def _write_cert(self, cert_pem, key_pem):
        with open(self.cert_path, "wb") as f:
            f.write(cert_pem)
        with open(self.key_path, "wb") as f:
            f.write(key_pem)

    def _build_ctx(self):
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        if self.max_tls is not None:
            ctx.maximum_version = self.max_tls
        ctx.load_cert_chain(certfile=self.cert_path, keyfile=self.key_path)
        return ctx

    def rotate_cert(self, cert_pem: bytes, key_pem: bytes, max_tls=None):
        with self._lock:
            self.max_tls = max_tls
            self._write_cert(cert_pem, key_pem)

    def _serve(self):
        while not self._stop:
            try:
                conn, _ = self.sock.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            try:
                with self._lock:
                    ctx = self._build_ctx()
                with ctx.wrap_socket(conn, server_side=True) as sconn:
                    sconn.settimeout(1.0)
                    try:
                        sconn.recv(64)
                    except Exception:
                        pass
                    try:
                        sconn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nOK")
                    except Exception:
                        pass
            except Exception:
                try:
                    conn.close()
                except Exception:
                    pass

    def stop(self):
        self._stop = True
        try:
            self.sock.close()
        except Exception:
            pass
        self._thread.join(timeout=2.0)
        self.tmpdir.cleanup()


@pytest.fixture
def isolated_client(tmp_path, monkeypatch):
    db_file = str(tmp_path / "test_inventory.db")
    monkeypatch.setattr(qapp, "DB_PATH", db_file)
    init_database(db_file, clear=True)
    qapp.app.config["TESTING"] = True
    with qapp.app.test_client() as client:
        yield client, db_file


def test_dynamic_expiry_date_consistency():
    # Historical reference: 2026-08-24 vs 2026-11-18 -> 86 days
    ref_hist = parse_dt_utc("2026-08-24T07:52:00Z")
    assert compute_days_remaining("2026-11-18", reference_dt=ref_hist) == 86

    # Current reference: 2026-12-04 vs 2026-11-18 -> expired (-16 days)
    ref_now = parse_dt_utc("2026-12-04T10:00:00Z")
    st_expired = classify_expiry_status("2026-11-18", threshold_days=30, reference_dt=ref_now)
    assert st_expired["status"] == "expired"
    assert st_expired["days_remaining"] == -16
    assert st_expired["alert_triggered"] is True

    # Expiring within 7 days
    st_7 = classify_expiry_status("2026-12-09", threshold_days=7, reference_dt=ref_now)
    assert st_7["status"] == "expiring_7"
    assert st_7["days_remaining"] == 5
    assert st_7["alert_triggered"] is True

    # Healthy (> 90 days)
    st_ok = classify_expiry_status("2027-04-05", threshold_days=30, reference_dt=ref_now)
    assert st_ok["status"] == "healthy"
    assert st_ok["days_remaining"] == 122
    assert st_ok["alert_triggered"] is False


def test_discovery_deduplication_and_failures(isolated_client):
    client, _ = isolated_client

    # 1. Invalid domain
    r_bad = client.post("/discover-asset", json={"target": "not a valid domain!!"})
    assert r_bad.status_code == 400
    assert r_bad.get_json()["success"] is False

    # 2. Unreachable / closed port
    free_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    free_sock.bind(("127.0.0.1", 0))
    closed_port = free_sock.getsockname()[1]
    free_sock.close()
    r_unreach = client.post("/discover-asset", json={"target": f"127.0.0.1:{closed_port}"})
    assert r_unreach.status_code == 422
    assert r_unreach.get_json()["success"] is False

    # 3. Non-TLS TCP failure
    plain_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    plain_sock.bind(("127.0.0.1", 0))
    plain_sock.listen(2)
    plain_port = plain_sock.getsockname()[1]
    def _close_immediately():
        try:
            c, _ = plain_sock.accept()
            c.close()
        except Exception:
            pass
    t = threading.Thread(target=_close_immediately, daemon=True)
    t.start()
    r_tls_fail = client.post("/discover-asset", json={"target": f"127.0.0.1:{plain_port}"})
    plain_sock.close()
    assert r_tls_fail.status_code == 422
    assert r_tls_fail.get_json()["success"] is False

    # 4. Valid live TLS discovery + repeated scan deduplication
    _, cert_pem, key_pem = _create_self_signed_cert(cn="api.qsecure.local", issuer_cn="QSecure Root", days_after=120)
    srv = EphemeralTLSServer(cert_pem, key_pem)
    try:
        r1 = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv.port}", "enable_monitoring": True, "threshold_days": 30})
        assert r1.status_code == 200
        d1 = r1.get_json()
        assert d1["success"] is True
        assert d1["result"]["cert"]["common_name"] == "api.qsecure.local"
        assert d1["result"]["cert"]["fingerprint_sha256"]
        assert d1["result"]["tls_version"] is not None
        assert "from_certificate" in d1["result"]["cert"]["provenance"]

        # Repeated scan should NOT create duplicate row
        r2 = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv.port}"})
        assert r2.status_code == 200
        d2 = r2.get_json()
        assert d2["result"]["deduplicated"] is True

        inv = client.get("/inventory").get_json()
        assert inv["total"] == 1
        assert inv["assets"][0]["scan_count"] == 2
    finally:
        srv.stop()


def test_multiple_certs_coexistence_and_cbom_validation(isolated_client):
    client, _ = isolated_client

    # Empty inventory CBOM must fail validation meaningfully
    r_empty = client.post("/cbom/generate", json={"scope": "all"})
    assert r_empty.status_code == 400
    assert r_empty.get_json()["valid"] is False

    # Invalid CBOM validation check
    r_inv_cbom = client.post("/cbom/validate", json={"bomFormat": "CycloneDX", "specVersion": "1.6", "components": []})
    assert r_inv_cbom.status_code == 422
    assert r_inv_cbom.get_json()["valid"] is False

    # Create two distinct certificates for the same hostname (RSA & ECDSA) via cert upload
    _, rsa_pem, _ = _create_self_signed_cert(cn="multi.qsecure.local", key_type="rsa", key_size=2048, days_after=150)
    _, ec_pem, _ = _create_self_signed_cert(cn="multi.qsecure.local", key_type="ec", days_after=20)

    for fname, pem in [("multi-rsa.pem", rsa_pem), ("multi-ec.pem", ec_pem)]:
        up = client.post("/upload-cert", data={"file": (io.BytesIO(pem), fname)}, content_type="multipart/form-data")
        assert up.status_code == 200
        asset = up.get_json()["asset"]
        add = client.post("/inventory/add", json=asset)
        assert add.status_code == 200

    # Both certificates coexist for same CN
    inv = client.get("/inventory").get_json()
    assert inv["total"] == 2
    ids = [a["id"] for a in inv["assets"]]

    # Generate CBOM for selected asset (1)
    r_sel = client.post("/cbom/generate", json={"scope": "selected", "asset_ids": [ids[0]]})
    assert r_sel.status_code == 200
    sel_data = r_sel.get_json()
    assert sel_data["valid"] is True
    assert sel_data["summary"]["asset_count"] == 1

    # Generate CBOM for all assets (2) & download
    r_all = client.post("/cbom/generate", json={"scope": "all"})
    assert r_all.status_code == 200
    all_data = r_all.get_json()
    assert all_data["valid"] is True
    assert all_data["summary"]["asset_count"] == 2
    assert all_data["cbom"]["specVersion"] == "1.6"
    assert validate_cbom(all_data["cbom"])["valid"] is True

    dl = client.get(f"/cbom/exports/{all_data['export_id']}/download")
    assert dl.status_code == 200
    dl_json = json.loads(dl.data.decode("utf-8"))
    assert validate_cbom(dl_json)["valid"] is True

    # Single-asset CBOM download
    dl_single = client.get(f"/inventory/export-asset/{ids[0]}?format=cbom")
    assert dl_single.status_code == 200
    assert validate_cbom(json.loads(dl_single.data.decode("utf-8")))["valid"] is True


def test_monitoring_lifecycle_changes_and_persistence(isolated_client):
    client, db_file = isolated_client

    # Start server with RSA-2048 expiring in 15 days
    _, pem1, key1 = _create_self_signed_cert(cn="monitor.qsecure.local", issuer_cn="CA-One", days_after=15, key_type="rsa", key_size=2048)
    srv = EphemeralTLSServer(pem1, key1)
    try:
        r_disc = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv.port}", "enable_monitoring": True, "threshold_days": 30})
        assert r_disc.status_code == 200
        asset_id = r_disc.get_json()["result"]["asset"]["id"]

        # Dashboard shows 1 monitored, expiring soon
        dash1 = client.get("/monitoring/dashboard").get_json()
        assert dash1["stats"]["total_monitored"] == 1
        assert dash1["stats"]["expiring_soon"] == 1

        # Rescan with NO change
        rs_same = client.post(f"/inventory/{asset_id}/rescan").get_json()
        assert rs_same["success"] is True
        assert rs_same["changes"] == []

        # Rotate to renewed cert (same CN & issuer, extended expiry)
        _, pem2, key2 = _create_self_signed_cert(cn="monitor.qsecure.local", issuer_cn="CA-One", days_after=365, key_type="rsa", key_size=2048)
        srv.rotate_cert(pem2, key2)
        rs_ren = client.post(f"/inventory/{asset_id}/rescan").get_json()
        cats_ren = [c["change_category"] for c in rs_ren["changes"]]
        assert "certificate_renewed" in cats_ren
        assert "expiry_changed" in cats_ren

        # Rotate to ECDSA cert with different issuer + TLSv1.2 max
        _, pem3, key3 = _create_self_signed_cert(cn="monitor.qsecure.local", issuer_cn="CA-Two", days_after=365, key_type="ec")
        srv.rotate_cert(pem3, key3, max_tls=ssl.TLSVersion.TLSv1_2)
        rs_rep = client.post(f"/inventory/{asset_id}/rescan").get_json()
        cats_rep = [c["change_category"] for c in rs_rep["changes"]]
        assert "certificate_replaced" in cats_rep
        assert "issuer_changed" in cats_rep
        assert "algorithm_changed" in cats_rep
        assert "tls_version_changed" in cats_rep
    finally:
        srv.stop()

    # Now server is stopped -> failed scan retains last successful data and logs endpoint_unreachable
    rs_fail = client.post(f"/inventory/{asset_id}/rescan").get_json()
    assert rs_fail["success"] is True
    assert rs_fail["scan_status"] == "failed"
    assert rs_fail["retained_last_successful"] is True
    assert any(c["change_category"] == "endpoint_unreachable" for c in rs_fail["changes"])

    # Inspect endpoint has full history & diff
    insp = client.get(f"/inventory/{asset_id}").get_json()
    assert insp["asset"]["last_scan_status"] == "failed"
    assert insp["asset"]["issuer"] if "issuer" in insp["asset"] else insp["asset"]["details"]["issuer"] == "CA-Two"
    assert len(insp["snapshots"]) == 5
    assert len(insp["certificates"]) == 3
    assert insp["comparison"] is not None

    # Simulate application restart by re-initializing DB (clear=False) and querying via new test client
    init_database(db_file, clear=False)
    with qapp.app.test_client() as restarted_client:
        hist = restarted_client.get(f"/monitoring/history?asset_id={asset_id}").get_json()
        assert len(hist["snapshots"]) == 5
        ch = restarted_client.get(f"/monitoring/changes?asset_id={asset_id}").get_json()
        assert len(ch["changes"]) >= 6


def test_regression_existing_endpoints(isolated_client):
    client, _ = isolated_client

    # /predict
    pred = client.post("/predict", json={"Current_Cryptographic_Algorithm": "RSA-2048", "Current_Key_Size": 2048, "Crypto_Purpose": "TLS"})
    assert pred.status_code == 200
    assert pred.get_json()["success"] is True

    # /predict-batch with static/sample_batch.xlsx
    sample_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "static", "sample_batch.xlsx")
    if os.path.exists(sample_path):
        with open(sample_path, "rb") as f:
            rb = client.post("/predict-batch", data={"file": (f, "sample_batch.xlsx")}, content_type="multipart/form-data")
        assert rb.status_code == 200
        assert len(rb.get_json()["results"]) > 0

        with open(sample_path, "rb") as f:
            ru = client.post("/upload-csv-inventory", data={"file": (f, "sample_batch.xlsx")}, content_type="multipart/form-data")
        assert ru.status_code == 200
        assert ru.get_json()["count"] > 0

        # Filters & exports
        inv_csv = client.get("/inventory?source=csv").get_json()
        assert inv_csv["total"] > 0
        assert client.get("/inventory/export-csv").status_code == 200
        assert client.get("/inventory/export-excel").status_code == 200


def test_monitoring_thresholds_bulk_and_ui_render(isolated_client):
    client, _ = isolated_client

    # Verify home page renders cleanly with new UI sections
    home = client.get("/")
    assert home.status_code == 200
    html = home.data.decode("utf-8")
    assert "Certificate Monitoring" in html
    assert "Upload Certificates" in html
    assert 'data-disctab="upload"' in html
    assert 'data-tab="monitoring"' in html
    assert 'data-tab="history"' in html
    assert 'data-tab="cbom"' in html
    assert "Scan History" in html
    assert "<span>CBOM</span>" in html
    assert "recentScansList" in html
    assert "generateCbomBtn" not in html
    assert "cbomGenAllBtn" in html
    assert "viewCbomBtn" in html
    assert "cbomViewerCard" in html
    assert 'data-cbomtab="overview"' not in html
    assert 'data-cbomtab="components"' in html
    assert 'data-cbomtab="graph"' in html
    assert 'data-cbomtab="raw"' in html
    assert "cbomGraphSvg" in html
    assert "cbomValidateBtn" in html
    assert "cbomDownloadBtn" in html

    # Upload 3 certs with different expiry horizons: expired (-5d), expiring soon (5d), healthy (180d)
    _, pem_exp, _ = _create_self_signed_cert(cn="expired.local", days_before=30, days_after=-5)
    _, pem_5d, _ = _create_self_signed_cert(cn="soon5.local", days_before=10, days_after=5)
    _, pem_ok, _ = _create_self_signed_cert(cn="healthy.local", days_before=10, days_after=180)

    ids = []
    for fname, pem in [("exp.pem", pem_exp), ("5d.pem", pem_5d), ("ok.pem", pem_ok)]:
        up = client.post("/upload-cert", data={"file": (io.BytesIO(pem), fname)}, content_type="multipart/form-data")
        assert up.status_code == 200
        add = client.post("/inventory/add", json=up.get_json()["asset"])
        assert add.status_code == 200
        ids.append(add.get_json()["id"])

    # Test /inventory expiry filters
    assert client.get("/inventory?expiry=expired").get_json()["total"] == 1
    assert client.get("/inventory?expiry=7").get_json()["total"] == 1
    assert client.get("/inventory?expiry=30").get_json()["total"] == 1
    assert client.get("/inventory?expiry=healthy").get_json()["total"] == 1

    # Bulk enable monitoring with threshold 7 days
    cfg = client.post("/monitoring/configure", json={"asset_ids": ids, "enabled": True, "threshold_days": 7})
    assert cfg.status_code == 200
    assert cfg.get_json()["updated_count"] == 3

    dash = client.get("/monitoring/dashboard").get_json()
    assert dash["stats"]["total_monitored"] == 3
    assert dash["stats"]["expired"] == 1
    assert dash["stats"]["expiring_soon"] == 1
    assert dash["stats"]["healthy"] == 1

    # Rescan-all endpoint works cleanly
    srv_cert, srv_pem, srv_key = _create_self_signed_cert(cn="rescanall.local", days_after=45)
    srv = EphemeralTLSServer(srv_pem, srv_key)
    try:
        r_d = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv.port}", "enable_monitoring": True, "threshold_days": 60})
        assert r_d.status_code == 200
        r_all = client.post("/monitoring/rescan-all")
        assert r_all.status_code == 200
        assert r_all.get_json()["scanned_count"] == 1
    finally:
        srv.stop()


def test_cbom_viewer_google_and_edge_cases(isolated_client):
    client, _ = isolated_client

    # Empty inventory must fail validation meaningfully
    empty_res = client.post("/cbom/generate", json={"scope": "all"})
    assert empty_res.status_code == 400
    assert empty_res.get_json()["valid"] is False

    # Add Google.com-style discovered TLS asset yielding 7 CycloneDX components
    # (ECDSA-256, sha256WithRSAEncryption, Key, Certificate, TLSv1.3 Protocol, AES-256-GCM, SHA-384)
    add_google = client.post("/inventory/add", json={
        "asset_name": "*.google.com",
        "domain": "google.com",
        "port": 443,
        "asset_type": "Web Server",
        "algorithm": "ECDSA",
        "key_size": 256,
        "purpose": "TLS",
        "tls_version": "TLSv1.3",
        "cipher_suite": "TLS_AES_256_GCM_SHA384",
        "expiry_date": "2027-01-26",
        "source": "discovery",
        "cert_fingerprint": "aa11bb22cc33dd44ee55ff6600112233445566778899aabbccddeeff00112233",
        "serial_number": "1234567890ABCDEF",
        "risk_score": 68,
        "risk_category": "High",
        "migration_priority": "High",
        "pqc_recommendation": "Migrate to ML-DSA / ML-KEM hybrid",
        "details_json": json.dumps({
            "issuer": "WR2",
            "subject": "CN=*.google.com",
            "signature_algo": "sha256WithRSAEncryption",
            "not_before": "2026-10-26T00:00:00Z",
            "not_after": "2027-01-26T23:59:59Z",
            "fingerprint_sha256": "aa11bb22cc33dd44ee55ff6600112233445566778899aabbccddeeff00112233",
            "tls_version": "TLSv1.3",
            "cipher_suite": "TLS_AES_256_GCM_SHA384",
        }),
    })
    assert add_google.status_code == 200
    google_id = add_google.get_json()["id"]

    g_res = client.post("/cbom/generate", json={"scope": "selected", "asset_ids": [google_id]})
    assert g_res.status_code == 200
    g_data = g_res.get_json()
    assert g_data["valid"] is True
    assert g_data["summary"]["component_count"] == 7
    bd = g_data["summary"]["breakdown"]
    assert bd["algorithms"] == 4
    assert bd["certificates"] == 1
    assert bd["keys"] == 1
    assert bd["protocols"] == 1

    # Verify /cbom/validate validates the returned CBOM
    v_res = client.post("/cbom/validate", json=g_data["cbom"])
    assert v_res.status_code == 200
    assert v_res.get_json()["valid"] is True

    # Verify invalid CBOM fails /cbom/validate with descriptive errors
    bad_bom = {"bomFormat": "CycloneDX", "specVersion": "1.6", "components": [], "dependencies": [{"ref": "missing-ref", "dependsOn": ["other-missing"]}]}
    bad_v = client.post("/cbom/validate", json=bad_bom)
    assert bad_v.status_code == 422
    assert bad_v.get_json()["valid"] is False
    assert len(bad_v.get_json()["errors"]) >= 1

    # Verify /cbom/exports/<id>/download returns valid CycloneDX JSON
    dl = client.get(f"/cbom/exports/{g_data['export_id']}/download")
    assert dl.status_code == 200
    downloaded = json.loads(dl.data.decode("utf-8"))
    assert len(downloaded["components"]) == 7

    # Multi-asset CBOM including an asset with missing optional fields (no TLS, no issuer, no expiry)
    add_min = client.post("/inventory/add", json={
        "asset_name": "legacy-batch-service",
        "asset_type": "Microservice",
        "algorithm": "RSA-2048",
        "key_size": 2048,
        "purpose": "Signing",
        "source": "manual",
    })
    assert add_min.status_code == 200
    multi_res = client.post("/cbom/generate", json={"scope": "all"})
    assert multi_res.status_code == 200
    multi_data = multi_res.get_json()
    assert multi_data["valid"] is True
    assert multi_data["summary"]["asset_count"] == 2
    assert multi_data["summary"]["component_count"] > 7
    assert any(c.get("type") == "application" and c.get("name") == "legacy-batch-service" for c in multi_data["cbom"]["components"])


def test_domain_excel_export_matches_migration_recommendations(isolated_client):
    import pandas as pd
    from predictor import compute_quantum_risk, select_single_pqc_replacement

    client, _ = isolated_client

    # 1. Purpose-aware single PQC mapping unit assertions across RSA, ECC/ECDSA, and purposes
    assert select_single_pqc_replacement("RSA", key_size=2048, purpose="TLS") == "ML-KEM-768"
    assert select_single_pqc_replacement("RSA", key_size=4096, purpose="TLS") == "ML-KEM-1024"
    assert select_single_pqc_replacement("RSA", key_size=2048, purpose="Code Signing") == "ML-DSA-65"
    assert select_single_pqc_replacement("RSA", key_size=4096, purpose="Digital Signature") == "ML-DSA-87"
    assert select_single_pqc_replacement("ECDH", key_size=256, purpose="Key Exchange") == "ML-KEM-768"
    assert select_single_pqc_replacement("ECDSA", key_size=256, purpose="TLS") == "ML-DSA-44"
    assert select_single_pqc_replacement("ECDSA P-384", key_size=384, purpose="Digital Signature") == "ML-DSA-65"
    assert select_single_pqc_replacement("sha256WithRSAEncryption", is_signature=True) == "ML-DSA-65"

    # Existing ML risk score math & priority unchanged
    score_bp, cat_bp, pqc_bp, pri_bp, dur_bp = compute_quantum_risk({"_preset": "bank-payment", "Current_Cryptographic_Algorithm": "RSA-2048", "Current_Key_Size": 2048, "Crypto_Purpose": "TLS"})
    assert score_bp == 63.0
    assert cat_bp == "High"
    assert pqc_bp == "ML-KEM-768"
    assert pri_bp == "High"
    assert dur_bp == "1 - 3 Months"

    # 2. Discover two distinct domain-based TLS endpoints (RSA-2048 and ECDSA P-256)
    _, pem_rsa, key_rsa = _create_self_signed_cert(cn="rsa-domain.local", days_after=90, key_type="rsa")
    _, pem_ec, key_ec = _create_self_signed_cert(cn="ec-domain.local", days_after=15, key_type="ec")

    srv1 = EphemeralTLSServer(pem_rsa, key_rsa)
    srv2 = EphemeralTLSServer(pem_ec, key_ec)
    try:
        r1 = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv1.port}", "enable_monitoring": True, "threshold_days": 30})
        assert r1.status_code == 200
        a1_id = r1.get_json()["result"]["asset"]["id"]

        r2 = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv2.port}", "enable_monitoring": True, "threshold_days": 30})
        assert r2.status_code == 200
        a2_id = r2.get_json()["result"]["asset"]["id"]
    finally:
        srv1.stop()
        srv2.stop()

    insp1 = client.get(f"/inventory/{a1_id}").get_json()["asset"]
    insp2 = client.get(f"/inventory/{a2_id}").get_json()["asset"]

    # Primary recommendation is single clean algorithm (no combined "/" or ";")
    for pqc_val in (insp1["pqc_recommendation"], insp2["pqc_recommendation"]):
        assert "/" not in pqc_val and ";" not in pqc_val and " or " not in pqc_val.lower()

    # Component-level PQC mapping separates Key Establishment, Certificate Public Key, Certificate Signature, Cipher
    comp_names_1 = {c["component"]: c["recommended_pqc"] for c in insp1["component_recommendations"]}
    comp_names_2 = {c["component"]: c["recommended_pqc"] for c in insp2["component_recommendations"]}
    assert comp_names_1["TLS Key Establishment"] == "ML-KEM-768"
    assert comp_names_1["Certificate Public Key"] == "ML-DSA-65"
    assert comp_names_1["Certificate Signature"] == "ML-DSA-65"
    assert comp_names_2["TLS Key Establishment"] == "ML-KEM-768"
    assert comp_names_2["Certificate Public Key"] == "ML-DSA-44"

    # Also test a Code Signing asset so primary export shows both ML-KEM and ML-DSA side by side
    add_sig = client.post("/inventory/add", json={
        "asset_name": "release-signer",
        "asset_type": "Code Signing Server",
        "algorithm": "RSA-2048",
        "key_size": 2048,
        "purpose": "Code Signing",
        "source": "manual",
    })
    assert add_sig.status_code == 200
    sig_id = add_sig.get_json()["id"]
    insp_sig = client.get(f"/inventory/{sig_id}").get_json()["asset"]
    assert insp_sig["pqc_recommendation"] == "ML-DSA-65"

    # 3. Export full inventory and domain-based Excel (.xlsx)
    xl_disc = client.get("/inventory/export-excel?source=discovery")
    assert xl_disc.status_code == 200
    df_disc = pd.read_excel(io.BytesIO(xl_disc.data), sheet_name="Discovered Assets")
    df_comp = pd.read_excel(io.BytesIO(xl_disc.data), sheet_name="Component PQC Mapping")
    assert len(df_disc) == 2
    assert len(df_comp) >= 4

    xl_all = client.get("/inventory/export-excel")
    assert xl_all.status_code == 200
    df_all = pd.read_excel(io.BytesIO(xl_all.data), sheet_name="Crypto Inventory")

    required_cols = [
        "Current Cryptographic Algorithm and Key Size",
        "Quantum Risk Score and Category",
        "Recommended PQC Algorithm",
        "Migration Priority",
        "Estimated Migration Duration",
    ]
    for col in required_cols:
        assert col in df_disc.columns, f"Missing Excel column: {col}"
    assert "Recommendation Explanation" not in df_disc.columns

    row1 = df_disc[df_disc["ID"] == a1_id].iloc[0]
    row2 = df_disc[df_disc["ID"] == a2_id].iloc[0]
    row_sig = df_all[df_all["ID"] == sig_id].iloc[0]

    assert row1["Recommended PQC Algorithm"] == insp1["pqc_recommendation"]
    assert row1["Migration Priority"] == insp1["migration_priority"]
    assert row1["Estimated Migration Duration"] == insp1["migration_duration"]
    assert row1["Quantum Risk Score"] == round(float(insp1["risk_score"]), 1)
    assert row1["Risk Category"] == insp1["risk_category"]
    assert insp1["algorithm"] in str(row1["Current Cryptographic Algorithm and Key Size"])

    assert row2["Recommended PQC Algorithm"] == insp2["pqc_recommendation"]
    assert row2["Migration Priority"] == insp2["migration_priority"]
    assert row2["Estimated Migration Duration"] == insp2["migration_duration"]
    assert row_sig["Recommended PQC Algorithm"] == "ML-DSA-65"
    assert row_sig["Recommended PQC Algorithm"] != row1["Recommended PQC Algorithm"]

    # Sheet 2 Component PQC Mapping separates RSA-2048 cert key (ML-DSA-65) vs ECC secp256r1 cert key (ML-DSA-44)
    c_rsa = df_comp[(df_comp["Asset ID"] == a1_id) & (df_comp["Cryptographic Component"] == "Certificate Public Key")].iloc[0]
    c_ec = df_comp[(df_comp["Asset ID"] == a2_id) & (df_comp["Cryptographic Component"] == "Certificate Public Key")].iloc[0]
    assert c_rsa["Recommended PQC Algorithm"] == "ML-DSA-65"
    assert c_ec["Recommended PQC Algorithm"] == "ML-DSA-44"
    for rec_val in df_comp["Recommended PQC Algorithm"].tolist():
        assert "/" not in str(rec_val) and ";" not in str(rec_val)

    # 4. Single-asset Excel export matches & has Sheet 2 component mapping
    xl_single = client.get(f"/inventory/export-asset/{a1_id}?format=excel")
    assert xl_single.status_code == 200
    df_single = pd.read_excel(io.BytesIO(xl_single.data), sheet_name="Asset Details")
    df_single_comp = pd.read_excel(io.BytesIO(xl_single.data), sheet_name="Component PQC Mapping")
    assert len(df_single) == 1
    assert "Recommendation Explanation" not in df_single.columns
    assert df_single.iloc[0]["Recommended PQC Algorithm"] == insp1["pqc_recommendation"]
    assert len(df_single_comp) >= 2


def test_asset_pdf_assessment_report(isolated_client):
    """Verify Download PDF Report button and organized multi-section PDF export."""
    client, _ = isolated_client
    home_res = client.get("/")
    assert home_res.status_code == 200
    html = home_res.get_data(as_text=True)
    assert 'id="modalExportPdfBtn"' in html
    assert "Download PDF Report" in html
    assert 'id="modalExportCbomBtn"' not in html

    _, pem_rsa, key_rsa = _create_self_signed_cert(cn="pdf-report-test.local", days_after=90, key_type="rsa")
    srv = EphemeralTLSServer(pem_rsa, key_rsa)
    try:
        res = client.post("/discover-asset", json={
            "target": f"127.0.0.1:{srv.port}",
            "enable_monitoring": True,
            "threshold_days": 30,
        })
        assert res.status_code == 200
        asset_id = res.get_json()["result"]["asset"]["id"]
    finally:
        srv.stop()

    insp = client.get(f"/inventory/{asset_id}").get_json()["asset"]
    pdf_res = client.get(f"/inventory/export-asset/{asset_id}?format=pdf")
    assert pdf_res.status_code == 200
    assert "application/pdf" in pdf_res.content_type
    assert pdf_res.data.startswith(b"%PDF-1.4")
    assert b"%%EOF" in pdf_res.data

    pdf_text = pdf_res.data.decode("latin-1", errors="ignore")
    for expected in [
        "QSecure Cryptographic Asset Assessment Report",
        "Executive Assessment Summary",
        "1. Asset Overview",
        "2. Risk Assessment & Migration Plan",
        "3. Cryptographic Configuration",
        "4. Certificate Lifecycle & Monitoring",
        "5. Component-Wise Post-Quantum Migration Mapping",
        insp["asset_name"],
        insp["migration_priority"],
        insp["migration_duration"],
        "ML-KEM-768",
        "ML-DSA-65",
    ]:
        assert expected in pdf_text, f"Missing expected section/value in PDF: {expected}"

    assert client.get("/inventory/export-asset/999999?format=pdf").status_code == 404


def test_inventory_monitoring_separation_and_sync(isolated_client):
    """Verify clear separation between Crypto Inventory and Certificate Monitoring and DB sync."""
    client, _ = isolated_client
    html = client.get("/").get_data(as_text=True)

    # Inventory keeps algorithm/key, clean TLS version, expiry, exports, and CBOM without Risk Status column or row switches
    assert '<th class="col-algo">Algorithm &amp; Key</th>' in html
    assert '<th class="col-risk">' not in html
    assert 'id="invExportExcelBtn"' in html
    assert 'id="invExportCsvBtn"' in html
    assert 'id="viewCbomBtn"' in html

    # Monitoring renders watchlist cards & lifecycle change filters rather than a duplicate inventory table
    assert 'id="monQuickChips"' in html
    assert 'id="monChangeFilterChips"' in html
    assert 'class="mon-watchlist-list"' in html
    assert 'id="monEnrollBtn"' in html

    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(repo_root, "static", "script.js"), "r", encoding="utf-8") as fh:
        js_src = fh.read()
    assert "mon-switch-knob" not in js_src
    assert "renderMonitoringChangesList" in js_src
    assert "mon-watch-row" in js_src
    assert ">Diff</button>" not in js_src

    # Synchronize monitoring state, thresholds, and rescans between Inventory & Monitoring
    _, pem_a, key_a = _create_self_signed_cert(cn="sync-a.local", days_after=53, key_type="rsa")
    _, pem_b, key_b = _create_self_signed_cert(cn="sync-b.local", days_after=120, key_type="ec")
    srv_a = EphemeralTLSServer(pem_a, key_a)
    srv_b = EphemeralTLSServer(pem_b, key_b)
    try:
        r_a = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv_a.port}", "enable_monitoring": True, "threshold_days": 30})
        r_b = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv_b.port}", "enable_monitoring": False, "threshold_days": 30})
        id_a = r_a.get_json()["result"]["asset"]["id"]
        id_b = r_b.get_json()["result"]["asset"]["id"]

        inv_all = client.get("/inventory").get_json()
        assert inv_all["total"] == 2
        dash_1 = client.get("/monitoring/dashboard").get_json()
        assert dash_1["stats"]["total_monitored"] == 1
        assert dash_1["stats"]["expiring_soon"] == 1
        assert dash_1["stats"]["healthy"] == 0
        assert [x["id"] for x in dash_1["assets"]] == [id_a]

        # Enable monitoring + set 90d threshold -> 1 healthy (>90d) + 1 expiring (53d)
        cfg = client.post("/monitoring/configure", json={"asset_id": id_b, "enabled": True, "threshold_days": 90})
        assert cfg.status_code == 200
        dash_2 = client.get("/monitoring/dashboard").get_json()
        assert dash_2["stats"]["total_monitored"] == 2
        assert dash_2["stats"]["healthy"] == 1
        assert dash_2["stats"]["expiring_soon"] == 1
        inv_b = client.get(f"/inventory/{id_b}").get_json()["asset"]
        assert inv_b["monitored"] is True
        assert inv_b["alert_threshold_days"] == 90

        # Disable monitoring on id_a -> disappears from Monitoring, stays in Inventory
        off = client.post("/monitoring/configure", json={"asset_id": id_a, "enabled": False})
        assert off.status_code == 200
        dash_3 = client.get("/monitoring/dashboard").get_json()
        assert dash_3["stats"]["total_monitored"] == 1
        assert dash_3["stats"]["healthy"] == 1
        assert dash_3["stats"]["expiring_soon"] == 0
        assert [x["id"] for x in dash_3["assets"]] == [id_b]
        assert client.get("/inventory").get_json()["total"] == 2
    finally:
        srv_a.stop()
        srv_b.stop()


def test_cbom_workbench_asset_scope_and_provenance(isolated_client):
    """Verify minimalist black-and-white CBOM UI, radial graph, deduplicated exports, and single vs aggregate views."""
    client, _ = isolated_client
    html = client.get("/").get_data(as_text=True)

    # Minimalist CBOM elements and removed redundant drawers/tabs/cards
    for marker in [
        'id="cbomAssetSelect"',
        'class="cbom-summary-minimal"',
        'class="cbom-main-split"',
        'class="cbom-graph-stage cbom-minimal-stage"',
        'class="cbom-floating-zoom cbom-zoom-light"',
        'class="cbom-floating-legend cbom-legend-light"',
        'id="cbomGraphSearch"',
        'id="cbomGraphLayoutSel"',
        'id="cbomFitBtn"',
        'id="cbomGraphTooltip"',
        'id="cbomGraphSvg"',
        'id="cbomGraphDetailPanel"',
        'id="cbomCompTableBody"',
        'class="cbom-comp-minimal-list"',
        'class="cbom-json-pre cbom-json-light"',
    ]:
        assert marker in html, f"Missing expected CBOM minimalist marker: {marker}"
    for removed_marker in ['id="cbomSummaryGrid"', 'id="cbomNavList"', 'id="cbomMiniStatsStrip"', 'id="cbomRelFilterChips"']:
        assert removed_marker not in html, f"Redundant marker should have been removed: {removed_marker}"

    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(repo_root, "static", "script.js"), "r", encoding="utf-8") as fh:
        js_src = fh.read()
    assert "provenanceKind" in js_src
    assert "edge-inferred" in js_src
    assert "highlightJsonHtml" in js_src
    assert "cbom-sum-cell" in js_src
    assert "qsecure:riskScore" not in js_src
    assert "qsecure:pqcRecommendation" not in js_src

    # Generate single-asset and aggregate CBOMs from 2 live assets
    _, pem_rsa, key_rsa = _create_self_signed_cert(cn="cbom-rsa.local", days_after=90, key_type="rsa")
    _, pem_ec, key_ec = _create_self_signed_cert(cn="cbom-ec.local", days_after=90, key_type="ec")
    srv1 = EphemeralTLSServer(pem_rsa, key_rsa)
    srv2 = EphemeralTLSServer(pem_ec, key_ec)
    try:
        r1 = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv1.port}"})
        r2 = client.post("/discover-asset", json={"target": f"127.0.0.1:{srv2.port}"})
        id1 = r1.get_json()["result"]["asset"]["id"]
        id2 = r2.get_json()["result"]["asset"]["id"]
    finally:
        srv1.stop()
        srv2.stop()

    single_res = client.post("/cbom/generate", json={"scope": "selected", "asset_ids": [id1]}).get_json()
    agg_res = client.post("/cbom/generate", json={"scope": "all"}).get_json()
    assert single_res["valid"] is True
    assert agg_res["valid"] is True
    assert single_res["summary"]["scope"] == "selected"
    assert single_res["summary"]["asset_count"] == 1
    assert agg_res["summary"]["scope"] == "all"
    assert agg_res["summary"]["asset_count"] == 2
    assert agg_res["summary"]["component_count"] > single_res["summary"]["component_count"]

    # Repeated unchanged CBOM generation reuses snapshot instead of duplicating history
    agg_repeat = client.post("/cbom/generate", json={"scope": "all"}).get_json()
    assert agg_repeat["deduplicated"] is True
    assert agg_repeat["export_id"] == agg_res["export_id"]
    exports_list = client.get("/cbom/exports").get_json()["exports"]
    assert len(exports_list) == 2




