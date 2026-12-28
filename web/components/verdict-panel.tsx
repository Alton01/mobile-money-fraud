import { AlertTriangle, CheckCircle2, CircleCheck, CircleX } from "lucide-react"

import type { ModelResult, Reason, ScoreResult } from "@/lib/api"
import { MODEL_META, formatFeatureValue, formatNumber, formatRisk } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function DecisionBadge({ flagged, className }: { flagged: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        flagged
          ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
          : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
        className,
      )}
    >
      {flagged ? <AlertTriangle className="size-3.5" aria-hidden /> : <CheckCircle2 className="size-3.5" aria-hidden />}
      {flagged ? "Flagged" : "Passed"}
    </span>
  )
}

// Was the model right? Only shown for demo transactions, where the true answer is known
export function TruthMark({ flagged, isFraud }: { flagged: boolean; isFraud?: 0 | 1 }) {
  if (isFraud === undefined) return null
  const correct = flagged === (isFraud === 1)
  const text = correct ? "Correct" : isFraud === 1 ? "Missed a fraud" : "False alarm"
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium",
      correct ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400")}>
      {correct ? <CircleCheck className="size-3.5" aria-hidden /> : <CircleX className="size-3.5" aria-hidden />}
      {text}
    </span>
  )
}

function ReasonBars({ reasons }: { reasons: Reason[] }) {
  if (reasons.length === 0) return <p className="text-sm text-muted-foreground">No single feature stood out.</p>
  const biggest = Math.max(...reasons.map((r) => Math.abs(r.impact)))
  return (
    <ul className="space-y-2.5">
      {reasons.map((r) => {
        const width = `${Math.max(6, (Math.abs(r.impact) / biggest) * 100)}%`
        const raises = r.direction === "raises"
        return (
          <li key={r.feature} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span>
                {r.label}: <span className="font-medium">{formatFeatureValue(r.feature, r.value)}</span>
              </span>
              <span className={cn("shrink-0 tabular-nums text-xs font-semibold",
                raises ? "text-orange-700 dark:text-orange-400" : "text-emerald-700 dark:text-emerald-400")}>
                {raises ? "raises" : "lowers"} risk {raises ? "+" : "−"}{formatNumber(Math.abs(r.impact), 2)}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted">
              <div className={cn("h-1.5 rounded-full", raises ? "bg-orange-500" : "bg-emerald-500")} style={{ width }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function CardShell({ title, description, flagged, isFraud, children }: {
  title: string; description: string; flagged: boolean; isFraud?: 0 | 1; children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{title}</CardTitle>
          <DecisionBadge flagged={flagged} />
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {children}
        <TruthMark flagged={flagged} isFraud={isFraud} />
      </CardContent>
    </Card>
  )
}

function XgbCard({ model, result, isFraud }: { model: "fair" | "smart"; result: ModelResult; isFraud?: 0 | 1 }) {
  const meta = MODEL_META[model]
  return (
    <CardShell title={meta.name} description={meta.description} flagged={result.flagged} isFraud={isFraud}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-3xl font-semibold tabular-nums">{formatRisk(result.score)}</p>
        <p className="text-sm text-muted-foreground">
          risk score out of 100 · alert line{" "}
          {result.threshold === null ? "none at this cost" : formatRisk(result.threshold)}
        </p>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Why?</p>
        <ReasonBars reasons={result.reasons} />
      </div>
    </CardShell>
  )
}

function AutoencoderCard({ result, isFraud }: { result: ModelResult; isFraud?: 0 | 1 }) {
  const meta = MODEL_META.autoencoder
  const ratio = result.threshold ? result.score / result.threshold : null
  return (
    <CardShell title={meta.name} description={meta.description} flagged={result.flagged} isFraud={isFraud}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-3xl font-semibold tabular-nums">{formatNumber(result.score, 4)}</p>
        <p className="text-sm text-muted-foreground">
          unusualness (rebuild error) · alert line{" "}
          {result.threshold === null ? "none at this cost" : formatNumber(result.threshold, 4)}
        </p>
      </div>
      {ratio !== null && (
        <p className="text-sm text-muted-foreground">
          This transaction is <span className="font-medium text-foreground">{formatNumber(ratio, 1)}×</span> the alert
          line. It has no feature-by-feature reasons, because it never learned what fraud looks like.
        </p>
      )}
    </CardShell>
  )
}

function RuleCard({ flagged, isFraud }: { flagged: boolean; isFraud?: 0 | 1 }) {
  const meta = MODEL_META.rule
  return (
    <CardShell title={meta.name} description={meta.description} flagged={flagged} isFraud={isFraud}>
      <p className="text-sm">
        {flagged ? "This payment empties the sender's account." : "This payment does not empty the sender's account."}
      </p>
    </CardShell>
  )
}

export function VerdictPanel({ result, isFraud }: { result: ScoreResult; isFraud?: 0 | 1 }) {
  const flags = [result.fair.flagged, result.smart.flagged, result.autoencoder.flagged, result.rule.flagged]
  const count = flags.filter(Boolean).length
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{count} of 4</span> checks flag this transaction
        {isFraud !== undefined && (
          <> · it was actually <span className="font-medium text-foreground">{isFraud === 1 ? "fraud" : "genuine"}</span></>
        )}
        .
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <XgbCard model="fair" result={result.fair} isFraud={isFraud} />
        <XgbCard model="smart" result={result.smart} isFraud={isFraud} />
        <AutoencoderCard result={result.autoencoder} isFraud={isFraud} />
        <RuleCard flagged={result.rule.flagged} isFraud={isFraud} />
      </div>
    </div>
  )
}