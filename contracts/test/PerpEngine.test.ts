import { ethers } from "hardhat";
import { expect } from "chai";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("PerpEngine", function () {
    async function deployFixture() {
        const [owner, trader, keeper, lp] = await ethers.getSigners();

        const MockERC20 = await ethers.getContractFactory("MockERC20");
        const usdc = await MockERC20.deploy("USD Coin", "USDC", 6);
        const tsla = await MockERC20.deploy("Tesla", "TSLA", 18);

        const MockAggregator = await ethers.getContractFactory("MockChainlinkAggregator");
        const tslaPriceFeed = await MockAggregator.deploy(25000000000, 8); // $250.00

        const OracleRouter = await ethers.getContractFactory("OracleRouter");
        const oracle = await OracleRouter.deploy();
        await oracle.setFeed(await tsla.getAddress(), await tslaPriceFeed.getAddress());

        const HLP = await ethers.getContractFactory("HoodLiquidityPool");
        const hlp = await HLP.deploy(await usdc.getAddress());

        const PerpEngine = await ethers.getContractFactory("PerpEngine");
        const perp = await PerpEngine.deploy(
            await usdc.getAddress(),
            await oracle.getAddress(),
            await hlp.getAddress()
        );

        // Authorize perp engine on HLP
        await hlp.setAuthorizedCaller(await perp.getAddress(), true);

        // Add TSLA market
        await perp.addMarket(await tsla.getAddress());

        // Seed HLP vault with liquidity (LP deposits)
        await usdc.mint(lp.address, ethers.parseUnits("1000000", 6));
        await usdc.connect(lp).approve(await hlp.getAddress(), ethers.MaxUint256);
        await hlp.connect(lp).deposit(ethers.parseUnits("500000", 6));

        // Mint USDC to trader
        await usdc.mint(trader.address, ethers.parseUnits("100000", 6));
        await usdc.connect(trader).approve(await perp.getAddress(), ethers.MaxUint256);

        return { perp, hlp, oracle, usdc, tsla, tslaPriceFeed, owner, trader, keeper, lp };
    }

    describe("Open Position", function () {
        it("should open a long position", async function () {
            const { perp, tsla, trader } = await loadFixture(deployFixture);

            const collateral = ethers.parseUnits("1000", 6); // $1000
            const leverage = 5;

            const tx = await perp.connect(trader).openPosition(
                await tsla.getAddress(),
                true, // long
                collateral,
                leverage
            );

            const receipt = await tx.wait();
            const event = receipt!.logs.find(
                (log: any) => log.fragment?.name === "PositionOpened"
            );

            expect(await perp.positionCount()).to.equal(1);
        });

        it("should reject leverage > 10x", async function () {
            const { perp, tsla, trader } = await loadFixture(deployFixture);

            await expect(
                perp.connect(trader).openPosition(
                    await tsla.getAddress(),
                    true,
                    ethers.parseUnits("1000", 6),
                    11
                )
            ).to.be.revertedWithCustomError(perp, "InvalidLeverage");
        });

        it("should reject collateral below minimum", async function () {
            const { perp, tsla, trader } = await loadFixture(deployFixture);

            await expect(
                perp.connect(trader).openPosition(
                    await tsla.getAddress(),
                    true,
                    ethers.parseUnits("5", 6), // $5 < $10 min
                    2
                )
            ).to.be.revertedWithCustomError(perp, "CollateralTooLow");
        });

        it("should reject unsupported market", async function () {
            const { perp, trader, usdc } = await loadFixture(deployFixture);

            await expect(
                perp.connect(trader).openPosition(
                    await usdc.getAddress(), // not a market
                    true,
                    ethers.parseUnits("1000", 6),
                    5
                )
            ).to.be.revertedWithCustomError(perp, "MarketNotSupported");
        });
    });

    describe("Close Position", function () {
        it("should close with profit when price goes up (long)", async function () {
            const { perp, tsla, usdc, tslaPriceFeed, trader } = await loadFixture(deployFixture);

            const collateral = ethers.parseUnits("1000", 6);
            const tx = await perp.connect(trader).openPosition(
                await tsla.getAddress(), true, collateral, 5
            );
            const receipt = await tx.wait();

            // Get position key from event
            const keys = await perp.getUserPositionKeys(trader.address);
            expect(keys.length).to.equal(1);

            // Price goes up 10%: $250 → $275
            await tslaPriceFeed.setPrice(27500000000);

            const balBefore = await usdc.balanceOf(trader.address);
            await perp.connect(trader).closePosition(keys[0]);
            const balAfter = await usdc.balanceOf(trader.address);

            expect(balAfter).to.be.gt(balBefore);
        });

        it("should reject close from non-owner", async function () {
            const { perp, tsla, trader, keeper } = await loadFixture(deployFixture);

            await perp.connect(trader).openPosition(
                await tsla.getAddress(), true, ethers.parseUnits("1000", 6), 5
            );
            const keys = await perp.getUserPositionKeys(trader.address);

            await expect(
                perp.connect(keeper).closePosition(keys[0])
            ).to.be.revertedWithCustomError(perp, "NotPositionOwner");
        });
    });

    describe("Add Collateral", function () {
        it("should increase position collateral", async function () {
            const { perp, tsla, trader } = await loadFixture(deployFixture);

            await perp.connect(trader).openPosition(
                await tsla.getAddress(), true, ethers.parseUnits("1000", 6), 5
            );
            const keys = await perp.getUserPositionKeys(trader.address);

            await perp.connect(trader).addCollateral(keys[0], ethers.parseUnits("500", 6));

            const pos = await perp.positions(keys[0]);
            // Collateral should be original (minus fee) + added
            expect(pos.collateral).to.be.gt(ethers.parseUnits("1000", 6));
        });
    });

    describe("Liquidation", function () {
        it("should liquidate when margin ratio < 5%", async function () {
            const { perp, tsla, usdc, tslaPriceFeed, trader, keeper } = await loadFixture(deployFixture);

            // Open 10x long at $250
            await perp.connect(trader).openPosition(
                await tsla.getAddress(), true, ethers.parseUnits("1000", 6), 10
            );
            const keys = await perp.getUserPositionKeys(trader.address);

            // Price drops drastically: $250 → $227 (for 10x, this puts margin below 5%)
            await tslaPriceFeed.setPrice(22700000000);

            const keeperBalBefore = await usdc.balanceOf(keeper.address);
            await perp.connect(keeper).liquidatePosition(keys[0]);
            const keeperBalAfter = await usdc.balanceOf(keeper.address);

            // Keeper should receive reward
            expect(keeperBalAfter).to.be.gt(keeperBalBefore);

            // Position should be deleted
            const pos = await perp.positions(keys[0]);
            expect(pos.trader).to.equal(ethers.ZeroAddress);
        });

        it("should reject liquidation of healthy position", async function () {
            const { perp, tsla, trader, keeper } = await loadFixture(deployFixture);

            await perp.connect(trader).openPosition(
                await tsla.getAddress(), true, ethers.parseUnits("1000", 6), 2
            );
            const keys = await perp.getUserPositionKeys(trader.address);

            await expect(
                perp.connect(keeper).liquidatePosition(keys[0])
            ).to.be.revertedWithCustomError(perp, "NotLiquidatable");
        });
    });

    describe("Funding Rate", function () {
        it("should update funding rate after interval", async function () {
            const { perp, tsla, trader } = await loadFixture(deployFixture);

            await perp.connect(trader).openPosition(
                await tsla.getAddress(), true, ethers.parseUnits("1000", 6), 5
            );

            // Wait 1 hour
            await time.increase(3600);

            await expect(
                perp.updateFundingRate(await tsla.getAddress())
            ).to.emit(perp, "FundingRateUpdated");
        });

        it("should reject funding rate update before interval", async function () {
            const { perp, tsla } = await loadFixture(deployFixture);

            await expect(
                perp.updateFundingRate(await tsla.getAddress())
            ).to.be.revertedWithCustomError(perp, "FundingTooSoon");
        });
    });

    describe("View Functions", function () {
        it("should return liquidation price for long", async function () {
            const { perp, tsla, trader } = await loadFixture(deployFixture);

            await perp.connect(trader).openPosition(
                await tsla.getAddress(), true, ethers.parseUnits("1000", 6), 5
            );
            const keys = await perp.getUserPositionKeys(trader.address);

            const liqPrice = await perp.getLiquidationPrice(keys[0]);
            // Should be below entry price for a long
            expect(liqPrice).to.be.lt(25000000000n);
            expect(liqPrice).to.be.gt(0n);
        });

        it("should correctly identify liquidatable positions", async function () {
            const { perp, tsla, tslaPriceFeed, trader } = await loadFixture(deployFixture);

            await perp.connect(trader).openPosition(
                await tsla.getAddress(), true, ethers.parseUnits("1000", 6), 5
            );
            const keys = await perp.getUserPositionKeys(trader.address);

            // Healthy position
            expect(await perp.isLiquidatable(keys[0])).to.be.false;

            // Drop price enough to make it liquidatable
            // 5x, $1000 collateral, $5 fee → net $995, size $5000
            // Need equity < 5% of $5000 = $250, so PnL < -$745
            // PnL = 5000 * (price - 250) / 250 < -745 → price < $212.75
            await tslaPriceFeed.setPrice(21000000000); // $210
            expect(await perp.isLiquidatable(keys[0])).to.be.true;
        });
    });
});
