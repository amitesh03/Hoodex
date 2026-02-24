import { ethers } from "hardhat";
import { expect } from "chai";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("OracleRouter", function () {
    async function deployFixture() {
        const [owner, user] = await ethers.getSigners();

        const MockERC20 = await ethers.getContractFactory("MockERC20");
        const tsla = await MockERC20.deploy("Tesla", "TSLA", 18);

        const MockAggregator = await ethers.getContractFactory("MockChainlinkAggregator");
        const tslaPriceFeed = await MockAggregator.deploy(25000000000, 8); // $250

        const OracleRouter = await ethers.getContractFactory("OracleRouter");
        const oracle = await OracleRouter.deploy();

        return { oracle, tsla, tslaPriceFeed, owner, user };
    }

    describe("Feed Management", function () {
        it("should set a price feed", async function () {
            const { oracle, tsla, tslaPriceFeed } = await loadFixture(deployFixture);
            await oracle.setFeed(await tsla.getAddress(), await tslaPriceFeed.getAddress());
            expect(await oracle.supportedTokens(await tsla.getAddress())).to.be.true;
        });

        it("should reject setFeed from non-owner", async function () {
            const { oracle, tsla, tslaPriceFeed, user } = await loadFixture(deployFixture);
            await expect(
                oracle.connect(user).setFeed(await tsla.getAddress(), await tslaPriceFeed.getAddress())
            ).to.be.reverted;
        });

        it("should reject zero address", async function () {
            const { oracle, tslaPriceFeed } = await loadFixture(deployFixture);
            await expect(
                oracle.setFeed(ethers.ZeroAddress, await tslaPriceFeed.getAddress())
            ).to.be.revertedWithCustomError(oracle, "ZeroAddress");
        });
    });

    describe("Price Queries", function () {
        it("should return correct price", async function () {
            const { oracle, tsla, tslaPriceFeed } = await loadFixture(deployFixture);
            await oracle.setFeed(await tsla.getAddress(), await tslaPriceFeed.getAddress());
            const price = await oracle.getPrice(await tsla.getAddress());
            expect(price).to.equal(25000000000n); // $250.00
        });

        it("should revert on unsupported token", async function () {
            const { oracle, tsla } = await loadFixture(deployFixture);
            await expect(
                oracle.getPrice(await tsla.getAddress())
            ).to.be.revertedWithCustomError(oracle, "TokenNotSupported");
        });

        it("should revert on stale price", async function () {
            const { oracle, tsla, tslaPriceFeed } = await loadFixture(deployFixture);
            await oracle.setFeed(await tsla.getAddress(), await tslaPriceFeed.getAddress());

            // Set price timestamp to 31 minutes ago
            const now = (await ethers.provider.getBlock("latest"))!.timestamp;
            await tslaPriceFeed.setPriceWithTimestamp(25000000000, now - 1860);

            await expect(
                oracle.getPrice(await tsla.getAddress())
            ).to.be.revertedWithCustomError(oracle, "StalePrice");
        });

        it("should revert on zero/negative price", async function () {
            const { oracle, tsla, tslaPriceFeed } = await loadFixture(deployFixture);
            await oracle.setFeed(await tsla.getAddress(), await tslaPriceFeed.getAddress());
            await tslaPriceFeed.setPrice(0);

            await expect(
                oracle.getPrice(await tsla.getAddress())
            ).to.be.revertedWithCustomError(oracle, "InvalidPrice");
        });

        it("should detect staleness correctly", async function () {
            const { oracle, tsla, tslaPriceFeed } = await loadFixture(deployFixture);
            await oracle.setFeed(await tsla.getAddress(), await tslaPriceFeed.getAddress());
            expect(await oracle.isStale(await tsla.getAddress())).to.be.false;
        });
    });
});
