from flask import Flask, render_template, request, jsonify, send_file
from flask_cors import CORS
import joblib
import pandas as pd
import os
import io

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(BASE_DIR, "Model1")

# Load models
pqc_model           = joblib.load(os.path.join(MODEL_DIR, "pqc_algorithm_model.pkl"))
quantum_risk_model  = joblib.load(os.path.join(MODEL_DIR, "quantum_risk_model.pkl"))
risk_category_model = joblib.load(os.path.join(MODEL_DIR, "risk_category_model.pkl"))

# Load preprocessors
preprocessor_pqc  = joblib.load(os.path.join(MODEL_DIR, "preprocessor_pqc.pkl"))
preprocessor_reg  = joblib.load(os.path.join(MODEL_DIR, "preprocessor_reg.pkl"))
preprocessor_risk = joblib.load(os.path.join(MODEL_DIR, "preprocessor_risk.pkl"))

# Feature columns (same across all preprocessors)
NUM_FEATURES = preprocessor_pqc.transformers_[0][2]
CAT_FEATURES = preprocessor_pqc.transformers_[1][2]
ALL_FEATURES = list(NUM_FEATURES) + list(CAT_FEATURES)

print("All models loaded. Features:", ALL_FEATURES)


def build_dataframe(data):
    """Build a single-row DataFrame from request data with correct dtypes."""
    row = {}
    for col in NUM_FEATURES:
        val = data.get(col)
        row[col] = float(val) if val is not None else 0.0
    for col in CAT_FEATURES:
        val = data.get(col)
        row[col] = str(val) if val is not None else ""
    return pd.DataFrame([row])


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/predict", methods=["POST"])
def predict():
    try:
        data = request.get_json()
        df = build_dataframe(data)

        # Run all three models
        X_reg  = preprocessor_reg.transform(df)
        X_risk = preprocessor_risk.transform(df)
        X_pqc  = preprocessor_pqc.transform(df)

        risk_score    = float(quantum_risk_model.predict(X_reg)[0])
        risk_category = str(risk_category_model.predict(X_risk)[0])
        pqc_algorithm = str(pqc_model.predict(X_pqc)[0])

        # Clamp score to 0-100
        risk_score = max(0.0, min(100.0, risk_score))

        # Post-processing: resolve contradiction between risk score and PQC recommendation.
        # If risk is high/critical but PQC model says No Change, derive recommendation
        # from the algorithm used — this keeps model outputs as the source of truth.
        if pqc_algorithm == "No Change" and risk_score >= 50:
            algo = data.get("Current_Cryptographic_Algorithm", "")
            purpose = data.get("Crypto_Purpose", "")
            signing_purposes = {"Code Signing", "Identity", "PKI", "Email Security"}
            if purpose in signing_purposes or "DSA" in algo or "ECDSA" in algo or "Ed25519" in algo:
                pqc_algorithm = "ML-DSA"
            else:
                pqc_algorithm = "ML-KEM"

        print(f"Score: {risk_score:.2f} | Category: {risk_category} | PQC: {pqc_algorithm}")

        return jsonify({
            "success": True,
            "quantum_risk_score": round(risk_score, 2),
            "risk_category": risk_category,
            "recommended_pqc_algorithm": pqc_algorithm,
        })

    except Exception as e:
        print("ERROR:", str(e))
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/predict-batch", methods=["POST"])
def predict_batch():
    try:
        if "file" not in request.files:
            return jsonify({"success": False, "error": "No file uploaded."}), 400

        f = request.files["file"]
        df = pd.read_excel(f)

        # Fill missing numeric cols with 0, categorical with empty string
        for col in NUM_FEATURES:
            if col not in df.columns:
                df[col] = 0.0
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)
        for col in CAT_FEATURES:
            if col not in df.columns:
                df[col] = ""
            df[col] = df[col].fillna("").astype(str)

        scores    = quantum_risk_model.predict(preprocessor_reg.transform(df[NUM_FEATURES + list(CAT_FEATURES)]))
        categories = risk_category_model.predict(preprocessor_risk.transform(df[NUM_FEATURES + list(CAT_FEATURES)]))
        pqcs      = pqc_model.predict(preprocessor_pqc.transform(df[NUM_FEATURES + list(CAT_FEATURES)]))

        results = []
        for i in range(len(df)):
            score = round(max(0.0, min(100.0, float(scores[i]))), 2)
            cat   = str(categories[i])
            pqc   = str(pqcs[i])
            # Same post-processing as single predict
            if pqc == "No Change" and score >= 50:
                algo    = str(df.iloc[i].get("Current_Cryptographic_Algorithm", ""))
                purpose = str(df.iloc[i].get("Crypto_Purpose", ""))
                signing = {"Code Signing", "Identity", "PKI", "Email Security"}
                pqc = "ML-DSA" if purpose in signing or any(x in algo for x in ["DSA","ECDSA","Ed25519"]) else "ML-KEM"
            results.append({"quantum_risk_score": score, "risk_category": cat, "recommended_pqc_algorithm": pqc})

        return jsonify({"success": True, "results": results})

    except Exception as e:
        print("BATCH ERROR:", str(e))
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/download-batch", methods=["POST"])
def download_batch():
    try:
        f = request.files["file"]
        df = pd.read_excel(f)

        for col in NUM_FEATURES:
            if col not in df.columns:
                df[col] = 0.0
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)
        for col in CAT_FEATURES:
            if col not in df.columns:
                df[col] = ""
            df[col] = df[col].fillna("").astype(str)

        scores     = quantum_risk_model.predict(preprocessor_reg.transform(df[NUM_FEATURES + list(CAT_FEATURES)]))
        categories = risk_category_model.predict(preprocessor_risk.transform(df[NUM_FEATURES + list(CAT_FEATURES)]))
        pqcs       = pqc_model.predict(preprocessor_pqc.transform(df[NUM_FEATURES + list(CAT_FEATURES)]))

        df["Quantum_Risk_Score"]          = [round(max(0.0, min(100.0, float(s))), 2) for s in scores]
        df["Risk_Category"]               = [str(c) for c in categories]
        df["Recommended_PQC_Algorithm"]   = [str(p) for p in pqcs]

        # Apply same post-processing
        for i in range(len(df)):
            if df.at[i, "Recommended_PQC_Algorithm"] == "No Change" and df.at[i, "Quantum_Risk_Score"] >= 50:
                algo    = str(df.at[i, "Current_Cryptographic_Algorithm"] if "Current_Cryptographic_Algorithm" in df.columns else "")
                purpose = str(df.at[i, "Crypto_Purpose"] if "Crypto_Purpose" in df.columns else "")
                signing = {"Code Signing", "Identity", "PKI", "Email Security"}
                df.at[i, "Recommended_PQC_Algorithm"] = "ML-DSA" if purpose in signing or any(x in algo for x in ["DSA","ECDSA","Ed25519"]) else "ML-KEM"

        out = io.BytesIO()
        df.to_excel(out, index=False)
        out.seek(0)
        return send_file(out, mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                         as_attachment=True, download_name="qsecure_batch_results.xlsx")

    except Exception as e:
        print("DOWNLOAD ERROR:", str(e))
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True)
