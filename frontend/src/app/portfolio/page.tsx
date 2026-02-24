"use client";

import { useAccount } from "wagmi";
import { formatUSD, formatPercent } from "@/lib/utils";

import { useUserPositions } from "@/hooks/useAppContracts";

const DEMO_POSITIONS = [
    { key: "0x01", token: "TSLA", isLong: true, leverage: 5, size: 12750, collateral: 2550, entryPrice: 248.20, markPrice: 254.80, liqPrice: 200.64, pnl: 340, pnlPercent: 13.33 },
    { key: "0x02", token: "AMZN", isLong: false, leverage: 3, size: 5580, collateral: 1860, entryPrice: 190.10, markPrice: 186.42, liqPrice: 253.47, pnl: 108, pnlPercent: 5.81 },
    { key: "0x03", token: "PLTR", isLong: true, leverage: 10, size: 8200, collateral: 820, entryPrice: 78.50, markPrice: 82.15, liqPrice: 71.07, pnl: 382, pnlPercent: 46.59 },
    { key: "0x04", token: "NFLX", isLong: false, leverage: 2, size: 6490, collateral: 3245, entryPrice: 655.00, markPrice: 648.90, liqPrice: 982.50, pnl: 60.5, pnlPercent: 1.86 },
];

const MOCK_HISTORY = [
    { token: "PLTR", isLong: true, size: 4000, pnl: 320, closedAt: "Feb 20, 2026" },
    { token: "NFLX", isLong: false, size: 6500, pnl: -180, closedAt: "Feb 19, 2026" },
    { token: "TSLA", isLong: true, size: 2500, pnl: 95, closedAt: "Feb 18, 2026" },
    { token: "AMD", isLong: true, size: 3200, pnl: 210, closedAt: "Feb 17, 2026" },
    { token: "AMZN", isLong: false, size: 4800, pnl: -65, closedAt: "Feb 16, 2026" },
];

export default function PortfolioPage() {
    const { isConnected } = useAccount();
    const { positions: livePositions } = useUserPositions();

    // Use live data if connected + has positions, otherwise demo
    const positions = livePositions.length > 0 ? livePositions : DEMO_POSITIONS;

    const totalPnL = positions.reduce((sum, p) => sum + p.pnl, 0);
    const totalCollateral = positions.reduce((sum, p) => sum + p.collateral, 0);
    const totalSize = positions.reduce((sum, p) => sum + p.size, 0);

    return (
        <div className="page">
            <div className="page-header">
                <h1 className="page-title">Portfolio</h1>
                <p className="page-subtitle">Your positions, P&amp;L, and trading history</p>
            </div>

            {/* Summary Cards */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 24 }}>
                <div className="card" style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 8 }}>
                        Total Collateral
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700 }}>{formatUSD(totalCollateral)}</div>
                </div>
                <div className="card" style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 8 }}>
                        Total Size
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700 }}>{formatUSD(totalSize)}</div>
                </div>
                <div className="card" style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 8 }}>
                        Unrealized PnL
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: totalPnL >= 0 ? "var(--green)" : "var(--red)" }}>
                        {totalPnL >= 0 ? "+" : ""}{formatUSD(totalPnL)}
                    </div>
                </div>
                <div className="card" style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 8 }}>
                        Open Positions
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700 }}>{positions.length}</div>
                </div>
            </div>

            {/* Open Positions */}
            <div className="card" style={{ marginBottom: 24 }}>
                <div className="card-header">
                    <span className="card-title">Open Positions</span>
                </div>
                <table className="positions-table">
                    <thead>
                        <tr>
                            <th>Market</th>
                            <th>Side</th>
                            <th>Size</th>
                            <th>Collateral</th>
                            <th>Entry</th>
                            <th>Mark</th>
                            <th>Liq. Price</th>
                            <th>PnL</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {positions.map((pos) => (
                            <tr key={pos.key}>
                                <td style={{ fontWeight: 600 }}>{pos.token}</td>
                                <td>
                                    <span className={`badge ${pos.isLong ? "badge-long" : "badge-short"}`}>
                                        {pos.isLong ? "Long" : "Short"} {pos.leverage}×
                                    </span>
                                </td>
                                <td>{formatUSD(pos.size)}</td>
                                <td>{formatUSD(pos.collateral)}</td>
                                <td>{formatUSD(pos.entryPrice)}</td>
                                <td>{formatUSD(pos.markPrice)}</td>
                                <td style={{ color: "var(--yellow)" }}>{formatUSD(pos.liqPrice)}</td>
                                <td className={pos.pnl >= 0 ? "pnl-positive" : "pnl-negative"}>
                                    {pos.pnl >= 0 ? "+" : ""}{formatUSD(pos.pnl)}
                                    <br />
                                    <span style={{ fontSize: 11 }}>{formatPercent(pos.pnlPercent)}</span>
                                </td>
                                <td>
                                    <div style={{ display: "flex", gap: 6 }}>
                                        <button className="btn btn-outline" style={{ width: "auto", padding: "6px 10px", fontSize: 11 }}>
                                            +Margin
                                        </button>
                                        <button className="btn btn-outline" style={{ width: "auto", padding: "6px 10px", fontSize: 11, borderColor: "var(--red)", color: "var(--red)" }}>
                                            Close
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Trade History */}
            <div className="card">
                <div className="card-header">
                    <span className="card-title">Trade History</span>
                </div>
                <table className="positions-table">
                    <thead>
                        <tr>
                            <th>Market</th>
                            <th>Side</th>
                            <th>Size</th>
                            <th>P&amp;L</th>
                            <th>Closed</th>
                        </tr>
                    </thead>
                    <tbody>
                        {MOCK_HISTORY.map((h, i) => (
                            <tr key={i}>
                                <td style={{ fontWeight: 600 }}>{h.token}</td>
                                <td>
                                    <span className={`badge ${h.isLong ? "badge-long" : "badge-short"}`}>
                                        {h.isLong ? "Long" : "Short"}
                                    </span>
                                </td>
                                <td>{formatUSD(h.size)}</td>
                                <td className={h.pnl >= 0 ? "pnl-positive" : "pnl-negative"}>
                                    {h.pnl >= 0 ? "+" : ""}{formatUSD(h.pnl)}
                                </td>
                                <td style={{ color: "var(--text-secondary)" }}>
                                    {h.closedAt}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
