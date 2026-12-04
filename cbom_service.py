import json
import os
import re
import uuid

import jsonschema
from referencing import Registry, Resource

from db_models import classify_expiry_status, to_iso_utc, utc_now_iso
from predictor import select_single_pqc_replacement

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SCHEMA_DIR = os.path.join(BASE_DIR, "schemas")

_VALIDATOR_CACHE = None


def _get_cyclonedx_validator():
    global _VALIDATOR_CACHE
    if _VALIDATOR_CACHE is not None:
        return _VALIDATOR_CACHE

    bom_path = os.path.join(SCHEMA_DIR, "bom-1.6.schema.json")
    spdx_path = os.path.join(SCHEMA_DIR, "spdx.schema.json")
    jsf_path = os.path.join(SCHEMA_DIR, "jsf-0.82.schema.json")

    with open(bom_path, "r", encoding="utf-8") as f:
        bom_schema = json.load(f)
    with open(spdx_path, "r", encoding="utf-8") as f:
        spdx_schema = json.load(f)
    with open(jsf_path, "r", encoding="utf-8") as f:
        jsf_schema = json.load(f)

    registry = Registry().with_resources([
        ("http://cyclonedx.org/schema/bom-1.6.schema.json", Resource.from_contents(bom_schema)),
        ("http://cyclonedx.org/schema/spdx.schema.json", Resource.from_contents(spdx_schema)),
        ("http://cyclonedx.org/schema/jsf-0.82.schema.json", Resource.from_contents(jsf_schema)),
        ("spdx.schema.json", Resource.from_contents(spdx_schema)),
        ("jsf-0.82.schema.json", Resource.from_contents(jsf_schema)),
    ])

    _VALIDATOR_CACHE = jsonschema.Draft7Validator(
        bom_schema,
        registry=registry,
        format_checker=jsonschema.FormatChecker(),
    )
    return _VALIDATOR_CACHE


def _slug(text: str) -> str:
    return re.sub(r"[^a-zA-Z0-9._-]+", "-", str(text or "unknown")).strip("-").lower() or "unknown"


def _map_algorithm_properties(algo_raw: str, key_size=None, is_signature: bool = False) -> dict:
    """
    Map an observed algorithm string + key size to CycloneDX 1.6 algorithmProperties.
    Only populates fields that can be factually determined.
    """
    s = (algo_raw or "").strip()
    upper = s.upper()
    props = {}

    ks = None
    try:
        if key_size is not None and int(key_size) > 0:
            ks = int(key_size)
    except (ValueError, TypeError):
        ks = None

    # Signature algorithms (e.g. sha256WithRSAEncryption, ecdsa-with-SHA256)
    if is_signature or "WITH" in upper or "ECDSA" in upper:
        props["primitive"] = "signature"
        props["cryptoFunctions"] = ["sign", "verify"]
        if "SHA1" in upper or "MD5" in upper:
            props["classicalSecurityLevel"] = 0
            props["nistQuantumSecurityLevel"] = 0
        elif "SHA256" in upper or "SHA-256" in upper:
            props["classicalSecurityLevel"] = 128
            props["nistQuantumSecurityLevel"] = 0
        elif "SHA384" in upper or "SHA-384" in upper:
            props["classicalSecurityLevel"] = 192
            props["nistQuantumSecurityLevel"] = 0
        elif "SHA512" in upper or "SHA-512" in upper:
            props["classicalSecurityLevel"] = 256
            props["nistQuantumSecurityLevel"] = 0
        return props

    if any(k in upper for k in ("ML-KEM", "KYBER")):
        props["primitive"] = "kem"
        props["cryptoFunctions"] = ["keygen", "encapsulate", "decapsulate"]
        props["nistQuantumSecurityLevel"] = 5 if "1024" in upper else (1 if "512" in upper else 3)
        return props

    if any(k in upper for k in ("ML-DSA", "DILITHIUM", "SLH-DSA", "SPHINCS", "FALCON")):
        props["primitive"] = "signature"
        props["cryptoFunctions"] = ["keygen", "sign", "verify"]
        props["nistQuantumSecurityLevel"] = 3
        return props

    if "RSA" in upper:
        props["primitive"] = "pke"
        props["cryptoFunctions"] = ["keygen", "encrypt", "decrypt", "sign", "verify"]
        if ks:
            if ks >= 4096:
                props["classicalSecurityLevel"] = 152
            elif ks >= 3072:
                props["classicalSecurityLevel"] = 128
            elif ks >= 2048:
                props["classicalSecurityLevel"] = 112
            else:
                props["classicalSecurityLevel"] = 80
        props["nistQuantumSecurityLevel"] = 0
        return props

    if any(k in upper for k in ("ECC", "ECDSA", "ECDH", "SECP", "PRIME256", "ED25519", "ED448")):
        props["primitive"] = "signature" if ("ECDSA" in upper or "ED25519" in upper or "ED448" in upper) else "key-agree"
        if "SECP256R1" in upper or "PRIME256V1" in upper or "P-256" in upper:
            props["curve"] = "secp256r1"
            props["classicalSecurityLevel"] = 128
        elif "SECP384R1" in upper or "P-384" in upper:
            props["curve"] = "secp384r1"
            props["classicalSecurityLevel"] = 192
        elif "SECP521R1" in upper or "P-521" in upper:
            props["curve"] = "secp521r1"
            props["classicalSecurityLevel"] = 256
        elif "ED25519" in upper:
            props["curve"] = "ed25519"
            props["classicalSecurityLevel"] = 128
        elif "ED448" in upper:
            props["curve"] = "ed448"
            props["classicalSecurityLevel"] = 224
        elif ks:
            props["classicalSecurityLevel"] = ks // 2
        props["nistQuantumSecurityLevel"] = 0
        return props

    if "DSA" in upper:
        props["primitive"] = "signature"
        if ks and ks >= 2048:
            props["classicalSecurityLevel"] = 112
        props["nistQuantumSecurityLevel"] = 0
        return props

    if "AES" in upper:
        if "GCM" in upper:
            props["primitive"] = "ae"
            props["mode"] = "gcm"
        elif "CBC" in upper:
            props["primitive"] = "block-cipher"
            props["mode"] = "cbc"
        elif "CCM" in upper:
            props["primitive"] = "ae"
            props["mode"] = "ccm"
        else:
            props["primitive"] = "block-cipher"
        if ks in (128, 192, 256):
            props["classicalSecurityLevel"] = ks
            props["nistQuantumSecurityLevel"] = 5 if ks == 256 else (3 if ks == 192 else 1)
        elif "256" in upper:
            props["classicalSecurityLevel"] = 256
            props["nistQuantumSecurityLevel"] = 5
        elif "128" in upper:
            props["classicalSecurityLevel"] = 128
            props["nistQuantumSecurityLevel"] = 1
        return props

    if "CHACHA" in upper:
        props["primitive"] = "ae" if "POLY1305" in upper else "stream-cipher"
        props["classicalSecurityLevel"] = 256
        props["nistQuantumSecurityLevel"] = 5
        return props

    if "SHA" in upper:
        props["primitive"] = "hash"
        if "384" in upper:
            props["classicalSecurityLevel"] = 192
            props["nistQuantumSecurityLevel"] = 3
        elif "256" in upper:
            props["classicalSecurityLevel"] = 128
            props["nistQuantumSecurityLevel"] = 2
        elif "512" in upper:
            props["classicalSecurityLevel"] = 256
            props["nistQuantumSecurityLevel"] = 5
        return props

    props["primitive"] = "other"
    return props


def _normalize_tls_version(tls_ver: str) -> str:
    if not tls_ver:
        return "unknown"
    s = tls_ver.strip()
    m = re.search(r"(\d+\.\d+)", s)
    return m.group(1) if m else s


def _parse_cipher_suite_algorithms(cipher_suite: str) -> list:
    """Extract factual constituent algorithms from a standard TLS cipher suite name."""
    if not cipher_suite:
        return []
    u = cipher_suite.upper()
    algos = []
    if "AES_256_GCM" in u or "AES256-GCM" in u:
        algos.append(("AES-256-GCM", 256))
    elif "AES_128_GCM" in u or "AES128-GCM" in u:
        algos.append(("AES-128-GCM", 128))
    elif "AES_256_CBC" in u or "AES256-SHA" in u:
        algos.append(("AES-256-CBC", 256))
    elif "AES_128_CBC" in u or "AES128-SHA" in u:
        algos.append(("AES-128-CBC", 128))
    elif "CHACHA20_POLY1305" in u or "CHACHA20-POLY1305" in u:
        algos.append(("ChaCha20-Poly1305", 256))

    if "ECDHE" in u:
        algos.append(("ECDHE", None))
    elif "DHE" in u:
        algos.append(("DHE", None))

    if "SHA384" in u:
        algos.append(("SHA-384", None))
    elif "SHA256" in u:
        algos.append(("SHA-256", None))

    return algos


def validate_cbom(bom: dict) -> dict:
    """
    Validate a CycloneDX 1.6 CBOM dict against the official bom-1.6.schema.json
    and verify internal bom-ref / relationship integrity.
    """
    errors = []
    if not isinstance(bom, dict):
        return {
            "valid": False,
            "spec_version": "1.6",
            "errors": ["CBOM payload must be a JSON object."],
            "validated_at": utc_now_iso(),
        }

    try:
        validator = _get_cyclonedx_validator()
        for err in sorted(validator.iter_errors(bom), key=lambda e: list(e.path)):
            path_str = ".".join(str(p) for p in err.path) if err.path else "<root>"
            errors.append(f"Schema [{path_str}]: {err.message}")
    except Exception as e:
        errors.append(f"Schema validator initialization error: {str(e)}")

    components = bom.get("components") or []
    if len(components) == 0:
        errors.append("CBOM contains zero cryptographic components; at least one valid asset component is required.")

    # Verify bom-ref uniqueness & referential integrity
    seen_refs = set()
    meta_comp = (bom.get("metadata") or {}).get("component")
    if isinstance(meta_comp, dict) and meta_comp.get("bom-ref"):
        seen_refs.add(meta_comp["bom-ref"])

    for idx, comp in enumerate(components):
        ref = comp.get("bom-ref")
        if not ref:
            errors.append(f"Component at index {idx} ('{comp.get('name')}') is missing 'bom-ref'.")
            continue
        if ref in seen_refs:
            errors.append(f"Duplicate bom-ref detected: '{ref}'.")
        seen_refs.add(ref)

    # Check internal references inside cryptoProperties & dependencies
    for comp in components:
        cp = comp.get("cryptoProperties") or {}
        cert_p = cp.get("certificateProperties") or {}
        for field in ("signatureAlgorithmRef", "subjectPublicKeyRef"):
            target_ref = cert_p.get(field)
            if target_ref and target_ref not in seen_refs:
                errors.append(f"Broken {field} reference '{target_ref}' in '{comp.get('bom-ref')}'.")

        key_p = cp.get("relatedCryptoMaterialProperties") or {}
        if key_p.get("algorithmRef") and key_p["algorithmRef"] not in seen_refs:
            errors.append(f"Broken algorithmRef '{key_p['algorithmRef']}' in '{comp.get('bom-ref')}'.")

        proto_p = cp.get("protocolProperties") or {}
        for ref_item in proto_p.get("cryptoRefArray") or []:
            if ref_item not in seen_refs:
                errors.append(f"Broken protocol cryptoRefArray '{ref_item}' in '{comp.get('bom-ref')}'.")
        for cs in proto_p.get("cipherSuites") or []:
            for alg_ref in cs.get("algorithms") or []:
                if alg_ref not in seen_refs:
                    errors.append(f"Broken cipherSuite algorithm ref '{alg_ref}' in '{comp.get('bom-ref')}'.")

    for dep in bom.get("dependencies") or []:
        ref = dep.get("ref")
        if ref not in seen_refs:
            errors.append(f"Dependency ref '{ref}' does not exist in components.")
        for d_ref in dep.get("dependsOn") or []:
            if d_ref not in seen_refs:
                errors.append(f"Dependency target '{d_ref}' in '{ref}' does not exist in components.")

    return {
        "valid": len(errors) == 0,
        "spec_version": "1.6",
        "errors": errors,
        "validated_at": utc_now_iso(),
    }


def generate_cbom(assets: list, scope: str = "all") -> dict:
    """
    Build a CycloneDX 1.6 CBOM from a list of inventory asset dicts (plus optional cert details)
    and validate it against schemas/bom-1.6.schema.json.
    """
    exported_at = utc_now_iso()
    bom_serial = f"urn:uuid:{uuid.uuid4()}"

    if not assets:
        bom = {
            "$schema": "http://cyclonedx.org/schema/bom-1.6.schema.json",
            "bomFormat": "CycloneDX",
            "specVersion": "1.6",
            "serialNumber": bom_serial,
            "version": 1,
            "metadata": {
                "timestamp": exported_at,
                "tools": {
                    "components": [
                        {
                            "type": "application",
                            "name": "QSecure",
                            "version": "2.0.0",
                            "description": "ML-Based Quantum Risk Assessment and PQC Migration Planning System",
                        }
                    ]
                },
            },
            "components": [],
            "dependencies": [],
        }
        validation = validate_cbom(bom)
        return {
            "bom": bom,
            "validation": validation,
            "summary": {
                "spec_version": "1.6",
                "bom_serial_number": bom_serial,
                "exported_at": exported_at,
                "scope": scope,
                "asset_count": 0,
                "component_count": 0,
                "breakdown": {"certificates": 0, "keys": 0, "algorithms": 0, "protocols": 0, "applications": 0},
            },
        }

    components = []
    algo_registry = {}  # key -> bom-ref
    deps_map = {}       # bom-ref -> set of dependsOn bom-refs

    def ensure_dep(ref: str):
        if ref not in deps_map:
            deps_map[ref] = set()

    def register_algorithm(name: str, key_size=None, is_signature: bool = False, oid: str = None) -> str:
        norm_name = (name or "").strip()
        if not norm_name or norm_name.lower() == "unknown":
            return None
        ks_int = None
        try:
            if key_size is not None and int(key_size) > 0:
                ks_int = int(key_size)
        except (ValueError, TypeError):
            ks_int = None

        display_name = norm_name
        if ks_int and str(ks_int) not in norm_name and not is_signature:
            display_name = f"{norm_name}-{ks_int}"

        dedup_key = (display_name.lower(), "sig" if is_signature else "main", oid or "")
        if dedup_key in algo_registry:
            return algo_registry[dedup_key]

        bom_ref = f"algo-{_slug(display_name)}-{len(algo_registry) + 1}"
        algo_props = _map_algorithm_properties(norm_name, key_size=ks_int, is_signature=is_signature)
        crypto_props = {
            "assetType": "algorithm",
            "algorithmProperties": algo_props,
        }
        if oid:
            crypto_props["oid"] = oid

        comp_purpose = "Digital Signature" if is_signature else "Key Establishment"
        rec_pqc = select_single_pqc_replacement(norm_name, key_size=ks_int, purpose=comp_purpose, is_signature=is_signature)
        components.append({
            "type": "cryptographic-asset",
            "bom-ref": bom_ref,
            "name": display_name,
            "cryptoProperties": crypto_props,
            "properties": [{"name": "qsecure:recommendedPqc", "value": rec_pqc}],
        })
        ensure_dep(bom_ref)
        algo_registry[dedup_key] = bom_ref
        return bom_ref

    counts = {"certificates": 0, "keys": 0, "algorithms": 0, "protocols": 0, "applications": 0}
    root_depends = set()

    for asset in assets:
        aid = asset.get("id")
        asset_name = (asset.get("asset_name") or f"asset-{aid}").strip()
        source = asset.get("source") or "manual"
        details = asset.get("details") or {}
        if not details and asset.get("details_json"):
            try:
                details = json.loads(asset["details_json"]) if isinstance(asset["details_json"], str) else asset["details_json"]
            except Exception:
                details = {}

        algo = asset.get("algorithm")
        key_size = asset.get("key_size")
        expiry_date = asset.get("expiry_date") or details.get("not_after")
        not_before = details.get("not_before_iso") or details.get("not_before")
        not_after = details.get("not_after_iso") or expiry_date
        not_before_iso = to_iso_utc(not_before)
        not_after_iso = to_iso_utc(not_after)

        threshold = asset.get("alert_threshold_days") or 30
        expiry_info = classify_expiry_status(not_after_iso or expiry_date, threshold_days=threshold)

        # 1. Main Key Algorithm component (only if factual algorithm is known)
        key_algo_ref = register_algorithm(algo, key_size=key_size, is_signature=False)

        # 2. Signature Algorithm component (only if factually observed)
        sig_algo = details.get("signature_algo")
        sig_oid = details.get("signature_algo_oid")
        sig_algo_ref = register_algorithm(sig_algo, is_signature=True, oid=sig_oid) if sig_algo else None

        # 3. Key Material component (related-crypto-material) if algorithm is known
        key_ref = None
        if key_algo_ref:
            key_ref = f"key-asset-{aid}"
            is_sym = any(k in (algo or "").upper() for k in ("AES", "CHACHA"))
            rcm_props = {
                "type": "secret-key" if is_sym else "public-key",
                "algorithmRef": key_algo_ref,
            }
            if asset.get("cert_fingerprint") or details.get("fingerprint_sha256"):
                rcm_props["id"] = asset.get("cert_fingerprint") or details.get("fingerprint_sha256")
            elif asset.get("serial_number") or details.get("serial_number"):
                rcm_props["id"] = asset.get("serial_number") or details.get("serial_number")

            try:
                if key_size is not None and int(key_size) > 0:
                    rcm_props["size"] = int(key_size)
            except (ValueError, TypeError):
                pass

            if expiry_info["status"] == "expired":
                rcm_props["state"] = "deactivated"
            elif expiry_info["days_remaining"] is not None:
                rcm_props["state"] = "active"

            if not_before_iso:
                rcm_props["activationDate"] = not_before_iso
            if not_after_iso:
                rcm_props["expirationDate"] = not_after_iso

            key_label = f"{algo} ({key_size}-bit)" if key_size else str(algo)
            components.append({
                "type": "cryptographic-asset",
                "bom-ref": key_ref,
                "name": f"{asset_name} Key [{key_label}]",
                "cryptoProperties": {
                    "assetType": "related-crypto-material",
                    "relatedCryptoMaterialProperties": rcm_props,
                },
            })
            counts["keys"] += 1
            ensure_dep(key_ref)
            deps_map[key_ref].add(key_algo_ref)

        # 4. Certificate component (only when certificate attributes exist)
        cert_fp = asset.get("cert_fingerprint") or details.get("fingerprint_sha256")
        serial_no = asset.get("serial_number") or details.get("serial_number")
        issuer = details.get("issuer_dn") or details.get("issuer")
        subject = details.get("subject") or details.get("common_name") or (asset_name if source in ("certificate", "discovery") else None)
        has_cert = bool(source in ("certificate", "discovery") and (cert_fp or serial_no or issuer or not_after_iso))

        cert_ref = None
        if has_cert:
            fp_tag = (cert_fp[:12] if cert_fp else (serial_no[:12] if serial_no else str(aid)))
            cert_ref = f"cert-{aid}-{_slug(fp_tag)}"
            cert_props = {"certificateFormat": "X.509"}
            if subject:
                cert_props["subjectName"] = subject
            if issuer:
                cert_props["issuerName"] = issuer
            if not_before_iso:
                cert_props["notValidBefore"] = not_before_iso
            if not_after_iso:
                cert_props["notValidAfter"] = not_after_iso
            if sig_algo_ref:
                cert_props["signatureAlgorithmRef"] = sig_algo_ref
            if key_ref:
                cert_props["subjectPublicKeyRef"] = key_ref

            q_props = [
                {"name": "qsecure:assetId", "value": str(aid)},
                {"name": "qsecure:source", "value": str(source)},
            ]
            if asset.get("domain"):
                q_props.append({"name": "qsecure:domain", "value": str(asset["domain"])})
            if cert_fp:
                q_props.append({"name": "qsecure:fingerprintSha256", "value": str(cert_fp)})
            if serial_no:
                q_props.append({"name": "qsecure:serialNumber", "value": str(serial_no)})
            if asset.get("risk_score") is not None:
                q_props.append({"name": "qsecure:riskScore", "value": str(asset["risk_score"])})
            if asset.get("risk_category"):
                q_props.append({"name": "qsecure:riskCategory", "value": str(asset["risk_category"])})
            if asset.get("migration_priority"):
                q_props.append({"name": "qsecure:migrationPriority", "value": str(asset["migration_priority"])})
            if asset.get("pqc_recommendation"):
                single_pqc = select_single_pqc_replacement(
                    algo or asset_name,
                    key_size=key_size,
                    purpose=asset.get("purpose") or "TLS",
                ) if any(tok in str(asset["pqc_recommendation"]) for tok in ("/", ";", " or ")) else asset["pqc_recommendation"]
                q_props.append({"name": "qsecure:pqcRecommendation", "value": str(single_pqc)})
            q_props.append({"name": "qsecure:expiryStatus", "value": expiry_info["status"]})
            if expiry_info["days_remaining"] is not None:
                q_props.append({"name": "qsecure:daysRemaining", "value": str(expiry_info["days_remaining"])})

            components.append({
                "type": "cryptographic-asset",
                "bom-ref": cert_ref,
                "name": asset_name,
                "cryptoProperties": {
                    "assetType": "certificate",
                    "certificateProperties": cert_props,
                },
                "properties": q_props,
            })
            counts["certificates"] += 1
            ensure_dep(cert_ref)
            if key_ref:
                deps_map[cert_ref].add(key_ref)
            if sig_algo_ref:
                deps_map[cert_ref].add(sig_algo_ref)
            root_depends.add(cert_ref)

        # 5. TLS Protocol component (only if TLS version was genuinely observed)
        tls_ver = asset.get("tls_version") or details.get("tls_version")
        cipher_suite = asset.get("cipher_suite") or details.get("cipher_suite")
        if tls_ver:
            proto_ref = f"tls-{aid}"
            proto_props = {
                "type": "tls",
                "version": _normalize_tls_version(tls_ver),
            }
            cs_algo_refs = []
            if cipher_suite:
                for cs_algo_name, cs_bits in _parse_cipher_suite_algorithms(cipher_suite):
                    aref = register_algorithm(cs_algo_name, key_size=cs_bits, is_signature=False)
                    if aref:
                        cs_algo_refs.append(aref)
                cs_obj = {"name": cipher_suite}
                if cs_algo_refs:
                    cs_obj["algorithms"] = cs_algo_refs
                proto_props["cipherSuites"] = [cs_obj]

            if cert_ref:
                proto_props["cryptoRefArray"] = [cert_ref]

            host_label = asset.get("domain") or asset_name
            port_val = asset.get("port") or 443
            components.append({
                "type": "cryptographic-asset",
                "bom-ref": proto_ref,
                "name": f"{tls_ver} Endpoint ({host_label}:{port_val})",
                "cryptoProperties": {
                    "assetType": "protocol",
                    "protocolProperties": proto_props,
                },
            })
            counts["protocols"] += 1
            ensure_dep(proto_ref)
            if cert_ref:
                deps_map[proto_ref].add(cert_ref)
            for aref in cs_algo_refs:
                deps_map[proto_ref].add(aref)
            root_depends.add(proto_ref)

        # 6. Non-certificate asset anchor (CSV / manual / failed discovery without cert)
        if not cert_ref and not tls_ver:
            app_ref = f"asset-{aid}"
            q_props = [
                {"name": "qsecure:assetId", "value": str(aid)},
                {"name": "qsecure:assetType", "value": str(asset.get("asset_type") or "Asset")},
                {"name": "qsecure:source", "value": str(source)},
            ]
            if asset.get("purpose"):
                q_props.append({"name": "qsecure:purpose", "value": str(asset["purpose"])})
            if asset.get("risk_score") is not None:
                q_props.append({"name": "qsecure:riskScore", "value": str(asset["risk_score"])})
            if asset.get("risk_category"):
                q_props.append({"name": "qsecure:riskCategory", "value": str(asset["risk_category"])})

            components.append({
                "type": "application",
                "bom-ref": app_ref,
                "name": asset_name,
                "properties": q_props,
            })
            counts["applications"] += 1
            ensure_dep(app_ref)
            if key_ref:
                deps_map[app_ref].add(key_ref)
            elif key_algo_ref:
                deps_map[app_ref].add(key_algo_ref)
            root_depends.add(app_ref)

    counts["algorithms"] = len(algo_registry)
    root_ref = "qsecure-inventory-scope"
    dependencies = [{"ref": root_ref, "dependsOn": sorted(root_depends)}]
    for ref, dep_set in deps_map.items():
        dependencies.append({"ref": ref, "dependsOn": sorted(dep_set)})

    bom = {
        "$schema": "http://cyclonedx.org/schema/bom-1.6.schema.json",
        "bomFormat": "CycloneDX",
        "specVersion": "1.6",
        "serialNumber": bom_serial,
        "version": 1,
        "metadata": {
            "timestamp": exported_at,
            "tools": {
                "components": [
                    {
                        "type": "application",
                        "name": "QSecure",
                        "version": "2.0.0",
                        "description": "ML-Based Quantum Risk Assessment and PQC Migration Planning System",
                    }
                ]
            },
            "component": {
                "type": "application",
                "bom-ref": root_ref,
                "name": "QSecure Cryptographic Inventory",
                "version": "1.0.0",
            },
            "properties": [
                {"name": "qsecure:exportScope", "value": scope},
                {"name": "qsecure:assetCount", "value": str(len(assets))},
                {"name": "qsecure:componentCount", "value": str(len(components))},
            ],
        },
        "components": components,
        "dependencies": dependencies,
    }

    validation = validate_cbom(bom)
    return {
        "bom": bom,
        "validation": validation,
        "summary": {
            "spec_version": "1.6",
            "bom_serial_number": bom_serial,
            "exported_at": exported_at,
            "scope": scope,
            "asset_count": len(assets),
            "component_count": len(components),
            "dependency_count": len(dependencies),
            "breakdown": counts,
        },
    }
