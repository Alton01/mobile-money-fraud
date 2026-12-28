import { Suspense } from "react"
import type { Metadata } from "next"

import { CheckForm } from "@/components/check-form"

export const metadata: Metadata = {
  title: "Check a transaction",
  description: "Type in a mobile money transfer or cash-out and see how each fraud model scores it, and why.",
}

export default function CheckPage() {
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Check a transaction</h1>
        <p className="max-w-3xl text-muted-foreground">
          Describe a transfer or cash-out and FraudPred scores it with two XGBoost models, an autoencoder and a simple
          rule, then explains the main reasons. Try changing the hour, the amount or whether it empties the account.
        </p>
      </section>
      <Suspense>
        <CheckForm />
      </Suspense>
    </div>
  )
}