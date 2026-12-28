// Formatting helpers shared by every page

import type { ModelKey } from "@/lib/api"

const number0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })
const number2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })

// PaySim names no currency, so amounts are shown as plain units
export function formatAmount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "–"
  return number0.format(value)
}

export function formatNumber(value: number, digits = 2): string {
  return digits === 0 ? number0.format(value) : number2.format(Number(value.toFixed(digits)))
}

// 0 = midnight, 13 = 1 p.m.
export function formatHour(hour: number): string {
  const h = ((Math.round(hour) % 24) + 24) % 24
  if (h === 0) return "12 a.m. (midnight)"
  if (h === 12) return "12 p.m. (noon)"
  return h < 12 ? `${h} a.m.` : `${h - 12} p.m.`
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`
}

// A model probability shown as a risk score out of 100
export function formatRisk(probability: number): string {
  const pct = probability * 100
  if (pct >= 99.99) return "99.99+"
  if (pct > 0 && pct < 0.01) return "<0.01"
  return pct < 1 ? pct.toFixed(2) : pct.toFixed(1)
}

// How a feature's value should read in the "why?" panel
export function formatFeatureValue(feature: string, value: number): string {
  switch (feature) {
    case "is_transfer":
      return value === 1 ? "Transfer" : "Cash-out"
    case "hour":
      return formatHour(value)
    case "empties_account":
    case "orig_zero_balance":
    case "dest_zero_balance":
      return value === 1 ? "Yes" : "No"
    case "amount_to_balance":
      return value >= 1000 ? "1,000× or more" : `${formatNumber(value * 100, 0)}%`
    case "dest_prev_count":
      return formatNumber(value, 0)
    case "dest_hours_since_last":
      return value < 0 ? "Never before" : `${formatNumber(value, 0)} h`
    default:
      return formatAmount(value)
  }
}

export const MODEL_META: Record<ModelKey | "rule", { name: string; short: string; description: string }> = {
  fair: {
    name: "FAIR model (XGBoost)",
    short: "FAIR",
    description: "Main detector. Uses everything known at the moment of payment, including whether it empties the account.",
  },
  smart: {
    name: "SMART model (XGBoost)",
    short: "SMART",
    description: "Second opinion for smarter fraudsters. Ignores the account-emptying signals and judges amount, time and recipient behaviour.",
  },
  autoencoder: {
    name: "Autoencoder (no labels)",
    short: "Autoencoder",
    description: "Never saw fraud labels. Flags transactions it finds hard to rebuild, meaning they look unusual.",
  },
  rule: {
    name: "Simple rule",
    short: "Rule",
    description: "Flags any payment that empties the sender's account. The benchmark every model must beat.",
  },
}