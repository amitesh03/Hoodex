"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useAccount, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { SUPPORTED_TOKENS, LEVERAGE_OPTIONS, FEES } from "@/lib/constants";
import { formatUSD, formatPercent, calcLiquidationPrice, toUSDC, formatCompact } from "@/lib/utils";
import { useTradeData, useUserPositions } from "@/hooks/useAppContracts";
import { CONTRACTS, PERP_ENGINE_ABI, ERC20_ABI } from "@/lib/contracts";

export default function TradePage() {
    const params = useParams();
    const symbol = (params.token as string)?.toUpperCase() || "TSLA";
    const token = SUPPORTED_TOKENS.find((t) => t.symbol === symbol) || SUPPORTED_TOKENS[0];
    const { price, longOI, shortOI, fundingRate, usdcAllowance, usdcBalance, refetch: refetchTrade } = useTradeData(symbol);
    const { positions: allPositions, refetch: refetchPositions } = useUserPositions();
    const positions = allPositions.filter(p => p.token === symbol);

    const { isConnected } = useAccount();
    const [tab, setTab] = useState<"spot" | "perp">("perp");
    const [isLong, setIsLong] = useState(true);
    const [collateral, setCollateral] = useState("");
    const [leverage, setLeverage] = useState(5);
    const [swapAmount, setSwapAmount] = useState("");
    const [slippage, setSlippage] = useState(0.5);

    const collateralNum = parseFloat(collateral) || 0;
    const positionSize = collateralNum * leverage;
    const openingFee = (positionSize * FEES.OPEN_FEE_BPS) / 10000;
    const liqPrice = collateralNum > 0 ? calcLiquidationPrice(price, leverage, isLong) : 0;

    const { writeContract, data: txHash, isPending } = useWriteContract();
    const { isSuccess: isTxSuccess } = useWaitForTransactionReceipt({ hash: txHash });

    useEffect(() => {
        if (isTxSuccess) {
            setCollateral("");
            refetchTrade();
            refetchPositions();
        }
    }, [isTxSuccess, refetchTrade, refetchPositions]);

    const handleOpenPosition = () => {
        if (!isConnected || collateralNum <= 0) return;
        const rawCollateral = toUSDC(collateralNum);

        if (usdcAllowance < rawCollateral) {
            writeContract({
                address: CONTRACTS.USDC as `0x${string}`,
                abi: ERC20_ABI,
                functionName: "approve",
                args: [CONTRACTS.PERP_ENGINE as `0x${string}`, rawCollateral],
            });
            return;
        }

        writeContract({
            address: CONTRACTS.PERP_ENGINE as `0x${string}`,
            abi: PERP_ENGINE_ABI,
            functionName: "openPosition",
            args: [
                CONTRACTS[symbol as keyof typeof CONTRACTS] as `0x${string}`,
                isLong,
                rawCollateral,
                BigInt(leverage),
            ],
        });
    };

    const handleClosePosition = (positionKey: string) => {
        writeContract({
            address: CONTRACTS.PERP_ENGINE as `0x${string}`,
            abi: PERP_ENGINE_ABI,
            functionName: "closePosition",
            args: [positionKey as `0x${string}`],
        });
    };

    return (
        <div className="page">
            {/* Price Header */}
            <div className="price-header">
                <div>
                    <span className="price-header-symbol">{symbol}</span>
                    <span className="market-name" style={{ marginLeft: 8 }}>
                        {token.name}
                    </span>
                </div>
                <div className="price-header-price">{formatUSD(price)}</div>
                <span className="market-change change-positive">{formatPercent(2.3)}</span>
                <div className="price-header-stats">
                    <div className="stat">
                        <span className="stat-label">Long OI</span>
                        <span className="stat-value" style={{ color: "var(--green)" }}>
                            {formatCompact(longOI)}
                        </span>
                    </div>
                    <div className="stat">
                        <span className="stat-label">Short OI</span>
                        <span className="stat-value" style={{ color: "var(--red)" }}>
                            {formatCompact(shortOI)}
                        </span>
                    </div>
                    <div className="stat">
                        <span className="stat-label">Funding / 1h</span>
                        <span className="stat-value">{formatPercent(fundingRate)}</span>
                    </div>
                </div>
            </div>

            {/* Trade Layout */}
            <div className="trade-layout">
                {/* Chart Area */}
                <div>
                    <div className="chart-container">
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                height: 360,
                                color: "var(--text-muted)",
                                fontSize: 14,
                            }}
                        >
                            <div style={{ textAlign: "center" }}>
                                <div style={{ fontSize: 48, marginBottom: 12 }}>📈</div>
                                <div>TradingView Chart</div>
                                <div style={{ fontSize: 12, marginTop: 4 }}>
                                    lightweight-charts integration
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Positions Table */}
                    <div className="card" style={{ marginTop: 16 }}>
                        <div className="card-header">
                            <span className="card-title">Your Positions</span>
                        </div>
                        {positions.length > 0 ? (
                            <table className="positions-table">
                                <thead>
                                    <tr>
                                        <th>Market</th>
                                        <th>Side</th>
                                        <th>Size</th>
                                        <th>Entry</th>
                                        <th>Mark</th>
                                        <th>PnL</th>
                                        <th>Action</th>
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
                                            <td>{formatUSD(pos.entryPrice)}</td>
                                            <td>{formatUSD(pos.markPrice)}</td>
                                            <td className={pos.pnl >= 0 ? "pnl-positive" : "pnl-negative"}>
                                                {pos.pnl >= 0 ? "+" : ""}
                                                {formatUSD(pos.pnl)}
                                            </td>
                                            <td>
                                                <button
                                                    className="btn btn-outline"
                                                    style={{ width: "auto", padding: "6px 12px", fontSize: 12 }}
                                                    onClick={() => handleClosePosition(pos.key)}
                                                    disabled={isPending}
                                                >
                                                    Close
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <div style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}>
                                No open positions
                            </div>
                        )}
                    </div>
                </div>

                {/* Order Form */}
                <div className="card" style={{ position: "sticky", top: 80 }}>
                    {/* Spot / Perp Tabs */}
                    <div className="tabs" style={{ marginBottom: 16 }}>
                        <button
                            className={`tab ${tab === "spot" ? "tab-active" : ""}`}
                            onClick={() => setTab("spot")}
                        >
                            Spot
                        </button>
                        <button
                            className={`tab ${tab === "perp" ? "tab-active" : ""}`}
                            onClick={() => setTab("perp")}
                        >
                            Perpetual
                        </button>
                    </div>

                    {tab === "perp" ? (
                        <>
                            {/* Long / Short Toggle */}
                            <div className="toggle-group" style={{ marginBottom: 16 }}>
                                <button
                                    className={`toggle-btn ${isLong ? "active-long" : ""}`}
                                    onClick={() => setIsLong(true)}
                                >
                                    Long
                                </button>
                                <button
                                    className={`toggle-btn ${!isLong ? "active-short" : ""}`}
                                    onClick={() => setIsLong(false)}
                                >
                                    Short
                                </button>
                            </div>

                            {/* Collateral Input */}
                            <div className="input-group" style={{ marginBottom: 16 }}>
                                <label className="input-label" style={{ display: "flex", justifyContent: "space-between" }}>
                                    <span>Collateral (USDC)</span>
                                    <span>Balance: {usdcBalance.toFixed(2)}</span>
                                </label>
                                <div style={{ display: "flex", gap: 8 }}>
                                    <input
                                        className="input-field"
                                        type="number"
                                        placeholder="0.00"
                                        value={collateral}
                                        onChange={(e) => setCollateral(e.target.value)}
                                    />
                                    <button
                                        className="btn btn-outline"
                                        style={{ width: "auto" }}
                                        onClick={() => setCollateral(usdcBalance.toString())}
                                    >
                                        Max
                                    </button>
                                </div>
                            </div>

                            {/* Leverage Selector */}
                            <div className="input-group" style={{ marginBottom: 16 }}>
                                <label className="input-label">Leverage</label>
                                <div className="leverage-options">
                                    {LEVERAGE_OPTIONS.map((lev) => (
                                        <button
                                            key={lev}
                                            className={`leverage-btn ${leverage === lev ? "active" : ""}`}
                                            onClick={() => setLeverage(lev)}
                                        >
                                            {lev}×
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Order Preview */}
                            <div
                                style={{
                                    background: "var(--bg-input)",
                                    borderRadius: "var(--radius-sm)",
                                    padding: 14,
                                    marginBottom: 16,
                                }}
                            >
                                <div className="info-row">
                                    <span className="info-row-label">Position Size</span>
                                    <span className="info-row-value">{formatUSD(positionSize)}</span>
                                </div>
                                <div className="info-row">
                                    <span className="info-row-label">Entry Price</span>
                                    <span className="info-row-value">{formatUSD(price)}</span>
                                </div>
                                <div className="info-row">
                                    <span className="info-row-label">Liq. Price</span>
                                    <span className="info-row-value" style={{ color: "var(--yellow)" }}>
                                        {collateralNum > 0 ? formatUSD(liqPrice) : "—"}
                                    </span>
                                </div>
                                <div className="info-row">
                                    <span className="info-row-label">Fee (0.1%)</span>
                                    <span className="info-row-value">{formatUSD(openingFee)}</span>
                                </div>
                            </div>

                            {/* Submit Button */}
                            <button
                                className={`btn ${isLong ? "btn-long" : "btn-short"}`}
                                disabled={!isConnected || collateralNum <= 0 || isPending}
                                onClick={handleOpenPosition}
                            >
                                {!isConnected
                                    ? "Connect Wallet"
                                    : isPending
                                        ? "Processing..."
                                        : collateralNum <= 0
                                            ? "Enter Collateral"
                                            : usdcAllowance < toUSDC(collateralNum)
                                                ? "Approve USDC"
                                                : `Open ${isLong ? "Long" : "Short"} ${symbol}`}
                            </button>
                        </>
                    ) : (
                        /* Spot Swap Form */
                        <>
                            <div className="input-group" style={{ marginBottom: 16 }}>
                                <label className="input-label">You Pay (USDC)</label>
                                <input
                                    className="input-field"
                                    type="number"
                                    placeholder="0.00"
                                    value={swapAmount}
                                    onChange={(e) => setSwapAmount(e.target.value)}
                                />
                            </div>

                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "center",
                                    padding: "8px 0",
                                    color: "var(--text-muted)",
                                    fontSize: 20,
                                }}
                            >
                                ↓
                            </div>

                            <div className="input-group" style={{ marginBottom: 16 }}>
                                <label className="input-label">
                                    You Receive ({symbol})
                                </label>
                                <input
                                    className="input-field"
                                    type="text"
                                    placeholder="0.00"
                                    value={
                                        parseFloat(swapAmount)
                                            ? ((parseFloat(swapAmount) * 0.997) / price).toFixed(6)
                                            : ""
                                    }
                                    readOnly
                                />
                            </div>

                            {/* Slippage */}
                            <div className="input-group" style={{ marginBottom: 16 }}>
                                <label className="input-label">Slippage Tolerance</label>
                                <div className="leverage-options">
                                    {[0.1, 0.5, 1.0].map((s) => (
                                        <button
                                            key={s}
                                            className={`leverage-btn ${slippage === s ? "active" : ""}`}
                                            onClick={() => setSlippage(s)}
                                        >
                                            {s}%
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div
                                style={{
                                    background: "var(--bg-input)",
                                    borderRadius: "var(--radius-sm)",
                                    padding: 14,
                                    marginBottom: 16,
                                }}
                            >
                                <div className="info-row">
                                    <span className="info-row-label">Rate</span>
                                    <span className="info-row-value">
                                        1 {symbol} = {formatUSD(price)}
                                    </span>
                                </div>
                                <div className="info-row">
                                    <span className="info-row-label">Fee (0.3%)</span>
                                    <span className="info-row-value">
                                        {formatUSD((parseFloat(swapAmount) || 0) * 0.003)}
                                    </span>
                                </div>
                            </div>

                            <button
                                className="btn btn-primary"
                                disabled={!isConnected || !parseFloat(swapAmount)}
                            >
                                {!isConnected ? "Connect Wallet" : "Swap"}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
