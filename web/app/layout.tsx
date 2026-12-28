import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import Link from "next/link"
import { ShieldAlert } from "lucide-react"

import { BuiltBy } from "@/components/built-by"
import { ModeToggle } from "@/components/mode-toggle"
import { ThemeProvider } from "@/components/theme-provider"
import "./globals.css"

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] })
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] })

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000")

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "FraudPred: Mobile Money Fraud Detection",
    template: "%s | FraudPred",
  },
  description:
    "Scores mobile money transfers and cash-outs for fraud with XGBoost, an autoencoder and a simple rule, with plain-English reasons and cost-based alerts.",
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
}

const NAV = [
  { href: "/", label: "Live demo", short: "Live" },
  { href: "/check", label: "Check a transaction", short: "Check" },
  { href: "/about", label: "About the model", short: "About" },
]

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <div className="flex min-h-svh flex-col">
            <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
              <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
                <Link href="/" className="flex items-center gap-2 font-semibold">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <ShieldAlert className="size-5" aria-hidden />
                  </span>
                  <span className="text-lg tracking-tight">FraudPred</span>
                </Link>
                <nav className="flex items-center gap-1 text-sm">
                  {NAV.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:px-3"
                    >
                      <span className="hidden sm:inline">{item.label}</span>
                      <span className="sm:hidden">{item.short}</span>
                    </Link>
                  ))}
                  <div className="ml-1">
                    <ModeToggle />
                  </div>
                </nav>
              </div>
            </header>

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>

            <footer className="border-t">
              <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p>
                  Trained on PaySim synthetic mobile money data. Scores show how the models reason; this is not a real
                  fraud check.
                </p>
                <BuiltBy variant="inline" className="shrink-0" />
              </div>
            </footer>
          </div>
        </ThemeProvider>
      </body>
    </html>
  )
}