import { BuiltBy } from "@/components/built-by"

export default function Home() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Mobile money fraud detection</h1>
      <p className="max-w-3xl text-muted-foreground">
        FraudPred scores transfers and cash-outs for fraud and explains why. The live demo is coming next.
      </p>
      <BuiltBy />
    </section>
  )
}