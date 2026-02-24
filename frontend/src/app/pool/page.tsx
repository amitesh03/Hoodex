"use client";

import { useState, useEffect } from "react";
import { useAccount, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { formatUSD, formatCompact, toUSDC, toTokenAmount } from "@/lib/utils";
import { useVaultData, useUserVaultData } from "@/hooks/useAppContracts";
import { CONTRACTS, HLP_VAULT_ABI, ERC20_ABI } from "@/lib/contracts";

export default function PoolPage() {
    const { isConnected, address } = useAccount();
    const [activeTab, setActiveTab] = useState<"deposit" | "withdraw">("deposit");
    const [amount, setAmount] = useState("");

    const vaultData = useVaultData();
    const userData = useUserVaultData();

    const { writeContract, data: txHash, isPending } = useWriteContract();

    const { isSuccess: isTxSuccess } = useWaitForTransactionReceipt({
        hash: txHash,
    });

    useEffect(() => {
        if (isTxSuccess) {
            setAmount("");
            vaultData.refetch();
            userData.refetch();
        }
    }, [isTxSuccess, vaultData, userData]);

    const amountNum = parseFloat(amount) || 0;
    const hlpToReceive = activeTab === "deposit" ? amountNum / vaultData.hlpPrice : 0;
    const usdcToReceive = activeTab === "withdraw" ? amountNum * vaultData.hlpPrice : 0;

    const handleAction = () => {
        if (amountNum <= 0) return;
        if (activeTab === "deposit") {
            const rawAmount = toUSDC(amountNum);
            // Check allowance
            if (userData.usdcAllowance < rawAmount) {
                writeContract({
                    address: CONTRACTS.USDC,
                    abi: ERC20_ABI,
                    functionName: "approve",
                    args: [CONTRACTS.HLP_VAULT, rawAmount],
                });
                return;
            }
            writeContract({
                address: CONTRACTS.HLP_VAULT,
                abi: HLP_VAULT_ABI,
                functionName: "deposit",
                args: [rawAmount],
            });
        } else {
            writeContract({
                address: CONTRACTS.HLP_VAULT,
                abi: HLP_VAULT_ABI,
                functionName: "withdraw",
                args: [toTokenAmount(amountNum)],
            });
        }
    };

    return (
        <div className="page" style={{ maxWidth: 800, margin: "0 auto", padding: 24 }}>
            <div className="page-header">
                <h1 className="page-title">HLP Vault</h1>
                <p className="page-subtitle">
                    Deposit USDC to earn trading fees from spot swaps &amp; perpetual positions
                </p>
            </div>

            {/* Vault Stats */}
            <div className="vault-stats">
                <div className="vault-stat">
                    <div className="vault-stat-value" style={{ color: "var(--accent)" }}>
                        {formatCompact(vaultData.tvl)}
                    </div>
                    <div className="vault-stat-label">Total Value Locked</div>
                </div>
                <div className="vault-stat">
                    <div className="vault-stat-value" style={{ color: "var(--green)" }}>
                        {vaultData.apy}%
                    </div>
                    <div className="vault-stat-label">Estimated APY (7d)</div>
                </div>
                <div className="vault-stat">
                    <div className="vault-stat-value">{formatUSD(vaultData.hlpPrice)}</div>
                    <div className="vault-stat-label">HLP Price</div>
                </div>
            </div>

            {/* Deposit/Withdraw Card */}
            <div className="card">
                <div className="tabs" style={{ marginBottom: 20 }}>
                    <button
                        className={`tab ${activeTab === "deposit" ? "tab-active" : ""}`}
                        onClick={() => setActiveTab("deposit")}
                    >
                        Deposit
                    </button>
                    <button
                        className={`tab ${activeTab === "withdraw" ? "tab-active" : ""}`}
                        onClick={() => setActiveTab("withdraw")}
                    >
                        Withdraw
                    </button>
                </div>

                <div className="input-group" style={{ marginBottom: 16 }}>
                    <label className="input-label" style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>{activeTab === "deposit" ? "USDC Amount" : "HLP Amount"}</span>
                        <span>Balance: {activeTab === "deposit" ? userData.usdcBalance.toFixed(2) : userData.hlpBalance.toFixed(4)}</span>
                    </label>
                    <div style={{ display: "flex", gap: 8 }}>
                        <input
                            className="input-field"
                            type="number"
                            placeholder="0.00"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                        />
                        <button
                            className="btn btn-outline"
                            style={{ width: "auto" }}
                            onClick={() => setAmount(activeTab === "deposit" ? userData.usdcBalance.toString() : userData.hlpBalance.toString())}
                        >
                            Max
                        </button>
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
                        <span className="info-row-label">
                            {activeTab === "deposit" ? "You Receive" : "You Receive"}
                        </span>
                        <span className="info-row-value">
                            {activeTab === "deposit"
                                ? `${hlpToReceive.toFixed(4)} HLP`
                                : `${formatUSD(usdcToReceive)} USDC`}
                        </span>
                    </div>
                    <div className="info-row">
                        <span className="info-row-label">HLP Price</span>
                        <span className="info-row-value">{formatUSD(vaultData.hlpPrice)}</span>
                    </div>
                    {activeTab === "withdraw" && userData.cooldownRemaining > 0 && (
                        <div className="info-row">
                            <span className="info-row-label">Cooldown</span>
                            <span className="info-row-value" style={{ color: "var(--yellow)" }}>
                                {Math.ceil(userData.cooldownRemaining / 60)} min remaining
                            </span>
                        </div>
                    )}
                </div>

                <button
                    className="btn btn-primary"
                    disabled={
                        !isConnected ||
                        amountNum <= 0 ||
                        isPending ||
                        (activeTab === "withdraw" && userData.cooldownRemaining > 0)
                    }
                    onClick={handleAction}
                >
                    {!isConnected
                        ? "Connect Wallet"
                        : isPending
                            ? "Processing..."
                            : amountNum <= 0
                                ? "Enter Amount"
                                : activeTab === "deposit"
                                    ? (userData.usdcAllowance < toUSDC(amountNum) ? "Approve USDC" : "Deposit USDC")
                                    : "Withdraw USDC"}
                </button>
            </div>

            {/* Your Position */}
            {isConnected && userData.hlpBalance > 0 && (
                <div className="card" style={{ marginTop: 16 }}>
                    <div className="card-header">
                        <span className="card-title">Your Position</span>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                        <div>
                            <div className="info-row">
                                <span className="info-row-label">Your Deposit Value</span>
                                <span className="info-row-value">{formatUSD(userData.hlpBalance * vaultData.hlpPrice)}</span>
                            </div>
                            <div className="info-row">
                                <span className="info-row-label">HLP Tokens</span>
                                <span className="info-row-value">{userData.hlpBalance.toFixed(4)}</span>
                            </div>
                        </div>
                        <div>
                            <div className="info-row">
                                <span className="info-row-label">Pool Share</span>
                                <span className="info-row-value">
                                    {vaultData.tvl > 0 ? (((userData.hlpBalance * vaultData.hlpPrice) / vaultData.tvl) * 100).toFixed(3) : "0.000"}%
                                </span>
                            </div>
                            <div className="info-row">
                                <span className="info-row-label">Unrealized Earnings</span>
                                <span className="info-row-value" style={{ color: "var(--text-secondary)" }}>
                                    Requires Indexer
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Vault Breakdown */}
            <div className="card" style={{ marginTop: 16 }}>
                <div className="card-header">
                    <span className="card-title">Vault Breakdown</span>
                </div>
                <div className="info-row">
                    <span className="info-row-label">Total Assets</span>
                    <span className="info-row-value">{formatCompact(vaultData.tvl)}</span>
                </div>
                <div className="info-row">
                    <span className="info-row-label">Reserved for Perps</span>
                    <span className="info-row-value">{formatCompact(vaultData.reserved)}</span>
                </div>
                <div className="info-row">
                    <span className="info-row-label">Available Liquidity</span>
                    <span className="info-row-value" style={{ color: "var(--green)" }}>
                        {formatCompact(vaultData.available)}
                    </span>
                </div>
                <div className="info-row">
                    <span className="info-row-label">Utilization</span>
                    <span className="info-row-value">
                        {((vaultData.reserved / vaultData.tvl) * 100).toFixed(1)}%
                    </span>
                </div>
            </div>
        </div>
    );
}
