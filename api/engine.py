"""Scoring engine: loads the models once and scores fraudulent bank transactions."""

import json
from pathlib import Path

import numpy as np
import xgboost as xgb

MODELS_DIR = Path(__file__).parent / "models"

#_load_json and _load_booster read the five files from api/models once, when the API starts, so each request is fast.
def _load_json(name: str):
    return json.loads((MODELS_DIR / name).read_text())


def _load_booster(name: str) -> xgb.Booster:
    booster = xgb.Booster()
    booster.load_model(str(MODELS_DIR / name))
    return booster


# Load everything once, when the API starts
META = _load_json("app_meta.json")
AUTOENCODER = _load_json("autoencoder.json")
DEMO = _load_json("demo_transactions.json")
FAIR_MODEL = _load_booster("fraud_fair.json")
SMART_MODEL = _load_booster("fraud_smart.json")

FAIR_FEATURES = META["features"]["fair"]
SMART_FEATURES = META["features"]["smart"]
COST_TABLE = META["cost_table"]
REVIEW_COSTS = [row["review_cost"] for row in COST_TABLE["fair"]]
DEFAULT_REVIEW_COST = META["default_review_cost"]

# Autoencoder weights as NumPy arrays
AE_FEATURES = AUTOENCODER["features"]
AE_LAYERS = [(np.array(l["weight"]), np.array(l["bias"])) for l in AUTOENCODER["layers"]]
AE_MEAN = np.array(AUTOENCODER["mean"])
AE_SCALE = np.array(AUTOENCODER["scale"])
AE_LOG_INDEX = [AE_FEATURES.index(c) for c in AUTOENCODER["log_columns"]]
AE_NO_RELU = {2, len(AE_LAYERS) - 1}          # the bottleneck and the output layer have no ReLU

# Plain-English names for the explanation panels
FEATURE_LABELS = {
    "is_transfer": "Transaction type",
    "amount": "Amount",
    "hour": "Hour of day",
    "oldbalanceOrg": "Sender balance before",
    "orig_zero_balance": "Sender balance is zero",
    "empties_account": "Empties the sender's account",
    "amount_to_balance": "Share of sender's balance",
    "oldbalanceDest": "Recipient balance before",
    "dest_zero_balance": "Recipient balance is zero",
    "dest_prev_count": "Payments the recipient received before",
    "dest_prev_amount": "Total the recipient received before",
    "dest_hours_since_last": "Hours since the recipient last received money",
}

#RECIPIENT_PRESETS backs the form's two shortcuts: New recipient (never received money before) and
#  Regular recipient (the typical history of genuine recipients in the demo data).
def _recipient_presets() -> dict:
    # "Regular recipient" uses the typical history of genuine recipients in the demo data
    seen = [t for t in DEMO if t["isFraud"] == 0 and t["dest_prev_count"] > 0]
    def median(key):
        return float(np.median([t[key] for t in seen])) if seen else 0.0
    return {
        "new": {"dest_prev_count": 0, "dest_prev_amount": 0.0, "dest_hours_since_last": -1.0},
        "regular": {"dest_prev_count": int(median("dest_prev_count")),
                    "dest_prev_amount": round(median("dest_prev_amount"), 2),
                    "dest_hours_since_last": median("dest_hours_since_last")},
    }


RECIPIENT_PRESETS = _recipient_presets()

#build_features recreates the Colab features from the raw form fields with exactly the same rules:
def build_features(tx: dict) -> dict:
    """Turn the raw transaction fields into the model features, exactly as in Colab."""
    amount = float(tx["amount"])
    sender_balance = float(tx["oldbalanceOrg"])
    recipient_balance = float(tx["oldbalanceDest"])
    return {
        "is_transfer": 1.0 if tx["type"] == "TRANSFER" else 0.0,
        "amount": amount,
        "hour": float(tx["hour"]),
        "oldbalanceOrg": sender_balance,
        "orig_zero_balance": 1.0 if sender_balance == 0 else 0.0,
        "empties_account": 1.0 if amount > 0 and abs(amount - sender_balance) < 0.01 else 0.0,
        "amount_to_balance": min(amount / (sender_balance + 1), 1000.0),
        "oldbalanceDest": recipient_balance,
        "dest_zero_balance": 1.0 if recipient_balance == 0 else 0.0,
        "dest_prev_count": float(tx["dest_prev_count"]),
        "dest_prev_amount": float(tx["dest_prev_amount"]),
        "dest_hours_since_last": float(tx["dest_hours_since_last"]),
    }

#xgb_scores builds the feature table in the model's column order, gets each model's fraud probability,
# # and with pred_contribs=True gets the SHAP values,
def _xgb_scores(model: xgb.Booster, features: list, rows: list):
    matrix = xgb.DMatrix(np.array([[r[f] for f in features] for r in rows], dtype=np.float32),
                         feature_names=features)
    probabilities = model.predict(matrix)
    contributions = model.predict(matrix, pred_contribs=True)[:, :-1]   # drop the bias column
    return probabilities, contributions

#_autoencoder_scores is the NumPy autoencoder (log → scale → 6 layers → average squared rebuild error),
def _autoencoder_scores(rows: list) -> np.ndarray:
    x = np.array([[r[f] for f in AE_FEATURES] for r in rows], dtype=float)
    x[:, AE_LOG_INDEX] = np.log1p(np.clip(x[:, AE_LOG_INDEX], 0, None))
    z = (x - AE_MEAN) / AE_SCALE
    h = z
    for i, (weight, bias) in enumerate(AE_LAYERS):
        h = h @ weight.T + bias
        if i not in AE_NO_RELU:
            h = np.maximum(h, 0)
    return ((h - z) ** 2).mean(axis=1)

#_reasons sorts one transaction's SHAP values by size and returns the top 4,
#  with label, value, impact and "raises" or "lowers".
def _reasons(features: list, contributions: np.ndarray, row: dict, top: int = 4) -> list:
    order = np.argsort(-np.abs(contributions))[:top]
    return [{"feature": features[i], "label": FEATURE_LABELS[features[i]],
             "value": row[features[i]], "impact": round(float(contributions[i]), 3),
             "direction": "raises" if contributions[i] > 0 else "lowers"}
            for i in order if abs(contributions[i]) >= 0.01]


#cost_settings looks up the thresholds (and expected test results) for the chosen
#  false-alarm cost from the cost table. which is what the cost slider uses.
def cost_settings(review_cost: int) -> dict:
    """Thresholds and expected test results for one false-alarm cost."""
    i = REVIEW_COSTS.index(review_cost)
    return {name: rows[i] for name, rows in COST_TABLE.items()}

#_flag decides "flag" or "pass". A missing threshold (None) means "never flag at this cost".
def _flag(score: float, threshold) -> bool:
    return threshold is not None and score >= threshold


#score_transactions is the main function. It builds features for a whole batch at once, 
# scores them with FAIR, SMART and the autoencoder, applies the thresholds and the rule, and 
# returns one result per transaction.
def score_transactions(transactions: list, review_cost: int = DEFAULT_REVIEW_COST) -> list:
    """Score a list of raw transactions with every model."""
    rows = [build_features(t) for t in transactions]
    settings = cost_settings(review_cost)
    fair_p, fair_c = _xgb_scores(FAIR_MODEL, FAIR_FEATURES, rows)
    smart_p, smart_c = _xgb_scores(SMART_MODEL, SMART_FEATURES, rows)
    ae = _autoencoder_scores(rows)

    results = []
    for k, row in enumerate(rows):
        results.append({
            "features": row,
            "fair": {"score": float(fair_p[k]), "threshold": settings["fair"]["threshold"],
                     "flagged": _flag(float(fair_p[k]), settings["fair"]["threshold"]),
                     "reasons": _reasons(FAIR_FEATURES, fair_c[k], row)},
            "smart": {"score": float(smart_p[k]), "threshold": settings["smart"]["threshold"],
                      "flagged": _flag(float(smart_p[k]), settings["smart"]["threshold"]),
                      "reasons": _reasons(SMART_FEATURES, smart_c[k], row)},
            "autoencoder": {"score": float(ae[k]), "threshold": settings["autoencoder"]["threshold"],
                            "flagged": _flag(float(ae[k]), settings["autoencoder"]["threshold"])},
            "rule": {"flagged": row["empties_account"] == 1.0},
        })
    return results