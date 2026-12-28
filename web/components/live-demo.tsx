"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Info, Loader2, Pause, Play, RotateCcw } from "lucide-react"

import { getDemo, getModelInfo, type DemoItem, type ModelInfo, type ModelKey } from "@/lib/api"
import { MODEL_META, formatAmount, formatHour, formatNumber, formatPercent, formatRisk } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DecisionBadge } from "@/components/verdict-panel"

type Check = ModelKey | "rule"
const CHECKS: Check[] = ["fair", "smart", "autoencoder", "rule"]
const BATCH = 200

const SPEEDS = [
  { value: "1000", label: "Slow (1 per second)" },
  { value: "250", label: "Normal (4 per second)" },
  { value: "60", label: "Fast (about 16 per second)" },
]
const CHECK_ITEMS = CHECKS.map((c) => ({ value: c, label: MODEL_META[c].name }))

function message(err: unknown) {
  if (err instanceof TypeError) return "Could not reach the FraudPred server. Is the API running?"
  return err instanceof Error ? err.message : "Something went wrong."
}

export function LiveDemo() {
  const [info, setInfo] = useState<ModelInfo | null>(null)
  const [items, setItems] = useState<DemoItem[]>([])
  const [total, setTotal] = useState(0)
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState("250")
  const [check, setCheck] = useState<Check>("fair")
  const [reviewCost, setReviewCost] = useState(1000)
  const [error, setError] = useState<string | null>(null)
  const fetching = useRef(false)

  // Load the model facts and the first batch of demo transactions
  useEffect(() => {
    Promise.all([getModelInfo(), getDemo(0, BATCH, 1000)])
      .then(([modelInfo, demo]) => {
        setInfo(modelInfo)
        setReviewCost(modelInfo.default_review_cost)
        setItems(demo.items)
        setTotal(demo.total)
      })
      .catch((err) => setError(message(err)))
  }, [])

  // Fetch the next batch shortly before the stream runs out of loaded transactions
  useEffect(() => {
    if (fetching.current || items.length === 0 || items.length >= total || position < items.length - 40) return
    fetching.current = true
    getDemo(items.length, BATCH, 1000)
      .then((demo) => setItems((prev) => [...prev, ...demo.items]))
      .catch((err) => setError(message(err)))
      .finally(() => { fetching.current = false })
  }, [position, items.length, total])

  const finished = total > 0 && position >= total
  const active = playing && !finished

  // Play the stream: show one more transaction every tick (waits if the next batch is still loading)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => {
      setPosition((p) => (p < items.length ? p + 1 : p))
    }, Number(speed))
    return () => clearInterval(timer)
  }, [active, speed, items.length])

  // Alert lines for the chosen false-alarm cost (scores never change, only the lines move)
  const thresholds = useMemo(() => {
    if (!info) return null
    const i = info.review_costs.indexOf(reviewCost)
    return {
      fair: info.cost_table.fair[i].threshold,
      smart: info.cost_table.smart[i].threshold,
      autoencoder: info.cost_table.autoencoder[i].threshold,
    }
  }, [info, reviewCost])

  function flagged(item: DemoItem, c: Check): boolean {
    if (c === "rule") return item.result.rule.flagged
    const line = thresholds?.[c] ?? null
    return line !== null && item.result[c].score >= line
  }

  const shown = useMemo(() => items.slice(0, position), [items, position])

  // Running scoreboard for every check
  const scoreboard = useMemo(() => CHECKS.map((c) => {
    let caught = 0, missed = 0, falseAlarms = 0, fraudMoney = 0, stoppedMoney = 0
    for (const item of shown) {
      const isFlagged = flagged(item, c)
      const isFraud = item.transaction.isFraud === 1
      if (isFraud) {
        fraudMoney += item.transaction.amount
        if (isFlagged) { caught += 1; stoppedMoney += item.transaction.amount } else missed += 1
      } else if (isFlagged) falseAlarms += 1
    }
    return { check: c, caught, missed, falseAlarms, stopped: fraudMoney ? (stoppedMoney / fraudMoney) * 100 : 0 }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [shown, thresholds])

  const fraudsSeen = shown.filter((i) => i.transaction.isFraud === 1).length
  const flaggedCases = shown.filter((i) => flagged(i, check)).reverse()
  const recent = shown.slice(-8).reverse()
  const expected = info ? info.cost_table[check === "rule" ? "fair" : check][info.review_costs.indexOf(reviewCost)] : null
  const costItems = (info?.review_costs ?? [1000]).map((c) => ({ value: String(c), label: formatAmount(c) }))

  if (error && !info) {
    return (
      <Alert variant="destructive">
        <AlertTitle>The live demo could not start</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }
  if (!info) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 rounded-xl" />
        <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Controls */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setPlaying(!active)} disabled={finished}>
              {active ? <Pause aria-hidden /> : <Play aria-hidden />}
              {active ? "Pause" : finished ? "Finished" : position === 0 ? "Start the stream" : "Resume"}
            </Button>
            <Button variant="outline" onClick={() => { setPlaying(false); setPosition(0) }} disabled={position === 0}>
              <RotateCcw aria-hidden /> Reset
            </Button>
            <p className="text-sm text-muted-foreground tabular-nums">
              {formatNumber(position, 0)} of {formatNumber(total, 0)} transactions · {fraudsSeen} frauds so far
              {active && position >= items.length && (
                <Loader2 className="ml-2 inline size-4 animate-spin" aria-label="Loading more" />
              )}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="check">Flag cases with</Label>
              <Select items={CHECK_ITEMS} value={check} onValueChange={(v) => v && setCheck(v as Check)}>
                <SelectTrigger id="check" className="w-full sm:w-52"><SelectValue /></SelectTrigger>
                <SelectContent>{CHECK_ITEMS.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cost">False-alarm cost</Label>
              <Select items={costItems} value={String(reviewCost)} onValueChange={(v) => v && setReviewCost(Number(v))}>
                <SelectTrigger id="cost" className="w-full sm:w-36"><SelectValue /></SelectTrigger>
                <SelectContent>{costItems.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="speed">Speed</Label>
              <Select items={SPEEDS} value={speed} onValueChange={(v) => v && setSpeed(v)}>
                <SelectTrigger id="speed" className="w-full sm:w-48"><SelectValue /></SelectTrigger>
                <SelectContent>{SPEEDS.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Some transactions could not be loaded</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Scoreboard */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {scoreboard.map((s) => (
          <button
            key={s.check}
            type="button"
            onClick={() => setCheck(s.check)}
            className={cn("rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/50",
              s.check === check && "ring-2 ring-indigo-500")}
          >
            <p className="text-sm font-medium">{MODEL_META[s.check].name}</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">{s.caught}</p>
                <p className="text-xs text-muted-foreground">caught</p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular-nums text-red-700 dark:text-red-400">{s.missed}</p>
                <p className="text-xs text-muted-foreground">missed</p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">{formatNumber(s.falseAlarms, 0)}</p>
                <p className="text-xs text-muted-foreground">false alarms</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Fraud money stopped: {formatPercent(s.stopped)}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        {/* Incoming feed */}
        <Card>
          <CardHeader>
            <CardTitle>Incoming payments</CardTitle>
            <CardDescription>The 8 most recent, judged by the {MODEL_META[check].short} check.</CardDescription>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">Press Start to replay transactions from the test period.</p>
            ) : (
              <ul className="divide-y">
                {recent.map((item) => {
                  const t = item.transaction
                  return (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium tabular-nums">{formatAmount(t.amount)}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {t.type === "TRANSFER" ? "Transfer" : "Cash-out"} · {formatHour(t.hour)} · {t.id}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <DecisionBadge flagged={flagged(item, check)} />
                        <span className="text-xs text-muted-foreground">{t.isFraud ? "Actually fraud" : "Actually genuine"}</span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Flagged cases */}
        <Card>
          <CardHeader>
            <CardTitle>Flagged cases ({formatNumber(flaggedCases.length, 0)})</CardTitle>
            <CardDescription>
              Payments the {MODEL_META[check].short} check sent for review. Open one to see why.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {flaggedCases.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing flagged yet.</p>
            ) : (
              <div className="max-h-[420px] overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Hour</TableHead>
                      <TableHead className="text-right">Score</TableHead>
                      <TableHead>Truth</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {flaggedCases.slice(0, 100).map((item) => {
                      const t = item.transaction
                      const score = check === "rule" ? "–"
                        : check === "autoencoder" ? formatNumber(item.result.autoencoder.score, 3)
                        : formatRisk(item.result[check].score)
                      return (
                        <TableRow key={t.id}>
                          <TableCell className="font-mono text-xs">{t.id}</TableCell>
                          <TableCell>{t.type === "TRANSFER" ? "Transfer" : "Cash-out"}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatAmount(t.amount)}</TableCell>
                          <TableCell>{formatHour(t.hour)}</TableCell>
                          <TableCell className="text-right tabular-nums">{score}</TableCell>
                          <TableCell>
                            <span className={cn("text-xs font-medium", t.isFraud ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400")}>
                              {t.isFraud ? "Fraud ✓" : "False alarm"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Link href={`/check?id=${t.id}`} className="text-xs font-medium text-indigo-700 underline-offset-4 hover:underline dark:text-indigo-400">
                              Inspect
                            </Link>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Honest context */}
      <Alert>
        <Info aria-hidden />
        <AlertTitle>About this stream</AlertTitle>
        <AlertDescription>
          These are {formatNumber(total, 0)} real PaySim transactions from the test period, which the models never saw
          in training. The stream is enriched with fraud (about 15%) so flags appear often; in the full data only 0.13%
          of transactions are fraud.
          {expected && check !== "rule" && (
            <> On the whole test period at a false-alarm cost of {formatAmount(reviewCost)}, the {MODEL_META[check].short}{" "}
              check caught {expected["frauds caught"]} frauds with {formatNumber(expected["false alarms"], 0)} false alarms.</>
          )}
        </AlertDescription>
      </Alert>
    </div>
  )
}