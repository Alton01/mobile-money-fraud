import { ImageResponse } from "next/og"

import { BRAND_INDIGO, ShieldTile } from "@/lib/brand"

export const alt = "FraudPred: mobile money fraud detection with XGBoost, an autoencoder and cost-based alerts"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

const ROWS = [
  { amount: "250,000", meta: "Transfer · 3 a.m.", flagged: true },
  { amount: "85,211", meta: "Cash-out · 2 p.m.", flagged: false },
  { amount: "5,016,884", meta: "Transfer · 4 a.m.", flagged: true },
]

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          padding: 72,
          background: "linear-gradient(135deg, #ffffff 0%, #eef2ff 100%)",
          color: "#0f172a",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 600 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <ShieldTile size={96} radius={22} />
            <div style={{ fontSize: 56, fontWeight: 700 }}>FraudPred</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontSize: 58, fontWeight: 700, lineHeight: 1.1 }}>Mobile money fraud detection</div>
            <div style={{ fontSize: 28, color: "#475569", lineHeight: 1.4 }}>
              XGBoost vs an autoencoder, cost-based alerts and plain-English reasons.
            </div>
          </div>
          <div style={{ display: "flex" }}>
            <div style={{ display: "flex", padding: "12px 26px", borderRadius: 999, background: "#1d4ed8", color: "white", fontSize: 26, fontWeight: 600 }}>
              Built by Alton
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 18, marginLeft: 48, flex: 1 }}>
          {ROWS.map((r) => (
            <div
              key={r.amount}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px",
                borderRadius: 18, background: "white", border: "2px solid #e2e8f0" }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ fontSize: 30, fontWeight: 700 }}>{r.amount}</div>
                <div style={{ fontSize: 22, color: "#64748b" }}>{r.meta}</div>
              </div>
              <div
                style={{ display: "flex", padding: "6px 16px", borderRadius: 999, fontSize: 22, fontWeight: 600,
                  background: r.flagged ? "#fee2e2" : "#d1fae5", color: r.flagged ? "#991b1b" : "#065f46" }}
              >
                {r.flagged ? "Flagged" : "Passed"}
              </div>
            </div>
          ))}
        </div>

        <div style={{ position: "absolute", left: 0, top: 0, width: 16, height: "100%", background: BRAND_INDIGO }} />
      </div>
    ),
    size,
  )
}