"use client";

import Link from "next/link";
import { formatUSD, formatCompact, formatPercent } from "@/lib/utils";
import { useMarketsData, useVaultData } from "@/hooks/useAppContracts";

export default function HomePage() {
  const { markets, isLoading } = useMarketsData();
  const { tvl } = useVaultData();

  // Aggregate stats
  const totalOI = markets.reduce((acc, m) => acc + m.longOI + m.shortOI, 0);

  return (
    <div className="page" style={{ opacity: isLoading ? 0.7 : 1 }}>
      <div className="page-header">
        <h1 className="page-title">Markets</h1>
        <p className="page-subtitle">
          Trade tokenized US equities — spot swaps &amp; perpetual futures, 24/7
        </p>
      </div>

      {/* Global Stats Bar */}
      <div className="card" style={{ marginBottom: 20, padding: "16px 20px" }}>
        <div style={{ display: "flex", gap: 40, flexWrap: "wrap" }}>
          <div className="stat">
            <span className="stat-label">Total Volume (24h)</span>
            <span className="stat-value">{formatCompact(1247500)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Total Open Interest</span>
            <span className="stat-value">{formatCompact(totalOI)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">HLP TVL</span>
            <span className="stat-value">{formatCompact(tvl)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Active Traders</span>
            <span className="stat-value">842</span>
          </div>
        </div>
      </div>

      {/* Market Cards */}
      <div className="markets-grid">
        {markets.map((market) => (
          <Link
            key={market.symbol}
            href={`/trade/${market.symbol}`}
            style={{ textDecoration: "none", color: "inherit" }}
          >
            <div className="card market-card">
              <div className="market-card-top">
                <div>
                  <div className="market-symbol">{market.symbol}</div>
                  <div className="market-name">{market.name}</div>
                </div>
                <span
                  className={`market-change ${market.change24h >= 0 ? "change-positive" : "change-negative"
                    }`}
                >
                  {formatPercent(market.change24h)}
                </span>
              </div>

              <div className="market-price">{formatUSD(market.price)}</div>

              <div className="market-stats">
                <div className="stat">
                  <span className="stat-label">24h Vol</span>
                  <span className="stat-value" style={{ color: "var(--text-secondary)" }}>{formatCompact(Math.round(market.price * 1200 + 50000))}</span>
                </div>
                <div className="stat">
                  <span className="stat-label">Long OI</span>
                  <span className="stat-value" style={{ color: "var(--green)" }}>
                    {formatCompact(market.longOI)}
                  </span>
                </div>
                <div className="stat">
                  <span className="stat-label">Short OI</span>
                  <span className="stat-value" style={{ color: "var(--red)" }}>
                    {formatCompact(market.shortOI)}
                  </span>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
