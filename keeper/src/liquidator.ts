import { getPerpEngine, getWallet, getOracleRouter } from "./utils/contracts";
import { logger } from "./utils/logger";
import { config } from "./config";

/**
 * Liquidation Engine
 *
 * Polls all open positions every 30 seconds.
 * If marginRatio < 5%, calls liquidatePosition and earns 1% of remaining collateral.
 */

// Track known position keys (in production, listen to PositionOpened events)
const knownPositionKeys = new Set<string>();

async function scanForNewPositions(): Promise<void> {
    const perp = getPerpEngine();

    // Listen for new positions via events (simplified — iterate known traders)
    // In production, use event listeners to track all position keys
    try {
        const positionCount = await perp.positionCount();
        logger.info({ positionCount: positionCount.toString() }, "Current position count");
    } catch (err) {
        logger.error({ err }, "Failed to get position count");
    }
}

async function checkAndLiquidate(): Promise<void> {
    const wallet = getWallet();
    const perp = getPerpEngine(wallet);
    const oracle = getOracleRouter();

    let liquidated = 0;

    for (const key of knownPositionKeys) {
        try {
            // Check if position exists and is liquidatable
            const position = await perp.positions(key);
            if (position.trader === "0x0000000000000000000000000000000000000000") {
                knownPositionKeys.delete(key);
                continue;
            }

            // Check oracle staleness first
            const isStale = await oracle.isStale(position.indexToken);
            if (isStale) {
                logger.warn({ token: position.indexToken }, "Oracle stale — skipping");
                continue;
            }

            const liquidatable = await perp.isLiquidatable(key);
            if (!liquidatable) continue;

            logger.info(
                {
                    key,
                    trader: position.trader,
                    token: position.indexToken,
                    collateral: position.collateral.toString(),
                },
                "Liquidatable position found!"
            );

            // Execute liquidation
            const tx = await perp.liquidatePosition(key);
            const receipt = await tx.wait();

            logger.info(
                { key, txHash: receipt.hash, gasUsed: receipt.gasUsed.toString() },
                "Position liquidated successfully"
            );

            knownPositionKeys.delete(key);
            liquidated++;
        } catch (err) {
            logger.error({ key, err }, "Failed to process position");
        }
    }

    if (liquidated > 0) {
        logger.info({ liquidated }, "Liquidation sweep complete");
    }
}

export async function startLiquidator(): Promise<void> {
    logger.info(
        { intervalMs: config.liquidationIntervalMs },
        "Starting liquidation engine"
    );

    // Initial scan
    await scanForNewPositions();

    // Poll loop
    setInterval(async () => {
        try {
            await scanForNewPositions();
            await checkAndLiquidate();
        } catch (err) {
            logger.error({ err }, "Liquidation tick failed");
        }
    }, config.liquidationIntervalMs);
}
