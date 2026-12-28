import type { Metadata } from "next"
import Link from "next/link"

import { cn } from "@/lib/utils"
import { BuiltBy } from "@/components/built-by"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata: Metadata = {
  title: "About the model",
  description:
    "How FraudPred detects mobile money fraud: PaySim data, leakage checks, XGBoost versus an autoencoder, cost-based alerts, SHAP explanations and honest test results.",
}

type SectionProps = { title: string; description?: string; className?: string; children: React.ReactNode }

function Section({ title, description, className, children }: SectionProps) {
  return (
    <Card className={cn("w-full", className)}>
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3 text-sm leading-relaxed">{children}</CardContent>
    </Card>
  )
}

function SimpleTable({ head, rows, highlight }: { head: string[]; rows: string[][]; highlight?: number[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>{head.map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={cn("border-b last:border-0", highlight?.includes(i) && "bg-indigo-50 dark:bg-indigo-950/40")}>
              {r.map((c, j) => <td key={j} className={cn("py-2 pr-4", j === 0 && "font-medium")}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const CHECKS = [
  ["FAIR model (XGBoost)", "12 features known at the moment of payment, including whether it empties the account", "Main detector"],
  ["SMART model (XGBoost)", "8 features: amount, hour, type and recipient behaviour, without the account-emptying signals", "Second opinion for smarter fraudsters"],
  ["Autoencoder (PyTorch, no labels)", "Learned what normal payments look like and flags ones it cannot rebuild well", "Unsupervised comparison"],
  ["Simple rule", "Flags any payment that empties the sender's account", "Benchmark to beat"],
]

const SPLITS = [
  ["Train (earliest 70%)", "1 to 323", "1,951,895", "3,643", "0.19%"],
  ["Validation (next 15%)", "324 to 377", "410,437", "560", "0.14%"],
  ["Test (last 15%)", "378 to 743", "408,077", "4,010", "0.98%"],
]

const RESULTS = [
  ["Simple rule", "3,896 (97.2%)", "0", "84.2%"],
  ["FAIR XGBoost", "3,987 (99.4%)", "0", "98.6%"],
  ["SMART XGBoost", "3,206 (80.0%)", "11,254", "96.9%"],
  ["Autoencoder (no labels)", "3,393 (84.6%)", "94,231", "97.2%"],
  ["Isolation Forest (no labels, not in app)", "3,858 (96.2%)", "157,000", "99.0%"],
  ["Random forest, FAIR (not in app)", "3,994 (99.6%)", "0", "99.7%"],
]

const TOOLS = [
  ["Data and training", "Python, pandas, NumPy, scikit-learn, XGBoost, LightGBM, PyTorch, Google Colab (T4 GPU)"],
  ["API", "FastAPI, Pydantic, Uvicorn, NumPy (autoencoder runs without PyTorch), deployed on Vercel"],
  ["Website", "Next.js, TypeScript, Tailwind CSS, shadcn/ui, next-themes, deployed on Vercel"],
]

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-8">
      <section className="w-full space-y-3 text-center">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">About the model</h1>
        <p className="text-lg font-medium sm:text-xl">
          FraudPred scores mobile money transfers and cash-outs for fraud, explains its reasons, and chooses alerts by
          cost.
        </p>
        <p className="text-sm text-muted-foreground sm:text-base">
          This page explains the data, how the models were built and tested, what they achieved on transactions they
          never saw, and where they fall short.
        </p>
        <div className="flex justify-center">
          <BuiltBy />
        </div>
      </section>

      <Section title="The data" description="PaySim: synthetic mobile money transactions based on a real African service.">
        <p>
          PaySim is a research simulator built from one month of real financial logs of a mobile money service in an
          African country. It copies the real service&apos;s patterns and then adds fraud carried out by simulated
          fraudsters. No row is a real customer&apos;s payment, which is why it can be shared publicly.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>6,362,620</strong> transactions over about 31 days, with <strong>8,213 frauds (0.13%)</strong>.</li>
          <li>Fraud only appears in <strong>transfers and cash-outs</strong>: a fraudster takes over an account, transfers the money to a mule account, then cashes it out. The app therefore scores only those two types.</li>
          <li>Amounts are in PaySim units, because the dataset names no currency.</li>
        </ul>
      </Section>

      <Section title="The four checks" description="Two supervised models, one unsupervised model and a one-line rule.">
        <SimpleTable head={["Check", "What it looks at", "Role"]} rows={CHECKS} />
        <p>
          Supervised models learn from labelled examples of fraud. The autoencoder never saw a fraud label: it learned
          what normal payments look like and treats anything it cannot rebuild well as unusual. Comparing the two shows
          how much the labels are worth.
        </p>
      </Section>

      <Section title="Leakage: what we refused to use" description="Some columns looked brilliant for a bad reason.">
        <p>
          PaySim also records each account&apos;s balance <strong>after</strong> the payment. Frauds are cancelled in
          the simulator, so their after-payment balances do not move the way a normal payment&apos;s would, and a real
          system could not see them before approving the payment anyway. Adding them lifted the SMART model&apos;s
          validation PR-AUC from <strong>0.45 to 0.78</strong>, a sign the model was reading the answer rather than
          spotting fraud. FraudPred never uses them.
        </p>
        <p>
          A second quirk: nearly half of genuine transfers come from accounts showing a zero balance, because the
          simulator did not track them. A model learned that &ldquo;zero balance means genuine&rdquo;, so the SMART
          model in the app was retrained without that feature.
        </p>
      </Section>

      <Section title="Honest testing" description="Split by time, chosen on validation, tested once.">
        <SimpleTable head={["Split", "Hours (steps)", "Transactions", "Frauds", "Fraud rate"]} rows={SPLITS} />
        <p>
          The data was split by time, so every model is judged on payments from its future, as in real life. Models and
          alert lines were chosen using the validation period only, and the test period was used once, at the end. The
          test period has more fraud because genuine activity falls in the second half of PaySim&apos;s month while
          fraud continues, so results are always shown with that context.
        </p>
      </Section>

      <Section title="Results on the test period" description="4,010 frauds the models never saw, at a false-alarm cost of 1,000.">
        <SimpleTable head={["Check", "Frauds caught", "False alarms", "Fraud money stopped"]} rows={RESULTS} highlight={[1, 2]} />
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>One rule nearly solves PaySim fraud</strong>, because the simulated fraudsters almost always drain
            the account. Machine learning adds value by catching the large frauds the rule misses (PaySim splits thefts
            over 10 million into chunks that do not empty the account), lifting money stopped from 84% to about 99%.
          </li>
          <li>
            <strong>Without the account-emptying signal</strong>, the SMART model still catches 80% of frauds from
            amount, hour, type and recipient behaviour, with about one in five alerts being real fraud.
          </li>
          <li>
            <strong>Supervised beats unsupervised when labels exist.</strong> The autoencoder and Isolation Forest stop
            a lot of money only by raising tens of thousands of alerts, far more than a fraud team could review.
          </li>
          <li>
            Random forest matched XGBoost but would be hundreds of megabytes, too large to deploy, so XGBoost was used.
          </li>
        </ul>
      </Section>

      <Section title="Alerts chosen by cost" description="Why the alert line moves when you change the false-alarm cost.">
        <p>
          Each model gives a score; a real system needs a yes or no. Instead of a fixed 50% cut-off, FraudPred picks
          the alert line that costs least overall: a missed fraud costs its amount, and a false alarm costs a review fee
          (1,000 by default). Raising the review fee raises the line, so fewer genuine customers are disturbed but more
          fraud slips through. The lines for ten different fees were chosen on validation and measured on the test
          period, which is what the cost control in the app uses.
        </p>
        <p>
          Scores are shown out of 100 but are not true probabilities: the models were trained to give fraud extra
          weight, so treat them as risk scores to compare, not percentages.
        </p>
      </Section>

      <Section title="Explanations" description="SHAP values show how each feature pushed a score up or down.">
        <p>
          For the two XGBoost models, every score comes with its main reasons, worked out with SHAP (Shapley additive
          explanations): the score is split into the share each feature contributed, positive for &ldquo;more likely
          fraud&rdquo; and negative for &ldquo;less likely&rdquo;. Across the test period, the FAIR model relied most on
          whether the payment empties the account, then the amount and the recipient&apos;s history. The SMART model
          relied on the amount, the hour (fraud peaks between 2 and 5 a.m.), the type and the recipient&apos;s
          activity. SHAP explains how the model reasons; it does not prove what causes fraud.
        </p>
      </Section>

      <Section title="Limitations">
        <ul className="list-disc space-y-1 pl-5">
          <li>PaySim is synthetic. Its fraud is more predictable than real fraud, especially the account-draining pattern and the night-time peak.</li>
          <li>Some recipient signals, such as a zero balance before the payment, may still partly reflect simulator quirks.</li>
          <li>Senders almost never repeat in PaySim, so the models cannot use a customer&apos;s usual behaviour, which real systems rely on heavily.</li>
          <li>The review fee is an assumption; the app lets you explore other values.</li>
          <li>This is a portfolio project, not a real fraud check. Do not use it to judge actual payments.</li>
        </ul>
      </Section>

      <Section title="Privacy">
        <p>
          There are no accounts, no tracking cookies and no personal data. The details you type on the Check page are
          sent to the API to be scored and are not stored. Your light or dark theme choice stays in your own browser.
        </p>
      </Section>

      <Section title="Tools">
        <dl className="space-y-2">
          {TOOLS.map(([name, list]) => (
            <div key={name} className="grid gap-1 sm:grid-cols-[10rem_1fr]">
              <dt className="font-medium">{name}</dt>
              <dd className="text-muted-foreground">{list}</dd>
            </div>
          ))}
        </dl>
        <p>
          Data: Synthetic Financial Datasets for Fraud Detection (PaySim), Kaggle (
          <a className="underline underline-offset-4" href="https://www.kaggle.com/datasets/ealaxi/paysim1" target="_blank" rel="noreferrer">
            https://www.kaggle.com/datasets/ealaxi/paysim1
          </a>
          ). PaySim was created by Lopez-Rojas and colleagues (2016).
        </p>
      </Section>

      <p className="text-center text-sm">
        <Link href="/" className="font-medium underline underline-offset-4">← Back to the live demo</Link>
        {"  ·  "}
        <Link href="/check" className="font-medium underline underline-offset-4">Check a transaction →</Link>
      </p>
    </div>
  )
}