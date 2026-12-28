// Talks to the FraudPred FastAPI backend

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000"

export type TransactionType = "TRANSFER" | "CASH_OUT"

export type RecipientHistory = {
  dest_prev_count: number
  dest_prev_amount: number
  dest_hours_since_last: number
}

export type TransactionInput = RecipientHistory & {
  type: TransactionType
  amount: number
  hour: number
  oldbalanceOrg: number
  oldbalanceDest: number
}

export type Reason = {
  feature: string
  label: string
  value: number
  impact: number
  direction: "raises" | "lowers"
}

export type ModelResult = {
  score: number
  threshold: number | null
  flagged: boolean
  reasons: Reason[]
}

export type ScoreResult = {
  features: Record<string, number>
  fair: ModelResult
  smart: ModelResult
  autoencoder: ModelResult
  rule: { flagged: boolean }
}

export type DemoTransaction = TransactionInput & {
  id: string
  step: number
  isFraud: 0 | 1
}

export type DemoItem = { transaction: DemoTransaction; result: ScoreResult }

export type DemoResponse = {
  total: number
  offset: number
  review_cost: number
  items: DemoItem[]
}

export type ModelKey = "fair" | "smart" | "autoencoder"


//CostRow and ModelInfo describe everything /api/model-info returns: cost options, thresholds per cost, 
// SHAP importance, the results tables, data facts and presets. The About page and the cost slider use these.
export type CostRow = {
  review_cost: number
  threshold: number | null
  "frauds caught": string
  "false alarms": number
  precision: number
  recall: number
  "fraud money stopped %": number
  "cost saved %": number
}

export type ResultRow = Record<string, string | number | null>

export type ModelInfo = {
  features: { fair: string[]; smart: string[] }
  feature_labels: Record<string, string>
  review_costs: number[]
  default_review_cost: number
  cost_table: Record<ModelKey, CostRow[]>
  shap_importance: { fair: Record<string, number>; smart: Record<string, number> }
  validation_results: ResultRow[]
  test_results: ResultRow[]
  data: {
    rows_total: number
    frauds_total: number
    rows_modelled: number
    splits: Record<"train" | "val" | "test", { rows: number; frauds: number; first_step: number; last_step: number }>
    fraud_rate_by_hour: Record<string, number>
  }
  recipient_presets: { new: RecipientHistory; regular: RecipientHistory }
  demo_size: number
}

// Turn a FastAPI error into one readable sentence
async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json()
    if (typeof body.detail === "string") return body.detail
    if (Array.isArray(body.detail)) {
      return body.detail.map((d: { msg?: string }) => (d.msg ?? "").replace(/^Value error, /, "")).join(" ")
    }
  } catch {
    // The body was not JSON; fall through to the generic message
  }
  return `The server replied with an error (${response.status}).`
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, init)
  if (!response.ok) throw new Error(await readError(response))
  return response.json() as Promise<T>
}

export function getModelInfo(signal?: AbortSignal) {
  return request<ModelInfo>("/api/model-info", { signal })
}

export function scoreTransaction(transaction: TransactionInput, reviewCost: number, signal?: AbortSignal) {
  return request<ScoreResult>("/api/score", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transaction, review_cost: reviewCost }),
    signal,
  })
}

export function getDemo(offset: number, limit: number, reviewCost: number, signal?: AbortSignal) {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit), review_cost: String(reviewCost) })
  return request<DemoResponse>(`/api/demo?${query}`, { signal })
}

export function getRandomDemo(kind: "fraud" | "genuine" | "any", reviewCost: number, signal?: AbortSignal) {
  const query = new URLSearchParams({ kind, review_cost: String(reviewCost) })
  return request<DemoItem>(`/api/demo/random?${query}`, { signal, cache: "no-store" })
}

export function getDemoById(id: string, reviewCost: number, signal?: AbortSignal) {
  return request<DemoItem>(`/api/demo/${encodeURIComponent(id)}?review_cost=${reviewCost}`, { signal })
}