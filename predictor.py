import pandas as pd
import numpy as np
import scipy.sparse as sp


def create_derived_features(df):
    df = df.copy()
    df["Business_Impact_Score"] = df["Business_Impact"].map({"Low": 1, "Medium": 2, "High": 3})
    df["Incident_Rate"]         = df["Historical_Security_Incidents"] / (df["Confidentiality_Lifetime_Years"] + 1)
    df["Upgrade_Failure_Rate"]  = 1 - df["Historical_Upgrade_Success_Rate"]
    df["Cost_Per_Hour"]         = df["Estimated_Migration_Cost_USD"] / (df["Estimated_Downtime_Hours"] + 1)
    df["Strong_Key"]            = (df["Current_Key_Size"] > 2048).astype(int)
    return df


class RiskScorePredictor:
    def __init__(self, model, preprocessor, thresholds, numerical_features):
        self.model              = model
        self.preprocessor       = preprocessor
        self.thresholds         = thresholds
        self.numerical_features = numerical_features

    def _cap_outliers(self, df):
        df = df.copy()
        for col in self.numerical_features:
            if col in df.columns:
                df[col] = df[col].clip(
                    lower=self.thresholds[col]["lower"],
                    upper=self.thresholds[col]["upper"]
                )
        return df

    def predict(self, raw_data):
        df = pd.DataFrame([raw_data]) if isinstance(raw_data, dict) else raw_data.copy()
        df = create_derived_features(df)
        df = self._cap_outliers(df)
        X = self.preprocessor.transform(df)
        X = X.toarray() if sp.issparse(X) else np.array(X)
        ir  = (df["Historical_Security_Incidents"] / (df["Confidentiality_Lifetime_Years"] + 1)).values.reshape(-1, 1)
        cph = (df["Estimated_Migration_Cost_USD"] / (df["Estimated_Downtime_Hours"] + 1)).values.reshape(-1, 1)
        sk  = (df["Current_Key_Size"] > 2048).astype(int).values.reshape(-1, 1)
        ufr = (1 - df["Historical_Upgrade_Success_Rate"]).values.reshape(-1, 1)
        return float(self.model.predict(np.hstack([X, ir, cph, sk, ufr]))[0])
