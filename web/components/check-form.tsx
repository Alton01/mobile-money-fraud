"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Loader2, Shuffle, Wallet } from "lucide-react"

import {
  getDemoById, getModelInfo, getRandomDemo, scoreTransaction,
  type DemoItem, type ModelInfo, type ScoreResult, type TransactionInput, type TransactionType,
} from "@/lib/api"
import { formatAmount, formatHour } from "@/lib/format"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { VerdictPanel } from "@/components/verdict-panel"

type Recipient = "new" | "regular" | "custom"

type FormState = {
  type: TransactionType
  amount: string
  hour: number
  oldbalanceOrg: string
  oldbalanceDest: string
  recipient: Recipient
  dest_prev_count: string
  dest_prev_amount: string
  dest_hours_since_last: string
}

// A starting example: a 3 a.m. transfer that empties the account into a brand-new recipient
const DEFAULT_FORM: FormState = {
  type: "TRANSFER", amount: "250000", hour: 3, oldbalanceOrg: "250000", oldbalanceDest: "0",
  recipient: "new", dest_prev_count: "0", dest_prev_amount: "0", dest_hours_since_last: "-1",
}

const TYPE_ITEMS = [
  { value: "TRANSFER", label: "Transfer" },
  { value: "CASH_OUT", label: "Cash-out" },
]
const HOUR_ITEMS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: formatHour(h) }))
const RECIPIENT_ITEMS = [
  { value: "new", label: "New recipient (never received money)" },
  { value: "regular", label: "Regular recipient (typical history)" },
  { value: "custom", label: "Custom history" },
]

function message(err: unknown) {
  if (err instanceof TypeError) return "Could not reach the FraudPred server. Is the API running?"
  return err instanceof Error ? err.message : "Something went wrong."
}

export function CheckForm() {
  const searchParams = useSearchParams()
  const [info, setInfo] = useState<ModelInfo | null>(null)
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)
  const [reviewCost, setReviewCost] = useState(1000)
  const [result, setResult] = useState<ScoreResult | null>(null)
  const [truth, setTruth] = useState<{ id: string; isFraud: 0 | 1 } | null>(null)
  const [stale, setStale] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Load the cost options and recipient presets once
  useEffect(() => {
    getModelInfo().then((data) => {
      setInfo(data)
      setReviewCost(data.default_review_cost)
    }).catch((err) => setError(message(err)))
  }, [])

  // Open a demo transaction when the page is visited as /check?id=TX00012
  useEffect(() => {
    const id = searchParams.get("id")
    if (!id) return
    getDemoById(id, 1000).then(loadDemo).catch((err) => setError(message(err)))
  }, [searchParams])

  function update(changes: Partial<FormState>) {
    setForm((f) => ({ ...f, ...changes }))
    setTruth(null)               // once edited, the true answer no longer applies
    if (result) setStale(true)
  }

  function loadDemo(item: DemoItem) {
    const t = item.transaction
    setForm({
      type: t.type, amount: String(t.amount), hour: t.hour,
      oldbalanceOrg: String(t.oldbalanceOrg), oldbalanceDest: String(t.oldbalanceDest),
      recipient: "custom", dest_prev_count: String(t.dest_prev_count),
      dest_prev_amount: String(t.dest_prev_amount), dest_hours_since_last: String(t.dest_hours_since_last),
    })
    setResult(item.result)
    setTruth({ id: t.id, isFraud: t.isFraud })
    setStale(false)
    setError(null)
  }

  function toTransaction(): TransactionInput | string {
    const amount = Number(form.amount)
    const oldbalanceOrg = Number(form.oldbalanceOrg)
    const oldbalanceDest = Number(form.oldbalanceDest)
    if (!(amount > 0)) return "Enter an amount above 0."
    if (!(oldbalanceOrg >= 0) || !(oldbalanceDest >= 0)) return "Balances must be 0 or more."
    let history
    if (form.recipient === "custom") {
      history = {
        dest_prev_count: Math.round(Number(form.dest_prev_count)),
        dest_prev_amount: Number(form.dest_prev_amount),
        dest_hours_since_last: Number(form.dest_hours_since_last),
      }
      if ([history.dest_prev_count, history.dest_prev_amount, history.dest_hours_since_last].some(Number.isNaN)) {
        return "Fill in all three recipient history numbers."
      }
    } else {
      if (!info) return "Still loading the recipient presets. Try again in a moment."
      history = info.recipient_presets[form.recipient]
    }
    return { type: form.type, amount, hour: form.hour, oldbalanceOrg, oldbalanceDest, ...history }
  }

  async function check(cost = reviewCost) {
    const tx = toTransaction()
    if (typeof tx === "string") {
      setError(tx)
      return
    }
    setLoading(true)
    setError(null)
    try {
      setResult(await scoreTransaction(tx, cost))
      setStale(false)
    } catch (err) {
      setError(message(err))
    } finally {
      setLoading(false)
    }
  }

  async function loadRandom(kind: "fraud" | "genuine") {
    setLoading(true)
    setError(null)
    try {
      loadDemo(await getRandomDemo(kind, reviewCost))
    } catch (err) {
      setError(message(err))
    } finally {
      setLoading(false)
    }
  }

  function changeCost(value: string) {
    const cost = Number(value)
    setReviewCost(cost)
    if (result) check(cost)      // re-score at the new cost straight away
  }

  const costItems = (info?.review_costs ?? [1000]).map((c) => ({ value: String(c), label: formatAmount(c) }))

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,400px)_1fr]">
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Transaction details</CardTitle>
          <CardDescription>Amounts are in PaySim units. Only transfers and cash-outs are scored.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); check() }}>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="type">Type</Label>
                <Select items={TYPE_ITEMS} value={form.type} onValueChange={(v) => v && update({ type: v as TransactionType })}>
                  <SelectTrigger id="type" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TYPE_ITEMS.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="hour">Hour of day</Label>
                <Select items={HOUR_ITEMS} value={String(form.hour)} onValueChange={(v) => v && update({ hour: Number(v) })}>
                  <SelectTrigger id="hour" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {HOUR_ITEMS.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <Input id="amount" type="number" inputMode="decimal" min={0} step="any" value={form.amount}
                onChange={(e) => update({ amount: e.target.value })} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="sender">Sender balance before</Label>
                <Button type="button" variant="ghost" size="xs" onClick={() => update({ oldbalanceOrg: form.amount })}>
                  <Wallet aria-hidden /> Make it empty the account
                </Button>
              </div>
              <Input id="sender" type="number" inputMode="decimal" min={0} step="any" value={form.oldbalanceOrg}
                onChange={(e) => update({ oldbalanceOrg: e.target.value })} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="recipient-balance">Recipient balance before</Label>
              <Input id="recipient-balance" type="number" inputMode="decimal" min={0} step="any" value={form.oldbalanceDest}
                onChange={(e) => update({ oldbalanceDest: e.target.value })} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="recipient">Recipient history</Label>
              <Select items={RECIPIENT_ITEMS} value={form.recipient} onValueChange={(v) => v && update({ recipient: v as Recipient })}>
                <SelectTrigger id="recipient" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {RECIPIENT_ITEMS.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
                </SelectContent>
              </Select>
              {form.recipient === "regular" && info && (
                <p className="text-xs text-muted-foreground">
                  {info.recipient_presets.regular.dest_prev_count} earlier payments totalling{" "}
                  {formatAmount(info.recipient_presets.regular.dest_prev_amount)}, the last one{" "}
                  {info.recipient_presets.regular.dest_hours_since_last} hours ago.
                </p>
              )}
              {form.recipient === "custom" && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="space-y-1">
                    <Label htmlFor="prev-count" className="text-xs">Earlier payments</Label>
                    <Input id="prev-count" type="number" min={0} step={1} value={form.dest_prev_count}
                      onChange={(e) => update({ dest_prev_count: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="prev-amount" className="text-xs">Total received</Label>
                    <Input id="prev-amount" type="number" min={0} step="any" value={form.dest_prev_amount}
                      onChange={(e) => update({ dest_prev_amount: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="prev-hours" className="text-xs">Hours since last</Label>
                    <Input id="prev-hours" type="number" min={-1} step="any" value={form.dest_hours_since_last}
                      onChange={(e) => update({ dest_hours_since_last: e.target.value })} />
                  </div>
                  <p className="col-span-3 text-xs text-muted-foreground">
                    For a recipient who has never received money, use 0, 0 and −1.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="cost">Cost of one false alarm</Label>
              <Select items={costItems} value={String(reviewCost)} onValueChange={(v) => v && changeCost(v)}>
                <SelectTrigger id="cost" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {costItems.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Higher costs raise each model&apos;s alert line, so fewer payments are flagged.
              </p>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="animate-spin" aria-hidden />}
              Check transaction
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => loadRandom("fraud")}>
                <Shuffle aria-hidden /> Random fraud
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => loadRandom("genuine")}>
                <Shuffle aria-hidden /> Random genuine
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertTitle>Could not check this transaction</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {truth && (
          <p className="text-sm text-muted-foreground">
            Loaded demo transaction <span className="font-mono text-foreground">{truth.id}</span> from the test period.
            Change any value to see how the verdict moves.
          </p>
        )}
        {stale && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            You changed the details. Press <span className="font-medium">Check transaction</span> to update the verdict.
          </p>
        )}
        {loading && !result && (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56 rounded-xl" />)}
          </div>
        )}
        {result ? (
          <div className={stale ? "opacity-60" : undefined}>
            <VerdictPanel result={result} isFraud={truth?.isFraud} />
          </div>
        ) : (
          !loading && (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Fill in the details and press <span className="font-medium text-foreground">Check transaction</span>,
                or load a random fraud or genuine payment from the demo set.
              </CardContent>
            </Card>
          )
        )}
      </div>
    </div>
  )
}