import ipaddress
import re
import socket
import ssl
from datetime import datetime, timezone

from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import dsa, ec, ed448, ed25519, rsa

from db_models import classify_expiry_status, utc_now_iso
from predictor import compute_quantum_risk


def parse_target(raw_input: str, default_port: int = 443):
    """
    Parse user-supplied domain, hostname, URL, or IP[:port] into (classification, host, port).
    Raises ValueError on empty or invalid target input.
    """
    if not raw_input or not isinstance(raw_input, str):
        raise ValueError("Please enter a domain name, hostname, or IP address.")

    s = raw_input.strip()
    if not s:
        raise ValueError("Please enter a domain name, hostname, or IP address.")

    # Reject whitespace inside target
    if re.search(r"\s", s):
        raise ValueError("Target must not contain spaces.")

    # Extract explicit scheme port fallback if http:// vs https://
    port = default_port
    if re.match(r"^http://", s, flags=re.I) and default_port == 443:
        port = 80
    s = re.sub(r"^https?://", "", s, flags=re.I)
    s = s.split("/")[0].split("?")[0].split("#")[0].strip()

    if not s:
        raise ValueError("Invalid target host.")

    host = s
    # Bracketed IPv6 e.g. [::1]:443
    m_v6 = re.match(r"^\[([^\]]+)\](?::(\d+))?$", s)
    if m_v6:
        host = m_v6.group(1).strip()
        if m_v6.group(2):
            port = int(m_v6.group(2))
    else:
        # Check plain IPv6 literal first before splitting on ':'
        is_plain_v6 = False
        try:
            ip_obj = ipaddress.ip_address(s)
            if isinstance(ip_obj, ipaddress.IPv6Address):
                is_plain_v6 = True
                host = s
        except ValueError:
            pass

        if not is_plain_v6 and ":" in s:
            parts = s.rsplit(":", 1)
            if parts[1].isdigit():
                host = parts[0].strip()
                port = int(parts[1])
            else:
                raise ValueError(f"Invalid port specification in target '{raw_input}'.")

    if not (1 <= int(port) <= 65535):
        raise ValueError(f"Port {port} is out of valid range (1-65535).")

    try:
        ip = ipaddress.ip_address(host)
        if isinstance(ip, ipaddress.IPv4Address):
            return "IPv4 Address", host, int(port)
        return "IPv6 Address", host, int(port)
    except ValueError:
        pass

    # Basic hostname validation (RFC 1123 relaxed for local hostnames)
    if len(host) > 253 or not re.match(r"^[A-Za-z0-9](?:[A-Za-z0-9\-\.]*[A-Za-z0-9])?$", host):
        raise ValueError(f"Invalid domain or hostname '{host}'.")

    if "." in host:
        labels = host.split(".")
        if all(label and len(label) <= 63 for label in labels):
            return "Domain", host.lower(), int(port)
    return "Hostname", host.lower(), int(port)


def _extract_public_key_info(cert: x509.Certificate):
    pub = cert.public_key()
    if isinstance(pub, rsa.RSAPublicKey):
        return "RSA", pub.key_size
    if isinstance(pub, ec.EllipticCurvePublicKey):
        return f"ECC {pub.curve.name}", pub.key_size
    if isinstance(pub, dsa.DSAPublicKey):
        return "DSA", pub.key_size
    if isinstance(pub, ed25519.Ed25519PublicKey):
        return "Ed25519", 256
    if isinstance(pub, ed448.Ed448PublicKey):
        return "Ed448", 448
    return "Unknown", None


def _get_name_attr(name: x509.Name, oid):
    try:
        attrs = name.get_attributes_for_oid(oid)
        return attrs[0].value if attrs else None
    except Exception:
        return None


def _extract_san_list(cert: x509.Certificate) -> list:
    try:
        ext = cert.extensions.get_extension_for_oid(x509.ExtensionOID.SUBJECT_ALTERNATIVE_NAME)
        san = ext.value
        items = []
        for name in san:
            if isinstance(name, x509.DNSName):
                items.append(name.value)
            elif isinstance(name, x509.IPAddress):
                items.append(str(name.value))
        return items
    except Exception:
        return []


def extract_certificate_metadata(cert: x509.Certificate, source_origin: str = "tls_handshake", fallback_cn: str = None) -> dict:
    """
    Extract verified X.509 certificate metadata without fabricating missing fields.
    """
    now = datetime.now(timezone.utc)
    try:
        not_before = cert.not_valid_before_utc
        not_after = cert.not_valid_after_utc
    except AttributeError:
        not_before = cert.not_valid_before.replace(tzinfo=timezone.utc)
        not_after = cert.not_valid_after.replace(tzinfo=timezone.utc)

    san_list = _extract_san_list(cert)
    cn = _get_name_attr(cert.subject, x509.NameOID.COMMON_NAME) or (san_list[0] if san_list else fallback_cn)
    subject_dn = cert.subject.rfc4514_string() if cert.subject else None
    issuer_cn = _get_name_attr(cert.issuer, x509.NameOID.COMMON_NAME)
    issuer_org = _get_name_attr(cert.issuer, x509.NameOID.ORGANIZATION_NAME)
    issuer = issuer_cn or issuer_org
    issuer_dn = cert.issuer.rfc4514_string() if cert.issuer else None

    algo, key_size = _extract_public_key_info(cert)
    try:
        sig_algo = getattr(cert.signature_algorithm_oid, "_name", None) or cert.signature_algorithm_oid.dotted_string
    except Exception:
        sig_algo = None
    try:
        sig_oid = cert.signature_algorithm_oid.dotted_string
    except Exception:
        sig_oid = None

    fp_sha256 = cert.fingerprint(hashes.SHA256()).hex()
    fp_sha1 = cert.fingerprint(hashes.SHA1()).hex()
    serial_hex = hex(cert.serial_number)

    not_before_iso = not_before.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    not_after_iso = not_after.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    not_before_date = not_before.astimezone(timezone.utc).strftime("%Y-%m-%d")
    not_after_date = not_after.astimezone(timezone.utc).strftime("%Y-%m-%d")

    cert_age_days = max((now - not_before).days, 0)
    expiry_info = classify_expiry_status(not_after_iso, reference_dt=now)

    return {
        "common_name": cn,
        "subject": subject_dn,
        "issuer": issuer,
        "issuer_dn": issuer_dn,
        "san": san_list,
        "not_before": not_before_date,
        "not_after": not_after_date,
        "not_before_iso": not_before_iso,
        "not_after_iso": not_after_iso,
        "cert_age_days": cert_age_days,
        "expiry_days_left": expiry_info["days_remaining"],
        "expiry_status": expiry_info["status"],
        "expiry_label": expiry_info["label"],
        "algorithm": algo,
        "key_size": key_size,
        "signature_algo": sig_algo,
        "signature_algo_oid": sig_oid,
        "serial_number": serial_hex,
        "fingerprint_sha256": fp_sha256,
        "fingerprint_sha1": fp_sha1,
        "source_origin": source_origin,
    }


def _extract_chain_entries(ssock) -> list:
    chain_entries = []
    if not hasattr(ssock, "get_unverified_chain"):
        return chain_entries
    try:
        der_chain = ssock.get_unverified_chain() or []
        total = len(der_chain)
        for idx, der_bytes in enumerate(der_chain):
            c = x509.load_der_x509_certificate(der_bytes)
            meta = extract_certificate_metadata(c, source_origin="tls_handshake")
            role = "leaf" if idx == 0 else ("root" if idx == total - 1 and meta.get("subject") == meta.get("issuer_dn") else "intermediate")
            chain_entries.append({
                "position": idx,
                "role": role,
                "common_name": meta.get("common_name"),
                "subject": meta.get("subject"),
                "issuer": meta.get("issuer"),
                "not_before": meta.get("not_before_iso"),
                "not_after": meta.get("not_after_iso"),
                "algorithm": meta.get("algorithm"),
                "key_size": meta.get("key_size"),
                "signature_algo": meta.get("signature_algo"),
                "serial_number": meta.get("serial_number"),
                "fingerprint_sha256": meta.get("fingerprint_sha256"),
            })
    except Exception:
        pass
    return chain_entries


def inspect_tls_endpoint(connect_host: str, port: int, sni: str = None, timeout: float = 4.0) -> dict:
    """
    Perform passive standard TLS handshake against (connect_host, port) and inspect
    negotiated TLS parameters and X.509 certificate / chain metadata.
    """
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    try:
        ctx.set_alpn_protocols(["h2", "http/1.1"])
    except Exception:
        pass

    sock = None
    ssock = None
    try:
        sock = socket.create_connection((connect_host, port), timeout=timeout)
        ssock = ctx.wrap_socket(sock, server_hostname=sni)

        tls_version = ssock.version()
        cipher_info = ssock.cipher()
        cipher_suite = cipher_info[0] if cipher_info else None
        cipher_bits = cipher_info[2] if cipher_info and len(cipher_info) > 2 else None
        try:
            alpn = ssock.selected_alpn_protocol()
        except Exception:
            alpn = None

        peer_ip = None
        try:
            peer_ip = ssock.getpeername()[0]
        except Exception:
            peer_ip = connect_host

        der_cert = ssock.getpeercert(binary_form=True)
        cert_meta = None
        chain = _extract_chain_entries(ssock)
        if der_cert:
            cert_obj = x509.load_der_x509_certificate(der_cert)
            cert_meta = extract_certificate_metadata(cert_obj, source_origin="tls_handshake", fallback_cn=sni or connect_host)
            if not chain and cert_meta:
                chain = [{
                    "position": 0,
                    "role": "leaf",
                    "common_name": cert_meta.get("common_name"),
                    "subject": cert_meta.get("subject"),
                    "issuer": cert_meta.get("issuer"),
                    "not_before": cert_meta.get("not_before_iso"),
                    "not_after": cert_meta.get("not_after_iso"),
                    "algorithm": cert_meta.get("algorithm"),
                    "key_size": cert_meta.get("key_size"),
                    "signature_algo": cert_meta.get("signature_algo"),
                    "serial_number": cert_meta.get("serial_number"),
                    "fingerprint_sha256": cert_meta.get("fingerprint_sha256"),
                }]

        return {
            "ok": True,
            "connected_ip": peer_ip,
            "port": port,
            "tls_version": tls_version,
            "cipher_suite": cipher_suite,
            "cipher_bits": cipher_bits,
            "alpn_protocol": alpn,
            "cert": cert_meta,
            "certificate_chain": chain,
            "error": None,
        }
    except Exception as e:
        return {
            "ok": False,
            "connected_ip": connect_host,
            "port": port,
            "tls_version": None,
            "cipher_suite": None,
            "cipher_bits": None,
            "alpn_protocol": None,
            "cert": None,
            "certificate_chain": [],
            "error": str(e),
        }
    finally:
        if ssock:
            try:
                ssock.close()
            except Exception:
                pass
        if sock:
            try:
                sock.close()
            except Exception:
                pass


def build_provenance(cert_meta: dict, tls_info: dict, resolved_ips: list, reverse_dns: str) -> dict:
    """Clearly distinguish certificate-derived, TLS-observed, DNS-resolved, and unavailable attributes."""
    from_cert = []
    from_tls = []
    from_dns = []
    unavailable = []

    cert_fields = [
        "common_name", "subject", "issuer", "issuer_dn", "san",
        "not_before", "not_after", "algorithm", "key_size",
        "signature_algo", "serial_number", "fingerprint_sha256", "fingerprint_sha1",
    ]
    for f in cert_fields:
        if cert_meta and cert_meta.get(f) not in (None, "", []):
            from_cert.append(f)
        else:
            unavailable.append(f"cert.{f}")

    if tls_info and tls_info.get("certificate_chain"):
        from_cert.append("certificate_chain")
    else:
        unavailable.append("cert.certificate_chain")

    for f in ("tls_version", "cipher_suite", "cipher_bits", "alpn_protocol"):
        if tls_info and tls_info.get(f) not in (None, ""):
            from_tls.append(f)
        else:
            unavailable.append(f"tls.{f}")

    if resolved_ips:
        from_dns.append("resolved_ips")
    else:
        unavailable.append("dns.resolved_ips")
    if reverse_dns:
        from_dns.append("reverse_dns")

    return {
        "from_certificate": from_cert,
        "from_tls_connection": from_tls,
        "from_dns": from_dns,
        "unavailable": unavailable,
    }


def _score_discovered_cert(classification: str, cert_meta: dict) -> tuple:
    algo = cert_meta.get("algorithm") or "Unknown"
    key_size = cert_meta.get("key_size") or 0
    expiry_days = cert_meta.get("expiry_days_left")
    cert_age = cert_meta.get("cert_age_days") or 0

    algo_ml = algo
    if algo == "RSA":
        algo_ml = f"RSA-{key_size}" if key_size in (1024, 2048, 3072, 4096) else "RSA-2048"

    disc_data = {
        "Current_Cryptographic_Algorithm": algo_ml,
        "Current_Key_Size": key_size if key_size else 2048,
        "Crypto_Purpose": "TLS",
        "Certificate_Age_Days": cert_age,
        "Certificate_Expiry_Days": expiry_days if expiry_days is not None else 90,
        "Asset_Type": f"{classification} TLS",
        "Internet_Facing": "Yes",
        "Criticality": "High" if (key_size and key_size < 2048) or (expiry_days is not None and expiry_days <= 30) else "Medium",
        "Business_Impact": "Medium",
        "Data_Sensitivity": "Confidential",
        "Blast_Radius": "High" if (expiry_days is not None and expiry_days < 30) else "Medium",
        "Legacy_System": "Yes" if (key_size and key_size < 2048) else "No",
        "Environment": "Production",
    }
    return compute_quantum_risk(disc_data)


def discover_target(raw_input: str, port_override: int = None, probe_all_ips: bool = True, timeout: float = 4.0) -> dict:
    """
    Passive cryptographic discovery for an authorized domain, hostname, or IP.
    Never invents missing fields and cleanly separates cert, TLS, DNS, and unavailable data.
    """
    classification, host, parsed_port = parse_target(raw_input)
    port = int(port_override) if port_override else parsed_port
    scanned_at = utc_now_iso()

    resolved_ips = []
    reverse_dns = None
    errors = []

    if classification in ("IPv4 Address", "IPv6 Address"):
        resolved_ips = [host]
        try:
            rev_host, _, _ = socket.gethostbyaddr(host)
            reverse_dns = rev_host
        except Exception:
            reverse_dns = None
        probe_hosts = [host]
        sni = reverse_dns if reverse_dns else None
    else:
        try:
            addr_info = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
            resolved_ips = list(dict.fromkeys(info[4][0] for info in addr_info if info and info[4]))
        except Exception as e:
            errors.append(f"DNS resolution failed: {e}")

        if not resolved_ips:
            return {
                "target": host,
                "port": port,
                "classification": classification,
                "scanned_at": scanned_at,
                "scan_status": "failed",
                "resolved_ips": [],
                "reverse_dns": None,
                "https_available": False,
                "endpoints": [],
                "errors": errors or ["Could not resolve target hostname."],
            }

        probe_hosts = resolved_ips[:3] if probe_all_ips else resolved_ips[:1]
        sni = host

    endpoints_by_fp = {}
    tls_errors = []
    successful_probes = 0

    for ip_addr in probe_hosts:
        tls_res = inspect_tls_endpoint(ip_addr, port, sni=sni, timeout=timeout)
        if not tls_res["ok"]:
            tls_errors.append(f"{ip_addr}:{port} - {tls_res['error']}")
            continue

        successful_probes += 1
        cert_meta = tls_res.get("cert")
        fp = cert_meta.get("fingerprint_sha256") if cert_meta else f"no-cert:{ip_addr}:{port}"

        if fp in endpoints_by_fp:
            endpoints_by_fp[fp]["endpoint_ips"].append(ip_addr)
            continue

        provenance = build_provenance(cert_meta, tls_res, resolved_ips, reverse_dns)

        if cert_meta:
            score, cat, pqc_rec, pri, dur = _score_discovered_cert(classification, cert_meta)
            cert_details = {
                **cert_meta,
                "tls_version": tls_res.get("tls_version"),
                "cipher_suite": tls_res.get("cipher_suite"),
                "cipher_bits": tls_res.get("cipher_bits"),
                "alpn_protocol": tls_res.get("alpn_protocol"),
                "certificate_chain": tls_res.get("certificate_chain") or [],
                "resolved_ips": resolved_ips,
                "endpoint_ip": tls_res.get("connected_ip"),
                "port": port,
                "reverse_dns": reverse_dns,
                "classification": classification,
                "https_available": True,
                "provenance": provenance,
            }
            endpoints_by_fp[fp] = {
                "endpoint_ips": [tls_res.get("connected_ip") or ip_addr],
                "port": port,
                "https_available": True,
                "tls_version": tls_res.get("tls_version"),
                "cipher_suite": tls_res.get("cipher_suite"),
                "cert": cert_details,
                "provenance": provenance,
                "asset_payload": {
                    "asset_name": cert_meta.get("common_name") or host,
                    "domain": host,
                    "resolved_ip": tls_res.get("connected_ip") or ip_addr,
                    "port": port,
                    "asset_type": f"{classification} TLS",
                    "algorithm": cert_meta.get("algorithm") or "Unknown",
                    "key_size": cert_meta.get("key_size"),
                    "purpose": "TLS",
                    "expiry_date": cert_meta.get("not_after") or "",
                    "cert_fingerprint": cert_meta.get("fingerprint_sha256"),
                    "serial_number": cert_meta.get("serial_number"),
                    "tls_version": tls_res.get("tls_version"),
                    "cipher_suite": tls_res.get("cipher_suite"),
                    "risk_score": score,
                    "risk_category": cat,
                    "migration_priority": pri,
                    "migration_duration": dur,
                    "pqc_recommendation": pqc_rec,
                    "source": "discovery",
                    "file_name": host if port == 443 else f"{host}:{port}",
                    "details": cert_details,
                },
            }
        else:
            # TLS succeeded without a peer certificate (unusual, partial)
            partial_details = {
                "tls_version": tls_res.get("tls_version"),
                "cipher_suite": tls_res.get("cipher_suite"),
                "resolved_ips": resolved_ips,
                "endpoint_ip": tls_res.get("connected_ip"),
                "port": port,
                "reverse_dns": reverse_dns,
                "classification": classification,
                "https_available": True,
                "note": "TLS connection succeeded but no peer certificate was presented.",
                "provenance": provenance,
            }
            endpoints_by_fp[fp] = {
                "endpoint_ips": [tls_res.get("connected_ip") or ip_addr],
                "port": port,
                "https_available": True,
                "tls_version": tls_res.get("tls_version"),
                "cipher_suite": tls_res.get("cipher_suite"),
                "cert": None,
                "provenance": provenance,
                "asset_payload": {
                    "asset_name": host,
                    "domain": host,
                    "resolved_ip": tls_res.get("connected_ip") or ip_addr,
                    "port": port,
                    "asset_type": f"{classification} TLS",
                    "algorithm": "Unknown",
                    "key_size": None,
                    "purpose": "TLS",
                    "expiry_date": "",
                    "cert_fingerprint": None,
                    "serial_number": None,
                    "tls_version": tls_res.get("tls_version"),
                    "cipher_suite": tls_res.get("cipher_suite"),
                    "risk_score": 50.0,
                    "risk_category": "Medium",
                    "migration_priority": "Medium",
                    "migration_duration": "1 - 3 Months",
                    "pqc_recommendation": "Inspect endpoint certificate configuration",
                    "source": "discovery",
                    "file_name": host if port == 443 else f"{host}:{port}",
                    "details": partial_details,
                },
            }

    endpoints = list(endpoints_by_fp.values())
    if successful_probes == 0:
        scan_status = "failed"
        errors.extend(tls_errors or [f"TLS connection failed on port {port}."])
    elif tls_errors or any(ep.get("cert") is None for ep in endpoints):
        scan_status = "partial"
        errors.extend(tls_errors)
    else:
        scan_status = "success"

    return {
        "target": host,
        "port": port,
        "classification": classification,
        "scanned_at": scanned_at,
        "scan_status": scan_status,
        "resolved_ips": resolved_ips,
        "reverse_dns": reverse_dns,
        "https_available": successful_probes > 0,
        "endpoints": endpoints,
        "errors": errors,
    }
