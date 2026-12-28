# FraudPred: Mobile Money Fraud Detection

**Live app:** https://fraudpred.vercel.app
**API:** https://fraudpred-api.vercel.app (interactive docs: https://fraudpred-api.vercel.app/docs)
**Training notebook:** [notebooks/01_paysim_fraud_training.ipynb](notebooks/01_paysim_fraud_training.ipynb) ([open in Colab](https://colab.research.google.com/github/Alton01/mobile-money-fraud/blob/main/notebooks/01_paysim_fraud_training.ipynb))
**Built by:** Alton Obinna Okwuonu (https://altonobinna.com)

FraudPred scores mobile money transfers and cash-outs for fraud. It compares supervised models (XGBoost) with an unsupervised autoencoder and a one-line rule, chooses alert thresholds by cost, and explains every score in plain English with SHAP.

---

## Features

- **Live demo:** replays 2,000 test-period transactions as a stream, with a running scoreboard (frauds caught, missed, false alarms, fraud money stopped) for every check and a table of flagged cases.
- **Check a transaction:** type in your own transfer or cash-out (amount, hour, balances, recipient history) and get four verdicts with reasons.
- **Four checks side by side:** FAIR XGBoost (main detector), SMART XGBoost (smarter-fraudster test), an autoencoder trained without labels, and a simple rule.
- **Cost-based alerts:** change the cost of a false alarm and watch each model's alert line move.
- **Explanations:** SHAP shows which features raised or lowered each score.
- Light and dark mode, mobile-friendly, no accounts and no stored data.

## Data

- **Source:** Synthetic Financial Datasets for Fraud Detection (PaySim), Kaggle: https://www.kaggle.com/datasets/ealaxi/paysim1
- **What it is:** synthetic transactions from the PaySim simulator (Lopez-Rojas et al., 2016), built from one month of real logs of a mobile money service in an African country. No row is a real customer's payment.
- **Size:** 6,362,620 transactions, 8,213 frauds (0.13%). Fraud only occurs in TRANSFER and CASH_OUT, so the app scores only those types.
- The data is not stored in this repo (the CSV is 471 MB); the notebook reads it from Google Drive.

## Method

| Step | What we did |
|---|---|
| Exploration | Found fraud peaks at 2–5 a.m., fraud amounts capped at 10 million, and simulator quirks in the balances |
| Leakage check | Excluded after-payment balances; adding them lifted SMART PR-AUC from 0.45 to 0.78, proving the leak |
| Features | 12 features known at payment time, including recipient history built only from earlier transactions |
| Feature sets | FAIR (12 features), SMART (8 features, no account-emptying signals or zero-balance quirk) |
| Split | By time: train 70%, validation 15%, test 15%; models and thresholds chosen on validation, test used once |
| Benchmark | Rule: flag any payment that empties the sender's account |
| Supervised | Logistic regression, random forest, LightGBM, XGBoost (class-weighted) |
| Unsupervised | Isolation Forest and a PyTorch autoencoder (trained on a T4 GPU, labels never used) |
| Thresholds | Minimise missed fraud amount + review cost × false alarms (default review cost 1,000) |
| Explanations | SHAP values from XGBoost (`pred_contribs`) |

## Results on the test period (4,010 frauds)

| Check | Frauds caught | False alarms | Fraud money stopped |
|---|---|---|---|
| Rule: empties the account | 3,896 (97.2%) | 0 | 84.2% |
| **FAIR XGBoost (in app)** | **3,987 (99.4%)** | **0** | **98.6%** |
| **SMART XGBoost (in app)** | **3,206 (80.0%)** | 11,254 | 96.9% |
| Autoencoder, no labels (in app) | 3,393 (84.6%) | 94,231 | 97.2% |
| Isolation Forest, no labels | 3,858 (96.2%) | 157,000 | 99.0% |
| Random forest, FAIR | 3,994 (99.6%) | 0 | 99.7% |

**Key findings**
- One rule nearly solves PaySim fraud; machine learning adds value by catching the large frauds the rule misses, lifting money stopped from 84% to about 99%.
- Without the account-emptying signal, XGBoost still catches 80% of frauds from amount, hour, type and recipient behaviour.
- When labels exist, supervised models beat unsupervised ones by a wide margin; the unsupervised models catch fraud only by raising unworkable numbers of alerts.
- XGBoost was chosen over random forest because they tied on validation and random forest would be too large to deploy.

Full details are in the [model card](MODEL_CARD.md) and on the About page: https://fraudpred.vercel.app/about

## Tech stack

- **Data and training:** Python, pandas, NumPy, scikit-learn, XGBoost, LightGBM, PyTorch, Google Colab (T4 GPU)
- **API:** FastAPI, Pydantic, Uvicorn, NumPy (the autoencoder runs without PyTorch), deployed on Vercel
- **Website:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, next-themes, lucide-react, deployed on Vercel

## Project structure

```
mobile-money-fraud/
├── notebooks/
│   └── 01_paysim_fraud_training.ipynb   # exploration, features, training, testing, export
├── api/                                 # FastAPI backend
│   ├── main.py                          # routes and CORS
│   ├── engine.py                        # loads models, builds features, scores, explains
│   ├── schemas.py                       # request and response models
│   ├── requirements.txt
│   └── models/
│       ├── fraud_fair.json              # FAIR XGBoost model (12 features)
│       ├── fraud_smart.json             # SMART XGBoost model (8 features)
│       ├── autoencoder.json             # autoencoder weights and scaling
│       ├── app_meta.json                # thresholds, cost table, results, SHAP importance
│       └── demo_transactions.json       # 2,000 test-period transactions for the live demo
└── web/                                 # Next.js frontend
    ├── app/                             # live demo, check page, about page, icons
    ├── components/                      # live demo, check form, verdict panel, theme
    └── lib/                             # API client, formatting, brand
```

## API endpoints

| Method | Endpoint | What it returns |
|---|---|---|
| GET | `/` | Health check |
| GET | `/api/model-info` | Features, cost options and table, SHAP importance, results, presets |
| POST | `/api/score` | Four verdicts and reasons for one transaction |
| GET | `/api/demo?offset=0&limit=50&review_cost=1000` | A batch of scored demo transactions |
| GET | `/api/demo/random?kind=fraud` | A random fraud, genuine or any demo transaction |
| GET | `/api/demo/{id}` | One demo transaction, e.g. `TX00003` |

Example request for `/api/score`:

```json
{
  "transaction": {
    "type": "TRANSFER", "amount": 250000, "hour": 3,
    "oldbalanceOrg": 250000, "oldbalanceDest": 0,
    "dest_prev_count": 0, "dest_prev_amount": 0, "dest_hours_since_last": -1
  },
  "review_cost": 1000
}
```

## Run locally

Needs Python 3.12 and Node.js 20 or later.

```bash
git clone https://github.com/Alton01/mobile-money-fraud.git
cd mobile-money-fraud
```

**API** (terminal 1):

```bash
cd api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Runs at http://127.0.0.1:8000 (docs at http://127.0.0.1:8000/docs). On macOS, XGBoost needs OpenMP: `brew install libomp`.

**Website** (terminal 2):

```bash
cd web
npm install
npm run dev
```

Runs at http://localhost:3000 and uses http://127.0.0.1:8000 by default.

## Deployment

Two Vercel projects from this one repo:

| Project | Root directory | Environment variable |
|---|---|---|
| API | `api` | `ALLOWED_ORIGINS=https://fraudpred.vercel.app,http://localhost:3000` |
| Website | `web` | `NEXT_PUBLIC_API_URL=https://fraudpred-api.vercel.app` |

Every push to `main` redeploys both.

## Limitations

- PaySim is synthetic; its fraud is more predictable than real fraud.
- Some recipient signals may partly reflect simulator quirks.
- Senders almost never repeat, so customer-history features could not be built.
- Scores are risk scores, not calibrated probabilities.
- The review cost is an assumption; the app lets you explore other values.
- This is a portfolio project, not a real fraud check.

## Licence

MIT; see [LICENSE](LICENSE). PaySim data is credited to its authors and used under the terms on Kaggle.