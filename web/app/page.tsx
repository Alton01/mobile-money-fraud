import { BuiltBy } from "@/components/built-by"
import { LiveDemo } from "@/components/live-demo"

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Mobile money fraud detection, live</h1>
        <p className="max-w-3xl text-muted-foreground">
          Watch FraudPred score a stream of transfers and cash-outs with two XGBoost models, an autoencoder that never
          saw fraud labels, and a one-line rule. Change the false-alarm cost to see the trade-off between catching fraud
          and bothering genuine customers.
        </p>
        <BuiltBy />
      </section>
      <LiveDemo />
    </div>
  )
}