import { ethers } from "hardhat";
import { expect } from "chai";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("HoodLiquidityPool", function () {
    async function deployFixture() {
        const [owner, lp1, lp2, authorized] = await ethers.getSigners();

        const MockERC20 = await ethers.getContractFactory("MockERC20");
        const usdc = await MockERC20.deploy("USD Coin", "USDC", 6);

        const HLP = await ethers.getContractFactory("HoodLiquidityPool");
        const hlp = await HLP.deploy(await usdc.getAddress());

        // Mint USDC to LPs
        await usdc.mint(lp1.address, ethers.parseUnits("100000", 6));
        await usdc.mint(lp2.address, ethers.parseUnits("100000", 6));

        // Approve HLP
        await usdc.connect(lp1).approve(await hlp.getAddress(), ethers.MaxUint256);
        await usdc.connect(lp2).approve(await hlp.getAddress(), ethers.MaxUint256);

        // Authorize a caller
        await hlp.setAuthorizedCaller(authorized.address, true);

        return { hlp, usdc, owner, lp1, lp2, authorized };
    }

    describe("Deposit", function () {
        it("should mint HLP tokens 1:1 on first deposit", async function () {
            const { hlp, lp1 } = await loadFixture(deployFixture);
            const amount = ethers.parseUnits("1000", 6);

            await hlp.connect(lp1).deposit(amount);

            expect(await hlp.balanceOf(lp1.address)).to.equal(amount);
            expect(await hlp.totalAssets()).to.equal(amount);
        });

        it("should mint proportional HLP on subsequent deposits", async function () {
            const { hlp, lp1, lp2 } = await loadFixture(deployFixture);
            const amount = ethers.parseUnits("1000", 6);

            await hlp.connect(lp1).deposit(amount);
            await hlp.connect(lp2).deposit(amount);

            expect(await hlp.balanceOf(lp2.address)).to.equal(amount);
        });

        it("should revert on zero amount", async function () {
            const { hlp, lp1 } = await loadFixture(deployFixture);
            await expect(hlp.connect(lp1).deposit(0))
                .to.be.revertedWithCustomError(hlp, "ZeroAmount");
        });
    });

    describe("Withdraw", function () {
        it("should return USDC after cooldown", async function () {
            const { hlp, usdc, lp1 } = await loadFixture(deployFixture);
            const amount = ethers.parseUnits("1000", 6);

            await hlp.connect(lp1).deposit(amount);
            await time.increase(15 * 60 + 1); // 15 min cooldown

            const balBefore = await usdc.balanceOf(lp1.address);
            await hlp.connect(lp1).withdraw(amount);
            const balAfter = await usdc.balanceOf(lp1.address);

            expect(balAfter - balBefore).to.equal(amount);
        });

        it("should revert before cooldown", async function () {
            const { hlp, lp1 } = await loadFixture(deployFixture);
            await hlp.connect(lp1).deposit(ethers.parseUnits("1000", 6));

            await expect(
                hlp.connect(lp1).withdraw(ethers.parseUnits("1000", 6))
            ).to.be.revertedWithCustomError(hlp, "CooldownNotElapsed");
        });
    });

    describe("Reserve/Release", function () {
        it("should reserve collateral for perps", async function () {
            const { hlp, lp1, authorized } = await loadFixture(deployFixture);
            await hlp.connect(lp1).deposit(ethers.parseUnits("10000", 6));

            await hlp.connect(authorized).reserveCollateral(ethers.parseUnits("5000", 6));
            expect(await hlp.reservedForPerps()).to.equal(ethers.parseUnits("5000", 6));
        });

        it("should revert reserve from unauthorized caller", async function () {
            const { hlp, lp1 } = await loadFixture(deployFixture);
            await hlp.connect(lp1).deposit(ethers.parseUnits("10000", 6));

            await expect(
                hlp.connect(lp1).reserveCollateral(ethers.parseUnits("5000", 6))
            ).to.be.revertedWithCustomError(hlp, "NotAuthorized");
        });

        it("should adjust totalAssets on release with profit", async function () {
            const { hlp, lp1, authorized } = await loadFixture(deployFixture);
            await hlp.connect(lp1).deposit(ethers.parseUnits("10000", 6));
            await hlp.connect(authorized).reserveCollateral(ethers.parseUnits("5000", 6));

            // Release with $100 trader profit (vault pays out)
            await hlp.connect(authorized).releaseCollateral(
                ethers.parseUnits("5000", 6),
                ethers.parseUnits("100", 6)
            );

            expect(await hlp.totalAssets()).to.equal(ethers.parseUnits("9900", 6));
        });

        it("should adjust totalAssets on release with loss", async function () {
            const { hlp, lp1, authorized } = await loadFixture(deployFixture);
            await hlp.connect(lp1).deposit(ethers.parseUnits("10000", 6));
            await hlp.connect(authorized).reserveCollateral(ethers.parseUnits("5000", 6));

            // Release with -$200 trader loss (vault absorbs)
            await hlp.connect(authorized).releaseCollateral(
                ethers.parseUnits("5000", 6),
                -ethers.parseUnits("200", 6)
            );

            expect(await hlp.totalAssets()).to.equal(ethers.parseUnits("10200", 6));
        });
    });

    describe("HLP Price", function () {
        it("should return 1e18 when no deposits", async function () {
            const { hlp } = await loadFixture(deployFixture);
            expect(await hlp.getHLPPrice()).to.equal(ethers.parseEther("1"));
        });
    });
});
