"""FastAPI app creates the FastAPI app and its endpoints.."""

import os
import random
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

#Scoring engine: loads the models once and scores mobile money transactions.
import engine
from schemas import DemoItem, DemoResponse, ScoreRequest, ScoreResult

app = FastAPI(
    title="Mobile Money Fraud Detection API",
    version="1.0.0",
    description="Scores mobile money transfers and cash-outs with XGBoost (FAIR and SMART), "
                "an autoencoder and a simple rule. Trained on PaySim synthetic data.",
)

# Which websites may call this API (set ALLOWED_ORIGINS on Vercel, comma-separated)
origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["*"])

# makes sure the false-alarm cost is one of the ten precomputed values
def check_review_cost(review_cost: int) -> None:
    if review_cost not in engine.REVIEW_COSTS:
        raise HTTPException(status_code=422, detail=f"review_cost must be one of {engine.REVIEW_COSTS}")


def demo_item(tx: dict, review_cost: int) -> dict:
    return {"transaction": tx, "result": engine.score_transactions([tx], review_cost)[0]}


@app.get("/")
def health():
    return {"status": "ok", "service": "mobile-money-fraud-api",
            "models": ["fair", "smart", "autoencoder", "rule"], "demo_transactions": len(engine.DEMO)}


@app.get("/api/model-info")
def model_info():
    meta = engine.META
    return {
        "features": meta["features"],
        "feature_labels": engine.FEATURE_LABELS,
        "review_costs": engine.REVIEW_COSTS,
        "default_review_cost": engine.DEFAULT_REVIEW_COST,
        "cost_table": meta["cost_table"],
        "shap_importance": meta["shap_importance"],
        "validation_results": meta["validation_results"],
        "test_results": meta["test_results"],
        "data": meta["data"],
        "recipient_presets": engine.RECIPIENT_PRESETS,
        "demo_size": len(engine.DEMO),
    }


@app.post("/api/score", response_model=ScoreResult)
def score(request: ScoreRequest):
    check_review_cost(request.review_cost)
    return engine.score_transactions([request.transaction.model_dump()], request.review_cost)[0]


@app.get("/api/demo", response_model=DemoResponse)
def demo(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), review_cost: int = 1000):
    check_review_cost(review_cost)
    batch = engine.DEMO[offset:offset + limit]
    results = engine.score_transactions(batch, review_cost) if batch else []
    return {"total": len(engine.DEMO), "offset": offset, "review_cost": review_cost,
            "items": [{"transaction": t, "result": r} for t, r in zip(batch, results)]}


@app.get("/api/demo/random", response_model=DemoItem)
def demo_random(kind: Literal["fraud", "genuine", "any"] = "any", review_cost: int = 1000):
    check_review_cost(review_cost)
    pool = [t for t in engine.DEMO if kind == "any" or t["isFraud"] == (1 if kind == "fraud" else 0)]
    return demo_item(random.choice(pool), review_cost)


@app.get("/api/demo/{tx_id}", response_model=DemoItem)
def demo_one(tx_id: str, review_cost: int = 1000):
    check_review_cost(review_cost)
    tx = next((t for t in engine.DEMO if t["id"] == tx_id), None)
    if tx is None:
        raise HTTPException(status_code=404, detail=f"No demo transaction with id {tx_id}")
    return demo_item(tx, review_cost)