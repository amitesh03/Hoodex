// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../../src/HoodLiquidityPool.sol";
import "../../src/mocks/MockERC20.sol";

/// @title HoodLiquidityPool Unit Tests — Local, no network required
contract HoodLiquidityPoolTest is Test {
    HoodLiquidityPool public hlp;
    MockERC20 public usdc;

    address public alice = makeAddr("alice");
    address public bob = makeAddr("bob");
    address public perpEngine = makeAddr("perpEngine");

    function setUp() public {
        usdc = new MockERC20("USD Coin", "USDC", 6);
        hlp = new HoodLiquidityPool(address(usdc));

        // Authorize perpEngine as a caller
        hlp.setAuthorizedCaller(perpEngine, true);

        // Fund test users
        usdc.mint(alice, 100_000e6);
        usdc.mint(bob, 50_000e6);
    }

    // ── Deposit Tests ─────────────────────────────────────────

    function test_deposit_firstDeposit() public {
        vm.startPrank(alice);
        usdc.approve(address(hlp), 10_000e6);
        hlp.deposit(10_000e6);
        vm.stopPrank();

        assertEq(hlp.balanceOf(alice), 10_000e6, "Should mint 1:1 HLP on first deposit");
        assertEq(hlp.totalAssets(), 10_000e6, "Total assets should equal deposit");
    }

    function test_deposit_secondDeposit() public {
        // First deposit
        vm.startPrank(alice);
        usdc.approve(address(hlp), 10_000e6);
        hlp.deposit(10_000e6);
        vm.stopPrank();

        // Second deposit — should be proportional
        vm.startPrank(bob);
        usdc.approve(address(hlp), 5_000e6);
        hlp.deposit(5_000e6);
        vm.stopPrank();

        assertEq(hlp.balanceOf(bob), 5_000e6, "Bob should get proportional HLP");
        assertEq(hlp.totalAssets(), 15_000e6, "Total assets should be sum");
    }

    function test_deposit_revertsOnZero() public {
        vm.prank(alice);
        vm.expectRevert(HoodLiquidityPool.ZeroAmount.selector);
        hlp.deposit(0);
    }

    // ── Withdraw Tests ────────────────────────────────────────

    function test_withdraw_afterCooldown() public {
        vm.startPrank(alice);
        usdc.approve(address(hlp), 10_000e6);
        hlp.deposit(10_000e6);

        // Warp past cooldown (15 minutes)
        vm.warp(block.timestamp + 16 minutes);

        hlp.withdraw(5_000e6);
        vm.stopPrank();

        assertEq(hlp.balanceOf(alice), 5_000e6, "Should have half remaining");
        assertEq(usdc.balanceOf(alice), 95_000e6, "Should get USDC back");
    }

    function test_withdraw_revertsBeforeCooldown() public {
        vm.startPrank(alice);
        usdc.approve(address(hlp), 10_000e6);
        hlp.deposit(10_000e6);

        // Try to withdraw immediately (before 15 min cooldown)
        vm.expectRevert();
        hlp.withdraw(5_000e6);
        vm.stopPrank();
    }

    // ── Reserve / Release Tests ───────────────────────────────

    function test_reserveCollateral() public {
        // Alice deposits
        vm.startPrank(alice);
        usdc.approve(address(hlp), 50_000e6);
        hlp.deposit(50_000e6);
        vm.stopPrank();

        // PerpEngine reserves collateral
        vm.prank(perpEngine);
        hlp.reserveCollateral(20_000e6);

        assertEq(hlp.reservedForPerps(), 20_000e6);
    }

    function test_releaseCollateral_traderLost() public {
        vm.startPrank(alice);
        usdc.approve(address(hlp), 50_000e6);
        hlp.deposit(50_000e6);
        vm.stopPrank();

        vm.prank(perpEngine);
        hlp.reserveCollateral(10_000e6);

        // Trader lost $2000 — vault absorbs loss (totalAssets increases)
        vm.prank(perpEngine);
        hlp.releaseCollateral(10_000e6, -2_000e6);

        assertEq(hlp.reservedForPerps(), 0);
        assertEq(hlp.totalAssets(), 52_000e6, "Vault absorbs trader loss");
    }

    function test_releaseCollateral_traderProfited() public {
        vm.startPrank(alice);
        usdc.approve(address(hlp), 50_000e6);
        hlp.deposit(50_000e6);
        vm.stopPrank();

        vm.prank(perpEngine);
        hlp.reserveCollateral(10_000e6);

        // Trader profited $3000 — vault pays out
        vm.prank(perpEngine);
        hlp.releaseCollateral(10_000e6, 3_000e6);

        assertEq(hlp.totalAssets(), 47_000e6, "Vault pays trader profit");
    }

    // ── View Tests ────────────────────────────────────────────

    function test_getHLPPrice_initialPrice() public view {
        uint256 price = hlp.getHLPPrice();
        assertEq(price, 1e18, "Initial HLP price should be $1.00");
    }

    function test_getHLPPrice_afterDeposit() public {
        vm.startPrank(alice);
        usdc.approve(address(hlp), 10_000e6);
        hlp.deposit(10_000e6);
        vm.stopPrank();

        uint256 price = hlp.getHLPPrice();
        assertEq(price, 1e18, "HLP price should be $1.00 with single depositor");
    }

    // ── Authorization Tests ───────────────────────────────────

    function test_onlyAuthorized_reserveCollateral() public {
        vm.startPrank(alice);
        usdc.approve(address(hlp), 10_000e6);
        hlp.deposit(10_000e6);
        vm.stopPrank();

        vm.prank(alice); // Not authorized
        vm.expectRevert(HoodLiquidityPool.NotAuthorized.selector);
        hlp.reserveCollateral(1_000e6);
    }
}
