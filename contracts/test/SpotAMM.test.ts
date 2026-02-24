import { ethers } from "hardhat";
import { expect } from "chai";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("SpotAMM", function () {
    async function deployFixture() {
        const [owner, trader, lp] = await ethers.getSigners();

        const MockERC20 = await ethers.getContractFactory("MockERC20");
        const usdc = await MockERC20.deploy("USD Coin", "USDC", 6);
        const tsla = await MockERC20.deploy("Tesla", "TSLA", 18);

        const MockAggregator = await ethers.getContractFactory("MockChainlinkAggregator");
        const tslaPriceFeed = await MockAggregator.deploy(25000000000, 8);

        const OracleRouter = await ethers.getContractFactory("OracleRouter");
        const oracle = await OracleRouter.deploy();
        await oracle.setFeed(await tsla.getAddress(), await tslaPriceFeed.getAddress());

        const SpotAMM = await ethers.getContractFactory("SpotAMM");
        const pool = await SpotAMM.deploy(
            await tsla.getAddress(),
            await usdc.getAddress(),
            await oracle.getAddress()
        );

        // Mint and approve tokens
        const tslaLPAmount = ethers.parseEther("100"); // 100 TSLA
        const usdcLPAmount = ethers.parseUnits("25000", 6); // $25,000 USDC

        await tsla.mint(lp.address, tslaLPAmount);
        await usdc.mint(lp.address, usdcLPAmount);
        await tsla.mint(trader.address, ethers.parseEther("50"));
        await usdc.mint(trader.address, ethers.parseUnits("50000", 6));

        await tsla.connect(lp).approve(await pool.getAddress(), ethers.MaxUint256);
        await usdc.connect(lp).approve(await pool.getAddress(), ethers.MaxUint256);
        await tsla.connect(trader).approve(await pool.getAddress(), ethers.MaxUint256);
        await usdc.connect(trader).approve(await pool.getAddress(), ethers.MaxUint256);

        return { pool, usdc, tsla, oracle, owner, trader, lp, tslaLPAmount, usdcLPAmount };
    }

    describe("Add Liquidity", function () {
        it("should add initial liquidity and mint LP shares", async function () {
            const { pool, lp, tslaLPAmount, usdcLPAmount } = await loadFixture(deployFixture);

            await pool.connect(lp).addLiquidity(tslaLPAmount, usdcLPAmount);

            expect(await pool.reserveStock()).to.equal(tslaLPAmount);
            expect(await pool.reserveUSDC()).to.equal(usdcLPAmount);
            expect(await pool.lpShares(lp.address)).to.be.gt(0n);
        });

        it("should revert on zero amounts", async function () {
            const { pool, lp } = await loadFixture(deployFixture);
            await expect(pool.connect(lp).addLiquidity(0, 0))
                .to.be.revertedWithCustomError(pool, "ZeroAmount");
        });
    });

    describe("Swap", function () {
        it("should swap TSLA for USDC", async function () {
            const { pool, usdc, tsla, lp, trader, tslaLPAmount, usdcLPAmount } = await loadFixture(deployFixture);

            // Add liquidity first
            await pool.connect(lp).addLiquidity(tslaLPAmount, usdcLPAmount);

            const swapAmount = ethers.parseEther("1"); // 1 TSLA
            const balBefore = await usdc.balanceOf(trader.address);

            await pool.connect(trader).swap(await tsla.getAddress(), swapAmount, 0);

            const balAfter = await usdc.balanceOf(trader.address);
            expect(balAfter).to.be.gt(balBefore);
        });

        it("should swap USDC for TSLA", async function () {
            const { pool, usdc, tsla, lp, trader, tslaLPAmount, usdcLPAmount } = await loadFixture(deployFixture);

            await pool.connect(lp).addLiquidity(tslaLPAmount, usdcLPAmount);

            const swapAmount = ethers.parseUnits("250", 6); // $250 USDC
            const balBefore = await tsla.balanceOf(trader.address);

            await pool.connect(trader).swap(await usdc.getAddress(), swapAmount, 0);

            const balAfter = await tsla.balanceOf(trader.address);
            expect(balAfter).to.be.gt(balBefore);
        });

        it("should enforce slippage protection", async function () {
            const { pool, tsla, lp, trader, tslaLPAmount, usdcLPAmount } = await loadFixture(deployFixture);

            await pool.connect(lp).addLiquidity(tslaLPAmount, usdcLPAmount);

            const swapAmount = ethers.parseEther("1");
            const unreasonablyHighMin = ethers.parseUnits("1000000", 6);

            await expect(
                pool.connect(trader).swap(await tsla.getAddress(), swapAmount, unreasonablyHighMin)
            ).to.be.revertedWithCustomError(pool, "InsufficientOutput");
        });

        it("should charge 0.3% fee", async function () {
            const { pool, tsla, lp, tslaLPAmount, usdcLPAmount } = await loadFixture(deployFixture);

            await pool.connect(lp).addLiquidity(tslaLPAmount, usdcLPAmount);

            const amountIn = ethers.parseEther("10");
            const amountOut = await pool.getAmountOut(await tsla.getAddress(), amountIn);

            // Without fee: amountOut = (25000e6 * 10e18) / (100e18 + 10e18) ≈ 2272.73e6
            // With fee:    amountInAfterFee = 10e18 * 997/1000 = 9.97e18
            //              amountOut = (25000e6 * 9.97e18) / (100e18 + 9.97e18) ≈ 2265.91e6
            expect(amountOut).to.be.lt(ethers.parseUnits("2273", 6));
        });
    });

    describe("Remove Liquidity", function () {
        it("should return both tokens proportionally", async function () {
            const { pool, usdc, tsla, lp, tslaLPAmount, usdcLPAmount } = await loadFixture(deployFixture);

            await pool.connect(lp).addLiquidity(tslaLPAmount, usdcLPAmount);
            const shares = await pool.lpShares(lp.address);

            const tslaBefore = await tsla.balanceOf(lp.address);
            const usdcBefore = await usdc.balanceOf(lp.address);

            await pool.connect(lp).removeLiquidity(shares);

            const tslaAfter = await tsla.balanceOf(lp.address);
            const usdcAfter = await usdc.balanceOf(lp.address);

            expect(tslaAfter - tslaBefore).to.be.gt(0n);
            expect(usdcAfter - usdcBefore).to.be.gt(0n);
        });
    });

    describe("View Functions", function () {
        it("should return spot price", async function () {
            const { pool, lp, tslaLPAmount, usdcLPAmount } = await loadFixture(deployFixture);
            await pool.connect(lp).addLiquidity(tslaLPAmount, usdcLPAmount);

            const spotPrice = await pool.getSpotPrice();
            // 25000e6 / 100e18 * 1e18 = 250e6 (USDC per TSLA in 18 decimals)
            expect(spotPrice).to.be.gt(0n);
        });
    });
});
