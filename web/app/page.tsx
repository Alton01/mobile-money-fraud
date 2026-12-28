import { BuiltBy } from "@/components/built-by"
import { LiveDemo } from "@/components/live-demo"

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="space-y-3 flex flex-col w-full items-center text-center justify-center max-w-7xl">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Bank Fraud Detection, Live</h1>
        <p className="max-w-7xl ">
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