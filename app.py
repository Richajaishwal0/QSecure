from flask import Flask, render_template, request, jsonify, send_file
from flask_cors import CORS
import joblib
import pandas as pd
import os
import io

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(os.path.dirname(BASE_DIR), "Model1")

preprocessor = joblib.load(os.path.join(MODEL_DIR, "preprocessor_reg.pkl"))
risk_model   = joblib.load(os.path.join(MODEL_DIR, "quantum_risk_model.pkl"))

NUM_FEATURES = list(preprocessor.transformers_[0][2])
CAT_FEATURES = list(preprocessor.transformers_[1][2])

print("Models loaded. n_features:", risk_model.n_features_in_)


def get_risk_category(score):
    if score >= 75:   return "Critical"
    elif score >= 50: return "High"
    elif score >= 25: return "Medium"
    else:             return "Low"


def build_dataframe(data):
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
        df   = build_dataframe(data)

        risk_score = float(risk_model.predict(preprocessor.transform(df))[0])
        risk_score = max(0.0, min(100.0, risk_score))

        risk_category = get_risk_category(risk_score)

        print(f"Score: {risk_score:.2f} | Category: {risk_category}")

        return jsonify({
            "success": True,
            "quantum_risk_score": round(risk_score, 2),
            "risk_category": risk_category,
        })

    except Exception as e:
        print("ERROR:", str(e))
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/predict-batch", methods=["POST"])
def predict_batch():
    try:
        if "file" not in request.files:
            return jsonify({"success": False, "error": "No file uploaded."}), 400

        df = pd.read_excel(request.files["file"])

        for col in NUM_FEATURES:
            if col not in df.columns:
                df[col] = 0.0
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)
        for col in CAT_FEATURES:
            if col not in df.columns:
                df[col] = ""
            df[col] = df[col].fillna("").astype(str)

        scores = risk_model.predict(preprocessor.transform(df[NUM_FEATURES + CAT_FEATURES]))

        results = []
        for i, raw_score in enumerate(scores):
            score   = round(max(0.0, min(100.0, float(raw_score))), 2)
            results.append({
                "quantum_risk_score": score,
                "risk_category":      get_risk_category(score),
            })

        return jsonify({"success": True, "results": results})

    except Exception as e:
        print("BATCH ERROR:", str(e))
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/download-batch", methods=["POST"])
def download_batch():
    try:
        df = pd.read_excel(request.files["file"])

        for col in NUM_FEATURES:
            if col not in df.columns:
                df[col] = 0.0
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)
        for col in CAT_FEATURES:
            if col not in df.columns:
                df[col] = ""
            df[col] = df[col].fillna("").astype(str)

        scores = risk_model.predict(preprocessor.transform(df[NUM_FEATURES + CAT_FEATURES]))

        df["Quantum_Risk_Score"] = [round(max(0.0, min(100.0, float(s))), 2) for s in scores]
        df["Risk_Category"]      = df["Quantum_Risk_Score"].apply(get_risk_category)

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
