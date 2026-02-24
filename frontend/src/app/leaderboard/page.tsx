"use client";

import { formatUSD, shortenAddress } from "@/lib/utils";

const MOCK_LEADERBOARD = [
    { rank: 1, address: "0x1234567890abcdef1234567890abcdef12345678", pnl: 12540, trades: 47, winRate: 72 },
    { rank: 2, address: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd", pnl: 8320, trades: 31, winRate: 68 },
    { rank: 3, address: "0x9876543210fedcba9876543210fedcba98765432", pnl: 5810, trades: 62, winRate: 58 },
    { rank: 4, address: "0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef", pnl: 3420, trades: 23, winRate: 65 },
    { rank: 5, address: "0xcafebabecafebabecafebabecafebabecafebabe", pnl: 2190, trades: 19, winRate: 63 },
    { rank: 6, address: "0xfeedface0feedface0feedface0feedface0feed", pnl: 1850, trades: 38, winRate: 55 },
    { rank: 7, address: "0x1111222233334444555566667777888899990000", pnl: 920, trades: 14, winRate: 57 },
    { rank: 8, address: "0xaaaa1111bbbb2222cccc3333dddd4444eeee5555", pnl: 450, trades: 28, winRate: 50 },
    { rank: 9, address: "0x5555aaaa4444bbbb3333cccc2222dddd1111eeee", pnl: -120, trades: 41, winRate: 44 },
    { rank: 10, address: "0x0000aaaa1111bbbb2222cccc3333dddd4444eeee", pnl: -580, trades: 35, winRate: 40 },
];

export default function LeaderboardPage() {
    return (
        <div className="page" style={{ maxWidth: 900, margin: "0 auto", padding: 24 }}>
            <div className="page-header">
                <h1 className="page-title">Leaderboard</h1>
                <p className="page-subtitle">Top traders ranked by total P&amp;L</p>
                <div style={{
                    marginTop: 16,
                    padding: "8px 16px",
                    background: "rgba(239, 68, 68, 0.1)",
                    color: "var(--red)",
                    borderRadius: "var(--radius-sm)",
                    display: "inline-block",
                    fontSize: 14
                }}>
                    ⚠️ Live leaderboard data requires a backend indexer. Displaying sample data.
                </div>
            </div>

            {/* Top 3 Podium */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 24 }}>
                {MOCK_LEADERBOARD.slice(0, 3).map((trader) => (
                    <div key={trader.rank} className="card" style={{ textAlign: "center", position: "relative" }}>
                        <div
                            style={{
                                fontSize: 36,
                                marginBottom: 8,
                            }}
                        >
                            {trader.rank === 1 ? "🥇" : trader.rank === 2 ? "🥈" : "🥉"}
                        </div>
                        <div style={{ fontWeight: 600, marginBottom: 4, fontFamily: "monospace" }}>
                            {shortenAddress(trader.address)}
                        </div>
                        <div
                            style={{
                                fontSize: 24,
                                fontWeight: 700,
                                color: trader.pnl >= 0 ? "var(--green)" : "var(--red)",
                                marginBottom: 8,
                            }}
                        >
                            {trader.pnl >= 0 ? "+" : ""}{formatUSD(trader.pnl)}
                        </div>
                        <div style={{ display: "flex", justifyContent: "center", gap: 16, fontSize: 12, color: "var(--text-secondary)" }}>
                            <span>{trader.trades} trades</span>
                            <span>{trader.winRate}% win</span>
                        </div>
                    </div>
                ))}
            </div>

            {/* Full Table */}
            <div className="card">
                <table className="positions-table">
                    <thead>
                        <tr>
                            <th>Rank</th>
                            <th>Trader</th>
                            <th>Total P&amp;L</th>
                            <th>Trades</th>
                            <th>Win Rate</th>
                        </tr>
                    </thead>
                    <tbody>
                        {MOCK_LEADERBOARD.map((trader) => (
                            <tr key={trader.rank}>
                                <td>
                                    <span
                                        className={`leaderboard-rank ${trader.rank <= 3 ? "top-3" : ""}`}
                                        style={{ fontSize: 16 }}
                                    >
                                        #{trader.rank}
                                    </span>
                                </td>
                                <td style={{ fontFamily: "monospace" }}>{shortenAddress(trader.address)}</td>
                                <td
                                    className={trader.pnl >= 0 ? "pnl-positive" : "pnl-negative"}
                                    style={{ fontWeight: 600 }}
                                >
                                    {trader.pnl >= 0 ? "+" : ""}{formatUSD(trader.pnl)}
                                </td>
                                <td>{trader.trades}</td>
                                <td>{trader.winRate}%</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
